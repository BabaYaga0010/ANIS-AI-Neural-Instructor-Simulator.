"""Resolve AI config for the single profile: profile keys first, env keys second.

Returns dict: {assistant: {endpoint, model, key, source}, vlm: {...}}
source is 'profile' | 'env' | None (no key configured).
"""
from sqlmodel import select

from . import config, crypto
from .models import AiSettings

_PLACEHOLDERS = {"", "placeholder-assistant-key", "placeholder-vlm-key"}


def get_ai_settings(db, profile_id: int) -> AiSettings | None:
    return db.exec(select(AiSettings).where(AiSettings.profile_id == profile_id)).first()


def _env_assistant():
    key = config.ASSISTANT_API_KEY if config.ASSISTANT_API_KEY not in _PLACEHOLDERS else ""
    return {"endpoint": config.ASSISTANT_API_BASE, "model": config.ASSISTANT_MODEL,
            "key": key, "source": "env" if key else None}


def _env_vlm():
    key = config.VLM_API_KEY if config.VLM_API_KEY not in _PLACEHOLDERS else ""
    return {"endpoint": config.VLM_API_BASE, "model": config.VLM_MODEL,
            "key": key, "source": "env" if key else None}


def resolve(db, profile_id: int) -> dict:
    s = get_ai_settings(db, profile_id)
    out = {}
    for which, env_fn, ep_f, model_f, key_f in (
        ("assistant", _env_assistant, "assistant_endpoint", "assistant_model", "assistant_key_enc"),
        ("vlm", _env_vlm, "vlm_endpoint", "vlm_model", "vlm_key_enc"),
    ):
        env = env_fn()
        prof_key = crypto.decrypt(getattr(s, key_f)) if s and getattr(s, key_f) else None
        if s and prof_key:
            out[which] = {"endpoint": getattr(s, ep_f) or env["endpoint"],
                          "model": getattr(s, model_f) or env["model"],
                          "key": prof_key, "source": "profile"}
        else:
            out[which] = env
    return out


def chat_url(endpoint: str) -> str:
    ep = (endpoint or "").rstrip("/")
    if ep.endswith("/chat/completions"):
        return ep
    return ep + "/chat/completions"


def models_url(endpoint: str) -> str:
    ep = (endpoint or "").rstrip("/")
    if ep.endswith("/chat/completions"):
        ep = ep[: -len("/chat/completions")]
    return ep + "/models"
