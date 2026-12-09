"""Centralized configuration, environment validation, and client factories."""

import os
from pathlib import Path
from functools import lru_cache
from dotenv import load_dotenv
from supabase import create_client, Client

# Load local .env if running outside Modal (Modal injects secrets into os.environ)
BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
load_dotenv(BASE_DIR / ".env")

GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-flash-latest")


def require_env(name: str) -> str:
    """Read a required environment variable or raise a clear configuration error."""
    value = os.environ.get(name, "").strip()
    if not value:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


def has_gemini_key() -> bool:
    return bool(os.environ.get("GEMINI_API_KEY", "").strip())


def get_gemini_key() -> str:
    return require_env("GEMINI_API_KEY")


def get_supabase_url() -> str:
    return require_env("SUPABASE_URL")


def get_supabase_service_key() -> str:
    return require_env("SUPABASE_SERVICE_ROLE_KEY")


@lru_cache(maxsize=1)
def get_supabase() -> Client:
    """Create a Supabase client backed by the service role key (enforces env vars)."""
    return create_client(get_supabase_url(), get_supabase_service_key())


def get_gemini_client():
    """Create a Google GenAI client using GEMINI_API_KEY."""
    from google import genai
    return genai.Client(api_key=get_gemini_key())
