import { describe, expect, it } from 'vitest';
import type { TrackDTO } from '../models/TrackSnapshot.js';
import { scoreMatchCandidate } from '../providers/jiosaavn/JioSaavnPlayback.js';
import { validateSafeImportUrl } from '../services/PlaylistImportService.js';
import {
  applyEventToTasteProfile,
  createEmptyTasteProfile,
  evaluateRecommendations,
  rankRecommendations,
  type SessionContext,
} from '../services/TasteProfileRanker.js';

function makeTrack(overrides: Partial<TrackDTO>): TrackDTO {
  return {
    id: 'youtube:abc123',
    provider: 'youtube',
    providerTrackId: 'abc123',
    title: 'Sample Song',
    artist: 'Sample Artist',
    album: 'Sample Album',
    artwork: '',
    duration: 210,
    playbackType: 'youtube-embed',
    playbackAvailability: 'full',
    downloadAvailability: 'unavailable',
    lyricsAvailability: false,
    ...overrides,
  };
}

describe('JioSaavn Candidate Version Scoring', () => {
  it('rewards exact title/artist/duration match and rejects remix/slowed mismatch', () => {
    const exact = makeTrack({
      title: 'Kesariya',
      artist: 'Arijit Singh',
      duration: 268,
    });
    const remix = makeTrack({
      id: 'youtube:rem999',
      title: 'Kesariya (Slowed + Reverb Remix)',
      artist: 'LoFi Channel',
      duration: 315,
    });

    const exactScore = scoreMatchCandidate({ title: 'Kesariya', artist: 'Arijit Singh', duration: 268 }, exact);
    const remixScore = scoreMatchCandidate({ title: 'Kesariya', artist: 'Arijit Singh', duration: 268 }, remix);

    expect(exactScore).toBeGreaterThan(0.8);
    expect(remixScore).toBeLessThan(0.55);
  });
});

describe('Playlist Import SSRF & Host Allowlist', () => {
  it('accepts official HTTPS playlist hosts', async () => {
    const u = await validateSafeImportUrl('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M');
    expect(u.hostname).toBe('open.spotify.com');
  });

  it('rejects non-HTTPS, localhost, private IPs, and deceptive subdomains', async () => {
    await expect(validateSafeImportUrl('http://open.spotify.com/playlist/123')).rejects.toThrow();
    await expect(validateSafeImportUrl('https://127.0.0.1/playlist/123')).rejects.toThrow();
    await expect(validateSafeImportUrl('https://192.168.1.1/playlist/123')).rejects.toThrow();
    await expect(validateSafeImportUrl('https://open.spotify.com.evil.com/playlist/123')).rejects.toThrow();
  });
});

describe('Personalized Taste Profile & Multi-Language Ranker', () => {
  it('preserves long-term Malayalam affinity even after a brief Hindi session', () => {
    let profile = createEmptyTasteProfile();
    for (let i = 0; i < 6; i++) {
      profile = applyEventToTasteProfile(profile, {
        eventType: 'track_completed',
        trackId: `youtube:ml_${i}`,
        artist: 'Vineeth Sreenivasan',
        language: 'malayalam',
      });
      profile = applyEventToTasteProfile(profile, {
        eventType: 'track_liked',
        trackId: `youtube:ml_${i}`,
        artist: 'Vineeth Sreenivasan',
        language: 'malayalam',
      });
    }

    // Brief Hindi session
    profile = applyEventToTasteProfile(profile, {
      eventType: 'track_started',
      trackId: 'youtube:hi_1',
      artist: 'Arijit Singh',
      language: 'hindi',
    });

    const session: SessionContext = {
      recentArtists: { 'arijit singh': 2.0 },
      recentLanguages: { hindi: 2.0 },
      recentGenres: {},
      recentlyPlayedIds: new Set(['youtube:hi_1']),
    };

    const candidates: TrackDTO[] = [
      makeTrack({ id: 'youtube:ml_new', title: 'Malayalam Melody', artist: 'Vineeth Sreenivasan', genre: 'malayalam' }),
      makeTrack({ id: 'youtube:hi_new', title: 'Hindi Track', artist: 'Arijit Singh', genre: 'hindi' }),
      makeTrack({ id: 'youtube:en_new', title: 'English Indie', artist: 'Aurora', genre: 'english' }),
    ];

    const longTermFeed = rankRecommendations(candidates, profile, session, { mode: 'long_term', limit: 3 });
    const sessionFeed = rankRecommendations(candidates, profile, session, { mode: 'session', limit: 3 });

    expect(longTermFeed[0].id).toBe('youtube:ml_new');
    expect(longTermFeed[0].whyThisSong).toContain('Vineeth Sreenivasan');
    expect(sessionFeed[0].id).toBe('youtube:hi_new');
  });

  it('excludes blocked artists and hidden/disliked tracks and caps artist repetition', () => {
    let profile = createEmptyTasteProfile();
    profile = applyEventToTasteProfile(profile, { eventType: 'artist_blocked', artist: 'Blocked Artist' });
    profile = applyEventToTasteProfile(profile, {
      eventType: 'track_hidden_from_recommendations',
      trackId: 'youtube:hidden_1',
    });
    profile = applyEventToTasteProfile(profile, {
      eventType: 'track_liked',
      trackId: 'youtube:fav_1',
      artist: 'Top Artist',
    });

    const session: SessionContext = {
      recentArtists: {},
      recentLanguages: {},
      recentGenres: {},
      recentlyPlayedIds: new Set(),
    };

    const candidates: TrackDTO[] = [
      makeTrack({ id: 'youtube:blocked_1', artist: 'Blocked Artist' }),
      makeTrack({ id: 'youtube:hidden_1', artist: 'Top Artist' }),
      makeTrack({ id: 'youtube:t1', artist: 'Top Artist' }),
      makeTrack({ id: 'youtube:t2', artist: 'Top Artist' }),
      makeTrack({ id: 'youtube:t3', artist: 'Top Artist' }),
      makeTrack({ id: 'youtube:other', artist: 'Another Artist' }),
    ];

    const ranked = rankRecommendations(candidates, profile, session, { maxPerArtist: 2, limit: 10 });
    const ids = ranked.map((r) => r.id);
    expect(ids).not.toContain('youtube:blocked_1');
    expect(ids).not.toContain('youtube:hidden_1');
    expect(ranked.filter((r) => r.artist === 'Top Artist').length).toBeLessThanOrEqual(2);
  });

  it('computes offline evaluation metrics (Precision@K, Recall@K, NDCG@K)', () => {
    const relevant = new Set(['youtube:a', 'youtube:b']);
    const recs = [makeTrack({ id: 'youtube:a' }), makeTrack({ id: 'youtube:x' }), makeTrack({ id: 'youtube:b' })];
    const metrics = evaluateRecommendations(relevant, recs, 3);
    expect(metrics.precisionAtK).toBeCloseTo(2 / 3, 2);
    expect(metrics.recallAtK).toBe(1);
    expect(metrics.ndcgAtK).toBeGreaterThan(0.8);
  });
});
