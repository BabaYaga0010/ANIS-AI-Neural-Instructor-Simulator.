from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import select

from ..db import get_session
from ..deps import rate_limit
from ..models import Document, Module, Session, User

router = APIRouter(prefix="/api/modules", tags=["modules"])


class ModuleIn(BaseModel):
    code: str
    name: str
    professor: Optional[str] = None
    professor_email: Optional[str] = None
    support_note: Optional[str] = None
    color: Optional[str] = None
    semester: Optional[str] = None
    description: Optional[str] = None


class ModulePatch(BaseModel):
    code: Optional[str] = None
    name: Optional[str] = None
    professor: Optional[str] = None
    professor_email: Optional[str] = None
    support_note: Optional[str] = None
    color: Optional[str] = None
    semester: Optional[str] = None
    description: Optional[str] = None


def module_out(m: Module):
    return {"id": m.id, "code": m.code, "name": m.name,
            "professor": m.professor, "professor_email": m.professor_email,
            "support_note": m.support_note, "color": m.color,
            "semester": m.semester, "description": m.description}


def err(status: int, code: str, message: str):
    raise HTTPException(status, detail={"error": {"code": code, "message": message}})


def norm_code(code: str) -> str:
    c = (code or "").strip().upper()
    if not c:
        err(400, "validation", "code is required")
    return c


@router.get("")
def list_modules(user: User = Depends(rate_limit), db=Depends(get_session)):
    mods = db.exec(select(Module).order_by(Module.code)).all()
    return [module_out(m) for m in mods]


@router.post("", status_code=201)
def create_module(body: ModuleIn, user: User = Depends(rate_limit), db=Depends(get_session)):
    code = norm_code(body.code)
    name = (body.name or "").strip()
    if not name:
        err(400, "validation", "name is required")
    if db.exec(select(Module).where(Module.code == code)).first():
        err(409, "duplicate", f"Module code {code} already exists")
    m = Module(code=code, name=name,
               professor=(body.professor or "").strip(),
               professor_email=body.professor_email,
               support_note=body.support_note,
               color=(body.color or "#3b82f6").strip() or "#3b82f6",
               semester=body.semester,
               description=body.description)
    db.add(m)
    db.commit()
    db.refresh(m)
    return module_out(m)


@router.patch("/{module_id}")
def update_module(module_id: int, body: ModulePatch,
                  user: User = Depends(rate_limit), db=Depends(get_session)):
    m = db.get(Module, module_id)
    if m is None:
        err(404, "not_found", "Module not found")
    data = body.model_dump(exclude_unset=True)
    if "code" in data and data["code"] is not None:
        code = norm_code(data["code"])
        clash = db.exec(select(Module).where(Module.code == code, Module.id != m.id)).first()
        if clash:
            err(409, "duplicate", f"Module code {code} already exists")
        data["code"] = code
    if "name" in data and data["name"] is not None:
        data["name"] = data["name"].strip()
        if not data["name"]:
            err(400, "validation", "name must not be empty")
    if "professor" in data and data["professor"] is not None:
        data["professor"] = data["professor"].strip()
    for k, v in data.items():
        setattr(m, k, v)
    db.add(m)
    db.commit()
    db.refresh(m)
    return module_out(m)


@router.delete("/{module_id}", status_code=204)
def delete_module(module_id: int, user: User = Depends(rate_limit), db=Depends(get_session)):
    m = db.get(Module, module_id)
    if m is None:
        err(404, "not_found", "Module not found")
    n_sessions = len(db.exec(select(Session.id).where(Session.module_id == module_id)).all())
    n_docs = len(db.exec(select(Document.id).where(Document.module_id == module_id)).all())
    if n_sessions or n_docs:
        err(409, "module_in_use",
            f"Module referenced by {n_sessions} session(s) and {n_docs} document(s)")
    db.delete(m)
    db.commit()
    return None
