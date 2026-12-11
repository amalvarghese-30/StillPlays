import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ListMusic,
  Save,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { apiRequest } from '../../services/api';
import { formatDuration } from '../../utils/format';

export function QueueDrawer() {
  const queueOpen = usePlayerStore((s) => s.queueOpen);
  const setQueueOpen = usePlayerStore((s) => s.setQueueOpen);
  const queue = usePlayerStore((s) => s.queue);
  const priorityQueue = usePlayerStore((s) => s.priorityQueue);
  const queueIndex = usePlayerStore((s) => s.queueIndex);
  const playbackContext = usePlayerStore((s) => s.playbackContext);
  const history = usePlayerStore((s) => s.history);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const removeFromPriorityQueue = usePlayerStore((s) => s.removeFromPriorityQueue);
  const clearPriorityQueue = usePlayerStore((s) => s.clearPriorityQueue);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const undoRemoveFromQueue = usePlayerStore((s) => s.undoRemoveFromQueue);
  const lastRemovedQueueItem = usePlayerStore((s) => s.lastRemovedQueueItem);
  const reorderQueue = usePlayerStore((s) => s.reorderQueue);
  const clearQueue = usePlayerStore((s) => s.clearQueue);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);

  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [savedNotice, setSavedNotice] = useState('');

  if (!queueOpen) return null;

  const current = queueIndex >= 0 ? queue[queueIndex] : null;
  const upNext = queue
    .map((track, idx) => ({ track, idx }))
    .filter(({ idx }) => idx > queueIndex);

  const handleSaveAsPlaylist = async () => {
    if (queue.length === 0) return;
    const name = `Queue Mix — ${new Date().toLocaleDateString()}`;
    await apiRequest('/api/playlists', {
      method: 'POST',
      body: JSON.stringify({ name, tracks: queue }),
    });
    setSavedNotice('Saved to Playlists');
    setTimeout(() => setSavedNotice(''), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm"
        onClick={() => setQueueOpen(false)}
      />
      <aside className="sw-glass-panel relative z-10 flex h-full w-full max-w-md flex-col border-l border-white/10 p-5 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <ListMusic className="h-5 w-5 text-violet-400" />
            <h2 className="font-display text-lg font-bold">Playback Queue</h2>
          </div>
          <button
            type="button"
            onClick={() => setQueueOpen(false)}
            aria-label="Close queue"
            className="rounded-full p-2 text-sw-muted hover:bg-white/10 hover:text-sw-text"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleShuffle}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium hover:bg-white/10"
          >
            <Shuffle className="h-3.5 w-3.5 text-violet-300" /> Shuffle
          </button>
          <button
            type="button"
            onClick={() => void handleSaveAsPlaylist()}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium hover:bg-white/10"
          >
            <Save className="h-3.5 w-3.5 text-emerald-300" /> Save as Playlist
          </button>
          <button
            type="button"
            onClick={clearQueue}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/10"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear Up Next
          </button>
          {lastRemovedQueueItem && (
            <button
              type="button"
              onClick={undoRemoveFromQueue}
              className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/20 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/30"
            >
              Undo Remove
            </button>
          )}
          {savedNotice && <span className="text-xs text-emerald-400">{savedNotice}</span>}
        </div>

        <div className="mt-4 flex-1 space-y-5 overflow-y-auto pr-1">
          {current && (
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-sw-subtle">
                Now Playing
              </p>
              <div className="flex items-center gap-3 rounded-2xl bg-violet-500/15 p-2.5 ring-1 ring-violet-400/25">
                <img
                  src={current.artwork || '/stillworks-play-logo.webp'}
                  alt={current.title}
                  className="h-11 w-11 rounded-xl object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{current.title}</p>
                  <p className="truncate text-xs text-violet-200/80">{current.artist}</p>
                </div>
                <span className="text-xs text-violet-200/70">
                  {formatDuration(current.duration)}
                </span>
              </div>
            </div>
          )}

          {priorityQueue.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-300">
                  Next in Queue ({priorityQueue.length})
                </p>
                <button
                  type="button"
                  onClick={clearPriorityQueue}
                  className="text-[11px] font-medium text-sw-muted hover:text-sw-text"
                >
                  Clear queue
                </button>
              </div>
              <div className="space-y-1.5">
                {priorityQueue.map((track, pIdx) => (
                  <div
                    key={`pq-${track.id}-${pIdx}`}
                    className="flex items-center gap-2.5 rounded-2xl bg-violet-500/10 p-2 ring-1 ring-violet-400/20 hover:bg-violet-500/15"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const rest = priorityQueue.filter((_, i) => i !== pIdx);
                        usePlayerStore.setState({ priorityQueue: rest });
                        void playTrack(track, queue);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <img
                        src={track.artwork || '/stillworks-play-logo.webp'}
                        alt={track.title}
                        className="h-10 w-10 rounded-xl object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-sw-text">{track.title}</p>
                        <p className="truncate text-xs text-sw-muted">{track.artist}</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFromPriorityQueue(pIdx)}
                      aria-label={`Remove ${track.title} from priority queue`}
                      className="rounded-lg p-1.5 text-sw-subtle hover:bg-white/10 hover:text-rose-300"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-sw-subtle">
              {playbackContext?.label ? `Next from: ${playbackContext.label}` : 'Up Next'} ({upNext.length})
            </p>
            {upNext.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-white/10 p-4 text-center text-xs text-sw-muted">
                Queue is empty. Add songs from Search or Home.
              </p>
            ) : (
              <div className="space-y-1.5">
                {upNext.map(({ track, idx }) => (
                    <div
                      key={`${track.id}-${idx}`}
                      draggable
                      onDragStart={() => setDragIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIdx !== null && dragIdx !== idx) reorderQueue(dragIdx, idx);
                        setDragIdx(null);
                      }}
                      className="flex items-center gap-2.5 rounded-2xl bg-white/[0.03] p-2 hover:bg-white/[0.07]"
                    >
                      <button
                        type="button"
                        onClick={() => void playTrack(track, queue)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <img
                          src={track.artwork || '/stillworks-play-logo.webp'}
                          alt={track.title}
                          className="h-10 w-10 rounded-xl object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-sw-text">
                            {track.title}
                          </p>
                          <p className="truncate text-[11px] text-sw-muted">{track.artist}</p>
                        </div>
                      </button>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => idx > queueIndex + 1 && reorderQueue(idx, idx - 1)}
                          className="rounded p-1 text-sw-muted hover:bg-white/10"
                          title="Move up"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => idx < queue.length - 1 && reorderQueue(idx, idx + 1)}
                          className="rounded p-1 text-sw-muted hover:bg-white/10"
                          title="Move down"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFromQueue(idx)}
                          className="rounded p-1 text-sw-muted hover:text-rose-300"
                          title="Remove"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                ))}
              </div>
            )}
          </div>

          {history.length > 0 && (
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-sw-subtle">
                Recently in Session
              </p>
              <div className="space-y-1">
                {history.slice(0, 8).map((track, idx) => (
                  <button
                    key={`${track.id}-hist-${idx}`}
                    type="button"
                    onClick={() => void playTrack(track)}
                    className="flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left opacity-70 hover:bg-white/5 hover:opacity-100"
                  >
                    <img
                      src={track.artwork || '/stillworks-play-logo.webp'}
                      alt={track.title}
                      className="h-8 w-8 rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">{track.title}</p>
                      <p className="truncate text-[11px] text-sw-muted">{track.artist}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
