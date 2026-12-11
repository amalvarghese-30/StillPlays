import { ListeningHistory } from '../models/ListeningHistory.js';
import { Song } from '../models/Song.js';
import { Artist } from '../models/Artist.js';
import { UserTasteProfile } from '../models/UserTasteProfile.js';
import type { TrackDTO } from '../models/TrackSnapshot.js';
import { providerRegistry } from '../providers/ProviderRegistry.js';
import { getYtExploreSections } from '../providers/youtube/YouTubeMusicMetadata.js';
import { providerCache } from './CacheService.js';
import {
  createEmptyTasteProfile,
  inferLanguageFromTrack,
  rankRecommendations,
  type RankedTrack,
  type SessionContext,
  type TasteProfileData,
} from './TasteProfileRanker.js';

export interface HomeFeedData {
  featured?: TrackDTO;
  continueListening: TrackDTO[];
  recentlyPlayed: TrackDTO[];
  heavyRotation: TrackDTO[];
  madeForYou: RankedTrack[];
  sessionMix?: RankedTrack[];
  newDiscoveries: RankedTrack[];
  exploreSections: Array<{ title: string; items: unknown[] }>;
  moods: Array<{ title: string; params?: string }>;
  favouriteArtists: Array<{ name: string; artwork: string; provider: string; id: string }>;
}

export async function buildPersonalizedHomeFeed(userId: string): Promise<HomeFeedData> {
  const [recentDocs, heavyDocs, likedDocs, savedArtists, profileDoc] = await Promise.all([
    ListeningHistory.find({ userId }).sort({ playedAt: -1 }).limit(30),
    ListeningHistory.aggregate([
      { $match: { userId } },
      { $group: { _id: '$trackSnapshot.id', count: { $sum: 1 }, track: { $first: '$trackSnapshot' } } },
      { $sort: { count: -1 } },
      { $limit: 12 },
    ]).catch(() => []),
    Song.find({ likedBy: userId }).sort({ updatedAt: -1 }).limit(15),
    Artist.find({ savedBy: userId }).limit(12),
    UserTasteProfile.findOne({ userId }).lean().catch(() => null),
  ]);

  const seenRecent = new Set<string>();
  const recentlyPlayed: TrackDTO[] = [];
  for (const doc of recentDocs) {
    if (doc.trackSnapshot?.id && !seenRecent.has(doc.trackSnapshot.id)) {
      seenRecent.add(doc.trackSnapshot.id);
      recentlyPlayed.push(doc.trackSnapshot);
    }
  }

  const heavyRotation: TrackDTO[] = heavyDocs.map((h: { track: TrackDTO }) => h.track);

  // Build persistent long-term profile (supplemented from liked/heavy history if cold)
  const profile: TasteProfileData = profileDoc
    ? {
        artistAffinities: (profileDoc.artistAffinities as Record<string, number>) || {},
        genreAffinities: (profileDoc.genreAffinities as Record<string, number>) || {},
        languageAffinities: (profileDoc.languageAffinities as Record<string, number>) || {},
        blockedArtists: profileDoc.blockedArtists || [],
        hiddenTrackIds: profileDoc.hiddenTrackIds || [],
        dislikedTrackIds: profileDoc.dislikedTrackIds || [],
        preferredLanguages: profileDoc.preferredLanguages || [],
        explorationWeight: profileDoc.explorationWeight ?? 0.35,
        learningPaused: Boolean(profileDoc.learningPaused),
      }
    : createEmptyTasteProfile();

  for (const liked of likedDocs) {
    const a = liked.artist?.split(',')[0]?.trim().toLowerCase();
    if (a && !(a in profile.artistAffinities)) profile.artistAffinities[a] = 4.0;
  }
  for (const heavy of heavyRotation.slice(0, 6)) {
    const a = heavy.artist?.split(',')[0]?.trim().toLowerCase();
    if (a && !(a in profile.artistAffinities)) profile.artistAffinities[a] = 3.0;
    const lang = inferLanguageFromTrack(heavy);
    if (lang && !(lang in profile.languageAffinities)) profile.languageAffinities[lang] = 2.5;
  }

  // Build short-term session context from last 6 tracks (never overwrites long-term taste)
  const session: SessionContext = {
    recentArtists: {},
    recentLanguages: {},
    recentGenres: {},
    recentlyPlayedIds: new Set(recentlyPlayed.slice(0, 12).map((t) => t.id)),
  };
  for (const t of recentlyPlayed.slice(0, 6)) {
    const a = t.artist.split(',')[0].trim().toLowerCase();
    if (a) session.recentArtists[a] = (session.recentArtists[a] || 0) + 1.5;
    const lang = inferLanguageFromTrack(t);
    if (lang) session.recentLanguages[lang] = (session.recentLanguages[lang] || 0) + 1.5;
    if (t.genre) {
      const g = t.genre.toLowerCase();
      session.recentGenres[g] = (session.recentGenres[g] || 0) + 1.0;
    }
  }

  const ytProvider = providerRegistry.get('youtube');
  const jsProvider = providerRegistry.get('jiosaavn');
  const localProvider = providerRegistry.get('local');

  const cacheKey = `home:explore`;
  let explore = providerCache.get<{
    sections: Array<{ title: string; items: unknown[] }>;
    moods: Array<{ title: string; params?: string }>;
  }>(cacheKey);

  if (!explore) {
    explore = await getYtExploreSections().catch(() => ({ sections: [], moods: [] }));
    if (explore.sections.length > 0) {
      providerCache.set(cacheKey, explore, 1000 * 60 * 15);
    }
  }

  // Multi-seed candidate generation (long-term heavy/liked + session seed)
  const longTermYtSeed =
    likedDocs.find((d) => d.provider === 'youtube')?.providerTrackId ||
    heavyRotation.find((t) => t.provider === 'youtube')?.providerTrackId;
  const sessionYtSeed = recentlyPlayed.find((t) => t.provider === 'youtube')?.providerTrackId;
  const longTermJsSeed =
    likedDocs.find((d) => d.provider === 'jiosaavn')?.providerTrackId ||
    heavyRotation.find((t) => t.provider === 'jiosaavn')?.providerTrackId;
  const sessionJsSeed = recentlyPlayed.find((t) => t.provider === 'jiosaavn')?.providerTrackId;

  const [ytLongRecs, ytSessionRecs, jsLongRecs, jsSessionRecs, localRecs] = await Promise.all([
    ytProvider?.getRecommendations(longTermYtSeed).catch(() => []) ?? [],
    sessionYtSeed && sessionYtSeed !== longTermYtSeed
      ? ytProvider?.getRecommendations(sessionYtSeed).catch(() => []) ?? []
      : Promise.resolve([]),
    jsProvider?.getRecommendations(longTermJsSeed).catch(() => []) ?? [],
    sessionJsSeed && sessionJsSeed !== longTermJsSeed
      ? jsProvider?.getRecommendations(sessionJsSeed).catch(() => []) ?? []
      : Promise.resolve([]),
    localProvider?.getRecommendations().catch(() => []) ?? [],
  ]);

  const allCandidates: TrackDTO[] = [
    ...ytLongRecs,
    ...jsLongRecs,
    ...localRecs,
    ...ytSessionRecs,
    ...jsSessionRecs,
  ];

  const madeForYou = rankRecommendations(allCandidates, profile, session, {
    mode: 'long_term',
    maxPerArtist: 2,
    limit: 16,
  });

  const sessionMix = rankRecommendations([...ytSessionRecs, ...jsSessionRecs, ...allCandidates], profile, session, {
    mode: 'session',
    maxPerArtist: 2,
    limit: 12,
  });

  const newDiscoveries = rankRecommendations(allCandidates, profile, session, {
    mode: 'discovery',
    maxPerArtist: 2,
    limit: 16,
  });

  const favArtistMap = new Map<
    string,
    { name: string; artwork: string; provider: string; id: string }
  >();
  for (const a of savedArtists) {
    favArtistMap.set(a.name.toLowerCase(), {
      name: a.name,
      artwork: a.artwork,
      provider: a.provider,
      id: `${a.provider}:${a.providerArtistId}`,
    });
  }
  for (const t of [...recentlyPlayed, ...heavyRotation]) {
    const key = t.artist.split(',')[0].trim().toLowerCase();
    if (key && key !== 'unknown artist' && !favArtistMap.has(key) && t.artistId) {
      favArtistMap.set(key, {
        name: t.artist.split(',')[0].trim(),
        artwork: t.artwork,
        provider: t.provider,
        id: `${t.provider}:${t.artistId}`,
      });
    }
  }

  const featured =
    recentlyPlayed[0] ||
    (likedDocs[0]
      ? {
          id: `${likedDocs[0].provider}:${likedDocs[0].providerTrackId}`,
          provider: likedDocs[0].provider,
          providerTrackId: likedDocs[0].providerTrackId,
          title: likedDocs[0].title,
          artist: likedDocs[0].artist,
          album: likedDocs[0].album,
          artwork: likedDocs[0].artwork,
          duration: likedDocs[0].duration,
          playbackType: likedDocs[0].playbackType,
          playbackAvailability: likedDocs[0].playbackAvailability,
          downloadAvailability: likedDocs[0].downloadAvailability,
          lyricsAvailability: likedDocs[0].lyricsAvailability,
        }
      : madeForYou[0] || ytLongRecs[0] || jsLongRecs[0]);

  return {
    featured,
    continueListening: recentlyPlayed.slice(0, 6),
    recentlyPlayed: recentlyPlayed.slice(0, 12),
    heavyRotation: heavyRotation.slice(0, 10),
    madeForYou,
    sessionMix,
    newDiscoveries,
    exploreSections: explore.sections,
    moods: explore.moods,
    favouriteArtists: Array.from(favArtistMap.values()).slice(0, 12),
  };
}
