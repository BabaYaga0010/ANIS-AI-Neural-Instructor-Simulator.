import json

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import select

from ..db import get_session
from ..deps import check_budget, rate_limit, record_tokens
from ..models import QuizCache, Session, TranscriptSegment, User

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
    segs = db.exec(select(TranscriptSegment).where(TranscriptSegment.session_id == s.id)
                   .order_by(TranscriptSegment.start_s)).all()
    points = json.loads(s.key_points or "[]")
    quiz_items = []
    # Deterministic mock quiz derived from session content (no ASSISTANT_API_KEY needed).
    for i in range(min(n, max(len(points), 1))):
        if points:
            kp = points[i % len(points)]
            quiz_items.append({
                "q": f"Concernant « {kp[:80]} » — quelle affirmation est correcte ? (démo)",
                "choices": [kp, "Aucune des propositions", "Hors sujet", "Pas couvert en classe"],
                "answer_idx": 0,
                "explanation": f"Point clé de la séance [t={i * 60}s] : {kp[:200]}",
            })
    while len(quiz_items) < n and segs:
        seg = segs[(len(quiz_items) * 7) % len(segs)]
        snippet = " ".join(seg.text.split())[:100]
        quiz_items.append({
            "q": f"À t={int(seg.start_s)}s, le professeur aborde quel sujet ? (démo)",
            "choices": [snippet or "…", "Un tout autre sujet", "Rien de particulier", "Pas couvert en classe"],
            "answer_idx": 0,
            "explanation": f"Extrait du transcript [t={int(seg.start_s)}s].",
        })
    if not quiz_items:  # empty session: honest placeholder, clearly marked
        quiz_items = [{"q": "Contenu insuffisant pour générer un quiz (démo).",
                       "choices": ["OK", "OK", "OK", "OK"], "answer_idx": 0,
                       "explanation": "La séance ne contient ni points clés ni transcript."}]
    db.add(QuizCache(session_id=s.id, payload=json.dumps(quiz_items, ensure_ascii=False)))
    record_tokens(db, user.id, 0)  # mock path: 0 tokens
    db.commit()
    return {"quiz": quiz_items, "cached": False, "mode": "demo-answer", "tokens_used": 0}
