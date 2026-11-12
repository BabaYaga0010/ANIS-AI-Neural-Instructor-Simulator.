from fastapi import APIRouter, Depends
from sqlmodel import func, select

from ..db import get_session
from ..deps import require_admin
from ..models import BudgetLedger, Session, User

router = APIRouter(prefix="/api", tags=["admin"])


@router.get("/health")
def health(db=Depends(get_session)):
    from sqlmodel import text
    try:
        db.exec(text("SELECT 1"))
        return {"status": "ok", "version": "1.0.0", "db": "ok"}
    except Exception:
        from fastapi.responses import JSONResponse
        return JSONResponse(status_code=503, content={"status": "degraded", "version": "1.0.0", "db": "error"})


@router.get("/stats")
def stats(user: User = Depends(require_admin), db=Depends(get_session)):
    users = db.exec(select(func.count(User.id))).one()
    sessions = db.exec(select(func.count(Session.id))).one()
    tokens = db.exec(select(func.coalesce(func.sum(BudgetLedger.tokens), 0))).one()
    return {"users": users, "sessions": sessions, "tokens_spent": tokens}
