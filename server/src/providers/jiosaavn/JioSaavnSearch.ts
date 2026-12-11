import type { TrackDTO } from '../../models/TrackSnapshot.js';
import type { AlbumSummary, ArtistSummary, PlaylistSummary } from '../ProviderInterface.js';
import { providerCache } from '../../services/CacheService.js';
import { decodeHtml, fetchJioSaavn, upgradeSaavnArtwork } from './JioSaavnClient.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapSaavnSong(item: any): TrackDTO | null {
  const id = item?.id;
  if (!id || typeof id !== 'string') return null;

  const title = decodeHtml(item?.song || item?.title || 'Unknown Title');
  const more = item?.more_info || {};
  const artist =
    decodeHtml(
      item?.primary_artists ||
        item?.singers ||
        more?.artistMap?.primary_artists?.map((a: { name?: string }) => a.name).join(', ') ||
        item?.subtitle ||
        'Unknown Artist'
    ) || 'Unknown Artist';
  const artistId =
    String(item?.primary_artists_id || '').split(',')[0]?.trim() ||
    more?.artistMap?.primary_artists?.[0]?.id ||
    undefined;
  const album = decodeHtml(item?.album || more?.album || 'Single');
  const albumId = item?.albumid || more?.album_id || undefined;
  const duration = Number(item?.duration || more?.duration || 0);
  const yearVal = Number(item?.year || 0);

  return {
    id: `jiosaavn:${id}`,
    provider: 'jiosaavn',
    providerTrackId: id,
    title,
    artist,
    artistId: artistId || undefined,
    album,
    albumId: albumId || undefined,
    artwork: upgradeSaavnArtwork(item?.image),
    duration: Number.isFinite(duration) ? duration : 0,
    genre: item?.language ? decodeHtml(item.language) : undefined,
    releaseYear: Number.isFinite(yearVal) && yearVal > 1900 ? yearVal : undefined,
    playbackType: 'native-audio',
    playbackAvailability: 'full',
    downloadAvailability: 'unavailable',
    lyricsAvailability: item?.has_lyrics === 'true' || item?.has_lyrics === true || more?.has_lyrics === 'true',
    audioQuality: 'Studio AAC',
  };
}

export async function searchSaavnSongs(
  query: string,
  limit = 20,
  signal?: AbortSignal
): Promise<TrackDTO[]> {
  const cacheKey = `js:songs:${query.toLowerCase()}:${limit}`;
  const cached = providerCache.get<TrackDTO[]>(cacheKey);
  if (cached) return cached;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await fetchJioSaavn<any>(
    { __call: 'search.getResults', q: query, p: 1, n: limit },
    signal
  );
  const list = Array.isArray(data?.results) ? data.results : [];
  const tracks = list.map(mapSaavnSong).filter((t: TrackDTO | null): t is TrackDTO => t !== null);
  providerCache.set(cacheKey, tracks, 1000 * 60 * 5);
  return tracks;
}

export async function searchSaavnAlbums(
  query: string,
  limit = 15,
  signal?: AbortSignal
): Promise<AlbumSummary[]> {
  const cacheKey = `js:albums:${query.toLowerCase()}:${limit}`;
  const cached = providerCache.get<AlbumSummary[]>(cacheKey);
  if (cached) return cached;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await fetchJioSaavn<any>(
    { __call: 'search.getAlbumResults', q: query, p: 1, n: limit },
    signal
  );
  const list = Array.isArray(data?.results) ? data.results : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const albums: AlbumSummary[] = list
    .map((item: any): AlbumSummary | null => {
      const id = item?.albumid || item?.id;
      if (!id) return null;
      const year = Number(item?.year || 0);
      return {
        id: `jiosaavn:${id}`,
        provider: 'jiosaavn',
        providerAlbumId: String(id),
        title: decodeHtml(item?.title || item?.album || 'Album'),
        artist: decodeHtml(item?.primary_artists || item?.music || item?.subtitle || 'Various Artists'),
        artwork: upgradeSaavnArtwork(item?.image),
        releaseYear: Number.isFinite(year) && year > 1900 ? year : undefined,
        externalUrl: item?.perma_url,
      };
    })
    .filter((a: AlbumSummary | null): a is AlbumSummary => a !== null);

  providerCache.set(cacheKey, albums, 1000 * 60 * 5);
  return albums;
}

export async function searchSaavnArtists(
  query: string,
  limit = 12,
  signal?: AbortSignal
): Promise<ArtistSummary[]> {
  const cacheKey = `js:artists:${query.toLowerCase()}:${limit}`;
  const cached = providerCache.get<ArtistSummary[]>(cacheKey);
  if (cached) return cached;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await fetchJioSaavn<any>(
    { __call: 'search.getArtistResults', q: query, p: 1, n: limit },
    signal
  );
  const list = Array.isArray(data?.results) ? data.results : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const artists: ArtistSummary[] = list
    .map((item: any): ArtistSummary | null => {
      const id = item?.id;
      if (!id) return null;
      return {
        id: `jiosaavn:${id}`,
        provider: 'jiosaavn',
        providerArtistId: String(id),
        name: decodeHtml(item?.name || item?.title || 'Artist'),
        artwork: upgradeSaavnArtwork(item?.image),
        followersText: item?.ctr ? `${Number(item.ctr).toLocaleString()} fans` : undefined,
        externalUrl: item?.perma_url,
      };
    })
    .filter((a: ArtistSummary | null): a is ArtistSummary => a !== null);

  providerCache.set(cacheKey, artists, 1000 * 60 * 5);
  return artists;
}

export async function searchSaavnPlaylists(
  query: string,
  limit = 12,
  signal?: AbortSignal
): Promise<PlaylistSummary[]> {
  const cacheKey = `js:playlists:${query.toLowerCase()}:${limit}`;
  const cached = providerCache.get<PlaylistSummary[]>(cacheKey);
  if (cached) return cached;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await fetchJioSaavn<any>(
    { __call: 'search.getPlaylistResults', q: query, p: 1, n: limit },
    signal
  );
  const list = Array.isArray(data?.results) ? data.results : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const playlists: PlaylistSummary[] = list
    .map((item: any): PlaylistSummary | null => {
      const id = item?.listid || item?.id;
      if (!id) return null;
      return {
        id: `jiosaavn:${id}`,
        provider: 'jiosaavn',
        providerPlaylistId: String(id),
        title: decodeHtml(item?.listname || item?.title || 'Playlist'),
        author: decodeHtml(item?.firstname || item?.subtitle || 'JioSaavn'),
        artwork: upgradeSaavnArtwork(item?.image),
        trackCount: item?.count ? Number(item.count) : undefined,
        externalUrl: item?.perma_url,
      };
    })
    .filter((p: PlaylistSummary | null): p is PlaylistSummary => p !== null);

  providerCache.set(cacheKey, playlists, 1000 * 60 * 5);
  return playlists;
}

export async function getSaavnSuggestions(query: string, signal?: AbortSignal): Promise<string[]> {
  if (!query.trim()) return [];
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = await fetchJioSaavn<any>({ __call: 'autocomplete.get', query }, signal);
    const songs = Array.isArray(data?.songs?.data) ? data.songs.data : [];
    return songs
      .map((s: { title?: string }) => decodeHtml(s?.title))
      .filter(Boolean)
      .slice(0, 6);
  } catch {
    return [];
  }
}
