# API Contract — Virtual Teacher (production, v1)

FastAPI + SQLite (aiosqlite/SQLModel). JWT (httpOnly cookie or Authorization: Bearer). All JSON.
Base URL dev: http://127.0.0.1:8000. Web (Vite dev): http://127.0.0.1:5173, proxy /api → :8000.

## Auth & accounts (SINGLE PROFILE PER INSTALL)
- The app is single-user: ONE profile per installation. First launch shows "Créer votre profil"
  (public landing → "Commencer" CTA). Username (3-32 chars) + email + password (≥10 chars).
  Email required (SupMTI @supmti.ac.ma shown as "recommandé", not enforced; strict @supmti.ac.ma check stays behind env flag SUPNTI_STRICT=1).
- NO SSO/OIDC: the install is single-user with username+password; no school identity provider is involved. (Research kept in docs/ for reference, unused.)
- POST /api/auth/signup {username, email, password, full_name?} → creates the ONLY profile; 409 profile_exists afterwards.
- GET /api/auth/status → {has_profile: bool} (drives landing: "Créer votre profil" vs "Se connecter").
- POST /api/auth/login {username, password} → 200 {access_token, user}.
- GET /api/auth/me → profile incl. study: {study: {year, field, modules_interest:[], goals:[...], level}}.
- PATCH /api/auth/me {accent?, lang?, study?} → updated profile.
- POST /api/auth/onboard {study: {year, field, modules:[ids], goals:[...]}, accent?} → stores questionnaire + onboarded=true.
- NO server-side verification mailer needed for the single-profile case: verify via link logged to dev-inbox.log as before, but signup auto-verifies after 1 click (same flow, kept minimal). SSO/SupMTI gating deferred (researcher decision doc in docs/).

## Per-user AI keys (Settings)
- GET /api/settings/ai → {assistant: {endpoint, model, has_key, key_hint}, vlm: {endpoint, model, has_key, key_hint}} — key_hint = first 4 + last 4, never the full key.
- PUT /api/settings/ai {assistant?: {endpoint?, model?, api_key?}, vlm?: {endpoint?, model?, api_key?}} → Fernet-encrypted at rest in SQLite (key from env VT_ENCRYPTION_KEY), tied to the single profile. Empty api_key clears it.
- POST /api/settings/ai/test {which: "assistant"|"vlm"} → calls the configured endpoint with a 1-token prompt, returns {ok, error?}. Budget ledger still applies.
- /api/ask and ingestion/VLM use THESE profile keys first; env fallback keys stay for the developer only.

- GET /api/modules → [{id, code:"RT301", name:"Administration des réseaux", professor, color}]
- POST /api/modules {code, name, professor?, professor_email?, support?, color?, semester?, description?} → 201. code unique.
- PATCH /api/modules/{id} {...} → updated
- DELETE /api/modules/{id} → 204 (cascades sessions/documents? NO — sessions/documents stay orphaned with module_id NULL? Simpler: refuse delete with 409 module_in_use if sessions exist; else delete).
- Module carries: code, name, professor_name, professor_email, support_note (text "support de cours" description), color, semester, description.
- Support de cours files per module = existing /api/documents with type=support (upload/delete already exists? DELETE /api/documents/{id} → add if missing).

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
