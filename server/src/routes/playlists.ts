import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { Playlist } from '../models/Playlist.js';
import { PlaylistTrack } from '../models/PlaylistTrack.js';
import { TrackSnapshotSchema, trackSnapshotZodSchema } from '../models/TrackSnapshot.js';
import { importPlaylistFromUrl } from '../services/PlaylistImportService.js';
import { requireAuth, requireSignedInUser } from '../middleware/auth.js';

const createPlaylistSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(500).optional(),
  artwork: z.string().max(1000).optional(),
  tracks: z.array(trackSnapshotZodSchema).optional(),
});

const updatePlaylistSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  description: z.string().max(500).optional(),
  artwork: z.string().max(1000).optional(),
});

async function recalcPlaylistStats(playlistId: string): Promise<void> {
  const items = await PlaylistTrack.find({ playlistId }).sort({ position: 1 });
  const trackCount = items.length;
  const totalDuration = items.reduce((acc, item) => acc + (item.trackSnapshot?.duration || 0), 0);
  const firstArt = items.find((i) => i.trackSnapshot?.artwork)?.trackSnapshot.artwork;
  const pl = await Playlist.findById(playlistId);
  if (pl) {
    pl.trackCount = trackCount;
    pl.totalDuration = totalDuration;
    if (!pl.artwork && firstArt) pl.artwork = firstArt;
    await pl.save();
  }
}

export async function playlistRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/playlists', { preHandler: [requireAuth] }, async (request) => {
    const playlists = await Playlist.find({ userId: request.authUser!.userId })
      .sort({ updatedAt: -1 })
      .lean();
    return {
      playlists: playlists.map((p) => ({
        id: String(p._id),
        name: p.name,
        description: p.description,
        artwork: p.artwork,
        trackCount: p.trackCount,
        totalDuration: p.totalDuration,
        originType: p.originType || 'created',
        sourceProvider: p.sourceProvider,
        sourcePlaylistUrl: p.sourcePlaylistUrl,
        importedAt: p.importedAt,
        sourceTrackCount: p.sourceTrackCount,
        matchedTrackCount: p.matchedTrackCount,
        unmatchedTrackCount: p.unmatchedTrackCount,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      })),
    };
  });

  app.post('/api/playlists', { preHandler: [requireAuth] }, async (request, reply) => {
    const parsed = createPlaylistSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid playlist payload' });
    }
    const pl = await Playlist.create({
      userId: request.authUser!.userId,
      name: parsed.data.name.trim(),
      description: parsed.data.description?.trim() || '',
      artwork: parsed.data.artwork || parsed.data.tracks?.[0]?.artwork || '',
    });

    if (parsed.data.tracks && parsed.data.tracks.length > 0) {
      const docs = parsed.data.tracks.map((t, index) => ({
        playlistId: pl._id,
        position: index,
        provider: t.provider,
        providerTrackId: t.providerTrackId,
        trackSnapshot: t,
      }));
      await PlaylistTrack.insertMany(docs);
      await recalcPlaylistStats(String(pl._id));
    }

    const refreshed = await Playlist.findById(pl._id).lean();
    return {
      playlist: {
        id: String(pl._id),
        name: refreshed?.name || pl.name,
        description: refreshed?.description || '',
        artwork: refreshed?.artwork || '',
        trackCount: refreshed?.trackCount || 0,
        totalDuration: refreshed?.totalDuration || 0,
      },
    };
  });

  app.post(
    '/api/playlists/import',
    { preHandler: [requireSignedInUser] },
    async (request, reply) => {
      const schema = z.object({ url: z.string().min(4).max(2000) });
      const parsed = schema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Please provide a valid playlist URL' });
      }

      const rawInput = parsed.data.url.trim();
      const extractedMatch = rawInput.match(/https?:\/\/[^\s]+/i);
      const cleanUrl = extractedMatch
        ? extractedMatch[0]
        : rawInput.startsWith('http')
          ? rawInput
          : `https://${rawInput}`;

      try {
        const imported = await importPlaylistFromUrl(cleanUrl);
        const pl = await Playlist.create({
          userId: request.authUser!.userId,
          name: imported.name,
          description: imported.description,
          artwork: imported.artwork,
          originType: 'imported',
          sourceProvider: imported.platform,
          sourcePlaylistId: imported.sourcePlaylistId,
          sourcePlaylistUrl: imported.sourcePlaylistUrl,
          importedAt: new Date(),
          importStatus: imported.unmatchedTracks.length > 0 ? 'partial' : 'completed',
          sourceTrackCount: imported.sourceCount,
          matchedTrackCount: imported.tracks.length,
          unmatchedTrackCount: imported.unmatchedTracks.length,
        });

        if (imported.tracks.length > 0) {
          const docs = imported.tracks.map((t, index) => ({
            playlistId: pl._id,
            position: index,
            provider: t.provider,
            providerTrackId: t.providerTrackId,
            trackSnapshot: t,
          }));
          await PlaylistTrack.insertMany(docs);
          await recalcPlaylistStats(String(pl._id));
        }

        const refreshed = await Playlist.findById(pl._id).lean();
        return {
          playlist: {
            id: String(pl._id),
            name: refreshed?.name || pl.name,
            description: refreshed?.description || '',
            artwork: refreshed?.artwork || '',
            trackCount: refreshed?.trackCount || 0,
            totalDuration: refreshed?.totalDuration || 0,
            originType: refreshed?.originType || 'imported',
            sourceProvider: refreshed?.sourceProvider,
            sourcePlaylistUrl: refreshed?.sourcePlaylistUrl,
          },
          matchedCount: imported.tracks.length,
          sourceCount: imported.sourceCount,
          unmatchedCount: imported.unmatchedTracks.length,
          unmatchedTracks: imported.unmatchedTracks.slice(0, 20),
        };
      } catch (err) {
        return reply.status(400).send({
          error: err instanceof Error ? err.message : 'Failed to import playlist',
        });
      }
    }
  );

  app.get('/api/playlists/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const pl = await Playlist.findOne({ _id: id, userId: request.authUser!.userId }).lean();
    if (!pl) return reply.status(404).send({ error: 'Playlist not found' });

    const items = await PlaylistTrack.find({ playlistId: pl._id }).sort({ position: 1 }).lean();
    return {
      playlist: {
        id: String(pl._id),
        name: pl.name,
        description: pl.description,
        artwork: pl.artwork,
        trackCount: pl.trackCount,
        totalDuration: pl.totalDuration,
        originType: pl.originType || 'created',
        sourceProvider: pl.sourceProvider,
        sourcePlaylistUrl: pl.sourcePlaylistUrl,
        importedAt: pl.importedAt,
        sourceTrackCount: pl.sourceTrackCount,
        matchedTrackCount: pl.matchedTrackCount,
        unmatchedTrackCount: pl.unmatchedTrackCount,
        createdAt: pl.createdAt,
        updatedAt: pl.updatedAt,
      },
      tracks: items.map((i) => ({
        itemId: String(i._id),
        position: i.position,
        addedAt: i.addedAt,
        track: i.trackSnapshot,
      })),
    };
  });

  app.put('/api/playlists/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = updatePlaylistSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid update payload' });

    const pl = await Playlist.findOneAndUpdate(
      { _id: id, userId: request.authUser!.userId },
      { $set: parsed.data },
      { new: true }
    );
    if (!pl) return reply.status(404).send({ error: 'Playlist not found' });
    return {
      playlist: {
        id: String(pl._id),
        name: pl.name,
        description: pl.description,
        artwork: pl.artwork,
        trackCount: pl.trackCount,
        totalDuration: pl.totalDuration,
      },
    };
  });

  app.delete('/api/playlists/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const pl = await Playlist.findOneAndDelete({ _id: id, userId: request.authUser!.userId });
    if (!pl) return reply.status(404).send({ error: 'Playlist not found' });
    await PlaylistTrack.deleteMany({ playlistId: pl._id });
    return { ok: true };
  });

  app.post('/api/playlists/:id/tracks', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const pl = await Playlist.findOne({ _id: id, userId: request.authUser!.userId });
    if (!pl) return reply.status(404).send({ error: 'Playlist not found' });

    const bodySchema = z.object({ track: trackSnapshotZodSchema });
    const parsed = bodySchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid track payload' });

    const existing = await PlaylistTrack.findOne({
      playlistId: pl._id,
      provider: parsed.data.track.provider,
      providerTrackId: parsed.data.track.providerTrackId,
    });
    if (existing) {
      return reply.status(409).send({
        error: 'This song is already in the playlist.',
        duplicate: true,
      });
    }

    const last = await PlaylistTrack.findOne({ playlistId: pl._id }).sort({ position: -1 });
    const nextPos = last ? last.position + 1 : 0;

    const item = await PlaylistTrack.create({
      playlistId: pl._id,
      position: nextPos,
      provider: parsed.data.track.provider,
      providerTrackId: parsed.data.track.providerTrackId,
      trackSnapshot: parsed.data.track,
    });

    await recalcPlaylistStats(String(pl._id));
    return { itemId: String(item._id) };
  });

  app.delete(
    '/api/playlists/:id/tracks/:itemId',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id, itemId } = request.params as { id: string; itemId: string };
      const pl = await Playlist.findOne({ _id: id, userId: request.authUser!.userId });
      if (!pl) return reply.status(404).send({ error: 'Playlist not found' });

      await PlaylistTrack.deleteOne({ _id: itemId, playlistId: pl._id });
      const remaining = await PlaylistTrack.find({ playlistId: pl._id }).sort({ position: 1 });
      await Promise.all(
        remaining.map((doc, idx) =>
          PlaylistTrack.updateOne({ _id: doc._id }, { $set: { position: idx } })
        )
      );
      await recalcPlaylistStats(String(pl._id));
      return { ok: true };
    }
  );

  app.put('/api/playlists/:id/reorder', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const pl = await Playlist.findOne({ _id: id, userId: request.authUser!.userId });
    if (!pl) return reply.status(404).send({ error: 'Playlist not found' });

    const schema = z.object({ orderedItemIds: z.array(z.string()) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid reorder payload' });

    await Promise.all(
      parsed.data.orderedItemIds.map((itemId, idx) =>
        PlaylistTrack.updateOne({ _id: itemId, playlistId: pl._id }, { $set: { position: idx } })
      )
    );
    return { ok: true };
  });
}
