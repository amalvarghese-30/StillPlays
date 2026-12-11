import type { TrackDTO } from '../../models/TrackSnapshot.js';
import type {
  AlbumDetails,
  AlbumSummary,
  ArtistDetails,
  ArtistSummary,
  LyricsResult,
  PlaylistDetails,
  PlaylistSummary,
} from '../ProviderInterface.js';
import { providerCache } from '../../services/CacheService.js';
import { extractText, upscaleYtArtwork, withYouTubeTimeout } from './YouTubeMusicClient.js';
import { mapYtTrackItem } from './YouTubeMusicSearch.js';

export async function getYtSongDetails(
  videoId: string,
  signal?: AbortSignal
): Promise<TrackDTO | null> {
  const cacheKey = `yt:song:${videoId}`;
  const cached = providerCache.get<TrackDTO>(cacheKey);
  if (cached) return cached;

  const track = await withYouTubeTimeout(async (yt) => {
    const info = await yt.music.getInfo(videoId);
    const basic = info.basic_info;
    if (!basic?.id) return null;
    const dto: TrackDTO = {
      id: `youtube:${basic.id}`,
      provider: 'youtube',
      providerTrackId: basic.id,
      title: basic.title || 'Unknown Title',
      artist: basic.author || 'Unknown Artist',
      artistId: basic.channel_id,
      album: 'YouTube Music',
      artwork: upscaleYtArtwork(basic.thumbnail),
      duration: Number(basic.duration || 0),
      playbackType: 'youtube-embed',
      playbackAvailability: 'embed',
      downloadAvailability: 'unavailable',
      lyricsAvailability: true,
      audioQuality: 'Studio Stream',
    };
    return dto;
  }, signal);

  if (track) providerCache.set(cacheKey, track, 1000 * 60 * 15);
  return track;
}

export async function getYtAlbumDetails(
  albumId: string,
  signal?: AbortSignal
): Promise<AlbumDetails | null> {
  const cacheKey = `yt:album:${albumId}`;
  const cached = providerCache.get<AlbumDetails>(cacheKey);
  if (cached) return cached;

  const details = await withYouTubeTimeout(async (yt) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const alb: any = await yt.music.getAlbum(albumId);
    const header = alb?.header || {};
    const title = extractText(header.title) || 'Album';
    const artwork = upscaleYtArtwork(header.thumbnail || header.thumbnails);
    const artist =
      extractText(header.author) ||
      extractText(header.subtitle) ||
      'Various Artists';
    const rawTracks = Array.isArray(alb?.contents) ? alb.contents : [];
    const tracks = rawTracks
      .map((item: unknown) => {
        const mapped = mapYtTrackItem(item);
        if (!mapped) return null;
        return {
          ...mapped,
          album: mapped.album === 'Single' ? title : mapped.album,
          albumId: mapped.albumId || albumId,
          artwork: mapped.artwork || artwork,
          artist: mapped.artist === 'Unknown Artist' ? artist : mapped.artist,
        };
      })
      .filter((t: TrackDTO | null): t is TrackDTO => t !== null);

    return {
      id: `youtube:${albumId}`,
      provider: 'youtube' as const,
      providerAlbumId: albumId,
      title,
      artist,
      artwork,
      trackCount: tracks.length,
      externalUrl: `https://music.youtube.com/browse/${albumId}`,
      tracks,
    };
  }, signal);

  if (details) providerCache.set(cacheKey, details, 1000 * 60 * 15);
  return details;
}

export async function getYtArtistDetails(
  channelId: string,
  signal?: AbortSignal
): Promise<ArtistDetails | null> {
  const cacheKey = `yt:artist:${channelId}`;
  const cached = providerCache.get<ArtistDetails>(cacheKey);
  if (cached) return cached;

  const details = await withYouTubeTimeout(async (yt) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const art: any = await yt.music.getArtist(channelId);
    const header = art?.header || {};
    const name = extractText(header.title) || 'Artist';
    const artwork = upscaleYtArtwork(header.thumbnail || header.thumbnails);
    const bio = extractText(header.description);
    const topTracks: TrackDTO[] = [];
    const albums: AlbumSummary[] = [];
    const similarArtists: ArtistSummary[] = [];

    for (const sec of art?.sections || []) {
      const contents = Array.isArray(sec?.contents) ? sec.contents : [];
      for (const item of contents) {
        if (item?.id && (item?.duration || item?.item_type === 'song' || item?.video_id)) {
          const track = mapYtTrackItem(item);
          if (track) topTracks.push(track);
        } else if (item?.endpoint?.payload?.browseId?.startsWith('MPRE')) {
          const id = item.endpoint.payload.browseId;
          albums.push({
            id: `youtube:${id}`,
            provider: 'youtube',
            providerAlbumId: id,
            title: extractText(item?.title) || 'Album',
            artist: name,
            artistId: channelId,
            artwork: upscaleYtArtwork(item?.thumbnail || item?.thumbnails),
            externalUrl: `https://music.youtube.com/browse/${id}`,
          });
        } else if (item?.endpoint?.payload?.browseId?.startsWith('UC')) {
          const id = item.endpoint.payload.browseId;
          similarArtists.push({
            id: `youtube:${id}`,
            provider: 'youtube',
            providerArtistId: id,
            name: extractText(item?.title) || extractText(item?.name) || 'Artist',
            artwork: upscaleYtArtwork(item?.thumbnail || item?.thumbnails),
            externalUrl: `https://music.youtube.com/channel/${id}`,
          });
        }
      }
    }

    return {
      id: `youtube:${channelId}`,
      provider: 'youtube' as const,
      providerArtistId: channelId,
      name,
      artwork,
      bio: bio || undefined,
      followersText: extractText(header?.subscription_button?.subscribe_accessibility_label) || undefined,
      externalUrl: `https://music.youtube.com/channel/${channelId}`,
      topTracks: topTracks.slice(0, 15),
      albums: albums.slice(0, 12),
      similarArtists: similarArtists.slice(0, 10),
    };
  }, signal);

  if (details) providerCache.set(cacheKey, details, 1000 * 60 * 15);
  return details;
}

export async function getYtPlaylistDetails(
  playlistId: string,
  signal?: AbortSignal
): Promise<PlaylistDetails | null> {
  const cleanId = playlistId.replace(/^VL/, '');
  const cacheKey = `yt:playlist:${cleanId}`;
  const cached = providerCache.get<PlaylistDetails>(cacheKey);
  if (cached) return cached;

  const details = await withYouTubeTimeout(async (yt) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const pl: any = await yt.music.getPlaylist(cleanId);
    const header = pl?.header || {};
    const rawTracks = Array.isArray(pl?.contents) ? pl.contents : Array.isArray(pl?.items) ? pl.items : [];
    const tracks = rawTracks
      .map(mapYtTrackItem)
      .filter((t: TrackDTO | null): t is TrackDTO => t !== null);

    return {
      id: `youtube:${cleanId}`,
      provider: 'youtube' as const,
      providerPlaylistId: cleanId,
      title: extractText(header.title) || 'Playlist',
      author: extractText(header.author) || extractText(header.subtitle) || 'YouTube Music',
      description: extractText(header.description) || undefined,
      artwork: upscaleYtArtwork(header.thumbnail || header.thumbnails) || tracks[0]?.artwork || '',
      trackCount: tracks.length,
      externalUrl: `https://music.youtube.com/playlist?list=${cleanId}`,
      tracks,
    };
  }, signal);

  if (details) providerCache.set(cacheKey, details, 1000 * 60 * 10);
  return details;
}

export async function getYtRecommendations(
  videoId?: string,
  signal?: AbortSignal
): Promise<TrackDTO[]> {
  if (!videoId) {
    const cacheKey = 'yt:explore-tracks';
    const cached = providerCache.get<TrackDTO[]>(cacheKey);
    if (cached) return cached;

    const list = await withYouTubeTimeout(async (yt) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const explore: any = await yt.music.getExplore();
      const tracks: TrackDTO[] = [];
      for (const sec of explore?.sections || []) {
        for (const item of sec?.contents || []) {
          const t = mapYtTrackItem(item);
          if (t) tracks.push(t);
        }
      }
      return tracks.slice(0, 20);
    }, signal);

    providerCache.set(cacheKey, list, 1000 * 60 * 10);
    return list;
  }

  const cacheKey = `yt:upnext:${videoId}`;
  const cached = providerCache.get<TrackDTO[]>(cacheKey);
  if (cached) return cached;

  const tracks = await withYouTubeTimeout(async (yt) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const upNext: any = await yt.music.getUpNext(videoId);
    const raw = Array.isArray(upNext?.contents) ? upNext.contents : [];
    return raw
      .map(mapYtTrackItem)
      .filter((t: TrackDTO | null): t is TrackDTO => t !== null && t.providerTrackId !== videoId)
      .slice(0, 20);
  }, signal);

  providerCache.set(cacheKey, tracks, 1000 * 60 * 10);
  return tracks;
}

export async function getYtLyrics(videoId: string, signal?: AbortSignal): Promise<LyricsResult> {
  const cacheKey = `yt:lyrics:${videoId}`;
  const cached = providerCache.get<LyricsResult>(cacheKey);
  if (cached) return cached;

  const result = await withYouTubeTimeout(async (yt): Promise<LyricsResult> => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const lyrics: any = await yt.music.getLyrics(videoId);
      const plainText = extractText(lyrics?.description) || '';
      if (!plainText.trim()) {
        return { available: false, synced: false, source: 'youtube' };
      }
      return {
        available: true,
        synced: false,
        source: 'youtube',
        plainText: plainText.trim(),
        attribution: extractText(lyrics?.footer) || 'YouTube Music',
      };
    } catch {
      return { available: false, synced: false, source: 'youtube' };
    }
  }, signal);

  providerCache.set(cacheKey, result, 1000 * 60 * 30);
  return result;
}

export async function getYtExploreSections(): Promise<{
  sections: Array<{ title: string; items: Array<TrackDTO | AlbumSummary | PlaylistSummary> }>;
  moods: Array<{ title: string; params?: string }>;
}> {
  const cacheKey = 'yt:explore-full';
  const cached = providerCache.get<{
    sections: Array<{ title: string; items: Array<TrackDTO | AlbumSummary | PlaylistSummary> }>;
    moods: Array<{ title: string; params?: string }>;
  }>(cacheKey);
  if (cached) return cached;

  const data = await withYouTubeTimeout(async (yt) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const explore: any = await yt.music.getExplore();
    const sections: Array<{ title: string; items: Array<TrackDTO | AlbumSummary | PlaylistSummary> }> = [];
    const moods: Array<{ title: string; params?: string }> = [];

    for (const sec of explore?.sections || []) {
      const title = extractText(sec?.header?.title) || extractText(sec?.title) || 'Explore';
      const items: Array<TrackDTO | AlbumSummary | PlaylistSummary> = [];
      for (const item of sec?.contents || []) {
        if (item?.type === 'MusicNavigationButton') {
          const moodTitle = extractText(item?.button_text);
          if (moodTitle) moods.push({ title: moodTitle, params: item?.endpoint?.payload?.params });
          continue;
        }
        const rawId = String(item?.id || item?.video_id || item?.endpoint?.payload?.browseId || '');
        const isAlbumId = rawId.startsWith('MPRE') || rawId.startsWith('OLAK');
        const isPlaylistId = rawId.startsWith('VL') || rawId.startsWith('PL') || rawId.startsWith('RDCLAK');
        const isVideoTrack = Boolean(
          (item?.video_id || (!isAlbumId && !isPlaylistId && /^[a-zA-Z0-9_-]{11}$/.test(rawId)))
        );
        const track = isVideoTrack ? mapYtTrackItem(item) : null;
        if (track) {
          items.push(track);
        } else if (isAlbumId) {
          items.push({
            id: `youtube:${rawId}`,
            provider: 'youtube',
            providerAlbumId: rawId,
            title: extractText(item?.title) || 'Album',
            artist: extractText(item?.subtitle) || extractText(item?.author) || 'Various Artists',
            artwork: upscaleYtArtwork(item?.thumbnail || item?.thumbnails),
            externalUrl: `https://music.youtube.com/browse/${rawId}`,
          });
        } else if (rawId) {
          items.push({
            id: `youtube:${rawId}`,
            provider: 'youtube',
            providerPlaylistId: rawId,
            title: extractText(item?.title) || 'Collection',
            author: extractText(item?.subtitle) || 'StillWorks Mix',
            artwork: upscaleYtArtwork(item?.thumbnail || item?.thumbnails),
          });
        }
      }
      if (items.length > 0) sections.push({ title, items: items.slice(0, 16) });
    }
    return { sections, moods };
  });

  providerCache.set(cacheKey, data, 1000 * 60 * 15);
  return data;
}
