import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Compass, Play, Sparkles, TrendingUp } from 'lucide-react';
import type { AlbumSummary, ExternalPlaylistSummary, Track } from '../types/music';
import { apiRequest } from '../services/api';
import { usePlayerStore } from '../stores/usePlayerStore';
import { MediaCard } from '../components/common/MediaCard';
import { TrackRow } from '../components/common/TrackRow';
import { PlaylistPickerModal } from '../components/common/PlaylistPickerModal';

interface ExploreResponse {
  sections: Array<{
    title: string;
    items: Array<Track | AlbumSummary | ExternalPlaylistSummary>;
  }>;
  moods: Array<{ title: string }>;
  trendingJioSaavn: Track[];
  localHighlights: Track[];
}

export function ExplorePage() {
  const [data, setData] = useState<ExploreResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const navigate = useNavigate();

  useEffect(() => {
    apiRequest<ExploreResponse>('/api/discovery/explore')
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 py-4">
        <div className="h-12 w-56 animate-pulse rounded-2xl bg-white/5" />
        <div className="flex gap-4 overflow-hidden">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-48 w-44 shrink-0 animate-pulse rounded-2xl bg-white/5" />
          ))}
        </div>
      </div>
    );
  }

  const storyTracks = [
    ...(data?.trendingJioSaavn || []),
    ...(data?.localHighlights || []),
  ].slice(0, 8);

  const primaryStoryArtist = storyTracks[0]?.artist?.split(',')[0]?.trim() || 'Featured Artists';

  // Collect cover artworks from explore feed for Moods & Genres gradient-blur cards
  const moodArtPool: string[] = [];
  for (const t of storyTracks) {
    if (t.artwork) moodArtPool.push(t.artwork);
  }
  for (const sec of data?.sections || []) {
    for (const item of sec.items) {
      if ('artwork' in item && item.artwork) moodArtPool.push(item.artwork);
    }
  }

  const MOOD_GRADIENTS = [
    'from-violet-600/80 via-indigo-800/75 to-black/85',
    'from-rose-600/80 via-orange-800/75 to-black/85',
    'from-cyan-600/80 via-slate-800/75 to-black/85',
    'from-emerald-600/80 via-teal-900/75 to-black/85',
    'from-fuchsia-600/80 via-purple-900/75 to-black/85',
    'from-amber-600/80 via-stone-900/75 to-black/85',
  ];

  return (
    <div className="space-y-10 pb-8">
      <div>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">
          <Compass className="h-4 w-4" /> Personalized Discovery
        </div>
        <h1 className="mt-1 font-display text-3xl font-extrabold">Explore Music</h1>
      </div>

      {/* Personalized Animated Artist Stories & Trending Auto-Swipe Showcase */}
      {storyTracks.length > 0 && (
        <section className="sw-glass-panel relative overflow-hidden rounded-3xl p-5 sm:p-7">
          <div
            className="sw-ambient-drift-a pointer-events-none absolute -right-12 -top-12 h-64 w-64 rounded-full opacity-40 blur-3xl"
            style={{ background: 'radial-gradient(circle, rgba(168,85,247,0.7), transparent 70%)' }}
          />
          <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-md shrink-0 space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/20 px-3 py-1 text-[11px] font-semibold text-violet-200">
                <TrendingUp className="h-3.5 w-3.5" /> Trending &amp; Artist Stories
              </span>
              <h2 className="line-clamp-2 font-display text-2xl font-extrabold leading-tight sm:text-3xl">
                {primaryStoryArtist} &amp; Today&apos;s Top Sound
              </h2>
              <p className="text-sm text-sw-muted">
                Curated stories and live trending cuts tailored around your favourite artists and daily listens.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => void playTrack(storyTracks[0], storyTracks)}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-semibold text-black shadow-md transition active:scale-95 hover:scale-105"
                >
                  <Play className="h-3.5 w-3.5 fill-current" /> Play Mix
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/radio')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold transition active:scale-95 hover:bg-white/20"
                >
                  <Sparkles className="h-3.5 w-3.5 text-violet-300" /> Open Radio
                </button>
              </div>
            </div>

            {/* Auto-continuous swipe marquee of story cover posters */}
            <div className="relative min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
              <div className="sw-story-marquee gap-3.5 py-1">
                {[...storyTracks, ...storyTracks].map((st, idx) => (
                  <button
                    key={`story-${st.id}-${idx}`}
                    type="button"
                    onClick={() => void playTrack(st, storyTracks)}
                    className="group relative h-40 w-32 shrink-0 overflow-hidden rounded-2xl border border-white/10 shadow-xl transition-transform duration-300 hover:-translate-y-1 active:scale-95 sm:h-44 sm:w-36"
                  >
                    <img
                      src={st.artwork || '/stillworks-play-logo.webp'}
                      alt={st.title}
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                    <span className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white opacity-0 backdrop-blur-md transition-opacity group-hover:opacity-100">
                      <Play className="h-3.5 w-3.5 fill-current" />
                    </span>
                    <div className="absolute bottom-2.5 left-2.5 right-2.5 text-left text-white">
                      <p className="truncate text-xs font-bold">{st.artist.split(',')[0]}</p>
                      <p className="truncate text-[10px] text-white/75">{st.title}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {data?.moods && data.moods.length > 0 && (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Moods &amp; Genres</h2>
            <span className="text-xs text-sw-subtle">Tap a vibe to explore</span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {data.moods.map((m, idx) => {
              const coverArt = moodArtPool.length > 0 ? moodArtPool[idx % moodArtPool.length] : '';
              return (
                <button
                  key={m.title}
                  type="button"
                  onClick={() => navigate(`/search?q=${encodeURIComponent(m.title)}`)}
                  className="group relative flex h-24 items-end overflow-hidden rounded-2xl border border-white/10 p-3.5 text-left text-white shadow-md transition active:scale-95 hover:border-white/25"
                >
                  {coverArt && (
                    <img
                      src={coverArt}
                      alt=""
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover blur-md brightness-75 transition-transform duration-700 group-hover:scale-150"
                    />
                  )}
                  <div
                    className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${MOOD_GRADIENTS[idx % MOOD_GRADIENTS.length]}`}
                  />
                  <span className="relative z-10 line-clamp-2 font-display text-sm font-bold leading-snug drop-shadow">
                    {m.title}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {data?.sections.map((sec) => (
        <section key={sec.title}>
          <h2 className="mb-4 font-display text-xl font-bold">{sec.title}</h2>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {sec.items.map((item) => {
              if ('providerTrackId' in item) {
                return (
                  <MediaCard
                    key={item.id}
                    title={item.title}
                    subtitle={item.artist}
                    artwork={item.artwork}
                    provider={item.provider}
                    onClick={() =>
                      void playTrack(
                        item,
                        sec.items.filter((x): x is Track => 'providerTrackId' in x)
                      )
                    }
                  />
                );
              }
              if ('providerAlbumId' in item) {
                return (
                  <MediaCard
                    key={item.id}
                    title={item.title}
                    subtitle={item.artist}
                    artwork={item.artwork}
                    provider={item.provider}
                    onClick={() => navigate(`/album/${encodeURIComponent(item.id)}`)}
                  />
                );
              }
              return (
                <MediaCard
                  key={item.id}
                  title={item.title}
                  subtitle={item.author}
                  artwork={item.artwork}
                  provider={item.provider}
                  onClick={() => navigate(`/external-playlist/${encodeURIComponent(item.id)}`)}
                />
              );
            })}
          </div>
        </section>
      ))}

      {data?.trendingJioSaavn && data.trendingJioSaavn.length > 0 && (
        <section>
          <h2 className="mb-4 font-display text-xl font-bold">Trending Now</h2>
          <div className="sw-surface-card rounded-3xl p-3">
            {data.trendingJioSaavn.map((t, idx) => (
              <TrackRow
                key={t.id}
                track={t}
                index={idx}
                queueContext={data.trendingJioSaavn}
                onAddToPlaylist={setPickerTrack}
              />
            ))}
          </div>
        </section>
      )}

      {data?.localHighlights && data.localHighlights.length > 0 && (
        <section>
          <h2 className="mb-4 font-display text-xl font-bold">From Your Library</h2>
          <div className="sw-surface-card rounded-3xl p-3">
            {data.localHighlights.map((t, idx) => (
              <TrackRow
                key={t.id}
                track={t}
                index={idx}
                queueContext={data.localHighlights}
                onAddToPlaylist={setPickerTrack}
              />
            ))}
          </div>
        </section>
      )}

      <PlaylistPickerModal track={pickerTrack} onClose={() => setPickerTrack(null)} />
    </div>
  );
}
