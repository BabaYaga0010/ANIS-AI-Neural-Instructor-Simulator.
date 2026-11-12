"""Extract chat timeline from slides_new.xml into chat_message + chat_fts.

slides_new.xml <popcorn> root contains <chattimeline> entries when students/prof typed during séance.
We store ALL lines; the filter applies only to FTS indexing (retrievability).
"""
import re
import sqlite3
import xml.etree.ElementTree as ET
from pathlib import Path

from sqlmodel import Session as OrmSession
from sqlmodel import select

from . import config
from .db import engine
from .models import ChatLog as ChatModel

_LOW_VALUE = re.compile(
    r"^(bonjour|salut|bonsoir|bjr|bjs|hi|hello|hey|good\s|salam|mrc|merci|ok|okay|yes|oui|non|nope|no|ja|y\?|bonne\s|good\s+(evening|morning|afternoon|night)|hello\s*(world|there|man|boss|prof))\.?$",
    re.I)
_BOILER = re.compile(
    r"^(bonne\s+soir[ée]e|merci[ .]*$|à\s+(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)|à\+|goodbye|bonjour\s+monsieur|bonsoir\s+monsieur|bonsoir\s+à\s+tous|good\s+evening\s+(prof|all))\.?$",
    re.I)
_URL = re.compile(r"https?://", re.I)
_CMD = re.compile(
    r"(apt\s|sudo\s|nano\s|systemctl\s|vim\s|mkdir\s|rm\s|chmod\s|ls\s|cp\s|mv\s|wget\s|curl\s|git\s|docker\s|chown\s|/etc/|/var/www|apache|nginx|ubuntu|debian|linux|window|ipconfig|ifconfig|ping\b|dns|route\b|traceroute|install|config|setup)",
    re.I)
_QUESTION_SIGNALS = re.compile(
    r"(\?|qui\s|quoi\s|comment\s|pourquoi\s|où\s|quand\s|est-ce|peux|dois|faut|veut|peut|minucial|max|min|dpkg|apt|sudo)",
    re.I)
_HTML_TAG = re.compile(r"<[^>]*>")

def _strip_html(text: str) -> str:
    import html
    return html.unescape(html.unescape(_HTML_TAG.sub(" ", text))).strip()

def _is_meaningful(text: str) -> bool:
    t = _strip_html(text).strip()
    if not t:
        return False
    if _URL.search(t):
        return True
    if _CMD.search(t):
        return True
    if _QUESTION_SIGNALS.search(t):
        return True
    if len(t) >= 15 and not _LOW_VALUE.match(t):
        return True
    return False

def extract_chat(rid: str, session_id: int) -> dict:
    raw = Path(config.DATA_DIR) / rid / "raw" / "slides_new.xml"
    if not raw.exists():
        return {"indexed": False, "reason": "missing slides_new.xml"}
    try:
        tree = ET.parse(raw)
        root = tree.getroot()
    except ET.ParseError:
        text = raw.read_text(errors="ignore")
        text = re.sub(r"<!DOCTYPE[^>]*>", "", text, flags=re.S | re.I)
        text = re.sub(r"<!ENTITY[^>]*>", "", text, flags=re.S | re.I)
        try:
            root = ET.fromstring(text)
        except Exception:
            return {"indexed": False, "reason": "unparseable XML"}
    if root.tag != "popcorn":
        return {"indexed": False, "reason": f"root={root.tag}"}
    msgs = [(el.get("in"), el.get("name") or "", el.get("senderRole") or "VIEWER",
             (el.get("message") or "").strip())
            for el in root.iter("chattimeline")
            if (el.get("message") or "").strip()]
    msgs = [(_strip_html(t) if False else t, n, r, _strip_html(m)) for (t, n, r, m) in msgs]

    inserted = 0
    with OrmSession(engine) as db:
        # idempotent: wipe & re-insert
        for old in db.exec(select(ChatModel).where(ChatModel.session_id == session_id)).all():
            db.delete(old)
        db.commit()
        rows = []
        for t, name, role, msg in msgs:
            try:
                ts = float(t)
            except (TypeError, ValueError):
                continue
            rows.append(ChatModel(session_id=session_id, t_s=ts, sender=name, sender_role=role, message=msg))
        for r in rows:
            db.add(r)
        db.commit()
        inserted = len(rows)
        # FTS: only meaningful lines
        with sqlite3.connect(config.DB_PATH) as con:
            con.execute("DELETE FROM chat_fts WHERE session_id=?", (session_id,))
            con.executemany(
                "INSERT INTO chat_fts(message, sender, role, session_id, t_s) VALUES (?,?,?,?,?)",
                [(m.message, m.sender, m.sender_role, session_id, m.t_s)
                 for m in rows if _is_meaningful(m.message)])
            con.commit()
    return {"indexed": True, "rows": inserted, "chat_lines": len(msgs)}
