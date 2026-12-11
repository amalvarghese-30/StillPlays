import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { env } from './config/env.js';
import { getDatabaseHealth } from './config/db.js';
import { authRoutes } from './routes/auth.js';
import { searchRoutes } from './routes/search.js';
import { providerRoutes } from './routes/providers.js';
import { musicRoutes } from './routes/music.js';
import { discoveryRoutes } from './routes/discovery.js';
import { playlistRoutes } from './routes/playlists.js';
import { historyRoutes } from './routes/history.js';
import { downloadRoutes } from './routes/downloads.js';
import { streamRoutes } from './routes/stream.js';
import { adminRoutes } from './routes/admin.js';
import { playbackRoutes } from './routes/playback.js';
import { shareRoutes } from './routes/share.js';
import { ErrorLog } from './models/ErrorLog.js';
import { extractAuthUser } from './middleware/auth.js';

export async function buildApp() {
  const app = Fastify({
    logger: {
      level: env.isProd ? 'info' : 'debug',
    },
    trustProxy: true,
    bodyLimit: 10 * 1024 * 1024,
  });

  await app.register(cookie);

  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (
        origin === env.publicOrigin ||
        origin.startsWith('http://localhost:') ||
        origin.startsWith('http://127.0.0.1:')
      ) {
        return cb(null, true);
      }
      return cb(new Error('CORS not allowed'), false);
    },
    credentials: true,
  });

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'",
          'https://www.youtube.com',
          'https://s.ytimg.com',
        ],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: [
          "'self'",
          'data:',
          'blob:',
          'https://*.googleusercontent.com',
          'https://*.ggpht.com',
          'https://*.ytimg.com',
          'https://*.saavncdn.com',
        ],
        mediaSrc: ["'self'", 'blob:', 'data:', 'https://*.saavncdn.com'],
        frameSrc: ['https://www.youtube.com', 'https://www.youtube-nocookie.com'],
        connectSrc: [
          "'self'",
          env.publicOrigin,
          'https://*.saavncdn.com',
          'https://*.googleusercontent.com',
        ],
        workerSrc: ["'self'", 'blob:'],
      },
    },
    crossOriginEmbedderPolicy: false,
  });

  await app.register(rateLimit, {
    max: (request) => (extractAuthUser(request) ? 600 : 180),
    timeWindow: '1 minute',
    keyGenerator: (request) => extractAuthUser(request)?.userId || request.ip,
  });

  await app.register(multipart, {
    limits: {
      fileSize: env.maxUploadBytes,
      files: 20,
    },
  });

  app.get('/api/health', async () => {
    const db = getDatabaseHealth();
    return {
      status: db.connected ? 'ok' : 'degraded',
      service: 'stillworks-music',
      uptimeSeconds: Math.round(process.uptime()),
      database: db,
    };
  });

  await app.register(authRoutes);
  await app.register(searchRoutes);
  await app.register(providerRoutes);
  await app.register(musicRoutes);
  await app.register(discoveryRoutes);
  await app.register(playlistRoutes);
  await app.register(historyRoutes);
  await app.register(downloadRoutes);
  await app.register(streamRoutes);
  await app.register(adminRoutes);
  await app.register(playbackRoutes);
  await app.register(shareRoutes);

  app.get('/apk/download', async (_request, reply) => {
    const apkPath = path.resolve(env.projectRoot, 'storage', 'stillworks-play.apk');
    if (!fs.existsSync(apkPath)) {
      return reply.status(404).send({ error: 'APK build not found' });
    }
    const stat = fs.statSync(apkPath);
    const stream = fs.createReadStream(apkPath);
    return reply
      .header('Content-Type', 'application/vnd.android.package-archive')
      .header('Content-Disposition', 'attachment; filename="StillWorks-Play.apk"')
      .header('Content-Length', String(stat.size))
      .header('Cache-Control', 'no-cache')
      .send(stream);
  });

  app.setErrorHandler((err, request, reply) => {
    const statusCode = (err as { statusCode?: number }).statusCode || 500;
    const message = err instanceof Error ? err.message : 'Internal server error';
    request.log.error({ err }, 'Request failed');
    if (statusCode >= 500) {
      void ErrorLog.create({
        level: 'error',
        source: `api:${request.url}`,
        message,
      }).catch(() => {});
    }
    reply.status(statusCode).send({
      error: statusCode >= 500 && env.isProd ? 'Internal server error' : message,
    });
  });

  // Serve built frontend PWA if present
  if (fs.existsSync(env.clientDistDir)) {
    await app.register(fastifyStatic, {
      root: env.clientDistDir,
      prefix: '/',
      wildcard: false,
      setHeaders: (reply, filePath) => {
        const base = path.basename(filePath);
        if (base === 'sw.js' || base === 'manifest.webmanifest' || base === 'index.html') {
          reply.header('Cache-Control', 'no-cache, no-store, must-revalidate');
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          reply.header('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    });

    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith('/api/')) {
        return reply.status(404).send({ error: 'API endpoint not found' });
      }
      return reply.sendFile('index.html');
    });
  }

  return app;
}
