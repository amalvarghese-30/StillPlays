import fs from 'node:fs/promises';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { providerRegistry } from './providers/ProviderRegistry.js';
import { buildApp } from './app.js';
import { PushSubscriptionModel } from './modules/notifications/notification.models.js';
import { generateContextualUserNotification } from './modules/notifications/notification.service.js';
import { isWebPushConfigured } from './modules/notifications/push.service.js';
import { ActiveSession } from './models/AppActiveSession.js';

async function main() {
  await fs.mkdir(env.localMusicDir, { recursive: true });
  await fs.mkdir(env.artworkDir, { recursive: true });
  await fs.mkdir(env.backupDir, { recursive: true });

  await connectDatabase();
  await providerRegistry.ensureDefaultConfigs();

  const app = await buildApp();
  await app.listen({ port: env.port, host: env.host });
  app.log.info(`StillWorks Music listening on http://${env.host}:${env.port}`);

  // Background Web Push engagement scheduler for idle subscribers
  const pushJobTimer = setInterval(() => {
    if (!isWebPushConfigured()) return;
    void (async () => {
      try {
        const subs = await PushSubscriptionModel.find({ userId: { $exists: true, $ne: null } })
          .distinct('userId');
        const activeCutoff = new Date(Date.now() - 10 * 60 * 1000);
        for (const uid of subs) {
          const isOnline = await ActiveSession.exists({
            userId: String(uid),
            lastSeenAt: { $gte: activeCutoff },
          });
          if (!isOnline) {
            await generateContextualUserNotification(uid).catch(() => {});
          }
        }
      } catch {
        // non-fatal background push cycle
      }
    })();
  }, 30 * 60 * 1000);

  const shutdown = async (signal: string) => {
    clearInterval(pushJobTimer);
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
