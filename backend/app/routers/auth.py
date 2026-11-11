import json
import re
import secrets
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, EmailStr
from sqlmodel import func, select

from .. import config
from ..db import get_session
from ..deps import current_user
from ..models import Enrollment, Module, User
from ..security import create_token, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])

USERNAME_RE = re.compile(r"^[a-zA-Z0-9_.-]{3,32}$")


def err(code, message, status=400):
    return HTTPException(status, detail={"error": {"code": code, "message": message}})


class SignupIn(BaseModel):
    username: str
    email: EmailStr
    password: str
    full_name: str | None = None


class LoginIn(BaseModel):
    username: str
    password: str


class StudyIn(BaseModel):
    year: str | None = None
    field: str | None = None
    modules: list[int] | None = None
    modules_interest: list[int] | None = None
    goals: list[str] | None = None
    level: str | None = None


class MePatch(BaseModel):
    accent: str | None = None
    lang: str | None = None
    study: StudyIn | None = None


class OnboardIn(BaseModel):
    study: StudyIn
    accent: str | None = None


def _study_out(u: User) -> dict | None:
    if not u.study:
        return None
    try:
        s = json.loads(u.study)
    except Exception:
        return None
    return {"year": s.get("year"), "field": s.get("field"),
            "modules_interest": s.get("modules_interest", s.get("modules", [])),
            "goals": s.get("goals", []), "level": s.get("level")}


def _study_store(s: StudyIn) -> str:
    data = s.model_dump(exclude_none=True)
    if "modules" in data and "modules_interest" not in data:
        data["modules_interest"] = data.pop("modules")
    data.pop("modules", None)
    return json.dumps(data, ensure_ascii=False)


def user_out(db, u: User):
    mods = db.exec(select(Enrollment.module_id).where(Enrollment.user_id == u.id)).all()
    return {"id": u.id, "username": u.username, "email": u.email, "full_name": u.full_name,
            "role": u.role, "accent": u.accent, "lang": u.lang, "onboarded": u.onboarded,
            "verified": u.verified, "modules": list(mods), "study": _study_out(u)}


def _has_profile(db) -> bool:
    return (db.exec(select(func.count(User.id))).one() or 0) > 0


@router.get("/status")
def status(db=Depends(get_session)):
    return {"has_profile": _has_profile(db)}


@router.post("/signup", status_code=201)
def signup(body: SignupIn, db=Depends(get_session)):
    if _has_profile(db):
        raise err("profile_exists", "Un profil existe déjà sur cette installation", 409)
    username = body.username.strip()
    if not USERNAME_RE.match(username):
        raise err("invalid_username", "Nom d'utilisateur: 3-32 caractères (lettres, chiffres, _ . -)", 400)
    email = body.email.lower()
    if config.SUPNTI_STRICT and not email.endswith("@supmti.ac.ma"):
        raise err("invalid_email", "Seuls les emails @supmti.ac.ma sont acceptés", 400)
    if len(body.password) < 10:
        raise err("weak_password", "Mot de passe: 10 caractères minimum", 400)
    token = secrets.token_urlsafe(32)
    role = "admin"  # single-profile install: the ONLY profile is the owner of this installation
    u = User(username=username, email=email, full_name=(body.full_name or "").strip(),
             password_hash=hash_password(body.password),
             role=role, verified=False, verify_token=token)
    db.add(u)
    db.commit()
    db.refresh(u)
    link = f"http://127.0.0.1:8010/api/auth/verify?token={token}"
    with open(config.DEV_INBOX, "a") as f:
        f.write(f"[{datetime.utcnow().isoformat()}] verify {email} -> {link}\n")
    return {"user": user_out(db, u)}


@router.get("/verify")
def verify(token: str, db=Depends(get_session)):
    u = db.exec(select(User).where(User.verify_token == token)).first()
    if u is None:
        raise err("invalid_token", "Lien de vérification invalide", 400)
    u.verified = True
    u.verify_token = None
    db.add(u)
    db.commit()
    return RedirectResponse("/login?verified=1", status_code=302)


@router.post("/login")
def login(body: LoginIn, db=Depends(get_session)):
    u = db.exec(select(User).where(User.username == body.username.strip())).first()
    if u is None or not verify_password(body.password, u.password_hash):
        raise err("bad_credentials", "Nom d'utilisateur ou mot de passe incorrect", 401)
    if not u.verified:
        raise err("unverified", "Compte non vérifié — consultez le lien de vérification", 403)
    return {"access_token": create_token(u.id), "token_type": "bearer", "user": user_out(db, u)}


@router.get("/me")
def me(user: User = Depends(current_user), db=Depends(get_session)):
    return user_out(db, user)


@router.patch("/me")
def patch_me(body: MePatch, user: User = Depends(current_user), db=Depends(get_session)):
    if body.accent is not None:
        user.accent = body.accent
    if body.lang is not None:
        user.lang = body.lang
    if body.study is not None:
        user.study = _study_store(body.study)
    db.add(user)
    db.commit()
    return user_out(db, user)


@router.post("/onboard")
def onboard(body: OnboardIn, user: User = Depends(current_user), db=Depends(get_session)):
    user.study = _study_store(body.study)
    if body.accent is not None:
        user.accent = body.accent
    module_ids = body.study.modules or body.study.modules_interest or []
    valid = db.exec(select(Module.id).where(Module.id.in_(module_ids))).all() if module_ids else []
    for mid in valid:
        if not db.get(Enrollment, (user.id, mid)):
            db.add(Enrollment(user_id=user.id, module_id=mid))
    user.onboarded = True
    db.add(user)
    db.commit()
    return user_out(db, user)
