"""Unit tests for the Bring & Turn normaliser (deterministic stages).

No LLM, no network, no DB — pure extraction logic that must always work.
"""

import pytest

from app import normalize

# ─── Stage 1 · commands & URLs ───────────────────────────────

def test_extracts_shell_commands_with_sources():
    lines = [
        {"t_s": 553.0, "sender": "prof", "sender_role": "MODERATOR", "message": "ss -tulpn | grep :80"},
        {"t_s": 554.0, "sender": "prof", "sender_role": "MODERATOR", "message": "apt install nano"},
        {"t_s": 558.0, "sender": "stu", "sender_role": "VIEWER", "message": "bonjour tout le monde"},
    ]
    cmds = normalize.extract_commands(lines)
    assert any("ss -tulpn" in c["command"] for c in cmds)
    assert any("apt install nano" in c["command"] for c in cmds)
    assert all("t_s" in c and "sender_role" in c for c in cmds)
    assert not any("bonjour" in c["command"] for c in cmds)


def test_extracts_urls_with_sources():
    lines = [
        {"t_s": 10.0, "sender": "prof", "sender_role": "MODERATOR",
         "message": "met l'index dans /var/www/html, http://51.20.89.25 tire dessus"},
        {"t_s": 11.0, "sender": "stu", "sender_role": "VIEWER",
         "message": "look at https://aws.amazon.com/free"},
    ]
    urls = normalize.extract_urls(lines)
    assert any("51.20.89.25" in u["url"] for u in urls)
    assert any("aws.amazon.com" in u["url"] for u in urls)


def test_extract_handles_empty_and_mixed():
    assert normalize.extract_commands([]) == []
    assert normalize.extract_urls([]) == []


# ─── Stage 1 · Q&A pairing ──────────────────────────────────

def test_qa_pairs_viewer_question_with_moderator_answer_in_window():
    lines = [
        {"t_s": 100.0, "sender": "mohamed", "sender_role": "VIEWER",
         "message": "Serait-il possible pour l'école de nous fournir des comptes pour Azure ou AWS ?"},
        {"t_s": 115.0, "sender": "prof", "sender_role": "MODERATOR",
         "message": "Non, mais AWS signup Builder ID est gratuit"},
        {"t_s": 500.0, "sender": "stu", "sender_role": "VIEWER", "message": "question hors sujet ?"},
        {"t_s": 520.0, "sender": "prof", "sender_role": "MODERATOR", "message": "oui"},
    ]
    pairs = normalize.pair_qa(lines)
    # 2 questions within 200s window
    assert len(pairs) == 2
    aws = next(p for p in pairs if "Azure" in p["question"])
    assert aws["answer"] is not None
    assert "Builder ID" in aws["answer"]
    assert aws["question_t_s"] == pytest.approx(100.0)
    assert aws["answer_t_s"] == pytest.approx(115.0)


def test_qa_question_without_answer_stays_unpaired():
    lines = [
        {"t_s": 300.0, "sender": "mohamed", "sender_role": "VIEWER",
         "message": "comment faire le routage ?"},
    ]
    pairs = normalize.pair_qa(lines)
    assert len(pairs) == 1
    assert pairs[0]["answer"] is None


def test_qa_ignores_lines_without_question_mark_or_signal():
    lines = [
        {"t_s": 300.0, "sender": "stu", "sender_role": "VIEWER", "message": "bonjour"},
        {"t_s": 301.0, "sender": "prof", "sender_role": "MODERATOR", "message": "bonjour"},
    ]
    pairs = normalize.pair_qa(lines)
    assert pairs == []


# ─── Stage 4 · post-verification ─────────────────────────────

def test_verifier_admits_claim_present_in_evidence():
    evidence = ["ss -tulpn | grep :80", "apache2 start", "aws.amazon.com/free"]
    assert normalize.verify_claim("ss -tulpn | grep :80 est utilisé en cours", evidence)
    assert normalize.verify_claim("installation apache2 start effectuée", evidence)
    assert normalize.verify_claim("pas de mention de docker ici", evidence) is False


# ─── End-to-end deterministic slot render ────────────────────

def test_assemble_digest_is_deterministic():
    session = {
        "id": 6, "title": "Séance 3 — Admin Réseaux",
        "module_code": "RT301", "module_title": "Administration Réseaux",
        "teacher_name": "prof", "date": "2026-10-29", "duration_s": 7260,
        "participants": 179, "homework": "reste sur Ubuntu",
    }
    chat = [
        {"t_s": 553.0, "sender": "prof", "sender_role": "MODERATOR", "message": "ss -tulpn | grep :80"},
        {"t_s": 554.0, "sender": "prof", "sender_role": "MODERATOR", "message": "/etc/init.d/apache2 start"},
    ]
    md = normalize.assemble_digest(session, chat, keyframes=[], homework=["reste sur Ubuntu"])
    # Deterministic sections must appear, in fixed order, even without empty AI sections
    assert md.startswith("# Séance 3")
    assert "## Commandes" in md
    assert "ss -tulpn" in md
    assert "## Questions & réponses" in md
    assert "## Sources" in md
    # No markdown broken
    assert md.count("**") % 2 == 0 or "**" not in md
    # Every source tag present
    assert "Chat t=" in md




def test_teacher_frame_is_self_contained():
    md = normalize.teacher_frame("BD1", "Big Data", 135, 233)
    assert "RÉPERTOIRE" not in md  # not a branding
    assert "TEACHER FRAME" in md
    assert "Transcription verbatim" in md
    assert "NE répète pas" in md  # RGPD rule present
    assert "French" in md or "Français" in md or "français" in md
