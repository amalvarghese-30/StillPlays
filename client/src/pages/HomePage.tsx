import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, Link2, ListMusic, Play, Radio, Sparkles, WifiOff, X } from 'lucide-react';
import type { PlaylistSummary, Track } from '../types/music';
import { apiRequest } from '../services/api';
import { useAuthStore } from '../stores/useAuthStore';
import { usePlayerStore } from '../stores/usePlayerStore';
import { usePreferencesStore } from '../stores/usePreferencesStore';
import { useDownloadStore } from '../stores/useDownloadStore';
import { getTimeGreeting } from '../utils/format';
import { MediaCard } from '../components/common/MediaCard';
import { TrackRow } from '../components/common/TrackRow';
import { PlaylistPickerModal } from '../components/common/PlaylistPickerModal';
import { ImportPlaylistSection } from '../components/playlists/ImportPlaylistSection';

type HomeFilter = 'all' | 'music' | 'radio' | 'chill' | 'workout' | 'focus';

const HOME_FILTERS: Array<{ id: HomeFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'music', label: 'Music' },
  { id: 'radio', label: 'Radio' },
  { id: 'chill', label: 'Chill' },
  { id: 'workout', label: 'Workout' },
  { id: 'focus', label: 'Focus' },
];

interface HomeFeedResponse {
  featured?: Track;
  continueListening: Track[];
  recentlyPlayed: Track[];
  heavyRotation: Track[];
  madeForYou: Track[];
  newDiscoveries: Track[];
  exploreSections: Array<{ title: string; items: unknown[] }>;
  moods: Array<{ title: string; params?: string }>;
  favouriteArtists: Array<{ name: string; artwork: string; provider: string; id: string }>;
}

export function HomePage() {
  const [data, setData] = useState<HomeFeedResponse | null>(null);
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([]);
  const [filter, setFilter] = useState<HomeFilter>('all');
  const [loading, setLoading] = useState(true);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const user = useAuthStore((s) => s.user);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const offlineMode = usePreferencesStore((s) => s.offlineMode);
  const offlineTracks = useDownloadStore((s) => s.offlineTracks);
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiRequest<HomeFeedResponse>('/api/discovery/home').catch(() => null),
      apiRequest<{ playlists: PlaylistSummary[] }>('/api/playlists').catch(() => ({ playlists: [] })),
    ]).then(([homeRes, plRes]) => {
      if (cancelled) return;
      if (homeRes) setData(homeRes);
      setPlaylists(plRes?.playlists || []);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-8 py-4">
        <div className="h-56 animate-pulse rounded-3xl bg-white/5" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-2xl bg-white/5" />
          ))}
        </div>
      </div>
    );
  }

  const featured = data?.featured;
  const firstName = (user?.displayName || user?.username || '').trim().split(/\s+/)[0] || '';
  const greetingText = firstName ? `${getTimeGreeting()}, ${firstName}` : getTimeGreeting();
  const pinnedIds = (() => {
    try {
      return new Set<string>(JSON.parse(localStorage.getItem('sw_pinned_playlists') || '[]'));
    } catch {
      return new Set<string>();
    }
  })();

  const quickPlaylists = [...playlists]
    .sort((a, b) => Number(pinnedIds.has(b.id)) - Number(pinnedIds.has(a.id)))
    .slice(0, 5);

  const dailyMixPool = [
    ...(data?.madeForYou || []),
    ...(data?.heavyRotation || []),
    ...(data?.newDiscoveries || []),
  ];
  const dailyMixes = [
    { id: 'mix-1', title: 'Daily Mix 1', subtitle: 'Your Heavy Rotation & Favorites', tracks: dailyMixPool.slice(0, 12) },
    { id: 'mix-2', title: 'Daily Mix 2', subtitle: 'Chill & Late Night Vibes', tracks: dailyMixPool.slice(4, 16) },
    { id: 'mix-3', title: 'Daily Mix 3', subtitle: 'Fresh Discoveries', tracks: (data?.newDiscoveries || dailyMixPool).slice(0, 12) },
    { id: 'mix-4', title: 'Discover Weekly', subtitle: 'Tracks outside your heavy rotation', tracks: [...dailyMixPool].reverse().slice(0, 12) },
    { id: 'mix-5', title: 'Release Radar', subtitle: 'New drops & trending cuts', tracks: (data?.newDiscoveries || []).slice(0, 10) },
  ].filter((m) => m.tracks.length > 0);

  if (offlineMode) {
    return (
      <div className="space-y-6 pb-8">
        <div className="flex items-center justify-between rounded-3xl border border-amber-400/25 bg-amber-500/10 p-5">
          <div className="flex items-center gap-3">
            <WifiOff className="h-5 w-5 text-amber-300" />
            <div>
              <h1 className="font-display text-lg font-bold">Offline Mode Active</h1>
              <p className="text-xs text-sw-muted">Showing only tracks saved locally for offline playback.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/offline')}
            className="rounded-full bg-white/10 px-4 py-2 text-xs font-semibold hover:bg-white/20"
          >
            Manage Downloads
          </button>
        </div>
        {offlineTracks.length === 0 ? (
          <p className="rounded-3xl border border-dashed border-white/10 p-8 text-center text-sm text-sw-muted">
            No offline tracks downloaded yet.
          </p>
        ) : (
          <div className="sw-surface-card rounded-3xl p-3">
            {offlineTracks.map((rec, idx) => (
              <TrackRow
                key={rec.trackId}
                track={rec.track}
                index={idx}
                queueContext={offlineTracks.map((o) => o.track)}
                compact
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-8">
      {/* Editorial Greeting + Quick Filters */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-300">
              StillWorks Lounge
            </p>
            <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
              {greetingText}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => navigate('/radio')}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold transition active:scale-95 hover:bg-white/20"
          >
            <Radio className="h-3.5 w-3.5 text-violet-300" /> Launch Personal Radio
          </button>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {HOME_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setFilter(f.id);
                if (f.id === 'radio') navigate('/radio');
              }}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition active:scale-95 ${
                filter === f.id
                  ? 'bg-violet-600 text-white'
                  : 'border border-white/10 bg-white/5 text-sw-muted hover:bg-white/10 hover:text-sw-text'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Quick-Access 2-Column Top Grid + Import Playlist CTA */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => navigate('/liked')}
            className="sw-surface-card group flex items-center gap-3 overflow-hidden rounded-2xl p-2 text-left transition active:scale-[0.98] hover:bg-white/10"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-rose-500 text-white">
              <Heart className="h-5 w-5 fill-current" />
            </div>
            <span className="truncate text-sm font-semibold">Liked Songs</span>
          </button>
          {quickPlaylists.map((pl) => (
            <button
              key={pl.id}
              type="button"
              onClick={() => navigate(`/playlist/${pl.id}`)}
              className="sw-surface-card group flex items-center gap-3 overflow-hidden rounded-2xl p-2 text-left transition active:scale-[0.98] hover:bg-white/10"
            >
              <img
                src={pl.artwork || '/stillworks-play-logo.webp'}
                alt={pl.name}
                className="h-12 w-12 shrink-0 rounded-xl object-cover"
              />
              <span className="truncate text-sm font-semibold">{pl.name}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="sw-surface-card group relative flex items-center gap-3 overflow-hidden rounded-2xl border border-violet-400/25 bg-gradient-to-r from-violet-600/15 via-fuchsia-600/10 to-emerald-500/10 p-2 text-left transition active:scale-[0.98] hover:border-violet-400/50"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-md transition-transform group-hover:scale-105">
              <Link2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <span className="block truncate text-sm font-semibold">Import Playlist</span>
              <span className="block truncate text-[11px] text-sw-muted">Bring your playlists</span>
            </div>
          </button>
        </div>

        {featured && (
          <div className="sw-glass-panel relative overflow-hidden rounded-3xl p-6 sm:p-8">
            {featured.artwork && (
              <img
                src={featured.artwork}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute right-0 top-0 h-full w-1/2 object-cover opacity-20 blur-2xl"
              />
            )}
            <div className="relative z-10 flex flex-col items-start gap-6 sm:flex-row sm:items-center">
              <img
                src={featured.artwork || '/stillworks-play-logo.webp'}
                alt={featured.title}
                className="h-36 w-36 shrink-0 rounded-2xl object-cover shadow-artwork sm:h-44 sm:w-44"
              />
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/20 px-3 py-1 text-[11px] font-semibold text-violet-200">
                  <Sparkles className="h-3 w-3" /> Featured in Your Space
                </span>
                <h2 className="mt-3 truncate font-display text-2xl font-bold sm:text-3xl">
                  {featured.title}
                </h2>
                <p className="mt-1 truncate text-sm text-sw-muted">
                  {featured.artist} • {featured.album}
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => void playTrack(featured, data?.madeForYou || [featured])}
                    className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-black shadow-lg transition hover:scale-105"
                  >
                    <Play className="h-4 w-4 fill-current" /> Play Now
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/search?q=${encodeURIComponent(featured.artist)}`)}
                    className="rounded-full border border-white/15 bg-white/10 px-5 py-2.5 text-sm font-medium hover:bg-white/20"
                  >
                    More by Artist
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Continue Listening (Compact Grid) */}
      {data && data.continueListening.length > 0 && (
        <section>
          <h2 className="mb-4 font-display text-xl font-bold">Continue Listening</h2>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {data.continueListening.map((track) => (
              <button
                key={`cont-${track.id}`}
                type="button"
                onClick={() => void playTrack(track, data.continueListening)}
                className="sw-surface-card group flex items-center gap-3 rounded-2xl p-2.5 text-left transition hover:bg-white/10"
              >
                <img
                  src={track.artwork || '/stillworks-play-logo.webp'}
                  alt={track.title}
                  className="h-14 w-14 shrink-0 rounded-xl object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{track.title}</p>
                  <p className="truncate text-xs text-sw-muted">{track.artist}</p>
                </div>
                <Play className="mr-2 h-4 w-4 shrink-0 text-violet-300 opacity-0 transition group-hover:opacity-100" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Daily Mixes & Discover Weekly / Release Radar */}
      {dailyMixes.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Daily Mixes &amp; Discovery</h2>
            <span className="text-xs text-sw-muted">Curated for your taste</span>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {dailyMixes.map((mix) => (
              <MediaCard
                key={mix.id}
                title={mix.title}
                subtitle={mix.subtitle}
                artwork={mix.tracks[0]?.artwork || ''}
                onClick={() =>
                  void playTrack(mix.tracks[0], mix.tracks, 0, {
                    label: mix.title,
                    sublabel: mix.subtitle,
                    route: '/',
                  })
                }
              />
            ))}
          </div>
        </section>
      )}

      {/* Made For You (Horizontal Carousel) */}
      {data && data.madeForYou.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Made For You</h2>
            <button
              type="button"
              onClick={() => navigate('/explore')}
              className="text-xs font-semibold text-violet-300 hover:underline"
            >
              Explore All
            </button>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {data.madeForYou.map((track) => (
              <MediaCard
                key={`mfy-${track.id}`}
                title={track.title}
                subtitle={track.artist}
                artwork={track.artwork}
                provider={track.provider}
                onClick={() => void playTrack(track, data.madeForYou)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Favourite Artists (Circles) */}
      {data && data.favouriteArtists.length > 0 && (
        <section>
          <h2 className="mb-4 font-display text-xl font-bold">Favourite Artists</h2>
          <div className="flex gap-5 overflow-x-auto pb-2">
            {data.favouriteArtists.map((art) => (
              <MediaCard
                key={art.id}
                title={art.name}
                subtitle="Artist"
                artwork={art.artwork}
                rounded="circle"
                onClick={() => navigate(`/artist/${encodeURIComponent(art.id)}`)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Your Playlists on Home */}
      {playlists.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Your Playlists</h2>
            <button
              type="button"
              onClick={() => navigate('/playlists')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-300 hover:underline"
            >
              <ListMusic className="h-3.5 w-3.5" /> View All
            </button>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {playlists.slice(0, 10).map((pl) => (
              <MediaCard
                key={`home-pl-${pl.id}`}
                title={pl.name}
                subtitle={`${pl.trackCount} tracks`}
                artwork={pl.artwork || '/stillworks-play-logo.webp'}
                onClick={() => navigate(`/playlist/${pl.id}`)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Heavy Rotation + New Discoveries */}
      {data && data.newDiscoveries.length > 0 && (
        <section>
          <h2 className="mb-4 font-display text-xl font-bold">New Discoveries</h2>
          <div className="sw-surface-card rounded-3xl p-3 sm:p-4">
            <div className="grid gap-1 lg:grid-cols-2">
              {data.newDiscoveries.slice(0, 10).map((track, idx) => (
                <TrackRow
                  key={`disc-${track.id}`}
                  track={track}
                  index={idx}
                  queueContext={data.newDiscoveries}
                  onAddToPlaylist={setPickerTrack}
                  compact
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Moods & Genres Pills */}
      {data && data.moods.length > 0 && (
        <section>
          <h2 className="mb-4 font-display text-xl font-bold">Explore Moods & Genres</h2>
          <div className="flex flex-wrap gap-2.5">
            {data.moods.slice(0, 14).map((m) => (
              <button
                key={m.title}
                type="button"
                onClick={() => navigate(`/search?q=${encodeURIComponent(m.title)}`)}
                className="sw-surface-card rounded-full px-4 py-2 text-xs font-semibold text-sw-text transition hover:border-violet-400/40 hover:bg-violet-500/15"
              >
                {m.title}
              </button>
            ))}
          </div>
        </section>
      )}

      <PlaylistPickerModal track={pickerTrack} onClose={() => setPickerTrack(null)} />

      {importModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setImportModalOpen(false)}
        >
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" />
          <div
            className="relative z-10 w-full max-w-2xl animate-[swLogoBreathe_0.35s_ease-out]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setImportModalOpen(false)}
              aria-label="Close import modal"
              className="absolute right-4 top-4 z-20 rounded-full bg-black/40 p-2 text-white/80 hover:bg-black/60 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <ImportPlaylistSection
              onImported={(pl) => {
                setPlaylists((prev) => [pl, ...prev]);
                window.setTimeout(() => setImportModalOpen(false), 900);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
