# Cinephile Bot — Security Architecture & Controls

## 1. Secret Management
- **Zero Frontend Secrets**: `VITE_*` environment variables are strictly limited to public API base URLs and non-sensitive feature flags (`VITE_API_BASE_URL`).
- **Server-Only Credentials**: `JWT_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `BOOKMYSHOW_API_KEY`, `DISTRICT_MCP_TOKEN`, and `X_BEARER_TOKEN` are read exclusively by `apps/api` and `apps/worker`.

## 2. Authentication & Authorization
- Passwords hashed using `crypto.scryptSync` / `PBKDF2-SHA256` with per-user 16-byte random salts and constant-time comparison (`crypto.timingSafeEqual`).
- Stateless HMAC-SHA256 JWT tokens with expiration (`exp`), subject (`sub`), and role (`user` | `admin`).
- **Row-Level Security (RLS)**: Enabled on all user-scoped tables in `supabase/migrations/001_initial_schema.sql`. Users can only `SELECT`, `INSERT`, `UPDATE`, and `DELETE` rows where `user_id = auth.uid()`.
- **Admin Separation**: Global provider toggles (`provider_health`), worker controls, and system-wide audit logs require `role = 'admin'`. Normal users receive `403 Forbidden`.

## 3. Input Validation, URL Safety & SSRF Protection
- All API payloads are validated against strict schemas (required fields, date range ordering `start_date <= end_date`, positive integer `ticket_quantity`, bounded lengths).
- **Approved Booking Domain Allowlist**: Official booking URLs and assisted-booking targets are validated against:
  - `in.bookmyshow.com`
  - `www.bookmyshow.com`
  - `www.district.in`
  - `district.in`
  - (Plus `demo.cinephilebot.local` strictly when `ENABLE_MOCK_PROVIDER=true`).
- **SSRF Blocking**: Outbound URLs reject private/loopback IPv4/IPv6 ranges (`127.0.0.0/8`, `10.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12`, `192.168.0.0/16`, `::1`, `localhost`) and non-HTTPS schemes.

## 4. API Rate Limiting & Webhook Verification
- Sliding-window per-IP and per-user rate limiter on authentication, tracker creation, and manual-check endpoints.
- Telegram webhook endpoint verifies `X-Telegram-Bot-Api-Secret-Token` using constant-time comparison whenever `TELEGRAM_WEBHOOK_SECRET` is configured.

## 5. Assisted Booking Payment Boundary
Cinephile Bot is architecturally prohibited from:
- Automating checkout or payment submission.
- Storing credit/debit card numbers, CVVs, UPI PINs, OTPs, or third-party booking passwords.
- Bypassing CAPTCHAs, virtual queues, or platform anti-bot protections.

## 6. Audit Logging
Security-relevant actions (login, registration, tracker deletion, provider enable/disable, Telegram account linking, unauthorized access attempts) are recorded in `audit_logs` with actor ID, action type, resource ID, metadata, and UTC timestamp.
