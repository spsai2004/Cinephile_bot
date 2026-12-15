-- ============================================================================
-- CINEPHILE BOT — INITIAL POSTGRESQL SCHEMA (SUPABASE COMPATIBLE)
-- Migration: 001_initial_schema.sql
-- Timezone standard: UTC storage, Asia/Kolkata display
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper trigger function for updated_at
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. users (mirrors auth.users or standalone JWT auth)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. user_profiles
CREATE TABLE IF NOT EXISTS user_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  default_country TEXT NOT NULL DEFAULT 'India',
  default_city TEXT NOT NULL DEFAULT 'Hyderabad',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  currency TEXT NOT NULL DEFAULT 'INR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. movies
CREATE TABLE IF NOT EXISTS movies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  poster_url TEXT,
  release_date DATE,
  languages TEXT[] NOT NULL DEFAULT ARRAY['Telugu', 'Hindi', 'English'],
  formats TEXT[] NOT NULL DEFAULT ARRAY['2D', 'IMAX'],
  certification TEXT,
  synopsis TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. cities
CREATE TABLE IF NOT EXISTS cities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  state TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'India',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. theatres
CREATE TABLE IF NOT EXISTS theatres (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id UUID NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  area TEXT,
  chain TEXT,
  address TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. screens
CREATE TABLE IF NOT EXISTS screens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  theatre_id UUID NOT NULL REFERENCES theatres(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  format_capabilities TEXT[] NOT NULL DEFAULT ARRAY['2D'],
  seat_capacity INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (theatre_id, name)
);

-- 7. platforms
CREATE TABLE IF NOT EXISTS platforms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE CHECK (slug IN ('bookmyshow', 'district', 'mock')),
  display_name TEXT NOT NULL,
  official_base_url TEXT NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  is_mock BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. tracking_requests
CREATE TABLE IF NOT EXISTS tracking_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  movie_id UUID REFERENCES movies(id) ON DELETE SET NULL,
  movie_title TEXT NOT NULL,
  movie_poster_url TEXT,
  movie_release_date DATE,
  country TEXT NOT NULL DEFAULT 'India',
  city_id UUID REFERENCES cities(id) ON DELETE SET NULL,
  city_name TEXT NOT NULL DEFAULT 'Hyderabad',
  all_theatres BOOLEAN NOT NULL DEFAULT TRUE,
  screen_preference TEXT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  time_preference_type TEXT NOT NULL DEFAULT 'any' CHECK (time_preference_type IN ('any', 'specific', 'range', 'slot')),
  specific_time TEXT,
  time_range_start TEXT,
  time_range_end TEXT,
  time_slots TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  preferred_language TEXT,
  preferred_format TEXT,
  ticket_quantity INTEGER NOT NULL DEFAULT 2 CHECK (ticket_quantity > 0 AND ticket_quantity <= 20),
  platforms TEXT[] NOT NULL DEFAULT ARRAY['bookmyshow', 'district'],
  notify_telegram BOOLEAN NOT NULL DEFAULT TRUE,
  notify_dashboard BOOLEAN NOT NULL DEFAULT TRUE,
  alert_on_available BOOLEAN NOT NULL DEFAULT TRUE,
  alert_on_limited BOOLEAN NOT NULL DEFAULT TRUE,
  alert_on_sold_out BOOLEAN NOT NULL DEFAULT FALSE,
  alert_on_new_show BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED', 'COMPLETED', 'ERROR')),
  polling_interval_minutes INTEGER NOT NULL DEFAULT 5 CHECK (polling_interval_minutes >= 1),
  last_checked_at TIMESTAMPTZ,
  next_check_at TIMESTAMPTZ,
  matching_shows_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (start_date <= end_date)
);

-- 9. tracking_theatres (join table for multi-theatre selection)
CREATE TABLE IF NOT EXISTS tracking_theatres (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tracking_request_id UUID NOT NULL REFERENCES tracking_requests(id) ON DELETE CASCADE,
  theatre_id UUID REFERENCES theatres(id) ON DELETE SET NULL,
  theatre_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tracking_request_id, theatre_name)
);

-- 10. shows
CREATE TABLE IF NOT EXISTS shows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  show_identity_key TEXT NOT NULL UNIQUE,
  movie_id UUID REFERENCES movies(id) ON DELETE SET NULL,
  movie_name TEXT NOT NULL,
  platform_slug TEXT NOT NULL,
  city_name TEXT NOT NULL,
  theatre_id UUID REFERENCES theatres(id) ON DELETE SET NULL,
  theatre_name TEXT NOT NULL,
  screen_id UUID REFERENCES screens(id) ON DELETE SET NULL,
  screen_name TEXT,
  show_date DATE NOT NULL,
  show_time TEXT NOT NULL,
  language TEXT NOT NULL,
  format TEXT NOT NULL,
  booking_status TEXT NOT NULL CHECK (booking_status IN (
    'NOT_LISTED', 'UPCOMING', 'BOOKING_NOT_OPEN', 'AVAILABLE',
    'LIMITED_AVAILABILITY', 'SOLD_OUT', 'CANCELLED', 'UNKNOWN', 'SOURCE_UNAVAILABLE'
  )),
  seats_available INTEGER,
  price_inr NUMERIC(10, 2),
  official_booking_url TEXT,
  source_name TEXT NOT NULL,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. availability_snapshots
CREATE TABLE IF NOT EXISTS availability_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  show_id UUID NOT NULL REFERENCES shows(id) ON DELETE CASCADE,
  show_identity_key TEXT NOT NULL,
  tracking_request_id UUID REFERENCES tracking_requests(id) ON DELETE SET NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  previous_booking_url TEXT,
  new_booking_url TEXT,
  seats_available INTEGER,
  price_inr NUMERIC(10, 2),
  change_type TEXT NOT NULL,
  source_name TEXT NOT NULL,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. provider_health
CREATE TABLE IF NOT EXISTS provider_health (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_slug TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  auth_configured BOOLEAN NOT NULL DEFAULT FALSE,
  health_status TEXT NOT NULL DEFAULT 'DISABLED' CHECK (health_status IN ('HEALTHY', 'DEGRADED', 'UNAVAILABLE', 'DISABLED')),
  last_success_at TIMESTAMPTZ,
  last_error_at TIMESTAMPTZ,
  last_error_message TEXT,
  rate_limit_rpm INTEGER,
  rate_limit_remaining INTEGER,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. monitoring_jobs
CREATE TABLE IF NOT EXISTS monitoring_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tracking_request_id UUID NOT NULL REFERENCES tracking_requests(id) ON DELETE CASCADE,
  worker_id TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'RETRYING')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  scheduled_for TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. notifications
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tracking_request_id UUID REFERENCES tracking_requests(id) ON DELETE SET NULL,
  show_id UUID REFERENCES shows(id) ON DELETE SET NULL,
  show_identity_key TEXT NOT NULL,
  dedupe_key TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL CHECK (channel IN ('telegram', 'dashboard')),
  event_type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  official_booking_url TEXT,
  delivery_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (delivery_status IN ('PENDING', 'SENT', 'FAILED', 'SKIPPED')),
  external_message_id TEXT,
  error_message TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. notification_preferences
CREATE TABLE IF NOT EXISTS notification_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  telegram_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  dashboard_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  alert_available BOOLEAN NOT NULL DEFAULT TRUE,
  alert_limited BOOLEAN NOT NULL DEFAULT TRUE,
  alert_sold_out BOOLEAN NOT NULL DEFAULT FALSE,
  alert_new_show BOOLEAN NOT NULL DEFAULT TRUE,
  alert_social_radar BOOLEAN NOT NULL DEFAULT TRUE,
  quiet_hours_start TEXT,
  quiet_hours_end TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. telegram_connections
CREATE TABLE IF NOT EXISTS telegram_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  telegram_chat_id TEXT UNIQUE,
  telegram_username TEXT,
  link_code TEXT UNIQUE,
  link_code_expires_at TIMESTAMPTZ,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  linked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. x_monitored_accounts
CREATE TABLE IF NOT EXISTS x_monitored_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  x_account_id TEXT,
  label TEXT,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. x_keywords
CREATE TABLE IF NOT EXISTS x_keywords (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  keyword TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'BOOKING_ANNOUNCEMENT',
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. x_posts
CREATE TABLE IF NOT EXISTS x_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id TEXT NOT NULL UNIQUE,
  account_username TEXT NOT NULL,
  post_url TEXT NOT NULL,
  content TEXT NOT NULL,
  posted_at TIMESTAMPTZ NOT NULL,
  matched_keyword TEXT,
  classification TEXT NOT NULL CHECK (classification IN (
    'BOOKING_ANNOUNCEMENT', 'ADVANCE_BOOKING', 'NEW_SHOW',
    'NEW_SCREEN', 'NEW_THEATRE', 'GENERAL_UPDATE'
  )),
  related_movie_title TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 20. audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_tracking_requests_user_status ON tracking_requests(user_id, status);
CREATE INDEX IF NOT EXISTS idx_tracking_requests_next_check ON tracking_requests(status, next_check_at);
CREATE INDEX IF NOT EXISTS idx_shows_lookup ON shows(city_name, movie_name, show_date, booking_status);
CREATE INDEX IF NOT EXISTS idx_shows_platform ON shows(platform_slug, last_checked_at DESC);
CREATE INDEX IF NOT EXISTS idx_snapshots_show_detected ON availability_snapshots(show_id, detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_monitoring_jobs_status_sched ON monitoring_jobs(status, scheduled_for);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs(actor_user_id, created_at DESC);

-- ============================================================================
-- ROW-LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE tracking_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE tracking_theatres ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE telegram_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE x_monitored_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE x_keywords ENABLE ROW LEVEL SECURITY;

-- User isolation policies (Supabase auth.uid() compatible)
CREATE POLICY user_profiles_self ON user_profiles
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY tracking_requests_owner ON tracking_requests
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY tracking_theatres_owner ON tracking_theatres
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM tracking_requests tr
      WHERE tr.id = tracking_theatres.tracking_request_id
        AND tr.user_id = auth.uid()
    )
  );

CREATE POLICY notifications_owner ON notifications
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY notification_preferences_owner ON notification_preferences
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY telegram_connections_owner ON telegram_connections
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY x_monitored_accounts_owner ON x_monitored_accounts
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY x_keywords_owner ON x_keywords
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
