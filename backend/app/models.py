from datetime import datetime, timezone
from typing import Optional

from sqlmodel import Field, SQLModel
from sqlmodel.sql.sqltypes import UTCDateTime


class User(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    email: str = Field(unique=True, index=True)
    full_name: str = ""
    password_hash: str = ""
    role: str = "student"  # student | admin
    accent: str = "fr"
    lang: str = "fr"
    onboarded: bool = False
    verified: bool = False
    verify_token: Optional[str] = Field(default=None, index=True)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_type=UTCDateTime)


class Module(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    code: str = Field(unique=True, index=True)
    name: str
    professor: str = ""
    color: str = "#3b82f6"


class Enrollment(SQLModel, table=True):
    user_id: int = Field(primary_key=True, foreign_key="user.id")
    module_id: int = Field(primary_key=True, foreign_key="module.id")


class Session(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    module_id: int = Field(foreign_key="module.id", index=True)
    recording_id: Optional[str] = Field(default=None, index=True)
    title: str
    date: str = ""
    duration_s: float = 0.0
    participants: str = ""
    status: str = "ready"  # ready | processing
    language: str = "fr"
    summary_md: str = ""
    summary_preview: str = ""
    key_points: str = "[]"   # JSON list[str]
    homework: str = "[]"     # JSON list[{task, due}]
    share_windows: str = "[]"  # JSON list[{start_s,end_s}]
    qa_log: str = "[]"       # JSON list[{student, question, t_s}]
    score: int = 0
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_type=UTCDateTime)


class TranscriptSegment(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    session_id: int = Field(foreign_key="session.id", index=True)
    start_s: float
    end_s: float
    text: str


class LessonNote(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    session_id: int = Field(foreign_key="session.id", index=True)
    t_s: float = 0.0
    body: str


class Document(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    module_id: int = Field(foreign_key="module.id", index=True)
    type: str = "support"  # support | tp | td
    filename: str
    path: str
    pages: int = 1
    status: str = "ready"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_type=UTCDateTime)


class BudgetLedger(SQLModel, table=True):
    __tablename__ = "budget_ledger"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    tokens: int = 0
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_type=UTCDateTime)


class IngestJob(SQLModel, table=True):
    __tablename__ = "ingest_job"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id")
    bbb_url: str
    recording_id: str = ""
    status: str = "queued"  # queued | running | done | error
    step: str = ""
    progress: int = 0
    log_tail: str = "[]"  # JSON list[str]
    session_id: Optional[int] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_type=UTCDateTime)


class QuizCache(SQLModel, table=True):
    __tablename__ = "quiz_cache"
    id: Optional[int] = Field(default=None, primary_key=True)
    session_id: int = Field(foreign_key="session.id", unique=True)
    payload: str  # JSON
