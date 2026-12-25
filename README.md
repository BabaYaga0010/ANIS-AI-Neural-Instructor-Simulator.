<div align="center">

# ANIS — AI Neural Instructor Simulator

**Virtual Teacher — AI study assistant that attends your online classes**

AI-powered study assistant for engineering students who attend online classes via **BigBlueButton** (BBB). When you can't join a live virtual classroom, Virtual Teacher ingests the recording, extracts every meaningful detail, normalizes it with data-science algorithms, and creates a **"version virtuelle"** of your professor — an AI persona that answers your questions strictly from the course content, with citations to séance timestamps and screens.

<br />

[![FastAPI](https://img.shields.io/badge/FastAPI-005571?logo=fastapi)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react)](https://reactjs.org/)
[![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3-06B6D4?logo=tailwindcss)](https://tailwindcss.com/)
[![Python](https://img.shields.io/badge/Python-3776AB?logo=python)](https://www.python.org/)
[![SQLite](https://img.shields.io/badge/SQLite-07405E?logo=sqlite)](https://www.sqlite.org/)
[![MIT License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

</div>

---

# Virtual Teacher App — SupMTI AI Study Assistant

> **\"When I can't be in the classroom, my teacher's virtual version answers me — strictly from what was actually taught.\"**

An AI-powered study assistant for engineering students who attend online classes via **BigBlueButton** (BBB). When you can't join a live virtual classroom, Virtual Teacher ingests the recording, extracts every meaningful detail, normalizes it with data-science algorithms, and creates a **\"version virtuelle\"** of your professor — an AI persona that answers your questions strictly from the course content, with citations to séance timestamps and screens.

---

## Table of Contents

- [The Idea](#the-idea)
- [How It Works](#how-it-works)
- [Architecture](#architecture)
- [The Pipeline — Bring & Turn](#the-pipeline--bring--turn)
- [Ask the Teacher — Version Virtuelle](#ask-the-teacher--version-virtuelle)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Configuration](#configuration)
- [Usage](#usage)
- [Testing](#testing)
- [Security & Privacy](#security--privacy)
- [Data Science — Normalization](#data-science--normalization)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

---

## The Idea

I'm an engineering student at **SupMTI** studying online. My university uses **BigBlueButton** (open-source virtual classroom) and **Moodle** for distance learning. When I can't attend a live session — because I have to travel to campus for exams, for example — I lose access to what the professor actually said and showed.

**Virtual Teacher App is my solution.** It:

1. **Ingests a BBB course recording** — public playback resources (metadata, chat, audio, screen-share)
2. **Normalizes the data** using data-science algorithms to make it readable and structured
3. **Extracts the professor's "version virtuelle"** — their teaching style, key concepts, and answers, from the recording itself
4. **Lets me ask questions later** — the AI answers like my teacher would, based only on what happened in that séance, with citations to timestamps and screens

Instead of generic chatbot answers, you get **your professor's voice, grounded in your actual course**.

---

## How It Works

```
┌─────────────────────────────────────────────────────────────────┐
│  1. INGEST (Bring & Turn)                                       │
│  BBB playback URL → metadata + chat + audio + screen →         │
│  deterministic normalization → evidence-constrained LLM digest │
│  → one séance.md per course session                             │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  2. ASK THE TEACHER (version virtuelle)                         │
│  DIGEST (séance memory) + CONTEXT (FTS hits) + PERSONA          │
│  (professor style extracted from séances) → citation-strict     │
│  answers, no outside knowledge, no hallucination                │
└─────────────────────────────────────────────────────────────────┘
```

---

## Architecture

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Frontend** | React + Vite + Tailwind CSS | Dark "Studio Noir" SPA, KaTeX-rendered digests, GSAP/Framer Motion |
| **Backend** | FastAPI + SQLModel + SQLite | REST API, ingestion pipeline, RAG (FTS5), authentication |
| **Transcription** | NVIDIA Parakeet / faster-whisper | Audio → text (French by default) |
| **Vision-Language** | VLM (GPT-4o-mini / NVIDIA NIM) | Screen keyframes → descriptive notes |
| **Vector/Search** | SQLite FTS5 | Full-text search over transcript, chat, notes, docs |
| **Auth** | JWT + passlib (bcrypt) | SupMTI-restricted signup, per-user encrypted AI keys |
| **Storage** | SQLite + local file system | Sessions, digests, uploaded documents, user profiles |

### Repository Layout

```
virtual-teacher-app/
├── backend/                         # FastAPI + SQLModel + SQLite
│   ├── app/
│   │   ├── main.py                  # FastAPI app, all routers mounted
│   │   ├── config.py                # Env-based config (two API keys, budgets)
│   │   ├── db.py                    # SQLite initialization
│   │   ├── models.py                # SQLModel schemas (sessions, digests, docs, users)
│   │   ├── security.py              # JWT, password hashing, rate limiting
│   │   ├── crypto.py                # Fernet encryption for per-user AI keys at rest
│   │   ├── normalize.py             # Bring & Turn: commands, URLs, Q&A pairing, digest assembly
│   │   ├── ingest/
│   │   │   ├── pipeline.py          # BBB download → ffmpeg → ASR → VLM → merged notes
│   │   │   └── jobs.py              # Background ingest jobs with token budgets
│   │   ├── asr.py                   # NVIDIA NIM ASR + local faster-whisper fallback
│   │   ├── chatextract.py           # Chat extraction from BBB XML
│   │   ├── docindex.py              # FTS5 RAG index over documents/chat/screens
│   │   ├── memory.py                # User profile memory (encrypted AI keys)
│   │   ├── rag.py                   # Retrieval + generation (DIGEST + CONTEXT + PERSONA)
│   │   ├── ai_keys.py               # API key management (VLM vs ASSISTANT)
│   │   ├── routers/                 # auth, sessions, ingest, ask, assistant, modules, ...
│   │   └── seed.py                  # Database seed
│   ├── tests/                       # pytest: ingest, auth, normalize, RAG, settings, budget
│   ├── requirements.txt             # Python dependencies
│   ├── .env.example                 # Copy to .env, fill secrets — NEVER commit .env
│   └── .dockerignore
├── web/                             # React + Vite + Tailwind SPA
│   ├── src/
│   │   ├── components/              # UI components (Studio Noir theme)
│   │   ├── pages/                   # Landing, sign-in, onboarding, séance viewer, chat
│   │   ├── lib/                     # API client, utils
│   │   └── App.jsx                  # Router
│   ├── tailwind.config.js           # Dark theme tokens
│   ├── vite.config.js
│   └── package.json
├── docs/                            # Bring & Turn algorithm + pipeline notes
├── BEST_PRACTICES.md                # Production workflow & quality gates
├── .gitignore                       # Excludes .env, data/, node_modules/, dist/
└── README.md                        # This file
```

---

## The Pipeline — Bring & Turn

The **ingest** pipeline turns a public BBB playback URL into a structured séance digest:

```
BBB public playback URL
    │
    ▼
Download whitelisted files (metadata.xml, deskshare.xml,
webcams.webm [audio], deskshare__deskshare.webm [screen])
    │
    ▼
ffmpeg: extract audio (16 kHz mono) → faster-whisper (local) or NVIDIA NIM ASR
    │
    ▼
Change-detect keyframes in screen-share (ffmpeg scene score) → VLM describes each
    │
    ▼
Chat extraction from BBB XML (commands, URLs, Q&A pairing)
    │
    ▼
Deterministic normalization (data-science step):
  - Commands (apt, sudo, git, docker, etc.) extracted with timestamps
  - URLs cited with sender and timestamp
  - Student Q&A paired with professor answers (200s window)
  - Student names masked (RGPD); professor names kept
    │
    ▼
Evidence-constrained LLM pass (Résumé / Points clés only):
  - Every bullet must pass a token-overlap evidence gate
  - No claim beyond the séance content
    │
    ▼
One séance.md per séance — ready for the Virtual Teacher
```

### Deterministic sections (zero AI)
- Command extraction with timestamps
- URL extraction with context
- Student Q&A pairing
- Student name masking (Étudiant·e) for RGPD compliance

### LLM-authored sections (constrained)
- **Résumé** — 3 bullets, ≤12 words each, factually grounded
- **Points clés** — 4 bullets max, evidence-verified

---

## Ask the Teacher — Version Virtuelle

When you ask a question, the system doesn't search the web. It uses three layers:

| Layer | Source | Role |
|-------|--------|------|
| **DIGEST** | The séance.md (authoritative memory) | Primary course content |
| **CONTEXT** | SQLite FTS5 hits (transcript, chat, notes, docs, keyframes) | Supporting evidence |
| **PERSONA** | Professor's style extracted from their séances | Answers "like your teacher would" |

**Rules:**
- ✅ Answers only from course content — no outside knowledge
- ✅ Every claim carries a source chip: `[Séance t=MM:SS]` or `[CONTEXT ...]`
- ✅ Professor persona: teaching style extracted from actual séances
- ✅ Out-of-scope questions: *"Ça n'est pas couvert dans cette séance"*
- ✅ Student names never repeated in responses (RGPD)
- ✅ Cross-references: when DIGEST + document CONTEXT both cover a topic, weave them citing both

---

## Project Structure Detail

### Backend routers

| Router | Purpose |
|--------|---------|
| `auth.py` | JWT signup/sign-in, SupMTI email restriction |
| `sessions.py` | Séance CRUD, has_bbb status |
| `ingest.py` | Trigger/manage BBB ingestion jobs |
| `ask.py` | Ask the Teacher — RAG chat with citations |
| `assistant.py` | Virtual Teacher persona answers |
| `modules.py` | Course module management |
| `documents.py` | Uploaded document support (PDFs alongside séances) |
| `quiz.py` | Quiz generation from séance content |
| `search.py` | Full-text search (FTS5) across content |
| `settings.py` | Per-user encrypted AI keys, budget tracking |
| `admin.py` | Admin operations |
| `memory.py` | User profile memory |

### Key backend modules

| Module | Purpose |
|--------|---------|
| `normalize.py` | Bring & Turn deterministic normalization + digest assembly |
| `ingest/pipeline.py` | BBB download, ASR, keyframes, VLM notes |
| `ingest/jobs.py` | Background job queue with token budgets |
| `asr.py` | NVIDIA NIM ASR + faster-whisper local fallback |
| `chatextract.py` | Chat extraction from BBB playback XML |
| `docindex.py` | SQLite FTS5 RAG index |
| `rag.py` | Retrieval + generation pipeline |
| `ai_keys.py` | Dual-key management (VLM vs Assistant) |
| `crypto.py` | Fernet encryption for per-user AI keys at rest |

---

## Prerequisites

- **Python 3.10+** (backend)
- **Node.js 18+** and **npm** (frontend)
- **ffmpeg** (audio extraction for transcription)
- **BigBlueButton playback URL** (public resources) for testing ingestion
- **NVIDIA NIM API key** (optional — for VLM + ASR; falls back to local whisper)

---

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/BabaYaga0010/virtual-teacher-app.git
cd virtual-teacher-app
```

### 2. Backend setup

```bash
cd backend

# Create virtual environment
python3 -m venv .venv
source .venv/bin/activate   # Linux/macOS
# .venv\Scripts\activate    # Windows

# Install dependencies
pip install -r requirements.txt

# Copy env template and fill your keys
cp .env.example .env
# Edit .env: add VLM_API_KEY, ASSISTANT_API_KEY (or leave blank for dev)

# Seed the database
python -m app.seed

# Run the server
uvicorn app.main:app --host 127.0.0.1 --port 8010
```

### 3. Frontend setup

```bash
cd web

# Install dependencies
npm ci

# Run dev server (proxies to :8010)
npm run dev   # http://127.0.0.1:5173
```

### 4. Production build

```bash
# Backend: run with a production ASGI server (uvicorn, gunicorn, etc.)
uvicorn app.main:app --host 0.0.0.0 --port 8010

# Frontend
cd web
npm run build   # outputs to dist/
```

---

## Configuration

All configuration is via environment variables. Copy `.env.example` to `.env` and fill in your values:

| Variable | Purpose | Required |
|----------|---------|----------|
| `SECRET_KEY` | JWT signing key | Yes |
| `VT_ENCRYPTION_KEY` | Fernet key for per-user AI keys at rest | Yes (generate with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`) |
| `SUPNTI_STRICT` | Enforce `@supmti.ac.ma` email signups (1 = strict, 0 = recommended) | No (default 0) |
| `VLM_API_KEY` | NVIDIA NIM / OpenAI-compatible key for screen understanding | No (dev fallback) |
| `VLM_API_BASE` | VLM endpoint URL | No |
| `VLM_MODEL` | VLM model name | No (default `gpt-4o-mini`) |
| `ASSISTANT_API_KEY` | Key for answering student questions | No (dev fallback) |
| `ASSISTANT_API_BASE` | Assistant endpoint URL | No |
| `ASSISTANT_MODEL` | Assistant model name | No (default `gpt-4o-mini`) |
| `BUDGET_TOKENS_PER_USER` | Monthly token budget per user | No (default 500000) |
| `ADMIN_EMAILS` | Comma-separated admin emails | No |

> **End users configure their own API keys in Settings** — keys are encrypted at rest with Fernet and never leave the provider. The `.env` keys are developer fallbacks only.

---

## Usage

### 1. Sign up

Register with your email. If `SUPNTI_STRICT=1`, only `@supmti.ac.ma` addresses are accepted.

### 2. Ingest a séance

Paste a BBB public playback URL on the séance page. The pipeline:
- Downloads metadata, chat, audio, and screen-share files
- Transcribes audio (whisper / NVIDIA NIM)
- Extracts and describes keyframes (VLM)
- Parses chat for commands, URLs, and Q&A pairs
- Produces one `séance.md` digest

### 3. Ask the Teacher

Open the chat, ask a question about the course. The Virtual Teacher answers strictly from the séance content, with timestamp citations like `[Séance t=12:34]`.

### 4. Upload supporting documents

Upload PDFs alongside a séance. The RAG system indexes them and weaves them with séance content when answering.

---

## Testing

```bash
# Backend
cd backend
source .venv/bin/activate
pytest -q
ruff check app

# Frontend
cd web
npm run build
```

All backend tests (ingest, auth, normalize, RAG, settings, budget) must pass before pushing. `npm run build` must be green for the frontend.

---

## Security & Privacy

| Area | Policy |
|------|--------|
| **Secrets** | `.env`, API keys, cookies never committed. `.gitignore` excludes `backend/.env` and `backend/data/` |
| **API keys** | Two separate keys: `VLM_API_KEY` (screen→text) and `ASSISTANT_API_KEY` (answers). End users configure their own in Settings; encrypted at rest with Fernet |
| **Class data** | BBB recordings and séance data are private — never committed to the repo. `tools/bbb-test/output` stays gitignored |
| **Student names** | Masked as `Étudiant·e` in digests (RGPD compliance) |
| **Public endpoints** | Landing, sign-up, sign-in, static assets only. Everything else requires authentication |
| **BBB ingestion** | Public files only, whitelisted filenames, no directory crawling, no auth bypass (403 stays 403) |
| **Rate limiting** | Per-user monthly token budget (SQLite counter) |

---

## Data Science — Normalization

The "Bring & Turn" normalization step is the data-science core of the project:

- **Command extraction**: Regex-based detection of shell/DevOps commands (apt, sudo, git, docker, systemctl, etc.) with sender, timestamp, and role
- **URL extraction**: All HTTP/HTTPS links cited with context and sender
- **Q&A pairing**: Student questions (interrogative French or `?`) paired with professor answers within a 200-second window
- **Name masking**: Student names replaced with `Étudiant·e`; professor (MODERATOR) names preserved
- **Evidence gate**: Every LLM-generated bullet (Résumé, Points clés) must pass a token-overlap verification against the séance evidence — no fabrication allowed

---

## Roadmap

- [x] BBB ingestion pipeline (metadata, chat, audio, screen, keyframes)
- [x] Evidence-constrained séance digest (Bring & Turn)
- [x] Ask the Teacher with citation-strict RAG
- [x] Per-user encrypted AI keys + token budgets
- [x] Document upload alongside séances (PDF support)
- [x] Quiz generation from séance content
- [ ] Cross-séance synthesis (compare concepts across multiple classes)
- [ ] Moodle SSO/OIDC integration (SupMTI)
- [ ] Mobile-responsive improvements
- [ ] Export séance digest to PDF

---

## Contributing

We welcome contributions! Please:

1. **Never commit secrets** (`.env`, API keys, student data). `.gitignore` already excludes `backend/.env` and `backend/data/`.
2. **Keep answers grounded**: any Virtual Teacher change must not let the model answer beyond course content.
3. **Add or update tests** for backend changes (`pytest`), and keep `npm run build` green.
4. **Run quality gates**: `ruff` clean (backend), `npm run build` clean (web).
5. **Verify with real runs** against a real SupMTI recording — "Works" = real tool output, not reasoning.
6. Open a PR against `master`.

### Status labels

Use these in PRs and issues: `Done` / `Partial` / `Blocked` / `Untested` / `Recommended`

---

## License

This is a personal learning project. SupMTI course recordings belong to their authors; ingestion of private classroom data requires authorization before any real-world deployment. The "version virtuelle" persona label is deliberately visible to students — it is an extracted style profile, not a claim of professor endorsement.

---

*Built by Anas "baba_yaga" — Project Leader & Decision-maker · A.N.A.S. Creator · SUPMTI Engineering Student · Cloud Rif Freelancer*