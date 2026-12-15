# Cinephile Bot — System Architecture

## 1. Architectural Principles

1. **Frontend / Worker Separation**: The web dashboard (`apps/web`) hosted on Bolt or static CDN never runs continuous polling. All scheduled show checks run inside an independent, Docker-compatible Node.js worker (`apps/worker`) that persists state in PostgreSQL.
2. **Provider-Agnostic Availability Engine**: All external booking platforms normalize into a single `NormalizedShow` schema inside `packages/core`. Adding or disabling a provider never changes tracker matching, history tracking, or notification delivery.
3. **Strict Failure Isolation**: A provider timeout, HTTP 5xx, auth error, or rate-limit produces `SOURCE_UNAVAILABLE` and updates `provider_health`. It **never** overwrites show status with `SOLD_OUT`, and it never halts other providers or X/Twitter monitoring.
4. **No Automated Checkout**: Assisted booking (Phase 5) stops before payment. Users review seats and total INR cost on the official provider page and complete payment manually.
5. **Defense-in-Depth Security**: Secrets live strictly server-side (`apps/api`, `apps/worker`). Row-Level Security (RLS) enforces per-user isolation in PostgreSQL, mirrored by server-side ownership checks in the API layer.

---

## 2. High-Level Component Diagram

```text
+---------------------------+        HTTPS / JWT         +-----------------------------+
|  Web Dashboard (apps/web) | -------------------------> |   API Server (apps/api)     |
|  React + TS + Vite + TW   |                            |   Auth, Trackers, Admin,    |
|  (Bolt / Static Hosting)  |                            |   Telegram Webhook, SSE/API |
+---------------------------+                            +--------------+--------------+
                                                                        |
                                                                        v
                                                         +-----------------------------+
                                                         |   PostgreSQL (Supabase)     |
                                                         |   20 Normalized Tables      |
                                                         |   RLS + Unique Show Keys    |
                                                         |   (Local SQLite in offline  |
                                                         |    dev/test mode)           |
                                                         +--------------+--------------+
                                                                        ^
                                                                        |
+---------------------------+     Poll / Upsert          +--------------+--------------+
|  Provider Adapters        | <------------------------- | Monitoring Worker           |
|  - BookMyShow (Auth/Man.) |                            | (apps/worker - Docker/VPS)  |
|  - District (MCP/Manual)  |                            | - Scheduler & Backoff       |
|  - MockProvider (Dev Only)|                            | - Availability Engine       |
+---------------------------+                            | - Rate Limiter & Heartbeat  |
                                                         +--------------+--------------+
                                                                        |
                                                                        v
                                                         +-----------------------------+
                                                         | Notification Dispatcher     |
                                                         | - Telegram Bot API          |
                                                         | - Dashboard Alerts          |
                                                         | - Deduplication Guard       |
                                                         +-----------------------------+
```

---

## 3. Core Domain Model & Availability State Machine

### Stable Show Identity
Every show is uniquely identified by a deterministic composite key:
```text
show_key = sha256(lower(platform_slug | movie_key | theatre_key | screen_key | show_date | show_time | language | format))
```
This prevents duplicate rows when providers reorder payloads or refresh booking URLs.

### Availability States
| State | Meaning | Triggers "Available" Alert? |
|---|---|---|
| `NOT_LISTED` | Movie/show not yet present on platform | No |
| `UPCOMING` | Movie listed as coming soon | Optional (Upcoming alert) |
| `BOOKING_NOT_OPEN` | Showtime visible or movie listed, tickets not open | No |
| `AVAILABLE` | Tickets open and bookable | **Yes (once per transition)** |
| `LIMITED_AVAILABILITY` | Fast-filling / low seat count | Optional (Limited alert) |
| `SOLD_OUT` | Confirmed 0 seats available by provider | Optional (Sold-out alert) |
| `CANCELLED` | Show removed/cancelled by theatre/platform | Optional (Cancellation alert) |
| `UNKNOWN` | Ambiguous/unparseable provider payload | **Never treated as SOLD_OUT** |
| `SOURCE_UNAVAILABLE` | Timeout, auth error, disabled adapter, HTTP error | **Never treated as SOLD_OUT** |

### Deduplication Rule
A notification is emitted only when:
1. A show matches an `ACTIVE` tracker's criteria (movie, city, theatres, screen, date range, time slot/range, language, format, minimum ticket count, enabled platform), **AND**
2. The show's availability state (or booking URL) **transitioned** compared to the last observed snapshot for `(tracker_id, show_key)`, **AND**
3. No prior notification with the same `(user_id, tracker_id, show_key, transition_key)` exists in `notifications`.

---

## 4. Timezone & Locale Standards
- **Default Market**: India (`IN`)
- **Default City**: Hyderabad (`Telangana`)
- **Timezone**: `Asia/Kolkata` (IST, UTC+05:30) for all schedule windows, morning/afternoon/evening/night buckets, and UI displays.
- **Database Timestamps**: Stored in UTC (`TIMESTAMPTZ`), formatted in `Asia/Kolkata` on display and in Telegram alerts.
- **Currency**: `INR` (`₹`).

---

## 5. Worker Scheduling & Adaptive Intervals

| Movie Lifecycle Stage | Default Interval | Notes |
|---|---|---|
| Unannounced movie | 30 minutes | Low-frequency discovery |
| Announced movie | 5 minutes | Standard monitoring |
| Expected booking opening | 2 minutes | Pre-release window |
| Imminent opening | 1 minute | **Only when explicitly permitted by provider rate limits** |

All intervals are bounded by per-provider rate limits stored in `provider_health` and env configuration. Failed jobs use exponential backoff (`base * 2^attempt`, capped at 30 minutes) and automatically recover from `monitoring_jobs` after a worker restart.
