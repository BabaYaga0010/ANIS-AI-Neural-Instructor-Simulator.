import json

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlmodel import select

from .. import config
from ..db import (
    engine,  # noqa: F401  (used implicitly for chat_fts)
    get_session,
)
from ..deps import current_user
from ..models import ChatLog, LessonNote, Module, Session, TranscriptSegment, User

router = APIRouter(prefix="/api/sessions", tags=["sessions"])


def session_item(db, s: Session):
    mod = db.get(Module, s.module_id)
    return {"id": s.id, "module_id": s.module_id, "module_code": mod.code if mod else None,
            "title": s.title, "date": s.date, "duration_s": s.duration_s,
            "participants": s.participants, "status": s.status, "language": s.language,
            "summary_preview": s.summary_preview, "score": s.score,
            "has_bbb": bool((s.duration_s or 0) > 0)}


@router.get("")
def list_sessions(module_id: int | None = None, status: str | None = None,
                  q: str | None = None, limit: int = Query(50, le=100), offset: int = 0,
                  user: User = Depends(current_user), db=Depends(get_session)):
    stmt = select(Session)
    if module_id:
        stmt = stmt.where(Session.module_id == module_id)
    if status:
        stmt = stmt.where(Session.status == status)
    if q:
        stmt = stmt.where(Session.title.contains(q))
    total = len(db.exec(stmt).all())
    items = db.exec(stmt.order_by(Session.date.desc()).offset(offset).limit(limit)).all()
    return {"items": [session_item(db, s) for s in items], "total": total}


@router.get("/{session_id}")
def get_session_detail(session_id: int, user: User = Depends(current_user), db=Depends(get_session)):
    s = db.get(Session, session_id)
    if s is None:
        raise HTTPException(404, detail={"error": {"code": "not_found", "message": "Session not found"}})
    mod = db.get(Module, s.module_id)
    return {
        "meta": {"id": s.id, "module_id": s.module_id, "module_code": mod.code if mod else None,
                 "title": s.title, "date": s.date, "duration_s": s.duration_s,
                 "participants": s.participants, "status": s.status, "recording_id": s.recording_id},
        "summary_md": s.summary_md,
        "key_points": json.loads(s.key_points or "[]"),
        "homework": json.loads(s.homework or "[]"),
        "share_windows": json.loads(s.share_windows or "[]"),
        "qa_log": json.loads(s.qa_log or "[]"),
        "language": s.language,
    }


@router.get("/{session_id}/timeline")
def timeline(session_id: int, user: User = Depends(current_user), db=Depends(get_session)):
    s = db.get(Session, session_id)
    if s is None:
        raise HTTPException(404, detail={"error": {"code": "not_found", "message": "Session not found"}})
    windows = json.loads(s.share_windows or "[]")
    segs = db.exec(select(TranscriptSegment).where(TranscriptSegment.session_id == session_id)
                   .order_by(TranscriptSegment.start_s)).all()
    out = []
    for w in windows:
        snippet = next((sg.text for sg in segs if sg.start_s >= w["start_s"]), "")
        out.append({"t_s": w["start_s"], "window": {"start_s": w["start_s"], "end_s": w["end_s"]},
                    "snippet_text": snippet[:300]})
    if not out:  # no windows: fall back to transcript quarters
        for sg in segs[:: max(1, len(segs) // 8 or 1)][:8]:
            out.append({"t_s": sg.start_s, "window": None, "snippet_text": sg.text[:300]})
    return out



@router.delete("/{session_id}/recording", status_code=204)
def detach_recording(session_id: int, user: User = Depends(current_user), db=Depends(get_session)):
    """Unbind BBB recording: wipes derived artifacts (transcript, notes, chat, digest).
    Keeps the séance itself and any uploaded documents."""
    s = db.get(Session, session_id)
    if s is None:
        raise HTTPException(404, detail={"error": {"code": "not_found", "message": "Session not found"}})
    for t in db.exec(select(TranscriptSegment).where(TranscriptSegment.session_id == session_id)).all():
        db.delete(t)
    for n in db.exec(select(LessonNote).where(LessonNote.session_id == session_id)).all():
        db.delete(n)
    for c in db.exec(select(ChatLog).where(ChatLog.session_id == session_id)).all():
        db.delete(c)
    s.recording_id = None
    s.duration_s = 0.0
    s.participants = ""
    s.date = ""
    s.share_windows = "[]"
    s.key_points = "[]"
    s.homework = "[]"
    s.qa_log = "[]"
    s.summary_md = "Fiche détachée — collez un nouvel enregistrement BBB pour générer une fiche."
    s.summary_preview = ""
    s.score = 0
    db.add(s)
    db.commit()
    # chat_fts is a raw virtual table — clean directly
    import sqlite3
    try:
        with sqlite3.connect(config.DB_PATH) as con:
            con.execute("DELETE FROM chat_fts WHERE session_id=?", (session_id,))
            con.commit()
    except Exception:
        pass


class SessionIn(BaseModel):
    module_id: int
    title: str
    date: str | None = None


@router.post("", status_code=201)
def create_session_manual(body: SessionIn, user: User = Depends(current_user), db=Depends(get_session)):
    """Maak handmatig een séance aan binnen een module (bv. voordat er documenten/chats aan komen)."""
    title = body.title.strip()
    if not title:
        raise HTTPException(400, detail={"error": {"code": "validation", "message": "Titre vide"}})
    mod = db.get(Module, body.module_id)
    if mod is None:
        raise HTTPException(404, detail={"error": {"code": "not_found", "message": "Module introuvable"}})
    sess = Session(module_id=mod.id, recording_id=None, title=title,
                   date=(body.date or "").strip(), duration_s=0.0, participants="",
                   status="ready", language="fr",
                   summary_md="Séance créée manuellement.", summary_preview="",
                   key_points="[]", homework="[]", share_windows="[]", qa_log="[]")
    db.add(sess)
    db.commit()
    db.refresh(sess)
    return session_item(db, sess)
