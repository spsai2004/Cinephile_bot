# Cinephile Bot — Phased Implementation Plan

This platform is built incrementally across six controlled phases so every phase is verifiable, testable, and production-ready without breaking earlier functionality.

---

## Phase 1: Core Platform, Engine, Mock Provider & Telegram (IMPLEMENTED)
- [x] Normalized 20-table PostgreSQL schema with UUID PKs, FKs, unique show-identity constraints, and Row-Level Security (`supabase/migrations/001_initial_schema.sql`).
- [x] Development seed data for India / Hyderabad (`supabase/seed.sql`) with clear demo labelling.
- [x] Zero-dependency local SQLite persistence adapter (`apps/api/src/db/sqliteAdapter.mjs`) matching the PostgreSQL relational model for local runs and CI tests.
- [x] User authentication (register, login, PBKDF2 password hashing, signed JWTs) and admin role separation.
- [x] Tracker CRUD API & UI (create, edit, duplicate, pause, resume, delete, bulk pause/resume, filter/search).
- [x] Central `AvailabilityEngine` with stable show identity, 9-state model, state-transition detection, and duplicate-alert prevention.
- [x] Deterministic 6-step `MockProvider` (`ENABLE_MOCK_PROVIDER=false` by default in production).
- [x] Independent monitoring worker (`apps/worker`) with persistent jobs, retry/backoff, heartbeat, and manual "Check Now" trigger.
- [x] Telegram Bot API integration (real API calls when token configured, safe mock transport in tests), account linking, commands (`/start`, `/help`, `/add`, `/list`, `/status`, `/pause`, `/resume`, `/delete`, `/available`, `/settings`), and notification history.
- [x] Responsive cinematic dark web dashboard (`apps/web`) covering all 10 navigation sections.
- [x] Automated test suite verifying auth, CRUD, matching, transitions, deduplication, isolation, persistence, and restart recovery.

## Phase 2: Provider Abstraction & Health Isolation (NEXT)
- [ ] Authorized BookMyShow partner/feed integration adapter (keeping manual official URL fallback when unauthorized).
- [ ] District by Zomato MCP / authorized API integration after verifying OAuth/API key, scopes, and rate limits.
- [ ] Per-provider circuit breaker, rate-limit budget tracker, and admin credential verification UI.
- [ ] Provider health telemetry charts and automated degradation alerts.

## Phase 3: Advanced Tracking & Analytics
- [ ] Adaptive polling interval scheduler driven by release date proximity and historical booking-open windows.
- [ ] Multi-city expansion presets (Hyderabad, Bengaluru, Mumbai, Delhi NCR, Chennai, Kolkata, Pune, Kochi).
- [ ] Enhanced Availability History timelines, show discovery logs, and seat-fill velocity charts.
- [ ] Saved filter presets and CSV/JSON export of availability history.

## Phase 4: Social Radar (Official X / Twitter Monitoring)
- [ ] Official X API v2 filtered stream / recent search polling module (independent worker loop).
- [ ] Rule-based announcement classifier (`BOOKING_ANNOUNCEMENT`, `ADVANCE_BOOKING`, `NEW_SHOW`, `NEW_SCREEN`, `NEW_THEATRE`, `GENERAL_UPDATE`).
- [ ] Keyword, hashtag, and verified theatre/production-house account management UI.
- [ ] Cross-linking Social Radar alerts to active movie trackers without coupling failure domains.

## Phase 5: Safe Assisted Booking Workflow
- [ ] Approved-domain allowlist enforcement (`in.bookmyshow.com`, `www.district.in`).
- [ ] User-initiated visible Playwright browser session launcher for permitted navigation only.
- [ ] Explicit pre-payment stop boundary displaying selected seats and INR total for manual user review.
- [ ] User-confirmed booking receipt logging (zero payment automation, zero credential/OTP capture).

## Phase 6: Production Deployment, Hardening & E2E Audit
- [ ] Production Docker Compose / Kubernetes manifests for `apps/worker` on VPS/Cloud.
- [ ] Automated security audit (OWASP checks, SSRF fuzzing, RLS penetration tests, webhook signature tests).
- [ ] Full Playwright E2E test suite against staging Supabase instance.
- [ ] Operational runbooks, backup/restore drills, and alerting integration.
