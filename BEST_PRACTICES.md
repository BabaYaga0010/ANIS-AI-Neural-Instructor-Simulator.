# BEST_PRACTICES.md — Virtual Teacher (production)

SupMTI-first. Web-first. Local-development first, deploy second.

## Workflow
1. Read this file before any work. If a better way is found, propose adding it here.
2. Notes → Granola. Design → template bank / Figma first. Build → from template, edit; GSAP for signature motion.
3. Push to GitHub with clear messages. Host on Cloudflare ONLY after explicit human yes. Report in Canva. Presentation in Gamma.
4. No skipping steps. Never ship a dead button. Every screen works on real state or an explicit demo state.

## Architecture rules
- Two API keys, two purposes, both backend-only, both env-based, NEVER in git/chat/logs:
  `VLM_API_KEY` (reads screens → text, [unclear] if unreadable) and
  `ASSISTANT_API_KEY` (answers student questions, RAG ancré).
- SupMTI-only accounts; site is viewable publicly (vitrine/sign-up) but data requires sign-in.
- Onboarding-first UX: sign up → verify SupMTI mail → pick modules → done.
- Source of truth for class content = BBB playback resources (public): metadata.xml, deskshare.xml,
  webcams.webm (audio), deskshare/deskshare.webm (5 fps screen). Pipeline downloads → ffmpeg → Whisper →
  change-detect keyframes → VLM → merged 5-min notes → SQLite.
- Every claim the assistant makes carries a source chip (séance + timestamp / document + page). No web answers.
- Recordings are private: never commit class data (tools/bbb-test/output stays gitignored).

## Security
- .env, keys, .sbc, cookies: never in repo. Rate-limit + monthly token budget per user (SQLite counter).
- Public endpoints: landing + sign-up + sign-in + static assets. Everything else: auth required.
- BBB ingestion = public files only, specific file names, no directory crawling, no auth bypass (403 stays 403).

## Quality gates
- `ruff` clean (backend), `npm run build` clean (web), tests for ingestion+RAG must pass before push.
- Verify with real runs against one real SupMTI recording. "Works" = real tool output, not reasoning.
- Status labels: Done / Partial / Blocked / Untested / Recommended.

## Delegation
- Build directly for small tasks. Sub-agents only with explicit human authorization; the spawner verifies every child's claims before reporting them.
- Agents: dev-backend (FastAPI), dev-frontend (React), researcher (SSO/docs), each on their own profile model.
