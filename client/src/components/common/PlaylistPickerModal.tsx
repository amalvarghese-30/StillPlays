import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import type { PlaylistSummary, Track } from '../../types/music';
import { apiRequest } from '../../services/api';

interface PlaylistPickerModalProps {
  track: Track | null;
  onClose: () => void;
}

export function PlaylistPickerModal({ track, onClose }: PlaylistPickerModalProps) {
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([]);
  const [filter, setFilter] = useState('');
  const [newName, setNewName] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!track) return;
    setStatus('');
    setError('');
    setFilter('');
    apiRequest<{ playlists: PlaylistSummary[] }>('/api/playlists')
      .then((d) => setPlaylists(d.playlists))
      .catch(() => setError('Unable to load playlists.'));
  }, [track]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return q ? playlists.filter((p) => p.name.toLowerCase().includes(q)) : playlists;
  }, [filter, playlists]);

  if (!track) return null;

  const normalizeTrackPayload = (t: Track) => ({
    ...t,
    id: t.id || `${t.provider}:${t.providerTrackId}`,
    providerTrackId: t.providerTrackId || t.id.split(':').slice(1).join(':') || t.id,
    title: t.title || 'Untitled Track',
    artist: t.artist || 'Unknown Artist',
    album: t.album || 'Single',
    artwork: t.artwork || '',
    duration: Number.isFinite(t.duration) ? t.duration : 0,
    playbackType: t.playbackType || 'youtube-embed',
    playbackAvailability: t.playbackAvailability || 'embed',
    downloadAvailability: t.downloadAvailability || 'unavailable',
    lyricsAvailability: Boolean(t.lyricsAvailability),
  });

  const addToPlaylist = async (playlistId: string) => {
    if (submitting) return;
    setSubmitting(true);
    setError('');
    setStatus('');
    try {
      await apiRequest(`/api/playlists/${playlistId}/tracks`, {
        method: 'POST',
        body: JSON.stringify({ track: normalizeTrackPayload(track) }),
      });
      setStatus('Added to playlist');
      setTimeout(onClose, 700);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add to playlist');
    } finally {
      setSubmitting(false);
    }
  };

  const createAndAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || submitting) return;
    setSubmitting(true);
    setError('');
    setStatus('');
    try {
      await apiRequest('/api/playlists', {
        method: 'POST',
        body: JSON.stringify({ name: newName.trim(), tracks: [normalizeTrackPayload(track)] }),
      });
      setStatus('Created playlist & added track');
      setTimeout(onClose, 700);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create playlist');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/65 backdrop-blur-sm" onClick={onClose} />
      <div className="sw-glass-panel relative z-10 w-full max-w-sm rounded-3xl p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 className="font-display text-base font-bold">Add to Playlist</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1.5 text-sw-muted hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 truncate text-xs text-sw-muted">
          {track.title} — {track.artist}
        </p>

        {playlists.length > 4 && (
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sw-subtle" />
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter playlists..."
              className="w-full rounded-full border border-white/10 bg-black/30 py-1.5 pl-8 pr-3 text-xs text-sw-text outline-none focus:border-violet-400"
            />
          </div>
        )}

        {status && (
          <p className="mt-2 rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs text-emerald-300">
            {status}
          </p>
        )}
        {error && (
          <p className="mt-2 rounded-xl bg-rose-500/15 px-3 py-1.5 text-xs text-rose-300">
            {error}
          </p>
        )}

        <div className="mt-3 max-h-52 space-y-1.5 overflow-y-auto">
          {filtered.map((pl) => (
            <button
              key={pl.id}
              type="button"
              disabled={submitting}
              onClick={() => void addToPlaylist(pl.id)}
              className="flex w-full items-center justify-between rounded-2xl bg-white/5 px-3 py-2.5 text-left text-sm hover:bg-white/10 disabled:opacity-60"
            >
              <span className="truncate font-medium">{pl.name}</span>
              <span className="shrink-0 text-xs text-sw-muted">{pl.trackCount} tracks</span>
            </button>
          ))}
        </div>

        <form onSubmit={(e) => void createAndAdd(e)} className="mt-4 flex gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New playlist name..."
            className="flex-1 rounded-full border border-white/10 bg-black/30 px-3.5 py-2 text-xs text-sw-text outline-none focus:border-violet-400"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1 rounded-full bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" /> Create
          </button>
        </form>
      </div>
    </div>
  );
}
