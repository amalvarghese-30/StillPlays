import { create } from 'zustand';
import type { PlaybackContextInfo, PlaybackSourceInfo, PlaybackStatus, Track } from '../types/music';
import { apiRequest } from '../services/api';
import { trackAnalyticsEvent } from '../services/analytics';
import { audioEngine } from '../player/AudioEngine';
import { getOfflineTrackRecord } from '../services/offlineStorage';
import { extractPaletteFromArtwork, type AmbientPalette } from '../utils/colorExtractor';
import { useDownloadStore } from './useDownloadStore';
import { usePreferencesStore } from './usePreferencesStore';

export type RepeatMode = 'off' | 'all' | 'one';

export function getPlaybackDeviceId(): string {
  try {
    const key = 'sw_playback_device_id';
    let id = sessionStorage.getItem(key);
    if (!id) {
      id =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(key, id);
    }
    return id;
  } catch {
    return 'dev_default';
  }
}

function claimPlaybackSession(trackTitle?: string): void {
  void apiRequest('/api/playback/claim', {
    method: 'POST',
    body: JSON.stringify({
      deviceId: getPlaybackDeviceId(),
      trackTitle: trackTitle || '',
    }),
  }).catch(() => {});
}

interface YouTubeBridge {
  loadVideo: (videoId: string, startSeconds?: number) => void;
  play: () => void;
  pause: () => void;
  seek: (seconds: number) => void;
  setVolume: (vol: number) => void;
  setMuted: (muted: boolean) => void;
  stop: () => void;
}

interface PlayerState {
  currentTrack: Track | null;
  sourceInfo: PlaybackSourceInfo | null;
  queue: Track[];
  priorityQueue: Track[];
  queueIndex: number;
  playbackContext: PlaybackContextInfo | null;
  history: Track[];
  playbackStatus: PlaybackStatus;
  playRequestSeq: number;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  nowPlayingOpen: boolean;
  queueOpen: boolean;
  errorMessage: string | null;
  ambientPalette: AmbientPalette;
  ytBridge: YouTubeBridge | null;
  lastRemovedQueueItem: { track: Track; index: number } | null;
  sleepTimerEndsAt: number | null;
  sleepAfterTrack: boolean;

  setYtBridge: (bridge: YouTubeBridge | null) => void;
  setNowPlayingOpen: (open: boolean) => void;
  setQueueOpen: (open: boolean) => void;
  setPlaybackContext: (ctx: PlaybackContextInfo | null) => void;
  playTrack: (
    track: Track,
    newQueue?: Track[],
    startAtSeconds?: number,
    contextInfo?: PlaybackContextInfo | null
  ) => Promise<void>;
  play: () => Promise<void>;
  togglePlayPause: () => Promise<void>;
  pause: () => void;
  pauseForOtherDevice: () => void;
  playNext: () => Promise<void>;
  playPrevious: () => Promise<void>;
  seek: (seconds: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  addToQueue: (track: Track, playNext?: boolean) => void;
  removeFromPriorityQueue: (index: number) => void;
  clearPriorityQueue: () => void;
  removeFromQueue: (index: number) => void;
  undoRemoveFromQueue: () => void;
  reorderQueue: (fromIdx: number, toIdx: number) => void;
  clearQueue: () => void;
  setSleepTimer: (minutes: number | 'end-of-track' | null) => void;
  updatePlaybackProgress: (time: number, duration?: number) => void;
  handleTrackEnded: () => void;
  setExternalPlayingState: (playing: boolean, status?: PlaybackStatus) => void;
  restoreLastSession: (serverSession?: {
    track?: Track;
    positionSeconds: number;
    queue: Track[];
  }) => void;
  toggleLikeCurrent: () => Promise<void>;
  clearError: () => void;
}

let historyLoggedForTrackId: string | null = null;
let sessionSaveTimer: number | null = null;
let activePlayAbortController: AbortController | null = null;
let sleepTimerHandle: number | null = null;

function persistSessionLocal(track: Track | null, pos: number, queue: Track[]): void {
  if (!track) return;
  try {
    localStorage.setItem(
      'sw_last_session',
      JSON.stringify({ track, positionSeconds: pos, queue: queue.slice(0, 40) })
    );
  } catch {
    // ignore storage quota errors
  }
}

function scheduleSessionPersist(track: Track | null, pos: number, queue: Track[]): void {
  persistSessionLocal(track, pos, queue);
  if (sessionSaveTimer) window.clearTimeout(sessionSaveTimer);
  sessionSaveTimer = window.setTimeout(() => {
    if (!track) return;
    void apiRequest('/api/preferences', {
      method: 'PUT',
      body: JSON.stringify({
        lastSession: { track, positionSeconds: pos, queue: queue.slice(0, 30) },
      }),
    }).catch(() => {});
  }, 2500);
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  currentTrack: null,
  sourceInfo: null,
  queue: [],
  priorityQueue: [],
  queueIndex: -1,
  playbackContext: null,
  history: [],
  playbackStatus: 'idle',
  playRequestSeq: 0,
  isPlaying: false,
  isLoading: false,
  currentTime: 0,
  duration: 0,
  volume: 0.85,
  muted: false,
  shuffle: false,
  repeatMode: 'off',
  nowPlayingOpen: false,
  queueOpen: false,
  errorMessage: null,
  ambientPalette: {
    primary: [110, 44, 178],
    secondary: [30, 32, 92],
    tertiary: [122, 34, 86],
    accentHex: '#9333ea',
  },
  ytBridge: null,
  lastRemovedQueueItem: null,
  sleepTimerEndsAt: null,
  sleepAfterTrack: false,

  setYtBridge: (bridge) => set({ ytBridge: bridge }),
  setNowPlayingOpen: (open) => set({ nowPlayingOpen: open }),
  setQueueOpen: (open) => set({ queueOpen: open }),
  setPlaybackContext: (ctx) => set({ playbackContext: ctx }),
  clearError: () => set({ errorMessage: null }),

  playTrack: async (track, newQueue, startAtSeconds = 0, contextInfo) => {
    if (activePlayAbortController) {
      activePlayAbortController.abort();
    }
    const abortCtrl = new AbortController();
    activePlayAbortController = abortCtrl;
    const reqSeq = get().playRequestSeq + 1;

    const prev = get().currentTrack;
    const currentQueue = newQueue ? [...newQueue] : [...get().queue];
    let idx = currentQueue.findIndex((t) => t.id === track.id);
    if (idx === -1) {
      currentQueue.unshift(track);
      idx = 0;
    }

    const updatedHistory =
      prev && prev.id !== track.id ? [prev, ...get().history.slice(0, 39)] : get().history;

    set({
      currentTrack: track,
      queue: currentQueue,
      queueIndex: idx,
      ...(contextInfo !== undefined ? { playbackContext: contextInfo } : {}),
      history: updatedHistory,
      playRequestSeq: reqSeq,
      playbackStatus: 'resolving',
      isPlaying: false,
      isLoading: true,
      errorMessage: null,
      currentTime: startAtSeconds,
      duration: track.duration || 0,
    });

    const isStale = () => get().playRequestSeq !== reqSeq || abortCtrl.signal.aborted;

    trackAnalyticsEvent('sw_playback_requested', {
      provider: track.provider,
      playbackType: track.playbackType,
    });
    claimPlaybackSession(track.title);

    void extractPaletteFromArtwork(track.artwork).then((palette) => {
      if (!isStale() && get().currentTrack?.id === track.id) {
        set({ ambientPalette: palette });
      }
    });

    const syncMedia = (playing: boolean) => {
      audioEngine.syncMediaSession(track, playing, track.duration || 0, startAtSeconds, {
        onPlay: () => void get().play(),
        onPause: () => get().pause(),
        onNext: () => void get().playNext(),
        onPrev: () => void get().playPrevious(),
        onSeek: (pos) => get().seek(pos),
      });
    };

    try {
      // 1. Offline IndexedDB local vault tracks — fall through cleanly to online if missing/corrupt
      let playedOffline = false;
      if (useDownloadStore.getState().isDownloaded(track.id)) {
        const offlineRec = await getOfflineTrackRecord(track.id).catch(() => null);
        if (isStale()) return;
        if (offlineRec?.audioBlob) {
          let blobUrl: string | null = null;
          try {
            get().ytBridge?.stop();
            blobUrl = URL.createObjectURL(offlineRec.audioBlob);
            set({ playbackStatus: 'loading' });
            await audioEngine.loadAndPlay(blobUrl, true, startAtSeconds);
            if (isStale()) {
              URL.revokeObjectURL(blobUrl);
              return;
            }
            set({
              playbackStatus: 'playing',
              isPlaying: true,
              isLoading: false,
              sourceInfo: {
                provider: track.provider,
                providerTrackId: track.providerTrackId,
                playbackType: 'native-audio',
                playable: true,
                streamUrl: blobUrl,
                supportsWebAudio: true,
                supportsDownload: true,
              },
            });
            playedOffline = true;
          } catch {
            if (blobUrl) URL.revokeObjectURL(blobUrl);
            audioEngine.stop();
          }
        }
      }

      if (!playedOffline) {
        if (track.provider === 'local') {
          // 2. Local Vault track — synchronous audio.play() inside user gesture
          get().ytBridge?.stop();
          const streamUrl = `/api/stream/${encodeURIComponent(track.id)}`;
          set({
            playbackStatus: 'loading',
            sourceInfo: {
              provider: 'local',
              providerTrackId: track.providerTrackId,
              playbackType: 'native-audio',
              playable: true,
              streamUrl,
              supportsWebAudio: true,
              supportsDownload: true,
            },
          });
          await audioEngine.loadAndPlay(streamUrl, true, startAtSeconds);
          if (isStale()) return;
          set({ playbackStatus: 'playing', isPlaying: true, isLoading: false });
        } else if (track.provider === 'youtube') {
          // 3. Embedded YouTube IFrame Player API
          audioEngine.stop();
          const yt = get().ytBridge;
          if (!yt) {
            throw new Error('Player is still initializing. Please tap Play again.');
          }
          yt.setVolume(get().volume);
          yt.setMuted(get().muted);
          set({
            playbackStatus: 'loading',
            isPlaying: false,
            isLoading: true,
            sourceInfo: {
              provider: 'youtube',
              providerTrackId: track.providerTrackId,
              playbackType: 'youtube-embed',
              playable: true,
              videoId: track.providerTrackId,
              supportsWebAudio: false,
              supportsDownload: false,
            },
          });
          yt.loadVideo(track.providerTrackId, startAtSeconds);
        } else {
          // 4. Resolve playback info for remaining catalogue items
          const { source } = await apiRequest<{ source: PlaybackSourceInfo }>(
            `/api/stream/${encodeURIComponent(track.id)}/info`,
            { signal: abortCtrl.signal }
          );
          if (isStale()) return;

          if (source.playbackType === 'youtube-embed' && source.videoId) {
            audioEngine.stop();
            const yt = get().ytBridge;
            if (!yt) {
              throw new Error('Player is still initializing. Please tap Play again.');
            }
            yt.setVolume(get().volume);
            yt.setMuted(get().muted);
            set({ sourceInfo: source, playbackStatus: 'loading', isPlaying: false, isLoading: true });
            yt.loadVideo(source.videoId, startAtSeconds);
          } else if (source.playable && source.streamUrl) {
            get().ytBridge?.stop();
            set({ sourceInfo: source, playbackStatus: 'loading' });
            await audioEngine.loadAndPlay(source.streamUrl, false, startAtSeconds);
            if (isStale()) return;
            set({ playbackStatus: 'playing', isPlaying: true, isLoading: false });
          } else {
            audioEngine.stop();
            get().ytBridge?.stop();
            set({
              sourceInfo: source,
              playbackStatus: 'unavailable',
              isPlaying: false,
              isLoading: false,
              errorMessage: source.reason || 'This version is unavailable for playback.',
            });
            return;
          }
        }
      }

      if (isStale()) return;

      const audioSettings = usePreferencesStore.getState().prefs.audioSettings;
      audioEngine.applyAudioSettings(audioSettings);
      audioEngine.setVolume(get().volume);
      audioEngine.setMuted(get().muted);

      syncMedia(get().isPlaying);
      scheduleSessionPersist(track, startAtSeconds, currentQueue);

      if (historyLoggedForTrackId !== track.id) {
        historyLoggedForTrackId = track.id;
        void apiRequest('/api/history', {
          method: 'POST',
          body: JSON.stringify({ track, durationListened: 0, completed: false }),
        }).catch(() => {});
      }
    } catch (err) {
      if (isStale() || (err instanceof Error && err.name === 'AbortError')) return;
      set({
        playbackStatus: 'error',
        isPlaying: false,
        isLoading: false,
        errorMessage: err instanceof Error ? err.message : 'Unable to start playback',
      });
    }
  },

  play: async () => {
    const { currentTrack, sourceInfo, ytBridge, queue, currentTime } = get();
    if (!currentTrack) return;

    // If this track was restored from last session and no active player is loaded yet, start from saved position
    if (!sourceInfo || (!audioEngine.hasActiveSource() && sourceInfo.playbackType !== 'youtube-embed')) {
      await get().playTrack(currentTrack, queue.length ? queue : [currentTrack], currentTime || 0);
      return;
    }

    claimPlaybackSession(currentTrack.title);

    if (sourceInfo.playbackType === 'youtube-embed') {
      ytBridge?.play();
      set({ playbackStatus: 'buffering' });
      return;
    }

    try {
      await audioEngine.play();
      set({ playbackStatus: 'playing', isPlaying: true, isLoading: false, errorMessage: null });
      audioEngine.syncMediaSession(currentTrack, true, get().duration, get().currentTime, {
        onPlay: () => void get().play(),
        onPause: () => get().pause(),
        onNext: () => void get().playNext(),
        onPrev: () => void get().playPrevious(),
        onSeek: (pos) => get().seek(pos),
      });
    } catch (err) {
      set({
        playbackStatus: 'paused',
        isPlaying: false,
        errorMessage: err instanceof Error ? err.message : 'Playback interrupted. Tap Play to retry.',
      });
    }
  },

  togglePlayPause: async () => {
    if (get().isPlaying) {
      get().pause();
    } else {
      await get().play();
    }
  },

  pause: () => {
    const { currentTrack, sourceInfo, ytBridge, currentTime, queue } = get();
    if (sourceInfo?.playbackType === 'youtube-embed') ytBridge?.pause();
    else audioEngine.pause();
    set({ playbackStatus: 'paused', isPlaying: false });
    if (currentTrack) {
      persistSessionLocal(currentTrack, currentTime, queue);
      audioEngine.syncMediaSession(currentTrack, false, get().duration, currentTime, {
        onPlay: () => void get().play(),
        onPause: () => get().pause(),
        onNext: () => void get().playNext(),
        onPrev: () => void get().playPrevious(),
        onSeek: (pos) => get().seek(pos),
      });
    }
  },

  pauseForOtherDevice: () => {
    const { sourceInfo, ytBridge } = get();
    if (sourceInfo?.playbackType === 'youtube-embed') ytBridge?.pause();
    else audioEngine.pause();
    set({
      isPlaying: false,
      errorMessage: 'Playback paused — your account started playing on another device.',
    });
  },

  playNext: async () => {
    const { queue, priorityQueue, queueIndex, shuffle, repeatMode, currentTrack } = get();

    if (repeatMode === 'one' && currentTrack) {
      await get().playTrack(currentTrack, queue, 0);
      return;
    }

    if (priorityQueue.length > 0) {
      const [nextPriority, ...restPriority] = priorityQueue;
      set({ priorityQueue: restPriority });
      await get().playTrack(nextPriority, queue, 0);
      return;
    }

    if (queue.length === 0) return;

    let nextIdx = queueIndex + 1;
    if (shuffle && queue.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * queue.length);
      } while (nextIdx === queueIndex);
    } else if (nextIdx >= queue.length) {
      if (repeatMode === 'all') nextIdx = 0;
      else {
        set({ isPlaying: false });
        return;
      }
    }

    await get().playTrack(queue[nextIdx], queue, 0);
  },

  playPrevious: async () => {
    const { currentTime, queue, queueIndex, currentTrack } = get();
    if (currentTime > 4 && currentTrack) {
      get().seek(0);
      return;
    }
    if (queue.length === 0) return;
    const prevIdx = queueIndex > 0 ? queueIndex - 1 : queue.length - 1;
    await get().playTrack(queue[prevIdx], queue, 0);
  },

  seek: (seconds) => {
    const { sourceInfo, ytBridge, duration, currentTrack, queue } = get();
    if (!Number.isFinite(seconds)) return;
    const maxDur = Number.isFinite(duration) && duration > 0 ? duration : seconds;
    const clamped = Math.max(0, Math.min(seconds, maxDur));
    if (sourceInfo?.playbackType === 'youtube-embed') ytBridge?.seek(clamped);
    else audioEngine.seek(clamped);
    set({ currentTime: clamped });
    if (currentTrack) persistSessionLocal(currentTrack, clamped, queue);
    audioEngine.updateMediaSessionPosition(duration, clamped, get().isPlaying);
  },

  setVolume: (vol) => {
    const clamped = Math.max(0, Math.min(1, vol));
    audioEngine.setVolume(clamped);
    get().ytBridge?.setVolume(clamped);
    set({ volume: clamped, muted: clamped === 0 });
    void usePreferencesStore.getState().updateAudioSettings({ volume: clamped });
  },

  toggleMute: () => {
    const next = !get().muted;
    audioEngine.setMuted(next);
    get().ytBridge?.setMuted(next);
    set({ muted: next });
  },

  toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),

  cycleRepeat: () =>
    set((s) => ({
      repeatMode: s.repeatMode === 'off' ? 'all' : s.repeatMode === 'all' ? 'one' : 'off',
    })),

  addToQueue: (track, playNext = false) => {
    set((s) => {
      const nextPriority = s.priorityQueue.filter((t) => t.id !== track.id);
      if (playNext) {
        nextPriority.unshift(track);
      } else {
        nextPriority.push(track);
      }
      return { priorityQueue: nextPriority };
    });
  },

  removeFromPriorityQueue: (index) => {
    set((s) => ({
      priorityQueue: s.priorityQueue.filter((_, i) => i !== index),
    }));
  },

  clearPriorityQueue: () => set({ priorityQueue: [] }),

  removeFromQueue: (index) => {
    set((s) => {
      const removed = s.queue[index];
      const nextQ = s.queue.filter((_, i) => i !== index);
      let nextIdx = s.queueIndex;
      if (index < s.queueIndex) nextIdx -= 1;
      return {
        queue: nextQ,
        queueIndex: nextIdx,
        lastRemovedQueueItem: removed ? { track: removed, index } : s.lastRemovedQueueItem,
      };
    });
  },

  undoRemoveFromQueue: () => {
    set((s) => {
      if (!s.lastRemovedQueueItem) return s;
      const { track, index } = s.lastRemovedQueueItem;
      const nextQ = [...s.queue];
      const insertAt = Math.max(0, Math.min(index, nextQ.length));
      nextQ.splice(insertAt, 0, track);
      const nextIdx = insertAt <= s.queueIndex ? s.queueIndex + 1 : s.queueIndex;
      return { queue: nextQ, queueIndex: nextIdx, lastRemovedQueueItem: null };
    });
  },

  reorderQueue: (fromIdx, toIdx) => {
    set((s) => {
      const nextQ = [...s.queue];
      const [moved] = nextQ.splice(fromIdx, 1);
      if (!moved) return s;
      nextQ.splice(toIdx, 0, moved);
      const currentId = s.currentTrack?.id;
      const newIdx = currentId ? nextQ.findIndex((t) => t.id === currentId) : s.queueIndex;
      return { queue: nextQ, queueIndex: newIdx };
    });
  },

  clearQueue: () => {
    set((s) => ({
      queue: s.currentTrack ? [s.currentTrack] : [],
      queueIndex: s.currentTrack ? 0 : -1,
    }));
  },

  updatePlaybackProgress: (time, duration) => {
    const track = get().currentTrack;
    const dur = duration && Number.isFinite(duration) && duration > 0 ? duration : get().duration;
    set({ currentTime: time, duration: dur });
    if (track && Math.floor(time) % 8 === 0) {
      scheduleSessionPersist(track, time, get().queue);
    }
  },

  setSleepTimer: (minutes) => {
    if (sleepTimerHandle) {
      window.clearTimeout(sleepTimerHandle);
      sleepTimerHandle = null;
    }
    if (minutes === null) {
      set({ sleepTimerEndsAt: null, sleepAfterTrack: false });
      return;
    }
    if (minutes === 'end-of-track') {
      set({ sleepTimerEndsAt: null, sleepAfterTrack: true });
      return;
    }
    const ms = Math.max(1, minutes) * 60_000;
    const endsAt = Date.now() + ms;
    set({ sleepTimerEndsAt: endsAt, sleepAfterTrack: false });
    sleepTimerHandle = window.setTimeout(() => {
      sleepTimerHandle = null;
      get().pause();
      set({ sleepTimerEndsAt: null, sleepAfterTrack: false });
    }, ms);
  },

  handleTrackEnded: () => {
    const { currentTrack, duration, sleepAfterTrack } = get();
    if (currentTrack) {
      void apiRequest('/api/history', {
        method: 'POST',
        body: JSON.stringify({
          track: currentTrack,
          durationListened: Math.round(duration || currentTrack.duration || 0),
          completed: true,
        }),
      }).catch(() => {});
    }
    if (sleepAfterTrack) {
      set({ playbackStatus: 'ended', isPlaying: false, sleepAfterTrack: false });
      return;
    }
    set({ playbackStatus: 'ended' });
    void get().playNext();
  },

  setExternalPlayingState: (playing, status) =>
    set({
      isPlaying: playing,
      isLoading: status === 'loading' || status === 'buffering',
      playbackStatus: status ?? (playing ? 'playing' : 'paused'),
    }),

  restoreLastSession: (serverSession) => {
    if (get().currentTrack) return;
    let parsed: { track?: Track; positionSeconds?: number; queue?: Track[] } | null = null;
    try {
      const raw = localStorage.getItem('sw_last_session');
      if (raw) parsed = JSON.parse(raw) as { track?: Track; positionSeconds?: number; queue?: Track[] };
    } catch {
      // ignore invalid JSON
    }
    const chosen = parsed?.track ? parsed : serverSession;
    if (!chosen?.track) return;

    const queue = Array.isArray(chosen.queue) && chosen.queue.length > 0 ? chosen.queue : [chosen.track];
    const idx = Math.max(0, queue.findIndex((t) => t.id === chosen.track!.id));
    const pos = Number.isFinite(chosen.positionSeconds) ? Math.max(0, Number(chosen.positionSeconds)) : 0;

    set({
      currentTrack: chosen.track,
      queue,
      queueIndex: idx,
      currentTime: pos,
      duration: chosen.track.duration || 0,
      isPlaying: false,
      isLoading: false,
      playbackStatus: 'paused',
      sourceInfo: null,
    });

    void extractPaletteFromArtwork(chosen.track.artwork).then((palette) => {
      if (get().currentTrack?.id === chosen.track?.id) {
        set({ ambientPalette: palette });
      }
    });
  },

  toggleLikeCurrent: async () => {
    const track = get().currentTrack;
    if (!track) return;
    const nextLiked = !track.liked;
    set({ currentTrack: { ...track, liked: nextLiked } });
    try {
      if (nextLiked) {
        await apiRequest(`/api/songs/${encodeURIComponent(track.id)}/like`, {
          method: 'POST',
          body: JSON.stringify({ track }),
        });
      } else {
        await apiRequest(`/api/songs/${encodeURIComponent(track.id)}/like`, {
          method: 'DELETE',
        });
      }
    } catch {
      set({ currentTrack: { ...track, liked: !nextLiked } });
    }
  },
}));
