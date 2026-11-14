"""Drill / quiz mode from séance digest — LLM-constrained generation with deterministic fallback."""
import json
import re

from . import ai_keys


def _qa_pairs_from_transcript(segs):
    out = []
    for s in segs:
        t = (s.text or "").strip()
        if len(t) < 30:
            continue
        # keep the first phrase as a question-style hook
        out.append(t)
    return out


def _summarize_evidence(session_md: str) -> str:
    keep = []
    cur = None
    for line in session_md.splitlines():
        if line.startswith("## "):
            cur = line[3:].strip()
        elif cur in ("Transcription verbatim (prof du cours)", "Résumé (auto)", "Points clés", "Synchronisé"):
            keep.append(line)
        elif cur == "Questions & réponses" and line.strip().startswith("- **Q**"):
            keep.append(line)
    txt = "\n".join(keep)
    return txt[:6000]


def build_quiz(session_md: str, key_points: list[str], llm_cfg: dict | None, n: int = 5) -> list[dict]:
    """Returns quiz items: [{q, choices, answer_idx, explanation}]."""
    items: list[dict] = []
    evidence = _summarize_evidence(session_md)
    if llm_cfg and llm_cfg.get("key") and len(evidence) > 400:
        import httpx
        prompt = (
            "Tu es l'auteur de quizs SupMTI en français. À partir de la SOURCE ci-dessous,\n"
            f"écris {n} questions à choix multiples sur le contenu. Chaque question doit avoir:\n"
            "  - 4 choix,\n  - exactement 1 bonne réponse,\n  - 3 distracteurs plausibles mais faux,\n"
            "RÈGLES: N'utilise QUE la SOURCE — ne présumez rien hors source.\n"
            "Contrer le profilage: couvre différents aspects — définitions, dates, concepts, exemples, questions pratiques.\n"
            "Réponds STRICTEMENT en JSON array de la forme:\n"
            '[{"q":"...","choices":["a","b","c","d"],"answer_idx":0,"explanation_short":"..."}]\n\n'
            f"SOURCE (extrait digest):\n{evidence}"
        )
        try:
            r = httpx.post(ai_keys.chat_url(llm_cfg["endpoint"]),
                           headers={"Authorization": f"Bearer {llm_cfg['key']}"},
                           json={"model": llm_cfg["model"],
                                 "messages": [{"role": "user", "content": prompt}],
                                 "temperature": 0.4, "max_tokens": 1500},
                           timeout=120)
            if r.status_code == 200:
                raw = r.json()["choices"][0]["message"]["content"].strip()
                m = re.search(r"\[.*\]", raw, re.S)
                if m:
                    data = json.loads(m.group())
                    for d in data:
                        q = str(d.get("q", "")).strip()[:240]
                        choices = [str(c)[:120] for c in (d.get("choices") or [])][:4]
                        ai = int(d.get("answer_idx", 0))
                        if q and len(choices) == 4 and 0 <= ai < 4:
                            items.append({"q": q, "choices": choices, "answer_idx": ai,
                                          "explanation": str(d.get("explanation_short", ""))[:240]})
        except Exception:
            pass
    # fallback — deterministic from key_points
    if not items and key_points:
        for kp in key_points[:n]:
            kp = str(kp).strip()[:140]
            items.append({
                "q": f"Concernant « {kp} » : dire si l’affirmation est vraie.",
                "choices": ["VRAI", "FAUX", "Partiellement vrai", "Hors sujet"],
                "answer_idx": 0,
                "explanation": f"Ceci est un point clé de la séance : {kp}",
            })
    return items


def anki_deck(session_md: str, key_points: list[str]) -> str:
    """Generate a tab-separated text file directly importable into Anki.
    Line format: question[TAB]answer<br>source[TAB]tags
    """
    out = []
    # Q from each Question & réponses pair
    qa = re.findall(r"\*\*Q\*\*\s*([^—\n]+?)\s*—\s*\[Chat t=", session_md)
    for q in qa[:30]:
        a = q.strip().rstrip("?").strip()
        if len(a) > 5:
            out.append(f"{a}\tvoir la séance [Chat t=…] source=digest\tdémo virtuel-teacher=vous")
    # Section-aware capture: only Résumé + Points clés + Transcription bullets
    sections = {}
    cur = None
    for line in session_md.splitlines():
        m = re.match(r"^## \s*(.+?)\s*$", line)
        if m:
            cur = m.group(1).strip()
            sections[cur] = []
        elif cur is not None:
            sections[cur].append(line)
    wanted = ("Résumé (auto)", "Points clés", "Transcription verbatim (prof du cours)")
    for sec in wanted:
        for line in sections.get(sec, []):
            m = re.match(r"^-\s*(.+)$", line)
            if not m:
                continue
            txt = m.group(1).strip()
            if 15 < len(txt) < 220:
                out.append(f"{txt}\tInfo clé de la séance\tdémo virtuel-teacher=vous")
    if not out:
        out.append("Séance encore vide\tFaites extraire le BBB lien, puis Téléchargez à nouveau la fiche.\tdemo")
    return "\n".join(out) + "\n"
