import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { Song, type ProviderId } from '../models/Song.js';
import { Album } from '../models/Album.js';
import { Artist } from '../models/Artist.js';
import { providerRegistry } from '../providers/ProviderRegistry.js';
import { mapLocalSongToDTO, parseLrc } from '../providers/local/LocalMusicProvider.js';
import { requireAuth } from '../middleware/auth.js';
import { trackSnapshotZodSchema } from '../models/TrackSnapshot.js';
import type {
  DownloadAvailability,
  PlaybackAvailability,
  PlaybackType,
} from '../models/Song.js';

export function parseCompositeId(rawId: string): { provider: ProviderId; itemId: string } | null {
  const decoded = decodeURIComponent(rawId);
  const idx = decoded.indexOf(':');
  if (idx === -1) return null;
  const provider = decoded.slice(0, idx) as ProviderId;
  const itemId = decoded.slice(idx + 1);
  if (!['youtube', 'jiosaavn', 'local'].includes(provider) || !itemId) return null;
  return { provider, itemId };
}

export async function musicRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/songs', { preHandler: [requireAuth] }, async (request) => {
    const { filter = 'all', q = '' } = request.query as { filter?: string; q?: string };
    const userId = request.authUser!.userId;

    if (filter === 'liked') {
      const docs = await Song.find({ likedBy: userId }).sort({ updatedAt: -1 }).limit(200);
      return {
        songs: docs.map((d) => ({
          id: `${d.provider}:${d.providerTrackId}`,
          provider: d.provider,
          providerTrackId: d.providerTrackId,
          title: d.title,
          artist: d.artist,
          artistId: d.artistId,
          album: d.album,
          albumId: d.albumId,
          artwork: d.artwork,
          duration: d.duration,
          genre: d.genre,
          releaseYear: d.releaseYear,
          playbackType: d.playbackType,
          playbackAvailability: d.playbackAvailability,
          downloadAvailability: d.downloadAvailability,
          lyricsAvailability: d.lyricsAvailability,
          externalUrl: d.externalUrl,
          liked: true,
        })),
      };
    }

    const query: Record<string, unknown> = { provider: 'local' };
    if (q.trim()) {
      query.$or = [
        { title: { $regex: q.trim(), $options: 'i' } },
        { artist: { $regex: q.trim(), $options: 'i' } },
        { album: { $regex: q.trim(), $options: 'i' } },
      ];
    }
    const docs = await Song.find(query).sort({ createdAt: -1 }).limit(300);
    return { songs: docs.map((d) => mapLocalSongToDTO(d, userId)) };
  });

  app.get('/api/songs/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = parseCompositeId(id);
    if (!parsed) return reply.status(400).send({ error: 'Invalid song id format' });

    const provider = providerRegistry.get(parsed.provider);
    if (!provider) return reply.status(404).send({ error: 'Provider not found' });

    const song = await provider.getSongDetails(parsed.itemId);
    if (!song) return reply.status(404).send({ error: 'Song not found' });

    const savedDoc = await Song.findOne({
      provider: parsed.provider,
      providerTrackId: parsed.itemId,
    });
    const liked = savedDoc
      ? savedDoc.likedBy.some((u) => String(u) === request.authUser!.userId)
      : false;

    return { song: { ...song, liked } };
  });

  app.post('/api/songs/:id/like', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = parseCompositeId(id);
    if (!parsed) return reply.status(400).send({ error: 'Invalid song id' });
    const userId = request.authUser!.userId;

    const body = (request.body || {}) as { track?: Record<string, unknown> };
    let doc = await Song.findOne({ provider: parsed.provider, providerTrackId: parsed.itemId });
    if (!doc) {
      const details =
        (body.track as unknown as Record<string, unknown> | undefined) ||
        (await providerRegistry.get(parsed.provider)?.getSongDetails(parsed.itemId));
      if (!details) return reply.status(404).send({ error: 'Track metadata not found' });
      doc = await Song.create({
        provider: parsed.provider,
        providerTrackId: parsed.itemId,
        title: String(details.title || 'Unknown'),
        artist: String(details.artist || 'Unknown Artist'),
        artistId: details.artistId ? String(details.artistId) : undefined,
        album: String(details.album || 'Single'),
        albumId: details.albumId ? String(details.albumId) : undefined,
        artwork: String(details.artwork || ''),
        duration: Number(details.duration || 0),
        genre: details.genre ? String(details.genre) : undefined,
        releaseYear: details.releaseYear ? Number(details.releaseYear) : undefined,
        playbackType: ((details.playbackType as string) || 'external-only') as PlaybackType,
        playbackAvailability: ((details.playbackAvailability as string) ||
          'external-only') as PlaybackAvailability,
        downloadAvailability: ((details.downloadAvailability as string) ||
          'unavailable') as DownloadAvailability,
        lyricsAvailability: Boolean(details.lyricsAvailability),
        externalUrl: details.externalUrl ? String(details.externalUrl) : undefined,
        likedBy: [userId],
      });
    } else {
      await Song.updateOne({ _id: doc._id }, { $addToSet: { likedBy: userId } });
    }
    return { liked: true };
  });

  app.delete('/api/songs/:id/like', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = parseCompositeId(id);
    if (!parsed) return reply.status(400).send({ error: 'Invalid song id' });
    await Song.updateOne(
      { provider: parsed.provider, providerTrackId: parsed.itemId },
      { $pull: { likedBy: request.authUser!.userId } }
    );
    return { liked: false };
  });

  app.get('/api/songs/:id/fallback', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const query = request.query as { title?: string; artist?: string; exclude?: string };
    const title = (query.title || '').trim();
    const artist = (query.artist || '').split(',')[0].trim();
    const excludeId = (query.exclude || '').trim();
    if (!title) return reply.status(400).send({ error: 'Missing title' });

    const ytProvider = providerRegistry.get('youtube');
    if (ytProvider) {
      const q = `${title} ${artist} audio`.trim();
      const candidates = await ytProvider.searchSongs(q, 5).catch(() => []);
      const alt = candidates.find(
        (c) => c.providerTrackId && c.providerTrackId !== excludeId && c.id !== id
      );
      if (alt) {
        return { found: true, track: alt };
      }
    }

    const saavnProvider = providerRegistry.get('jiosaavn');
    if (saavnProvider) {
      const candidates = await saavnProvider.searchSongs(`${title} ${artist}`.trim(), 3).catch(() => []);
      const alt = candidates.find((c) => c.playbackAvailability === 'full');
      if (alt) {
        return { found: true, track: alt };
      }
    }

    return { found: false };
  });

  app.get('/api/songs/:id/lyrics', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const query = request.query as { title?: string; artist?: string; duration?: string };
    const parsed = parseCompositeId(id);
    if (!parsed) return reply.status(400).send({ error: 'Invalid song id' });

    // Check custom or embedded lyrics stored in MongoDB first
    const doc = await Song.findOne({
      provider: parsed.provider,
      providerTrackId: parsed.itemId,
    });
    if (doc?.customLyrics) {
      const lrcLines = parseLrc(doc.customLyrics);
      if (lrcLines.length > 0) {
        return {
          available: true,
          synced: true,
          source: 'custom',
          lines: lrcLines,
          plainText: lrcLines.map((l) => l.text).join('\n'),
        };
      }
      return {
        available: true,
        synced: false,
        source: 'custom',
        plainText: doc.customLyrics,
      };
    }

    const provider = providerRegistry.get(parsed.provider);
    const primaryResult = provider
      ? await provider.getLyrics(parsed.itemId)
      : { available: false, synced: false, source: parsed.provider };

    if (primaryResult.synced) {
      return primaryResult;
    }

    // Attempt free lrclib.net lookup for time-synced LRC lyrics
    const trackTitle = (query.title || doc?.title || '').replace(/\s*\([^)]*\)|\s*\[[^\]]*\]/g, '').trim();
    const artistName = (query.artist || doc?.artist || '').split(',')[0].trim();
    if (trackTitle && artistName) {
      try {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 2500);
        const lrcUrl = new URL('https://lrclib.net/api/get');
        lrcUrl.searchParams.set('track_name', trackTitle);
        lrcUrl.searchParams.set('artist_name', artistName);
        if (query.duration && Number(query.duration) > 0) {
          lrcUrl.searchParams.set('duration', String(Math.round(Number(query.duration))));
        }
        const resp = await fetch(lrcUrl.toString(), {
          headers: { 'User-Agent': 'StillWorksPlay/1.2 (https://play.stillworks.in)' },
          signal: ac.signal,
        });
        clearTimeout(timer);
        if (resp.ok) {
          const data = (await resp.json()) as { syncedLyrics?: string; plainLyrics?: string };
          if (data.syncedLyrics) {
            const lrcLines = parseLrc(data.syncedLyrics);
            if (lrcLines.length > 0) {
              return {
                available: true,
                synced: true,
                source: 'lrclib',
                lines: lrcLines,
                plainText: lrcLines.map((l) => l.text).join('\n'),
                attribution: 'Synced Lyrics',
              };
            }
          }
          if (!primaryResult.available && data.plainLyrics) {
            return {
              available: true,
              synced: false,
              source: 'lrclib',
              plainText: data.plainLyrics,
              attribution: 'Lyrics',
            };
          }
        }
      } catch {
        // fall through to primaryResult
      }
    }

    return primaryResult;
  });

  app.put('/api/songs/:id/lyrics', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = parseCompositeId(id);
    if (!parsed) return reply.status(400).send({ error: 'Invalid song id' });

    const bodySchema = z.object({
      lyrics: z.string().max(100_000),
      track: z.any().optional(),
    });
    const body = bodySchema.safeParse(request.body);
    if (!body.success) return reply.status(400).send({ error: 'Invalid lyrics payload' });

    const existing = await Song.findOne({
      provider: parsed.provider,
      providerTrackId: parsed.itemId,
    });
    if (existing) {
      existing.customLyrics = body.data.lyrics;
      existing.lyricsAvailability = Boolean(body.data.lyrics.trim());
      await existing.save();
    } else if (body.data.track) {
      const snap = trackSnapshotZodSchema.safeParse(body.data.track);
      if (snap.success) {
        await Song.create({
          ...snap.data,
          customLyrics: body.data.lyrics,
          lyricsAvailability: Boolean(body.data.lyrics.trim()),
        });
      }
    }
    return { ok: true };
  });

  app.get(
    '/api/songs/:id/recommendations',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = parseCompositeId(id);
      if (!parsed) return reply.status(400).send({ error: 'Invalid song id' });
      const provider = providerRegistry.get(parsed.provider);
      if (!provider) return { tracks: [] };
      const tracks = await provider.getRecommendations(parsed.itemId).catch(() => []);
      return { tracks };
    }
  );

  app.get('/api/albums', { preHandler: [requireAuth] }, async (request) => {
    const userId = request.authUser!.userId;
    const saved = await Album.find({ savedBy: userId }).sort({ updatedAt: -1 }).lean();
    const localAlbums = (await providerRegistry.get('local')?.searchAlbums('', 50)) || [];
    return {
      saved: saved.map((a) => ({
        id: `${a.provider}:${a.providerAlbumId}`,
        provider: a.provider,
        providerAlbumId: a.providerAlbumId,
        title: a.title,
        artist: a.artist,
        artwork: a.artwork,
        releaseYear: a.releaseYear,
        trackCount: a.trackCount,
        externalUrl: a.externalUrl,
      })),
      local: localAlbums,
    };
  });

  app.get('/api/albums/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = parseCompositeId(id);
    if (!parsed) return reply.status(400).send({ error: 'Invalid album id' });
    const provider = providerRegistry.get(parsed.provider);
    if (!provider) return reply.status(404).send({ error: 'Provider not found' });
    const album = await provider.getAlbumDetails(parsed.itemId);
    if (!album) return reply.status(404).send({ error: 'Album not found' });
    const savedDoc = await Album.findOne({
      provider: parsed.provider,
      providerAlbumId: parsed.itemId,
      savedBy: request.authUser!.userId,
    });
    return { album: { ...album, saved: Boolean(savedDoc) } };
  });

  app.post('/api/albums/:id/save', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = parseCompositeId(id);
    if (!parsed) return reply.status(400).send({ error: 'Invalid album id' });
    const userId = request.authUser!.userId;
    const details = await providerRegistry.get(parsed.provider)?.getAlbumDetails(parsed.itemId);
    if (!details) return reply.status(404).send({ error: 'Album not found' });
    await Album.updateOne(
      { provider: parsed.provider, providerAlbumId: parsed.itemId },
      {
        $set: {
          title: details.title,
          artist: details.artist,
          artistId: details.artistId,
          artwork: details.artwork,
          releaseYear: details.releaseYear,
          trackCount: details.tracks.length,
          externalUrl: details.externalUrl,
        },
        $addToSet: { savedBy: userId },
      },
      { upsert: true }
    );
    return { saved: true };
  });

  app.delete('/api/albums/:id/save', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = parseCompositeId(id);
    if (!parsed) return reply.status(400).send({ error: 'Invalid album id' });
    await Album.updateOne(
      { provider: parsed.provider, providerAlbumId: parsed.itemId },
      { $pull: { savedBy: request.authUser!.userId } }
    );
    return { saved: false };
  });

  app.get('/api/artists', { preHandler: [requireAuth] }, async (request) => {
    const userId = request.authUser!.userId;
    const saved = await Artist.find({ savedBy: userId }).sort({ updatedAt: -1 }).lean();
    const localArtists = (await providerRegistry.get('local')?.searchArtists('', 50)) || [];
    return {
      saved: saved.map((a) => ({
        id: `${a.provider}:${a.providerArtistId}`,
        provider: a.provider,
        providerArtistId: a.providerArtistId,
        name: a.name,
        artwork: a.artwork,
        followersText: a.followersText,
        externalUrl: a.externalUrl,
      })),
      local: localArtists,
    };
  });

  app.get('/api/artists/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = parseCompositeId(id);
    if (!parsed) return reply.status(400).send({ error: 'Invalid artist id' });
    const provider = providerRegistry.get(parsed.provider);
    if (!provider) return reply.status(404).send({ error: 'Provider not found' });
    const artist = await provider.getArtistDetails(parsed.itemId);
    if (!artist) return reply.status(404).send({ error: 'Artist not found' });
    const savedDoc = await Artist.findOne({
      provider: parsed.provider,
      providerArtistId: parsed.itemId,
      savedBy: request.authUser!.userId,
    });
    return { artist: { ...artist, saved: Boolean(savedDoc) } };
  });

  app.post('/api/artists/:id/save', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = parseCompositeId(id);
    if (!parsed) return reply.status(400).send({ error: 'Invalid artist id' });
    const details = await providerRegistry.get(parsed.provider)?.getArtistDetails(parsed.itemId);
    if (!details) return reply.status(404).send({ error: 'Artist not found' });
    await Artist.updateOne(
      { provider: parsed.provider, providerArtistId: parsed.itemId },
      {
        $set: {
          name: details.name,
          artwork: details.artwork,
          bio: details.bio,
          followersText: details.followersText,
          externalUrl: details.externalUrl,
        },
        $addToSet: { savedBy: request.authUser!.userId },
      },
      { upsert: true }
    );
    return { saved: true };
  });

  app.delete('/api/artists/:id/save', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = parseCompositeId(id);
    if (!parsed) return reply.status(400).send({ error: 'Invalid artist id' });
    await Artist.updateOne(
      { provider: parsed.provider, providerAlbumId: parsed.itemId },
      { $pull: { savedBy: request.authUser!.userId } }
    );
    await Artist.updateOne(
      { provider: parsed.provider, providerArtistId: parsed.itemId },
      { $pull: { savedBy: request.authUser!.userId } }
    );
    return { saved: false };
  });

  app.get('/api/external-playlists/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = parseCompositeId(id);
    if (!parsed) return reply.status(400).send({ error: 'Invalid playlist id' });
    const provider = providerRegistry.get(parsed.provider);
    if (!provider) return reply.status(404).send({ error: 'Provider not found' });
    const playlist = await provider.getPlaylistDetails(parsed.itemId);
    if (!playlist) return reply.status(404).send({ error: 'Playlist not found' });
    return { playlist };
  });
}
