from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import Text
from sqlmodel import Field, SQLModel
from sqlmodel.sql.sqltypes import UTCDateTime


class User(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    username: str = Field(default="", unique=True, index=True)
    email: str = Field(unique=True, index=True)
    full_name: str = ""
    password_hash: str = ""
    role: str = "student"  # student | admin
    accent: str = "fr"
    lang: str = "fr"
    onboarded: bool = False
    verified: bool = False
    verify_token: Optional[str] = Field(default=None, index=True)
    study: str = ""  # JSON: {year, field, modules_interest:[ids], goals:[str], level?}
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_type=UTCDateTime)


class AiSettings(SQLModel, table=True):
    __tablename__ = "ai_settings"
    id: Optional[int] = Field(default=None, primary_key=True)
    profile_id: int = Field(foreign_key="user.id", unique=True, index=True)
    assistant_endpoint: str = ""
    assistant_model: str = ""
    assistant_key_enc: str = ""
    vlm_endpoint: str = ""
    vlm_model: str = ""
    vlm_key_enc: str = ""
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_type=UTCDateTime)


class Module(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    code: str = Field(unique=True, index=True)
    name: str
    professor: str = ""
    professor_email: Optional[str] = Field(default=None)
    support_note: Optional[str] = Field(default=None, sa_type=Text)
    semester: Optional[str] = Field(default=None)
    description: Optional[str] = Field(default=None)
    color: str = "#3b82f6"
    persona_md: str = Field(default="", sa_type=Text)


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


class ChatLog(SQLModel, table=True):
    __tablename__ = "chat_log"
    id: Optional[int] = Field(default=None, primary_key=True)
    session_id: int = Field(foreign_key="session.id", index=True)
    t_s: float = 0.0
    sender: str = ""
    sender_role: str = "VIEWER"  # VIEWER | MODERATOR
    message: str = Field(sa_type=Text)


class Document(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    module_id: int = Field(foreign_key="module.id", index=True)
    session_id: Optional[int] = Field(default=None, foreign_key="session.id", index=True)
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
    target_session_id: Optional[int] = Field(default=None)  # fill this séance instead of creating a new one
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_type=UTCDateTime)


class QuizCache(SQLModel, table=True):
    __tablename__ = "quiz_cache"
    id: Optional[int] = Field(default=None, primary_key=True)
    session_id: int = Field(foreign_key="session.id", unique=True)
    payload: str  # JSON


class ChatSession(SQLModel, table=True):
    __tablename__ = "chat_session"
    id: Optional[int] = Field(default=None, primary_key=True)
    profile_id: int = Field(foreign_key="user.id", index=True)
    title: str = "Nouvelle conversation"
    scope_module_id: Optional[int] = Field(default=None, index=True)
    scope_session_id: Optional[int] = Field(default=None)
    model_override: str = ""
    think_level: str = ""
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_type=UTCDateTime)
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_type=UTCDateTime)


class ChatMessage(SQLModel, table=True):
    __tablename__ = "chat_message"
    id: Optional[int] = Field(default=None, primary_key=True)
    chat_session_id: int = Field(foreign_key="chat_session.id", index=True)
    role: str  # user | assistant
    content: str = Field(sa_type=Text)
    sources: str = "[]"  # JSON source chips
    mode: str = ""      # profile | env | error | not_in_course | memory
    tokens_used: int = 0
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_type=UTCDateTime)
