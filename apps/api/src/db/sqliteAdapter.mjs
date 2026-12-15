import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BRIDGE_SCRIPT = path.join(__dirname, 'sqlite_bridge.py');

const SQLITE_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  default_country TEXT NOT NULL DEFAULT 'India',
  default_city TEXT NOT NULL DEFAULT 'Hyderabad',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  currency TEXT NOT NULL DEFAULT 'INR',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS movies (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  poster_url TEXT,
  release_date TEXT,
  languages_json TEXT NOT NULL DEFAULT '["Telugu","Hindi","English"]',
  formats_json TEXT NOT NULL DEFAULT '["2D","IMAX"]',
  certification TEXT,
  synopsis TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cities (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  state TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'India',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS theatres (
  id TEXT PRIMARY KEY,
  city_id TEXT NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  area TEXT,
  chain TEXT,
  address TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS screens (
  id TEXT PRIMARY KEY,
  theatre_id TEXT NOT NULL REFERENCES theatres(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  format_capabilities_json TEXT NOT NULL DEFAULT '["2D"]',
  seat_capacity INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (theatre_id, name)
);

CREATE TABLE IF NOT EXISTS platforms (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  official_base_url TEXT NOT NULL,
  is_enabled INTEGER NOT NULL DEFAULT 0,
  is_mock INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tracking_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  movie_id TEXT REFERENCES movies(id) ON DELETE SET NULL,
  movie_title TEXT NOT NULL,
  movie_poster_url TEXT,
  movie_release_date TEXT,
  country TEXT NOT NULL DEFAULT 'India',
  city_id TEXT REFERENCES cities(id) ON DELETE SET NULL,
  city_name TEXT NOT NULL DEFAULT 'Hyderabad',
  all_theatres INTEGER NOT NULL DEFAULT 1,
  screen_preference TEXT,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  time_preference_type TEXT NOT NULL DEFAULT 'any',
  specific_time TEXT,
  time_range_start TEXT,
  time_range_end TEXT,
  time_slots_json TEXT NOT NULL DEFAULT '[]',
  preferred_language TEXT,
  preferred_format TEXT,
  ticket_quantity INTEGER NOT NULL DEFAULT 2,
  platforms_json TEXT NOT NULL DEFAULT '["bookmyshow","district"]',
  notify_telegram INTEGER NOT NULL DEFAULT 1,
  notify_dashboard INTEGER NOT NULL DEFAULT 1,
  alert_on_available INTEGER NOT NULL DEFAULT 1,
  alert_on_limited INTEGER NOT NULL DEFAULT 1,
  alert_on_sold_out INTEGER NOT NULL DEFAULT 0,
  alert_on_new_show INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  polling_interval_minutes INTEGER NOT NULL DEFAULT 5,
  last_checked_at TEXT,
  next_check_at TEXT,
  matching_shows_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tracking_theatres (
  id TEXT PRIMARY KEY,
  tracking_request_id TEXT NOT NULL REFERENCES tracking_requests(id) ON DELETE CASCADE,
  theatre_id TEXT REFERENCES theatres(id) ON DELETE SET NULL,
  theatre_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (tracking_request_id, theatre_name)
);

CREATE TABLE IF NOT EXISTS shows (
  id TEXT PRIMARY KEY,
  show_identity_key TEXT NOT NULL UNIQUE,
  movie_id TEXT REFERENCES movies(id) ON DELETE SET NULL,
  movie_name TEXT NOT NULL,
  platform_slug TEXT NOT NULL,
  city_name TEXT NOT NULL,
  theatre_id TEXT REFERENCES theatres(id) ON DELETE SET NULL,
  theatre_name TEXT NOT NULL,
  screen_id TEXT REFERENCES screens(id) ON DELETE SET NULL,
  screen_name TEXT,
  show_date TEXT NOT NULL,
  show_time TEXT NOT NULL,
  language TEXT NOT NULL,
  format TEXT NOT NULL,
  booking_status TEXT NOT NULL,
  seats_available INTEGER,
  price_inr REAL,
  official_booking_url TEXT,
  source_name TEXT NOT NULL,
  is_demo INTEGER NOT NULL DEFAULT 0,
  last_checked_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS availability_snapshots (
  id TEXT PRIMARY KEY,
  show_id TEXT NOT NULL REFERENCES shows(id) ON DELETE CASCADE,
  show_identity_key TEXT NOT NULL,
  tracking_request_id TEXT REFERENCES tracking_requests(id) ON DELETE SET NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  previous_booking_url TEXT,
  new_booking_url TEXT,
  seats_available INTEGER,
  price_inr REAL,
  change_type TEXT NOT NULL,
  source_name TEXT NOT NULL,
  detected_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS provider_health (
  id TEXT PRIMARY KEY,
  provider_slug TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  is_enabled INTEGER NOT NULL DEFAULT 0,
  auth_configured INTEGER NOT NULL DEFAULT 0,
  health_status TEXT NOT NULL DEFAULT 'DISABLED',
  last_success_at TEXT,
  last_error_at TEXT,
  last_error_message TEXT,
  rate_limit_rpm INTEGER,
  rate_limit_remaining INTEGER,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS monitoring_jobs (
  id TEXT PRIMARY KEY,
  tracking_request_id TEXT NOT NULL REFERENCES tracking_requests(id) ON DELETE CASCADE,
  worker_id TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING',
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  scheduled_for TEXT NOT NULL,
  started_at TEXT,
  completed_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tracking_request_id TEXT REFERENCES tracking_requests(id) ON DELETE SET NULL,
  show_id TEXT REFERENCES shows(id) ON DELETE SET NULL,
  show_identity_key TEXT NOT NULL,
  dedupe_key TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL,
  event_type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  official_booking_url TEXT,
  delivery_status TEXT NOT NULL DEFAULT 'PENDING',
  external_message_id TEXT,
  error_message TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  sent_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notification_preferences (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  telegram_enabled INTEGER NOT NULL DEFAULT 1,
  dashboard_enabled INTEGER NOT NULL DEFAULT 1,
  alert_available INTEGER NOT NULL DEFAULT 1,
  alert_limited INTEGER NOT NULL DEFAULT 1,
  alert_sold_out INTEGER NOT NULL DEFAULT 0,
  alert_new_show INTEGER NOT NULL DEFAULT 1,
  alert_social_radar INTEGER NOT NULL DEFAULT 1,
  quiet_hours_start TEXT,
  quiet_hours_end TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS telegram_connections (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  telegram_chat_id TEXT UNIQUE,
  telegram_username TEXT,
  link_code TEXT UNIQUE,
  link_code_expires_at TEXT,
  is_verified INTEGER NOT NULL DEFAULT 0,
  linked_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS x_monitored_accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  x_account_id TEXT,
  label TEXT,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS x_keywords (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  keyword TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'BOOKING_ANNOUNCEMENT',
  is_enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS x_posts (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL UNIQUE,
  account_username TEXT NOT NULL,
  post_url TEXT NOT NULL,
  content TEXT NOT NULL,
  posted_at TEXT NOT NULL,
  matched_keyword TEXT,
  classification TEXT NOT NULL,
  related_movie_title TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  ip_address TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS worker_heartbeats (
  worker_id TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  last_heartbeat_at TEXT NOT NULL,
  active_jobs INTEGER NOT NULL DEFAULT 0,
  metadata_json TEXT NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_trackers_user ON tracking_requests(user_id, status);
CREATE INDEX IF NOT EXISTS idx_shows_lookup ON shows(city_name, movie_name, show_date, booking_status);
CREATE INDEX IF NOT EXISTS idx_snapshots_show ON availability_snapshots(show_id, detected_at);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON monitoring_jobs(status, scheduled_for);
`;

export class SqliteDatabase {
  constructor(dbPath) {
    this.dbPath = dbPath;
    this.proc = null;
    this.pending = new Map();
    this.nextId = 1;
    this.closed = false;
  }

  async init({ enableMockProvider = false } = {}) {
    const pythonExecutable = process.platform === 'win32' ? 'python' : 'python3';
    this.proc = spawn(pythonExecutable, [BRIDGE_SCRIPT, this.dbPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const rl = readline.createInterface({ input: this.proc.stdout });
    rl.on('line', (line) => {
      try {
        const msg = JSON.parse(line);
        const entry = this.pending.get(msg.id);
        if (!entry) return;
        this.pending.delete(msg.id);
        if (msg.ok) entry.resolve(msg);
        else entry.reject(new Error(msg.error || 'SQLite error'));
      } catch (err) {
        // Ignore non-JSON lines
      }
    });

    this.proc.on('exit', () => {
      for (const [, entry] of this.pending.entries()) {
        entry.reject(new Error('SQLite bridge exited unexpectedly'));
      }
      this.pending.clear();
    });

    await this._send({ op: 'exec', sql: SQLITE_SCHEMA_SQL });
    await this._seedReferenceCatalog({ enableMockProvider });
    return this;
  }

  _send(payload) {
    return new Promise((resolve, reject) => {
      if (this.closed || !this.proc) {
        return reject(new Error('Database connection is closed'));
      }
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this.proc.stdin.write(JSON.stringify({ id, ...payload }) + '\n');
    });
  }

  async run(sql, params = []) {
    return this._send({ op: 'run', sql, params });
  }

  async get(sql, params = []) {
    const res = await this._send({ op: 'get', sql, params });
    return res.row;
  }

  async all(sql, params = []) {
    const res = await this._send({ op: 'all', sql, params });
    return res.rows;
  }

  async close() {
    if (this.closed || !this.proc) return;
    try {
      await this._send({ op: 'close' });
    } catch {
      // ignore
    }
    this.closed = true;
    this.proc.kill();
    this.proc = null;
  }

  async _seedReferenceCatalog({ enableMockProvider = false } = {}) {
    const now = new Date().toISOString();
    const cities = [
      ['hyderabad', 'Hyderabad', 'Telangana', 1],
      ['bengaluru', 'Bengaluru', 'Karnataka', 0],
      ['mumbai', 'Mumbai', 'Maharashtra', 0],
      ['chennai', 'Chennai', 'Tamil Nadu', 0],
      ['delhi-ncr', 'Delhi NCR', 'Delhi', 0],
    ];
    for (const [slug, name, state, isDef] of cities) {
      await this.run(
        `INSERT OR IGNORE INTO cities (id, slug, name, state, country, timezone, is_default, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'India', 'Asia/Kolkata', ?, ?, ?)`,
        [crypto.randomUUID(), slug, name, state, isDef, now, now]
      );
    }

    const hyd = await this.get(`SELECT id FROM cities WHERE slug = 'hyderabad'`);
    if (hyd) {
      const theatres = [
        ['prasads-multiplex', 'Prasads Multiplex', 'Khairatabad', 'Prasads', ['PCX Screen', 'Screen 1', 'Screen 2']],
        ['amb-cinemas-gachibowli', 'AMB Cinemas', 'Gachibowli', 'Asian', ['Screen 1 (Laser)', 'M-Lounge', 'Screen 4']],
        ['aaa-cinemas-ameerpet', 'AAA Cinemas', 'Ameerpet', 'Asian', ['Screen 1 (EPIQ)', 'Screen 2']],
        ['pvr-next-galleria-panjagutta', 'PVR: Next Galleria Mall', 'Panjagutta', 'PVR INOX', ['Audi 1', 'Audi 2']],
        ['inox-gvk-one-banjara-hills', 'INOX: GVK One', 'Banjara Hills', 'PVR INOX', ['INSIGNIA', 'Screen 1']],
        ['pvr-icon-hitech-city', 'PVR ICON: Hitech City', 'Madhapur', 'PVR INOX', ['IMAX', '4DX', 'Audi 3']],
      ];
      for (const [slug, name, area, chain, screenList] of theatres) {
        await this.run(
          `INSERT OR IGNORE INTO theatres (id, city_id, slug, name, area, chain, is_demo, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
          [crypto.randomUUID(), hyd.id, slug, name, area, chain, now, now]
        );
        const tRow = await this.get(`SELECT id FROM theatres WHERE slug = ?`, [slug]);
        for (const sName of screenList) {
          await this.run(
            `INSERT OR IGNORE INTO screens (id, theatre_id, name, format_capabilities_json, seat_capacity, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [crypto.randomUUID(), tRow.id, sName, JSON.stringify(['2D', '3D', 'IMAX', 'Dolby Cinema']), 220, now, now]
          );
        }
      }
    }

    const platforms = [
      ['bookmyshow', 'BookMyShow', 'https://in.bookmyshow.com', 0, 0],
      ['district', 'District by Zomato', 'https://www.district.in', 0, 0],
      ['mock', 'MockProvider (DEV ONLY)', 'https://demo.cinephilebot.local', enableMockProvider ? 1 : 0, 1],
    ];
    for (const [slug, displayName, url, isEnabled, isMock] of platforms) {
      await this.run(
        `INSERT OR IGNORE INTO platforms (id, slug, display_name, official_base_url, is_enabled, is_mock, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [crypto.randomUUID(), slug, displayName, url, isEnabled, isMock, now, now]
      );
      await this.run(
        `INSERT OR IGNORE INTO provider_health (id, provider_slug, display_name, is_enabled, auth_configured, health_status, rate_limit_rpm, rate_limit_remaining, consecutive_failures, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        [
          crypto.randomUUID(),
          slug,
          displayName,
          isEnabled,
          isMock ? 1 : 0,
          isEnabled ? 'HEALTHY' : 'DISABLED',
          isMock ? 60 : 10,
          isMock ? 60 : 10,
          now,
          now,
        ]
      );
    }

    const movies = [
      ['kalki-2898-ad-part-2', 'Kalki 2898 AD: Part 2', '2026-12-20', ['Telugu', 'Hindi', 'Tamil', 'English'], ['2D', '3D', 'IMAX', '4DX', 'Dolby Cinema'], 'UA'],
      ['ssmb29-globetrotter', 'SSMB29 (Globetrotter)', '2027-01-14', ['Telugu', 'Hindi', 'Tamil', 'Malayalam'], ['2D', 'IMAX', 'Dolby Cinema'], 'UA'],
      ['spirit', 'Spirit', '2026-12-25', ['Telugu', 'Hindi', 'Tamil'], ['2D', 'IMAX', '4DX'], 'A'],
      ['interstellar-imax', 'Interstellar (IMAX Re-Release)', '2026-12-18', ['English'], ['IMAX', '2D'], 'UA'],
    ];
    for (const [slug, title, releaseDate, langs, fmts, cert] of movies) {
      await this.run(
        `INSERT OR IGNORE INTO movies (id, slug, title, poster_url, release_date, languages_json, formats_json, certification, is_demo, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [
          crypto.randomUUID(),
          slug,
          title,
          `https://placehold.co/300x450/0f172a/7c3aed?text=${encodeURIComponent(title.slice(0, 14))}`,
          releaseDate,
          JSON.stringify(langs),
          JSON.stringify(fmts),
          cert,
          now,
          now,
        ]
      );
    }
  }

  // ==================== USERS & AUTH ====================
  async createUser({ email, passwordHash, displayName, role = 'user' }) {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const normEmail = email.trim().toLowerCase();
    await this.run(
      `INSERT INTO users (id, email, password_hash, role, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, ?, ?)`,
      [id, normEmail, passwordHash, role, now, now]
    );
    await this.run(
      `INSERT INTO user_profiles (id, user_id, display_name, default_country, default_city, timezone, currency, created_at, updated_at)
       VALUES (?, ?, ?, 'India', 'Hyderabad', 'Asia/Kolkata', 'INR', ?, ?)`,
      [crypto.randomUUID(), id, displayName || normEmail.split('@')[0], now, now]
    );
    await this.run(
      `INSERT INTO notification_preferences (id, user_id, created_at, updated_at) VALUES (?, ?, ?, ?)`,
      [crypto.randomUUID(), id, now, now]
    );
    return this.getUserById(id);
  }

  async getUserByEmail(email) {
    return this.get(
      `SELECT u.*, p.display_name, p.default_city, p.timezone, p.currency
       FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE u.email = ?`,
      [email.trim().toLowerCase()]
    );
  }

  async getUserById(id) {
    return this.get(
      `SELECT u.id, u.email, u.role, u.is_active, u.created_at, p.display_name, p.default_country, p.default_city, p.timezone, p.currency
       FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE u.id = ?`,
      [id]
    );
  }

  // ==================== CATALOG ====================
  async listMovies() {
    const rows = await this.all(`SELECT * FROM movies ORDER BY release_date ASC`);
    return rows.map((r) => ({
      ...r,
      languages: JSON.parse(r.languages_json || '[]'),
      formats: JSON.parse(r.formats_json || '[]'),
      is_demo: Boolean(r.is_demo),
    }));
  }

  async listCities() {
    return this.all(`SELECT * FROM cities ORDER BY is_default DESC, name ASC`);
  }

  async listTheatres(cityName = 'Hyderabad') {
    const rows = await this.all(
      `SELECT t.*, c.name as city_name
       FROM theatres t JOIN cities c ON c.id = t.city_id
       WHERE LOWER(c.name) = LOWER(?)
       ORDER BY t.name ASC`,
      [cityName]
    );
    for (const row of rows) {
      const screens = await this.all(`SELECT * FROM screens WHERE theatre_id = ?`, [row.id]);
      row.screens = screens.map((s) => ({
        ...s,
        format_capabilities: JSON.parse(s.format_capabilities_json || '[]'),
      }));
    }
    return rows;
  }

  // ==================== TRACKERS ====================
  _hydrateTracker(row, theatreRows = []) {
    if (!row) return null;
    return {
      ...row,
      all_theatres: Boolean(row.all_theatres),
      notify_telegram: Boolean(row.notify_telegram),
      notify_dashboard: Boolean(row.notify_dashboard),
      alert_on_available: Boolean(row.alert_on_available),
      alert_on_limited: Boolean(row.alert_on_limited),
      alert_on_sold_out: Boolean(row.alert_on_sold_out),
      alert_on_new_show: Boolean(row.alert_on_new_show),
      platforms: JSON.parse(row.platforms_json || '[]'),
      time_slots: JSON.parse(row.time_slots_json || '[]'),
      theatres: theatreRows.map((t) => t.theatre_name),
    };
  }

  async createTracker(userId, data) {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const nextCheck = new Date(Date.now() + (data.polling_interval_minutes || 5) * 60000).toISOString();
    const theatres = Array.isArray(data.theatres) ? data.theatres.filter(Boolean) : [];
    const allTheatres = data.all_theatres !== undefined ? Boolean(data.all_theatres) : theatres.length === 0;

    await this.run(
      `INSERT INTO tracking_requests (
        id, user_id, movie_id, movie_title, movie_poster_url, movie_release_date,
        country, city_name, all_theatres, screen_preference, start_date, end_date,
        time_preference_type, specific_time, time_range_start, time_range_end, time_slots_json,
        preferred_language, preferred_format, ticket_quantity, platforms_json,
        notify_telegram, notify_dashboard, alert_on_available, alert_on_limited,
        alert_on_sold_out, alert_on_new_show, status, polling_interval_minutes,
        next_check_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        userId,
        data.movie_id || null,
        String(data.movie_title).trim(),
        data.movie_poster_url || null,
        data.movie_release_date || null,
        data.country || 'India',
        data.city_name || 'Hyderabad',
        allTheatres ? 1 : 0,
        data.screen_preference || null,
        data.start_date,
        data.end_date || data.start_date,
        data.time_preference_type || 'any',
        data.specific_time || null,
        data.time_range_start || null,
        data.time_range_end || null,
        JSON.stringify(data.time_slots || []),
        data.preferred_language || null,
        data.preferred_format || null,
        Number(data.ticket_quantity || 2),
        JSON.stringify(data.platforms || ['bookmyshow', 'district']),
        data.notify_telegram === false ? 0 : 1,
        data.notify_dashboard === false ? 0 : 1,
        data.alert_on_available === false ? 0 : 1,
        data.alert_on_limited === false ? 0 : 1,
        data.alert_on_sold_out === true ? 1 : 0,
        data.alert_on_new_show === false ? 0 : 1,
        data.status || 'ACTIVE',
        Number(data.polling_interval_minutes || 5),
        nextCheck,
        now,
        now,
      ]
    );

    for (const tName of theatres) {
      await this.run(
        `INSERT OR IGNORE INTO tracking_theatres (id, tracking_request_id, theatre_name, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
        [crypto.randomUUID(), id, String(tName).trim(), now, now]
      );
    }

    return this.getTrackerById(userId, id);
  }

  async getTrackerById(userId, trackerId) {
    const row = await this.get(
      `SELECT * FROM tracking_requests WHERE id = ? AND user_id = ?`,
      [trackerId, userId]
    );
    if (!row) return null;
    const theatres = await this.all(
      `SELECT theatre_name FROM tracking_theatres WHERE tracking_request_id = ?`,
      [trackerId]
    );
    return this._hydrateTracker(row, theatres);
  }

  async listTrackersByUser(userId) {
    const rows = await this.all(
      `SELECT * FROM tracking_requests WHERE user_id = ? ORDER BY created_at DESC`,
      [userId]
    );
    const results = [];
    for (const row of rows) {
      const theatres = await this.all(
        `SELECT theatre_name FROM tracking_theatres WHERE tracking_request_id = ?`,
        [row.id]
      );
      results.push(this._hydrateTracker(row, theatres));
    }
    return results;
  }

  async listAllActiveTrackers() {
    const rows = await this.all(
      `SELECT * FROM tracking_requests WHERE status = 'ACTIVE' ORDER BY next_check_at ASC`
    );
    const results = [];
    for (const row of rows) {
      const theatres = await this.all(
        `SELECT theatre_name FROM tracking_theatres WHERE tracking_request_id = ?`,
        [row.id]
      );
      results.push(this._hydrateTracker(row, theatres));
    }
    return results;
  }

  async updateTracker(userId, trackerId, patch) {
    const existing = await this.getTrackerById(userId, trackerId);
    if (!existing) return null;

    const now = new Date().toISOString();
    const merged = { ...existing, ...patch };
    const theatres = Array.isArray(patch.theatres) ? patch.theatres.filter(Boolean) : existing.theatres;
    const allTheatres =
      patch.all_theatres !== undefined ? Boolean(patch.all_theatres) : merged.all_theatres;

    await this.run(
      `UPDATE tracking_requests SET
        movie_title = ?, city_name = ?, all_theatres = ?, screen_preference = ?,
        start_date = ?, end_date = ?, time_preference_type = ?, specific_time = ?,
        time_range_start = ?, time_range_end = ?, time_slots_json = ?,
        preferred_language = ?, preferred_format = ?, ticket_quantity = ?,
        platforms_json = ?, notify_telegram = ?, notify_dashboard = ?,
        alert_on_available = ?, alert_on_limited = ?, alert_on_sold_out = ?,
        alert_on_new_show = ?, status = ?, polling_interval_minutes = ?,
        updated_at = ?
       WHERE id = ? AND user_id = ?`,
      [
        merged.movie_title,
        merged.city_name,
        allTheatres ? 1 : 0,
        merged.screen_preference || null,
        merged.start_date,
        merged.end_date,
        merged.time_preference_type || 'any',
        merged.specific_time || null,
        merged.time_range_start || null,
        merged.time_range_end || null,
        JSON.stringify(merged.time_slots || []),
        merged.preferred_language || null,
        merged.preferred_format || null,
        Number(merged.ticket_quantity || 2),
        JSON.stringify(merged.platforms || []),
        merged.notify_telegram ? 1 : 0,
        merged.notify_dashboard ? 1 : 0,
        merged.alert_on_available ? 1 : 0,
        merged.alert_on_limited ? 1 : 0,
        merged.alert_on_sold_out ? 1 : 0,
        merged.alert_on_new_show ? 1 : 0,
        merged.status,
        Number(merged.polling_interval_minutes || 5),
        now,
        trackerId,
        userId,
      ]
    );

    if (Array.isArray(patch.theatres)) {
      await this.run(`DELETE FROM tracking_theatres WHERE tracking_request_id = ?`, [trackerId]);
      for (const tName of theatres) {
        await this.run(
          `INSERT OR IGNORE INTO tracking_theatres (id, tracking_request_id, theatre_name, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
          [crypto.randomUUID(), trackerId, String(tName).trim(), now, now]
        );
      }
    }

    return this.getTrackerById(userId, trackerId);
  }

  async deleteTracker(userId, trackerId) {
    const res = await this.run(
      `DELETE FROM tracking_requests WHERE id = ? AND user_id = ?`,
      [trackerId, userId]
    );
    return res.changes > 0;
  }

  async bulkUpdateTrackerStatus(userId, ids, status) {
    let updated = 0;
    const now = new Date().toISOString();
    for (const id of ids) {
      const res = await this.run(
        `UPDATE tracking_requests SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
        [status, now, id, userId]
      );
      updated += res.changes;
    }
    return updated;
  }

  async markTrackerChecked(trackerId, matchingShowsCount, intervalMinutes = 5) {
    const now = new Date().toISOString();
    const nextCheck = new Date(Date.now() + intervalMinutes * 60000).toISOString();
    await this.run(
      `UPDATE tracking_requests
       SET last_checked_at = ?, next_check_at = ?, matching_shows_count = ?, updated_at = ?
       WHERE id = ?`,
      [now, nextCheck, matchingShowsCount, now, trackerId]
    );
  }

  // ==================== SHOWS & SNAPSHOTS ====================
  async getShowByIdentityKey(showIdentityKey) {
    return this.get(`SELECT * FROM shows WHERE show_identity_key = ?`, [showIdentityKey]);
  }

  async upsertShow(show) {
    const now = new Date().toISOString();
    const existing = await this.getShowByIdentityKey(show.show_identity_key);
    if (existing) {
      await this.run(
        `UPDATE shows SET
          booking_status = ?, seats_available = ?, price_inr = ?,
          official_booking_url = ?, source_name = ?, last_checked_at = ?, updated_at = ?
         WHERE show_identity_key = ?`,
        [
          show.booking_status,
          show.seats_available,
          show.price_inr,
          show.official_booking_url,
          show.source_name,
          show.last_checked_at || now,
          now,
          show.show_identity_key,
        ]
      );
      return this.getShowByIdentityKey(show.show_identity_key);
    }

    const id = crypto.randomUUID();
    await this.run(
      `INSERT INTO shows (
        id, show_identity_key, movie_id, movie_name, platform_slug, city_name,
        theatre_id, theatre_name, screen_id, screen_name, show_date, show_time,
        language, format, booking_status, seats_available, price_inr,
        official_booking_url, source_name, is_demo, last_checked_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        show.show_identity_key,
        show.movie_id || null,
        show.movie_name,
        show.platform_slug,
        show.city_name,
        show.theatre_id || null,
        show.theatre_name,
        show.screen_id || null,
        show.screen_name || null,
        show.show_date,
        show.show_time,
        show.language,
        show.format,
        show.booking_status,
        show.seats_available,
        show.price_inr,
        show.official_booking_url || null,
        show.source_name,
        show.is_demo ? 1 : 0,
        show.last_checked_at || now,
        now,
        now,
      ]
    );
    return this.getShowByIdentityKey(show.show_identity_key);
  }

  async recordAvailabilitySnapshot(snapshot) {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    await this.run(
      `INSERT INTO availability_snapshots (
        id, show_id, show_identity_key, tracking_request_id, previous_status, new_status,
        previous_booking_url, new_booking_url, seats_available, price_inr,
        change_type, source_name, detected_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        snapshot.show_id,
        snapshot.show_identity_key,
        snapshot.tracking_request_id || null,
        snapshot.previous_status || null,
        snapshot.new_status,
        snapshot.previous_booking_url || null,
        snapshot.new_booking_url || null,
        snapshot.seats_available ?? null,
        snapshot.price_inr ?? null,
        snapshot.change_type,
        snapshot.source_name,
        snapshot.detected_at || now,
        now,
        now,
      ]
    );
    return id;
  }

  async listShows(filters = {}) {
    const clauses = [];
    const params = [];
    if (filters.city) {
      clauses.push('LOWER(city_name) = LOWER(?)');
      params.push(filters.city);
    }
    if (filters.platform) {
      clauses.push('LOWER(platform_slug) = LOWER(?)');
      params.push(filters.platform);
    }
    if (filters.status) {
      clauses.push('booking_status = ?');
      params.push(filters.status);
    }
    if (filters.movie) {
      clauses.push('LOWER(movie_name) LIKE LOWER(?)');
      params.push(`%${filters.movie}%`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = await this.all(
      `SELECT * FROM shows ${where} ORDER BY last_checked_at DESC LIMIT 100`,
      params
    );
    return rows.map((r) => ({ ...r, is_demo: Boolean(r.is_demo) }));
  }

  async listAvailabilityHistory(limit = 100) {
    return this.all(
      `SELECT a.*, s.movie_name, s.theatre_name, s.screen_name, s.show_date, s.show_time, s.platform_slug, s.city_name, s.language, s.format
       FROM availability_snapshots a
       JOIN shows s ON s.id = a.show_id
       ORDER BY a.detected_at DESC
       LIMIT ?`,
      [limit]
    );
  }

  // ==================== NOTIFICATIONS & TELEGRAM ====================
  async findNotificationByDedupeKey(dedupeKey) {
    return this.get(`SELECT * FROM notifications WHERE dedupe_key = ?`, [dedupeKey]);
  }

  async createNotification(notif) {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    await this.run(
      `INSERT INTO notifications (
        id, user_id, tracking_request_id, show_id, show_identity_key, dedupe_key,
        channel, event_type, title, body, official_booking_url,
        delivery_status, external_message_id, error_message, is_read, sent_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      [
        id,
        notif.user_id,
        notif.tracking_request_id || null,
        notif.show_id || null,
        notif.show_identity_key,
        notif.dedupe_key,
        notif.channel,
        notif.event_type,
        notif.title,
        notif.body,
        notif.official_booking_url || null,
        notif.delivery_status || 'SENT',
        notif.external_message_id || null,
        notif.error_message || null,
        notif.sent_at || now,
        now,
        now,
      ]
    );
    return this.get(`SELECT * FROM notifications WHERE id = ?`, [id]);
  }

  async listNotificationsByUser(userId, limit = 50) {
    const rows = await this.all(
      `SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`,
      [userId, limit]
    );
    return rows.map((r) => ({ ...r, is_read: Boolean(r.is_read) }));
  }

  async getNotificationPreferences(userId) {
    const row = await this.get(`SELECT * FROM notification_preferences WHERE user_id = ?`, [userId]);
    if (!row) {
      return {
        telegram_enabled: true,
        dashboard_enabled: true,
        alert_available: true,
        alert_limited: true,
        alert_sold_out: false,
        alert_new_show: true,
        alert_social_radar: true,
      };
    }
    return {
      ...row,
      telegram_enabled: Boolean(row.telegram_enabled),
      dashboard_enabled: Boolean(row.dashboard_enabled),
      alert_available: Boolean(row.alert_available),
      alert_limited: Boolean(row.alert_limited),
      alert_sold_out: Boolean(row.alert_sold_out),
      alert_new_show: Boolean(row.alert_new_show),
      alert_social_radar: Boolean(row.alert_social_radar),
    };
  }

  async updateNotificationPreferences(userId, patch) {
    const cur = await this.getNotificationPreferences(userId);
    const merged = { ...cur, ...patch };
    const now = new Date().toISOString();
    await this.run(
      `UPDATE notification_preferences SET
        telegram_enabled = ?, dashboard_enabled = ?, alert_available = ?,
        alert_limited = ?, alert_sold_out = ?, alert_new_show = ?,
        alert_social_radar = ?, updated_at = ?
       WHERE user_id = ?`,
      [
        merged.telegram_enabled ? 1 : 0,
        merged.dashboard_enabled ? 1 : 0,
        merged.alert_available ? 1 : 0,
        merged.alert_limited ? 1 : 0,
        merged.alert_sold_out ? 1 : 0,
        merged.alert_new_show ? 1 : 0,
        merged.alert_social_radar ? 1 : 0,
        now,
        userId,
      ]
    );
    return this.getNotificationPreferences(userId);
  }

  async createTelegramLinkCode(userId) {
    const now = new Date().toISOString();
    const code = 'CINE-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    const expires = new Date(Date.now() + 15 * 60000).toISOString();
    const existing = await this.get(`SELECT id FROM telegram_connections WHERE user_id = ?`, [userId]);
    if (existing) {
      await this.run(
        `UPDATE telegram_connections SET link_code = ?, link_code_expires_at = ?, updated_at = ? WHERE user_id = ?`,
        [code, expires, now, userId]
      );
    } else {
      await this.run(
        `INSERT INTO telegram_connections (id, user_id, link_code, link_code_expires_at, is_verified, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`,
        [crypto.randomUUID(), userId, code, expires, now, now]
      );
    }
    return { link_code: code, expires_at: expires };
  }

  async verifyTelegramLinkCode({ linkCode, chatId, username = null }) {
    const now = new Date().toISOString();
    const conn = await this.get(`SELECT * FROM telegram_connections WHERE link_code = ?`, [linkCode]);
    if (!conn) return null;
    if (conn.link_code_expires_at && conn.link_code_expires_at < now) return null;

    await this.run(
      `UPDATE telegram_connections
       SET telegram_chat_id = ?, telegram_username = ?, is_verified = 1, linked_at = ?, link_code = NULL, updated_at = ?
       WHERE id = ?`,
      [String(chatId), username, now, now, conn.id]
    );
    return this.get(`SELECT * FROM telegram_connections WHERE id = ?`, [conn.id]);
  }

  async getTelegramConnectionByUser(userId) {
    const row = await this.get(`SELECT * FROM telegram_connections WHERE user_id = ?`, [userId]);
    return row ? { ...row, is_verified: Boolean(row.is_verified) } : null;
  }

  async getTelegramConnectionByChatId(chatId) {
    const row = await this.get(
      `SELECT * FROM telegram_connections WHERE telegram_chat_id = ? AND is_verified = 1`,
      [String(chatId)]
    );
    return row ? { ...row, is_verified: Boolean(row.is_verified) } : null;
  }

  // ==================== PROVIDER HEALTH, JOBS & ADMIN ====================
  async listProviderHealth() {
    const rows = await this.all(`SELECT * FROM provider_health ORDER BY provider_slug ASC`);
    return rows.map((r) => ({
      ...r,
      is_enabled: Boolean(r.is_enabled),
      auth_configured: Boolean(r.auth_configured),
    }));
  }

  async upsertProviderHealth(health) {
    const now = new Date().toISOString();
    const existing = await this.get(`SELECT id FROM provider_health WHERE provider_slug = ?`, [
      health.provider_slug,
    ]);
    if (existing) {
      await this.run(
        `UPDATE provider_health SET
          is_enabled = ?, auth_configured = ?, health_status = ?,
          last_success_at = ?, last_error_at = ?, last_error_message = ?,
          rate_limit_rpm = ?, rate_limit_remaining = ?, consecutive_failures = ?, updated_at = ?
         WHERE provider_slug = ?`,
        [
          health.is_enabled ? 1 : 0,
          health.auth_configured ? 1 : 0,
          health.health_status,
          health.last_success_at || null,
          health.last_error_at || null,
          health.last_error_message || null,
          health.rate_limit_rpm ?? null,
          health.rate_limit_remaining ?? null,
          health.consecutive_failures ?? 0,
          now,
          health.provider_slug,
        ]
      );
    } else {
      await this.run(
        `INSERT INTO provider_health (
          id, provider_slug, display_name, is_enabled, auth_configured, health_status,
          last_success_at, last_error_at, last_error_message, rate_limit_rpm,
          rate_limit_remaining, consecutive_failures, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          crypto.randomUUID(),
          health.provider_slug,
          health.display_name,
          health.is_enabled ? 1 : 0,
          health.auth_configured ? 1 : 0,
          health.health_status,
          health.last_success_at || null,
          health.last_error_at || null,
          health.last_error_message || null,
          health.rate_limit_rpm ?? null,
          health.rate_limit_remaining ?? null,
          health.consecutive_failures ?? 0,
          now,
          now,
        ]
      );
    }
    return this.get(`SELECT * FROM provider_health WHERE provider_slug = ?`, [health.provider_slug]);
  }

  async enqueueMonitoringJob({ trackingRequestId, scheduledFor = null, maxAttempts = 3 }) {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    await this.run(
      `INSERT INTO monitoring_jobs (
        id, tracking_request_id, status, attempt_count, max_attempts, scheduled_for, created_at, updated_at
      ) VALUES (?, ?, 'PENDING', 0, ?, ?, ?, ?)`,
      [id, trackingRequestId, maxAttempts, scheduledFor || now, now, now]
    );
    return this.get(`SELECT * FROM monitoring_jobs WHERE id = ?`, [id]);
  }

  async listDueMonitoringJobs(nowIso = new Date().toISOString()) {
    return this.all(
      `SELECT * FROM monitoring_jobs
       WHERE status IN ('PENDING', 'RETRYING') AND scheduled_for <= ?
       ORDER BY scheduled_for ASC LIMIT 50`,
      [nowIso]
    );
  }

  async recoverStuckJobs() {
    const now = new Date().toISOString();
    const res = await this.run(
      `UPDATE monitoring_jobs SET status = 'RETRYING', updated_at = ? WHERE status = 'RUNNING'`,
      [now]
    );
    return res.changes;
  }

  async updateMonitoringJob(jobId, patch) {
    const now = new Date().toISOString();
    const existing = await this.get(`SELECT * FROM monitoring_jobs WHERE id = ?`, [jobId]);
    if (!existing) return null;
    const m = { ...existing, ...patch };
    await this.run(
      `UPDATE monitoring_jobs SET
        worker_id = ?, status = ?, attempt_count = ?, scheduled_for = ?,
        started_at = ?, completed_at = ?, last_error = ?, updated_at = ?
       WHERE id = ?`,
      [
        m.worker_id || null,
        m.status,
        m.attempt_count,
        m.scheduled_for,
        m.started_at || null,
        m.completed_at || null,
        m.last_error || null,
        now,
        jobId,
      ]
    );
    return this.get(`SELECT * FROM monitoring_jobs WHERE id = ?`, [jobId]);
  }

  async recordWorkerHeartbeat({ workerId, status = 'ONLINE', activeJobs = 0, metadata = {} }) {
    const now = new Date().toISOString();
    await this.run(
      `INSERT INTO worker_heartbeats (worker_id, status, last_heartbeat_at, active_jobs, metadata_json)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(worker_id) DO UPDATE SET
         status = excluded.status,
         last_heartbeat_at = excluded.last_heartbeat_at,
         active_jobs = excluded.active_jobs,
         metadata_json = excluded.metadata_json`,
      [workerId, status, now, activeJobs, JSON.stringify(metadata)]
    );
  }

  async recordAuditLog({ actorUserId = null, action, resourceType, resourceId = null, metadata = {}, ipAddress = null }) {
    const now = new Date().toISOString();
    await this.run(
      `INSERT INTO audit_logs (id, actor_user_id, action, resource_type, resource_id, metadata_json, ip_address, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), actorUserId, action, resourceType, resourceId, JSON.stringify(metadata), ipAddress, now, now]
    );
  }

  async getAdminSummary() {
    const users = await this.get(`SELECT COUNT(*) as count FROM users`);
    const activeTrackers = await this.get(`SELECT COUNT(*) as count FROM tracking_requests WHERE status = 'ACTIVE'`);
    const totalNotifications = await this.get(`SELECT COUNT(*) as count FROM notifications`);
    const failedJobs = await this.all(`SELECT * FROM monitoring_jobs WHERE status = 'FAILED' ORDER BY updated_at DESC LIMIT 20`);
    const recentJobs = await this.all(`SELECT * FROM monitoring_jobs ORDER BY created_at DESC LIMIT 20`);
    const workers = await this.all(`SELECT * FROM worker_heartbeats ORDER BY last_heartbeat_at DESC`);
    const providers = await this.listProviderHealth();
    const auditLogs = await this.all(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 30`);

    return {
      total_users: users?.count || 0,
      active_trackers: activeTrackers?.count || 0,
      total_notifications: totalNotifications?.count || 0,
      failed_jobs: failedJobs,
      recent_jobs: recentJobs,
      workers,
      providers,
      audit_logs: auditLogs,
    };
  }
}
