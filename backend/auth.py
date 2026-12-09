"""Supabase JWT verification and role-based access control."""

from dataclasses import dataclass
from typing import Optional
from fastapi import Depends, Header, HTTPException
from config import get_supabase


@dataclass
class AuthenticatedUser:
    user_id: str
    email: str
    role: str = "athlete"


def _extract_bearer_token(authorization: Optional[str]) -> str:
    if not authorization:
        raise HTTPException(status_code=401, detail="Missing Authorization header")
    parts = authorization.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        raise HTTPException(status_code=401, detail="Invalid Bearer token format")
    return parts[1].strip()


def get_current_user(authorization: Optional[str] = Header(default=None)) -> AuthenticatedUser:
    """Verify Supabase JWT and resolve authenticated user_id + profile role."""
    token = _extract_bearer_token(authorization)
    supabase = get_supabase()

    try:
        user_resp = supabase.auth.get_user(token)
    except Exception as exc:
        raise HTTPException(status_code=401, detail=f"Token verification failed: {exc}") from exc

    user = getattr(user_resp, "user", None)
    if not user or not getattr(user, "id", None):
        raise HTTPException(status_code=401, detail="Invalid or expired Supabase session")

    user_id = str(user.id)
    email = getattr(user, "email", "") or ""
    role = "athlete"

    try:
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

    return AuthenticatedUser(user_id=user_id, email=email, role=role)


def require_reviewer(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
    """Require reviewer role for exercise verification endpoints."""
    if user.role != "reviewer":
        raise HTTPException(status_code=403, detail="Reviewer role required")
    return user
