from fastapi import APIRouter, Depends
from sqlmodel import select

from ..db import get_session
from ..deps import current_user
from ..models import Module, User

router = APIRouter(prefix="/api/modules", tags=["modules"])


@router.get("")
def list_modules(user: User = Depends(current_user), db=Depends(get_session)):
    mods = db.exec(select(Module)).all()
    return [{"id": m.id, "code": m.code, "name": m.name, "professor": m.professor, "color": m.color}
            for m in mods]
