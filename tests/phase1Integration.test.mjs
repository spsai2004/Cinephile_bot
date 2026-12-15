import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteDatabase } from '../apps/api/src/db/sqliteAdapter.mjs';
import { createApiServer } from '../apps/api/src/createApp.mjs';
import { AVAILABILITY_STATES } from '../packages/core/src/constants.mjs';

function makeTempDbPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cinephile-test-'));
  return path.join(dir, 'cinephile.db');
}

async function httpJson(baseUrl, route, { method = 'GET', token = '', body = null, headers = {} } = {}) {
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json();
  return { status: res.status, data };
}

test('Phase 1 End-to-End: Auth, Tracker CRUD, 6-Step Mock Transitions, Exact 1 Telegram Alert, Isolation, Persistence & Worker Recovery', async () => {
  const dbPath = makeTempDbPath();
  const db = await new SqliteDatabase(dbPath).init({ enableMockProvider: true });

  const capturedTelegramMessages = [];
  const telegramTransport = async (payload) => {
    capturedTelegramMessages.push(payload);
    return { ok: true, message_id: `tg_test_${capturedTelegramMessages.length}` };
  };

  const app = createApiServer({
    db,
    enableMockProvider: true,
    telegramWebhookSecret: 'test-webhook-secret',
    telegramTransport,
  });

  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Unauthorized access blocked
    const unauth = await httpJson(baseUrl, '/api/trackers');
    assert.equal(unauth.status, 401);

    // 2. Register Admin (first user) and Regular User
    const adminReg = await httpJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        email: 'admin@cinephile.in',
        password: 'StrongPassword123!',
        display_name: 'Hyd Admin',
        bootstrap_admin: true,
      },
    });
    assert.equal(adminReg.status, 201);
    assert.equal(adminReg.data.user.role, 'admin');
    const adminToken = adminReg.data.token;

    const userReg = await httpJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        email: 'user@cinephile.in',
        password: 'UserPassword123!',
        display_name: 'Movie Buff',
      },
    });
    assert.equal(userReg.status, 201);
    assert.equal(userReg.data.user.role, 'user');
    const userToken = userReg.data.token;

    // Invalid login rejected
    const badLogin = await httpJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'user@cinephile.in', password: 'WrongPassword!' },
    });
    assert.equal(badLogin.status, 401);

    // 3. Normal user cannot access Admin endpoints (403)
    const forbiddenAdmin = await httpJson(baseUrl, '/api/admin/overview', { token: userToken });
    assert.equal(forbiddenAdmin.status, 403);

    const allowedAdmin = await httpJson(baseUrl, '/api/admin/overview', { token: adminToken });
    assert.equal(allowedAdmin.status, 200);

    // 4. Link Telegram account for regular user via webhook + secret token
    const linkRes = await httpJson(baseUrl, '/api/telegram/link-code', {
      method: 'POST',
      token: userToken,
    });
    assert.equal(linkRes.status, 200);
    assert.ok(linkRes.data.link_code.startsWith('CINE-'));

    // Reject webhook without valid secret
    const badHook = await httpJson(baseUrl, '/api/telegram/webhook', {
      method: 'POST',
      headers: { 'X-Telegram-Bot-Api-Secret-Token': 'wrong-secret' },
      body: { message: { chat: { id: 998877 }, text: `/start ${linkRes.data.link_code}` } },
    });
    assert.equal(badHook.status, 403);

    // Accept webhook with valid secret
    const goodHook = await httpJson(baseUrl, '/api/telegram/webhook', {
      method: 'POST',
      headers: { 'X-Telegram-Bot-Api-Secret-Token': 'test-webhook-secret' },
      body: {
        message: {
          chat: { id: 998877 },
          from: { username: 'hyd_cinephile' },
          text: `/start ${linkRes.data.link_code}`,
        },
      },
    });
    assert.equal(goodHook.status, 200);
    assert.match(goodHook.data.reply, /linked/i);

    // 5. Create Tracker (Hyderabad, Multi-theatre, IMAX, Telugu, Mock + BookMyShow for failure isolation)
    const createRes = await httpJson(baseUrl, '/api/trackers', {
      method: 'POST',
      token: userToken,
      body: {
        movie_title: 'Kalki 2898 AD: Part 2',
        city_name: 'Hyderabad',
        all_theatres: false,
        theatres: ['Prasads Multiplex', 'AMB Cinemas'],
        screen_preference: 'PCX Screen',
        start_date: '2026-12-20',
        end_date: '2026-12-22',
        preferred_language: 'Telugu',
        preferred_format: 'IMAX',
        ticket_quantity: 2,
        platforms: ['bookmyshow', 'mock'],
        notify_telegram: true,
        notify_dashboard: true,
      },
    });
    assert.equal(createRes.status, 201);
    const trackerId = createRes.data.tracker.id;
    assert.deepEqual(createRes.data.tracker.theatres.sort(), ['AMB Cinemas', 'Prasads Multiplex']);

    // 6. User Isolation: Admin (different user) cannot read/edit/delete user's private tracker
    const crossUserGet = await httpJson(baseUrl, `/api/trackers/${trackerId}`, { token: adminToken });
    assert.equal(crossUserGet.status, 404);

    // 7. Edit, Pause, Resume, Duplicate Tracker
    const editRes = await httpJson(baseUrl, `/api/trackers/${trackerId}`, {
      method: 'PATCH',
      token: userToken,
      body: { ticket_quantity: 3, status: 'PAUSED' },
    });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.data.tracker.ticket_quantity, 3);
    assert.equal(editRes.data.tracker.status, 'PAUSED');

    const resumeRes = await httpJson(baseUrl, `/api/trackers/${trackerId}`, {
      method: 'PATCH',
      token: userToken,
      body: { status: 'ACTIVE' },
    });
    assert.equal(resumeRes.data.tracker.status, 'ACTIVE');

    // 8. Execute Deterministic 6-Step MockProvider Scenario
    // Step 1: BOOKING_NOT_OPEN -> 0 Telegram alerts
    const step1 = await httpJson(baseUrl, `/api/trackers/${trackerId}/check-now`, {
      method: 'POST',
      token: userToken,
      body: { mock_step: 1 },
    });
    assert.equal(step1.status, 200);
    // Provider failure isolation: bookmyshow returned SOURCE_UNAVAILABLE, yet mock still succeeded!
    assert.equal(step1.data.result.provider_errors.length, 1);
    assert.equal(step1.data.result.provider_errors[0].provider, 'bookmyshow');
    assert.equal(step1.data.result.matched_shows[0].booking_status, AVAILABILITY_STATES.BOOKING_NOT_OPEN);
    assert.equal(capturedTelegramMessages.length, 0);

    // Step 2: BOOKING_NOT_OPEN again -> 0 Telegram alerts, no transition
    const step2 = await httpJson(baseUrl, `/api/trackers/${trackerId}/check-now`, {
      method: 'POST',
      token: userToken,
      body: { mock_step: 2 },
    });
    assert.equal(step2.data.result.transitions.length, 0);
    assert.equal(capturedTelegramMessages.length, 0);

    // Step 3: AVAILABLE -> MUST send EXACTLY ONE Telegram alert
    const step3 = await httpJson(baseUrl, `/api/trackers/${trackerId}/check-now`, {
      method: 'POST',
      token: userToken,
      body: { mock_step: 3 },
    });
    assert.equal(step3.data.result.matched_shows[0].booking_status, AVAILABILITY_STATES.AVAILABLE);
    assert.equal(capturedTelegramMessages.length, 1);
    assert.match(capturedTelegramMessages[0].text, /Kalki 2898 AD: Part 2/);
    assert.match(capturedTelegramMessages[0].text, /Prasads Multiplex|AMB Cinemas/);
    assert.match(capturedTelegramMessages[0].text, /IST/);
    assert.ok(capturedTelegramMessages[0].reply_markup.inline_keyboard.length === 2);

    // Step 4: AVAILABLE again -> NO duplicate Telegram notification!
    const step4 = await httpJson(baseUrl, `/api/trackers/${trackerId}/check-now`, {
      method: 'POST',
      token: userToken,
      body: { mock_step: 4 },
    });
    assert.equal(step4.data.result.transitions.length, 0);
    assert.equal(step4.data.result.notifications_sent.length, 0);
    assert.equal(capturedTelegramMessages.length, 1); // STILL EXACTLY 1!

    // Step 5: SOLD_OUT -> state updated to SOLD_OUT
    const step5 = await httpJson(baseUrl, `/api/trackers/${trackerId}/check-now`, {
      method: 'POST',
      token: userToken,
      body: { mock_step: 5 },
    });
    assert.equal(step5.data.result.matched_shows[0].booking_status, AVAILABILITY_STATES.SOLD_OUT);
    assert.equal(step5.data.result.transitions[0].new_status, AVAILABILITY_STATES.SOLD_OUT);

    // Step 6: Provider Error -> SOURCE_UNAVAILABLE, NEVER SOLD_OUT
    const step6 = await httpJson(baseUrl, `/api/trackers/${trackerId}/check-now`, {
      method: 'POST',
      token: userToken,
      body: { mock_step: 6 },
    });
    assert.equal(
      step6.data.result.matched_shows[0].booking_status,
      AVAILABILITY_STATES.SOURCE_UNAVAILABLE
    );
    assert.notEqual(
      step6.data.result.matched_shows[0].booking_status,
      AVAILABILITY_STATES.SOLD_OUT
    );

    // 9. Telegram /list command returns user's tracker
    const listCmd = await httpJson(baseUrl, '/api/telegram/webhook', {
      method: 'POST',
      headers: { 'X-Telegram-Bot-Api-Secret-Token': 'test-webhook-secret' },
      body: { message: { chat: { id: 998877 }, text: '/list' } },
    });
    assert.match(listCmd.data.reply, /Kalki 2898 AD: Part 2/);

    // 10. Worker Restart Recovery: create a stuck RUNNING job, recover, and process it
    const stuckJob = await db.enqueueMonitoringJob({ trackingRequestId: trackerId });
    await db.updateMonitoringJob(stuckJob.id, { status: 'RUNNING', worker_id: 'crashed-worker' });
    const recoveredCount = await db.recoverStuckJobs();
    assert.equal(recoveredCount, 1);
    app.mockProvider.setStep(3);
    const processed = await app.orchestrator.processDueJobs({ workerId: 'recovered-worker' });
    assert.equal(processed.length, 1);
    assert.equal(processed[0].status, 'SUCCEEDED');
    // Still NO duplicate Telegram alert after recovery!
    assert.equal(capturedTelegramMessages.length, 1);
  } finally {
    await new Promise((resolve) => app.server.close(resolve));
    await db.close();
  }

  // 11. Database Persistence Verification across full restart (reopen SQLite file)
  const reopenedDb = await new SqliteDatabase(dbPath).init({ enableMockProvider: true });
  try {
    const persistedUser = await reopenedDb.getUserByEmail('user@cinephile.in');
    assert.ok(persistedUser);
    const persistedTrackers = await reopenedDb.listTrackersByUser(persistedUser.id);
    assert.equal(persistedTrackers.length, 1);
    assert.equal(persistedTrackers[0].movie_title, 'Kalki 2898 AD: Part 2');
    const persistedNotifications = await reopenedDb.listNotificationsByUser(persistedUser.id);
    const tgNotifs = persistedNotifications.filter((n) => n.channel === 'telegram');
    assert.equal(tgNotifs.length, 1);
    const persistedHistory = await reopenedDb.listAvailabilityHistory(20);
    assert.ok(persistedHistory.length >= 4);
  } finally {
    await reopenedDb.close();
    fs.rmSync(path.dirname(dbPath), { recursive: true, force: true });
  }
});
