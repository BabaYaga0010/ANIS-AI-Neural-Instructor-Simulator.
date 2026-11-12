import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlmodel import select

from .. import config, docindex
from ..db import get_session
from ..deps import current_user
from ..models import Document, Session, User

router = APIRouter(prefix="/api/documents", tags=["documents"])
DOC_DIR = Path(config.DATA_DIR) / "documents"


def doc_out(d: Document):
    return {"id": d.id, "module_id": d.module_id, "session_id": d.session_id,
            "type": d.type, "filename": d.filename,
            "pages": d.pages, "status": d.status, "created_at": d.created_at.isoformat()}


@router.get("")
def list_documents(module_id: int | None = None, session_id: int | None = None, type: str | None = None, q: str | None = None,
                   user: User = Depends(current_user), db=Depends(get_session)):
    stmt = select(Document)
    if module_id:
        stmt = stmt.where(Document.module_id == module_id)
    if session_id:
        stmt = stmt.where(Document.session_id == session_id)
    if type:
        stmt = stmt.where(Document.type == type)
    if q:
        stmt = stmt.where(Document.filename.contains(q))
    return [doc_out(d) for d in db.exec(stmt).all()]


@router.post("", status_code=201)
def upload_document(module_id: int = Form(...), type: str = Form("support"),
                    session_id: int | None = Form(None),
                    file: UploadFile = File(...),
                    user: User = Depends(current_user), db=Depends(get_session)):
    if type not in ("support", "tp", "td"):
        raise HTTPException(400, detail={"error": {"code": "validation", "message": "type must be support|tp|td"}})
    if session_id is not None:
        sess = db.get(Session, session_id)
        if sess is None:
            raise HTTPException(400, detail={"error": {"code": "validation", "message": "Séance introuvable"}})
        if sess.module_id != module_id:
            raise HTTPException(400, detail={"error": {"code": "validation", "message": "La séance choisie n'appartient pas à ce module"}})
    DOC_DIR.mkdir(parents=True, exist_ok=True)
    safe_name = Path(file.filename or "upload.bin").name
    dest = DOC_DIR / f"{uuid.uuid4().hex}_{safe_name}"
    size = 0
    with open(dest, "wb") as f:
        while chunk := file.file.read(1 << 16):
            size += len(chunk)
            f.write(chunk)
    # pages estimated from size (~50KB/page) — fake for v1, noted.
    pages = max(1, size // 50_000)
    d = Document(module_id=module_id, session_id=session_id, type=type, filename=safe_name,
                 path=str(dest), pages=pages, status="ready")
    db.add(d)
    db.commit()
    db.refresh(d)
    # extract text -> FTS so the Teacher can answer from this document
    docindex.index_document(d.id)
    db.refresh(d)
    return doc_out(d)


@router.get("/{doc_id}")
def get_document(doc_id: int, user: User = Depends(current_user), db=Depends(get_session)):
    d = db.get(Document, doc_id)
    if d is None:
        raise HTTPException(404, detail={"error": {"code": "not_found", "message": "Document not found"}})
    return doc_out(d)


@router.delete("/{doc_id}", status_code=204)
def delete_document(doc_id: int, user: User = Depends(current_user), db=Depends(get_session)):
    d = db.get(Document, doc_id)
    if d is None:
        raise HTTPException(404, detail={"error": {"code": "not_found", "message": "Document not found"}})
    docindex.remove_document(d.id)
    try:
        p = Path(d.path)
        if p.exists():
            p.unlink()
    except OSError:
        raise HTTPException(500, detail={"error": {"code": "internal", "message": "Could not delete file from disk"}})
    db.delete(d)
    db.commit()
    return None


@router.get("/{doc_id}/file")
def download_document(doc_id: int, user: User = Depends(current_user), db=Depends(get_session)):
    d = db.get(Document, doc_id)
    if d is None or not Path(d.path).exists():
        raise HTTPException(404, detail={"error": {"code": "not_found", "message": "Document not found"}})
    return FileResponse(d.path, filename=d.filename)
