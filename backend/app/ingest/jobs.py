"""Background ingest job: download public BBB files -> normalize -> transcribe -> keyframes -> notes -> DB."""
import json
import re
import threading
from pathlib import Path

from sqlmodel import Session as OrmSession
from sqlmodel import select

from .. import ai_keys, chatextract, config, normalize, rag
from ..db import engine
from ..models import IngestJob, LessonNote, Module, Session, TranscriptSegment
from . import pipeline

_BBB_BOILER = re.compile(
    r"(?i)(welcome\s+to\s+bigbluebutton|bigbluebutton\s+is\s+an\s+open\s+source|designed\s+for\s+online\s+learning)")


def _log_job(db, job: IngestJob, msg: str):
    tail = json.loads(job.log_tail or "[]")
    tail.append(msg)
    job.log_tail = json.dumps(tail[-50:])
    db.add(job)
    db.commit()


def _set(db, job: IngestJob, **kw):
    for k, v in kw.items():
        setattr(job, k, v)
    db.add(job)
    db.commit()


def run_ingest_job(job_id: int):
    with OrmSession(engine) as db:
        job = db.get(IngestJob, job_id)
        if job is None:
            return
        _set(db, job, status="running", step="download", progress=5)
        out_dir = Path(config.DATA_DIR) / job.recording_id
        raw, clean, lesson_dir = out_dir / "raw", out_dir / "clean", out_dir / "lesson"
        log = lambda m: _log_job(db, job, m)  # noqa: E731
        try:
            pipeline.download_all(job.recording_id, raw, log)
            _set(db, job, step="parse", progress=30)
            meta = pipeline.parse_metadata(raw)
            windows = pipeline.parse_deskshare(raw)
            slides = pipeline.extract_slides_text(raw)
            _set(db, job, step="keyframes", progress=45)
            frames = pipeline.extract_keyframes(raw, windows, log)
            _set(db, job, step="transcribe", progress=60)
            audio = pipeline.pick_audio(raw)
            transcript = None
            if audio:
                log(f"transcribing {audio.name} ({pipeline.audio_duration(audio):.0f}s)")
                nvcf_key = ai_keys.resolve(db, job.user_id)["vlm"].get("key")
                transcript = pipeline.transcribe(audio, clean, log, nvcf_key=nvcf_key, language="fr-FR")
            else:
                log("no audio file found among candidates")
            lesson = {"meta": meta, "language": (transcript or {}).get("language"),
                      "screen_share_windows": [{"start_s": s, "end_s": e} for s, e in windows],
                      "slides_text": slides,
                      "transcript": (transcript or {}).get("segments", []),
                      "keyframes": frames,
                      "_frames_dir": str(lesson_dir / "frames")}
            lesson_dir.mkdir(parents=True, exist_ok=True)
            (lesson_dir / "lesson.json").write_text(json.dumps(lesson, ensure_ascii=False, indent=2))
            _set(db, job, step="vlm", progress=80)
            vlm_cfg = ai_keys.resolve(db, job.user_id)["vlm"]
            notes = pipeline.vlm_notes(lesson, log, vlm_cfg)
            # persist session
            _set(db, job, step="store", progress=90)
            target = job.target_session_id
            if target is not None:
                sess = db.get(Session, target)
                if sess is None:
                    raise RuntimeError(f"target séance {target} introuvable")
                # wipe previous transcript/notes, keep the séance row and its documents
                for old in db.exec(select(TranscriptSegment).where(TranscriptSegment.session_id == sess.id)).all():
                    db.delete(old)
                for old in db.exec(select(LessonNote).where(LessonNote.session_id == sess.id)).all():
                    db.delete(old)
                sess.recording_id = job.recording_id
                sess.date = meta.get("date") or sess.date
                sess.duration_s = float(meta.get("duration_s") or 0)
                sess.participants = str(meta.get("participants") or sess.participants)
                sess.status = "ready"
                sess.language = (transcript or {}).get("language") or sess.language or "fr"
                sess.summary_md = f"# {sess.title}\n\nCours: {meta.get('course', '')}"
                sess.summary_preview = sess.title[:200]
                sess.share_windows = json.dumps([{"start_s": s, "end_s": e} for s, e in windows])
                db.add(sess)
                db.commit()
                db.refresh(sess)
                log(f"updated séance #{sess.id} in place")
            else:
                sess = Session(
                    module_id=_module_for(meta.get("course", "")),
                    recording_id=job.recording_id,
                    title=meta.get("title") or f"Recording {job.recording_id[-6:]}",
                    date=meta.get("date") or "",
                    duration_s=float(meta.get("duration_s") or 0),
                    participants=str(meta.get("participants") or ""),
                    status="ready",
                    language=(transcript or {}).get("language") or "fr",
                    summary_md=f"# {meta.get('title', 'Enregistrement')}\n\nCours: {meta.get('course', '')}",
                    summary_preview=(meta.get("title") or "")[:200],
                    share_windows=json.dumps([{"start_s": s, "end_s": e} for s, e in windows]),
                    score=0,
                )
                db.add(sess)
                db.commit()
                db.refresh(sess)
            for seg in (transcript or {}).get("segments", []):
                db.add(TranscriptSegment(session_id=sess.id, start_s=seg["start"],
                                         end_s=seg["end"], text=seg["text"]))
            for i, note in enumerate(notes):
                db.add(LessonNote(session_id=sess.id, t_s=note.get("t_s", 0.0), body=note.get("body", "")))
            # add a note from slides so RAG has something even without VLM — drop BBB boilerplate
            slides_clean = [ln for ln in (slides or []) if not _BBB_BOILER.search(ln or "")]
            if slides_clean:
                db.add(LessonNote(session_id=sess.id, t_s=0.0, body="Slides: " + " | ".join(slides_clean)[:2000]))
            db.commit()
            rag.index_session(db, sess.id)
            chat_stats = chatextract.extract_chat(job.recording_id, sess.id)
            log(f"chat extracted: {chat_stats}")
            # Bring & Turn — full digest with constrained LLM resume if a key is configured
            from sqlmodel import select as _sel

            from ..models import ChatLog
            chat_rows = db.exec(_sel(ChatLog).where(ChatLog.session_id == sess.id)
                                .order_by(ChatLog.t_s)).all()
            chat_lines = [{"t_s": c.t_s, "sender": c.sender,
                           "sender_role": c.sender_role, "message": c.message} for c in chat_rows]
            fields = {"id": sess.id, "title": sess.title,
                      "module_code": "", "module_title": "",
                      "teacher_name": "", "date": (sess.date or "")[:10],
                      "duration_s": sess.duration_s, "participants": sess.participants,
                      "homework": sess.homework}
            mod = db.get(Module, sess.module_id)
            fields["module_code"] = mod.code if mod else ""
            fields["module_title"] = mod.name if mod else ""
            fields["teacher_name"] = mod.professor if (mod and mod.professor) else ""
            cfg = ai_keys.resolve(db, job.user_id)["assistant"]
            digest_md = normalize.build_full_digest(fields, chat_lines, notes, [], cfg, transcript_segments=(transcript or {}).get('segments', []))
            sess.summary_md = digest_md
            db.add(sess)
            db.commit()
            log(f"digest written ({len(digest_md)} chars)")
            _set(db, job, status="done", step="done", progress=100, session_id=sess.id)
            log("ingest complete")
        except Exception as e:
            log(f"ERROR: {type(e).__name__}: {e}")
            _set(db, job, status="error", step="error")


def _module_for(course: str) -> int:
    """Map a BBB course name to a module; default to first module."""
    with OrmSession(engine) as db:
        mods = db.exec(select(Module)).all()
        if not mods:
            raise RuntimeError("no modules seeded")
        c = (course or "").lower()
        for m in mods:
            if m.code.lower() in c or m.name.lower()[:20] in c:
                return m.id
        if "mobile" in c:
            for m in mods:
                if m.code == "DM210":
                    return m.id
        if "r\u00e9seau" in c or "network" in c:
            for m in mods:
                if m.code == "RT301":
                    return m.id
        return mods[0].id


def start_job(job_id: int):
    threading.Thread(target=run_ingest_job, args=(job_id,), daemon=True).start()
