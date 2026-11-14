import json
import re

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import select

from .. import ai_keys, drills
from ..db import get_session
from ..deps import check_budget, rate_limit, record_tokens
from ..models import QuizCache, Session, User

router = APIRouter(prefix="/api/revision", tags=["quiz"])


class QuizIn(BaseModel):
    session_id: int
    n: int = 4


@router.post("/quiz")
def quiz(body: QuizIn, user: User = Depends(rate_limit), db=Depends(get_session)):
    check_budget(db, user.id)
    n = max(1, min(body.n, 10))
    cached = db.exec(select(QuizCache).where(QuizCache.session_id == body.session_id)).first()
    if cached:
        return {"quiz": json.loads(cached.payload), "cached": True}
    s = db.get(Session, body.session_id)
    if s is None:
        raise HTTPException(404, detail={"error": {"code": "not_found", "message": "Session not found"}})
    points = json.loads(s.key_points or "[]")
    digest = s.summary_md or ""
    cfg = ai_keys.resolve(db, user.id)["assistant"]
    quiz_items = drills.build_quiz(digest, points, cfg, n=n)
    if not quiz_items:
        quiz_items = [{"q": "Séance encore vide — extrayez d'abord le lien BBB.",
                       "choices": ["OK", "OK", "OK", "OK"], "answer_idx": 0,
                       "explanation": "Aucun transcript ni note LLM pour l'instant."}]
    db.add(QuizCache(session_id=s.id, payload=json.dumps(quiz_items, ensure_ascii=False)))
    record_tokens(db, user.id, 0)
    db.commit()
    return {"quiz": quiz_items, "cached": False, "mode": "llm-drills" if cfg.get("key") else "deterministic"}


@router.get("/anki-export")
def anki_export(session_id: int, user: User = Depends(rate_limit), db=Depends(get_session)):
    from fastapi.responses import PlainTextResponse

    from .. import drills as drills_mod
    s = db.get(Session, session_id)
    if s is None:
        raise HTTPException(404, detail={"error": {"code": "not_found", "message": "Session not found"}})
    digest = s.summary_md or "|/|"
    deck = drills_mod.anki_deck(digest, json.loads(s.key_points or "[]"))
             # citation sources for Anki as plain text
    deck = '# Virtual Teacher — BD1 Big Data · Carnet de révision\n' + deck
    safe = re.sub(r"[^A-Za-z0-9-]+", "_", s.title or "seance")[:60]
    return PlainTextResponse(
        deck,
        media_type="text/plain; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{safe}_anki.txt"'})
