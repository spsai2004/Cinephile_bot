import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SqliteDatabase } from './db/sqliteAdapter.mjs';
import { createApiServer } from './createApp.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../../..');

const PORT = Number(process.env.API_PORT || 3001);
const HOST = process.env.API_HOST || '127.0.0.1';
const DB_PATH = process.env.SQLITE_DB_PATH || path.join(ROOT_DIR, 'data/cinephile.db');
const ENABLE_MOCK_PROVIDER = process.env.ENABLE_MOCK_PROVIDER === 'true';

async function main() {
  const db = await new SqliteDatabase(DB_PATH).init({ enableMockProvider: ENABLE_MOCK_PROVIDER });
  const { server } = createApiServer({ db, enableMockProvider: ENABLE_MOCK_PROVIDER });

  server.listen(PORT, HOST, () => {
    console.log(
      JSON.stringify({
        level: 'info',
        event: 'api_server_started',
        url: `http://${HOST}:${PORT}`,
        db_path: DB_PATH,
        demo_mode: ENABLE_MOCK_PROVIDER,
        timezone: 'Asia/Kolkata',
      })
    );
  });

  const shutdown = async () => {
    server.close();
    await db.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('API server startup failed:', err);
  process.exit(1);
});
