"""Shared security helpers: input sanitization, URL/SSRF validation, prompt framing, and rate limiting."""

import ipaddress
import os
import re
import threading
import time
from collections import deque
from typing import Deque, Dict, Optional
from urllib.parse import urlparse

from fastapi import HTTPException

_CONTROL_CHARS_SINGLE_LINE = re.compile(r"[\x00-\x1f\x7f]")
_CONTROL_CHARS_MULTILINE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")

DEFAULT_ALLOWED_MEDIA_HOSTS = {
    "cdn.jsdelivr.net",
    "raw.githubusercontent.com",
    "v2.exercisedb.io",
    "static.exercisedb.dev",
}

_rate_lock = threading.Lock()
_minute_buckets: Dict[str, Deque[float]] = {}
_day_buckets: Dict[str, Deque[float]] = {}


def clear_rate_limits() -> None:
    """Clear in-memory AI rate-limit buckets (for isolated tests)."""
    with _rate_lock:
        _minute_buckets.clear()
        _day_buckets.clear()


def sanitize_text(value: Optional[str], max_length: int = 500, multiline: bool = False) -> str:
    """Strip unsafe ASCII control characters and enforce a strict max length."""
    if value is None:
        return ""
    pattern = _CONTROL_CHARS_MULTILINE if multiline else _CONTROL_CHARS_SINGLE_LINE
    cleaned = pattern.sub("", str(value)).strip()
    return cleaned[:max_length]


def get_allowed_media_hosts() -> set[str]:
    """Return explicit allowlist of HTTPS media hosts including the configured Supabase host."""
    hosts = set(DEFAULT_ALLOWED_MEDIA_HOSTS)
    sb_url = os.environ.get("SUPABASE_URL", "").strip()
    if sb_url:
        try:
            host = (urlparse(sb_url).hostname or "").lower()
            if host:
                hosts.add(host)
        except Exception:
            pass
    extra = os.environ.get("ALLOWED_MEDIA_HOSTS", "").strip()
    if extra:
        for h in extra.split(","):
            clean_h = h.strip().lower()
            if clean_h:
                hosts.add(clean_h)
    return hosts


def is_safe_media_url(url: Optional[str], allow_relative: bool = True) -> bool:
    """Validate that a stored/returned media URL is strictly https:// or a safe relative /exercises/ path."""
    if not url:
        return False
    raw = str(url).strip()
    if not raw or _CONTROL_CHARS_SINGLE_LINE.search(raw):
        return False
    if allow_relative and raw.startswith("/exercises/") and ".." not in raw and "\\" not in raw:
        return True
    try:
        parsed = urlparse(raw)
    except Exception:
        return False
    if parsed.scheme.lower() != "https":
        return False
    if not parsed.hostname or parsed.username or parsed.password:
        return False
    return True


def is_allowed_fetch_url(url: Optional[str]) -> bool:
    """Strict SSRF guard for server-side HTTP fetches (HTTPS only, allowlisted host, no IPs)."""
    if not is_safe_media_url(url, allow_relative=False):
        return False
    parsed = urlparse(str(url).strip())
    host = (parsed.hostname or "").lower()
    if not host or host in {"localhost"} or host.endswith(".local"):
        return False
    try:
        ipaddress.ip_address(host)
        return False
    except ValueError:
        pass
    return host in get_allowed_media_hosts()


def format_untrusted_data(tag: str, content: str) -> str:
    """Frame untrusted user text inside XML-style delimiters to resist prompt injection."""
    safe_tag = re.sub(r"[^a-z0-9_]", "", tag.lower()) or "user_input"
    safe_content = (content or "").replace(f"</{safe_tag}>", f"[/{safe_tag}]")
    return f"<{safe_tag}>\n{safe_content}\n</{safe_tag}>"


def check_ai_rate_limit(
    user_id: str,
    scope: str = "ai",
    per_minute: int = 20,
    per_day: int = 200,
    supabase=None,
) -> None:
    """Enforce per-user sliding-window limits on AI endpoints (in-memory + optional Postgres RPC)."""
    now = time.monotonic()
    key = f"{user_id}:{scope}"
    minute_cutoff = now - 60.0
    day_cutoff = now - 86400.0

    with _rate_lock:
        if len(_minute_buckets) > 4096:
            _minute_buckets.clear()
        if len(_day_buckets) > 4096:
            _day_buckets.clear()

        mb = _minute_buckets.setdefault(key, deque())
        while mb and mb[0] <= minute_cutoff:
            mb.popleft()
        if len(mb) >= per_minute:
            raise HTTPException(
                status_code=429,
                detail="Too many AI requests. Please wait a minute and try again.",
            )

        db = _day_buckets.setdefault(key, deque())
        while db and db[0] <= day_cutoff:
            db.popleft()
        if len(db) >= per_day:
            raise HTTPException(
                status_code=429,
                detail="Daily AI request limit reached. Please try again tomorrow.",
            )

        mb.append(now)
        db.append(now)

    # Optional distributed enforcement across Modal replicas when enabled
    if supabase is not None and os.environ.get("ENABLE_DB_RATE_LIMIT", "").strip() == "1":
        try:
            rpc_res = supabase.rpc(
                "check_ai_rate_limit",
                {
                    "p_user_id": user_id,
                    "p_scope": scope,
                    "p_max_per_minute": per_minute,
                    "p_max_per_day": per_day,
                },
            ).execute()
            if rpc_res.data is False:
                raise HTTPException(
                    status_code=429,
                    detail="Too many AI requests. Please wait and try again.",
                )
        except HTTPException:
            raise
        except Exception as exc:
            # Fail open on RPC unavailability so core app remains reachable
            print(f"DB rate limit check skipped for {scope}: {exc}")
