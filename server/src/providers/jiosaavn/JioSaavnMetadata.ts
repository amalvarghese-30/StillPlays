import type { TrackDTO } from '../../models/TrackSnapshot.js';
import type {
  AlbumDetails,
  AlbumSummary,
  ArtistDetails,
  ArtistSummary,
  LyricsResult,
  PlaylistDetails,
} from '../ProviderInterface.js';
import { providerCache } from '../../services/CacheService.js';
import { decodeHtml, fetchJioSaavn, upgradeSaavnArtwork } from './JioSaavnClient.js';
import { mapSaavnSong } from './JioSaavnSearch.js';

export async function getSaavnSongRaw(
  songId: string,
  signal?: AbortSignal
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<any | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await fetchJioSaavn<any>({ __call: 'song.getDetails', pids: songId }, signal);
  const raw = Array.isArray(data?.songs) ? data.songs[0] : data?.[songId];
  return raw || null;
}

export async function getSaavnSongDetails(
  songId: string,
  signal?: AbortSignal
): Promise<TrackDTO | null> {
  const cacheKey = `js:song:${songId}`;
  const cached = providerCache.get<TrackDTO>(cacheKey);
  if (cached) return cached;

  const raw = await getSaavnSongRaw(songId, signal);
  const mapped = raw ? mapSaavnSong(raw) : null;
  if (mapped) providerCache.set(cacheKey, mapped, 1000 * 60 * 15);
  return mapped;
}

export async function getSaavnAlbumDetails(
  albumId: string,
  signal?: AbortSignal
): Promise<AlbumDetails | null> {
  const cacheKey = `js:album:${albumId}`;
  const cached = providerCache.get<AlbumDetails>(cacheKey);
  if (cached) return cached;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await fetchJioSaavn<any>({ __call: 'content.getAlbumDetails', albumid: albumId }, signal);
  if (!data?.albumid && !data?.title) return null;

  const tracks = (Array.isArray(data.songs) ? data.songs : [])
    .map(mapSaavnSong)
    .filter((t: TrackDTO | null): t is TrackDTO => t !== null);

  const year = Number(data?.year || 0);
  const details: AlbumDetails = {
    id: `jiosaavn:${albumId}`,
    provider: 'jiosaavn',
    providerAlbumId: albumId,
    title: decodeHtml(data?.title || data?.name || 'Album'),
    artist: decodeHtml(data?.primary_artists || 'Various Artists'),
    artwork: upgradeSaavnArtwork(data?.image),
    releaseYear: Number.isFinite(year) && year > 1900 ? year : undefined,
    trackCount: tracks.length,
    externalUrl: data?.perma_url,
    tracks,
  };

  providerCache.set(cacheKey, details, 1000 * 60 * 15);
  return details;
}

export async function getSaavnArtistDetails(
  artistId: string,
  signal?: AbortSignal
): Promise<ArtistDetails | null> {
  const cacheKey = `js:artist:${artistId}`;
  const cached = providerCache.get<ArtistDetails>(cacheKey);
  if (cached) return cached;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await fetchJioSaavn<any>(
    { __call: 'artist.getArtistPageDetails', artistId },
    signal
  );
  if (!data?.artistId && !data?.name) return null;

  const topTracks = (Array.isArray(data.topSongs) ? data.topSongs : [])
    .map(mapSaavnSong)
    .filter((t: TrackDTO | null): t is TrackDTO => t !== null)
    .slice(0, 15);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const albums: AlbumSummary[] = (Array.isArray(data.topAlbums) ? data.topAlbums : []).map((a: any) => ({
    id: `jiosaavn:${a.albumid || a.id}`,
    provider: 'jiosaavn',
    providerAlbumId: String(a.albumid || a.id),
    title: decodeHtml(a.title || a.name || 'Album'),
    artist: decodeHtml(data.name || ''),
    artistId,
    artwork: upgradeSaavnArtwork(a.image),
    releaseYear: a.year ? Number(a.year) || undefined : undefined,
    externalUrl: a.perma_url,
  }));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const similarArtists: ArtistSummary[] = (Array.isArray(data.similarArtists) ? data.similarArtists : []).map(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (s: any) => ({
      id: `jiosaavn:${s.id}`,
      provider: 'jiosaavn',
      providerArtistId: String(s.id),
      name: decodeHtml(s.name || 'Artist'),
      artwork: upgradeSaavnArtwork(s.image_url || s.image),
      externalUrl: s.perma_url,
    })
  );

  let bioText = '';
  if (typeof data.bio === 'string') {
    try {
      const parsed = JSON.parse(data.bio) as Array<{ text?: string }>;
      bioText = parsed.map((p) => p.text).filter(Boolean).join('\n\n');
    } catch {
      bioText = decodeHtml(data.bio);
    }
  }

  const details: ArtistDetails = {
    id: `jiosaavn:${artistId}`,
    provider: 'jiosaavn',
    providerArtistId: artistId,
    name: decodeHtml(data.name || 'Artist'),
    artwork: upgradeSaavnArtwork(data.image),
    followersText: data.follower_count ? `${Number(data.follower_count).toLocaleString()} followers` : undefined,
    bio: bioText || undefined,
    externalUrl: data?.urls?.overview,
    topTracks,
    albums,
    similarArtists,
  };

  providerCache.set(cacheKey, details, 1000 * 60 * 15);
  return details;
}

export async function getSaavnPlaylistDetails(
  playlistId: string,
  signal?: AbortSignal
): Promise<PlaylistDetails | null> {
  const cacheKey = `js:playlist:${playlistId}`;
  const cached = providerCache.get<PlaylistDetails>(cacheKey);
  if (cached) return cached;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await fetchJioSaavn<any>({ __call: 'playlist.getDetails', listid: playlistId }, signal);
  if (!data?.listid && !data?.listname) return null;

  const tracks = (Array.isArray(data.songs) ? data.songs : [])
    .map(mapSaavnSong)
    .filter((t: TrackDTO | null): t is TrackDTO => t !== null);

  const details: PlaylistDetails = {
    id: `jiosaavn:${playlistId}`,
    provider: 'jiosaavn',
    providerPlaylistId: playlistId,
    title: decodeHtml(data.listname || data.title || 'Playlist'),
    author: decodeHtml(data.firstname || 'JioSaavn'),
    artwork: upgradeSaavnArtwork(data.image) || tracks[0]?.artwork || '',
    trackCount: tracks.length,
    externalUrl: data.perma_url,
    tracks,
  };

  providerCache.set(cacheKey, details, 1000 * 60 * 10);
  return details;
}

export async function getSaavnRecommendations(
  songId?: string,
  signal?: AbortSignal
): Promise<TrackDTO[]> {
  if (!songId) {
    const cacheKey = 'js:trending-songs';
    const cached = providerCache.get<TrackDTO[]>(cacheKey);
    if (cached) return cached;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const browse = await fetchJioSaavn<any>({ __call: 'content.getBrowseModules' }, signal).catch(
      () => null
    );
    const tracks: TrackDTO[] = [];

    const newTrending = Array.isArray(browse?.new_trending) ? browse.new_trending : [];
    for (const item of newTrending) {
      if (item?.type === 'song') {
        const mapped = mapSaavnSong(item.details || item);
        if (mapped) tracks.push(mapped);
      }
    }

    if (tracks.length < 10 && Array.isArray(browse?.charts) && browse.charts[0]?.id) {
      const chartPl = await getSaavnPlaylistDetails(String(browse.charts[0].id), signal).catch(
        () => null
      );
      if (chartPl?.tracks?.length) {
        tracks.push(...chartPl.tracks);
      }
    }

    const result = tracks.slice(0, 15);
    if (result.length > 0) providerCache.set(cacheKey, result, 1000 * 60 * 15);
    return result;
  }

  const cacheKey = `js:reco:${songId}`;
  const cached = providerCache.get<TrackDTO[]>(cacheKey);
  if (cached) return cached;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await fetchJioSaavn<any>({ __call: 'reco.getreco', pid: songId }, signal);
  const list = Array.isArray(data) ? data : [];
  const tracks = list.map(mapSaavnSong).filter((t: TrackDTO | null): t is TrackDTO => t !== null).slice(0, 15);
  providerCache.set(cacheKey, tracks, 1000 * 60 * 10);
  return tracks;
}

export async function getSaavnLyrics(songId: string, signal?: AbortSignal): Promise<LyricsResult> {
  const cacheKey = `js:lyrics:${songId}`;
  const cached = providerCache.get<LyricsResult>(cacheKey);
  if (cached) return cached;

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = await fetchJioSaavn<any>({ __call: 'lyrics.getLyrics', lyrics_id: songId }, signal);
    const rawLyrics = typeof data?.lyrics === 'string' ? decodeHtml(data.lyrics.replace(/<br\s*\/?>/gi, '\n')) : '';
    if (!rawLyrics.trim()) {
      return { available: false, synced: false, source: 'jiosaavn' };
    }
    const result: LyricsResult = {
      available: true,
      synced: false,
      source: 'jiosaavn',
      plainText: rawLyrics.trim(),
      attribution: data?.lyrics_copyright ? decodeHtml(data.lyrics_copyright) : 'JioSaavn',
    };
    providerCache.set(cacheKey, result, 1000 * 60 * 30);
    return result;
  } catch {
    return { available: false, synced: false, source: 'jiosaavn' };
  }
}
