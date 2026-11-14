# Virtual Teacher

**SupMTI's AI study assistant, grounded exclusively in what was actually taught in your cours.**

![CI](https://github.com/BabaYaga0010/virtual-teacher-app/actions/workflows/ci.yml/badge.svg)

Virtual Teacher ingests a BigBlueButton course recording (chat + audio + screen) and builds a single Markdown **séance digest** that fuses everything the professor said and did — then a **Virtual Teacher** (your professor's "version virtuelle", extracted from the recording, not a generic chatbot) answers student questions strictly from it, with citations to séance timestamps, documents and screens.

## Architecture

```
web/      React + Vite + Tailwind SPA (dark "Studio Noir", KaTeX-rendered digests)
backend/  FastAPI + SQLModel + SQLite (FTS5 RAG over sessions/docs/chat/screens)
docs/     Bring & Turn digest algorithm + pipeline notes
```

**Bring & Turn** (ingest): BBB public playback URL → audio transcription (NVIDIA Parakeet) + VLM screen keyframes + chat extraction → deterministic slots (commands/URLs/Q&A) → evidence-constrained LLM Résumé/Points (every bullet must pass an evidence token-overlap gate) → one `séance.md` per séance.

**Ask the Teacher** (chat): `DIGEST` (authoritative séance memory) + `CONTEXT` (FTS hits from transcript/notes/docs/chat/keyframes) + **PERSONA** (version virtuelle du prof extraite de ses séances) — citation-strict, no outside knowledge, no hallucinated references.

## Run

```bash
# backend
cd backend && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt \
  && cp .env.example .env   # fill secrets; never commit .env
.venv/bin/python -m app.seed
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8010

# frontend
cd web && npm ci && npm run dev     # http://127.0.0.1:5173 (proxy → :8010)
```

## Test

```bash
cd backend && .venv/bin/pytest -q && .venv/bin/ruff check app
cd web && npm run build
```

CI runs both on every push to `master` and on every PR — see [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

## Contributing

Contributions are welcome. Please:

1. **Never commit secrets** (`.env`, API keys, student data). `.gitignore` already excludes `backend/.env` and `backend/data/`.
2. **Keep answers grounded**: any Virtual Teacher "improvement" must not let the model answer beyond course content.
3. Add or update tests for backend changes (`pytest`), and keep `npm run build` green.
4. Open a PR against `master` — CI must pass.

## Disclaimer

This is a personal learning project. SupMTI course recordings belong to their authors; ingestion of private classroom data requires authorization before any real-world deployment. The "version virtuelle" persona label is deliberately visible to students — it is an extracted style profile, not a claim of professor endorsement.
