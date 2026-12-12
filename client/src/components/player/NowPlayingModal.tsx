import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bluetooth,
  Car,
  Check,
  ChevronDown,
  Clock,
  Download,
  FileText,
  Heart,
  ListMusic,
  Loader2,
  Moon,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  Speaker,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { usePreferencesStore } from '../../stores/usePreferencesStore';
import { useDownloadStore } from '../../stores/useDownloadStore';
import { audioEngine } from '../../player/AudioEngine';
import { formatDuration } from '../../utils/format';
import { shareTrack } from '../../utils/share';
import { AudioVisualizer } from '../visualizer/AudioVisualizer';
import { LyricsPanel } from './LyricsPanel';
import type { VisualizerStyle } from '../../types/music';

const VIS_MODES: VisualizerStyle[] = ['ambient', 'spectrum', 'waveform', 'circular'];

export function NowPlayingModal() {
  const navigate = useNavigate();
  const open = usePlayerStore((s) => s.nowPlayingOpen);
  const setOpen = usePlayerStore((s) => s.setNowPlayingOpen);
  const setQueueOpen = usePlayerStore((s) => s.setQueueOpen);

  const track = usePlayerStore((s) => s.currentTrack);
  const queue = usePlayerStore((s) => s.queue);
  const queueIndex = usePlayerStore((s) => s.queueIndex);
  const playbackContext = usePlayerStore((s) => s.playbackContext);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isLoading = usePlayerStore((s) => s.isLoading);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const volume = usePlayerStore((s) => s.volume);
  const muted = usePlayerStore((s) => s.muted);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const palette = usePlayerStore((s) => s.ambientPalette);
  const errorMessage = usePlayerStore((s) => s.errorMessage);

  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const playNext = usePlayerStore((s) => s.playNext);
  const playPrevious = usePlayerStore((s) => s.playPrevious);
  const seek = usePlayerStore((s) => s.seek);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleMute = usePlayerStore((s) => s.toggleMute);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeat = usePlayerStore((s) => s.cycleRepeat);
  const toggleLikeCurrent = usePlayerStore((s) => s.toggleLikeCurrent);

  const visStyle = usePreferencesStore((s) => s.prefs.visualizerStyle);
  const setVisualizerStyle = usePreferencesStore((s) => s.setVisualizerStyle);
  const reducedMotion = usePreferencesStore((s) => s.prefs.reducedMotion);

  const isDownloaded = useDownloadStore((s) => (track ? s.isDownloaded(track.id) : false));
  const activeDownloads = useDownloadStore((s) => s.activeDownloads);
  const isDownloading = Boolean(track && activeDownloads[track.id]);
  const downloadTrack = useDownloadStore((s) => s.downloadTrack);

  const sleepTimerEndsAt = usePlayerStore((s) => s.sleepTimerEndsAt);
  const sleepAfterTrack = usePlayerStore((s) => s.sleepAfterTrack);
  const setSleepTimer = usePlayerStore((s) => s.setSleepTimer);

  const [showLyrics, setShowLyrics] = useState(false);
  const [carMode, setCarMode] = useState(false);
  const [sleepSheetOpen, setSleepSheetOpen] = useState(false);
  const [customSleepOpen, setCustomSleepOpen] = useState(false);
  const [customHours, setCustomHours] = useState(0);
  const [customMinutes, setCustomMinutes] = useState(25);
  const [clockDialTarget, setClockDialTarget] = useState<'hours' | 'minutes'>('minutes');
  const [modeFlash, setModeFlash] = useState<string | null>(null);
  const modeFlashTimerRef = useRef<number | null>(null);
  const [outputSheetOpen, setOutputSheetOpen] = useState(false);
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [shareAtTimestamp, setShareAtTimestamp] = useState(false);
  const [audioDevices, setAudioDevices] = useState<Array<{ deviceId: string; label: string }>>([]);
  const [activeDeviceId, setActiveDeviceId] = useState('default');
  const [sharedFlash, setSharedFlash] = useState(false);
  const [dragSeek, setDragSeek] = useState<number | null>(null);
  const [artworkSlideX, setArtworkSlideX] = useState(0);
  const draggingRef = useRef(false);
  const artworkTouchRef = useRef<{ x: number; y: number } | null>(null);
  const headerTouchRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        void togglePlayPause();
      } else if (e.code === 'ArrowRight') {
        seek(Math.min(duration || currentTime + 5, currentTime + 5));
      } else if (e.code === 'ArrowLeft') {
        seek(Math.max(0, currentTime - 5));
      } else if (e.key.toLowerCase() === 'm') {
        toggleMute();
      } else if (e.key.toLowerCase() === 'l') {
        setShowLyrics((v) => !v);
      } else if (e.key.toLowerCase() === 'q') {
        setQueueOpen(true);
      } else if (e.code === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentTime, duration, open, seek, setOpen, setQueueOpen, toggleMute, togglePlayPause]);

  if (!open || !track) return null;

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const displayTime = dragSeek !== null ? dragSeek : Math.min(currentTime, safeDuration || currentTime);
  const progressPct = safeDuration > 0 ? Math.min(100, (displayTime / safeDuration) * 100) : 0;

  const openOutputSheet = async () => {
    setOutputSheetOpen(true);
    try {
      if (navigator.mediaDevices?.enumerateDevices) {
        const list = await navigator.mediaDevices.enumerateDevices();
        const outputs = list
          .filter((d) => d.kind === 'audiooutput')
          .map((d, idx) => ({
            deviceId: d.deviceId || `out-${idx}`,
            label: d.label || (idx === 0 ? 'This Device (Default)' : `Audio Output ${idx + 1}`),
          }));
        if (outputs.length > 0) {
          setAudioDevices(outputs);
          return;
        }
      }
    } catch {
      // ignore permission errors
    }
    setAudioDevices([
      { deviceId: 'default', label: 'This Phone / Browser' },
      { deviceId: 'bluetooth', label: 'Bluetooth / External Speaker (OS)' },
    ]);
  };

  const prevTrack = queueIndex > 0 ? queue[queueIndex - 1] : null;
  const nextTrack = queueIndex >= 0 && queueIndex + 1 < queue.length ? queue[queueIndex + 1] : null;

  const sleepLabel = sleepAfterTrack
    ? 'End of track'
    : sleepTimerEndsAt
      ? `${Math.max(1, Math.ceil((sleepTimerEndsAt - Date.now()) / 60_000))}m`
      : 'Sleep';

  const cycleVisualizerMode = () => {
    const idx = VIS_MODES.indexOf(visStyle);
    const next = VIS_MODES[(idx + 1) % VIS_MODES.length];
    void setVisualizerStyle(next);
    if (modeFlashTimerRef.current) window.clearTimeout(modeFlashTimerRef.current);
    setModeFlash(next);
    modeFlashTimerRef.current = window.setTimeout(() => setModeFlash(null), 1600);
  };

  return (
    <div className="fixed inset-0 z-50 flex h-dvh w-full flex-col overflow-hidden bg-sw-obsidian text-white pt-safe pb-safe px-safe">
      {/* Dynamic Artwork Ambient Backdrop (auto-adaptive to cover poster colors) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-all duration-1000"
        style={{
          background: `radial-gradient(circle at 28% 22%, rgba(${palette.primary.join(',')}, 0.72), transparent 58%), radial-gradient(circle at 76% 74%, rgba(${palette.tertiary.join(',')}, 0.58), transparent 62%), radial-gradient(circle at 50% 50%, rgba(${palette.secondary.join(',')}, 0.45), transparent 72%), linear-gradient(180deg, rgba(10,9,18,0.68) 0%, #07060c 100%)`,
        }}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full opacity-55 blur-3xl transition-colors duration-1000 ${
          !reducedMotion && isPlaying ? 'sw-ambient-drift-a' : ''
        }`}
        style={{ backgroundColor: palette.accentHex || `rgb(${palette.primary.join(',')})` }}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full opacity-45 blur-3xl transition-colors duration-1000 ${
          !reducedMotion && isPlaying ? 'sw-ambient-drift-b' : ''
        }`}
        style={{ backgroundColor: `rgb(${palette.tertiary.join(',')})` }}
      />
      {track.artwork && (
        <img
          src={track.artwork}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-25 blur-3xl transition-opacity duration-1000"
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/20 via-black/30 to-black/75"
      />

      {/* Header (dedicated swipe-down handle) */}
      <header
        onTouchStart={(e) => {
          const t = e.touches[0];
          headerTouchRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          if (!headerTouchRef.current) return;
          const t = e.changedTouches[0];
          const dy = t.clientY - headerTouchRef.current.y;
          const dx = t.clientX - headerTouchRef.current.x;
          headerTouchRef.current = null;
          if (dy > 60 && Math.abs(dy) > Math.abs(dx)) setOpen(false);
        }}
        className="relative z-10 flex shrink-0 items-center justify-between px-4 py-2.5 sm:px-8 sm:py-4"
      >
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Minimize Now Playing"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
        >
          <ChevronDown className="h-5 w-5" />
        </button>

        <div className="text-center">
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/60">
            {playbackContext?.label ? `Playing from ${playbackContext.label}` : 'Now Playing'}
          </p>
          {playbackContext?.route ? (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate(playbackContext.route!);
              }}
              className="mt-0.5 text-xs font-semibold text-violet-200 underline-offset-2 hover:underline"
            >
              {playbackContext.sublabel || track.audioQuality || 'Open Collection'}
            </button>
          ) : (
            <p className="mt-0.5 text-xs font-medium text-white/80">
              {track.audioQuality || 'High Quality'}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCarMode((v) => !v)}
            aria-label={carMode ? 'Exit Car Mode' : 'Enter Car Mode'}
            title="Car Mode"
            className={`flex h-10 w-10 items-center justify-center rounded-full transition active:scale-95 ${
              carMode ? 'bg-violet-600 text-white' : 'bg-white/10 hover:bg-white/20'
            }`}
          >
            <Car className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setQueueOpen(true)}
            aria-label="Open Queue"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition active:scale-95 hover:bg-white/20"
          >
            <ListMusic className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Center Content (responsive portrait + landscape phone layout) */}
      {carMode ? (
        <div className="relative z-10 mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-between overflow-hidden px-5 py-4 text-center sm:px-8 sm:py-6">
          <div
            className="pointer-events-none absolute inset-0 -z-10 opacity-75 transition-all duration-1000"
            style={{
              background: `radial-gradient(circle at 50% 28%, ${palette.accentHex || '#8b5cf6'}55, rgba(${palette.secondary.join(',')}, 0.42) 48%, transparent 82%)`,
            }}
          />
          <div className="flex flex-col items-center gap-4 my-auto w-full">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-violet-200 backdrop-blur-md">
              <Car className="h-3.5 w-3.5" /> Car Play
            </span>
            <div className="relative">
              <div
                className="pointer-events-none absolute -inset-3 rounded-[2rem] opacity-65 blur-2xl transition-colors duration-700"
                style={{ backgroundColor: palette.accentHex || '#8b5cf6' }}
              />
              <img
                src={track.artwork || '/stillworks-play-logo.webp'}
                alt={track.title}
                className="relative h-40 w-40 rounded-3xl object-cover shadow-2xl ring-1 ring-white/15 sm:h-52 sm:w-52"
              />
            </div>
            <div className="w-full max-w-md space-y-1">
              <h1 className="line-clamp-2 font-display text-2xl font-extrabold leading-tight text-white sm:text-4xl">
                {track.title}
              </h1>
              <button
                type="button"
                onClick={() => {
                  setCarMode(false);
                  setOpen(false);
                  navigate(
                    track.artistId
                      ? `/artist/${encodeURIComponent(track.artistId)}`
                      : `/search?q=${encodeURIComponent(track.artist)}`
                  );
                }}
                className="mx-auto block max-w-full truncate text-base font-medium text-white/80 underline-offset-4 hover:text-white hover:underline sm:text-lg"
              >
                {track.artist}
              </button>
            </div>
            <div className="w-full max-w-md px-2">
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${progressPct}%`,
                    backgroundColor: palette.accentHex || '#a855f7',
                  }}
                />
              </div>
              <div className="mt-1.5 flex justify-between text-xs tabular-nums text-white/65">
                <span>{formatDuration(displayTime)}</span>
                <span>{formatDuration(safeDuration)}</span>
              </div>
            </div>
          </div>
          <div className="flex w-full items-center justify-center gap-5 py-3 sm:gap-7">
            <button
              type="button"
              onClick={() => void playPrevious()}
              aria-label="Previous track"
              className="flex h-16 w-16 items-center justify-center rounded-full bg-white/15 text-white transition active:scale-90 hover:bg-white/25 sm:h-20 sm:w-20"
            >
              <SkipBack className="h-8 w-8 sm:h-9 sm:w-9" />
            </button>
            <button
              type="button"
              onClick={() => void togglePlayPause()}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="flex h-20 w-20 items-center justify-center rounded-full bg-white text-black shadow-2xl transition active:scale-90 sm:h-24 sm:w-24"
            >
              {isPlaying ? <Pause className="h-10 w-10 fill-current sm:h-11 sm:w-11" /> : <Play className="h-10 w-10 fill-current sm:h-11 sm:w-11" />}
            </button>
            <button
              type="button"
              onClick={() => void playNext()}
              aria-label="Next track"
              className="flex h-16 w-16 items-center justify-center rounded-full bg-white/15 text-white transition active:scale-90 hover:bg-white/25 sm:h-20 sm:w-20"
            >
              <SkipForward className="h-8 w-8 sm:h-9 sm:w-9" />
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pb-2">
            <button
              type="button"
              onClick={toggleShuffle}
              aria-label="Toggle shuffle"
              className={`flex h-12 items-center gap-2 rounded-full px-5 text-sm font-semibold transition active:scale-95 ${
                shuffle ? 'bg-violet-600 text-white' : 'bg-white/10 text-white'
              }`}
            >
              <Shuffle className="h-4 w-4" />
              Shuffle
            </button>
            <button
              type="button"
              onClick={() => void toggleLikeCurrent()}
              aria-label={track.liked ? 'Unlike song' : 'Like song'}
              className={`flex h-12 items-center gap-2 rounded-full px-5 text-sm font-semibold transition active:scale-95 ${
                track.liked ? 'bg-rose-500/25 text-rose-300' : 'bg-white/10 text-white'
              }`}
            >
              <Heart className={`h-4 w-4 ${track.liked ? 'fill-current' : ''}`} />
              {track.liked ? 'Liked' : 'Like'}
            </button>
            <button
              type="button"
              onClick={() => setCarMode(false)}
              className="flex h-12 items-center rounded-full bg-white/10 px-5 text-sm font-semibold text-white transition active:scale-95 hover:bg-white/20"
            >
              Exit Car Play
            </button>
          </div>
        </div>
      ) : (
      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col justify-between gap-2 px-4 pb-4 sm:px-8 sm:pb-5 lg:grid lg:grid-cols-12 lg:items-center lg:gap-10 [@media(max-height:540px)]:grid [@media(max-height:540px)]:grid-cols-12 [@media(max-height:540px)]:items-center [@media(max-height:540px)]:gap-5">
        {/* Left: Artwork / Mobile Lyrics */}
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center lg:col-span-6 [@media(max-height:540px)]:col-span-5">
          {/* Desktop always shows artwork; mobile toggles between artwork and lyrics cleanly */}
          <div
            onTouchStart={(e) => {
              const t = e.touches[0];
              artworkTouchRef.current = { x: t.clientX, y: t.clientY };
            }}
            onTouchMove={(e) => {
              if (!artworkTouchRef.current) return;
              const t = e.touches[0];
              const dx = t.clientX - artworkTouchRef.current.x;
              const dy = t.clientY - artworkTouchRef.current.y;
              if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) {
                setArtworkSlideX(Math.max(-110, Math.min(110, dx)));
              }
            }}
            onTouchEnd={(e) => {
              setArtworkSlideX(0);
              if (!artworkTouchRef.current) return;
              const t = e.changedTouches[0];
              const dx = t.clientX - artworkTouchRef.current.x;
              const dy = t.clientY - artworkTouchRef.current.y;
              artworkTouchRef.current = null;
              if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy)) {
                if (dx < 0) void playNext();
                else void playPrevious();
              } else if (dy > 90 && Math.abs(dy) > Math.abs(dx)) {
                setOpen(false);
              }
            }}
            onTouchCancel={() => setArtworkSlideX(0)}
            className={`${
              showLyrics ? 'hidden lg:flex' : 'flex'
            } touch-pan-y relative flex-col items-center justify-center`}
          >
            <div className="relative flex items-center justify-center">
              {artworkSlideX > 18 && prevTrack?.artwork && (
                <img
                  src={prevTrack.artwork}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-12 z-0 h-28 w-28 rounded-2xl object-cover opacity-55 shadow-lg transition-opacity"
                />
              )}
              {artworkSlideX < -18 && nextTrack?.artwork && (
                <img
                  src={nextTrack.artwork}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-12 z-0 h-28 w-28 rounded-2xl object-cover opacity-55 shadow-lg transition-opacity"
                />
              )}
              {visStyle === 'ambient' && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute -inset-4 z-0 rounded-[2rem] opacity-65 blur-2xl transition-colors duration-1000 ${
                    isPlaying && !reducedMotion ? 'animate-pulse' : ''
                  }`}
                  style={{ backgroundColor: palette.accentHex || `rgb(${palette.primary.join(',')})` }}
                />
              )}
              {visStyle === 'circular' && (
                <AudioVisualizer
                  mode="circular"
                  active={open}
                  className="pointer-events-none absolute inset-0 z-0 scale-[1.52]"
                />
              )}

              <button
                type="button"
                onClick={cycleVisualizerMode}
                title="Tap artwork to switch visualizer mode"
                style={{
                  transform: artworkSlideX ? `translateX(${artworkSlideX}px)` : undefined,
                  transition: artworkSlideX ? 'none' : 'transform 220ms ease-out',
                }}
                className={`group relative z-10 aspect-square max-h-[26dvh] w-auto overflow-hidden rounded-3xl shadow-artwork transition-transform duration-700 sm:max-h-[38dvh] lg:max-h-[46vh] [@media(max-height:540px)]:max-h-[54dvh] ${
                  isPlaying && !reducedMotion ? 'scale-100' : 'scale-[0.95]'
                }`}
              >
                <img
                  src={track.artwork || '/stillworks-play-logo.webp'}
                  alt={track.title}
                  className="h-full w-full object-cover"
                />
                <div
                  className={`absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-semibold capitalize text-white/90 backdrop-blur-md transition-opacity ${
                    modeFlash ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                  }`}
                >
                  <Sparkles className="h-3 w-3 text-violet-300" />
                  {visStyle}
                </div>
              </button>
            </div>

            {(visStyle === 'spectrum' || visStyle === 'waveform') && (
              <AudioVisualizer
                mode={visStyle}
                active={open}
                className="mt-3 h-14 w-full max-w-[340px] rounded-2xl bg-black/25 px-2"
              />
            )}
          </div>

          {showLyrics && (
            <div className="h-full min-h-0 w-full max-w-md lg:hidden">
              <LyricsPanel track={track} />
            </div>
          )}
        </div>

        {/* Right: Track Controls & Desktop Lyrics */}
        <div className="flex shrink-0 flex-col gap-3 sm:gap-4 lg:col-span-6 [@media(max-height:540px)]:col-span-7 [@media(max-height:540px)]:gap-2">
          {showLyrics && (
            <div className="hidden lg:block">
              <div className="sw-glass-panel h-64 rounded-3xl p-5">
                <LyricsPanel track={track} />
              </div>
            </div>
          )}

          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="line-clamp-2 font-display text-lg font-bold leading-snug tracking-tight sm:text-3xl">
                {track.title}
              </h1>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  navigate(
                    track.artistId
                      ? `/artist/${encodeURIComponent(track.artistId)}`
                      : `/search?q=${encodeURIComponent(track.artist)}`
                  );
                }}
                className="mt-0.5 block max-w-full truncate text-left text-sm font-medium text-white/80 underline-offset-4 transition hover:text-violet-300 hover:underline sm:text-base"
              >
                {track.artist}
              </button>
              {track.album && track.album !== 'Single' && (
                <p className="truncate text-xs text-white/50">{track.album}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => void toggleLikeCurrent()}
              aria-label={track.liked ? 'Unlike song' : 'Like song'}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition ${
                track.liked
                  ? 'bg-rose-500/20 text-rose-400'
                  : 'bg-white/10 text-white/70 hover:bg-white/20 hover:text-white'
              }`}
            >
              <Heart className={`h-5 w-5 ${track.liked ? 'fill-current' : ''}`} />
            </button>
          </div>

          {errorMessage && (
            <div className="rounded-2xl border border-amber-400/30 bg-amber-500/15 px-4 py-2 text-xs text-amber-200">
              {errorMessage}
            </div>
          )}

          <div>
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
              aria-label="Seek track position"
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/20 accent-violet-400"
              style={{
                background: `linear-gradient(to right, ${palette.accentHex || '#a855f7'} ${progressPct}%, rgba(255,255,255,0.2) ${progressPct}%)`,
              }}
            />
            <div className="mt-1.5 flex justify-between text-xs tabular-nums text-white/60">
              <span>{formatDuration(displayTime)}</span>
              <span>{formatDuration(safeDuration)}</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={toggleShuffle}
              aria-label="Toggle shuffle"
              className={`rounded-full p-2.5 transition ${
                shuffle ? 'bg-violet-500/20 text-violet-300' : 'text-white/60 hover:text-white'
              }`}
            >
              <Shuffle className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => void playPrevious()}
              aria-label="Previous track"
              className="rounded-full p-2.5 text-white hover:bg-white/10"
            >
              <SkipBack className="h-6 w-6 fill-current sm:h-7 sm:w-7" />
            </button>

            <button
              type="button"
              onClick={() => void togglePlayPause()}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-black shadow-xl transition hover:scale-105 active:scale-95 sm:h-16 sm:w-16"
            >
              {isLoading ? (
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-black border-t-transparent" />
              ) : isPlaying ? (
                <Pause className="h-6 w-6 fill-current sm:h-7 sm:w-7" />
              ) : (
                <Play className="h-6 w-6 fill-current sm:h-7 sm:w-7" />
              )}
            </button>

            <button
              type="button"
              onClick={() => void playNext()}
              aria-label="Next track"
              className="rounded-full p-2.5 text-white hover:bg-white/10"
            >
              <SkipForward className="h-6 w-6 fill-current sm:h-7 sm:w-7" />
            </button>

            <button
              type="button"
              onClick={cycleRepeat}
              aria-label="Cycle repeat mode"
              className={`rounded-full p-2.5 transition ${
                repeatMode !== 'off'
                  ? 'bg-violet-500/20 text-violet-300'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="h-5 w-5" />
              ) : (
                <Repeat className="h-5 w-5" />
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="rounded-full p-2 text-white/70 hover:bg-white/10 hover:text-white"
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
                className="h-1 w-20 cursor-pointer appearance-none rounded-full bg-white/25 accent-white sm:w-28"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => void openOutputSheet()}
                aria-label="Audio output device"
                className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium transition active:scale-95 hover:bg-white/20"
              >
                <Speaker className="h-3.5 w-3.5 text-violet-300" />
                Output
              </button>

              <button
                type="button"
                onClick={cycleVisualizerMode}
                aria-label="Switch ambience visualizer"
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                  visStyle !== 'ambient'
                    ? 'bg-violet-500/30 text-violet-100 ring-1 ring-violet-400/40'
                    : 'bg-white/10 hover:bg-white/20'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-violet-300" />
                <span className="capitalize">{visStyle === 'ambient' ? 'Ambience' : visStyle}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowLyrics((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                  showLyrics ? 'bg-violet-500 text-white' : 'bg-white/10 hover:bg-white/20'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Lyrics
              </button>

              <button
                type="button"
                onClick={() => setShareSheetOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium transition active:scale-95 hover:bg-white/20"
              >
                {sharedFlash ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Share2 className="h-3.5 w-3.5" />
                )}
                {sharedFlash ? 'Copied' : 'Share'}
              </button>

              <button
                type="button"
                onClick={() => setSleepSheetOpen(true)}
                title="Sleep timer"
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                  sleepTimerEndsAt || sleepAfterTrack
                    ? 'bg-violet-500 text-white'
                    : 'bg-white/10 hover:bg-white/20'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                {sleepLabel}
              </button>

              <button
                type="button"
                onClick={() => void downloadTrack(track)}
                disabled={isDownloaded || isDownloading}
                title={isDownloaded ? 'Saved Offline' : isDownloading ? 'Saving...' : 'Save for Offline'}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all duration-300 active:scale-95 ${
                  isDownloaded
                    ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                    : isDownloading
                      ? 'bg-violet-500/25 text-violet-200 ring-1 ring-violet-400/40'
                      : 'bg-white/10 hover:bg-white/20'
                }`}
              >
                {isDownloading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : isDownloaded ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {isDownloading ? 'Saving...' : isDownloaded ? 'Saved' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Sleep Timer Sheet (Glassmorphism UI + Custom Clock Picker) */}
      {sleepSheetOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => {
            setSleepSheetOpen(false);
            setCustomSleepOpen(false);
          }}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-white/20 bg-white/10 p-5 text-white shadow-[0_24px_64px_rgba(0,0,0,0.65)] backdrop-blur-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Moon className="h-4 w-4 text-violet-300" />
                <h3 className="font-display text-base font-bold">
                  {customSleepOpen ? 'Custom Sleep Clock' : 'Sleep Timer'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSleepSheetOpen(false);
                  setCustomSleepOpen(false);
                }}
                aria-label="Close sleep timer"
                className="rounded-full bg-white/10 p-1.5 text-white/75 transition hover:bg-white/20 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {customSleepOpen ? (
              <div className="space-y-4">
                {/* Interactive Analog Clock Dial */}
                <div className="flex flex-col items-center">
                  <div className="mb-2 flex items-center gap-2 rounded-full bg-black/25 p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setClockDialTarget('hours')}
                      className={`rounded-full px-3 py-1 font-semibold transition ${
                        clockDialTarget === 'hours' ? 'bg-violet-500 text-white' : 'text-white/70'
                      }`}
                    >
                      Hours ({customHours})
                    </button>
                    <button
                      type="button"
                      onClick={() => setClockDialTarget('minutes')}
                      className={`rounded-full px-3 py-1 font-semibold transition ${
                        clockDialTarget === 'minutes' ? 'bg-violet-500 text-white' : 'text-white/70'
                      }`}
                    >
                      Minutes ({String(customMinutes).padStart(2, '0')})
                    </button>
                  </div>

                  <svg viewBox="0 0 200 200" className="h-48 w-48 select-none">
                    <circle
                      cx="100"
                      cy="100"
                      r="90"
                      fill="rgba(12,10,24,0.45)"
                      stroke="rgba(255,255,255,0.2)"
                      strokeWidth="2"
                    />
                    {/* Clock hour/minute markers */}
                    {Array.from({ length: 12 }, (_, idx) => {
                      const val = clockDialTarget === 'hours' ? idx : idx * 5;
                      const angle = ((idx * 30 - 90) * Math.PI) / 180;
                      const x = 100 + Math.cos(angle) * 70;
                      const y = 100 + Math.sin(angle) * 70;
                      const isActive =
                        clockDialTarget === 'hours'
                          ? customHours % 12 === idx
                          : Math.round(customMinutes / 5) * 5 === val || (val === 0 && customMinutes === 0);
                      return (
                        <g
                          key={idx}
                          className="cursor-pointer"
                          onClick={() => {
                            if (clockDialTarget === 'hours') {
                              setCustomHours(idx);
                            } else {
                              setCustomMinutes(val);
                            }
                          }}
                        >
                          <circle
                            cx={x}
                            cy={y}
                            r="14"
                            fill={isActive ? '#8b5cf6' : 'rgba(255,255,255,0.08)'}
                          />
                          <text
                            x={x}
                            y={y + 4}
                            textAnchor="middle"
                            fontSize="11"
                            fontWeight="700"
                            fill="#ffffff"
                          >
                            {clockDialTarget === 'hours' ? idx : String(val).padStart(2, '0')}
                          </text>
                        </g>
                      );
                    })}
                    {/* Hour Hand */}
                    <line
                      x1="100"
                      y1="100"
                      x2={100 + Math.cos((((customHours % 12) * 30 + customMinutes * 0.5 - 90) * Math.PI) / 180) * 42}
                      y2={100 + Math.sin((((customHours % 12) * 30 + customMinutes * 0.5 - 90) * Math.PI) / 180) * 42}
                      stroke="#c4b5fd"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                    {/* Minute Hand */}
                    <line
                      x1="100"
                      y1="100"
                      x2={100 + Math.cos(((customMinutes * 6 - 90) * Math.PI) / 180) * 56}
                      y2={100 + Math.sin(((customMinutes * 6 - 90) * Math.PI) / 180) * 56}
                      stroke="#ffffff"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <circle cx="100" cy="100" r="4.5" fill="#a855f7" />
                  </svg>
                </div>

                {/* Fine Hour & Minute Steppers */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-white/15 bg-white/5 p-2.5 text-center">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-white/60">Hours</p>
                    <div className="mt-1 flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCustomHours((h) => Math.max(0, h - 1))}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-sm font-bold hover:bg-white/20"
                      >
                        -
                      </button>
                      <span className="w-7 text-lg font-bold tabular-nums">{customHours}</span>
                      <button
                        type="button"
                        onClick={() => setCustomHours((h) => Math.min(12, h + 1))}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-sm font-bold hover:bg-white/20"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/15 bg-white/5 p-2.5 text-center">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-white/60">Minutes</p>
                    <div className="mt-1 flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCustomMinutes((m) => (m - 1 + 60) % 60)}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-sm font-bold hover:bg-white/20"
                      >
                        -
                      </button>
                      <span className="w-7 text-lg font-bold tabular-nums">{String(customMinutes).padStart(2, '0')}</span>
                      <button
                        type="button"
                        onClick={() => setCustomMinutes((m) => (m + 1) % 60)}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-sm font-bold hover:bg-white/20"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setCustomSleepOpen(false)}
                    className="flex-1 rounded-full border border-white/15 bg-white/10 py-2.5 text-xs font-semibold hover:bg-white/20"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={customHours * 60 + customMinutes <= 0}
                    onClick={() => {
                      const total = customHours * 60 + customMinutes;
                      if (total > 0) {
                        setSleepTimer(total);
                        setCustomSleepOpen(false);
                        setSleepSheetOpen(false);
                      }
                    }}
                    className="flex-1 rounded-full bg-violet-600 py-2.5 text-xs font-semibold text-white shadow-lg transition hover:bg-violet-500 disabled:opacity-50"
                  >
                    Set ({customHours > 0 ? `${customHours}h ` : ''}{customMinutes}m)
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {([5, 10, 15, 30, 45, 60] as const).map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      setSleepTimer(mins);
                      setSleepSheetOpen(false);
                    }}
                    className="rounded-2xl border border-white/10 bg-white/10 px-3 py-2.5 text-sm font-medium text-white backdrop-blur-md transition active:scale-95 hover:bg-violet-500/30"
                  >
                    {mins === 60 ? '1 hour' : `${mins} minutes`}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setSleepTimer('end-of-track');
                    setSleepSheetOpen(false);
                  }}
                  className="col-span-2 rounded-2xl border border-white/10 bg-white/10 px-3 py-2.5 text-sm font-medium text-white backdrop-blur-md transition active:scale-95 hover:bg-violet-500/30"
                >
                  End of current track
                </button>
                <button
                  type="button"
                  onClick={() => setCustomSleepOpen(true)}
                  className="col-span-2 inline-flex items-center justify-center gap-2 rounded-2xl border border-violet-400/35 bg-violet-500/20 px-3 py-2.5 text-sm font-semibold text-violet-100 backdrop-blur-md transition active:scale-95 hover:bg-violet-500/35"
                >
                  <Clock className="h-4 w-4 text-violet-300" /> Custom Time
                </button>
                {(sleepTimerEndsAt || sleepAfterTrack) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSleepTimer(null);
                      setSleepSheetOpen(false);
                    }}
                    className="col-span-2 rounded-2xl border border-rose-400/25 bg-rose-500/20 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/30"
                  >
                    Turn off timer
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Audio Output Switcher Sheet */}
      {outputSheetOpen && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-4 sm:items-center" onClick={() => setOutputSheetOpen(false)}>
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#121218] p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Connect / Audio Output</h3>
              <button type="button" onClick={() => setOutputSheetOpen(false)} aria-label="Close output picker" className="rounded-full p-1 text-white/60 hover:bg-white/10">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2">
              {audioDevices.map((dev) => (
                <button
                  key={dev.deviceId}
                  type="button"
                  onClick={async () => {
                    setActiveDeviceId(dev.deviceId);
                    await audioEngine.setOutputDevice(dev.deviceId);
                    setOutputSheetOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3.5 py-3 text-left text-sm transition ${
                    activeDeviceId === dev.deviceId
                      ? 'bg-violet-500/20 text-violet-200 ring-1 ring-violet-400/40'
                      : 'bg-white/5 text-white hover:bg-white/10'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    {dev.label.toLowerCase().includes('bluetooth') ? (
                      <Bluetooth className="h-4 w-4 text-sky-400" />
                    ) : (
                      <Speaker className="h-4 w-4 text-violet-300" />
                    )}
                    <span className="truncate">{dev.label}</span>
                  </span>
                  {activeDeviceId === dev.deviceId && <Check className="h-4 w-4 text-violet-300" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Share Sheet with Timestamp */}
      {shareSheetOpen && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-4 sm:items-center" onClick={() => setShareSheetOpen(false)}>
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#121218] p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Share Track</h3>
              <button type="button" onClick={() => setShareSheetOpen(false)} aria-label="Close share sheet" className="rounded-full p-1 text-white/60 hover:bg-white/10">
                <X className="h-4 w-4" />
              </button>
            </div>
            <label className="mb-4 flex cursor-pointer items-center gap-3 rounded-2xl bg-white/5 px-3.5 py-3 text-sm text-white">
              <input
                type="checkbox"
                checked={shareAtTimestamp}
                onChange={(e) => setShareAtTimestamp(e.target.checked)}
                className="h-4 w-4 rounded accent-violet-500"
              />
              <span>Share starting at {formatDuration(displayTime)}</span>
            </label>
            <button
              type="button"
              onClick={() => {
                const startSec = shareAtTimestamp ? Math.floor(displayTime) : undefined;
                void shareTrack(track, startSec).then((res) => {
                  if (res === 'shared' || res === 'copied') {
                    setSharedFlash(true);
                    window.setTimeout(() => setSharedFlash(false), 1600);
                  }
                  setShareSheetOpen(false);
                });
              }}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
            >
              <Share2 className="h-4 w-4" /> Copy / Share Link
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
