"""Supabase JWT verification (local + JWKS + cached fallback), RBAC, and lazy BYOK Gemini binding."""

import hashlib
import os
import threading
import time
from dataclasses import dataclass
from functools import lru_cache
from typing import Any, Dict, Optional, Tuple

import jwt
from fastapi import Depends, Header, HTTPException
from jwt import PyJWKClient

from config import get_supabase, get_supabase_url, set_request_gemini_key
from services.crypto import decrypt_secret, has_encryption_secret

_CACHE_TTL_SECONDS = 60.0
_ROLE_CACHE_TTL_SECONDS = 15.0
_cache_lock = threading.Lock()
_token_cache: Dict[str, Tuple[float, str, str]] = {}  # token_hash -> (expires_at, user_id, email)
_role_cache: Dict[str, Tuple[float, str]] = {}  # user_id -> (expires_at, role)
_key_cache: Dict[str, Tuple[float, bool, Optional[str], Optional[str]]] = {}  # user_id -> (expires_at, has_key, last4, encrypted)


@dataclass
class AuthenticatedUser:
    user_id: str
    email: str
    role: str = "athlete"
    has_personal_gemini_key: bool = False
    gemini_key_last4: Optional[str] = None


def invalidate_user_auth_cache(user_id: str) -> None:
    """Clear cached role and BYOK metadata for a user after profile/key mutations."""
    with _cache_lock:
        _role_cache.pop(user_id, None)
        _key_cache.pop(user_id, None)


def clear_auth_caches() -> None:
    """Reset all in-memory auth caches (primarily for isolated tests)."""
    with _cache_lock:
        _token_cache.clear()
        _role_cache.clear()
        _key_cache.clear()


@lru_cache(maxsize=2)
def _get_jwks_client(jwks_url: str) -> PyJWKClient:
    return PyJWKClient(jwks_url, cache_jwk_set=True, lifespan=3600, timeout=4)


def _extract_bearer_token(authorization: Optional[str]) -> str:
    if not authorization:
        raise HTTPException(status_code=401, detail="Missing Authorization header")
    parts = authorization.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        raise HTTPException(status_code=401, detail="Invalid Bearer token format")
    return parts[1].strip()


def _verify_token_locally(token: str) -> Optional[Tuple[str, str]]:
    """Verify a Supabase JWT locally via SUPABASE_JWT_SECRET (HS*) or JWKS (ES*/RS*)."""
    try:
        header = jwt.get_unverified_header(token)
        alg = str(header.get("alg") or "")
    except jwt.PyJWTError as exc:
        print(f"Malformed JWT error: {exc}")
        raise HTTPException(status_code=401, detail="Invalid authentication token") from exc

    jwt_secret = os.environ.get("SUPABASE_JWT_SECRET", "").strip()
    if alg.startswith("HS") and jwt_secret:
        try:
            claims = jwt.decode(
                token,
                jwt_secret,
                algorithms=[alg],
                audience="authenticated",
            )
            sub = str(claims.get("sub") or "")
            if not sub:
                raise HTTPException(status_code=401, detail="Invalid authentication token")
            return sub, str(claims.get("email") or "")
        except jwt.PyJWTError as exc:
            print(f"HS JWT verification failed: {exc}")
            raise HTTPException(status_code=401, detail="Invalid or expired token") from exc

    if alg.startswith(("ES", "RS", "PS")):
        try:
            supabase_url = get_supabase_url().rstrip("/")
            jwks_client = _get_jwks_client(f"{supabase_url}/auth/v1/.well-known/jwks.json")
            signing_key = jwks_client.get_signing_key_from_jwt(token)
            claims = jwt.decode(
                token,
                signing_key.key,
                algorithms=[alg],
                audience="authenticated",
            )
            sub = str(claims.get("sub") or "")
            if not sub:
                raise HTTPException(status_code=401, detail="Invalid authentication token")
            return sub, str(claims.get("email") or "")
        except jwt.InvalidTokenError as exc:
            print(f"Asymmetric JWT verification failed: {exc}")
            raise HTTPException(status_code=401, detail="Invalid or expired token") from exc
        except Exception:
            # Transient JWKS network/fetch miss falls back to cached/Supabase verification
            return None

    return None


def _verify_token(token: str) -> Tuple[str, str]:
    now = time.monotonic()
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()

    # Fast path 1: local cryptographic verification (0ms after JWKS warmup / secret)
    local_identity = _verify_token_locally(token)
    if local_identity:
        return local_identity

    # Fast path 2: short-TTL verified-token cache
    with _cache_lock:
        cached = _token_cache.get(token_hash)
        if cached and cached[0] > now:
            return cached[1], cached[2]

    # Slow fallback: Supabase Auth RPC
    supabase = get_supabase()
    try:
        user_resp = supabase.auth.get_user(token)
    except Exception as exc:
        print(f"Supabase auth verification failed: {exc}")
        raise HTTPException(status_code=401, detail="Invalid or expired token") from exc

    user = getattr(user_resp, "user", None)
    if not user or not getattr(user, "id", None):
        raise HTTPException(status_code=401, detail="Invalid or expired Supabase session")

    user_id = str(user.id)
    email = getattr(user, "email", "") or ""
    with _cache_lock:
        if len(_token_cache) > 1024:
            _token_cache.clear()
        _token_cache[token_hash] = (now + _CACHE_TTL_SECONDS, user_id, email)
    return user_id, email


def _resolve_user_role(user_id: str, email: str) -> str:
    now = time.monotonic()
    with _cache_lock:
        cached = _role_cache.get(user_id)
        if cached and cached[0] > now:
            return cached[1]

    role = "athlete"
    try:
        supabase = get_supabase()
        prof_res = (
            supabase.table("user_profiles")
            .select("role")
            .eq("user_id", user_id)
            .maybe_single()
            .execute()
        )
        if prof_res.data:
            role = prof_res.data.get("role") or "athlete"
        else:
            default_name = email.split("@")[0] if email else "Athlete"
            supabase.table("user_profiles").upsert(
                {"user_id": user_id, "role": "athlete", "display_name": default_name},
                on_conflict="user_id",
            ).execute()
    except Exception as exc:
        # Avoid blocking valid JWT if profile read encounters transient issue
        print(f"Profile lookup note for {user_id}: {exc}")

    with _cache_lock:
        if len(_role_cache) > 1024:
            _role_cache.clear()
        _role_cache[user_id] = (now + _ROLE_CACHE_TTL_SECONDS, role)
    return role


def resolve_user_key_status(user: AuthenticatedUser, bind_to_request: bool = False) -> AuthenticatedUser:
    """Resolve BYOK Gemini key metadata from short-TTL cache/DB and optionally bind decrypted key."""
    now = time.monotonic()
    with _cache_lock:
        cached = _key_cache.get(user.user_id)
    if cached and cached[0] > now:
        _, has_personal, last4, encrypted_blob = cached
    else:
        has_personal = False
        last4 = None
        encrypted_blob = None
        try:
            supabase = get_supabase()
            key_res = (
                supabase.table("user_api_keys")
                .select("gemini_api_key_encrypted, key_last4")
                .eq("user_id", user.user_id)
                .maybe_single()
                .execute()
            )
            if key_res.data and key_res.data.get("gemini_api_key_encrypted"):
                has_personal = True
                last4 = key_res.data.get("key_last4")
                encrypted_blob = key_res.data.get("gemini_api_key_encrypted")
        except Exception as exc:
            print(f"Personal Gemini key lookup note for {user.user_id}: {exc}")
        with _cache_lock:
            if len(_key_cache) > 1024:
                _key_cache.clear()
            _key_cache[user.user_id] = (now + _CACHE_TTL_SECONDS, has_personal, last4, encrypted_blob)

    user.has_personal_gemini_key = has_personal
    user.gemini_key_last4 = last4

    if bind_to_request:
        set_request_gemini_key(None)
        if has_personal and encrypted_blob and has_encryption_secret():
            try:
                set_request_gemini_key(decrypt_secret(encrypted_blob))
            except Exception as exc:
                print(f"Personal Gemini key decryption note for {user.user_id}: {exc}")
                set_request_gemini_key(None)

    return user


def get_current_user(authorization: Optional[str] = Header(default=None)) -> AuthenticatedUser:
    """Verify Supabase JWT and resolve profile role (skips BYOK lookup on non-AI routes)."""
    token = _extract_bearer_token(authorization)
    user_id, email = _verify_token(token)
    role = _resolve_user_role(user_id, email)
    return AuthenticatedUser(user_id=user_id, email=email, role=role)


def get_current_ai_user(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
    """Resolve and bind the user's personal Gemini key only on AI-backed endpoints."""
    return resolve_user_key_status(user, bind_to_request=True)


def require_reviewer(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
    """Require reviewer role for exercise verification endpoints."""
    if user.role != "reviewer":
        raise HTTPException(status_code=403, detail="Reviewer role required")
    return user
