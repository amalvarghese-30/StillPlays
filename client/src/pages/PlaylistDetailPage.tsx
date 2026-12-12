import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Check,
  CheckSquare,
  Copy,
  Download,
  Edit2,
  Play,
  Plus,
  Save,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { PlaylistSummary, Track } from '../types/music';
import { apiRequest } from '../services/api';
import { usePlayerStore } from '../stores/usePlayerStore';
import { useDownloadStore } from '../stores/useDownloadStore';
import { formatTotalDuration } from '../utils/format';
import { TrackRow } from '../components/common/TrackRow';
import { PlaylistPickerModal } from '../components/common/PlaylistPickerModal';

interface PlaylistItem {
  itemId: string;
  position: number;
  track: Track;
}

type SortBy = 'position' | 'title' | 'artist' | 'album' | 'recent' | 'duration';

export function PlaylistDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [playlist, setPlaylist] = useState<PlaylistSummary | null>(null);
  const [items, setItems] = useState<PlaylistItem[]>([]);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);

  const [filterText, setFilterText] = useState('');
  const [sortBy, setSortBy] = useState<SortBy>('position');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [enhancedTracks, setEnhancedTracks] = useState<Track[]>([]);
  const [enhancing, setEnhancing] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [addPanelOpen, setAddPanelOpen] = useState(false);
  const [addQuery, setAddQuery] = useState('');
  const [addResults, setAddResults] = useState<Track[]>([]);
  const [addingTrackId, setAddingTrackId] = useState<string | null>(null);
  const [addedTrackIds, setAddedTrackIds] = useState<Set<string>>(new Set());

  const playTrack = usePlayerStore((s) => s.playTrack);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const downloadPlaylist = useDownloadStore((s) => s.downloadPlaylist);
  const offlineTracks = useDownloadStore((s) => s.offlineTracks);
  const activeDownloads = useDownloadStore((s) => s.activeDownloads);

  const load = () => {
    if (!id) return;
    apiRequest<{ playlist: PlaylistSummary; tracks: PlaylistItem[] }>(`/api/playlists/${id}`)
      .then((d) => {
        setPlaylist(d.playlist);
        setItems(d.tracks);
        setName(d.playlist.name);
        setDesc(d.playlist.description);
        setCoverUrl(d.playlist.artwork || '');
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [id]);

  useEffect(() => {
    const q = addQuery.trim();
    if (!addPanelOpen || !q) {
      setAddResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      apiRequest<{ songs?: Track[] }>(
        `/api/search?q=${encodeURIComponent(q)}&type=songs&provider=youtube`
      )
        .then((res) => setAddResults((res.songs || []).slice(0, 8)))
        .catch(() => setAddResults([]));
    }, 260);
    return () => window.clearTimeout(timer);
  }, [addPanelOpen, addQuery]);

  const handleQuickAddTrack = async (t: Track) => {
    if (!id || addingTrackId) return;
    setAddingTrackId(t.id);
    try {
      await apiRequest(`/api/playlists/${id}/tracks`, {
        method: 'POST',
        body: JSON.stringify({
          track: {
            ...t,
            album: t.album || 'Single',
            artwork: t.artwork || '',
            duration: Number.isFinite(t.duration) ? t.duration : 0,
            playbackType: t.playbackType || 'youtube-embed',
            playbackAvailability: t.playbackAvailability || 'embed',
          },
        }),
      });
      setAddedTrackIds((prev) => new Set(prev).add(t.id));
      load();
    } catch {
      // ignore duplicate or validation error
    } finally {
      setAddingTrackId(null);
    }
  };

  const handleUpdate = async () => {
    if (!id) return;
    await apiRequest(`/api/playlists/${id}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: name.trim(),
        description: desc.trim(),
        artwork: coverUrl.trim() || undefined,
      }),
    });
    setEditing(false);
    load();
  };

  const handleDuplicate = async () => {
    if (!playlist || duplicating) return;
    setDuplicating(true);
    try {
      const res = await apiRequest<{ playlist: PlaylistSummary }>('/api/playlists', {
        method: 'POST',
        body: JSON.stringify({
          name: `${playlist.name} (Copy)`,
          description: playlist.description,
          tracks: items.map((i) => i.track),
        }),
      });
      if (res.playlist?.id) navigate(`/playlist/${res.playlist.id}`);
    } finally {
      setDuplicating(false);
    }
  };

  const handleEnhance = async () => {
    if (enhancedTracks.length > 0) {
      setEnhancedTracks([]);
      return;
    }
    setEnhancing(true);
    try {
      const seed = items[0]?.track?.artist || playlist?.name || 'trending';
      const res = await apiRequest<{ songs?: Track[] }>(
        `/api/search?q=${encodeURIComponent(seed)}&category=songs`
      ).catch(() => ({ songs: [] }));
      const existingIds = new Set(items.map((i) => i.track.id));
      const picks = (res.songs || []).filter((t) => !existingIds.has(t.id)).slice(0, 5);
      setEnhancedTracks(picks);
    } finally {
      setEnhancing(false);
    }
  };

  const handleKeepEnhanced = async (track: Track) => {
    if (!id) return;
    await apiRequest(`/api/playlists/${id}/tracks`, {
      method: 'POST',
      body: JSON.stringify({ track }),
    });
    setEnhancedTracks((prev) => prev.filter((t) => t.id !== track.id));
    load();
  };

  const handleBulkRemove = async () => {
    if (!id || selectedIds.size === 0) return;
    await Promise.all(
      Array.from(selectedIds).map((itemId) =>
        apiRequest(`/api/playlists/${id}/tracks/${itemId}`, { method: 'DELETE' }).catch(() => {})
      )
    );
    setSelectedIds(new Set());
    setSelectMode(false);
    load();
  };

  const handleBulkDownload = async () => {
    const selectedTracks = items
      .filter((i) => selectedIds.has(i.itemId))
      .map((i) => i.track);
    if (selectedTracks.length > 0) {
      await downloadPlaylist(selectedTracks);
    }
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  const filteredItems = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const base = q
      ? items.filter(
          (i) =>
            i.track.title.toLowerCase().includes(q) ||
            i.track.artist.toLowerCase().includes(q) ||
            i.track.album.toLowerCase().includes(q)
        )
      : [...items];

    if (sortBy === 'title') base.sort((a, b) => a.track.title.localeCompare(b.track.title));
    else if (sortBy === 'artist') base.sort((a, b) => a.track.artist.localeCompare(b.track.artist));
    else if (sortBy === 'album') base.sort((a, b) => a.track.album.localeCompare(b.track.album));
    else if (sortBy === 'duration') base.sort((a, b) => a.track.duration - b.track.duration);
    else if (sortBy === 'recent') base.sort((a, b) => b.position - a.position);
    return base;
  }, [filterText, items, sortBy]);

  const handleRemoveItem = async (itemId: string) => {
    if (!id) return;
    await apiRequest(`/api/playlists/${id}/tracks/${itemId}`, { method: 'DELETE' });
    load();
  };

  if (!playlist) {
    return <div className="py-12 text-center text-sm text-sw-muted">Loading playlist...</div>;
  }

  const tracks = items.map((i) => i.track);
  const allDownloaded =
    tracks.length > 0 &&
    tracks.every((t) => offlineTracks.some((o) => o.trackId === t.id));
  const downloadingPlaylist = tracks.some((t) => activeDownloads[t.id]?.status === 'downloading');

  return (
    <div className="space-y-8 pb-8">
      <div className="sw-glass-panel flex flex-col gap-6 rounded-3xl p-6 sm:flex-row sm:items-end">
        <img
          src={playlist.artwork || '/stillworks-play-logo.webp'}
          alt={playlist.name}
          onError={(e) => {
            e.currentTarget.src = '/stillworks-play-logo.webp';
          }}
          className="h-40 w-40 shrink-0 rounded-2xl object-cover shadow-artwork"
        />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">
            Playlist
          </p>
          {editing ? (
            <div className="space-y-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 font-display text-xl font-bold outline-none"
              />
              <input
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="Description..."
                className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs outline-none"
              />
              <input
                value={coverUrl}
                onChange={(e) => setCoverUrl(e.target.value)}
                placeholder="Custom cover image URL (optional)"
                className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs outline-none"
              />
              <button
                type="button"
                onClick={() => void handleUpdate()}
                className="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-4 py-1.5 text-xs font-semibold text-white"
              >
                <Save className="h-3.5 w-3.5" /> Save
              </button>
            </div>
          ) : (
            <>
              <h1 className="font-display text-3xl font-extrabold">{playlist.name}</h1>
              {playlist.description && (
                <p className="text-sm text-sw-muted">{playlist.description}</p>
              )}
            </>
          )}
          <p className="text-xs text-sw-subtle">
            {playlist.trackCount} tracks • {formatTotalDuration(playlist.totalDuration)}
          </p>

          <div className="flex flex-wrap gap-2.5 pt-2">
            {tracks.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  void playTrack(tracks[0], tracks, 0, {
                    label: playlist.name,
                    sublabel: 'Playlist',
                    route: `/playlist/${playlist.id}`,
                  })
                }
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-semibold text-black transition active:scale-95"
              >
                <Play className="h-3.5 w-3.5 fill-current" /> Play
              </button>
            )}
            {tracks.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  toggleShuffle();
                  const r = tracks[Math.floor(Math.random() * tracks.length)];
                  void playTrack(r, tracks, 0, {
                    label: playlist.name,
                    sublabel: 'Playlist',
                    route: `/playlist/${playlist.id}`,
                  });
                }}
                className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold transition active:scale-95 hover:bg-white/20"
              >
                <Shuffle className="h-3.5 w-3.5" /> Shuffle
              </button>
            )}
            <button
              type="button"
              disabled={enhancing}
              onClick={() => void handleEnhance()}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition active:scale-95 ${
                enhancedTracks.length > 0
                  ? 'bg-violet-600 text-white'
                  : 'bg-white/10 hover:bg-white/20'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {enhancing ? 'Enhancing...' : enhancedTracks.length > 0 ? 'Enhanced' : 'Enhance'}
            </button>
            {tracks.length > 0 && (
              <button
                type="button"
                disabled={allDownloaded || downloadingPlaylist}
                onClick={() => void downloadPlaylist(tracks)}
                className="inline-flex items-center gap-1.5 rounded-full bg-violet-600/25 px-4 py-2 text-xs font-semibold text-violet-200 transition hover:bg-violet-600/40 disabled:opacity-70"
              >
                {allDownloaded ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" /> Saved Offline
                  </>
                ) : downloadingPlaylist ? (
                  <>
                    <Download className="h-3.5 w-3.5 animate-bounce" /> Downloading...
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5" /> Download Offline
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setAddPanelOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition active:scale-95 ${
                addPanelOpen ? 'bg-violet-600 text-white' : 'bg-white/10 hover:bg-white/20'
              }`}
            >
              <Plus className="h-3.5 w-3.5" /> Add Songs
            </button>
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-medium hover:bg-white/20"
            >
              <Edit2 className="h-3.5 w-3.5" /> Edit Details
            </button>
            <button
              type="button"
              disabled={duplicating}
              onClick={() => void handleDuplicate()}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-medium hover:bg-white/20 disabled:opacity-60"
            >
              <Copy className="h-3.5 w-3.5" /> {duplicating ? 'Copying...' : 'Duplicate'}
            </button>
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectMode((v) => !v);
                  setSelectedIds(new Set());
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium ${
                  selectMode ? 'bg-violet-600 text-white' : 'bg-white/10 hover:bg-white/20'
                }`}
              >
                <CheckSquare className="h-3.5 w-3.5" /> {selectMode ? 'Done' : 'Select'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Quick Add Songs Panel (works for both created & imported playlists) */}
      {addPanelOpen && (
        <div className="sw-glass-panel space-y-3 rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold">Add Songs to {playlist.name}</h2>
            <button
              type="button"
              onClick={() => setAddPanelOpen(false)}
              aria-label="Close add songs"
              className="rounded-full p-1 text-sw-muted hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sw-subtle" />
            <input
              type="search"
              value={addQuery}
              onChange={(e) => setAddQuery(e.target.value)}
              placeholder="Search songs to add to this playlist..."
              className="w-full rounded-xl border border-white/10 bg-white/5 py-2.5 pl-9 pr-3 text-xs text-sw-text outline-none focus:border-violet-400"
            />
          </div>
          {addResults.length > 0 && (
            <div className="max-h-64 space-y-1.5 overflow-y-auto">
              {addResults.map((resTrack) => {
                const isAdded = addedTrackIds.has(resTrack.id) || items.some((it) => it.track.id === resTrack.id);
                return (
                  <div
                    key={`quick-add-${resTrack.id}`}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-white/5 px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={resTrack.artwork || '/stillworks-play-logo.webp'}
                        alt={resTrack.title}
                        className="h-10 w-10 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{resTrack.title}</p>
                        <p className="truncate text-[11px] text-sw-muted">{resTrack.artist}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isAdded || addingTrackId === resTrack.id}
                      onClick={() => void handleQuickAddTrack(resTrack)}
                      className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                        isAdded
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-violet-600 text-white hover:bg-violet-500'
                      }`}
                    >
                      {isAdded ? 'Added' : addingTrackId === resTrack.id ? 'Adding...' : 'Add'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Find in Playlist + Sort Controls */}
      {items.length > 0 && (
        <div className="sw-glass-panel sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl p-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sw-subtle" />
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Find in playlist..."
              className="w-full rounded-xl bg-white/5 py-2 pl-9 pr-3 text-xs text-sw-text outline-none placeholder:text-sw-subtle focus:bg-white/10"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortBy)}
            aria-label="Sort playlist tracks"
            className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-sw-text outline-none"
          >
            <option value="position">Custom Order</option>
            <option value="title">Title</option>
            <option value="artist">Artist</option>
            <option value="album">Album</option>
            <option value="recent">Recently Added</option>
            <option value="duration">Duration</option>
          </select>
        </div>
      )}

      {/* Bulk Action Bar */}
      {selectMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-violet-400/30 bg-violet-500/15 px-4 py-2.5 text-xs">
          <span className="font-semibold text-violet-200">{selectedIds.size} selected</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={() => void handleBulkDownload()}
              className="rounded-full bg-white/10 px-3 py-1.5 font-semibold hover:bg-white/20 disabled:opacity-40"
            >
              Download Selected
            </button>
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={() => void handleBulkRemove()}
              className="rounded-full bg-rose-500/20 px-3 py-1.5 font-semibold text-rose-200 hover:bg-rose-500/30 disabled:opacity-40"
            >
              Remove Selected
            </button>
          </div>
        </div>
      )}

      {/* Enhanced Recommendations */}
      {enhancedTracks.length > 0 && (
        <div className="sw-surface-card space-y-2 rounded-3xl border border-violet-400/25 p-3">
          <p className="px-2 text-xs font-semibold uppercase tracking-wider text-violet-300">
            Smart Enhance Suggestions
          </p>
          {enhancedTracks.map((t) => (
            <div key={`enh-${t.id}`} className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <TrackRow track={t} compact queueContext={enhancedTracks} />
              </div>
              <button
                type="button"
                onClick={() => void handleKeepEnhanced(t)}
                aria-label={`Add ${t.title} to playlist`}
                className="rounded-full bg-violet-600 p-2 text-white hover:bg-violet-500"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setEnhancedTracks((prev) => prev.filter((x) => x.id !== t.id))}
                aria-label={`Dismiss ${t.title}`}
                className="rounded-full p-2 text-sw-subtle hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {filteredItems.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/10 p-10 text-center text-sm text-sw-muted">
          {items.length === 0
            ? 'No tracks in this playlist yet. Use the menu on any song to add it here.'
            : 'No tracks match your filter.'}
        </div>
      ) : (
        <div className="sw-surface-card rounded-3xl p-3">
          {filteredItems.map((item, idx) => (
            <div key={item.itemId} className="flex items-center gap-2">
              {selectMode && (
                <input
                  type="checkbox"
                  checked={selectedIds.has(item.itemId)}
                  onChange={() => {
                    setSelectedIds((prev) => {
                      const next = new Set(prev);
                      if (next.has(item.itemId)) next.delete(item.itemId);
                      else next.add(item.itemId);
                      return next;
                    });
                  }}
                  aria-label={`Select ${item.track.title}`}
                  className="ml-2 h-4 w-4 accent-violet-500"
                />
              )}
              <div className="min-w-0 flex-1">
                <TrackRow
                  track={item.track}
                  index={idx}
                  queueContext={tracks}
                  onAddToPlaylist={(t) => setPickerTrack(t)}
                />
              </div>
              {!selectMode && (
                <button
                  type="button"
                  onClick={() => void handleRemoveItem(item.itemId)}
                  title="Remove from playlist"
                  className="rounded-full p-2 text-sw-subtle hover:text-rose-300"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <PlaylistPickerModal track={pickerTrack} onClose={() => setPickerTrack(null)} />
    </div>
  );
}
