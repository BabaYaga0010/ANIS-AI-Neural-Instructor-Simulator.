import re
from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from .. import ai_keys, crypto
from ..db import get_session
from ..deps import check_budget, current_user, record_tokens
from ..models import AiSettings, User

router = APIRouter(prefix="/api/settings", tags=["settings"])


def err(code, message, status=400):
    return HTTPException(status, detail={"error": {"code": code, "message": message}})


class AiSideIn(BaseModel):
    endpoint: str | None = None
    model: str | None = None
    api_key: str | None = None  # "" clears the stored key


class AiSettingsIn(BaseModel):
    assistant: AiSideIn | None = None
    vlm: AiSideIn | None = None


class TestIn(BaseModel):
    which: str  # "assistant" | "vlm"


def _get_or_create(db, profile_id: int) -> AiSettings:
    s = ai_keys.get_ai_settings(db, profile_id)
    if s is None:
        s = AiSettings(profile_id=profile_id)
        db.add(s)
        db.commit()
        db.refresh(s)
    return s


def _side_out(s: AiSettings | None, which: str) -> dict:
    # Report the PROFILE configuration only (env fallback keys stay developer-only,
    # never reveal their hints to the user).
    env = ai_keys._env_assistant() if which == "assistant" else ai_keys._env_vlm()
    ep = getattr(s, f"{which}_endpoint", "") if s else ""
    model = getattr(s, f"{which}_model", "") if s else ""
    enc = getattr(s, f"{which}_key_enc", "") if s else ""
    plain = crypto.decrypt(enc) if enc else None
    return {"endpoint": ep or env["endpoint"], "model": model or env["model"],
            "has_key": bool(plain),
            "key_hint": crypto.key_hint(plain) if plain else ""}


@router.get("/ai")
def get_ai(user: User = Depends(current_user), db=Depends(get_session)):
    s = ai_keys.get_ai_settings(db, user.id)
    return {"assistant": _side_out(s, "assistant"), "vlm": _side_out(s, "vlm")}


@router.put("/ai")
def put_ai(body: AiSettingsIn, user: User = Depends(current_user), db=Depends(get_session)):
    s = _get_or_create(db, user.id)
    for which in ("assistant", "vlm"):
        side = getattr(body, which)
        if side is None:
            continue
        if side.endpoint is not None:
            ep = side.endpoint.strip()
            # tolerate "@url:`https://…`" style pastes: keep the first URL token
            m = re.search(r"https?://[^\s'\"`]+", ep)
            if m:
                ep = m.group(0)
            setattr(s, f"{which}_endpoint", ep)
        if side.model is not None:
            setattr(s, f"{which}_model", side.model.strip())
        if side.api_key is not None:
            if side.api_key == "":
                setattr(s, f"{which}_key_enc", "")
            else:
                try:
                    setattr(s, f"{which}_key_enc", crypto.encrypt(side.api_key.strip()))
                except crypto.EncryptionNotConfigured as e:
                    raise err("encryption_not_configured", str(e), 500)
    s.updated_at = datetime.now(timezone.utc)
    db.add(s)
    db.commit()
    return get_ai(user, db)


@router.post("/ai/test")
def test_ai(body: TestIn, user: User = Depends(current_user), db=Depends(get_session)):
    which = body.which.strip().lower()
    if which not in ("assistant", "vlm"):
        raise err("validation", "which doit être 'assistant' ou 'vlm'", 400)
    check_budget(db, user.id)
    cfg = ai_keys.resolve(db, user.id)[which]
    if not cfg["key"]:
        return {"ok": False, "error": "no_key"}
    try:
        r = httpx.post(ai_keys.chat_url(cfg["endpoint"]),
                       headers={"Authorization": f"Bearer {cfg['key']}"},
                       json={"model": cfg["model"],
                             "messages": [{"role": "user", "content": "ping"}],
                             "max_tokens": 1},
                       timeout=10)
        r.raise_for_status()
        data = r.json()
        tokens = int(data.get("usage", {}).get("total_tokens", 1) or 1)
        record_tokens(db, user.id, tokens)
        return {"ok": True, "source": cfg["source"], "tokens_used": tokens}
    except Exception as e:
        msg = str(e)
        # never leak the key if the exception message contains it
        if cfg["key"] and cfg["key"] in msg:
            msg = msg.replace(cfg["key"], "***")
        return {"ok": False, "error": msg[:300], "source": cfg["source"]}


@router.post("/ai/models")
def list_models(body: TestIn, user: User = Depends(current_user), db=Depends(get_session)):
    """List models from an OpenAI-compatible provider (GET {base}/models)."""
    which = body.which.strip().lower()
    if which not in ("assistant", "vlm"):
        raise err("validation", "which doit être 'assistant' ou 'vlm'", 400)
    cfg = ai_keys.resolve(db, user.id)[which]
    if not cfg["key"]:
        return {"ok": False, "error": "no_key", "models": []}
    try:
        r = httpx.get(ai_keys.models_url(cfg["endpoint"]),
                      headers={"Authorization": f"Bearer {cfg['key']}"},
                      timeout=15)
        r.raise_for_status()
        data = r.json()
        items = data.get("data", data if isinstance(data, list) else [])
        models = sorted({str(m.get("id")) for m in items if isinstance(m, dict) and m.get("id")})
        return {"ok": True, "models": models, "source": cfg["source"]}
    except Exception as e:
        msg = str(e)
        if cfg["key"] and cfg["key"] in msg:
            msg = msg.replace(cfg["key"], "***")
        return {"ok": False, "error": msg[:300], "models": [], "source": cfg["source"]}
