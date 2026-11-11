# Virtual Teacher — backend (production)

FastAPI + SQLite (SQLModel). SupMTI-only accounts, JWT auth, BBB ingestion pipeline,
RAG assistant with per-user monthly token budget.

## Run

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env   # fill in values; never commit .env
.venv/bin/python -m app.seed
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8010
```

## Test

```bash
.venv/bin/pytest -q
.venv/bin/ruff check app tests
```

Dev verification links are written to `dev-inbox.log` (no real email is sent).
