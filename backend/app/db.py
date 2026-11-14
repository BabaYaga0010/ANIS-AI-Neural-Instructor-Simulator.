import sqlite3

from sqlmodel import Session as OrmSession
from sqlmodel import SQLModel, create_engine

from . import config

connect_args = {"check_same_thread": False}
engine = create_engine(f"sqlite:///{config.DB_PATH}", connect_args=connect_args)

FTS_OK = False


def init_db():
    global FTS_OK
    SQLModel.metadata.create_all(engine)
    _migrate()
    try:
        with sqlite3.connect(config.DB_PATH) as con:
            con.execute("CREATE VIRTUAL TABLE IF NOT EXISTS transcript_fts USING fts5(text, session_id UNINDEXED, start_s UNINDEXED)")
            con.execute("CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(body, session_id UNINDEXED, t_s UNINDEXED)")
            doc_cols = {r[1] for r in con.execute("PRAGMA table_info(document_fts)")}
            if doc_cols and "session_id" not in doc_cols:
                con.execute("DROP TABLE document_fts")
                doc_cols = set()
            con.execute("CREATE VIRTUAL TABLE IF NOT EXISTS document_fts USING fts5(text, document_id UNINDEXED, module_id UNINDEXED, page UNINDEXED, session_id UNINDEXED)")
            con.execute("CREATE VIRTUAL TABLE IF NOT EXISTS chat_fts USING fts5(message, sender UNINDEXED, role UNINDEXED, session_id UNINDEXED, t_s UNINDEXED)")
            con.commit()
        FTS_OK = True
    except sqlite3.OperationalError:
        FTS_OK = False
    # keep document_fts consistent (rebuilds after schema change; cheap at this scale)
    try:
        from . import docindex
        docindex.reindex_all()
    except Exception:
        pass


def _migrate():
    """Lightweight additive migrations for existing SQLite files (no data loss)."""
    with sqlite3.connect(config.DB_PATH) as con:
        cols = {r[1] for r in con.execute("PRAGMA table_info(user)").fetchall()}
        if "username" not in cols:
            con.execute("ALTER TABLE user ADD COLUMN username VARCHAR NOT NULL DEFAULT ''")
            # backfill unique username from email prefix + id
            for uid, email in con.execute("SELECT id, email FROM user").fetchall():
                base = (email.split("@")[0] or "user")[:24]
                con.execute("UPDATE user SET username=? WHERE id=?", (f"{base}{uid}", uid))
            con.execute("CREATE UNIQUE INDEX IF NOT EXISTS ix_user_username ON user(username)")
        if "study" not in cols:
            con.execute("ALTER TABLE user ADD COLUMN study VARCHAR NOT NULL DEFAULT ''")
        mcols = {r[1] for r in con.execute("PRAGMA table_info(module)").fetchall()}
        ccols = {r[1] for r in con.execute("PRAGMA table_info(chat_session)").fetchall()}
        if ccols and "model_override" not in ccols:
            con.execute("ALTER TABLE chat_session ADD COLUMN model_override VARCHAR NOT NULL DEFAULT ''")
        if ccols and "think_level" not in ccols:
            con.execute("ALTER TABLE chat_session ADD COLUMN think_level VARCHAR NOT NULL DEFAULT ''")
        if mcols and "persona_md" not in mcols:
            con.execute("ALTER TABLE module ADD COLUMN persona_md TEXT NOT NULL DEFAULT ''")
        jcols = {r[1] for r in con.execute("PRAGMA table_info(ingest_job)").fetchall()}
        if jcols and "target_session_id" not in jcols:
            con.execute("ALTER TABLE ingest_job ADD COLUMN target_session_id INTEGER")
        dcols = {r[1] for r in con.execute("PRAGMA table_info(document)").fetchall()}
        if dcols and "session_id" not in dcols:
            con.execute("ALTER TABLE document ADD COLUMN session_id INTEGER REFERENCES session(id)")
        if mcols:  # table exists
            if "professor_email" not in mcols:
                con.execute("ALTER TABLE module ADD COLUMN professor_email VARCHAR")
            if "support_note" not in mcols:
                con.execute("ALTER TABLE module ADD COLUMN support_note TEXT")
            if "semester" not in mcols:
                con.execute("ALTER TABLE module ADD COLUMN semester VARCHAR")
            if "description" not in mcols:
                con.execute("ALTER TABLE module ADD COLUMN description VARCHAR")
        con.commit()


def get_session():
    with OrmSession(engine) as s:
        yield s


def fts_available() -> bool:
    return FTS_OK
