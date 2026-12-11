import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { buildPersonalizedHomeFeed } from '../services/RecommendationService.js';
import { getYtExploreSections } from '../providers/youtube/YouTubeMusicMetadata.js';
import { providerRegistry } from '../providers/ProviderRegistry.js';
import { RecommendationEvent } from '../models/RecommendationEvent.js';
import { UserTasteProfile } from '../models/UserTasteProfile.js';
import {
  applyEventToTasteProfile,
  createEmptyTasteProfile,
  type TasteProfileData,
} from '../services/TasteProfileRanker.js';

export async function discoveryRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/discovery/home', { preHandler: [requireAuth] }, async (request) => {
    return buildPersonalizedHomeFeed(request.authUser!.userId);
  });

  app.get('/api/discovery/explore', { preHandler: [requireAuth] }, async () => {
    const [ytExplore, jsTrending, localRecs] = await Promise.all([
      getYtExploreSections().catch(() => ({ sections: [], moods: [] })),
      providerRegistry.get('jiosaavn')?.getRecommendations().catch(() => []) ?? [],
      providerRegistry.get('local')?.getRecommendations().catch(() => []) ?? [],
    ]);
    return {
      sections: ytExplore.sections,
      moods: ytExplore.moods,
      trendingJioSaavn: jsTrending,
      localHighlights: localRecs,
    };
  });

  app.get('/api/discovery/radio', { preHandler: [requireAuth] }, async (request) => {
    const { seed = '', mode = 'daily' } = request.query as { seed?: string; mode?: string };
    const yt = providerRegistry.get('youtube');
    const js = providerRegistry.get('jiosaavn');

    if (seed && seed.includes(':')) {
      const [provider, id] = seed.split(':');
      if (provider === 'youtube' && yt) {
        const tracks = await yt.getRecommendations(id).catch(() => []);
        return { title: 'Track Radio', mode, tracks };
      }
      if (provider === 'jiosaavn' && js) {
        const tracks = await js.getRecommendations(id).catch(() => []);
        return { title: 'JioSaavn Radio', mode, tracks };
      }
    }

    const queryByMode: Record<string, string> = {
      daily: 'chill indie ambient hindi english mix',
      focus: 'deep focus instrumental lofi beats',
      evening: 'late night soul r&b acoustics',
      energy: 'upbeat electronic synthwave hits',
      bollywood: 'arijit singh romantic bollywood',
    };
    const q = seed || queryByMode[mode] || queryByMode.daily;
    const [ytTracks, jsTracks] = await Promise.all([
      yt?.searchSongs(q, 12).catch(() => []) ?? [],
      js?.searchSongs(q, 8).catch(() => []) ?? [],
    ]);
    return {
      title: seed ? `${seed} Radio` : `${mode.charAt(0).toUpperCase() + mode.slice(1)} Radio`,
      mode,
      tracks: [...ytTracks, ...jsTracks],
    };
  });

  app.post('/api/recommendations/events', { preHandler: [requireAuth] }, async (request, reply) => {
    const schema = z.object({
      eventType: z.enum([
        'track_started',
        'track_completed',
        'track_skipped_early',
        'track_skipped_late',
        'track_replayed',
        'track_liked',
        'track_unliked',
        'track_disliked',
        'artist_followed',
        'artist_blocked',
        'track_hidden_from_recommendations',
        'track_searched',
        'track_added_to_queue',
        'track_played_next',
        'track_added_to_playlist',
        'recommendation_shown',
        'recommendation_clicked',
      ]),
      trackId: z.string().max(160).optional(),
      artist: z.string().max(200).optional(),
      genre: z.string().max(80).optional(),
      language: z.string().max(40).optional(),
      completionRatio: z.number().min(0).max(1).optional(),
      mood: z.string().max(40).optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid recommendation event payload' });
    }

    const userId = request.authUser!.userId;
    await RecommendationEvent.create({ userId, ...parsed.data });

    const existing = await UserTasteProfile.findOne({ userId }).lean();
    const base: TasteProfileData = existing
      ? {
          artistAffinities: (existing.artistAffinities as Record<string, number>) || {},
          genreAffinities: (existing.genreAffinities as Record<string, number>) || {},
          languageAffinities: (existing.languageAffinities as Record<string, number>) || {},
          blockedArtists: existing.blockedArtists || [],
          hiddenTrackIds: existing.hiddenTrackIds || [],
          dislikedTrackIds: existing.dislikedTrackIds || [],
          preferredLanguages: existing.preferredLanguages || [],
          explorationWeight: existing.explorationWeight ?? 0.35,
          learningPaused: Boolean(existing.learningPaused),
        }
      : createEmptyTasteProfile();

    const updated = applyEventToTasteProfile(base, parsed.data);
    await UserTasteProfile.findOneAndUpdate(
      { userId },
      { $set: updated },
      { upsert: true, returnDocument: 'after' }
    );

    return { ok: true };
  });

  app.get('/api/recommendations/profile', { preHandler: [requireAuth] }, async (request) => {
    const doc = await UserTasteProfile.findOne({ userId: request.authUser!.userId }).lean();
    return {
      profile: doc || createEmptyTasteProfile(),
    };
  });

  app.put('/api/recommendations/profile', { preHandler: [requireAuth] }, async (request, reply) => {
    const schema = z.object({
      preferredLanguages: z.array(z.string().max(40)).max(12).optional(),
      explorationWeight: z.number().min(0).max(1).optional(),
      learningPaused: z.boolean().optional(),
      reset: z.boolean().optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid taste profile update' });
    }

    const userId = request.authUser!.userId;
    if (parsed.data.reset) {
      const fresh = createEmptyTasteProfile();
      await UserTasteProfile.findOneAndUpdate({ userId }, { $set: fresh }, { upsert: true });
      return { profile: fresh };
    }

    const update: Record<string, unknown> = {};
    if (parsed.data.preferredLanguages !== undefined) {
      update.preferredLanguages = parsed.data.preferredLanguages;
    }
    if (parsed.data.explorationWeight !== undefined) {
      update.explorationWeight = parsed.data.explorationWeight;
    }
    if (parsed.data.learningPaused !== undefined) {
      update.learningPaused = parsed.data.learningPaused;
    }

    const doc = await UserTasteProfile.findOneAndUpdate(
      { userId },
      { $set: update },
      { upsert: true, returnDocument: 'after' }
    ).lean();

    return { profile: doc };
  });
}
