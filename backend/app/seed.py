"""Seed modules + fixture sessions + admin user (random password printed ONCE, dev only).
Set SEED_ADMIN=0 to skip admin seeding (used by tests)."""
import json
import os
import re
import secrets
import string
from pathlib import Path

from sqlmodel import Session as OrmSession
from sqlmodel import select

from . import config, rag
from .db import engine, init_db
from .models import LessonNote, Module, Session, TranscriptSegment
from .security import hash_password

FIXTURE = Path(__file__).resolve().parent.parent / "fixtures" / "seed.json"


def main():
    init_db()
    data = json.loads(FIXTURE.read_text())
    with OrmSession(engine) as db:
        modules = {}
        for m in data["modules"]:
            mod = db.exec(select(Module).where(Module.code == m["code"])).first()
            if mod is None:
                mod = Module(**m)
                db.add(mod)
                db.commit()
                db.refresh(mod)
            modules[mod.code] = mod
        for s in data["sessions"]:
            if s.get("recording_id") and db.exec(select(Session).where(Session.recording_id == s["recording_id"])).first():
                continue
            if not s.get("recording_id") and db.exec(select(Session).where(Session.title == s["title"])).first():
                continue
            sess = Session(
                module_id=modules[s["module_code"]].id,
                recording_id=s.get("recording_id"),
                title=s["title"], date=s["date"], duration_s=s["duration_s"],
                participants=s["participants"], status=s["status"], language=s["language"],
                summary_md=s["summary_md"], summary_preview=s["summary_preview"],
                key_points=json.dumps(s["key_points"], ensure_ascii=False),
                homework=json.dumps(s["homework"], ensure_ascii=False),
                share_windows=json.dumps(s["share_windows"]),
                qa_log=json.dumps(s["qa_log"], ensure_ascii=False),
                score=s.get("score", 0),
            )
            db.add(sess)
            db.commit()
            db.refresh(sess)
            for seg in s["transcript"]:
                db.add(TranscriptSegment(session_id=sess.id, start_s=seg["start"],
                                         end_s=seg["end"], text=seg["text"]))
            for n in s["notes"]:
                db.add(LessonNote(session_id=sess.id, t_s=n["t_s"], body=n["body"]))
            db.commit()
            rag.index_session(db, sess.id)
        # admin from ADMIN_EMAILS, random password printed once — only if NO profile exists yet
        # (single-profile install: never create a second account)
        from sqlmodel import func as _func

        from .models import User
        if os.environ.get("SEED_ADMIN", "1") == "0":
            print("[seed] SEED_ADMIN=0 — skipping admin seed")
        elif (db.exec(select(_func.count(User.id))).one() or 0) > 0:
            print("[seed] profile already exists — skipping admin seed (single-profile install)")
        else:
            for email in config.ADMIN_EMAILS:
                if db.exec(select(User).where(User.email == email)).first():
                    continue
                pw = "".join(secrets.choice(string.ascii_letters + string.digits) for _ in range(16))
                uname = re.sub(r"[^a-zA-Z0-9_.-]", "", email.split("@")[0])[:24] or "admin"
                db.add(User(username=uname, email=email, full_name="Admin SupMTI",
                            password_hash=hash_password(pw),
                            role="admin", verified=True))
                db.commit()
                print(f"[seed] ADMIN {email} password (shown once, dev only): {pw}")
    print("[seed] done")


if __name__ == "__main__":
    main()
