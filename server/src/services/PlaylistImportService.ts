import dns from 'node:dns/promises';
import net from 'node:net';
import type { TrackDTO } from '../models/TrackSnapshot.js';
import { getYtPlaylistDetails } from '../providers/youtube/YouTubeMusicMetadata.js';
import { searchYtSongs } from '../providers/youtube/YouTubeMusicSearch.js';
import { scoreMatchCandidate } from '../providers/jiosaavn/JioSaavnPlayback.js';
import { decodeHtml, fetchJioSaavn, upgradeSaavnArtwork } from '../providers/jiosaavn/JioSaavnClient.js';
import { mapSaavnSong } from '../providers/jiosaavn/JioSaavnSearch.js';

export type ImportSourcePlatform = 'youtube' | 'youtube_music' | 'spotify' | 'apple_music' | 'jiosaavn';

export interface ImportedPlaylistPayload {
  platform: ImportSourcePlatform;
  name: string;
  description: string;
  artwork: string;
  tracks: TrackDTO[];
  sourceCount: number;
  unmatchedTracks: Array<{ title: string; artist: string }>;
  sourcePlaylistId?: string;
  sourcePlaylistUrl: string;
}

const ALLOWED_IMPORT_HOSTS = new Set([
  'open.spotify.com',
  'music.apple.com',
  'www.youtube.com',
  'youtube.com',
  'm.youtube.com',
  'youtu.be',
  'music.youtube.com',
  'www.jiosaavn.com',
  'jiosaavn.com',
]);

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const norm = ip.toLowerCase();
    return norm === '::1' || norm.startsWith('fc') || norm.startsWith('fd') || norm.startsWith('fe80');
  }
  return true;
}

export async function validateSafeImportUrl(rawUrl: string): Promise<URL> {
  let urlObj: URL;
  try {
    urlObj = new URL(rawUrl.trim());
  } catch {
    throw new Error('Please enter a valid playlist URL.');
  }
  if (urlObj.protocol !== 'https:') {
    throw new Error('Only HTTPS playlist URLs are permitted.');
  }
  const host = urlObj.hostname.toLowerCase();
  if (!ALLOWED_IMPORT_HOSTS.has(host)) {
    throw new Error(
      'Unsupported playlist host. Allowed: Spotify, Apple Music, YouTube, YouTube Music, and JioSaavn.'
    );
  }
  const records = await dns.lookup(host, { all: true }).catch(() => []);
  if (records.length === 0 || records.some((r) => isPrivateIp(r.address))) {
    throw new Error('Playlist host resolved to a blocked or unreachable address.');
  }
  return urlObj;
}

const FETCH_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

async function resolveTracksInBatches(
  entries: Array<{ title: string; artist: string }>,
  maxTracks = 50
): Promise<{
  resolved: TrackDTO[];
  unmatched: Array<{ title: string; artist: string }>;
}> {
  const sliced = entries.slice(0, maxTracks);
  const resolved: TrackDTO[] = [];
  const unmatched: Array<{ title: string; artist: string }> = [];
  const batchSize = 5;

  for (let i = 0; i < sliced.length; i += batchSize) {
    const chunk = sliced.slice(i, i + batchSize);
    const matches = await Promise.all(
      chunk.map(async (entry) => {
        const q = `${entry.title} ${entry.artist}`.trim();
        const found = await searchYtSongs(q, 3).catch(() => []);
        let best: TrackDTO | null = null;
        let bestScore = 0;
        for (const cand of found) {
          const score = scoreMatchCandidate({ title: entry.title, artist: entry.artist }, cand);
          if (score > bestScore) {
            bestScore = score;
            best = cand;
          }
        }
        return { entry, match: bestScore >= 0.45 ? best : null };
      })
    );
    for (const item of matches) {
      if (item.match) resolved.push(item.match);
      else unmatched.push(item.entry);
    }
  }
  return { resolved, unmatched };
}

async function importYouTubePlaylist(
  urlObj: URL,
  isYtMusic: boolean
): Promise<ImportedPlaylistPayload> {
  const listId = urlObj.searchParams.get('list');
  if (!listId) {
    throw new Error('Could not find playlist ID (?list=...) in that YouTube URL.');
  }
  const details = await getYtPlaylistDetails(listId);
  if (!details || details.tracks.length === 0) {
    throw new Error('Playlist is private, empty, or unavailable.');
  }
  return {
    platform: isYtMusic ? 'youtube_music' : 'youtube',
    name: details.title || 'Imported Playlist',
    description: details.description || `Imported from ${isYtMusic ? 'YouTube Music' : 'YouTube'}`,
    artwork: details.artwork || details.tracks.find((t) => Boolean(t.artwork))?.artwork || '',
    tracks: details.tracks.slice(0, 80),
    sourceCount: details.tracks.length,
    unmatchedTracks: [],
    sourcePlaylistId: listId,
    sourcePlaylistUrl: urlObj.toString(),
  };
}

async function importJioSaavnPlaylist(urlObj: URL): Promise<ImportedPlaylistPayload> {
  const segments = urlObj.pathname.split('/').filter(Boolean);
  const token = segments[segments.length - 1];
  if (!token) {
    throw new Error('Invalid JioSaavn playlist URL.');
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await fetchJioSaavn<any>({
    __call: 'webapi.get',
    token,
    type: 'playlist',
    p: 1,
    n: 60,
  });

  const rawList = Array.isArray(data?.list)
    ? data.list
    : Array.isArray(data?.songs)
      ? data.songs
      : [];

  const tracks = rawList
    .map(mapSaavnSong)
    .filter((t: TrackDTO | null): t is TrackDTO => t !== null);

  if (tracks.length === 0) {
    throw new Error('Could not load tracks from that JioSaavn playlist URL.');
  }

  return {
    platform: 'jiosaavn',
    name: decodeHtml(data?.title || data?.listname || 'Imported Playlist'),
    description: decodeHtml(data?.header_desc || data?.subtitle || 'Imported playlist'),
    artwork: upgradeSaavnArtwork(data?.image) || tracks.find((t: TrackDTO) => Boolean(t.artwork))?.artwork || '',
    tracks,
    sourceCount: tracks.length,
    unmatchedTracks: [],
    sourcePlaylistId: token,
    sourcePlaylistUrl: urlObj.toString(),
  };
}

async function importSpotifyPlaylist(urlObj: URL): Promise<ImportedPlaylistPayload> {
  const match = urlObj.pathname.match(/\/playlist\/([a-zA-Z0-9]+)/);
  if (!match) {
    throw new Error('Invalid Spotify playlist URL. Expected open.spotify.com/playlist/...');
  }
  const playlistId = match[1];

  const res = await fetch(`https://open.spotify.com/embed/playlist/${playlistId}`, {
    headers: { 'User-Agent': FETCH_UA },
  });
  if (!res.ok) {
    throw new Error(`Unable to fetch Spotify playlist (HTTP ${res.status}).`);
  }
  const html = await res.text();
  const scriptMatch = html.match(
    /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/
  );
  if (!scriptMatch) {
    throw new Error('Could not parse Spotify playlist metadata. Ensure the playlist is public.');
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nextData = JSON.parse(scriptMatch[1]) as any;
  const entity = nextData?.props?.pageProps?.state?.data?.entity;
  const name = entity?.name || 'Spotify Imported Mix';
  const ogSpotifyImage = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1] || '';
  const cover =
    entity?.coverArt?.sources?.[0]?.url ||
    entity?.visualIdentity?.image?.[0]?.url ||
    ogSpotifyImage ||
    '';

  const rawTracks: Array<{ title: string; artist: string }> = Array.isArray(entity?.trackList)
    ? entity.trackList
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .map((t: any) => ({
          title: String(t?.title || '').trim(),
          artist: String(t?.subtitle || '').trim(),
        }))
        .filter((t: { title: string }) => Boolean(t.title))
    : [];

  if (rawTracks.length === 0) {
    throw new Error('This Spotify playlist appears empty or private.');
  }

  const { resolved: tracks, unmatched } = await resolveTracksInBatches(rawTracks, 50);
  return {
    platform: 'spotify',
    name,
    description: `Imported playlist (${tracks.length}/${rawTracks.length} tracks matched)`,
    artwork: cover || tracks.find((t) => Boolean(t.artwork))?.artwork || '',
    tracks,
    sourceCount: rawTracks.length,
    unmatchedTracks: unmatched,
    sourcePlaylistId: playlistId,
    sourcePlaylistUrl: urlObj.toString(),
  };
}

async function importAppleMusicPlaylist(urlObj: URL): Promise<ImportedPlaylistPayload> {
  const res = await fetch(urlObj.toString(), {
    headers: { 'User-Agent': FETCH_UA },
  });
  if (!res.ok) {
    throw new Error(`Unable to fetch Apple Music playlist (HTTP ${res.status}).`);
  }
  const html = await res.text();

  const ogTitle = html.match(/<meta property="og:title" content="([^"]+)"/)?.[1];
  const ogImage = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
  const titleTag = html.match(/<title>([^<]+)<\/title>/)?.[1];

  const dataMatch = html.match(
    /<script type="application\/json" id="serialized-server-data">([\s\S]*?)<\/script>/
  );
  if (!dataMatch) {
    throw new Error('Could not parse Apple Music playlist. Ensure the playlist is public.');
  }

  const data = JSON.parse(dataMatch[1]) as unknown;
  const rawTracks: Array<{ title: string; artist: string }> = [];
  const seen = new Set<string>();

  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    const obj = node as Record<string, unknown>;
    if (typeof obj.title === 'string' && Array.isArray(obj.subtitleLinks)) {
      const artist = obj.subtitleLinks
        .map((s) => (s && typeof s === 'object' ? String((s as { title?: string }).title || '') : ''))
        .filter(Boolean)
        .join(', ');
      if (obj.title && artist && !artist.toLowerCase().includes('apple music')) {
        const key = `${obj.title.toLowerCase()}::${artist.toLowerCase()}`;
        if (!seen.has(key)) {
          seen.add(key);
          rawTracks.push({ title: obj.title, artist });
        }
      }
    }
    for (const v of Object.values(obj)) walk(v);
  };
  walk(data);

  if (rawTracks.length === 0) {
    throw new Error('No public tracks found in that Apple Music playlist.');
  }

  const { resolved: tracks, unmatched } = await resolveTracksInBatches(rawTracks, 50);
  const cleanTitle = decodeHtml(
    (ogTitle || titleTag || 'Apple Music Imported Playlist')
      .replace(/\s*-\s*Playlist\s*-\s*Apple Music.*$/i, '')
      .replace(/^\u200e+/, '')
      .trim()
  );

  const resolvedOgImage = ogImage
    ? ogImage.replace(/\{w\}/g, '600').replace(/\{h\}/g, '600').replace(/\{f\}/g, 'jpg')
    : '';

  return {
    platform: 'apple_music',
    name: cleanTitle || 'Imported Playlist',
    description: `Imported playlist (${tracks.length}/${rawTracks.length} tracks matched)`,
    artwork: resolvedOgImage || tracks.find((t) => Boolean(t.artwork))?.artwork || '',
    tracks,
    sourceCount: rawTracks.length,
    unmatchedTracks: unmatched,
    sourcePlaylistUrl: urlObj.toString(),
  };
}

export async function importPlaylistFromUrl(rawUrl: string): Promise<ImportedPlaylistPayload> {
  const urlObj = await validateSafeImportUrl(rawUrl);

  const host = urlObj.hostname.toLowerCase();
  if (host === 'music.youtube.com') {
    return importYouTubePlaylist(urlObj, true);
  }
  if (host === 'www.youtube.com' || host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
    return importYouTubePlaylist(urlObj, false);
  }
  if (host === 'open.spotify.com') {
    return importSpotifyPlaylist(urlObj);
  }
  if (host === 'music.apple.com') {
    return importAppleMusicPlaylist(urlObj);
  }
  if (host === 'www.jiosaavn.com' || host === 'jiosaavn.com') {
    return importJioSaavnPlaylist(urlObj);
  }

  throw new Error(
    'Unsupported playlist URL. Paste a public Spotify, YouTube, YouTube Music, Apple Music, or JioSaavn playlist link.'
  );
}
