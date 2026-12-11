import { useRef, useState, type TouchEvent } from 'react';
import {
  Check,
  Download,
  Heart,
  ListPlus,
  Pause,
  Play,
  Plus,
  Share2,
} from 'lucide-react';
import type { Track } from '../../types/music';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useDownloadStore } from '../../stores/useDownloadStore';
import { apiRequest } from '../../services/api';
import { formatDuration } from '../../utils/format';
import { shareTrack } from '../../utils/share';

interface TrackRowProps {
  track: Track;
  index?: number;
  queueContext?: Track[];
  onAddToPlaylist?: (track: Track) => void;
  compact?: boolean;
}

export function TrackRow({
  track,
  index,
  queueContext,
  onAddToPlaylist,
  compact = false,
}: TrackRowProps) {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const addToQueue = usePlayerStore((s) => s.addToQueue);

  const isDownloaded = useDownloadStore((s) => s.isDownloaded(track.id));
  const activeDownload = useDownloadStore((s) => s.activeDownloads[track.id]);
  const downloadTrack = useDownloadStore((s) => s.downloadTrack);

  const [liked, setLiked] = useState(Boolean(track.liked));
  const [queuedFlash, setQueuedFlash] = useState(false);
  const [likedFlash, setLikedFlash] = useState(false);
  const [sharedFlash, setSharedFlash] = useState(false);
  const [swipeOffsetX, setSwipeOffsetX] = useState(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const active = currentTrack?.id === track.id;

  const handlePlay = () => {
    if (active) {
      void togglePlayPause();
    } else {
      void playTrack(track, queueContext || [track]);
    }
  };

  const handleToggleLike = async () => {
    const next = !liked;
    setLiked(next);
    try {
      await apiRequest(`/api/songs/${encodeURIComponent(track.id)}/like`, {
        method: next ? 'POST' : 'DELETE',
        body: next ? JSON.stringify({ track }) : undefined,
      });
    } catch {
      setLiked(!next);
    }
  };

  const handleQueue = () => {
    addToQueue(track, false);
    setQueuedFlash(true);
    window.setTimeout(() => setQueuedFlash(false), 1200);
  };

  const handleShare = async () => {
    const res = await shareTrack(track).catch(() => 'cancelled' as const);
    if (res === 'copied' || res === 'shared') {
      setSharedFlash(true);
      window.setTimeout(() => setSharedFlash(false), 1600);
    }
  };

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    const t = e.touches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      setSwipeOffsetX(Math.max(-72, Math.min(72, dx)));
    }
  };

  const handleTouchEnd = () => {
    if (swipeOffsetX >= 56) {
      handleQueue();
    } else if (swipeOffsetX <= -56) {
      setLikedFlash(true);
      window.setTimeout(() => setLikedFlash(false), 900);
      void handleToggleLike();
    }
    touchStartRef.current = null;
    setSwipeOffsetX(0);
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      style={{
        transform: swipeOffsetX ? `translateX(${swipeOffsetX}px)` : undefined,
        transition: swipeOffsetX ? 'none' : 'transform 180ms ease-out',
      }}
      className={`group relative flex items-center gap-3 rounded-xl px-2.5 transition-colors sm:px-3 ${
        compact ? 'py-2' : 'py-2.5'
      } ${
        queuedFlash
          ? 'bg-emerald-500/20 ring-1 ring-emerald-400/40'
          : likedFlash
            ? 'bg-rose-500/20 ring-1 ring-rose-400/40'
            : active
              ? 'bg-violet-500/15 ring-1 ring-violet-400/25'
              : 'hover:bg-white/[0.06]'
      }`}
    >
      {typeof index === 'number' && (
        <span className="hidden w-5 text-center text-xs font-medium text-sw-subtle sm:inline-block">
          {active && isPlaying ? '▶' : index + 1}
        </span>
      )}

      <button
        type="button"
        onClick={handlePlay}
        aria-label={active && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
        className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-sw-graphite shadow-sm sm:h-12 sm:w-12"
      >
        {track.artwork ? (
          <img
            src={track.artwork}
            alt={track.title}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-900/60 to-indigo-950 text-xs font-bold text-violet-200">
            SW
          </div>
        )}
        <div
          className={`absolute inset-0 flex items-center justify-center bg-black/45 transition-opacity ${
            active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          {active && isPlaying ? (
            <Pause className="h-4 w-4 text-white" />
          ) : (
            <Play className="h-4 w-4 translate-x-0.5 text-white" />
          )}
        </div>
      </button>

      <div className="min-w-0 flex-1 cursor-pointer" onClick={handlePlay}>
        <p className={`truncate text-sm font-semibold ${active ? 'text-violet-300' : 'text-sw-text'}`}>
          {track.title}
        </p>
        <p className="mt-0.5 truncate text-xs text-sw-muted">
          {track.artist}
          {!compact && track.album && track.album !== 'Single' ? ` • ${track.album}` : ''}
        </p>
      </div>

      <span className="hidden w-11 text-right text-xs tabular-nums text-sw-subtle sm:inline-block">
        {formatDuration(track.duration)}
      </span>

      <div className="flex shrink-0 items-center gap-0 sm:gap-0.5">
        <button
          type="button"
          onClick={() => void handleToggleLike()}
          aria-label={liked ? 'Unlike' : 'Like'}
          className={`rounded-full p-1.5 transition active:scale-95 sm:p-2 ${
            liked ? 'text-rose-400' : 'text-sw-muted opacity-80 hover:bg-white/10 hover:text-white'
          }`}
        >
          <Heart className={`h-4 w-4 ${liked ? 'fill-current' : ''}`} />
        </button>

        <button
          type="button"
          onClick={handleQueue}
          title="Add to queue"
          aria-label="Add to queue"
          className="rounded-full p-1.5 text-sw-muted transition active:scale-95 hover:bg-white/10 hover:text-white sm:p-2"
        >
          {queuedFlash ? (
            <Check className="h-4 w-4 text-emerald-400" />
          ) : (
            <ListPlus className="h-4 w-4" />
          )}
        </button>

        {onAddToPlaylist && (
          <button
            type="button"
            onClick={() => onAddToPlaylist(track)}
            title="Add to playlist"
            aria-label="Add to playlist"
            className="inline-flex rounded-full p-1.5 text-sw-muted transition hover:bg-white/10 hover:text-white sm:p-2"
          >
            <Plus className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          onClick={() => void handleShare()}
          title="Share song link"
          aria-label="Share song link"
          className="rounded-full p-1.5 text-sw-muted transition hover:bg-white/10 hover:text-white sm:p-2"
        >
          {sharedFlash ? (
            <Check className="h-4 w-4 text-emerald-400" />
          ) : (
            <Share2 className="h-4 w-4" />
          )}
        </button>

        {isDownloaded && (
          <span
            title="Downloaded offline"
            aria-label="Downloaded offline"
            className="hidden h-5 w-5 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 sm:inline-flex"
          >
            <Check className="h-3 w-3" />
          </span>
        )}
        <button
          type="button"
          onClick={() => void downloadTrack(track)}
          disabled={isDownloaded || activeDownload?.status === 'downloading'}
          title={
            isDownloaded
              ? 'Available Offline'
              : activeDownload?.status === 'error'
                ? activeDownload.error || 'Download failed — tap to retry'
                : 'Save for Offline'
          }
          aria-label="Download track"
          className={`rounded-full p-1.5 transition hover:bg-white/10 hover:text-white disabled:opacity-75 sm:p-2 ${
            activeDownload?.status === 'error' ? 'text-rose-400' : 'text-sw-muted'
          }`}
        >
          {isDownloaded ? (
            <Check className="h-4 w-4 text-emerald-400" />
          ) : activeDownload?.status === 'downloading' ? (
            <span className="text-[10px] font-bold text-violet-300">
              {activeDownload.progress}%
            </span>
          ) : (
            <Download className="h-4 w-4" />
          )}
        </button>
      </div>
    </div>
  );
}
