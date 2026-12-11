import type { FastifyInstance } from 'fastify';
import type { ProviderId } from '../models/Song.js';
import { SearchHistory } from '../models/SearchHistory.js';
import { deduplicateTracks, providerRegistry } from '../providers/ProviderRegistry.js';
import { requireAuth } from '../middleware/auth.js';

function parseProviderFilter(raw?: string): ProviderId[] {
  if (raw === 'youtube' || raw === 'jiosaavn' || raw === 'local') {
    return [raw];
  }
  return ['local', 'youtube', 'jiosaavn'];
}

export async function searchRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/search', { preHandler: [requireAuth] }, async (request) => {
    const queryObj = request.query as {
      q?: string;
      provider?: string;
      category?: string;
      limit?: string;
    };
    const q = (queryObj.q || '').trim();
    const providerParam = queryObj.provider || 'all';
    const category = (queryObj.category || 'all') as
      | 'all'
      | 'songs'
      | 'albums'
      | 'artists'
      | 'playlists';
    const limit = Math.min(Math.max(Number(queryObj.limit || 15), 1), 30);

    if (!q) {
      return { songs: [], albums: [], artists: [], playlists: [], errors: [] };
    }

    const ac = new AbortController();
    request.raw.on('close', () => ac.abort());

    const enabled = new Set(await providerRegistry.getEnabledProviderIds());
    const targetProviders = parseProviderFilter(providerParam).filter((p) => enabled.has(p));

    // Persist search history asynchronously
    void SearchHistory.create({
      userId: request.authUser!.userId,
      query: q,
      providerFilter: (['all', 'youtube', 'jiosaavn', 'local'].includes(providerParam)
        ? providerParam
        : 'all') as 'all' | 'youtube' | 'jiosaavn' | 'local',
      category,
    }).catch(() => {});

    const errors: Array<{ provider: ProviderId; message: string }> = [];

    const wantSongs = category === 'all' || category === 'songs';
    const wantAlbums = category === 'all' || category === 'albums';
    const wantArtists = category === 'all' || category === 'artists';
    const wantPlaylists = category === 'all' || category === 'playlists';

    const perProviderResults = await Promise.all(
      targetProviders.map(async (pid) => {
        const provider = providerRegistry.get(pid);
        if (!provider) return { songs: [], albums: [], artists: [], playlists: [] };
        try {
          const [songs, albums, artists, playlists] = await Promise.all([
            wantSongs ? provider.searchSongs(q, limit, ac.signal) : [],
            wantAlbums ? provider.searchAlbums(q, Math.min(limit, 10), ac.signal) : [],
            wantArtists ? provider.searchArtists(q, Math.min(limit, 8), ac.signal) : [],
            wantPlaylists ? provider.searchPlaylists(q, Math.min(limit, 8), ac.signal) : [],
          ]);
          return { songs, albums, artists, playlists };
        } catch (err) {
          if ((err as Error)?.name !== 'AbortError') {
            errors.push({
              provider: pid,
              message: err instanceof Error ? err.message : 'Search failed',
            });
          }
          return { songs: [], albums: [], artists: [], playlists: [] };
        }
      })
    );

    const songs = deduplicateTracks(perProviderResults.flatMap((r) => r.songs));

    return {
      songs,
      albums: perProviderResults.flatMap((r) => r.albums),
      artists: perProviderResults.flatMap((r) => r.artists),
      playlists: perProviderResults.flatMap((r) => r.playlists),
      errors,
    };
  });

  app.get('/api/search/songs', { preHandler: [requireAuth] }, async (request) => {
    const { q = '', provider = 'all', limit = '20' } = request.query as Record<string, string>;
    if (!q.trim()) return { results: [], errors: [] };
    const ac = new AbortController();
    request.raw.on('close', () => ac.abort());
    const enabled = new Set(await providerRegistry.getEnabledProviderIds());
    const targets = parseProviderFilter(provider).filter((p) => enabled.has(p));
    const errors: Array<{ provider: ProviderId; message: string }> = [];
    const chunks = await Promise.all(
      targets.map(async (pid) => {
        const p = providerRegistry.get(pid);
        if (!p) return [];
        try {
          return await p.searchSongs(q.trim(), Math.min(Number(limit) || 20, 30), ac.signal);
        } catch (err) {
          errors.push({ provider: pid, message: (err as Error).message });
          return [];
        }
      })
    );
    return { results: deduplicateTracks(chunks.flat()), errors };
  });

  app.get('/api/search/albums', { preHandler: [requireAuth] }, async (request) => {
    const { q = '', provider = 'all', limit = '15' } = request.query as Record<string, string>;
    if (!q.trim()) return { results: [], errors: [] };
    const enabled = new Set(await providerRegistry.getEnabledProviderIds());
    const targets = parseProviderFilter(provider).filter((p) => enabled.has(p));
    const chunks = await Promise.all(
      targets.map(async (pid) => {
        const p = providerRegistry.get(pid);
        return p ? p.searchAlbums(q.trim(), Math.min(Number(limit) || 15, 25)).catch(() => []) : [];
      })
    );
    return { results: chunks.flat() };
  });

  app.get('/api/search/artists', { preHandler: [requireAuth] }, async (request) => {
    const { q = '', provider = 'all', limit = '12' } = request.query as Record<string, string>;
    if (!q.trim()) return { results: [], errors: [] };
    const enabled = new Set(await providerRegistry.getEnabledProviderIds());
    const targets = parseProviderFilter(provider).filter((p) => enabled.has(p));
    const chunks = await Promise.all(
      targets.map(async (pid) => {
        const p = providerRegistry.get(pid);
        return p ? p.searchArtists(q.trim(), Math.min(Number(limit) || 12, 20)).catch(() => []) : [];
      })
    );
    return { results: chunks.flat() };
  });

  app.get('/api/search/playlists', { preHandler: [requireAuth] }, async (request) => {
    const { q = '', provider = 'all', limit = '12' } = request.query as Record<string, string>;
    if (!q.trim()) return { results: [], errors: [] };
    const enabled = new Set(await providerRegistry.getEnabledProviderIds());
    const targets = parseProviderFilter(provider).filter((p) => enabled.has(p));
    const chunks = await Promise.all(
      targets.map(async (pid) => {
        const p = providerRegistry.get(pid);
        return p
          ? p.searchPlaylists(q.trim(), Math.min(Number(limit) || 12, 20)).catch(() => [])
          : [];
      })
    );
    return { results: chunks.flat() };
  });

  app.get('/api/search/suggestions', { preHandler: [requireAuth] }, async (request) => {
    const { q = '' } = request.query as { q?: string };
    if (!q.trim()) return { suggestions: [] };
    const enabled = new Set(await providerRegistry.getEnabledProviderIds());
    const tasks: Promise<string[]>[] = [];
    if (enabled.has('youtube')) {
      const yt = providerRegistry.get('youtube');
      if (yt?.getSearchSuggestions) tasks.push(yt.getSearchSuggestions(q).catch(() => []));
    }
    if (enabled.has('jiosaavn')) {
      const js = providerRegistry.get('jiosaavn');
      if (js?.getSearchSuggestions) tasks.push(js.getSearchSuggestions(q).catch(() => []));
    }
    const all = (await Promise.all(tasks)).flat();
    return { suggestions: Array.from(new Set(all)).slice(0, 8) };
  });

  app.get('/api/search/history', { preHandler: [requireAuth] }, async (request) => {
    const docs = await SearchHistory.find({ userId: request.authUser!.userId })
      .sort({ searchedAt: -1 })
      .limit(20);
    const seen = new Set<string>();
    const items = [];
    for (const d of docs) {
      const key = d.query.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        items.push({ id: String(d._id), query: d.query, searchedAt: d.searchedAt });
      }
    }
    return { history: items.slice(0, 10) };
  });

  app.delete('/api/search/history', { preHandler: [requireAuth] }, async (request) => {
    await SearchHistory.deleteMany({ userId: request.authUser!.userId });
    return { ok: true };
  });

  app.delete('/api/search/history/:id', { preHandler: [requireAuth] }, async (request) => {
    const { id } = request.params as { id: string };
    await SearchHistory.deleteOne({ _id: id, userId: request.authUser!.userId }).catch(() => {});
    return { ok: true };
  });
}
