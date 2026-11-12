import json

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import select

from ..db import get_session
from ..deps import current_user, rate_limit
from ..ingest import extract_recording_id
from ..ingest.jobs import start_job
from ..models import IngestJob, Session, User

router = APIRouter(prefix="/api/ingest", tags=["ingest"])


class IngestIn(BaseModel):
    bbb_url: str
    force: bool = False  # explicit re-ingest of an already-imported séance
    session_id: int | None = None  # bind the extraction to this séance instead of creating a new one


def job_out(j: IngestJob):
    return {"id": j.id, "job_id": j.id, "recording_id": j.recording_id, "status": j.status,
            "step": j.step, "progress": j.progress, "session_id": j.session_id,
            "log_tail": json.loads(j.log_tail or "[]")}


@router.post("", status_code=202)
def create_ingest(body: IngestIn, user: User = Depends(rate_limit), db=Depends(get_session)):
    rid = extract_recording_id(body.bbb_url)
    if rid is None:
        raise HTTPException(400, detail={"error": {"code": "invalid_url",
                                                   "message": "URL de playback BBB invalide (recording id attendu)"}})
    if user.role != "admin":
        raise HTTPException(403, detail={"error": {"code": "forbidden", "message": "Ingestion réservée aux admins"}})
    running = db.exec(select(IngestJob).where(IngestJob.recording_id == rid,
                                              IngestJob.status.in_(["queued", "running"]))).first()
    if running is not None:
        return {"job_id": running.id, "already_running": True}
    target = None
    if body.session_id is not None:
        target = db.get(Session, body.session_id)
        if target is None:
            raise HTTPException(404, detail={"error": {"code": "not_found", "message": "Séance introuvable"}})
        if target.recording_id and not body.force:
            raise HTTPException(409, detail={"error": {"code": "already_ingested",
                                                       "message": "Cette séance est déjà liée à un enregistrement",
                                                       "session_id": target.id}})
    elif not body.force:
        existing = db.exec(select(Session).where(Session.recording_id == rid)).first()
        if existing is not None:
            raise HTTPException(409, detail={"error": {"code": "already_ingested",
                                                       "message": "Cette séance est déjà ingérée",
                                                       "session_id": existing.id}})
    job = IngestJob(user_id=user.id, bbb_url=body.bbb_url, recording_id=rid, status="queued",
                    target_session_id=body.session_id)
    db.add(job)
    db.commit()
    db.refresh(job)
    start_job(job.id)
    return {"job_id": job.id}


@router.get("/{job_id}")
def get_job(job_id: int, user: User = Depends(current_user), db=Depends(get_session)):
    j = db.get(IngestJob, job_id)
    if j is None:
        raise HTTPException(404, detail={"error": {"code": "not_found", "message": "Job not found"}})
    if user.role != "admin" and j.user_id != user.id:
        raise HTTPException(403, detail={"error": {"code": "forbidden", "message": "Not your job"}})
    return job_out(j)


@router.get("")
def list_jobs(user: User = Depends(current_user), db=Depends(get_session)):
    stmt = select(IngestJob).order_by(IngestJob.created_at.desc())
    if user.role != "admin":
        stmt = stmt.where(IngestJob.user_id == user.id)
    return [job_out(j) for j in db.exec(stmt).all()]
