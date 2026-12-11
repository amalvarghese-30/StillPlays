import type { TrackDTO } from '../models/TrackSnapshot.js';
import type { RecommendationEventType } from '../models/RecommendationEvent.js';

export interface TasteProfileData {
  artistAffinities: Record<string, number>;
  genreAffinities: Record<string, number>;
  languageAffinities: Record<string, number>;
  blockedArtists: string[];
  hiddenTrackIds: string[];
  dislikedTrackIds: string[];
  preferredLanguages: string[];
  explorationWeight: number;
  learningPaused: boolean;
}

export interface SessionContext {
  recentArtists: Record<string, number>;
  recentLanguages: Record<string, number>;
  recentGenres: Record<string, number>;
  recentlyPlayedIds: Set<string>;
}

export interface RankedTrack extends TrackDTO {
  recommendationScore?: number;
  whyThisSong?: string;
}

export function createEmptyTasteProfile(): TasteProfileData {
  return {
    artistAffinities: {},
    genreAffinities: {},
    languageAffinities: {},
    blockedArtists: [],
    hiddenTrackIds: [],
    dislikedTrackIds: [],
    preferredLanguages: [],
    explorationWeight: 0.35,
    learningPaused: false,
  };
}

const EVENT_DELTAS: Partial<Record<RecommendationEventType, number>> = {
  track_completed: 3.0,
  track_liked: 5.0,
  track_replayed: 2.5,
  artist_followed: 6.0,
  track_added_to_playlist: 3.5,
  track_added_to_queue: 2.0,
  track_played_next: 2.0,
  track_started: 0.3,
  track_skipped_early: -2.5,
  track_skipped_late: -0.4,
  track_unliked: -3.0,
  track_disliked: -6.0,
};

function decayMap(map: Record<string, number>, factor = 0.985): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(map)) {
    const decayed = v * factor;
    if (Math.abs(decayed) >= 0.05) {
      out[k] = Number(decayed.toFixed(4));
    }
  }
  return out;
}

function addAffinity(map: Record<string, number>, key: string | undefined, delta: number): void {
  if (!key) return;
  const norm = key.trim().toLowerCase();
  if (!norm || norm === 'unknown artist') return;
  const next = (map[norm] || 0) + delta;
  map[norm] = Math.max(-10, Math.min(100, Number(next.toFixed(4))));
}

export function applyEventToTasteProfile(
  profile: TasteProfileData,
  event: {
    eventType: RecommendationEventType;
    trackId?: string;
    artist?: string;
    genre?: string;
    language?: string;
  }
): TasteProfileData {
  const next: TasteProfileData = {
    ...profile,
    artistAffinities: { ...profile.artistAffinities },
    genreAffinities: { ...profile.genreAffinities },
    languageAffinities: { ...profile.languageAffinities },
    blockedArtists: [...profile.blockedArtists],
    hiddenTrackIds: [...profile.hiddenTrackIds],
    dislikedTrackIds: [...profile.dislikedTrackIds],
    preferredLanguages: [...profile.preferredLanguages],
  };

  if (event.eventType === 'artist_blocked' && event.artist) {
    const norm = event.artist.trim().toLowerCase();
    if (norm && !next.blockedArtists.includes(norm)) {
      next.blockedArtists.push(norm);
    }
    delete next.artistAffinities[norm];
    return next;
  }

  if (event.eventType === 'track_hidden_from_recommendations' && event.trackId) {
    if (!next.hiddenTrackIds.includes(event.trackId)) {
      next.hiddenTrackIds.push(event.trackId);
    }
    return next;
  }

  if (event.eventType === 'track_disliked' && event.trackId) {
    if (!next.dislikedTrackIds.includes(event.trackId)) {
      next.dislikedTrackIds.push(event.trackId);
    }
  }

  if (next.learningPaused) return next;

  const delta = EVENT_DELTAS[event.eventType] ?? 0;
  if (delta === 0) return next;

  // Mild decay preserves long-term multi-language taste while allowing gradual adaptation
  next.artistAffinities = decayMap(next.artistAffinities, 0.99);
  next.genreAffinities = decayMap(next.genreAffinities, 0.99);
  next.languageAffinities = decayMap(next.languageAffinities, 0.992);

  const primaryArtist = event.artist?.split(',')[0]?.trim();
  addAffinity(next.artistAffinities, primaryArtist, delta);
  addAffinity(next.genreAffinities, event.genre, delta * 0.7);
  addAffinity(next.languageAffinities, event.language, delta * 0.8);

  return next;
}

export function inferLanguageFromTrack(track: Pick<TrackDTO, 'title' | 'album' | 'genre'>): string | undefined {
  const hay = `${track.title} ${track.album} ${track.genre || ''}`.toLowerCase();
  if (/\b(malayalam|mollywood)\b/.test(hay)) return 'malayalam';
  if (/\b(hindi|bollywood)\b/.test(hay)) return 'hindi';
  if (/\b(tamil|kollywood)\b/.test(hay)) return 'tamil';
  if (/\b(telugu|tollywood)\b/.test(hay)) return 'telugu';
  if (/\b(punjabi)\b/.test(hay)) return 'punjabi';
  if (track.genre) return track.genre.toLowerCase();
  return undefined;
}

export function rankRecommendations(
  candidates: TrackDTO[],
  profile: TasteProfileData,
  session: SessionContext,
  options: {
    mode?: 'long_term' | 'session' | 'discovery';
    maxPerArtist?: number;
    limit?: number;
  } = {}
): RankedTrack[] {
  const mode = options.mode || 'long_term';
  const maxPerArtist = options.maxPerArtist ?? 2;
  const limit = options.limit ?? 12;

  const blockedSet = new Set(profile.blockedArtists.map((a) => a.toLowerCase()));
  const hiddenSet = new Set(profile.hiddenTrackIds);
  const dislikedSet = new Set(profile.dislikedTrackIds);
  const preferredLangs = new Set(profile.preferredLanguages.map((l) => l.toLowerCase()));

  const seenIds = new Set<string>();
  const scored: RankedTrack[] = [];

  for (const track of candidates) {
    if (!track?.id || seenIds.has(track.id)) continue;
    seenIds.add(track.id);

    if (hiddenSet.has(track.id) || dislikedSet.has(track.id)) continue;

    const primaryArtist = track.artist.split(',')[0].trim().toLowerCase();
    if (blockedSet.has(primaryArtist)) continue;

    const lang = inferLanguageFromTrack(track);
    const genre = track.genre?.toLowerCase();

    const longArtistScore = profile.artistAffinities[primaryArtist] || 0;
    const longLangScore = lang ? profile.languageAffinities[lang] || 0 : 0;
    const longGenreScore = genre ? profile.genreAffinities[genre] || 0 : 0;

    const sessionArtistScore = session.recentArtists[primaryArtist] || 0;
    const sessionLangScore = lang ? session.recentLanguages[lang] || 0 : 0;

    const repeatPenalty = session.recentlyPlayedIds.has(track.id) ? -4.5 : 0;
    const prefLangBonus = lang && preferredLangs.has(lang) ? 3.0 : 0;
    const noveltyBonus =
      longArtistScore === 0 && !session.recentlyPlayedIds.has(track.id)
        ? profile.explorationWeight * 4.0
        : 0;

    let total = 0;
    let reason = 'Recommended for your StillWorks mix';

    if (mode === 'session') {
      total =
        sessionArtistScore * 2.2 +
        sessionLangScore * 2.0 +
        Math.min(2.5, longArtistScore * 0.08) +
        repeatPenalty +
        prefLangBonus;
      if (sessionArtistScore > 0) reason = `Matches your current listening session (${track.artist})`;
      else if (sessionLangScore > 0) reason = `Fits your active ${lang} session`;
    } else if (mode === 'discovery') {
      total =
        noveltyBonus * 1.8 +
        longLangScore * 0.7 +
        longGenreScore * 0.8 +
        prefLangBonus +
        repeatPenalty * 1.5;
      reason = 'Fresh discovery aligned with your taste profile';
    } else {
      // Long-term personalized blend: long-term profile dominates, session stays secondary
      total =
        longArtistScore * 1.6 +
        longLangScore * 1.4 +
        longGenreScore * 1.1 +
        sessionArtistScore * 0.3 +
        sessionLangScore * 0.25 +
        noveltyBonus +
        prefLangBonus +
        repeatPenalty;

      if (longArtistScore >= 3) {
        reason = `Because you listen to ${track.artist.split(',')[0].trim()}`;
      } else if (longLangScore >= 2 && lang) {
        reason = `Matches your long-term ${lang} affinity`;
      } else if (noveltyBonus > 1.2) {
        reason = 'New discovery tailored to your exploration level';
      }
    }

    scored.push({
      ...track,
      recommendationScore: Number(total.toFixed(3)),
      whyThisSong: reason,
    });
  }

  scored.sort((a, b) => (b.recommendationScore || 0) - (a.recommendationScore || 0));

  // Enforce diversity cap (max N tracks per artist per row)
  const artistCounts = new Map<string, number>();
  const diverse: RankedTrack[] = [];
  for (const t of scored) {
    const artistKey = t.artist.split(',')[0].trim().toLowerCase();
    const cnt = artistCounts.get(artistKey) || 0;
    if (cnt >= maxPerArtist) continue;
    artistCounts.set(artistKey, cnt + 1);
    diverse.push(t);
    if (diverse.length >= limit) break;
  }

  return diverse;
}

export function evaluateRecommendations(
  relevantTrackIds: Set<string>,
  recommended: TrackDTO[],
  k = 10
): {
  precisionAtK: number;
  recallAtK: number;
  ndcgAtK: number;
  artistRepetitionRate: number;
} {
  const topK = recommended.slice(0, k);
  if (topK.length === 0) {
    return { precisionAtK: 0, recallAtK: 0, ndcgAtK: 0, artistRepetitionRate: 0 };
  }

  let hits = 0;
  let dcg = 0;
  const artistSeen = new Set<string>();

  topK.forEach((t, idx) => {
    artistSeen.add(t.artist.split(',')[0].trim().toLowerCase());
    if (relevantTrackIds.has(t.id)) {
      hits++;
      dcg += 1 / Math.log2(idx + 2);
    }
  });

  const idealHits = Math.min(relevantTrackIds.size, topK.length);
  let idcg = 0;
  for (let i = 0; i < idealHits; i++) {
    idcg += 1 / Math.log2(i + 2);
  }

  return {
    precisionAtK: Number((hits / topK.length).toFixed(4)),
    recallAtK: relevantTrackIds.size > 0 ? Number((hits / relevantTrackIds.size).toFixed(4)) : 0,
    ndcgAtK: idcg > 0 ? Number((dcg / idcg).toFixed(4)) : 0,
    artistRepetitionRate: Number(((topK.length - artistSeen.size) / topK.length).toFixed(4)),
  };
}
