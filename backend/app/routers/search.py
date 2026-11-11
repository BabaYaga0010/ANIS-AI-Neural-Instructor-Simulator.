from fastapi import APIRouter, Depends
from sqlmodel import select

from ..db import get_session
from ..deps import current_user
from ..models import Document, LessonNote, Session, User

router = APIRouter(prefix="/api", tags=["search"])


@router.get("/search")
def search(q: str = "", module_id: int | None = None,
           user: User = Depends(current_user), db=Depends(get_session)):
    q = q.strip()
    sessions, documents, notes = [], [], []
    if q:
        s_stmt = select(Session).where(Session.title.contains(q))
        if module_id:
            s_stmt = s_stmt.where(Session.module_id == module_id)
        sessions = [{"id": s.id, "title": s.title, "date": s.date, "module_id": s.module_id}
                    for s in db.exec(s_stmt).all()]
        d_stmt = select(Document).where(Document.filename.contains(q))
        if module_id:
            d_stmt = d_stmt.where(Document.module_id == module_id)
        documents = [{"id": d.id, "filename": d.filename, "type": d.type, "module_id": d.module_id}
                     for d in db.exec(d_stmt).all()]
        n_stmt = select(LessonNote).where(LessonNote.body.contains(q))
        notes = [{"id": n.id, "session_id": n.session_id, "t_s": n.t_s, "body": n.body[:300]}
                 for n in db.exec(n_stmt).all()]
    return {"sessions": sessions, "documents": documents, "notes": notes}
