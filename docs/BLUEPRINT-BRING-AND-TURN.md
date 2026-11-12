# Bring & Turn — architecture blueprint for action-to-markdown (2026-11-12)

## 1.  Concept

> Bring (data) → Turn (into 1 markdown) → AI reads 1 artifact.

Every source BBB hands us gets **ingested → normalized → written into a single
`digest_{session}.md`**. The AI never touches raw files, XML, or query-shaped
context — it reads one calm article, the same shape every time.

## 2.  Two phases, one artifact

```
┌──────────────────────────────┬─────────────────────────────────┐
│             BRING              │              TURN               │
│   Bring(recording_id)          │  markdown = Assemble(seance)     │
│   (zero AI, zero token cost)   │  store as session.digest_md      │
│                                │                                  │
│   webcams.webm → Whisper       │  Partition(~90s events)          │
│   deskshare    → keyframes     │  Map(LLM): per-window fact lines │
│   slides.xml   → chat timeline │  Assemble → digest.md            │
│   notes.html   → etherpad      │  Store → DB + cache artifact     │
│   metadata.xml → header        │                                  │
└──────────────────────────────┴─────────────────────────────────┘
```

## 3.  The markdown artifact (honest example, Séance A—burst)

```markdown
# Séance 6 — Administration Réseaux hybride 26/27
Module: RT301 · Prof: mohamed el aroussi · Date: 2026-10-29 · Durée: 2h21 · Participants: 246

## Résumé (auto)
Cours SupMTI Administration Réseaux hybride 26/27 — AWS EC2, Apache2 sur Ubuntu, SSH, permissions, WSL pour Windows.

## Points clés
- AWS EC2 instance `t3.micro` (us-east-1), region `us-east-1`
- `/etc/init.d/apache2 start` sur la machine distante
- `ss -tulpn | grep :80` — vérifier ports ouverts
- `cloudflared tunnel --url http://localhost` pour exposer Apache
- AWS Builder ID signup sans email institutionnel

## Questions étudiants (réponses extraites du chat)
- "can we use ubuntu?" — Oui, via WSL (Mohamed ABRAR)
- "AWS, gratuit ou besoin email?" — Builder ID, pas besoin d'email institu-
  tionnel (Ali AZONKED, Mouad amjid)
- "pem key?" — perm 400 (position fichier D)

## Démonstration (screen)
`t=6:42   Terminal — wget cloudflared .deb → installé OK`
`t=8:13   Browser — AWS console — signup Builder ID`
`t=10:15 Terminal — cloudflared tunnel → http://<random>.trycloudflare.com`
`t=12:00 Browser — http://51.20.89.25 — Apache2 Default Page`

## Devoirs / prochaines
- Réseau cours Hybride (séance 4) : plan d'adressage sur 3 sous-réseaux
- Préparer un rapport UML

## Sources
- chat t=53:44 (Anas BELMOKHTAREN · signup link AWS)
- chat t=71:39 (Mohamed ABRAR · WSL Ubuntu)
- screen t=6:42 → t=12:00 (VLM 5-frame batch)
- metadata.xml (metadata.xml · 246 participants · 2h21)
```

## 4.  Implementation pipeline

```
1. ingest_job (start_job)
      ├─ step "download"  — same as today (metadata.xml, deskshare.webm…)
      ├─ step "trace"     — NEW: parse slides_new.xml twb timeline
      │                    → chat_log rows + FTS
      ├─ step "keyframes" — ffmpeg scene-detect, keep ≤30 frames/séance
      ├─ step "vlm"       — batch 5 frames/call, nemotron-3.5-super-vl,
      │                    3-4 calls total (not per frame)
      ├─ step "digest_map"— NEW: LLM pass over participant minutes
      │                    → key bullet point lines
      ├─ step "digest"    — NEW: assemble dignest_md, store at session.digest_md
      └─ step "done"      — FTS re-index (chat + notes), job → done
```

## 5.  Cost / séance (token estimate — full pipeline)

| Step      | Calls | Tokens est. | When |
|-----------|-------|------------|------|
| Chat parse |  0    |    0       | always |
| VLM batch  |  3–4  | 12,000–16,000 | never on empty séance |
| Map (digest notes) | ~6 | 2,500–4,000 | once per ingest |
| Assemble  |  0    |    0       | always |
| **Total** |     | **~15k**  | per séance |

vs live-interactive: each QA ~1.2k × every question.

## 6.  Privacy decisions

- Public screen notes (VLM description, no faces)
- Student names: keep inside pg only for Moodle-link; skip for export
- Chat messages: stay visible in séance UI but not exported
- No audio referenced, only timestamps

## 7.  What changes in the app

- New `/api/sessions/{id}/digest` — `GET` returns markdown
- DB: `session.digest_md` column (additive migration)
- Rebuild trigger: ingest job completion (always) + `force` re-ingest
- AI context: digest wins over query-time assembly everywhere; remove RAG once digest is ready

## 8.  Rollout phases

- **P0 — bring as-is** — implement ingest + digest store + `/digest` endpoint; do not replace ask yet
- **P1 — switch the ask flow** — AskTeacher reads digest first, FTS RAG as fallback
- **P2 — show digest on séance page** — the "article" readers see, printable
- **P3 — digest export** — export digest.txt/md per séance for students

## 9.  Risks

| risk | mitigation |
|-------------|-------------------|
| VLM batch refuses/reads blank | fall back to slides+chat-only digest (no VLM) |
| LLM map produces plausible but wrong facts | keep raw inside `data/<rid>/lesson/` — always allowed to re-map |
| Digest becomes stale | the Ré-ingérer button rebuilds everything; digest is derived, never trusted as truth end-to-end |

## 10.  Verification (BPN 4)

Per séance, commit test:
1. ingest completes; digest_md column non-empty
2. `The AI answers “can we use ubuntu?” from sesson digest with a source chip[t] and a quoted chat line`
3. Réglementation pages — end which is grounded
4. No ANSWER outside the module's lecture scope

