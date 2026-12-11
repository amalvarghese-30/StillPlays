import type { PlaybackSourceResult } from '../ProviderInterface.js';
import type { TrackDTO } from '../../models/TrackSnapshot.js';
import { providerCache } from '../../services/CacheService.js';
import { decodeHtml } from './JioSaavnClient.js';
import { getSaavnSongRaw } from './JioSaavnMetadata.js';
import { searchYtSongs } from '../youtube/YouTubeMusicSearch.js';

const VERSION_MARKERS = ['live', 'remix', 'acoustic', 'unplugged', 'slowed', 'reverb', 'lofi', 'karaoke', 'instrumental', 'cover'];

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\b(feat|ft|featuring)\.?\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenOverlap(a: string, b: string): number {
  const ta = new Set(normalizeText(a).split(' ').filter(Boolean));
  const tb = new Set(normalizeText(b).split(' ').filter(Boolean));
  if (ta.size === 0 || tb.size === 0) return 0;
  let hits = 0;
  for (const t of ta) {
    if (tb.has(t)) hits++;
  }
  return hits / Math.max(ta.size, tb.size);
}

function extractMarkers(text: string): Set<string> {
  const lower = text.toLowerCase();
  return new Set(VERSION_MARKERS.filter((m) => new RegExp(`\\b${m}\\b`, 'i').test(lower)));
}

export function scoreMatchCandidate(
  target: { title: string; artist: string; duration?: number },
  candidate: TrackDTO
): number {
  const titleScore = tokenOverlap(target.title, candidate.title);
  if (titleScore < 0.35) return 0;

  const artistScore = target.artist ? tokenOverlap(target.artist, candidate.artist) : 0.5;
  let score = titleScore * 0.55 + artistScore * 0.3;

  // Duration proximity (if both known)
  if (target.duration && target.duration > 0 && candidate.duration > 0) {
    const diff = Math.abs(target.duration - candidate.duration);
    if (diff <= 6) score += 0.15;
    else if (diff <= 15) score += 0.08;
    else if (diff > 40) score -= 0.25;
  } else {
    score += 0.05;
  }

  // Version marker parity (never match studio song to remix/live/cover/slowed)
  const targetMarkers = extractMarkers(target.title);
  const candMarkers = extractMarkers(candidate.title);
  for (const m of candMarkers) {
    if (!targetMarkers.has(m)) score -= 0.35;
  }
  for (const m of targetMarkers) {
    if (!candMarkers.has(m)) score -= 0.25;
  }

  return Math.max(0, Math.min(1, score));
}

export async function resolveSaavnVideoId(
  songId: string,
  signal?: AbortSignal
): Promise<string | null> {
  const cacheKey = `js:embed-match:v2:${songId}`;
  const cached = providerCache.get<{ videoId: string | null }>(cacheKey);
  if (cached !== undefined && cached !== null) return cached.videoId;

  const raw = await getSaavnSongRaw(songId, signal);
  const title = decodeHtml(raw?.song || raw?.title || '');
  const artist = decodeHtml(raw?.primary_artists || raw?.singers || raw?.subtitle || '')
    .split(',')[0]
    ?.trim();
  const duration = Number(raw?.duration || 0) || undefined;

  if (!title) return null;

  const query = `${title} ${artist || ''}`.trim();
  const candidates = await searchYtSongs(query, 5, signal).catch(() => []);

  let bestId: string | null = null;
  let bestScore = 0;

  for (const cand of candidates) {
    const score = scoreMatchCandidate({ title, artist: artist || '', duration }, cand);
    if (score > bestScore) {
      bestScore = score;
      bestId = cand.providerTrackId;
    }
  }

  const confirmedId = bestScore >= 0.55 ? bestId : null;
  providerCache.set(
    cacheKey,
    { videoId: confirmedId },
    confirmedId ? 1000 * 60 * 60 * 6 : 1000 * 60 * 15
  );
  return confirmedId;
}

export async function getSaavnPlaybackSource(
  songId: string,
  signal?: AbortSignal
): Promise<PlaybackSourceResult> {
  const videoId = await resolveSaavnVideoId(songId, signal);
  if (videoId) {
    return {
      provider: 'jiosaavn',
      providerTrackId: songId,
      playbackType: 'youtube-embed',
      playable: true,
      videoId,
      embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?enablejsapi=1&playsinline=1`,
      supportsWebAudio: false,
      supportsDownload: false,
      reason: 'Matched verified version via embedded player (foreground/browser-dependent).',
    };
  }

  return {
    provider: 'jiosaavn',
    providerTrackId: songId,
    playbackType: 'external-only',
    playable: false,
    supportsWebAudio: false,
    supportsDownload: false,
    reason: 'This version is unavailable for playback. Try another version or open on JioSaavn.',
  };
}
