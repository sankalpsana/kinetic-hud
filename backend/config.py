"""Centralized configuration, environment validation, and request-scoped client factories."""

import os
from contextvars import ContextVar
from pathlib import Path
from functools import lru_cache
from typing import Optional
from dotenv import load_dotenv
from fastapi import HTTPException
from supabase import create_client, Client

# Load local .env if running outside Modal (Modal injects secrets into os.environ)
BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
load_dotenv(BASE_DIR / ".env")

GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
GEMINI_FAST_MODEL = os.environ.get("GEMINI_FAST_MODEL", GEMINI_MODEL)
GEMINI_IMAGE_MODEL = os.environ.get("GEMINI_IMAGE_MODEL", "gemini-nano-banana-3")

_request_gemini_key: ContextVar[Optional[str]] = ContextVar("request_gemini_key", default=None)
_using_personal_gemini_key: ContextVar[bool] = ContextVar("using_personal_gemini_key", default=False)


def set_request_gemini_key(api_key: Optional[str]) -> None:
    """Bind an optional per-user Gemini API key to the current request context."""
    clean = (api_key or "").strip() or None
    _request_gemini_key.set(clean)
    _using_personal_gemini_key.set(bool(clean))


def reset_request_gemini_key() -> None:
    """Clear any per-user Gemini API key bound to the current request context."""
    _request_gemini_key.set(None)
    _using_personal_gemini_key.set(False)


def is_using_personal_gemini_key() -> bool:
    """Return True when the active request resolved a personal user Gemini key."""
    return _using_personal_gemini_key.get()


def require_env(name: str) -> str:
    """Read a required environment variable or raise a clear configuration error."""
    value = os.environ.get(name, "").strip()
    if not value:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


def has_gemini_key() -> bool:
    """Return True if either a personal request key or shared GEMINI_API_KEY is available."""
    return bool(_request_gemini_key.get() or os.environ.get("GEMINI_API_KEY", "").strip())


def get_gemini_key() -> str:
    """Return request-scoped personal Gemini key first, else fall back to shared GEMINI_API_KEY."""
    personal = _request_gemini_key.get()
    if personal:
        return personal
    return require_env("GEMINI_API_KEY")


@lru_cache(maxsize=64)
def _cached_genai_client(api_key: str):
    """Reuse google.genai Client (and underlying HTTP pool) per API key."""
    from google import genai

    return genai.Client(api_key=api_key)


def get_gemini_client(api_key_override: Optional[str] = None):
    """Return cached Google GenAI client for explicit override, personal key, or shared key."""
    key = (api_key_override or "").strip() or get_gemini_key()
    return _cached_genai_client(key)


def build_json_config(
    *,
    model_name: str = "",
    max_output_tokens: Optional[int] = None,
    temperature: Optional[float] = None,
    disable_thinking: bool = False,
) -> dict:
    """Build bounded JSON generation config compatible with google-genai and test doubles."""
    cfg: dict = {"response_mime_type": "application/json"}
    if temperature is not None:
        cfg["temperature"] = temperature
    if max_output_tokens is not None:
        cfg["max_output_tokens"] = max_output_tokens
    if disable_thinking and "2.5" in (model_name or GEMINI_FAST_MODEL):
        cfg["thinking_config"] = {"thinking_budget": 0}
    return cfg


def raise_if_personal_key_error(exc: Exception) -> None:
    """Raise a clear HTTP 400 when a user's personal Gemini key fails auth/quota checks."""
    if not is_using_personal_gemini_key():
        return
    msg = str(exc)
    lower = msg.lower()
    if any(
        marker in lower
        for marker in [
            "api_key_invalid",
            "api key not valid",
            "permission_denied",
            "resource_exhausted",
            "quota",
            "401",
            "403",
            "429",
            "invalid argument",
        ]
    ):
        raise HTTPException(
            status_code=400,
            detail=(
                "Your personal Gemini API key was rejected or hit quota limits. "
                "Update or remove your key in Profile to fall back to the shared key."
            ),
        ) from exc


def get_supabase_url() -> str:
    return require_env("SUPABASE_URL")


def get_supabase_service_key() -> str:
    return require_env("SUPABASE_SERVICE_ROLE_KEY")


@lru_cache(maxsize=1)
def get_supabase() -> Client:
    """Create a Supabase client backed by the service role key (enforces env vars)."""
    return create_client(get_supabase_url(), get_supabase_service_key())
