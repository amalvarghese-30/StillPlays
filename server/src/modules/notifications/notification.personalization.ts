import type { Types } from 'mongoose';
import { ListeningHistory } from '../../models/ListeningHistory.js';
import { Playlist } from '../../models/Playlist.js';
import { SearchHistory } from '../../models/SearchHistory.js';
import { Song } from '../../models/Song.js';
import type { TrackDTO } from '../../models/TrackSnapshot.js';
import { providerRegistry } from '../../providers/ProviderRegistry.js';
import type { IGuestNotificationProfile } from './notification.models.js';
import { getLocalHourForTimezone } from './notification.scheduler.js';
import { NOTIFICATION_TEMPLATES } from './notification.templates.js';
import type { NotificationPayloadData, NotificationTemplateDef } from './notification.types.js';

export interface CandidateNotification {
  template: NotificationTemplateDef;
  vars: Record<string, string>;
  artwork: string;
  dedupKey: string;
  payload: NotificationPayloadData;
  score: number;
}

function getMoodPeriod(hour: number): 'morning' | 'evening' | 'night' | 'focus' {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'focus';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'night';
}

export async function buildUserCandidates(params: {
  userId: Types.ObjectId;
  timezone: string;
  notInterestedKeys: string[];
}): Promise<CandidateNotification[]> {
  const { userId, timezone, notInterestedKeys } = params;
  const blocked = new Set(notInterestedKeys);

  const [history, playlists, searches, likedSongs] = await Promise.all([
    ListeningHistory.find({ userId }).sort({ playedAt: -1 }).limit(60).lean(),
    Playlist.find({ userId }).sort({ updatedAt: -1 }).limit(10).lean(),
    SearchHistory.find({ userId }).sort({ searchedAt: -1 }).limit(15).lean(),
    Song.find({ likedBy: userId }).sort({ updatedAt: -1 }).limit(25).lean(),
  ]);

  const artistCounts = new Map<string, number>();
  const skippedIds = new Set<string>();
  const playedIds = new Set<string>();

  for (const h of history) {
    const key = `${h.provider}:${h.providerTrackId}`;
    playedIds.add(key);
    if (!h.completed && h.durationListened > 0 && h.durationListened < 20) {
      skippedIds.add(key);
    }
    const artist = h.trackSnapshot?.artist?.split(',')[0]?.trim();
    if (artist && !blocked.has(`artist:${artist.toLowerCase()}`)) {
      artistCounts.set(artist, (artistCounts.get(artist) || 0) + (h.completed ? 2 : 1));
    }
  }
  for (const s of likedSongs) {
    const artist = s.artist?.split(',')[0]?.trim();
    if (artist && !blocked.has(`artist:${artist.toLowerCase()}`)) {
      artistCounts.set(artist, (artistCounts.get(artist) || 0) + 3);
    }
  }

  const topArtists = [...artistCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name);

  const candidates: CandidateNotification[] = [];

  // 1. Continuation candidate (most recent unfinished session > 25s)
  const unfinished = history.find(
    (h) =>
      !h.completed &&
      h.durationListened >= 25 &&
      !blocked.has(`track:${h.provider}:${h.providerTrackId}`)
  );
  if (unfinished?.trackSnapshot) {
    const tpl = NOTIFICATION_TEMPLATES.find((t) => t.id === 'continuation_resume');
    if (tpl) {
      candidates.push({
        template: tpl,
        vars: {
          track: unfinished.trackSnapshot.title,
          artist: unfinished.trackSnapshot.artist,
        },
        artwork: unfinished.trackSnapshot.artwork || '',
        dedupKey: `cont:${unfinished.provider}:${unfinished.providerTrackId}`,
        payload: {
          track: unfinished.trackSnapshot as unknown as Record<string, unknown>,
          reason: 'Resume unfinished track',
        },
        score: 90,
      });
    }
  }

  // 2. Playlist reminder (playlist not updated/used recently, with tracks)
  const favPlaylist = playlists.find(
    (p) => p.trackCount >= 3 && !blocked.has(`playlist:${String(p._id)}`)
  );
  if (favPlaylist) {
    const tpl = NOTIFICATION_TEMPLATES.find((t) => t.id === 'playlist_reminder_fav');
    if (tpl) {
      candidates.push({
        template: tpl,
        vars: { playlist: favPlaylist.name },
        artwork: favPlaylist.artwork || '',
        dedupKey: `pl:${String(favPlaylist._id)}`,
        payload: {
          playlistId: String(favPlaylist._id),
          playlistName: favPlaylist.name,
          route: `/playlist/${String(favPlaylist._id)}`,
          reason: 'Playlist reminder',
        },
        score: 72,
      });
    }
  }

  // 3. Re-engagement if inactive >= 2 days
  const lastPlay = history[0]?.playedAt;
  if (lastPlay && Date.now() - new Date(lastPlay).getTime() >= 2 * 24 * 60 * 60 * 1000) {
    const seedArtist = topArtists[0] || searches[0]?.query || 'Trending Hindi';
    const picked = await findVerifiedTrack(seedArtist, playedIds, skippedIds, blocked);
    if (picked) {
      const tpl = NOTIFICATION_TEMPLATES.find((t) => t.id === 're_engagement_warm');
      if (tpl) {
        candidates.push({
          template: tpl,
          vars: { track: picked.title, artist: picked.artist },
          artwork: picked.artwork || '',
          dedupKey: `reeng:${picked.id}`,
          payload: {
            track: picked as unknown as Record<string, unknown>,
            artistId: picked.artistId,
            artistName: picked.artist,
            reason: 'Inactivity re-engagement',
          },
          score: 78,
        });
      }
    }
  }

  // 4. Artist-based recommendation or taste match using verified catalogue
  const primaryArtist = topArtists[0] || searches[0]?.query;
  if (primaryArtist) {
    const picked = await findVerifiedTrack(primaryArtist, playedIds, skippedIds, blocked);
    if (picked) {
      const artistTpl = NOTIFICATION_TEMPLATES.find((t) => t.id === 'artist_release_new');
      const recTpl = NOTIFICATION_TEMPLATES.find((t) => t.id === 'rec_taste_match');
      if (artistTpl && topArtists[0]) {
        candidates.push({
          template: artistTpl,
          vars: { artist: topArtists[0], track: picked.title },
          artwork: picked.artwork || '',
          dedupKey: `artist:${topArtists[0].toLowerCase()}:${picked.id}`,
          payload: {
            track: picked as unknown as Record<string, unknown>,
            artistId: picked.artistId,
            artistName: topArtists[0],
            reason: `Top artist signal (${topArtists[0]})`,
          },
          score: 88,
        });
      }
      if (recTpl) {
        candidates.push({
          template: recTpl,
          vars: { track: picked.title, artist: picked.artist },
          artwork: picked.artwork || '',
          dedupKey: `rec:${picked.id}`,
          payload: {
            track: picked as unknown as Record<string, unknown>,
            artistId: picked.artistId,
            artistName: picked.artist,
            reason: 'Taste match',
          },
          score: 84,
        });
      }
    }
  }

  // 5. Mood or Trending fallback (works even for empty-history users)
  const localHour = getLocalHourForTimezone(timezone);
  const period = getMoodPeriod(localHour);
  const moodQuery =
    period === 'morning'
      ? 'morning uplifting acoustic'
      : period === 'focus'
        ? 'lofi instrumental focus'
        : period === 'evening'
          ? `${topArtists[0] || 'bollywood chill'} evening`
          : 'late night soft soul';
  const moodTrack = await findVerifiedTrack(moodQuery, new Set(), skippedIds, blocked);
  if (moodTrack) {
    const moodTpl = NOTIFICATION_TEMPLATES.find(
      (t) => t.category === 'mood' && t.moodPeriod === period
    );
    if (moodTpl) {
      candidates.push({
        template: moodTpl,
        vars: { track: moodTrack.title, artist: moodTrack.artist },
        artwork: moodTrack.artwork || '',
        dedupKey: `mood:${period}:${moodTrack.id}`,
        payload: {
          track: moodTrack as unknown as Record<string, unknown>,
          artistId: moodTrack.artistId,
          artistName: moodTrack.artist,
          reason: `Time-of-day mood (${period})`,
        },
        score: 70,
      });
    }
  }

  const trendingTrack = await findVerifiedTrack('trending top hits', playedIds, skippedIds, blocked);
  if (trendingTrack) {
    const trendTpl = NOTIFICATION_TEMPLATES.find((t) => t.id === 'trending_now');
    if (trendTpl) {
      candidates.push({
        template: trendTpl,
        vars: { track: trendingTrack.title, artist: trendingTrack.artist },
        artwork: trendingTrack.artwork || '',
        dedupKey: `trend:${trendingTrack.id}`,
        payload: {
          track: trendingTrack as unknown as Record<string, unknown>,
          artistId: trendingTrack.artistId,
          artistName: trendingTrack.artist,
          reason: 'Trending catalogue pick',
        },
        score: 62,
      });
    }
  }

  return candidates.sort((a, b) => b.score - a.score);
}

export async function buildGuestCandidates(
  guest: IGuestNotificationProfile
): Promise<CandidateNotification[]> {
  const blocked = new Set(guest.notInterestedKeys || []);
  const playedIds = new Set(guest.recentTrackIds || []);
  const seed =
    guest.recentArtists?.[0] ||
    guest.recentGenres?.[0] ||
    'popular chill hits';

  const candidates: CandidateNotification[] = [];
  const picked = await findVerifiedTrack(seed, playedIds, new Set(), blocked);
  if (picked) {
    const tpl =
      guest.recentArtists?.length > 0
        ? NOTIFICATION_TEMPLATES.find((t) => t.id === 'rec_taste_match')
        : NOTIFICATION_TEMPLATES.find((t) => t.id === 'discovery_genre');
    if (tpl) {
      candidates.push({
        template: tpl,
        vars: { track: picked.title, artist: picked.artist },
        artwork: picked.artwork || '',
        dedupKey: `guest:${picked.id}`,
        payload: {
          track: picked as unknown as Record<string, unknown>,
          artistId: picked.artistId,
          artistName: picked.artist,
          reason: 'Guest listening signal',
        },
        score: 80,
      });
    }
  }

  const period = getMoodPeriod(getLocalHourForTimezone(guest.quietHours.timezone));
  const moodTpl = NOTIFICATION_TEMPLATES.find(
    (t) => t.category === 'mood' && t.moodPeriod === period
  );
  if (moodTpl && picked) {
    candidates.push({
      template: moodTpl,
      vars: { track: picked.title, artist: picked.artist },
      artwork: picked.artwork || '',
      dedupKey: `guest-mood:${period}:${picked.id}`,
      payload: {
        track: picked as unknown as Record<string, unknown>,
        artistId: picked.artistId,
        artistName: picked.artist,
        reason: `Guest ${period} mood`,
      },
      score: 68,
    });
  }

  return candidates.sort((a, b) => b.score - a.score);
}

async function findVerifiedTrack(
  query: string,
  playedIds: Set<string>,
  skippedIds: Set<string>,
  blocked: Set<string>
): Promise<TrackDTO | null> {
  const providers: Array<'youtube' | 'jiosaavn'> = ['youtube', 'jiosaavn'];
  for (const pId of providers) {
    const provider = providerRegistry.get(pId);
    if (!provider) continue;
    try {
      const list = await provider.searchSongs(query, 8);
      const match = list.find(
        (t) =>
          !skippedIds.has(t.id) &&
          !blocked.has(`track:${t.id}`) &&
          !blocked.has(`artist:${t.artist.split(',')[0].trim().toLowerCase()}`) &&
          !playedIds.has(t.id)
      );
      if (match) return match;
      const fallback = list.find(
        (t) => !skippedIds.has(t.id) && !blocked.has(`track:${t.id}`)
      );
      if (fallback) return fallback;
    } catch {
      // try next provider
    }
  }
  return null;
}
