import type { TrackDTO } from '../../models/TrackSnapshot.js';
import type { AlbumSummary, ArtistSummary, PlaylistSummary } from '../ProviderInterface.js';
import { providerCache } from '../../services/CacheService.js';
import { extractText, upscaleYtArtwork, withYouTubeTimeout } from './YouTubeMusicClient.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapYtTrackItem(item: any): TrackDTO | null {
  const id = item?.id || item?.video_id || item?.endpoint?.payload?.videoId;
  if (!id || typeof id !== 'string') return null;

  const title = extractText(item?.title) || extractText(item?.name) || 'Unknown Title';
  const artistsList = Array.isArray(item?.artists)
    ? item.artists
    : Array.isArray(item?.authors)
      ? item.authors
      : [];
  const artist =
    artistsList.map((a: { name?: string }) => a?.name).filter(Boolean).join(', ') ||
    extractText(item?.author) ||
    extractText(item?.subtitle) ||
    'Unknown Artist';
  const artistId = artistsList[0]?.channel_id || artistsList[0]?.endpoint?.payload?.browseId;
  const album = extractText(item?.album?.name || item?.album) || 'Single';
  const albumId = item?.album?.id || item?.album?.endpoint?.payload?.browseId;
  const duration = Number(item?.duration?.seconds || 0);
  const artwork = upscaleYtArtwork(item?.thumbnail || item?.thumbnails);

  return {
    id: `youtube:${id}`,
    provider: 'youtube',
    providerTrackId: id,
    title,
    artist,
    artistId: typeof artistId === 'string' ? artistId : undefined,
    album,
    albumId: typeof albumId === 'string' ? albumId : undefined,
    artwork,
    duration,
    playbackType: 'youtube-embed',
    playbackAvailability: 'embed',
    downloadAvailability: 'unavailable',
    lyricsAvailability: true,
    audioQuality: 'Studio Stream',
  };
}

function getShelfItems(res: unknown): unknown[] {
  const r = res as Record<string, unknown>;
  for (const key of ['songs', 'albums', 'artists', 'playlists', 'videos']) {
    const shelf = r?.[key] as { contents?: unknown[] } | undefined;
    if (Array.isArray(shelf?.contents)) return shelf.contents;
  }
  if (Array.isArray(r?.contents)) {
    const items: unknown[] = [];
    for (const section of r.contents as Array<{ contents?: unknown[] }>) {
      if (Array.isArray(section?.contents)) items.push(...section.contents);
    }
    return items;
  }
  return [];
}

export async function searchYtSongs(
  query: string,
  limit = 20,
  signal?: AbortSignal
): Promise<TrackDTO[]> {
  const cacheKey = `yt:songs:${query.toLowerCase()}:${limit}`;
  const cached = providerCache.get<TrackDTO[]>(cacheKey);
  if (cached) return cached;

  const tracks = await withYouTubeTimeout(async (yt) => {
    const res = await yt.music.search(query, { type: 'song' });
    const raw = getShelfItems(res);
    return raw.map(mapYtTrackItem).filter((t): t is TrackDTO => t !== null).slice(0, limit);
  }, signal);

  providerCache.set(cacheKey, tracks, 1000 * 60 * 5);
  return tracks;
}

export async function searchYtAlbums(
  query: string,
  limit = 15,
  signal?: AbortSignal
): Promise<AlbumSummary[]> {
  const cacheKey = `yt:albums:${query.toLowerCase()}:${limit}`;
  const cached = providerCache.get<AlbumSummary[]>(cacheKey);
  if (cached) return cached;

  const albums = await withYouTubeTimeout(async (yt) => {
    const res = await yt.music.search(query, { type: 'album' });
    const raw = getShelfItems(res);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return raw
      .map((item: any): AlbumSummary | null => {
        const id = item?.id || item?.endpoint?.payload?.browseId;
        if (!id) return null;
        const artists = Array.isArray(item?.artists) ? item.artists : item?.author ? [item.author] : [];
        return {
          id: `youtube:${id}`,
          provider: 'youtube',
          providerAlbumId: id,
          title: extractText(item?.title) || extractText(item?.name) || 'Unknown Album',
          artist:
            artists.map((a: { name?: string }) => a?.name).filter(Boolean).join(', ') ||
            extractText(item?.subtitle) ||
            'Various Artists',
          artistId: artists[0]?.channel_id,
          artwork: upscaleYtArtwork(item?.thumbnail || item?.thumbnails),
          releaseYear: item?.year ? Number(item.year) || undefined : undefined,
          externalUrl: `https://music.youtube.com/browse/${id}`,
        };
      })
      .filter((a): a is AlbumSummary => a !== null)
      .slice(0, limit);
  }, signal);

  providerCache.set(cacheKey, albums, 1000 * 60 * 5);
  return albums;
}

export async function searchYtArtists(
  query: string,
  limit = 12,
  signal?: AbortSignal
): Promise<ArtistSummary[]> {
  const cacheKey = `yt:artists:${query.toLowerCase()}:${limit}`;
  const cached = providerCache.get<ArtistSummary[]>(cacheKey);
  if (cached) return cached;

  const artists = await withYouTubeTimeout(async (yt) => {
    const res = await yt.music.search(query, { type: 'artist' });
    const raw = getShelfItems(res);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return raw
      .map((item: any): ArtistSummary | null => {
        const id = item?.id || item?.endpoint?.payload?.browseId;
        if (!id) return null;
        return {
          id: `youtube:${id}`,
          provider: 'youtube',
          providerArtistId: id,
          name: extractText(item?.name) || extractText(item?.title) || 'Unknown Artist',
          artwork: upscaleYtArtwork(item?.thumbnail || item?.thumbnails),
          followersText: extractText(item?.subscribers) || extractText(item?.subtitle) || undefined,
          externalUrl: `https://music.youtube.com/channel/${id}`,
        };
      })
      .filter((a): a is ArtistSummary => a !== null)
      .slice(0, limit);
  }, signal);

  providerCache.set(cacheKey, artists, 1000 * 60 * 5);
  return artists;
}

export async function searchYtPlaylists(
  query: string,
  limit = 12,
  signal?: AbortSignal
): Promise<PlaylistSummary[]> {
  const cacheKey = `yt:playlists:${query.toLowerCase()}:${limit}`;
  const cached = providerCache.get<PlaylistSummary[]>(cacheKey);
  if (cached) return cached;

  const playlists = await withYouTubeTimeout(async (yt) => {
    const res = await yt.music.search(query, { type: 'playlist' });
    const raw = getShelfItems(res);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return raw
      .map((item: any): PlaylistSummary | null => {
        const id = item?.id || item?.endpoint?.payload?.browseId;
        if (!id) return null;
        return {
          id: `youtube:${id}`,
          provider: 'youtube',
          providerPlaylistId: id,
          title: extractText(item?.title) || extractText(item?.name) || 'Untitled Playlist',
          author: extractText(item?.author) || extractText(item?.subtitle) || 'YouTube Music',
          artwork: upscaleYtArtwork(item?.thumbnail || item?.thumbnails),
          trackCount: item?.item_count ? Number(item.item_count) : undefined,
          externalUrl: `https://music.youtube.com/playlist?list=${String(id).replace(/^VL/, '')}`,
        };
      })
      .filter((p): p is PlaylistSummary => p !== null)
      .slice(0, limit);
  }, signal);

  providerCache.set(cacheKey, playlists, 1000 * 60 * 5);
  return playlists;
}

export async function getYtSuggestions(query: string, signal?: AbortSignal): Promise<string[]> {
  if (!query.trim()) return [];
  const cacheKey = `yt:sug:${query.toLowerCase()}`;
  const cached = providerCache.get<string[]>(cacheKey);
  if (cached) return cached;

  const list = await withYouTubeTimeout(async (yt) => {
    const sections = await yt.music.getSearchSuggestions(query);
    const results: string[] = [];
    for (const sec of sections || []) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const item of (sec as any).contents || []) {
        const text = extractText(item?.suggestion);
        if (text) results.push(text);
      }
    }
    return results.slice(0, 8);
  }, signal);

  providerCache.set(cacheKey, list, 1000 * 60 * 3);
  return list;
}
