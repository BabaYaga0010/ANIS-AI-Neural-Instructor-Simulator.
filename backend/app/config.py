import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _load_dotenv():
    env_file = BASE_DIR / ".env"
    if env_file.exists():
        for line in env_file.read_text().splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip())


_load_dotenv()
DATA_DIR = BASE_DIR / "data"
DB_PATH = os.environ.get("VT_DB_PATH", str(DATA_DIR / "app.db"))
DEV_INBOX = BASE_DIR / "dev-inbox.log"
FRONTEND_ORIGIN = "http://127.0.0.1:5173"


def _secret_key() -> str:
    """Random key persisted in the data dir: survives restarts, never hard-coded."""
    env = os.environ.get("SECRET_KEY")
    if env:
        return env
    key_file = DATA_DIR / ".secret_key"
    try:
        k = key_file.read_text().strip()
        if len(k) >= 32:
            return k
    except OSError:
        pass
    import secrets
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    k = secrets.token_urlsafe(48)
    key_file.write_text(k)
    os.chmod(key_file, 0o600)
    return k


SECRET_KEY = _secret_key()
ALGORITHM = "HS256"
TOKEN_TTL_DAYS = 30

# Per-profile AI keys are Fernet-encrypted at rest; key comes from env VT_ENCRYPTION_KEY.
VT_ENCRYPTION_KEY = os.environ.get("VT_ENCRYPTION_KEY", "")
# SUPNTI_STRICT=1 enforces @supmti.ac.ma signups. Default off ("recommandé", not enforced).
SUPNTI_STRICT = os.environ.get("SUPNTI_STRICT", "0") == "1"

VLM_API_KEY = os.environ.get("VLM_API_KEY", "")
VLM_API_BASE = os.environ.get("VLM_API_BASE", "https://api.openai.com/v1")
VLM_MODEL = os.environ.get("VLM_MODEL", "gpt-4o-mini")
ASSISTANT_API_KEY = os.environ.get("ASSISTANT_API_KEY", "")
ASSISTANT_API_BASE = os.environ.get("ASSISTANT_API_BASE", "https://api.openai.com/v1")
ASSISTANT_MODEL = os.environ.get("ASSISTANT_MODEL", "gpt-4o-mini")

BUDGET_TOKENS_PER_USER = int(os.environ.get("BUDGET_TOKENS_PER_USER", "500000"))
ADMIN_EMAILS = [e.strip().lower() for e in os.environ.get("ADMIN_EMAILS", "").split(",") if e.strip()]

BBB_BASE = "https://visioconference.supmti.ac.ma/presentation"
# Public files only — specific names, no crawling.
BBB_FILES = [
    "metadata.xml", "deskshare.xml", "slides_new.xml", "panzooms.xml",
    "shapes.svg", "presentation_text.json", "captions.json", "notes.html",
    "deskshare/deskshare.webm", "video/deskshare.webm", "video/deskshare.mp4",
    "deskshare.webm", "deskshare.mp4",
    "video/webcams.webm", "video/webcams.mp4",
    "audio.webm", "audio.mp4", "video/audio.webm",
]

RATE_LIMIT_PER_MIN = 30
