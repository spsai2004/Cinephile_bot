import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SqliteDatabase } from '../../api/src/db/sqliteAdapter.mjs';
import { MonitoringOrchestrator } from '../../../packages/core/src/monitoringOrchestrator.mjs';
import {
  BookMyShowProvider,
  DistrictProvider,
  MockProvider,
} from '../../../packages/core/src/providers/index.mjs';
import { TelegramService } from '../../../packages/core/src/telegramService.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../../..');

const WORKER_ID = process.env.WORKER_ID || 'worker-hyd-01';
const POLL_TICK_MS = Number(process.env.WORKER_POLL_TICK_MS || 15000);
const ENABLE_MOCK_PROVIDER = process.env.ENABLE_MOCK_PROVIDER === 'true';
const DB_PATH = process.env.SQLITE_DB_PATH || path.join(ROOT_DIR, 'data/cinephile.db');

async function startWorker() {
  const db = await new SqliteDatabase(DB_PATH).init({ enableMockProvider: ENABLE_MOCK_PROVIDER });

  const providers = new Map([
    [
      'bookmyshow',
      new BookMyShowProvider({
        enabled: process.env.BOOKMYSHOW_ENABLED === 'true',
        apiBaseUrl: process.env.BOOKMYSHOW_API_BASE_URL || '',
        apiKey: process.env.BOOKMYSHOW_API_KEY || '',
        rateLimitRpm: Number(process.env.BOOKMYSHOW_RATE_LIMIT_RPM || 10),
      }),
    ],
    [
      'district',
      new DistrictProvider({
        enabled: process.env.DISTRICT_ENABLED === 'true',
        mcpEndpoint: process.env.DISTRICT_MCP_ENDPOINT || '',
        mcpToken: process.env.DISTRICT_MCP_TOKEN || '',
        rateLimitRpm: Number(process.env.DISTRICT_RATE_LIMIT_RPM || 10),
      }),
    ],
    ['mock', new MockProvider({ enabled: ENABLE_MOCK_PROVIDER })],
  ]);

  const telegramService = new TelegramService({
    botToken: process.env.TELEGRAM_BOT_TOKEN || '',
    appBaseUrl: process.env.VITE_API_BASE_URL || 'http://localhost:3001',
  });

  const orchestrator = new MonitoringOrchestrator({ db, providers, telegramService });

  // Recover any jobs left in RUNNING state from a previous crash/restart
  const recovered = await db.recoverStuckJobs();
  console.log(
    JSON.stringify({
      level: 'info',
      event: 'worker_started',
      worker_id: WORKER_ID,
      timezone: 'Asia/Kolkata',
      mock_provider_enabled: ENABLE_MOCK_PROVIDER,
      recovered_jobs: recovered,
      poll_tick_ms: POLL_TICK_MS,
    })
  );

  async function runTick() {
    try {
      // Enqueue due active trackers
      const activeTrackers = await db.listAllActiveTrackers();
      const nowIso = new Date().toISOString();
      for (const tracker of activeTrackers) {
        if (!tracker.next_check_at || tracker.next_check_at <= nowIso) {
          await db.enqueueMonitoringJob({ trackingRequestId: tracker.id });
        }
      }

      const results = await orchestrator.processDueJobs({
        workerId: WORKER_ID,
        backoffBaseMs: Number(process.env.WORKER_BACKOFF_BASE_MS || 5000),
      });

      if (results.length > 0) {
        console.log(
          JSON.stringify({
            level: 'info',
            event: 'worker_tick_completed',
            worker_id: WORKER_ID,
            jobs_processed: results.length,
          })
        );
      }
    } catch (err) {
      console.error(
        JSON.stringify({
          level: 'error',
          event: 'worker_tick_error',
          worker_id: WORKER_ID,
          error: err.message,
        })
      );
    }
  }

  await runTick();
  const timer = setInterval(runTick, POLL_TICK_MS);

  const shutdown = async () => {
    clearInterval(timer);
    await db.recordWorkerHeartbeat({ workerId: WORKER_ID, status: 'STOPPED', activeJobs: 0 });
    await db.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startWorker().catch((err) => {
  console.error('Worker fatal error:', err);
  process.exit(1);
});
