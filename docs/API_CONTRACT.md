# API Contract — Virtual Teacher (production, v1)

FastAPI + SQLite (aiosqlite/SQLModel). JWT (httpOnly cookie or Authorization: Bearer). All JSON.
Base URL dev: http://127.0.0.1:8000. Web (Vite dev): http://127.0.0.1:5173, proxy /api → :8000.

## Auth & accounts (SupMTI only)
- POST /api/auth/signup {email, password, full_name} → 201 {user}. 400 if email not @supmti.ac.ma. Password ≥ 10 chars. Sends verification email (dev: link logged to console + written to `backend/dev-inbox.log`). Account inactive until verified.
- GET /api/auth/verify?token=... → marks verified, redirects to /login?verified=1
- POST /api/auth/login {email, password} → 200 {access_token, user}. 401 bad creds, 403 unverified.
- GET /api/auth/me → user (id, email, full_name, role, accent, lang, onboarded, modules:[id])
- PATCH /api/auth/me {accent?, lang?} → updated user
- POST /api/auth/onboard {module_ids:[int]} → marks onboarded=true
- GET /api/modules → [{id, code:"RT301", name:"Administration des réseaux", professor, color}]
- Admin accounts seeded from env ADMIN_EMAILS (comma-separated). No public admin signup.

## Sessions (BBB)
- GET /api/sessions?module_id=&status=ready|processing&q=&limit=&offset= → {items:[{id, module_id, module_code, title, date, duration_s, participants, status, language, summary_preview, score}], total}
- GET /api/sessions/{id} → full detail: {meta, summary_md, key_points[], homework[{task, due}], share_windows[{start_s,end_s}], qa_log[{student, question, t_s}], language}
- GET /api/sessions/{id}/timeline → [{t_s, window, snippet_text}] — snippet from transcript around t_s
- POST /api/ingest {bbb_url} (admin or owner-student) → 202 {job_id}. Extracts recording_id server-side (regex), downloads PUBLIC files only (list whitelist incl. `deskshare/deskshare.webm`, `webcams.webm`), runs pipeline (ffmpeg → Whisper small int8 → change-detect keyframes → VLM notes), stores into DB + files under `backend/data/<recording_id>/`.
- GET /api/ingest/{job_id} → {status: queued|running|done|error, step, progress, log_tail[]}
- GET /api/ingest → ingestion jobs for current user (admin: all)

## Assistant (RAG, ASSISTANT_API_KEY server-side)
- POST /api/ask {question, module_id?, session_id?, history?:[{role,content}]} →
  {answer_md, sources:[{kind:"seance"|"document", label:"Séance 3 — 1h12", ref_id, detail}], tokens_used, remaining_budget}
  - Retrieval: SQLite FTS5 over lesson_notes + transcript segments (module/session-scoped). Top-k=6.
  - If no relevant context: answer "Pas couvert dans le cours" + closest 2 sources. NEVER free-form web knowledge.
  - Rate limit 30 req/min/user; monthly budget cap per user (env BUDGET_TOKENS_PER_USER, default 500k). 429 when exceeded; budget_ledger row recorded.
- POST /api/revision/quiz {session_id, n:4} → {quiz:[{q, choices[], answer_idx, explanation}]} (cached per session)
- GET /api/search?q=&module_id= → grouped results {sessions[], documents[], notes[]}

## Documents
- GET /api/documents?module_id=&type=support|tp|td&q= → list
- POST /api/documents (multipart) {module_id, type, file} → stores to backend/data/documents/; status "ready"; pages estimated from size (fake ok for v1, noted)
- GET /api/documents/{id} → detail; GET /api/documents/{id}/file → download (auth required)

## Admin/health
- GET /api/health → {status:"ok", version}
- GET /api/stats (admin) → counts users/sessions/tokens_spent

## Errors
{error: {code, message, details?}} — 400 validation, 401 auth, 403 forbidden/unverified, 404, 409 duplicate, 429 rate/budget, 500 {record_id} for support.

## Frontend integration
Vite proxy `/api` → http://127.0.0.1:8000. Token in memory + localStorage `vt-token`. 401 → redirect /login. `vt-auth` replaced by real JWT. Demo/fake data removed except explicit empty states.
