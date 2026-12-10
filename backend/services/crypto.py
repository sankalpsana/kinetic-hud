"""Symmetric encryption helpers for per-user Gemini API key storage."""

import os
from functools import lru_cache
from cryptography.fernet import Fernet, InvalidToken


def has_encryption_secret() -> bool:
    return bool(os.environ.get("KEY_ENCRYPTION_SECRET", "").strip())


@lru_cache(maxsize=2)
def _get_fernet(secret_value: str) -> Fernet:
    return Fernet(secret_value.encode("utf-8"))


def _require_fernet() -> Fernet:
    raw = os.environ.get("KEY_ENCRYPTION_SECRET", "").strip()
    if not raw:
        raise RuntimeError(
            "KEY_ENCRYPTION_SECRET is not configured on the backend server."
        )
    try:
        return _get_fernet(raw)
    except Exception as exc:
        raise RuntimeError(
            f"KEY_ENCRYPTION_SECRET is not a valid Fernet key: {exc}"
        ) from exc


def encrypt_secret(plaintext: str) -> str:
    """Encrypt a plaintext API key using the server's Fernet secret."""
    clean = plaintext.strip()
    if not clean:
        raise ValueError("Cannot encrypt an empty key")
    return _require_fernet().encrypt(clean.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str) -> str:
    """Decrypt a stored Fernet-encrypted API key."""
    if not ciphertext:
        raise ValueError("Missing ciphertext")
    try:
        return _require_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise ValueError("Failed to decrypt stored key with current server secret") from exc
