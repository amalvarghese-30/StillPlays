import { describe, expect, it } from 'vitest';
import { hashPassword, signSessionToken, verifyPassword, verifySessionToken } from '../services/AuthService.js';
import { deduplicateTracks, providerRegistry } from '../providers/ProviderRegistry.js';
import { parseLrc } from '../providers/local/LocalMusicProvider.js';
import type { TrackDTO } from '../models/TrackSnapshot.js';

describe('AuthService', () => {
  it('hashes and verifies passwords with timing-safe comparison', () => {
    const hash = hashPassword('StillWorksStrongPass#2026');
    expect(hash).toContain(':');
    expect(verifyPassword('StillWorksStrongPass#2026', hash)).toBe(true);
    expect(verifyPassword('wrong-password', hash)).toBe(false);
  });

  it('signs and verifies session tokens', () => {
    const token = signSessionToken({ userId: 'u1', username: 'admin', role: 'admin' });
    const verified = verifySessionToken(token);
    expect(verified?.userId).toBe('u1');
    expect(verified?.role).toBe('admin');
    expect(verifySessionToken(token + 'tampered')).toBeNull();
  });
});

describe('ProviderRegistry & Deduplication', () => {
  it('preserves live/remix/acoustic variants and different artists', () => {
    const base: TrackDTO = {
      id: 'youtube:1',
      provider: 'youtube',
      providerTrackId: '1',
      title: 'Kesariya',
      artist: 'Arijit Singh',
      album: 'Brahmastra',
      artwork: '',
      duration: 268,
      playbackType: 'youtube-embed',
      playbackAvailability: 'embed',
      downloadAvailability: 'unavailable',
      lyricsAvailability: true,
    };
    const dup: TrackDTO = { ...base, id: 'youtube:2', providerTrackId: '2' };
    const remix: TrackDTO = {
      ...base,
      id: 'youtube:3',
      providerTrackId: '3',
      title: 'Kesariya (Remix)',
    };
    const acoustic: TrackDTO = {
      ...base,
      id: 'youtube:4',
      providerTrackId: '4',
      title: 'Kesariya - Acoustic',
    };
    const otherArtist: TrackDTO = {
      ...base,
      id: 'youtube:5',
      providerTrackId: '5',
      artist: 'Another Singer',
    };

    const deduped = deduplicateTracks([base, dup, remix, acoustic, otherArtist]);
    expect(deduped.map((t) => t.providerTrackId)).toEqual(['1', '3', '4', '5']);
  });

  it('reports capabilities honestly for all three providers', () => {
    const caps = providerRegistry.getAllCapabilities();
    expect(caps.map((c) => c.provider)).toEqual(['youtube', 'jiosaavn', 'local']);
    const local = caps.find((c) => c.provider === 'local');
    const yt = caps.find((c) => c.provider === 'youtube');
    expect(local?.downloadAvailability).toBe('authorized');
    expect(local?.supportsWebAudio).toBe(true);
    expect(yt?.downloadAvailability).toBe('unavailable');
    expect(yt?.supportsWebAudio).toBe(false);
  });
});

describe('LRC Parser', () => {
  it('parses synced LRC timestamps in chronological order', () => {
    const parsed = parseLrc('[00:12.50]Line two\n[00:05.00]Line one');
    expect(parsed).toEqual([
      { timeMs: 5000, text: 'Line one' },
      { timeMs: 12500, text: 'Line two' },
    ]);
  });
});
