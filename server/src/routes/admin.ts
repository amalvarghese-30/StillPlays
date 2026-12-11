import fs from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pipeline } from 'node:stream/promises';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getDatabaseHealth } from '../config/db.js';
import { Song, type ProviderId } from '../models/Song.js';
import { User } from '../models/User.js';
import { ActiveSession } from '../models/AppActiveSession.js';
import { AppSetting } from '../models/AppSetting.js';
import { Playlist } from '../models/Playlist.js';
import { ListeningHistory } from '../models/ListeningHistory.js';
import { getGoogleSsoConfig } from './auth.js';
import { LibraryScan } from '../models/LibraryScan.js';
import { ProviderConfiguration } from '../models/ProviderConfiguration.js';
import { ErrorLog } from '../models/ErrorLog.js';
import { DownloadMetadata } from '../models/DownloadMetadata.js';
import { providerRegistry } from '../providers/ProviderRegistry.js';
import {
  ALLOWED_AUDIO_EXTS,
  indexSingleLocalFile,
  startLibraryScan,
} from '../services/LocalLibraryScanner.js';
import { createDatabaseBackup, listBackups } from '../services/BackupService.js';
import { requireAdmin } from '../middleware/auth.js';
import { parseCompositeId } from './music.js';

async function getDirectoryBytes(dir: string): Promise<number> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    let total = 0;
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) total += await getDirectoryBytes(full);
      else if (entry.isFile()) {
        const s = await fs.stat(full);
        total += s.size;
      }
    }
    return total;
  } catch {
    return 0;
  }
}

export async function adminRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/admin/overview', { preHandler: [requireAdmin] }, async () => {
    const [
      localSongsCount,
      likedSongsCount,
      playlistsCount,
      historyCount,
      downloadsCount,
      providers,
      latestScan,
      recentErrors,
      localMusicBytes,
      artworkBytes,
      topPlayed,
      liveUsers,
      totalUsers,
      durationAgg,
      perUserStats,
      topArtistsAgg,
      topGenresAgg,
    ] = await Promise.all([
      Song.countDocuments({ provider: 'local' }),
      Song.countDocuments({ 'likedBy.0': { $exists: true } }),
      Playlist.countDocuments(),
      ListeningHistory.countDocuments(),
      DownloadMetadata.countDocuments({ status: 'completed' }),
      ProviderConfiguration.find().sort({ priority: 1 }).lean(),
      LibraryScan.findOne().sort({ startedAt: -1 }).lean(),
      ErrorLog.find().sort({ createdAt: -1 }).limit(30).lean(),
      getDirectoryBytes(env.localMusicDir),
      getDirectoryBytes(env.artworkDir),
      ListeningHistory.aggregate([
        { $group: { _id: '$trackSnapshot.id', plays: { $sum: 1 }, totalSeconds: { $sum: '$durationListened' }, track: { $first: '$trackSnapshot' } } },
        { $sort: { plays: -1 } },
        { $limit: 10 },
      ]).catch(() => []),
      ActiveSession.find({ lastSeenAt: { $gte: new Date(Date.now() - 60_000) } })
        .sort({ lastSeenAt: -1 })
        .lean(),
      User.countDocuments(),
      ListeningHistory.aggregate([
        { $group: { _id: null, totalSeconds: { $sum: '$durationListened' } } },
      ]).catch(() => []),
      ListeningHistory.aggregate([
        {
          $group: {
            _id: '$userId',
            plays: { $sum: 1 },
            totalSeconds: { $sum: '$durationListened' },
            artists: { $push: '$trackSnapshot.artist' },
            genres: { $push: '$trackSnapshot.genre' },
            lastPlayedAt: { $max: '$playedAt' },
          },
        },
        { $sort: { totalSeconds: -1, plays: -1 } },
        { $limit: 25 },
      ]).catch(() => []),
      ListeningHistory.aggregate([
        {
          $group: {
            _id: '$trackSnapshot.artist',
            plays: { $sum: 1 },
            totalSeconds: { $sum: '$durationListened' },
          },
        },
        { $sort: { plays: -1 } },
        { $limit: 10 },
      ]).catch(() => []),
      ListeningHistory.aggregate([
        { $match: { 'trackSnapshot.genre': { $exists: true, $ne: '' } } },
        {
          $group: {
            _id: '$trackSnapshot.genre',
            plays: { $sum: 1 },
            totalSeconds: { $sum: '$durationListened' },
          },
        },
        { $sort: { plays: -1 } },
        { $limit: 10 },
      ]).catch(() => []),
    ]);

    const usersList = await User.find().select('-passwordHash').lean();
    const userMap = new Map(usersList.map((u) => [String(u._id), u]));

    const userAnalytics = perUserStats.map((stat) => {
      const u = userMap.get(String(stat._id));
      const artistCounts = new Map<string, number>();
      for (const a of (stat.artists || []) as string[]) {
        if (!a) continue;
        const primary = a.split(',')[0].trim();
        artistCounts.set(primary, (artistCounts.get(primary) || 0) + 1);
      }
      const genreCounts = new Map<string, number>();
      for (const g of (stat.genres || []) as string[]) {
        if (!g) continue;
        genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
      }
      const topArtists = Array.from(artistCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([name]) => name);
      const topGenres = Array.from(genreCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([name]) => name);

      return {
        userId: String(stat._id),
        displayName: u?.displayName || u?.username || 'Workspace User',
        email: u?.email || '',
        avatar: u?.avatar,
        plays: stat.plays || 0,
        totalDurationSeconds: stat.totalSeconds || 0,
        topArtists,
        topGenres,
        lastPlayedAt: stat.lastPlayedAt,
      };
    });

    return {
      server: {
        uptimeSeconds: Math.round(process.uptime()),
        nodeVersion: process.version,
        memoryMB: Math.round(process.memoryUsage().rss / 1024 / 1024),
        loadAvg: os.loadavg(),
        database: getDatabaseHealth(),
      },
      storage: {
        localMusicBytes,
        artworkBytes,
        totalBytes: localMusicBytes + artworkBytes,
      },
      analytics: {
        totalUsers,
        liveUsersCount: liveUsers.length,
        totalListeningSeconds: durationAgg[0]?.totalSeconds || 0,
        localSongsCount,
        likedSongsCount,
        playlistsCount,
        historyCount,
        downloadsCount,
        topPlayed,
        liveUsers,
        userAnalytics,
        topInterests: {
          artists: topArtistsAgg.map((a) => ({
            name: a._id,
            plays: a.plays,
            totalSeconds: a.totalSeconds,
          })),
          genres: topGenresAgg.map((g) => ({
            name: g._id,
            plays: g.plays,
            totalSeconds: g.totalSeconds,
          })),
        },
      },
      providers,
      latestScan,
      recentErrors,
    };
  });

  app.get('/api/admin/sso', { preHandler: [requireAdmin] }, async () => {
    const cfg = await getGoogleSsoConfig();
    return {
      googleClientId: cfg.clientId,
      hasSecret: Boolean(cfg.clientSecret),
      callbackUrl: `${env.publicOrigin}/api/auth/google/callback`,
    };
  });

  app.put('/api/admin/sso', { preHandler: [requireAdmin] }, async (request, reply) => {
    const schema = z.object({
      googleClientId: z.string().max(300),
      googleClientSecret: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid SSO settings' });

    const existing = await getGoogleSsoConfig();
    await AppSetting.findOneAndUpdate(
      { key: 'google_sso' },
      {
        $set: {
          key: 'google_sso',
          value: {
            clientId: parsed.data.googleClientId.trim(),
            clientSecret: parsed.data.googleClientSecret?.trim() || existing.clientSecret,
          },
        },
      },
      { upsert: true }
    );
    return { ok: true };
  });

  app.put('/api/admin/providers/:id', { preHandler: [requireAdmin] }, async (request, reply) => {
    const { id } = request.params as { id: ProviderId };
    const schema = z.object({
      enabled: z.boolean().optional(),
      priority: z.number().min(1).max(10).optional(),
      timeoutMs: z.number().min(2000).max(30000).optional(),
      rateLimitPerMin: z.number().min(10).max(1000).optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid provider settings' });

    const doc = await ProviderConfiguration.findOneAndUpdate(
      { providerId: id },
      { $set: parsed.data },
      { new: true }
    );
    if (!doc) return reply.status(404).send({ error: 'Provider configuration not found' });
    return { provider: doc };
  });

  app.post('/api/admin/providers/:id/test', { preHandler: [requireAdmin] }, async (request, reply) => {
    const { id } = request.params as { id: ProviderId };
    const provider = providerRegistry.get(id);
    if (!provider) return reply.status(404).send({ error: 'Unknown provider' });
    const health = await provider.checkHealth();
    await ProviderConfiguration.updateOne(
      { providerId: id },
      {
        $set: {
          lastHealthCheckAt: new Date(),
          lastHealthStatus: health.status,
          circuitState: health.circuitState,
          lastError: health.message,
        },
      }
    );
    return { health };
  });

  app.post('/api/admin/upload', { preHandler: [requireAdmin] }, async (request, reply) => {
    await fs.mkdir(env.localMusicDir, { recursive: true });
    const parts = request.parts();
    const uploaded: Array<{ filename: string; status: string }> = [];

    for await (const part of parts) {
      if (part.type !== 'file') continue;
      const originalName = path.basename(part.filename || 'track.mp3');
      const ext = path.extname(originalName).toLowerCase();
      if (!ALLOWED_AUDIO_EXTS.has(ext)) {
        part.file.resume();
        return reply.status(400).send({
          error: `Unsupported audio format "${ext}". Allowed: ${Array.from(ALLOWED_AUDIO_EXTS).join(', ')}`,
        });
      }
      const safeBase = path
        .basename(originalName, ext)
        .replace(/[^a-zA-Z0-9._ -]/g, '_')
        .slice(0, 120);
      const finalName = `${safeBase}${ext}`;
      const destPath = path.resolve(env.localMusicDir, finalName);
      if (!destPath.startsWith(env.localMusicDir + path.sep)) {
        part.file.resume();
        return reply.status(403).send({ error: 'Invalid upload destination' });
      }
      await pipeline(part.file, createWriteStream(destPath));
      const status = await indexSingleLocalFile(finalName);
      uploaded.push({ filename: finalName, status });
    }

    if (uploaded.length === 0) {
      return reply.status(400).send({ error: 'No audio files received' });
    }
    return { uploaded };
  });

  app.post('/api/admin/scan', { preHandler: [requireAdmin] }, async () => {
    return startLibraryScan();
  });

  app.get('/api/admin/scan/status', { preHandler: [requireAdmin] }, async () => {
    const scan = await LibraryScan.findOne().sort({ startedAt: -1 }).lean();
    return { scan };
  });

  app.put('/api/admin/songs/:id', { preHandler: [requireAdmin] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = parseCompositeId(id);
    if (!parsed || parsed.provider !== 'local') {
      return reply.status(400).send({ error: 'Only local library songs can be edited' });
    }

    const schema = z.object({
      title: z.string().min(1).max(200).optional(),
      artist: z.string().min(1).max(200).optional(),
      album: z.string().min(1).max(200).optional(),
      genre: z.string().max(100).optional(),
      releaseYear: z.number().min(1900).max(2100).optional(),
      customLyrics: z.string().max(100_000).optional(),
    });
    const body = schema.safeParse(request.body);
    if (!body.success) return reply.status(400).send({ error: 'Invalid metadata update' });

    const doc = await Song.findOne({ provider: 'local', providerTrackId: parsed.itemId });
    if (!doc) return reply.status(404).send({ error: 'Local track not found' });

    Object.assign(doc, body.data);
    if (body.data.customLyrics !== undefined) {
      doc.lyricsAvailability = Boolean(body.data.customLyrics.trim() || doc.embeddedLyrics);
    }
    await doc.save();
    return { ok: true };
  });

  app.delete('/api/admin/songs/:id', { preHandler: [requireAdmin] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = parseCompositeId(id);
    if (!parsed || parsed.provider !== 'local') {
      return reply.status(400).send({ error: 'Only local library tracks can be deleted' });
    }
    const doc = await Song.findOne({ provider: 'local', providerTrackId: parsed.itemId }).select(
      '+localFileName'
    );
    if (!doc) return reply.status(404).send({ error: 'Track not found' });

    if (doc.localFileName) {
      const filePath = path.resolve(env.localMusicDir, doc.localFileName);
      if (filePath.startsWith(env.localMusicDir + path.sep)) {
        await fs.unlink(filePath).catch(() => {});
      }
    }
    await Song.deleteOne({ _id: doc._id });
    return { ok: true };
  });

  app.get('/api/admin/backups', { preHandler: [requireAdmin] }, async () => {
    const backups = await listBackups();
    return { backups };
  });

  app.post('/api/admin/backups', { preHandler: [requireAdmin] }, async () => {
    const backup = await createDatabaseBackup();
    return { backup };
  });
}
