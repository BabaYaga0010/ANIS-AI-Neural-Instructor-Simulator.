from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import select

from ..db import get_session
from ..deps import rate_limit
from ..models import Document, Module, Session, TranscriptSegment, User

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
    persona_md: Optional[str] = None


def module_out(m: Module):
    return {"id": m.id, "code": m.code, "name": m.name,
            "professor": m.professor, "professor_email": m.professor_email,
            "support_note": m.support_note, "color": m.color,
            "semester": m.semester, "description": m.description,
            "persona_md": m.persona_md or "", "persona_ready": bool((m.persona_md or "").strip())}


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


class PersonaIn(BaseModel):
    force: bool = False  # regenerate even if persona_md exists


@router.post("/{module_id}/persona")
def generate_persona(module_id: int, body: PersonaIn | None = None,
                     user: User = Depends(rate_limit), db=Depends(get_session)):
    """Build (or reuse) a professor STYLE profile from this module's séance content.
    Evidence-constrained: anything not observable in the corpus is marked '(non observable)'."""
    import httpx

    from .. import ai_keys
    m = db.get(Module, module_id)
    if m is None:
        err(404, "not_found", "Module not found")
    if (m.persona_md or "").strip() and not (body and body.force):
        return {"cached": True, "persona_md": m.persona_md}
    cfg = ai_keys.resolve(db, user.id)["assistant"]
    if not cfg.get("key"):
        err(400, "no_key", "Clé assistant non configurée dans Parametres → Clés IA")
    # corpus: digest + first verbatim lines per séance
    parts = [f"MODULE : {m.code} · {m.name}\nPROFESSEUR : {m.professor or '(non renseigné)'}\n"]
    sessions = db.exec(select(Session).where(Session.module_id == module_id).order_by(Session.date)).all()
    if not sessions:
        err(400, "empty", "Aucune séance ingérée pour ce module — ingestion requise d'abord")
    for sess in sessions:
        digest = (sess.summary_md or "").strip()
        segs = db.exec(select(TranscriptSegment).where(TranscriptSegment.session_id == sess.id)
                       .order_by(TranscriptSegment.start_s).limit(40)).all()
        lines = [f"t={int(sg.start_s)}s {sg.text.strip()}" for sg in segs if (sg.text or "").strip()]
        date_str = sess.date if isinstance(sess.date, str) else (sess.date.strftime('%Y-%m-%d') if sess.date else '')
        block = f"\n=== Séance: {sess.title} ({date_str}) ===\n"
        block += (digest[:2500] + "\n") if digest else "(pas de digest)\n"
        block += "Transcription verbatim (extrait) :\n" + "\n".join(lines[:30])
        parts.append(block)
    corpus = "\n".join(parts)[:9000]
    prompt = f"""Tu es un analyste de pédagogie universitaire. À partir UNIQUEMENT du corpus ci-dessous (extraits de séances BBB), rédige le profil STYLE de {m.professor or 'le professeur'} pour le module {m.code} · {m.name}, en français, MAX 220 mots.
INTERDITS : n'invente rien ; ne décris pas le contenu du cours ; si une section n'est pas observable, écris « (non observable) ».
Sections demandées, avec ces titres exacts (Markdown ##) :
## Rituels d'ouverture
## Ton & registre
## Vocabulaire & tics de langage
## Comment il construit une explication
## Comment il traite les questions des étudiants
## Langue(s) & alternance
## Ce qui revient souvent
Chaque section : 1 à 3 lignes seulement. Terminé.

CORPUS :
{{corpus}}""".replace("{{corpus}}", corpus)
    try:
        r = httpx.post(ai_keys.chat_url(cfg["endpoint"]),
                       headers={"Authorization": f"Bearer {cfg['key']}"},
                       json={"model": cfg["model"],
                             "messages": [{"role": "user", "content": prompt}],
                             "max_tokens": 900, "temperature": 0.2},
                       timeout=120)
        r.raise_for_status()
        persona = r.json()["choices"][0]["message"]["content"].strip()
    except httpx.HTTPStatusError as e:
        body = (e.response.text or "")[:250].replace(cfg["key"], "***")
        err(502, "provider", f"Provider a refusé (HTTP {e.response.status_code}) : {body}")
    except Exception as e:
        err(502, "provider", f"Génération du profil impossible : {e}")
    m.persona_md = persona
    db.add(m)
    db.commit()
    return {"cached": False, "persona_md": persona}
