import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env, hasTmdbCredentials } from './config/env.js';

async function start() {
  await connectDB();
  const app = createApp();

  const server = app.listen(env.PORT, () => {
    console.log(`[WATCHFLOW] API running on http://localhost:${env.PORT}`);
    if (!hasTmdbCredentials()) {
      console.warn(
        '[WATCHFLOW] Warning: TMDB_API_KEY / TMDB_READ_ACCESS_TOKEN not set. Configure in .env to enable live discovery.'
      );
    }
  });

  const shutdown = async () => {
    console.log('\n[WATCHFLOW] Shutting down gracefully...');
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('[WATCHFLOW] Fatal startup error:', err);
  process.exit(1);
});
