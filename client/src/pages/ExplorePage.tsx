import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Compass } from 'lucide-react';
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

  return (
    <div className="space-y-10 pb-8">
      <div>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">
          <Compass className="h-4 w-4" /> Live Discovery
        </div>
        <h1 className="mt-1 font-display text-3xl font-extrabold">Explore Music</h1>
      </div>

      {data?.moods && data.moods.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-lg font-bold">Moods & Genres</h2>
          <div className="flex flex-wrap gap-2">
            {data.moods.map((m) => (
              <button
                key={m.title}
                type="button"
                onClick={() => navigate(`/search?q=${encodeURIComponent(m.title)}`)}
                className="sw-surface-card rounded-full px-4 py-2 text-xs font-semibold hover:bg-violet-500/20"
              >
                {m.title}
              </button>
            ))}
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
          <h2 className="mb-4 font-display text-xl font-bold">From Your Vault</h2>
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
