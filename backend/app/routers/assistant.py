"""AI chat sessions: persistent, per-profile conversations with scope (Général / module / séance).

History is per chat session; the LLM prompt gets the rolling last-10-turn window plus fresh RAG.
"""
import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import select

from .. import ai_keys, memory, rag
from ..db import get_session
from ..deps import check_budget, current_user, rate_limit, record_tokens, remaining_budget
from ..models import ChatMessage, ChatSession, Module, Session, User

router = APIRouter(prefix="/api/assistant", tags=["assistant"])


def err(code, message, status=400):
    return HTTPException(status, detail={"error": {"code": code, "message": message}})


class SessionIn(BaseModel):
    title: str | None = None
    module_id: int | None = None
    session_id: int | None = None
    model: str | None = None  # per-conversation AI model override ("" = default from Settings)
    think: str | None = None  # "" off | low | medium | high


class RenameIn(BaseModel):
    title: str | None = None
    model: str | None = None  # "" clears the override back to Settings default
    think: str | None = None  # "" off | low | medium | high


class MessageIn(BaseModel):
    question: str
    model: str | None = None  # one-off override for THIS message
    think: str | None = None  # one-off reflection level for THIS message


def _owned(db, chat_id: int, user: User) -> ChatSession:
    cs = db.get(ChatSession, chat_id)
    if cs is None or cs.profile_id != user.id:
        raise err("not_found", "Conversation introuvable", 404)
    return cs


def _msg_out(m: ChatMessage) -> dict:
    try:
        sources = json.loads(m.sources or "[]")
    except Exception:
        sources = []
    return {"id": m.id, "role": m.role, "content": m.content, "sources": sources,
            "mode": m.mode, "tokens_used": m.tokens_used, "created_at": m.created_at.isoformat()}


def _session_out(db, cs: ChatSession, with_preview: bool = True) -> dict:
    msgs = db.exec(select(ChatMessage).where(ChatMessage.chat_session_id == cs.id)
                   .order_by(ChatMessage.created_at)).all()
    mod = db.get(Module, cs.scope_module_id) if cs.scope_module_id else None
    sess = db.get(Session, cs.scope_session_id) if cs.scope_session_id else None
    scope_label = (f"{mod.code} · {mod.name}" if mod else "Général")
    if sess is not None:
        scope_label = f"{scope_label} · {sess.title}"
    out = {"id": cs.id, "title": cs.title, "scope_module_id": cs.scope_module_id,
           "scope_session_id": cs.scope_session_id,
           "scope_label": scope_label,
           "scope_module_code": mod.code if mod else None,
           "scope_module_name": mod.name if mod else None,
           "scope_session_title": sess.title if sess else None,
           "message_count": len(msgs),
           "created_at": cs.created_at.isoformat(), "updated_at": cs.updated_at.isoformat(),
           "model_override": cs.model_override or "", "think_level": cs.think_level or ""}
    if with_preview and msgs:
        out["preview"] = " ".join(msgs[-1].content.split())[:120]
    return out


@router.get("/sessions")
def list_sessions(module_id: int | None = None, session_id: int | None = None, user: User = Depends(current_user), db=Depends(get_session)):
    q = select(ChatSession).where(ChatSession.profile_id == user.id)
    if module_id is not None:
        q = q.where(ChatSession.scope_module_id == module_id)
    if session_id is not None:
        q = q.where(ChatSession.scope_session_id == session_id)
    q = q.order_by(ChatSession.updated_at.desc())
    return [_session_out(db, cs) for cs in db.exec(q).all()]


@router.post("/sessions", status_code=201)
def create_session(body: SessionIn, user: User = Depends(current_user), db=Depends(get_session)):
    if body.module_id is not None and db.get(Module, body.module_id) is None:
        raise err("not_found", "Module introuvable", 404)
    if body.session_id is not None and db.get(Session, body.session_id) is None:
        raise err("not_found", "Séance introuvable", 404)
    cs = ChatSession(profile_id=user.id, title=(body.title or "Nouvelle conversation").strip() or "Nouvelle conversation",
                     scope_module_id=body.module_id, scope_session_id=body.session_id,
                     model_override=(body.model or "").strip(),
                     think_level=(body.think or "").strip())
    db.add(cs)
    db.commit()
    db.refresh(cs)
    return _session_out(db, cs)


@router.get("/sessions/{chat_id}")
def get_session_detail(chat_id: int, user: User = Depends(current_user), db=Depends(get_session)):
    cs = _owned(db, chat_id, user)
    msgs = db.exec(select(ChatMessage).where(ChatMessage.chat_session_id == cs.id)
                   .order_by(ChatMessage.created_at)).all()
    return {"session": _session_out(db, cs, with_preview=False), "messages": [_msg_out(m) for m in msgs]}


@router.patch("/sessions/{chat_id}")
def patch_session(chat_id: int, body: RenameIn, user: User = Depends(current_user), db=Depends(get_session)):
    cs = _owned(db, chat_id, user)
    changed = False
    if body.title is not None:
        title = body.title.strip()
        if not title:
            raise err("validation", "Titre vide", 400)
        cs.title = title[:120]
        changed = True
    if body.model is not None:
        cs.model_override = body.model.strip()[:160]
        changed = True
    if body.think is not None:
        cs.think_level = body.think.strip()[:10]
        changed = True
    if body.think is not None:
        cs.think_level = body.think.strip()[:10]
        changed = True
    if not changed:
        raise err("validation", "Rien à modifier", 400)
    cs.updated_at = datetime.now(timezone.utc)
    db.add(cs)
    db.commit()
    db.refresh(cs)
    return _session_out(db, cs, with_preview=False)


@router.delete("/sessions/{chat_id}", status_code=204)
def delete_session(chat_id: int, user: User = Depends(current_user), db=Depends(get_session)):
    cs = _owned(db, chat_id, user)
    for m in db.exec(select(ChatMessage).where(ChatMessage.chat_session_id == cs.id)).all():
        db.delete(m)
    db.delete(cs)
    db.commit()


@router.post("/sessions/{chat_id}/messages")
def post_message(chat_id: int, body: MessageIn, user: User = Depends(rate_limit), db=Depends(get_session)):
    cs = _owned(db, chat_id, user)
    question = body.question.strip()
    if not question:
        raise err("validation", "Question vide", 400)
    if body.model is not None:
        cs.model_override = body.model.strip()[:160]
    if body.think is not None:
        cs.think_level = body.think.strip()[:10]
    if body.think is not None:
        cs.think_level = body.think.strip()[:10]

    # memory command works inside any chat session
    if question.lower().startswith("souviens-toi:"):
        memory.remember(question.split(":", 1)[1].strip())
        _save(db, cs, "user", question, [], "memory", 0)
        a = _save(db, cs, "assistant", "Bien sûr — je m'en souviendrai.", [], "memory", 0)
        db.refresh(cs)
        return {"answer_md": a.content, "sources": [], "tokens_used": 0,
                "remaining_budget": remaining_budget(db, user.id), "mode": "memory", "source": "memory",
                "session": _session_out(db, cs, with_preview=False)}

    check_budget(db, user.id)

    # history BEFORE saving the new user message = this session only
    prior = db.exec(select(ChatMessage).where(ChatMessage.chat_session_id == cs.id)
                    .order_by(ChatMessage.created_at)).all()
    history = [{"role": m.role, "content": m.content} for m in prior]

    scope_module, scope_session = cs.scope_module_id, cs.scope_session_id
    hits = rag.retrieve(db, question, scope_module, scope_session, k=6)
    ai = ai_keys.resolve(db, user.id)["assistant"]
    if cs.model_override:
        ai = dict(ai)
        ai["model"] = cs.model_override
    digest = rag.seance_digest_md(db, scope_session) if scope_session else None
    think = cs.think_level if cs.think_level else None
    answer_md, sources, tokens, source = rag.answer(
        question, hits, db, scope_module, scope_session, ai=ai, profile_id=user.id, history=history, digest=digest, think=think)
    record_tokens(db, user.id, tokens)

    _save(db, cs, "user", question, [], source, 0)
    _save(db, cs, "assistant", answer_md, sources, source, tokens)

    # auto-title from the first user question
    if not prior and cs.title == "Nouvelle conversation":
        cs.title = question[:80]
    cs.updated_at = datetime.now(timezone.utc)
    db.add(cs)
    db.commit()
    db.refresh(cs)

    return {"answer_md": answer_md, "sources": sources, "tokens_used": tokens,
            "remaining_budget": remaining_budget(db, user.id), "mode": source, "source": source,
            "session": _session_out(db, cs, with_preview=False)}


def _save(db, cs: ChatSession, role: str, content: str, sources: list, mode: str, tokens: int) -> ChatMessage:
    m = ChatMessage(chat_session_id=cs.id, role=role, content=content,
                    sources=json.dumps(sources, ensure_ascii=False), mode=mode, tokens_used=int(tokens or 0))
    db.add(m)
    db.commit()
    db.refresh(m)
    return m
