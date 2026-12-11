import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Folder, ListMusic, Pin, Play, Plus, Shuffle, Trash2 } from 'lucide-react';
import type { PlaylistSummary, Track } from '../types/music';
import { apiRequest } from '../services/api';
import { usePlayerStore } from '../stores/usePlayerStore';
import { formatTotalDuration } from '../utils/format';
import { ImportPlaylistSection } from '../components/playlists/ImportPlaylistSection';

export function PlaylistsPage() {
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('sw_pinned_playlists') || '[]');
    } catch {
      return [];
    }
  });
  const [folders, setFolders] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem('sw_playlist_folders') || '{}');
    } catch {
      return {};
    }
  });
  const [activeFolder, setActiveFolder] = useState<string>('All');
  const navigate = useNavigate();

  const togglePin = (id: string) => {
    setPinnedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev.slice(0, 3)];
      localStorage.setItem('sw_pinned_playlists', JSON.stringify(next));
      return next;
    });
  };

  const assignFolder = (id: string) => {
    const current = folders[id] || '';
    const nextName = window.prompt('Assign playlist to folder (leave blank to clear):', current);
    if (nextName === null) return;
    setFolders((prev) => {
      const next = { ...prev };
      if (nextName.trim()) next[id] = nextName.trim();
      else delete next[id];
      localStorage.setItem('sw_playlist_folders', JSON.stringify(next));
      return next;
    });
  };

  const playTrack = usePlayerStore((s) => s.playTrack);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);

  const load = () => {
    apiRequest<{ playlists: PlaylistSummary[] }>('/api/playlists')
      .then((d) => setPlaylists(d.playlists))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      await apiRequest('/api/playlists', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim(), description: description.trim() }),
      });
      setName('');
      setDescription('');
      load();
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/playlists/${id}`, { method: 'DELETE' });
    load();
  };

  const handlePlayPlaylist = async (id: string, shuffleMode: boolean) => {
    if (busyId) return;
    setBusyId(id);
    try {
      const res = await apiRequest<{ tracks: Array<{ track: Track }> }>(`/api/playlists/${id}`);
      const tracks = res.tracks.map((t) => t.track).filter(Boolean);
      if (tracks.length === 0) {
        navigate(`/playlist/${id}`);
        return;
      }
      if (shuffleMode && !usePlayerStore.getState().shuffle) {
        toggleShuffle();
      }
      const startTrack = shuffleMode
        ? tracks[Math.floor(Math.random() * tracks.length)]
        : tracks[0];
      void playTrack(startTrack, tracks);
    } catch {
      navigate(`/playlist/${id}`);
    } finally {
      setBusyId(null);
    }
  };

  const renderPlaylistCard = (pl: PlaylistSummary, showProviderBadge = false) => (
    <div
      key={pl.id}
      className="sw-surface-card group flex items-center gap-3 rounded-3xl p-3.5 transition hover:bg-white/10"
    >
      <button
        type="button"
        onClick={() => navigate(`/playlist/${pl.id}`)}
        className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
      >
        <img
          src={pl.artwork || '/stillworks-play-logo.webp'}
          alt={pl.name}
          onError={(e) => {
            e.currentTarget.src = '/stillworks-play-logo.webp';
          }}
          className="h-14 w-14 shrink-0 rounded-2xl object-cover sm:h-16 sm:w-16"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate font-display text-base font-bold">{pl.name}</p>
            {showProviderBadge && pl.sourceProvider && (
              <span className="shrink-0 rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-violet-300">
                {pl.sourceProvider.replace('_', ' ')}
              </span>
            )}
          </div>
          <p className="truncate text-xs text-sw-muted">
            {pl.trackCount} track{pl.trackCount === 1 ? '' : 's'} •{' '}
            {formatTotalDuration(pl.totalDuration)}
          </p>
        </div>
      </button>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => togglePin(pl.id)}
          title={pinnedIds.includes(pl.id) ? 'Unpin playlist' : 'Pin to top'}
          aria-label={pinnedIds.includes(pl.id) ? `Unpin ${pl.name}` : `Pin ${pl.name}`}
          className={`rounded-full p-2 transition ${
            pinnedIds.includes(pl.id)
              ? 'bg-violet-500/20 text-violet-300'
              : 'text-sw-subtle hover:bg-white/10 hover:text-white'
          }`}
        >
          <Pin className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => assignFolder(pl.id)}
          title={folders[pl.id] ? `Folder: ${folders[pl.id]}` : 'Move to folder'}
          aria-label={`Set folder for ${pl.name}`}
          className={`rounded-full p-2 transition ${
            folders[pl.id]
              ? 'bg-emerald-500/15 text-emerald-300'
              : 'text-sw-subtle hover:bg-white/10 hover:text-white'
          }`}
        >
          <Folder className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={pl.trackCount === 0 || busyId === pl.id}
          onClick={() => void handlePlayPlaylist(pl.id, false)}
          title="Play playlist"
          aria-label={`Play ${pl.name}`}
          className="rounded-full bg-violet-600/20 p-2 text-violet-300 transition hover:bg-violet-600 hover:text-white disabled:opacity-40"
        >
          <Play className="h-4 w-4 fill-current" />
        </button>
        <button
          type="button"
          disabled={pl.trackCount === 0 || busyId === pl.id}
          onClick={() => void handlePlayPlaylist(pl.id, true)}
          title="Shuffle playlist"
          aria-label={`Shuffle ${pl.name}`}
          className="rounded-full bg-white/[0.06] p-2 text-sw-muted transition hover:bg-white/15 hover:text-white disabled:opacity-40"
        >
          <Shuffle className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => void handleDelete(pl.id)}
          title="Delete playlist"
          aria-label={`Delete ${pl.name}`}
          className="rounded-full p-2 text-sw-subtle transition hover:bg-rose-500/15 hover:text-rose-300"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  const folderList = ['All', ...Array.from(new Set(Object.values(folders)))];
  const sortByPinned = (list: PlaylistSummary[]) =>
    [...list]
      .filter((p) => activeFolder === 'All' || folders[p.id] === activeFolder)
      .sort((a, b) => Number(pinnedIds.includes(b.id)) - Number(pinnedIds.includes(a.id)));

  const createdPlaylists = sortByPinned(playlists.filter((p) => p.originType !== 'imported'));
  const importedPlaylists = sortByPinned(playlists.filter((p) => p.originType === 'imported'));

  return (
    <div className="space-y-8 pb-8">
      <div>
        <h1 className="font-display text-3xl font-extrabold">Playlists</h1>
        <p className="mt-1 text-sm text-sw-muted">
          Organize your favourite songs, mixes, folders, and collections in one place.
        </p>
        {folderList.length > 1 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {folderList.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setActiveFolder(f)}
                className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                  activeFolder === f
                    ? 'bg-violet-600 text-white'
                    : 'border border-white/10 bg-white/5 text-sw-muted hover:text-white'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        )}
      </div>

      <ImportPlaylistSection onImported={() => load()} />

      <form
        onSubmit={(e) => void handleCreate(e)}
        className="sw-surface-card flex flex-wrap items-center gap-3 rounded-3xl p-4"
      >
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New playlist title..."
          required
          className="min-w-[200px] flex-1 rounded-2xl border border-white/10 bg-black/30 px-4 py-2.5 text-sm outline-none focus:border-violet-400"
        />
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description (optional)"
          className="min-w-[200px] flex-1 rounded-2xl border border-white/10 bg-black/30 px-4 py-2.5 text-sm outline-none focus:border-violet-400"
        />
        <button
          type="submit"
          disabled={creating}
          className="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-violet-500"
        >
          <Plus className="h-4 w-4" /> Create Playlist
        </button>
      </form>

      {playlists.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/10 p-10 text-center">
          <ListMusic className="mx-auto mb-3 h-10 w-10 text-violet-400/60" />
          <p className="font-display text-base font-semibold">No playlists yet</p>
          <p className="mt-1 text-xs text-sw-muted">Create your first StillWorks playlist above.</p>
        </div>
      ) : (
        <div className="space-y-8">
          <section className="space-y-3">
            <h2 className="font-display text-lg font-bold">My Playlists</h2>
            {createdPlaylists.length === 0 ? (
              <p className="text-xs text-sw-muted">No user-created playlists yet.</p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {createdPlaylists.map((pl) => renderPlaylistCard(pl, false))}
              </div>
            )}
          </section>

          {importedPlaylists.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-lg font-bold">Imported Playlists</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {importedPlaylists.map((pl) => renderPlaylistCard(pl, true))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
