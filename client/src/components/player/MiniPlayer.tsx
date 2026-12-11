import { useRef, useState } from 'react';
import {
  Heart,
  ListMusic,
  Maximize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { formatDuration } from '../../utils/format';

export function MiniPlayer() {
  const track = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isLoading = usePlayerStore((s) => s.isLoading);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const volume = usePlayerStore((s) => s.volume);
  const muted = usePlayerStore((s) => s.muted);

  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const playNext = usePlayerStore((s) => s.playNext);
  const playPrevious = usePlayerStore((s) => s.playPrevious);
  const seek = usePlayerStore((s) => s.seek);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleMute = usePlayerStore((s) => s.toggleMute);
  const toggleLikeCurrent = usePlayerStore((s) => s.toggleLikeCurrent);
  const setNowPlayingOpen = usePlayerStore((s) => s.setNowPlayingOpen);
  const setQueueOpen = usePlayerStore((s) => s.setQueueOpen);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [dragSeek, setDragSeek] = useState<number | null>(null);
  const draggingRef = useRef(false);

  if (!track) return null;

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const displayTime = dragSeek !== null ? dragSeek : Math.min(currentTime, safeDuration || currentTime);
  const pct = safeDuration > 0 ? Math.min(100, (displayTime / safeDuration) * 100) : 0;

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (dy < -42 && Math.abs(dy) > Math.abs(dx)) {
      setNowPlayingOpen(true);
    } else if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) void playNext();
      else void playPrevious();
    }
  };

  return (
    <div className="px-2 pb-1.5 md:px-0 md:pb-0">
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="sw-glass-panel relative overflow-hidden rounded-2xl px-3 py-2 shadow-glass md:rounded-none md:border-x-0 md:border-b-0 md:px-5 md:py-2.5"
      >
        <div
          className="absolute left-0 top-0 h-[2px] bg-gradient-to-r from-violet-400 to-fuchsia-400 transition-[width] duration-300"
          style={{ width: `${pct}%` }}
        />

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setNowPlayingOpen(true)}
            className="flex min-w-0 flex-1 items-center gap-3 text-left md:max-w-xs"
          >
            <img
              src={track.artwork || '/stillworks-play-logo.webp'}
              alt={track.title}
              className="h-11 w-11 shrink-0 rounded-xl object-cover shadow"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-sw-text">{track.title}</p>
              <p className="truncate text-xs text-sw-muted">{track.artist}</p>
            </div>
          </button>

          <div className="hidden flex-1 flex-col items-center gap-1 md:flex">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => void playPrevious()}
                aria-label="Previous"
                className="text-sw-muted hover:text-sw-text"
              >
                <SkipBack className="h-4 w-4 fill-current" />
              </button>
              <button
                type="button"
                onClick={() => void togglePlayPause()}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black shadow hover:scale-105"
              >
                {isLoading ? (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-black border-t-transparent" />
                ) : isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 translate-x-0.5 fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={() => void playNext()}
                aria-label="Next"
                className="text-sw-muted hover:text-sw-text"
              >
                <SkipForward className="h-4 w-4 fill-current" />
              </button>
            </div>
            <div className="flex w-full max-w-md items-center gap-2 text-[11px] tabular-nums text-sw-subtle">
              <span>{formatDuration(displayTime)}</span>
              <input
                type="range"
                min={0}
                max={safeDuration || 100}
                disabled={safeDuration <= 0}
                value={safeDuration > 0 ? Math.min(displayTime, safeDuration) : 0}
                onPointerDown={() => {
                  draggingRef.current = true;
                }}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (draggingRef.current) {
                    setDragSeek(val);
                  } else {
                    seek(val);
                  }
                }}
                onPointerUp={(e) => {
                  if (draggingRef.current) {
                    draggingRef.current = false;
                    const val = Number((e.target as HTMLInputElement).value);
                    setDragSeek(null);
                    seek(val);
                  }
                }}
                onPointerCancel={() => {
                  draggingRef.current = false;
                  setDragSeek(null);
                }}
                aria-label="Seek"
                className="h-1 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-violet-400"
              />
              <span>{formatDuration(safeDuration)}</span>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={() => void toggleLikeCurrent()}
              aria-label="Like"
              className={`rounded-full p-2 ${
                track.liked ? 'text-rose-400' : 'text-sw-muted hover:text-sw-text'
              }`}
            >
              <Heart className={`h-4 w-4 ${track.liked ? 'fill-current' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => void togglePlayPause()}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black md:hidden"
            >
              {isLoading ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-black border-t-transparent" />
              ) : isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 translate-x-0.5 fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setQueueOpen(true)}
              aria-label="Queue"
              className="hidden rounded-full p-2 text-sw-muted hover:bg-white/10 hover:text-sw-text sm:inline-flex"
            >
              <ListMusic className="h-4 w-4" />
            </button>

            <div className="hidden items-center gap-1.5 lg:flex">
              <button
                type="button"
                onClick={toggleMute}
                aria-label="Mute"
                className="rounded-full p-1.5 text-sw-muted hover:text-sw-text"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={muted ? 0 : volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                aria-label="Volume"
                className="h-1 w-20 cursor-pointer appearance-none rounded-full bg-white/20 accent-violet-400"
              />
            </div>

            <button
              type="button"
              onClick={() => setNowPlayingOpen(true)}
              aria-label="Expand Now Playing"
              className="hidden rounded-full p-2 text-sw-muted hover:bg-white/10 hover:text-sw-text md:inline-flex"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
