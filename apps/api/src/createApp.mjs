import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  hashPassword,
  signJwt,
  validateTrackerInput,
  verifyJwt,
  verifyPassword,
  verifyWebhookSecret,
} from '../../../packages/core/src/security.mjs';
import { MonitoringOrchestrator } from '../../../packages/core/src/monitoringOrchestrator.mjs';
import {
  BookMyShowProvider,
  DistrictProvider,
  MockProvider,
} from '../../../packages/core/src/providers/index.mjs';
import { TelegramService } from '../../../packages/core/src/telegramService.mjs';
import { DEFAULT_LOCALE } from '../../../packages/core/src/constants.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_INDEX_PATH = path.resolve(__dirname, '../public/index.html');

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Access-Control-Allow-Origin': process.env.CORS_ORIGIN || '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Telegram-Bot-Api-Secret-Token',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  });
  res.end(body);
}

async function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

/**
 * Simple in-memory sliding-window rate limiter per IP + route bucket.
 */
function createRateLimiter({ maxRequests = 120, windowMs = 60_000 } = {}) {
  const buckets = new Map();
  return function checkLimit(key) {
    const now = Date.now();
    const hits = (buckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (hits.length >= maxRequests) {
      return false;
    }
    hits.push(now);
    buckets.set(key, hits);
    return true;
  };
}

export function createApiServer({
  db,
  jwtSecret = process.env.JWT_SECRET || 'dev-cinephile-secret-change-in-prod-32bytes',
  enableMockProvider = process.env.ENABLE_MOCK_PROVIDER === 'true',
  telegramBotToken = process.env.TELEGRAM_BOT_TOKEN || '',
  telegramWebhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET || '',
  telegramTransport = null,
} = {}) {
  const mockProvider = new MockProvider({ enabled: enableMockProvider });
  const bmsProvider = new BookMyShowProvider({
    enabled: process.env.BOOKMYSHOW_ENABLED === 'true',
    apiBaseUrl: process.env.BOOKMYSHOW_API_BASE_URL || '',
    apiKey: process.env.BOOKMYSHOW_API_KEY || '',
    rateLimitRpm: Number(process.env.BOOKMYSHOW_RATE_LIMIT_RPM || 10),
  });
  const districtProvider = new DistrictProvider({
    enabled: process.env.DISTRICT_ENABLED === 'true',
    mcpEndpoint: process.env.DISTRICT_MCP_ENDPOINT || '',
    mcpToken: process.env.DISTRICT_MCP_TOKEN || '',
    rateLimitRpm: Number(process.env.DISTRICT_RATE_LIMIT_RPM || 10),
  });

  const providers = new Map([
    ['bookmyshow', bmsProvider],
    ['district', districtProvider],
    ['mock', mockProvider],
  ]);

  const telegramService = new TelegramService({
    botToken: telegramBotToken,
    transport: telegramTransport,
  });

  const orchestrator = new MonitoringOrchestrator({ db, providers, telegramService });
  const checkRateLimit = createRateLimiter({ maxRequests: 300, windowMs: 60_000 });

  async function authenticate(req) {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    const claims = verifyJwt(token, jwtSecret);
    if (!claims || !claims.sub) return null;
    const user = await db.getUserById(claims.sub);
    if (!user || !user.is_active) return null;
    return user;
  }

  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': process.env.CORS_ORIGIN || '*',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Telegram-Bot-Api-Secret-Token',
          'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        });
        return res.end();
      }

      const ip = req.socket?.remoteAddress || 'unknown';
      if (!checkRateLimit(ip)) {
        return sendJson(res, 429, { error: 'Rate limit exceeded. Please try again shortly.' });
      }

      const urlObj = new URL(req.url, 'http://localhost');
      const pathname = urlObj.pathname;

      // Serve live interactive dashboard HTML at root
      if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
        if (fs.existsSync(PUBLIC_INDEX_PATH)) {
          const html = fs.readFileSync(PUBLIC_INDEX_PATH, 'utf8');
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          return res.end(html);
        }
        return sendJson(res, 200, { service: 'cinephile-bot-api', status: 'ok' });
      }

      // ==================== PUBLIC HEALTH ====================
      if (req.method === 'GET' && pathname === '/api/health') {
        const providerHealth = await db.listProviderHealth();
        return sendJson(res, 200, {
          status: 'ok',
          service: 'cinephile-bot',
          locale: DEFAULT_LOCALE,
          demo_mode: enableMockProvider,
          telegram_live_configured: telegramService.isLiveConfigured(),
          providers: providerHealth,
          timestamp: new Date().toISOString(),
        });
      }

      // ==================== AUTH ROUTES ====================
      if (req.method === 'POST' && pathname === '/api/auth/register') {
        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const displayName = String(body.display_name || '').trim();
        if (!email || !email.includes('@')) {
          return sendJson(res, 400, { error: 'Valid email is required' });
        }
        if (password.length < 8) {
          return sendJson(res, 400, { error: 'Password must be at least 8 characters' });
        }
        const existing = await db.getUserByEmail(email);
        if (existing) {
          return sendJson(res, 409, { error: 'An account with this email already exists' });
        }
        const passwordHash = hashPassword(password);
        // Only allow explicit admin creation if no users exist yet (bootstrap first admin)
        const userCountRow = await db.get(`SELECT COUNT(*) as count FROM users`);
        const role = userCountRow?.count === 0 && body.bootstrap_admin ? 'admin' : 'user';
        const user = await db.createUser({ email, passwordHash, displayName, role });
        const token = signJwt({ sub: user.id, role: user.role, email: user.email }, jwtSecret);
        await db.recordAuditLog({
          actorUserId: user.id,
          action: 'USER_REGISTERED',
          resourceType: 'user',
          resourceId: user.id,
          ipAddress: ip,
        });
        return sendJson(res, 201, { user, token });
      }

      if (req.method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const userRow = await db.getUserByEmail(email);
        if (!userRow || !verifyPassword(password, userRow.password_hash)) {
          return sendJson(res, 401, { error: 'Invalid email or password' });
        }
        const token = signJwt({ sub: userRow.id, role: userRow.role, email: userRow.email }, jwtSecret);
        const user = await db.getUserById(userRow.id);
        await db.recordAuditLog({
          actorUserId: user.id,
          action: 'USER_LOGIN',
          resourceType: 'user',
          resourceId: user.id,
          ipAddress: ip,
        });
        return sendJson(res, 200, { user, token });
      }

      // ==================== TELEGRAM WEBHOOK ====================
      if (req.method === 'POST' && pathname === '/api/telegram/webhook') {
        const providedSecret = req.headers['x-telegram-bot-api-secret-token'];
        if (!verifyWebhookSecret(providedSecret, telegramWebhookSecret)) {
          return sendJson(res, 403, { error: 'Invalid Telegram webhook secret' });
        }
        const update = await readJsonBody(req);
        const message = update.message;
        if (!message || !message.chat) {
          return sendJson(res, 200, { ok: true, ignored: true });
        }
        const reply = await telegramService.handleCommand({
          chatId: message.chat.id,
          username: message.from?.username || null,
          text: message.text || '',
          db,
        });
        return sendJson(res, 200, { ok: true, reply });
      }

      // ==================== CATALOG (PUBLIC READ) ====================
      if (req.method === 'GET' && pathname === '/api/catalog/movies') {
        return sendJson(res, 200, { movies: await db.listMovies() });
      }
      if (req.method === 'GET' && pathname === '/api/catalog/cities') {
        return sendJson(res, 200, { cities: await db.listCities() });
      }
      if (req.method === 'GET' && pathname === '/api/catalog/theatres') {
        const city = urlObj.searchParams.get('city') || 'Hyderabad';
        return sendJson(res, 200, { theatres: await db.listTheatres(city) });
      }

      // ==================== AUTHENTICATED ROUTES ====================
      const user = await authenticate(req);
      if (!user) {
        return sendJson(res, 401, { error: 'Authentication required' });
      }

      if (req.method === 'GET' && pathname === '/api/auth/me') {
        const telegram = await db.getTelegramConnectionByUser(user.id);
        const preferences = await db.getNotificationPreferences(user.id);
        return sendJson(res, 200, { user, telegram, preferences, demo_mode: enableMockProvider });
      }

      // Dashboard summary
      if (req.method === 'GET' && pathname === '/api/dashboard/summary') {
        const trackers = await db.listTrackersByUser(user.id);
        const shows = await db.listShows({});
        const history = await db.listAvailabilityHistory(25);
        const notifications = await db.listNotificationsByUser(user.id, 20);
        const providerHealth = await db.listProviderHealth();

        return sendJson(res, 200, {
          demo_mode: enableMockProvider,
          summary: {
            active_trackers: trackers.filter((t) => t.status === 'ACTIVE').length,
            total_trackers: trackers.length,
            available_shows: shows.filter((s) => s.booking_status === 'AVAILABLE').length,
            upcoming_bookings: shows.filter(
              (s) => s.booking_status === 'BOOKING_NOT_OPEN' || s.booking_status === 'UPCOMING'
            ).length,
            new_shows_detected: shows.length,
            alerts_sent: notifications.filter((n) => n.delivery_status === 'SENT').length,
            healthy_providers: providerHealth.filter((p) => p.health_status === 'HEALTHY').length,
            total_providers: providerHealth.length,
          },
          recent_trackers: trackers.slice(0, 6),
          recent_shows: shows.slice(0, 10),
          recent_changes: history.slice(0, 10),
          recent_notifications: notifications.slice(0, 10),
          providers: providerHealth,
        });
      }

      // ==================== TRACKER CRUD ====================
      if (req.method === 'GET' && pathname === '/api/trackers') {
        const trackers = await db.listTrackersByUser(user.id);
        return sendJson(res, 200, { trackers });
      }

      if (req.method === 'POST' && pathname === '/api/trackers') {
        const body = await readJsonBody(req);
        const check = validateTrackerInput(body);
        if (!check.valid) {
          return sendJson(res, 400, { error: 'Validation failed', details: check.errors });
        }
        const tracker = await db.createTracker(user.id, body);
        await db.recordAuditLog({
          actorUserId: user.id,
          action: 'TRACKER_CREATED',
          resourceType: 'tracking_request',
          resourceId: tracker.id,
          metadata: { movie_title: tracker.movie_title, city_name: tracker.city_name },
        });
        return sendJson(res, 201, { tracker });
      }

      if (req.method === 'POST' && pathname === '/api/trackers/bulk-status') {
        const body = await readJsonBody(req);
        const ids = Array.isArray(body.ids) ? body.ids : [];
        const status = body.status;
        if (!['ACTIVE', 'PAUSED'].includes(status)) {
          return sendJson(res, 400, { error: 'status must be ACTIVE or PAUSED' });
        }
        const updated = await db.bulkUpdateTrackerStatus(user.id, ids, status);
        return sendJson(res, 200, { updated, status });
      }

      const trackerMatch = pathname.match(/^\/api\/trackers\/([^/]+)$/);
      if (trackerMatch) {
        const trackerId = trackerMatch[1];
        if (req.method === 'GET') {
          const tracker = await db.getTrackerById(user.id, trackerId);
          if (!tracker) return sendJson(res, 404, { error: 'Tracker not found' });
          return sendJson(res, 200, { tracker });
        }
        if (req.method === 'PATCH') {
          const body = await readJsonBody(req);
          const updated = await db.updateTracker(user.id, trackerId, body);
          if (!updated) return sendJson(res, 404, { error: 'Tracker not found' });
          return sendJson(res, 200, { tracker: updated });
        }
        if (req.method === 'DELETE') {
          const deleted = await db.deleteTracker(user.id, trackerId);
          if (!deleted) return sendJson(res, 404, { error: 'Tracker not found' });
          await db.recordAuditLog({
            actorUserId: user.id,
            action: 'TRACKER_DELETED',
            resourceType: 'tracking_request',
            resourceId: trackerId,
          });
          return sendJson(res, 200, { deleted: true });
        }
      }

      const duplicateMatch = pathname.match(/^\/api\/trackers\/([^/]+)\/duplicate$/);
      if (duplicateMatch && req.method === 'POST') {
        const original = await db.getTrackerById(user.id, duplicateMatch[1]);
        if (!original) return sendJson(res, 404, { error: 'Tracker not found' });
        const copy = await db.createTracker(user.id, {
          ...original,
          movie_title: `${original.movie_title} (Copy)`,
        });
        return sendJson(res, 201, { tracker: copy });
      }

      const checkNowMatch = pathname.match(/^\/api\/trackers\/([^/]+)\/check-now$/);
      if (checkNowMatch && req.method === 'POST') {
        const tracker = await db.getTrackerById(user.id, checkNowMatch[1]);
        if (!tracker) return sendJson(res, 404, { error: 'Tracker not found' });
        const body = await readJsonBody(req);
        if (enableMockProvider && body.mock_step !== undefined) {
          mockProvider.setStep(Number(body.mock_step));
        } else if (enableMockProvider) {
          mockProvider.advanceStep();
        }
        const result = await orchestrator.checkTracker(tracker);
        return sendJson(res, 200, { result, mock_step: enableMockProvider ? mockProvider.stepIndex : null });
      }

      // ==================== SHOWS, HISTORY & NOTIFICATIONS ====================
      if (req.method === 'GET' && pathname === '/api/shows') {
        const shows = await db.listShows({
          city: urlObj.searchParams.get('city') || undefined,
          movie: urlObj.searchParams.get('movie') || undefined,
          platform: urlObj.searchParams.get('platform') || undefined,
          status: urlObj.searchParams.get('status') || undefined,
        });
        return sendJson(res, 200, { shows, demo_mode: enableMockProvider });
      }

      if (req.method === 'GET' && pathname === '/api/history') {
        const history = await db.listAvailabilityHistory(100);
        return sendJson(res, 200, { history });
      }

      if (req.method === 'GET' && pathname === '/api/notifications') {
        const notifications = await db.listNotificationsByUser(user.id, 100);
        return sendJson(res, 200, { notifications });
      }

      if (req.method === 'PATCH' && pathname === '/api/notifications/preferences') {
        const body = await readJsonBody(req);
        const preferences = await db.updateNotificationPreferences(user.id, body);
        return sendJson(res, 200, { preferences });
      }

      if (req.method === 'POST' && pathname === '/api/telegram/link-code') {
        const link = await db.createTelegramLinkCode(user.id);
        return sendJson(res, 200, {
          ...link,
          instructions: `Send "/start ${link.link_code}" to @${process.env.TELEGRAM_BOT_USERNAME || 'CinephileBot'} on Telegram.`,
        });
      }

      // ==================== ADMIN ROUTES ====================
      if (pathname.startsWith('/api/admin/')) {
        if (user.role !== 'admin') {
          await db.recordAuditLog({
            actorUserId: user.id,
            action: 'UNAUTHORIZED_ADMIN_ACCESS',
            resourceType: 'admin_api',
            resourceId: pathname,
            ipAddress: ip,
          });
          return sendJson(res, 403, { error: 'Admin privileges required' });
        }

        if (req.method === 'GET' && pathname === '/api/admin/overview') {
          const overview = await db.getAdminSummary();
          return sendJson(res, 200, { overview, demo_mode: enableMockProvider });
        }

        const providerToggleMatch = pathname.match(/^\/api\/admin\/providers\/([^/]+)$/);
        if (providerToggleMatch && req.method === 'PATCH') {
          const slug = providerToggleMatch[1];
          const provider = providers.get(slug);
          if (!provider) return sendJson(res, 404, { error: 'Provider not found' });
          const body = await readJsonBody(req);
          provider.enabled = Boolean(body.is_enabled);
          const health = await db.upsertProviderHealth(provider.getProviderHealth());
          await db.recordAuditLog({
            actorUserId: user.id,
            action: 'PROVIDER_TOGGLED',
            resourceType: 'provider',
            resourceId: slug,
            metadata: { is_enabled: provider.enabled },
          });
          return sendJson(res, 200, { provider: health });
        }
      }

      return sendJson(res, 404, { error: `Route not found: ${req.method} ${pathname}` });
    } catch (err) {
      return sendJson(res, 500, { error: err.message || 'Internal server error' });
    }
  });

  return {
    server,
    providers,
    mockProvider,
    bmsProvider,
    districtProvider,
    telegramService,
    orchestrator,
  };
}
