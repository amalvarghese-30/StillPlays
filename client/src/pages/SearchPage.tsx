import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Clock, Play, Search as SearchIcon, Trash2, X } from 'lucide-react';
import { usePlayerStore } from '../stores/usePlayerStore';
import type {
  AlbumSummary,
  ArtistSummary,
  ExternalPlaylistSummary,
  ProviderId,
  Track,
} from '../types/music';
import { apiRequest } from '../services/api';
import { TrackRow } from '../components/common/TrackRow';
import { MediaCard } from '../components/common/MediaCard';
import { PlaylistPickerModal } from '../components/common/PlaylistPickerModal';

type Category = 'all' | 'songs' | 'albums' | 'artists' | 'playlists';

export function SearchPage() {
  const [params, setParams] = useSearchParams();

  const [query, setQuery] = useState(params.get('q') || '');
  const [category, setCategory] = useState<Category>('all');

  const [songs, setSongs] = useState<Track[]>([]);
  const [albums, setAlbums] = useState<AlbumSummary[]>([]);
  const [artists, setArtists] = useState<ArtistSummary[]>([]);
  const [playlists, setPlaylists] = useState<ExternalPlaylistSummary[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [history, setHistory] = useState<Array<{ id: string; query: string }>>([]);

  const [searching, setSearching] = useState(false);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const navigate = useNavigate();
  const playTrack = usePlayerStore((s) => s.playTrack);

  const MOOD_TILES = [
    { label: 'Chill & Lo-Fi', subtitle: 'Soft beats & calm', query: 'chill lo-fi acoustic', gradient: 'from-cyan-600 via-sky-700 to-slate-900' },
    { label: 'Deep Focus', subtitle: 'Study & instrumentals', query: 'instrumental focus study', gradient: 'from-indigo-600 via-violet-700 to-slate-900' },
    { label: 'Workout Boost', subtitle: 'High energy & tempo', query: 'high energy workout gym', gradient: 'from-rose-600 via-orange-700 to-zinc-900' },
    { label: 'Party Hits', subtitle: 'Dancefloor anthems', query: 'dance party hits', gradient: 'from-fuchsia-600 via-pink-700 to-zinc-900' },
    { label: 'Bollywood', subtitle: 'Hindi chartbusters', query: 'bollywood hits hindi', gradient: 'from-amber-600 via-orange-700 to-stone-900' },
    { label: 'Indie & Alt', subtitle: 'Fresh independent cuts', query: 'indie alternative', gradient: 'from-emerald-600 via-teal-700 to-slate-900' },
    { label: 'Late Night', subtitle: 'R&B, soul & midnight', query: 'late night r&b soul', gradient: 'from-violet-700 via-purple-800 to-zinc-950' },
    { label: 'Acoustic', subtitle: 'Unplugged & stripped', query: 'acoustic unplugged', gradient: 'from-teal-600 via-emerald-700 to-slate-900' },
  ];

  const removeHistoryItem = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
    void apiRequest(`/api/search/history/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
  };

  useEffect(() => {
    apiRequest<{ history: Array<{ id: string; query: string }> }>('/api/search/history')
      .then((d) => setHistory(d.history))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!query.trim()) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(() => {
      apiRequest<{ suggestions: string[] }>(
        `/api/search/suggestions?q=${encodeURIComponent(query.trim())}`
      )
        .then((d) => setSuggestions(d.suggestions))
        .catch(() => {});
    }, 220);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setSongs([]);
      setAlbums([]);
      setArtists([]);
      setPlaylists([]);
      setSearching(false);
      return;
    }

    const timer = window.setTimeout(() => {
      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;

      setSongs([]);
      setAlbums([]);
      setArtists([]);
      setPlaylists([]);
      setSearching(true);

      const sources: ProviderId[] = ['local', 'youtube', 'jiosaavn'];
      let remaining = sources.length;

      sources.forEach((pid) => {
        void apiRequest<{
          songs: Track[];
          albums: AlbumSummary[];
          artists: ArtistSummary[];
          playlists: ExternalPlaylistSummary[];
        }>(
          `/api/search?q=${encodeURIComponent(q)}&provider=${pid}&category=${category}`,
          { signal: ac.signal }
        )
          .then((res) => {
            if (ac.signal.aborted) return;
            if (res.songs?.length) setSongs((prev) => [...prev, ...res.songs]);
            if (res.albums?.length) setAlbums((prev) => [...prev, ...res.albums]);
            if (res.artists?.length) setArtists((prev) => [...prev, ...res.artists]);
            if (res.playlists?.length) setPlaylists((prev) => [...prev, ...res.playlists]);
          })
          .catch(() => {})
          .finally(() => {
            remaining -= 1;
            if (!ac.signal.aborted && remaining <= 0) {
              setSearching(false);
            }
          });
      });

      setParams({ q }, { replace: true });
    }, 280);

    return () => window.clearTimeout(timer);
  }, [category, query, setParams]);

  const clearHistory = async () => {
    await apiRequest('/api/search/history', { method: 'DELETE' }).catch(() => {});
    setHistory([]);
  };

  const hasAnyResults =
    songs.length > 0 || albums.length > 0 || artists.length > 0 || playlists.length > 0;

  return (
    <div className="space-y-6 pb-8">
      <div className="space-y-4">
        <h1 className="font-display text-3xl font-extrabold">Search</h1>

        <div className="relative">
          <SearchIcon className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-sw-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search songs, artists, albums, or playlists..."
            className="sw-glass-panel w-full rounded-2xl py-3.5 pl-12 pr-11 text-sm text-sw-text outline-none transition focus:border-violet-400"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-sw-muted hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {suggestions.length > 0 && query.trim() && (
          <div className="flex flex-wrap gap-1.5">
            {suggestions.slice(0, 6).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setQuery(s)}
                className="rounded-full bg-white/5 px-3 py-1 text-xs text-sw-muted hover:bg-white/10 hover:text-white"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-medium text-sw-subtle">Showing:</span>
          {(['all', 'songs', 'artists', 'albums', 'playlists'] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold capitalize transition active:scale-95 ${
                category === c
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'bg-white/[0.06] text-sw-muted hover:text-white'
              }`}
            >
              {c === 'all' ? 'All Results' : c}
            </button>
          ))}
        </div>
      </div>

      {!query.trim() && (
        <div className="space-y-8">
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Recent Searches</h2>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={() => void clearHistory()}
                  className="inline-flex items-center gap-1 text-xs text-sw-muted hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Clear All
                </button>
              )}
            </div>
            {history.length === 0 ? (
              <p className="rounded-3xl border border-dashed border-white/10 p-6 text-center text-sm text-sw-muted">
                Start typing to search your StillWorks music catalogue.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {history.map((h) => (
                  <div
                    key={h.id}
                    className="sw-surface-card inline-flex items-center gap-1.5 rounded-full py-1.5 pl-3.5 pr-2 text-xs font-medium hover:bg-white/10"
                  >
                    <button
                      type="button"
                      onClick={() => setQuery(h.query)}
                      className="inline-flex items-center gap-2"
                    >
                      <Clock className="h-3.5 w-3.5 text-sw-subtle" />
                      {h.query}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeHistoryItem(h.id)}
                      aria-label={`Remove ${h.query} from recent searches`}
                      className="rounded-full p-0.5 text-sw-subtle hover:bg-white/15 hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-bold">Browse by Mood &amp; Genre</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {MOOD_TILES.map((tile) => (
                <button
                  key={tile.label}
                  type="button"
                  onClick={() => setQuery(tile.query)}
                  className={`group relative flex h-28 flex-col justify-end overflow-hidden rounded-2xl bg-gradient-to-br ${tile.gradient} p-4 text-left text-white shadow-md transition active:scale-[0.98] hover:brightness-110`}
                >
                  <span className="pointer-events-none absolute -right-4 -top-4 h-16 w-16 rounded-full bg-white/15 blur-xl transition-transform duration-500 group-hover:scale-125" />
                  <span className="font-display text-base font-bold leading-tight">{tile.label}</span>
                  <span className="mt-0.5 text-[11px] text-white/75">{tile.subtitle}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {searching && !hasAnyResults && (
        <div className="space-y-2.5">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-2xl bg-white/5" />
          ))}
        </div>
      )}

      {songs.length > 0 && category === 'all' && (
        <section>
          <h2 className="mb-3 font-display text-xl font-bold">Top Result</h2>
          <div className="sw-glass-panel flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <img
                src={songs[0].artwork || '/stillworks-play-logo.webp'}
                alt={songs[0].title}
                className="h-20 w-20 shrink-0 rounded-2xl object-cover shadow-artwork"
              />
              <div className="min-w-0">
                <span className="inline-block rounded-full bg-violet-500/20 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                  Song
                </span>
                <p className="mt-1 truncate font-display text-xl font-bold">{songs[0].title}</p>
                <p className="truncate text-sm text-sw-muted">{songs[0].artist}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                void playTrack(songs[0], songs, 0, {
                  label: `Search: "${query}"`,
                  route: `/search?q=${encodeURIComponent(query)}`,
                })
              }
              aria-label={`Play top result ${songs[0].title}`}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-violet-600 px-6 py-3 text-sm font-semibold text-white transition active:scale-95 hover:bg-violet-500"
            >
              <Play className="h-4 w-4 fill-current" /> Play Top Result
            </button>
          </div>
        </section>
      )}

      {songs.length > 0 && (category === 'all' || category === 'songs') && (
        <section>
          <h2 className="mb-3 font-display text-xl font-bold">Songs</h2>
          <div className="sw-surface-card rounded-3xl p-2 sm:p-3">
            {songs.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                queueContext={songs}
                onAddToPlaylist={setPickerTrack}
              />
            ))}
          </div>
        </section>
      )}

      {artists.length > 0 && (category === 'all' || category === 'artists') && (
        <section>
          <h2 className="mb-3 font-display text-xl font-bold">Artists</h2>
          <div className="flex gap-5 overflow-x-auto pb-2">
            {artists.map((art) => (
              <MediaCard
                key={art.id}
                title={art.name}
                subtitle={art.followersText || 'Artist'}
                artwork={art.artwork}
                rounded="circle"
                onClick={() => navigate(`/artist/${encodeURIComponent(art.id)}`)}
              />
            ))}
          </div>
        </section>
      )}

      {albums.length > 0 && (category === 'all' || category === 'albums') && (
        <section>
          <h2 className="mb-3 font-display text-xl font-bold">Albums</h2>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {albums.map((alb) => (
              <MediaCard
                key={alb.id}
                title={alb.title}
                subtitle={`${alb.artist}${alb.releaseYear ? ` • ${alb.releaseYear}` : ''}`}
                artwork={alb.artwork}
                onClick={() => navigate(`/album/${encodeURIComponent(alb.id)}`)}
              />
            ))}
          </div>
        </section>
      )}

      {playlists.length > 0 && (category === 'all' || category === 'playlists') && (
        <section>
          <h2 className="mb-3 font-display text-xl font-bold">Playlists</h2>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {playlists.map((pl) => (
              <MediaCard
                key={pl.id}
                title={pl.title}
                subtitle={pl.author}
                artwork={pl.artwork}
                onClick={() => navigate(`/external-playlist/${encodeURIComponent(pl.id)}`)}
              />
            ))}
          </div>
        </section>
      )}

      {query.trim() && !searching && !hasAnyResults && (
        <div className="rounded-3xl border border-dashed border-white/10 p-10 text-center">
          <p className="font-display text-lg font-semibold">No results found for “{query}”</p>
          <p className="mt-1 text-xs text-sw-muted">
            Try searching a different song, album, or artist name.
          </p>
        </div>
      )}

      <PlaylistPickerModal track={pickerTrack} onClose={() => setPickerTrack(null)} />
    </div>
  );
}
