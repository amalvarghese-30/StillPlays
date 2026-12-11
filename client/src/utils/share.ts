import type { Track } from '../types/music';

const SHARE_ORIGIN = 'https://play.stillworks.in';

export function buildTrackShareUrl(track: Track, startSeconds?: number): string {
  const provider = encodeURIComponent(track.provider || 'youtube');
  const providerTrackId = encodeURIComponent(track.providerTrackId || track.id);
  const url = new URL(`${SHARE_ORIGIN}/share/track/${provider}/${providerTrackId}`);
  if (track.title) url.searchParams.set('t', track.title);
  if (track.artist) url.searchParams.set('a', track.artist);
  if (track.album) url.searchParams.set('al', track.album);
  if (track.artwork) url.searchParams.set('img', track.artwork);
  if (track.duration) url.searchParams.set('d', String(Math.round(track.duration)));
  if (startSeconds && Number.isFinite(startSeconds) && startSeconds > 0) {
    url.searchParams.set('at', String(Math.floor(startSeconds)));
  }
  return url.toString();
}

export async function shareTrack(
  track: Track,
  startSeconds?: number
): Promise<'shared' | 'copied' | 'cancelled'> {
  const url = buildTrackShareUrl(track, startSeconds);
  const title = `${track.title} — ${track.artist}`;
  const text = `Listen to ${track.title} by ${track.artist} on StillWorks Play`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(url);
    return 'copied';
  }

  return 'cancelled';
}
