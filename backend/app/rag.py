import json
import sqlite3
from pathlib import Path

import httpx
from sqlmodel import select

from . import ai_keys, config, memory
from . import db as dbmod
from .models import LessonNote, Module, Session, TranscriptSegment

SOUL = (Path(__file__).parent / "prompts" / "virtual_teacher.md").read_text()
PROMPT = SOUL + "\n\n" + (Path(__file__).parent / "prompts" / "ask_teacher.md").read_text()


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
                    hkind = "screen" if kind == "seance" and t_s and float(t_s) > 0 else kind
                    hits.append({"kind": hkind, "session_id": sid, "t_s": float(t_s or 0), "text": text})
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
                tag = "screen" if n.t_s and n.t_s > 0 else "seance"
                hits.append({"kind": tag, "session_id": n.session_id, "t_s": n.t_s, "text": n.body})

    # PDF course documents (séance/module-scoped): support de cours, TP, TD
    if dbmod.fts_available():
        from . import docindex
        mod_ids, doc_session_id = docindex.doc_scope(db, session_id, module_id)
        try:
            with sqlite3.connect(config.DB_PATH) as con:
                con.row_factory = sqlite3.Row
                rows = None
                if mod_ids is None:
                    rows = con.execute(
                        "SELECT * FROM document_fts WHERE document_fts MATCH ? ORDER BY bm25(document_fts) LIMIT 12",
                        (q,)).fetchall()
                elif mod_ids:
                    ph = ",".join("?" * len(mod_ids))
                    if doc_session_id:
                        # séance docs + module-level docs of the same module
                        rows = con.execute(
                            f"SELECT * FROM document_fts WHERE document_fts MATCH ? "
                            f"AND (session_id = ? OR (session_id = 0 AND module_id IN ({ph}))) "
                            "ORDER BY bm25(document_fts) LIMIT 12",
                            (q, doc_session_id, *mod_ids)).fetchall()
                    else:
                        rows = con.execute(
                            f"SELECT * FROM document_fts WHERE document_fts MATCH ? AND module_id IN ({ph}) "
                            "ORDER BY bm25(document_fts) LIMIT 12",
                            (q, *mod_ids)).fetchall()
                else:
                    rows = []
            for r in rows:
                hits.append({"kind": "document", "document_id": r["document_id"],
                             "module_id": r["module_id"], "page": int(r["page"] or 1),
                             "t_s": 0.0, "text": r["text"]})
        except sqlite3.OperationalError:
            pass

    # Classroom chat log (Prof + students)
    if dbmod.fts_available():
        try:
            with sqlite3.connect(config.DB_PATH) as con:
                con.row_factory = sqlite3.Row
                if session_ids is None:
                    rows = con.execute(
                        "SELECT * FROM chat_fts WHERE chat_fts MATCH ? ORDER BY bm25(chat_fts) LIMIT 12",
                        (q,)).fetchall()
                elif session_ids:
                    ph = ",".join("?" * len(session_ids))
                    rows = con.execute(
                        f"SELECT * FROM chat_fts WHERE chat_fts MATCH ? AND session_id IN ({ph}) "
                        "ORDER BY bm25(chat_fts) LIMIT 12",
                        (q, *session_ids)).fetchall()
                else:
                    rows = []
            for r in rows:
                hits.append({"kind": "chat", "session_id": r["session_id"],
                             "t_s": float(r["t_s"]), "text": r["message"],
                             "sender": r["sender"], "sender_role": r["role"]})
        except sqlite3.OperationalError:
            pass

    # No lexical hit at all: fall back to lesson notes of the scoped sessions
    # (or the two most recent sessions), so broad questions still get grounded context.
    if not hits:
        sids = session_ids if session_ids is not None else [
            s.id for s in db.exec(select(Session).order_by(Session.date.desc())).all()[:2]]
        for sid in (sids or []):
            for n in db.exec(select(LessonNote).where(LessonNote.session_id == sid)
                             .order_by(LessonNote.t_s).limit(4)).all():
                hits.append({"kind": "seance", "session_id": sid, "t_s": float(n.t_s or 0), "text": n.body})

    # Still nothing (e.g. no BBB ingest yet for this module/seance) — give the
    # model the FIRST PAGE of each in-scope uploaded document so it can at least
    # see WHAT document is attached and what it covers.
    if not hits:
        from . import docindex
        mod_ids, doc_session_id = docindex.doc_scope(db, session_id, module_id)
        try:
            with sqlite3.connect(config.DB_PATH) as con:
                con.row_factory = sqlite3.Row
                rows = []
                if mod_ids is None:
                    rows = con.execute(
                        "SELECT * FROM document_fts WHERE page IN (1,2) ORDER BY document_id, page LIMIT 6").fetchall()
                elif mod_ids:
                    ph = ",".join("?" * len(mod_ids))
                    if doc_session_id:
                        rows = con.execute(
                            f"SELECT * FROM document_fts WHERE page IN (1,2) "
                            f"AND (session_id = ? OR (session_id = 0 AND module_id IN ({ph}))) "
                            f"ORDER BY document_id, page LIMIT 6",
                            (doc_session_id, *mod_ids)).fetchall()
                    else:
                        rows = con.execute(
                            f"SELECT * FROM document_fts WHERE page IN (1,2) AND module_id IN ({ph}) "
                            f"ORDER BY document_id, page LIMIT 6",
                            (*mod_ids,)).fetchall()
            for r in rows:
                hits.append({"kind": "document", "document_id": r["document_id"],
                             "module_id": r["module_id"], "page": int(r["page"] or 1),
                             "t_s": 0.0, "text": f"[Première page du document {r['document_id']}] {r['text']}"})
        except sqlite3.OperationalError:
            pass

    # attach session/module labels, dedupe, top-k
    from .models import Document
    out, seen = [], set()
    sess_cache: dict[int, Session] = {}
    doc_cache: dict[int, Document] = {}
    for h in hits:
        if h["kind"] == "chat":
            key = ("chat", h["session_id"], round(h["t_s"]), h.get("sender"), h["text"][:60])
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
            from .normalize import _student_mask
            who = "Prof" if h.get("sender_role") == "MODERATOR" else _student_mask(h.get("sender") or "")
            out.append({
                "kind": "chat",
                "label": f"Chat t={mm}:{ss:02d} · {who}",
                "ref_id": s.id,
                "detail": f"{mod.code if mod else ''} · {s.title}",
                "text": f"{who}: {h['text']}",
                "t_s": h["t_s"],
                "session_id": s.id,
            })
            if len(out) >= k:
                break
            continue
        if h["kind"] == "document":
            d = doc_cache.get(h["document_id"])
            if d is None:
                d = db.get(Document, h["document_id"])
                if d is None:
                    continue
                doc_cache[d.id] = d
            mod = db.get(Module, d.module_id)
            key = ("doc", d.id, h.get("page"), h["text"][:80])
            if key in seen:
                continue
            seen.add(key)
            out.append({
                "kind": "document",
                "label": f"Doc p.{h.get('page', 1)}",
                "ref_id": d.id,
                "detail": f"{mod.code if mod else ''} · {d.filename}",
                "text": h["text"],
                "t_s": 0.0,
                "session_id": None,
                "document_id": d.id,
                "page": h.get("page", 1),
            })
            if len(out) >= k:
                break
            continue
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
        label_prefix = "Screen" if h["kind"] == "screen" else "Séance"
        out.append({
            "kind": h["kind"],
            "label": f"{label_prefix} — {mm}:{ss:02d}",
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


def seance_digest_md(db, session_id: int, max_chars: int = 8000):
    """Compact, authoritative digest of one séance for prompt injection (~1200 tokens)."""
    s = db.get(Session, session_id)
    if s is None:
        return None
    mod = db.get(Module, s.module_id)
    def _j(v):
        try:
            return json.loads(v or "[]")
        except Exception:
            return []
    key_points = _j(s.key_points)
    homework = _j(s.homework)
    # A séance created manually without BBB ingest has a placeholder summary — NOT course memory.
    summary = (s.summary_md or '').strip()
    placeholder = (not summary or summary in {'Séance créée manuellement.', '(aucune séance ingestée)'}) \
        and not key_points and not homework and (s.duration_s or 0) == 0
    if placeholder:
        return None
    parts = [f"MODULE: {mod.code if mod else ''} — {mod.name if mod else ''}",
             f"SÉANCE: {s.title}",
             f"DATE: {s.date or '?'} · DURÉE: {int((s.duration_s or 0)//60)} min · PARTICIPANTS: {s.participants or '?'}",
             f"RÉSUMÉ: {summary[:700]}"]
    if key_points:
        parts.append("POINTS CLÉS:\n" + "\n".join(f"- {p}" for p in key_points[:10]))
    if homework:
        parts.append("DEVOIRS:\n" + "\n".join(f"- {h.get('task','')} (pour {h.get('due','?')})" for h in homework[:6]))
    return "\n\n".join(parts)[:max_chars]


def fmt_context(hits):
    blocks = []
    for i, h in enumerate(hits, 1):
        if h["kind"] == "document":
            blocks.append(f"[CONTEXT {i}] (Doc · {h['detail']} · page {h.get('page', 1)})\n{h['text']}")
        elif h["kind"] == "chat":
            blocks.append(f"[CONTEXT {i}] (Chat · {h['detail']})\n{h['text']}")
        else:
            mm, ss = divmod(int(h["t_s"]), 60)
            blocks.append(f"[CONTEXT {i}] (Séance t={mm}:{ss:02d} · {h['detail']})\n{h['text']}")
    return "\n\n".join(blocks)


def source_chips(hits):
    chips, seen = [], set()
    for h in hits:
        if h["kind"] == "document":
            key = ("doc", h["ref_id"], h.get("page"))
            if key in seen:
                continue
            seen.add(key)
            chips.append({"kind": "document", "label": h["label"],
                          "ref_id": h["ref_id"], "detail": h["detail"], "page": h.get("page")})
        elif h["kind"] == "screen":
            mm, ss = divmod(int(h["t_s"]), 60)
            key = ("screen", h["ref_id"], mm)
            if key in seen:
                continue
            seen.add(key)
            chips.append({"kind": "screen", "label": f"Screen t={mm:02d}:{ss:02d}",
                          "ref_id": h["ref_id"], "detail": h["detail"],
                          "t_s": h["t_s"], "session_id": h.get("session_id")})
        else:
            key = (h["ref_id"], int(h["t_s"]))
            if key in seen:
                continue
            seen.add(key)
            chips.append({"kind": h["kind"], "label": h["label"], "ref_id": h["ref_id"],
                          "detail": h["detail"], "t_s": h["t_s"], "session_id": h.get("session_id")})
    return chips


def _clean_citations(md: str) -> str:
    """Normalize citation bracket tokens on the fly:
      - Attach stray `][Séance` (right bracket then immediately bracket) to previous word with a space.
      - Ensure exactly one space before each `[Séance …]`, `[Doc …]`, `[CONTEXT …]`.
      - Drop dangling brackets at end of string that aren't closed.
    """
    if not md:
        return md
    import re
    md = re.sub(r"\)\s*\[", r") [", md)  # keep close-paren [   — one space
    md = re.sub(r"(?<!\s)\[", " [", md)  # add missing space before [
    md = re.sub(r"\[\s+", "[", md)  # collapse spaces after [
    # strip orphan trailing bracket like "... and.)" with no close
    if md.rstrip().endswith("["):
        md = md.rstrip()[:-1].rstrip()
    return md.strip()


def answer(question: str, hits, db, module_id, session_id, ai: dict | None = None, profile_id: int | None = None,
           history: list[dict] | None = None, digest: str | None = None, think: str | None = None):
    """Returns (answer_md, sources, tokens_used, source).

    source: 'profile' | 'env' | 'error' | 'not_in_course'
    think: None/"off" | "low" | "medium" | "high"
    """
    if not hits:
        close = close_sessions(db, question, module_id, session_id, 2)
        return "Pas couvert dans le cours.", close, 0, "not_in_course"

    if ai is None:
        ai = ai_keys.resolve(db, profile_id)["assistant"] if profile_id else {
            "endpoint": config.ASSISTANT_API_BASE, "model": config.ASSISTANT_MODEL,
            "key": config.ASSISTANT_API_KEY, "source": "env" if config.ASSISTANT_API_KEY else None}

    if ai.get("key"):
        mem = memory.read().strip()
        mem_block = f"MÉMOIRE ÉTUDIANT (contexte choisi par l'utilisateur):\n{mem}\n\n" if mem else ""
        mod = db.get(Module, module_id) if module_id else None
        persona_block = ""
        professor = (mod.professor or "").strip() if mod else ""
        if mod is not None and (mod.persona_md or "").strip() and professor:
            persona_block = (
                f"PERSONA — version virtuelle de {professor}\n"
                f"Professeur de {mod.code} · {mod.name}. Profil extrait de ses séances BBB (analyse evidence-based, rien d'inventé) :\n"
                f"{mod.persona_md.strip()}\n"
                f"Signer « — {professor} ».\n"
            )
        prompt = mem_block + PROMPT.format(context=fmt_context(hits), question=question,
                                           digest=digest or "(aucune séance sélectionnée — contexte global)",
                                           persona=(persona_block or "(aucune PERSONA — assistant générique)"),
                                           professor=professor or "Virtual Teacher")
        think_low = think or ""
        if think_low in ("low", "medium", "high"):
            depth = {"low": "Réfléchis brièvement avant de répondre.",
                     "medium": "Réfléchis étape par étape avant de répondre (processus de pensée bref, puis réponse claire).",
                     "high": "Réfléchis soigneusement et étape par étape avant de répondre (raisonnement détaillé, puis réponse claire)."}[think_low]
            mem_block = depth + "\n\n" + mem_block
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
                           json={**({"reasoning_effort": think} if think in ("low", "medium", "high") else {}),
                                 "model": ai["model"],
                                 "messages": hist_msgs + [{"role": "user", "content": prompt}],
                                 "temperature": 0.2},
                           timeout=60)
            r.raise_for_status()
            data = r.json()
            text = data["choices"][0]["message"]["content"].strip()
            tokens = data.get("usage", {}).get("total_tokens", 0)
            return _clean_citations(text), source_chips(hits), tokens, ai["source"] or "env"
        except httpx.HTTPStatusError as e:
            body_txt = ""
            try:
                body_txt = (e.response.text or "")[:300]
            except Exception:
                body_txt = ""
            # never leak the key even in errors
            key = ai.get("key") or ""
            if key:
                body_txt = body_txt.replace(key, "***")
            msg = f"Le modèle « {ai.get('model')} » a refusé la requête (HTTP {e.response.status_code}). {body_txt}".strip()
            touches = any(t in body_txt.lower() for t in ("model", "not found", "unknown", "forbidden", "unauthorized", "invalid"))
            texthint = " — modèle indisponible, clé invalide ou permissions manquantes ; choisis un autre modèle ou vérifie les paramètres." if touches else " — réessaie, ou choisis un autre modèle dans le menu du Teacher."
            return f"⚠️ {msg}{texthint}", [], 0, "error"
        except httpx.TimeoutException:
            return f"⚠️ Le modèle « {ai.get('model')} » n’a pas répondu dans les temps (timeout 60s). Réessaie ou choisis un autre modèle.", [], 0, "error"
        except Exception as e:
            merr = str(e)
            key = ai.get("key") or ""
            if key and key in merr:
                merr = merr.replace(key, "***")
            return f"⚠️ Erreur avec le modèle « {ai.get('model')} » : {merr[:300]}", [], 0, "error"

    # No key configured — honest error, never fake extractive content.
    return ("⚠️ Aucune clé IA configurée. Ouvre **Réglages → Assistant** pour ajouter ta clé et activer le professeur virtuel.",
            [], 0, "error")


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
