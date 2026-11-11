"""Fernet encryption for per-profile AI keys at rest. Key from env VT_ENCRYPTION_KEY."""
from cryptography.fernet import Fernet

from . import config


class EncryptionNotConfigured(RuntimeError):
    pass


def _fernet() -> Fernet:
    key = config.VT_ENCRYPTION_KEY
    if not key:
        raise EncryptionNotConfigured("VT_ENCRYPTION_KEY is not set")
    try:
        return Fernet(key.encode() if isinstance(key, str) else key)
    except Exception as e:
        raise EncryptionNotConfigured(f"VT_ENCRYPTION_KEY is not a valid Fernet key: {e}") from e


def encrypt(plaintext: str) -> str:
    return _fernet().encrypt(plaintext.encode()).decode()


def decrypt(token: str) -> str | None:
    try:
        return _fernet().decrypt(token.encode()).decode()
    except Exception:
        return None


def key_hint(plaintext: str) -> str:
    if not plaintext:
        return ""
    if len(plaintext) <= 8:
        return "****"
    return f"{plaintext[:4]}…{plaintext[-4:]}"
