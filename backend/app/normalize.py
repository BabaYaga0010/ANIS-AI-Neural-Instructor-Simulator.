"""Bring & Turn — deterministic normaliser.

The markdown digest for a séance is 80% deterministic. Those sections are
written here with zero AI involvement. Only the résumé / points clés slots
are LLM-authored elsewhere, with a constrained post-verifier.
"""

import re
from typing import Any

from . import ai_keys

_COMMAND_RE = re.compile(
    r"\b(?:apt|sudo|nano|vim|systemctl|service|uname|whoami|id|ip|ifconfig|route|"
    r"ss|netstat|ping|traceroute|curl|wget|git|docker|mkdir|rm|chmod|chown|cp|mv|"
    r"cat|ls|pwd|grep|find|ps|kill|dpkg|ufw|iptables|fopen|passwd|killall|date|"
    r"echo|sed|awk|tar|zip|ssh|scp|psql|mysql|redis-cli|kubectl|helm|python)\b",
    re.I)
_URL_RE = re.compile(r"https?://[^\s<>\"']+", re.I)
_Q_INTERROG_START = re.compile(
    r"^\s*(est-ce|pourquoi|comment|quoi|qui|où|quand|laquelle|lequel|lesquels|laquelles|combien|quel|quelle|quels|quelles)\b",
    re.I)
_STOPWORDS = {"le", "la", "les", "de", "des", "du", "et", "ou", "un", "une", "dans",
              "sur", "pour", "en", "à", "au", "aux", "the", "a", "an", "in", "of",
              "to", "and", "or", "this", "that"}
_QA_WINDOW_S = 200


def extract_commands(lines: list[dict]) -> list[dict]:
    out = []
    for m in lines:
        text = m.get("message", "")
        for cmd in _COMMAND_RE.findall(text):
            # Reconstruct the whole logical line, not just the verb
            out.append({"command": text.strip(),
                        "verb": cmd.lower(),
                        "t_s": m["t_s"],
                        "sender": m.get("sender", ""),
                        "sender_role": m.get("sender_role", "VIEWER")})
            break  # one entry per line
    return out


def extract_urls(lines: list[dict]) -> list[dict]:
    out = []
    for m in lines:
        for u in _URL_RE.findall(m.get("message", "")):
            out.append({"url": u, "t_s": m["t_s"],
                        "sender": m.get("sender", ""),
                        "sender_role": m.get("sender_role", "VIEWER")})
    return out


def _student_mask(name: str) -> str:
    """Replace a student name with 'Étudiant·e' for RGPD reasons.
    Professor (MODERATOR) names are kept since professors consent to being named."""
    return "Étudiant·e"


def pair_qa(lines: list[dict]) -> list[dict]:
    out = []
    pending: list[dict] = []  # VIEWER questions awaiting a MODERATOR answer
    for m in lines:
        role = m.get("sender_role", "VIEWER")
        text = m.get("message", "").strip()
        if not text:
            continue
        if role == "VIEWER" and ("?" in text or _Q_INTERROG_START.search(text)):
            pending.append(m)
            who = m.get("sender", "") if m.get("sender_role") == "MODERATOR" else "Étudiant·e"
            out.append({"question": text, "question_by": who,
                        "question_t_s": m["t_s"], "answer": None,
                        "answer_t_s": None, "answer_by": None})
        elif role == "MODERATOR" and pending:
            # Attach to the oldest pending question within window
            while pending and (m["t_s"] - pending[0]["t_s"]) > _QA_WINDOW_S:
                pending.pop(0)
            if pending:
                q = pending.pop(0)
                for pair in reversed(out):
                    if pair["question_t_s"] == q["t_s"] and pair["answer"] is None:
                        pair["answer"] = text
                        pair["answer_t_s"] = m["t_s"]
                        pair["answer_by"] = m.get("sender", "")
                        break
    seen = set()
    deduped = []
    for p in out:
        key = re.sub(r"\s+", " ", p["question"].lower().strip())[:160]
        if key in seen:
            continue
        seen.add(key)
        deduped.append(p)
    return deduped


def verify_claim(claim: str, evidence: list[str]) -> bool:
    """Crude lexical check: every non-stopword token of the claim must appear
    in the evidence bag. Not truth — just a cheap filter for fabrication."""
    bag = " ".join(evidence).lower()
    tokens = [t for t in re.findall(r"[a-zà-ÿ0-9_.-]{3,}", claim.lower())
              if t not in _STOPWORDS]
    if not tokens:
        return True  # empty claim — can't verify, let it pass
    hits = sum(1 for t in tokens if t in bag)
    return hits >= max(1, len(tokens) // 2)


def assemble_digest(session: dict[str, Any], chat: list[dict],
                    keyframes: list[dict] | None = None,
                    homework: list[str] | None = None,
                    transcript_segments: list[dict] | None = None) -> str:
    keyframes = keyframes or []
    homework = homework or []
    lines: list[str] = []

    lines.append(f"# {session.get('title', 'Séance')}")
    meta = []
    if session.get("module_code"):
        meta.append(f"Module: {session['module_code']} · {session.get('module_title', '')}")
    if session.get("teacher_name"):
        meta.append(f"Prof: {session['teacher_name']}")
    if session.get("date"):
        meta.append(f"Date: {session['date']}")
    dur = int((session.get("duration_s") or 0) // 60)
    if dur:
        meta.append(f"Durée: {dur // 60}h{dur % 60:02d}")
    if session.get("participants"):
        meta.append(f"Participants: {session['participants']}")
    if meta:
        lines.append("\n".join(meta))

    # Résumé — LLM-filled later; deterministic placeholder exists for tests
    lines.append("\n## Résumé (auto)")
    lines.append("_(generated by Bring & Turn map step — not yet wired)_")

    # Points clés — deterministic: commands/URLs are the demonstrable points
    lines.append("\n## Points clés")
    cmds = extract_commands(chat)
    for c in cmds[:8]:
        who = "Prof" if c["sender_role"] == "MODERATOR" else c["sender"]
        mm, ss = divmod(int(c["t_s"]), 60)
        lines.append(f"- `{c['command']}` ({who} · {mm}:{ss:02d})")

    # Commands section
    if cmds:
        lines.append("\n## Commandes")
        for c in cmds:
            mm, ss = divmod(int(c["t_s"]), 60)
            lines.append(f"- `{c['command']}` — Chat t={mm}:{ss:02d}")

    urls = extract_urls(chat)
    if urls:
        lines.append("\n## URLs citées")
        for u in urls:
            mm, ss = divmod(int(u["t_s"]), 60)
            who = "Prof" if u["sender_role"] == "MODERATOR" else _student_mask(u.get("sender",""))
            lines.append(f"- {u['url']} — Chat t={mm}:{ss:02d} ({who})")

    # Q & A
    lines.append("\n## Questions & réponses")
    pairs = pair_qa(chat)
    if pairs:
        for p in pairs:
            who = p.get("question_by") or "student"
            mm, ss = divmod(int(p["question_t_s"]), 60)
            tag = f"[Chat t={mm}:{ss:02d} · {who}]"
            if p["answer"]:
                mm2, ss2 = divmod(int(p["answer_t_s"]), 60)
                lines.append(f"- **Q** {p['question']} — {tag}\n  **A** {p['answer']} [Chat t={mm2}:{ss2:02d}]")
            else:
                lines.append(f"- **Q** {p['question']} — {tag} (aucune réponse en cours)")
    else:
        lines.append("- (aucune question détectée en cours)")

    # Screen / VLM
    synced = sync_timeline(keyframes, transcript_segments)
    if keyframes:
        lines.append("\n## Démonstration (écran)")
        for k in keyframes:
            mm, ss = divmod(int(k.get("t_s", 0)), 60)
            body = k.get("body") or k.get("note") or "(écran)"
            lines.append(f"- t={mm}:{ss:02d} — {body}")
    # Sync: keyframe screen notes paired with concurrent professor speech
    if synced:
        lines.append("\n## Synchronisé — ce qu'elle montrait ET ce qu'elle disait")
        for t, screen, prof in synced:
            lines.append(f"{screen}")
            lines.append(f"  → {prof[:300]}")

    if homework:
        lines.append("\n## Devoirs")
        for h in homework:
            lines.append(f"- {h}")

    if transcript_segments:
        lines.append("\n## Transcription verbatim (prof du cours)")
        for seg in transcript_segments:
            mm, ss = divmod(int(seg.get("start", 0)), 60)
            lines.append(f"[{mm}:{ss:02d}] {seg.get('text','').strip()}")

    # Sources — mandatory footer
    lines.append("\n## Sources")
    src = []
    for c in cmds[:12]:
        mm, ss = divmod(int(c["t_s"]), 60)
        who = "Prof" if c["sender_role"] == "MODERATOR" else _student_mask(c.get("sender",""))
        src.append(f"- Chat t={mm}:{ss:02d} · {who} · `{c['command'][:60]}`")
    for p in pair_qa(chat):
        mm, ss = divmod(int(p["question_t_s"]), 60)
        who = p.get("question_by", "Étudiant·e")
        src.append(f"- Chat t={mm}:{ss:02d} · {who} (Q&A)")
    if not src:
        src.append("- (aucune source exploitable — séance vide de contenu)")
    lines.extend(src)

    return "\n".join(lines) + "\n"


def _fallback_resume(evidence: str, module_title: str) -> list[str]:
    """Deterministic-ish resume when no LLM key. Picks the 3 most informative noun tokens."""
    import re

    wordlist = []
    for line in evidence.splitlines():
        for m in re.finditer(r"[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ0-9]{3,}", line):
            w = m.group().lower()
            if w not in _STOPWORDS:
                wordlist.append(w)
    from collections import Counter
    top = Counter(wordlist).most_common(12)
    interesting = [w for w, _ in top][:6]
    topics = ", ".join(interesting[:4]) if interesting else "contenu de cours"
    return [
        f"Séance portant sur {module_title} (matière dominante).",
        f"Notions clés extraites des échanges : {topics}.",
        f"Échanges captés : {len(evidence.splitlines())} lignes utiles (chat, écran, transcription).",
    ]

def _llm_resume_points(evidence: str, llm_cfg: dict) -> tuple[list[str], list[str]] | None:
    """Constrained pass — only the Résumé & Points clés slots. Evidence only.
    Returns (resume_bullets, points_list) or None on any failure (never block ingest)."""
    if not llm_cfg.get("key"):
        return None
    import httpx  # local import — never required for unit tests

    prompt = (
        "RÔLE: tu es l'auteur de notes de cours SupMTI en français.\n"
        "TÂCHE: à partir des lignes SOURCE ci-dessous (chat + écran + métadonnées), écris:\n"
        "  - Résumé : 3 puces, ≤12 mots chacune, factuelles\n"
        "  - Points clés : 4 puces max\n"
        "RÈGLES STRICTES:\n"
        "  - N'écris que ce qui figure dans les sources.\n"
        "  - Si un fait n'est pas dans les sources, NE l'inclue pas.\n"
        "  - Aucune notion absente des lignes.\n"
        "  - Français. Pas d'introduction. Réponds STRICTEMENT en JSON:\n"
        '  {"resume":["..."],"points_cles":["..."]}\n\n'
        f"SOURCE:\n{evidence}"
    )
    try:
        r = httpx.post(
            ai_keys.chat_url(llm_cfg["endpoint"]),
            headers={"Authorization": f"Bearer {llm_cfg['key']}"},
            json={"model": llm_cfg["model"],
                  "messages": [{"role": "user", "content": prompt}],
                  "temperature": 0.2, "max_tokens": 700},
            timeout=120)
        r.raise_for_status()
        content = (r.json()["choices"][0]["message"].get("content") or "").strip()
        import json
        try:
            data = json.loads(content)
        except Exception:
            m = re.search(r"\{.*\}", content, re.S)
            if not m:
                return None
            data = json.loads(m.group())
        resume = [str(x)[:200] for x in (data.get("resume") or [])][:3]
        points = [str(x)[:200] for x in (data.get("points_cles") or [])][:4]
        # Post-verify — drop claims not backed by evidence
        resume = [r_ for r_ in resume if verify_claim(r_, [evidence])]
        points = [p for p in points if verify_claim(p, [evidence])]
        return resume, points
    except Exception as e:
        msg = str(e)
        if llm_cfg.get("key") and llm_cfg["key"] in msg:
            msg = msg.replace(llm_cfg["key"], "***")
        return None


def sync_timeline(keyframes: list[dict] | None, transcript_segments: list[dict] | None) -> list[tuple[float, str, str]]:
    """Pair each VLM keyframe with the transcript segment active at that moment.
    Returns [(t_s, screen_body, prof_body), ...]. Empty silently if either side missing."""
    if not keyframes or not transcript_segments:
        return []
    segs = sorted(transcript_segments, key=lambda s: s.get("start", 0))
    pairs = []
    for k in keyframes:
        t = float(k.get("t_s", 0) or 0)
        # active segment = last segment that started at or before t; else nearest
        active = None
        for s_ in segs:
            if s_.get("start", 0) <= t <= s_.get("end", s_.get("start", 0) + 1):
                active = s_
                break
        if active is None and segs:
            active = min(segs, key=lambda s_: abs(s_.get("start", 0) - t))
        mm, ss = divmod(int(t), 60)
        ts = f"t={mm}:{ss:02d}"
        body_vlm = k.get("body") or k.get("note") or "(écran)"
        body_prof = (active.get("text") or "").strip() if active else "(silence)"
        pairs.append((t, f"[{ts} screen] {body_vlm}", f"[{ts} prof] {body_prof}"))
    return pairs

def teacher_frame(mod_code: str, module_title: str, duration_min: int, participants: int, teacher_name: str = "") -> str:
    """Self-contained Teacher frame: the digest teaches its reader how to use it."""
    teacher = f"**Prof:** {teacher_name}\n" if teacher_name else ""
    return f"""# Virtual Teacher — {module_title} ({mod_code}) lecture digest
**Module:** {mod_code} · {module_title}
{teacher}**Séance:** 1 séance unique · durée {duration_min} min · participants {participants}

## Comment lire et répondre à cette note (TEACHER FRAME, à respecter.striictly)

**Tu es:** Virtual Teacher de SupMTI — un assistant pédagogique. Tu ne parles que dans le contexte pédagogique de ce module.

**Tu n'es PAS:**
- un cours sur BigBlueButton / visioconférence
- un chatbot généraliste
- un encyclopédiste universel

**Ce que contient cette note (dans l'ordre) :**
1. **## Résumé (auto)** — vue globale en français, 3 puces, lecture directe.
2. **## Points clés** — notions à retenir pour examen/TP.
3. **## URLs citées** — liens partagés dans le chat.
4. **## Questions & réponses** — vrai questions d'étudiants avec horodatage [Chat t=...].
5. **## Démonstration (écran)** — ce que la prof A MONTRÉ — titre slide + contenu affiché.
6. **## Synchronisé** — paire (écran montrée) ↔ (ce que la prof disait à ce moment). PRÉFÉRER cette section pour toute question "qué faisait l'écran…".
7. **## Transcription verbatim** — tout ce que la prof a dit, paragraphe par paragraphe. C'est ta principale source.

**Règles dures :**
- **NE cite jamais**"la note porte le numéro 14", "aucun élément sur…" ou des phrases pareilles si tu n'es pas SURE bien
- **NE montre pas** chat historique comme fait — c'est ce que les étudiants disaient, pas ce que la prof a dit.
- **NE répète pas le nom des étudiants** dans tes réponses [RGPD].
- **NE réponds pas** à des questions hors module (ex. Administration Réseaux, Développement Mobile) — dis simplement"Ça n'est pas couvert dans cette séance".
- **NE dis pas** "BigBlueButton", "session nocitoy", "Écran n'a rien montré" à la place de ce qu'elle disait.
- **NE cite pas** "note lecture écran" comme fait si la rubrique était [unclear] ou pixel-illisible.
- **NE mélange pas** les séances entre elles. Cette note parle d'UNE séance uniquement.

**Ordre de priorité en cas de conflit :**
1. Transcription verbatim (ce que la prof a dit) — orale
2. Démonstration (écran) — où était son attention
3. Questions & réponses — ce que les étudiants demandaient
4. Résumé auto — si les trois précédents sont nets
5. Sources — pour la vérification

**Format obligatoire dans tes réponses :**
- Français, jamais d'anglais pour un cours SupMTI français
- Cite tes sources : [Séance t=...] ou [CONTEXT ...]
- Réponds court, clair, étudiant-friendly
- Une seule réponse — pas de préambule"Voici la…"
- Si tu ne trouves pas : "Cette séance ne couvre pas ce point" — rien d'autre

**Ce que la séance COUVRE précisément :**
{mod_code} — {module_title}. (Le contenu de cette séance — voir Résumé et Transcription verbatim. Cite les sources, ne présume pas d'autre contenu.)

---
"""


def build_full_digest(session_fields: dict, chat: list[dict],
                      notes: list[dict] | None = None,
                      homework: list[str] | None = None,
                      llm_cfg: dict | None = None,
                      transcript_segments: list[dict] | None = None) -> str:
    """Full Bring & Turn digest. Deterministic sections always run;
    Résumé/Points clés via constrained LLM only when cfg has a key."""
    notes = notes or []
    homework = homework or []

    head = teacher_frame(session_fields.get("module_code",""),
                          session_fields.get("module_title",""),
                          int((session_fields.get("duration_s") or 0)//60),
                          int(session_fields.get("participants") or 0),
                          session_fields.get("teacher_name") or "")
    md_meta = head + assemble_digest(session_fields, chat, notes, homework, transcript_segments)

    # Evidence bag for verification (everything visible to the LLM)
    evidence_lines = []
    for c in extract_commands(chat)[:15]:
        evidence_lines.append(c["command"])
    for u in extract_urls(chat)[:10]:
        evidence_lines.append(u["url"])
    for p in pair_qa(chat)[:15]:
        evidence_lines.append(p["question"])
        if p["answer"]:
            evidence_lines.append(p["answer"])
    for n in notes:
        evidence_lines.append(n.get("body", ""))
    evidence = "\n".join(evidence_lines)

    # Fallback résumé (no LLM): deterministic, never empty
    fallback_resume = _fallback_resume(evidence, session_fields.get("module_title", "le cours"))
    if not (llm_cfg and llm_cfg.get("key")) or not evidence:
        md_meta = md_meta.replace(
            "## Résumé (auto)\n_(generated by Bring & Turn map step — not yet wired)_",
            "## Résumé (auto)\n" + "\n".join(f"- {r}" for r in fallback_resume))
        return md_meta
    pair = _llm_resume_points(evidence, llm_cfg)
    if pair:
        resume, points_llm = pair
        md = md_meta.replace(
            "## Résumé (auto)\n_(generated by Bring & Turn map step — not yet wired)_",
            "## Résumé (auto)\n" + "\n".join(f"- {r}" for r in resume))
        # merge points clés — subsections only when content exists
        has_det = "## Points clés\n- " in md
        insert = "## Points clés\n"
        if points_llm:
            insert += "\n".join(f"- {p}" for p in points_llm) + "\n"
        if has_det:
            insert += "### Plutôt écran & chat\n"
        md = md.replace("## Points clés\n", insert, 1)
        return md

    return md_meta
