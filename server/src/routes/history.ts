import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ListeningHistory } from '../models/ListeningHistory.js';
import { UserPreferences } from '../models/UserPreferences.js';
import { User } from '../models/User.js';
import { ActiveSession } from '../models/AppActiveSession.js';
import { Song } from '../models/Song.js';
import { trackSnapshotZodSchema } from '../models/TrackSnapshot.js';
import { extractAuthUser, requireAuth } from '../middleware/auth.js';
import { providerCache } from '../services/CacheService.js';

export async function historyRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/history', { preHandler: [requireAuth] }, async (request) => {
    const { limit = '50' } = request.query as { limit?: string };
    const docs = await ListeningHistory.find({ userId: request.authUser!.userId })
      .sort({ playedAt: -1 })
      .limit(Math.min(Number(limit) || 50, 200))
      .lean();
    return {
      history: docs.map((d) => ({
        id: String(d._id),
        playedAt: d.playedAt,
        durationListened: d.durationListened,
        completed: d.completed,
        track: d.trackSnapshot,
      })),
    };
  });

  app.post('/api/history', { preHandler: [requireAuth] }, async (request, reply) => {
    const schema = z.object({
      track: trackSnapshotZodSchema,
      durationListened: z.number().min(0).default(0),
      completed: z.boolean().default(false),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid history payload' });

    const { track, durationListened, completed } = parsed.data;
    const entry = await ListeningHistory.create({
      userId: request.authUser!.userId,
      provider: track.provider,
      providerTrackId: track.providerTrackId,
      trackSnapshot: track,
      durationListened,
      completed,
    });

    await Song.updateOne(
      { provider: track.provider, providerTrackId: track.providerTrackId },
      { $inc: { playCount: 1 } }
    ).catch(() => {});

    return { id: String(entry._id) };
  });

  app.post('/api/analytics/heartbeat', { preHandler: [requireAuth] }, async (request, reply) => {
    const schema = z.object({
      sessionKey: z.string().min(4).max(120),
      isPlaying: z.boolean().default(false),
      deltaSeconds: z.number().min(0).max(60).default(0),
      track: trackSnapshotZodSchema.optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid heartbeat' });

    const { sessionKey, isPlaying, deltaSeconds, track } = parsed.data;
    const signedIn = extractAuthUser(request);
    const effectiveUserId = request.authUser!.userId;

    let displayName = 'Guest Listener';
    let email: string | undefined;
    let avatar: string | undefined;
    let isGuest = true;

    if (signedIn) {
      const cacheKey = `hb:user:${signedIn.userId}`;
      let cachedUser = providerCache.get<{
        displayName: string;
        email?: string;
        avatar?: string;
      }>(cacheKey);

      if (!cachedUser) {
        const userDoc = await User.findById(signedIn.userId)
          .select('displayName username email avatar')
          .lean();
        if (userDoc) {
          cachedUser = {
            displayName: userDoc.displayName || userDoc.username,
            email: userDoc.email,
            avatar: userDoc.avatar,
          };
          providerCache.set(cacheKey, cachedUser, 300_000);
        }
      }

      if (cachedUser) {
        displayName = cachedUser.displayName;
        email = cachedUser.email;
        avatar = cachedUser.avatar;
        isGuest = false;
        const activeKey = `hb:active:${signedIn.userId}`;
        if (!providerCache.get<boolean>(activeKey)) {
          providerCache.set(activeKey, true, 60_000);
          void User.updateOne({ _id: signedIn.userId }, { $set: { lastActiveAt: new Date() } }).catch(
            () => {}
          );
        }
      }
    }

    const dbTasks: Array<Promise<unknown>> = [
      ActiveSession.updateOne(
        { sessionKey },
        {
          $set: {
            sessionKey,
            userId: effectiveUserId,
            displayName,
            email,
            avatar,
            isGuest,
            currentTrack: track,
            isPlaying,
            lastSeenAt: new Date(),
          },
        },
        { upsert: true }
      ),
    ];

    if (isPlaying && deltaSeconds > 0 && track) {
      const recentCutoff = new Date(Date.now() - 30 * 60 * 1000);
      dbTasks.push(
        ListeningHistory.findOneAndUpdate(
          {
            userId: effectiveUserId,
            provider: track.provider,
            providerTrackId: track.providerTrackId,
            playedAt: { $gte: recentCutoff },
          },
          { $inc: { durationListened: Math.round(deltaSeconds) } },
          { sort: { playedAt: -1 } }
        ).then((updated) => {
          if (!updated) {
            return ListeningHistory.create({
              userId: effectiveUserId,
              provider: track.provider,
              providerTrackId: track.providerTrackId,
              trackSnapshot: track,
              durationListened: Math.round(deltaSeconds),
              completed: false,
            });
          }
        })
      );
    }

    await Promise.all(dbTasks);

    return { ok: true };
  });

  app.delete('/api/history', { preHandler: [requireAuth] }, async (request) => {
    await ListeningHistory.deleteMany({ userId: request.authUser!.userId });
    return { ok: true };
  });

  app.get('/api/preferences', { preHandler: [requireAuth] }, async (request) => {
    const prefs = await UserPreferences.findOne({ userId: request.authUser!.userId }).lean();
    if (!prefs) {
      const created = await UserPreferences.create({ userId: request.authUser!.userId });
      return { preferences: created.toObject() };
    }
    return { preferences: prefs };
  });

  app.put('/api/preferences', { preHandler: [requireAuth] }, async (request) => {
    const body = (request.body || {}) as Record<string, unknown>;
    const allowedTop = [
      'theme',
      'accentColor',
      'backgroundIntensity',
      'backgroundBlur',
      'visualizerStyle',
      'visualizerEnabled',
      'reducedMotion',
      'compactPlayer',
      'artworkSize',
      'defaultLandingPage',
      'defaultProviderFilter',
      'audioSettings',
      'lastSession',
    ];
    const update: Record<string, unknown> = {};
    for (const key of allowedTop) {
      if (key in body) update[key] = body[key];
    }

    const prefs = await UserPreferences.findOneAndUpdate(
      { userId: request.authUser!.userId },
      { $set: update },
      { upsert: true, new: true }
    ).lean();
    return { preferences: prefs };
  });
}
