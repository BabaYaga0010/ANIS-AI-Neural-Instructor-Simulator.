import sqlite3
from pathlib import Path

import httpx
from sqlmodel import select

from . import ai_keys, config, memory
from . import db as dbmod
from .models import LessonNote, Module, Session, TranscriptSegment

PROMPT = (Path(__file__).parent / "prompts" / "ask_teacher.md").read_text()


_STOPWORDS = {
    "les", "des", "une", "dans", "pour", "avec", "sur", "est", "sont", "que", "qui", "quoi",
    "comment", "explique", "expliquer", "cours", "séance", "seance", "plus", "moins",
    "très", "tres", "moi", "nous", "vous", "ils", "elles", "être", "etre", "cet", "cette",
    "aux", "par", "pas", "puis", "aussi", "fait", "faire", "dit", "va", "peux",
}


def _fts_query(question: str) -> str:
    words = [w for w in ("".join(c if c.isalnum() else " " for c in question)).lower().split()
             if len(w) > 2 and w not in _STOPWORDS]
    # prefix matching keeps recall on French morphology; bm25 ranking happens in SQL
    return " OR ".join(f"{w}*" for w in words[:12]) or question


def retrieve(db, question: str, module_id: int | None, session_id: int | None, k: int = 6):
    """Return list of dicts: {kind, label, ref_id, detail, text, t_s, session_id}."""
    hits: list[dict] = []
    session_ids = None
    if session_id:
        session_ids = [session_id]
    elif module_id:
        session_ids = [s.id for s in db.exec(select(Session).where(Session.module_id == module_id)).all()]

    q = _fts_query(question)
    rows_found = 0
    if dbmod.fts_available():
        with sqlite3.connect(config.DB_PATH) as con:
            con.row_factory = sqlite3.Row
            for table, kind in (("transcript_fts", "seance"), ("notes_fts", "seance")):
                try:
                    rows = con.execute(
                        f"SELECT * FROM {table} WHERE {table} MATCH ? ORDER BY bm25({table}) LIMIT 20",
                        (q,)).fetchall()
                except sqlite3.OperationalError:
                    rows = []
                rows_found += len(rows)
                for r in rows:
                    sid = r["session_id"]
                    if session_ids is not None and sid not in session_ids:
                        continue
                    t_s = r["start_s"] if "start_s" in r.keys() else r["t_s"]
                    text = r["text"] if "text" in r.keys() else r["body"]
                    hits.append({"kind": kind, "session_id": sid, "t_s": float(t_s or 0), "text": text})
    else:
        # LIKE fallback
        words = [w.rstrip("*") for w in q.split(" OR ") if w]
        seg_q = select(TranscriptSegment)
        note_q = select(LessonNote)
        if session_ids is not None:
            seg_q = seg_q.where(TranscriptSegment.session_id.in_(session_ids or [-1]))
            note_q = note_q.where(LessonNote.session_id.in_(session_ids or [-1]))
        for s in db.exec(seg_q).all():
            if any(w.lower() in (s.text or "").lower() for w in words):
                hits.append({"kind": "seance", "session_id": s.session_id, "t_s": s.start_s, "text": s.text})
        for n in db.exec(note_q).all():
            if any(w.lower() in (n.body or "").lower() for w in words):
                hits.append({"kind": "seance", "session_id": n.session_id, "t_s": n.t_s, "text": n.body})

    # No lexical hit at all: fall back to lesson notes of the scoped sessions
    # (or the two most recent sessions), so broad questions still get grounded context.
    if not hits:
        sids = session_ids if session_ids is not None else [
            s.id for s in db.exec(select(Session).order_by(Session.date.desc())).all()[:2]]
        for sid in (sids or []):
            for n in db.exec(select(LessonNote).where(LessonNote.session_id == sid)
                             .order_by(LessonNote.t_s).limit(4)).all():
                hits.append({"kind": "seance", "session_id": sid, "t_s": float(n.t_s or 0), "text": n.body})

    # attach session/module labels, dedupe, top-k
    out, seen = [], set()
    sess_cache: dict[int, Session] = {}
    for h in hits:
        key = (h["session_id"], round(h["t_s"]), h["text"][:80])
        if key in seen:
            continue
        seen.add(key)
        s = sess_cache.get(h["session_id"])
        if s is None:
            s = db.get(Session, h["session_id"])
            if s is None:
                continue
            sess_cache[h["session_id"]] = s
        mod = db.get(Module, s.module_id)
        mm, ss = divmod(int(h["t_s"]), 60)
        out.append({
            "kind": h["kind"],
            "label": f"Séance — {mm}:{ss:02d}",
            "ref_id": s.id,
            "detail": f"{mod.code if mod else ''} · {s.title}",
            "text": h["text"],
            "t_s": h["t_s"],
            "session_id": s.id,
        })
        if len(out) >= k:
            break
    return out


def close_sessions(db, question: str, module_id: int | None, session_id: int | None, n: int = 2):
    """Closest sources when nothing matched: most recent sessions in scope."""
    q = select(Session).order_by(Session.date.desc())
    if session_id:
        q = select(Session).where(Session.id == session_id)
    elif module_id:
        q = select(Session).where(Session.module_id == module_id).order_by(Session.date.desc())
    out = []
    for s in db.exec(q).all()[:n]:
        mod = db.get(Module, s.module_id)
        out.append({"kind": "seance", "label": f"Séance — {s.date}", "ref_id": s.id,
                    "detail": f"{mod.code if mod else ''} · {s.title}"})
    return out


def fmt_context(hits):
    blocks = []
    for i, h in enumerate(hits, 1):
        mm, ss = divmod(int(h["t_s"]), 60)
        blocks.append(f"[CONTEXT {i}] (Séance t={mm}:{ss:02d} · {h['detail']})\n{h['text']}")
    return "\n\n".join(blocks)


def source_chips(hits):
    chips, seen = [], set()
    for h in hits:
        key = (h["ref_id"], int(h["t_s"]))
        if key in seen:
            continue
        seen.add(key)
        mm, ss = divmod(int(h["t_s"]), 60)
        chips.append({"kind": h["kind"], "label": f"Séance t={mm}:{ss:02d}",
                      "ref_id": h["ref_id"], "detail": h["detail"]})
    return chips


def answer(question: str, hits, db, module_id, session_id, ai: dict | None = None, profile_id: int | None = None,
           history: list[dict] | None = None):
    """Returns (answer_md, sources, tokens_used, source).

    source: 'profile' | 'env' | 'demo-answer'
    """
    if not hits:
        close = close_sessions(db, question, module_id, session_id, 2)
        return "Pas couvert dans le cours.", close, 0, "demo-answer"

    if ai is None:
        ai = ai_keys.resolve(db, profile_id)["assistant"] if profile_id else {
            "endpoint": config.ASSISTANT_API_BASE, "model": config.ASSISTANT_MODEL,
            "key": config.ASSISTANT_API_KEY, "source": "env" if config.ASSISTANT_API_KEY else None}

    if ai.get("key"):
        mem = memory.read().strip()
        mem_block = f"MÉMOIRE ÉTUDIANT (contexte choisi par l'utilisateur):\n{mem}\n\n" if mem else ""
        prompt = mem_block + PROMPT.format(context=fmt_context(hits), question=question)
        # rolling 10-turn window of THIS chat session (oldest dropped), RAG stays fresh in the final message
        hist_msgs = []
        for h in (history or [])[-10:]:
            role = h.get("role") if isinstance(h, dict) else None
            content = (h.get("content") if isinstance(h, dict) else "") or ""
            if role in ("user", "assistant") and content.strip():
                hist_msgs.append({"role": role, "content": content[:2000]})
        try:
            r = httpx.post(ai_keys.chat_url(ai["endpoint"]),
                           headers={"Authorization": f"Bearer {ai['key']}"},
                           json={"model": ai["model"],
                                 "messages": hist_msgs + [{"role": "user", "content": prompt}],
                                 "temperature": 0.2},
                           timeout=60)
            r.raise_for_status()
            data = r.json()
            text = data["choices"][0]["message"]["content"].strip()
            tokens = data.get("usage", {}).get("total_tokens", 0)
            return text, source_chips(hits), tokens, ai["source"] or "env"
        except Exception:
            pass  # fall through to deterministic extractive mock, never invent

    # Deterministic extractive mock (no key / API failure): quote the best matching passage.
    best = hits[0]
    mm, ss = divmod(int(best["t_s"]), 60)
    snippet = " ".join(best["text"].split())[:600]
    answer_md = (f"**demo-answer** — réponse extractive (aucune clé assistant configurée).\n\n"
                 f"D'après le cours [Séance t={mm}:{ss:02d}] : {snippet}\n\n"
                 f"Sources : " + ", ".join(c["label"] for c in source_chips(hits)[:3]))
    return answer_md, source_chips(hits), 0, "demo-answer"


def index_session(db, session_id: int):
    """(Re)build FTS rows for a session from transcript/notes tables."""
    if not dbmod.fts_available():
        return
    with sqlite3.connect(config.DB_PATH) as con:
        con.execute("DELETE FROM transcript_fts WHERE session_id=?", (session_id,))
        con.execute("DELETE FROM notes_fts WHERE session_id=?", (session_id,))
        for s in db.exec(select(TranscriptSegment).where(TranscriptSegment.session_id == session_id)).all():
            con.execute("INSERT INTO transcript_fts(text, session_id, start_s) VALUES (?,?,?)",
                        (s.text, session_id, s.start_s))
        for n in db.exec(select(LessonNote).where(LessonNote.session_id == session_id)).all():
            con.execute("INSERT INTO notes_fts(body, session_id, t_s) VALUES (?,?,?)",
                        (n.body, session_id, n.t_s))
        con.commit()
