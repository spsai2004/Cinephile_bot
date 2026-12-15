# Cinephile Bot

**Production-oriented movie ticket availability monitoring platform for India.**

Cinephile Bot tracks movie showtimes and ticket availability across **BookMyShow** and **District by Zomato** (starting with **Hyderabad, India** / `Asia/Kolkata` / `INR`), alerts users via **Telegram** and the **Web Dashboard** when matching shows open, and routes users directly to official booking pages for manual seat review and payment.

> **Safety & Compliance Principle:** Cinephile Bot **never** purchases tickets automatically, never stores payment credentials/OTPs, and never scrapes or bypasses anti-bot protections on third-party booking platforms.

---

## Current Status — Phase 1 Complete

Phase 1 delivers the complete foundation, runnable end-to-end:

- **Database**: Full 20-table normalized PostgreSQL schema with UUID primary keys, foreign keys, unique show-identity constraints, and Row-Level Security (`supabase/migrations/001_initial_schema.sql`), plus a zero-dependency local SQLite persistence adapter (`apps/api/src/db/sqliteAdapter.mjs`) for local development and automated testing.
- **Authentication & Authorization**: Email/password registration and login with PBKDF2-SHA256 salted password hashing, HMAC-SHA256 signed JWTs, user-scoped data isolation, and admin-only provider/health controls.
- **Availability Engine (`packages/core/src/availabilityEngine.mjs`)**: Platform-agnostic show normalization, stable show identity (`platform + movie + theatre + screen + date + time + language + format`), 9-state availability model, transition detection, and duplicate notification suppression.
- **Provider Architecture (`packages/core/src/providers/`)**: Common `ShowProvider` contract with:
  - `MockProvider` (deterministic 6-step dev/test scenario; disabled by default in production via `ENABLE_MOCK_PROVIDER=false`).
  - `BookMyShowProvider` (disabled/manual official URL fallback until authorized API access is configured).
  - `DistrictProvider` (disabled/manual official URL fallback until authorized MCP/API credentials are verified).
- **Independent Monitoring Worker (`apps/worker/`)**: Separate Node.js process with persistent scheduling, retry with exponential backoff, per-provider rate limiting, heartbeat logging, and crash/restart recovery.
- **Telegram Bot Integration (`packages/core/src/telegramService.mjs` & `apps/api/src/routes/telegram.mjs`)**: Real Telegram Bot API integration (when `TELEGRAM_BOT_TOKEN` is set) with secure account-linking codes, `/start`, `/help`, `/add`, `/list`, `/status`, `/pause`, `/resume`, `/delete`, `/available`, `/settings` commands, inline action buttons, and strict duplicate alert prevention.
- **Frontend Dashboard (`apps/web/`)**: Complete React + TypeScript + Vite + Tailwind CSS + React Router + TanStack Query + React Hook Form + Zod + Lucide UI with all 10 navigation sections, 6-step Tracker Creation wizard, cinematic dark theme, and explicit **DEMO MODE** banner when mock data is active.

---

## Project Structure

```text
cinephile-bot/
├── apps/
│   ├── api/                  # Node.js HTTP API server, auth, DB adapters, Telegram webhook
│   ├── web/                  # React + TypeScript + Vite + Tailwind CSS SaaS dashboard
│   └── worker/               # Independent persistent monitoring worker + Dockerfile
├── packages/
│   └── core/                 # Availability engine, tracker matcher, providers, Telegram, security
├── supabase/
│   ├── migrations/           # Normalized PostgreSQL DDL + Row-Level Security (RLS)
│   └── seed.sql              # Clearly labelled development seed data (Hyderabad, India)
├── tests/                    # Automated integration & unit tests (node:test)
├── docs/
│   ├── ARCHITECTURE.md
│   ├── IMPLEMENTATION_PLAN.md
│   ├── PROVIDER_STATUS.md
│   └── SECURITY.md
├── .env.example
└── package.json
```

---

## Quick Start

### 1. Configure Environment
```bash
cp .env.example .env
# For local development with the deterministic mock scenario:
# Set ENABLE_MOCK_PROVIDER=true in .env (production default is false)
```

### 2. Run API Server & Monitoring Worker (Zero-Dependency Local Mode)
```bash
# Terminal 1 — Start the API & local dashboard server (port 3001)
node apps/api/src/server.mjs

# Terminal 2 — Start the independent background monitoring worker
node apps/worker/src/worker.mjs
```

### 3. Run the Full React + Vite Frontend (when npm registry is available)
```bash
cd apps/web
npm install
npm run dev
```

### 4. Run Automated Tests
```bash
node --test tests/*.test.mjs
```

---

## Deployment Boundary (Important)

- **Web App (Bolt / Vercel / Netlify)**: Serves the static React SPA and optional edge/API routes. **Must NOT be relied upon for continuous background monitoring.**
- **Monitoring Worker (`apps/worker`)**: Must be deployed independently as a long-running Node.js service (Docker container on a VPS, Fly.io, Railway, Render, or Cloud Run Jobs/GCE) connected to the same PostgreSQL database.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/PROVIDER_STATUS.md](docs/PROVIDER_STATUS.md), and [docs/SECURITY.md](docs/SECURITY.md) for full details.
