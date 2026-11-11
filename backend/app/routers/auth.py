import secrets
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, EmailStr
from sqlmodel import select

from .. import config
from ..db import get_session
from ..deps import current_user
from ..models import Enrollment, Module, User
from ..security import create_token, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])


def err(code, message, status=400):
    return HTTPException(status, detail={"error": {"code": code, "message": message}})


class SignupIn(BaseModel):
    email: EmailStr
    password: str
    full_name: str


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class MePatch(BaseModel):
    accent: str | None = None
    lang: str | None = None


class OnboardIn(BaseModel):
    module_ids: list[int]


def user_out(db, u: User):
    mods = db.exec(select(Enrollment.module_id).where(Enrollment.user_id == u.id)).all()
    return {"id": u.id, "email": u.email, "full_name": u.full_name, "role": u.role,
            "accent": u.accent, "lang": u.lang, "onboarded": u.onboarded,
            "verified": u.verified, "modules": list(mods)}


@router.post("/signup", status_code=201)
def signup(body: SignupIn, db=Depends(get_session)):
    email = body.email.lower()
    if not email.endswith("@supmti.ac.ma"):
        raise err("invalid_email", "Seuls les emails @supmti.ac.ma sont acceptés", 400)
    if len(body.password) < 10:
        raise err("weak_password", "Mot de passe: 10 caractères minimum", 400)
    if db.exec(select(User).where(User.email == email)).first():
        raise err("duplicate", "Un compte existe déjà avec cet email", 409)
    token = secrets.token_urlsafe(32)
    role = "admin" if email in config.ADMIN_EMAILS else "student"
    u = User(email=email, full_name=body.full_name.strip(), password_hash=hash_password(body.password),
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
    u = db.exec(select(User).where(User.email == body.email.lower())).first()
    if u is None or not verify_password(body.password, u.password_hash):
        raise err("bad_credentials", "Email ou mot de passe incorrect", 401)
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
    db.add(user)
    db.commit()
    return user_out(db, user)


@router.post("/onboard")
def onboard(body: OnboardIn, user: User = Depends(current_user), db=Depends(get_session)):
    valid = db.exec(select(Module.id).where(Module.id.in_(body.module_ids))).all()
    for mid in valid:
        if not db.get(Enrollment, (user.id, mid)):
            db.add(Enrollment(user_id=user.id, module_id=mid))
    user.onboarded = True
    db.add(user)
    db.commit()
    return user_out(db, user)
