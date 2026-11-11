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
    try:
        with sqlite3.connect(config.DB_PATH) as con:
            con.execute("CREATE VIRTUAL TABLE IF NOT EXISTS transcript_fts USING fts5(text, session_id UNINDEXED, start_s UNINDEXED)")
            con.execute("CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(body, session_id UNINDEXED, t_s UNINDEXED)")
            con.commit()
        FTS_OK = True
    except sqlite3.OperationalError:
        FTS_OK = False


def get_session():
    with OrmSession(engine) as s:
        yield s


def fts_available() -> bool:
    return FTS_OK
