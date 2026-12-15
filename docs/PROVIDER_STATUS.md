# Cinephile Bot — Provider & Integration Status

This document explicitly distinguishes between **real, live integrations** and **simulated or disabled adapters**. Cinephile Bot never presents a placeholder or mock integration as live production data.

| Integration | Phase 1 Status | Production Default | Compliance & Configuration Notes |
|---|---|---|---|
| **MockProvider** (`mock`) | **Simulated (Dev/Test Only)** | `ENABLE_MOCK_PROVIDER=false` | Deterministic 6-step scenario (`BOOKING_NOT_OPEN` → `BOOKING_NOT_OPEN` → `AVAILABLE` → `AVAILABLE` → `SOLD_OUT` → `SOURCE_UNAVAILABLE`). Displays a prominent **DEMO MODE** banner in the UI whenever enabled. |
| **BookMyShow** (`bookmyshow`) | **Disabled / Manual Fallback** | Disabled until authorized | No unauthorized scraping or private endpoint calls. Returns `SOURCE_UNAVAILABLE` when polled without authorized partner credentials. Supports verified official booking URLs (`https://in.bookmyshow.com/...`) for manual user navigation. |
| **District by Zomato** (`district`) | **Disabled / Manual Fallback** | Disabled until authorized | Requires verified District MCP / authorized API credentials, documented permissions, and rate-limit agreements. Returns `SOURCE_UNAVAILABLE` until configured. Supports verified official URLs (`https://www.district.in/...`). |
| **Telegram Bot API** (`telegram`) | **Real Integration Ready** | Enabled when `TELEGRAM_BOT_TOKEN` is set | Uses official `https://api.telegram.org/bot<TOKEN>/sendMessage` via server-side HTTPS. Falls back to a clearly labelled `DEV_LOG_TRANSPORT` in local dev/tests when no token is provided. |
| **X / Twitter Social Radar** (`x_api`) | **Scaffolded (Phase 4)** | Disabled until `X_BEARER_TOKEN` is set | Independent module; uses official X API v2 only. Failures never impact ticket monitoring. |
| **Assisted Booking (Playwright)** | **Manual URL Handoff (Phase 5)** | Manual official link only | Opens official allowlisted booking URLs in the user's browser. Never automates payment or bypasses queues/CAPTCHAs. |
| **Database Persistence** | **Real (SQLite local / PostgreSQL prod)** | Supabase PostgreSQL | Full 20-table Postgres migration with RLS included; local SQLite 3 adapter used for zero-dependency local execution and automated tests. |

---

## Failure & Unknown-State Policy

- If a provider adapter is disabled, misconfigured, rate-limited, times out, or returns an HTTP/auth error, it MUST return `SOURCE_UNAVAILABLE`.
- `SOURCE_UNAVAILABLE` and `UNKNOWN` are **never** mapped to `SOLD_OUT`.
- Each provider executes inside an isolated try/catch boundary; a failure in BookMyShow never interrupts District or MockProvider checks.
