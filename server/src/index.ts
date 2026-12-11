import fs from 'node:fs/promises';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { providerRegistry } from './providers/ProviderRegistry.js';
import { buildApp } from './app.js';

async function main() {
  await fs.mkdir(env.localMusicDir, { recursive: true });
  await fs.mkdir(env.artworkDir, { recursive: true });
  await fs.mkdir(env.backupDir, { recursive: true });

  await connectDatabase();
  await providerRegistry.ensureDefaultConfigs();

  const app = await buildApp();
  await app.listen({ port: env.port, host: env.host });
  app.log.info(`StillWorks Music listening on http://${env.host}:${env.port}`);

  const shutdown = async (signal: string) => {
    app.log.info(`Received ${signal}, shutting down cleanly...`);
    await app.close();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
