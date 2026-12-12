import { useEffect, useRef, useState } from 'react';
import { Play, Radio as RadioIcon } from 'lucide-react';
import type { Track } from '../types/music';
import { apiRequest } from '../services/api';
import { usePlayerStore } from '../stores/usePlayerStore';
import { TrackRow } from '../components/common/TrackRow';
import { PlaylistPickerModal } from '../components/common/PlaylistPickerModal';

const STATIONS = [
  { id: 'daily', label: 'Daily Mix', desc: 'Curated blend tailored for today', color: 'from-violet-600/40 to-indigo-900/50' },
  { id: 'focus', label: 'Deep Focus', desc: 'Ambient & instrumental flow', color: 'from-sky-600/40 to-slate-900/50' },
  { id: 'evening', label: 'Midnight Lounge', desc: 'Warm soul, R&B & acoustics', color: 'from-fuchsia-600/40 to-purple-950/60' },
  { id: 'bollywood', label: 'Bollywood Soul', desc: 'Romantic & timeless Hindi hits', color: 'from-amber-600/40 to-rose-950/50' },
  { id: 'energy', label: 'High Voltage', desc: 'Upbeat electronic & pop', color: 'from-emerald-600/40 to-teal-950/50' },
];

export function RadioPage() {
  const [activeStation, setActiveStation] = useState('daily');
  const [customSeed, setCustomSeed] = useState('');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [title, setTitle] = useState('Daily Mix Radio');
  const [loading, setLoading] = useState(true);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const tracklistRef = useRef<HTMLElement | null>(null);

  const playTrack = usePlayerStore((s) => s.playTrack);

  const loadStation = async (mode: string, seed = '', shouldScroll = false) => {
    setLoading(true);
    try {
      const res = await apiRequest<{ title: string; tracks: Track[] }>(
        `/api/discovery/radio?mode=${encodeURIComponent(mode)}&seed=${encodeURIComponent(seed)}`
      );
      setTitle(res.title);
      setTracks(res.tracks);
      if (shouldScroll) {
        window.setTimeout(() => {
          tracklistRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 80);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStation('daily', '', false);
  }, []);

  return (
    <div className="space-y-8 pb-8">
      <div>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">
          <RadioIcon className="h-4 w-4" /> Endless Stations
        </div>
        <h1 className="mt-1 font-display text-3xl font-extrabold">StillWorks Radio</h1>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {STATIONS.map((st) => (
          <button
            key={st.id}
            type="button"
            onClick={() => {
              setActiveStation(st.id);
              void loadStation(st.id, '', true);
            }}
            className={`rounded-3xl border bg-gradient-to-br p-4 text-left transition ${st.color} ${
              activeStation === st.id
                ? 'border-violet-400/60 ring-1 ring-violet-400/40'
                : 'border-white/10 hover:border-white/25'
            }`}
          >
            <p className="font-display text-base font-bold text-white">{st.label}</p>
            <p className="mt-1 text-xs text-white/75">{st.desc}</p>
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (customSeed.trim()) void loadStation('custom', customSeed.trim(), true);
        }}
        className="flex flex-wrap gap-2"
      >
        <input
          type="text"
          value={customSeed}
          onChange={(e) => setCustomSeed(e.target.value)}
          placeholder="Start a custom Artist, Genre, or Mood Radio (e.g. Arijit Singh, Synthwave)..."
          className="sw-glass-panel min-w-[260px] flex-1 rounded-full px-4 py-2.5 text-sm outline-none focus:border-violet-400"
        />
        <button
          type="submit"
          className="rounded-full bg-violet-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-violet-500"
        >
          Tune Radio
        </button>
      </form>

      <section ref={tracklistRef} className="space-y-4 scroll-mt-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">{title}</h2>
          {tracks.length > 0 && (
            <button
              type="button"
              onClick={() => void playTrack(tracks[0], tracks)}
              className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-semibold text-black hover:scale-105"
            >
              <Play className="h-3.5 w-3.5 fill-current" /> Play Station
            </button>
          )}
        </div>

        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-2xl bg-white/5" />
            ))}
          </div>
        ) : (
          <div className="sw-surface-card rounded-3xl p-3">
            {tracks.map((t, idx) => (
              <TrackRow
                key={t.id}
                track={t}
                index={idx}
                queueContext={tracks}
                onAddToPlaylist={setPickerTrack}
              />
            ))}
          </div>
        )}
      </section>

      <PlaylistPickerModal track={pickerTrack} onClose={() => setPickerTrack(null)} />
    </div>
  );
}
