"""Extract text from uploaded PDFs into document_fts (FTS5) for RAG."""
import sqlite3
from pathlib import Path

from sqlmodel import Session as OrmSession
from sqlmodel import select

from . import config
from .db import engine
from .models import Document

CHUNK = 2500  # chars per indexed row


def _chunks(text: str):
    text = " ".join((text or "").split())
    for i in range(0, len(text), CHUNK):
        yield text[i:i + CHUNK]


def index_document(doc_id: int) -> dict:
    """(Re)build FTS rows for one document. Returns {indexed: bool, pages: int, chunks: int}."""
    with OrmSession(engine) as db:
        d = db.get(Document, doc_id)
        if d is None:
            return {"indexed": False, "pages": 0, "chunks": 0}
        path = Path(d.path)
        pages, chunks = 0, 0
        rows = []
        sess_key = int(d.session_id or 0)
        if path.suffix.lower() == ".pdf" and path.exists():
            try:
                from pypdf import PdfReader
                reader = PdfReader(str(path))
                pages = len(reader.pages)
                for pno, page in enumerate(reader.pages, start=1):
                    try:
                        text = page.extract_text() or ""
                    except Exception:
                        text = ""
                    for chunk in _chunks(text):
                        rows.append((chunk, d.id, d.module_id, pno, sess_key))
                        chunks += 1
                d.pages = pages
            except Exception:
                pass
        with sqlite3.connect(config.DB_PATH) as con:
            con.execute("DELETE FROM document_fts WHERE document_id=?", (d.id,))
            con.executemany("INSERT INTO document_fts(text, document_id, module_id, page, session_id) VALUES (?,?,?,?,?)", rows)
            con.commit()
        d.status = "ready"
        db.add(d)
        db.commit()
        return {"indexed": bool(rows), "pages": pages, "chunks": chunks}


def remove_document(doc_id: int) -> None:
    with sqlite3.connect(config.DB_PATH) as con:
        con.execute("DELETE FROM document_fts WHERE document_id=?", (doc_id,))
        con.commit()



def reindex_all() -> int:
    """Rebuild document_fts from the documents table. Returns count."""
    with OrmSession(engine) as db:
        ids = [d.id for d in db.exec(select(Document)).all()]
    n = 0
    for doc_id in ids:
        index_document(doc_id)
        n += 1
    return n


def doc_scope(db, session_id: int | None, module_id: int | None):
    """Returns (module_ids_or_None, session_id_or_None).

    module_ids None -> all modules (Général).
    session_id set   -> séance-scoped: séance docs + module-level docs of the same module.
    """
    if module_id is not None:
        return ([module_id], None)
    if session_id is not None:
        from .models import Session as CourseSession
        s = db.get(CourseSession, session_id)
        return ([s.module_id] if s else [], session_id)
    return (None, None)
