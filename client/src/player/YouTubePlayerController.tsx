import { useEffect, useRef } from 'react';
import { audioEngine } from './AudioEngine';
import { getPlaybackDeviceId, usePlayerStore } from '../stores/usePlayerStore';
import { apiRequest } from '../services/api';

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          height?: string;
          width?: string;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: () => void;
            onStateChange?: (e: { data: number }) => void;
            onPlaybackRateChange?: (e: { data: number }) => void;
            onError?: (e: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  loadVideoById: (opts: { videoId: string; startSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (vol: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  setPlaybackQuality?: (suggestedQuality: string) => void;
  setPlaybackRate?: (suggestedRate: number) => void;
  getPlaybackRate?: () => number;
  getPlayerState?: () => number;
}

/**
 * Persistent playback controller mounted once at app root.
 * Keeps a visible, browser-compliant player dock when embedded streaming is active
 * so Chrome/Safari never block autoplay, while using native <audio> for local & direct streams.
 */
export function PersistentPlaybackBridge() {
  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const pendingVideoRef = useRef<{ videoId: string; startSeconds: number } | null>(null);
  const fallbackAttemptedRef = useRef<Set<string>>(new Set());

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const sourceInfo = usePlayerStore((s) => s.sourceInfo);
  const nowPlayingOpen = usePlayerStore((s) => s.nowPlayingOpen);
  const setYtBridge = usePlayerStore((s) => s.setYtBridge);
  const updateProgress = usePlayerStore((s) => s.updatePlaybackProgress);
  const handleTrackEnded = usePlayerStore((s) => s.handleTrackEnded);
  const setExternalPlayingState = usePlayerStore((s) => s.setExternalPlayingState);

  const isEmbedActive =
    Boolean(currentTrack) &&
    (sourceInfo?.playbackType === 'youtube-embed' || currentTrack?.provider === 'youtube');

  useEffect(() => {
    const audio = audioEngine.getElement();

    let lastMediaPosSync = 0;

    const onTimeUpdate = () => {
      if (usePlayerStore.getState().sourceInfo?.playbackType !== 'youtube-embed') {
        const cur = audio.currentTime || 0;
        const dur = audio.duration || 0;
        updateProgress(cur, dur);
        const now = Date.now();
        if (now - lastMediaPosSync > 1000) {
          lastMediaPosSync = now;
          audioEngine.updateMediaSessionPosition(dur, cur, !audio.paused);
        }
      }
    };
    const onEnded = () => {
      if (usePlayerStore.getState().sourceInfo?.playbackType !== 'youtube-embed') {
        handleTrackEnded();
      }
    };
    const onPlay = () => {
      if (usePlayerStore.getState().sourceInfo?.playbackType !== 'youtube-embed') {
        setExternalPlayingState(true);
      }
    };
    const onPause = () => {
      if (usePlayerStore.getState().sourceInfo?.playbackType !== 'youtube-embed') {
        setExternalPlayingState(false);
      }
    };
    const onError = () => {
      if (!audioEngine.hasActiveSource()) return;
      if (usePlayerStore.getState().sourceInfo?.playbackType !== 'youtube-embed') {
        usePlayerStore.setState({
          isPlaying: false,
          isLoading: false,
          errorMessage: 'Stream unavailable for this track.',
        });
      }
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('error', onError);
    };
  }, [handleTrackEnded, setExternalPlayingState, updateProgress]);

  useEffect(() => {
    let pollTimer: number | null = null;

    const createPlayer = () => {
      if (!ytHostRef.current || ytPlayerRef.current || !window.YT?.Player) return;
      ytPlayerRef.current = new window.YT.Player(ytHostRef.current, {
        height: '100%',
        width: '100%',
        playerVars: {
          autoplay: 1,
          controls: 1,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          enablejsapi: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            ytPlayerRef.current?.setPlaybackRate?.(1);
            if (pendingVideoRef.current) {
              ytPlayerRef.current?.loadVideoById(pendingVideoRef.current);
              pendingVideoRef.current = null;
            }
          },
          onStateChange: (e) => {
            const YTState = window.YT?.PlayerState;
            if (!YTState) return;
            if (e.data === YTState.PLAYING) {
              ytPlayerRef.current?.setPlaybackRate?.(1);
              setExternalPlayingState(true, 'playing');
              const st = usePlayerStore.getState();
              if (st.currentTrack) {
                audioEngine.startMediaKeepalive();
                audioEngine.syncMediaSession(
                  st.currentTrack,
                  true,
                  ytPlayerRef.current?.getDuration?.() || st.duration,
                  ytPlayerRef.current?.getCurrentTime?.() || st.currentTime,
                  {
                    onPlay: () => void usePlayerStore.getState().play(),
                    onPause: () => usePlayerStore.getState().pause(),
                    onNext: () => void usePlayerStore.getState().playNext(),
                    onPrev: () => void usePlayerStore.getState().playPrevious(),
                    onSeek: (pos) => usePlayerStore.getState().seek(pos),
                  }
                );
              }
              if (pollTimer) window.clearInterval(pollTimer);
              pollTimer = window.setInterval(() => {
                if (document.hidden) return;
                const p = ytPlayerRef.current;
                if (p && usePlayerStore.getState().sourceInfo?.playbackType === 'youtube-embed') {
                  if (p.getPlaybackRate && p.getPlaybackRate() !== 1) {
                    p.setPlaybackRate?.(1);
                  }
                  updateProgress(p.getCurrentTime() || 0, p.getDuration() || 0);
                }
              }, 1000);
            } else if (e.data === YTState.BUFFERING) {
              setExternalPlayingState(false, 'buffering');
            } else if (e.data === YTState.PAUSED) {
              if (pollTimer) {
                window.clearInterval(pollTimer);
                pollTimer = null;
              }
              setExternalPlayingState(false, 'paused');
              audioEngine.stopMediaKeepalive();
              const st = usePlayerStore.getState();
              if (st.currentTrack) {
                audioEngine.syncMediaSession(st.currentTrack, false, st.duration, st.currentTime, {
                  onPlay: () => void usePlayerStore.getState().play(),
                  onPause: () => usePlayerStore.getState().pause(),
                  onNext: () => void usePlayerStore.getState().playNext(),
                  onPrev: () => void usePlayerStore.getState().playPrevious(),
                  onSeek: (pos) => usePlayerStore.getState().seek(pos),
                });
              }
            } else if (e.data === YTState.ENDED) {
              if (pollTimer) window.clearInterval(pollTimer);
              handleTrackEnded();
            }
          },
          onPlaybackRateChange: (e) => {
            if (e?.data && e.data !== 1) {
              ytPlayerRef.current?.setPlaybackRate?.(1);
            }
          },
          onError: (e) => {
            const code = e?.data;
            const st = usePlayerStore.getState();
            const track = st.currentTrack;
            const isRestricted = code === 100 || code === 101 || code === 150 || code === 153;

            if (isRestricted && track && !fallbackAttemptedRef.current.has(track.id)) {
              fallbackAttemptedRef.current.add(track.id);
              usePlayerStore.setState({
                playbackStatus: 'loading',
                isLoading: true,
                errorMessage: null,
              });
              const qs = new URLSearchParams({
                title: track.title || '',
                artist: track.artist || '',
                exclude: track.providerTrackId || '',
              });
              void apiRequest<{ found: boolean; track?: { id: string; provider: string; providerTrackId: string } }>(
                `/api/songs/${encodeURIComponent(track.id)}/fallback?${qs.toString()}`
              )
                .then((res) => {
                  if (res.found && res.track?.provider === 'youtube' && res.track.providerTrackId) {
                    ytPlayerRef.current?.loadVideoById?.({
                      videoId: res.track.providerTrackId,
                      startSeconds: 0,
                    });
                    return;
                  }
                  if (usePlayerStore.getState().queue.length > 1) {
                    usePlayerStore.setState({
                      playbackStatus: 'unavailable',
                      isPlaying: false,
                      isLoading: false,
                      errorMessage: 'This version is unavailable — skipping to next track.',
                    });
                    window.setTimeout(() => {
                      void usePlayerStore.getState().playNext();
                    }, 1500);
                  } else {
                    usePlayerStore.setState({
                      playbackStatus: 'unavailable',
                      isPlaying: false,
                      isLoading: false,
                      errorMessage: 'This track is currently unavailable for streaming.',
                    });
                  }
                })
                .catch(() => {
                  usePlayerStore.setState({
                    playbackStatus: 'unavailable',
                    isPlaying: false,
                    isLoading: false,
                    errorMessage: 'This track is currently unavailable for streaming.',
                  });
                });
              return;
            }

            const msg =
              code === 100 || code === 101 || code === 150 || code === 153
                ? 'This track is currently unavailable for streaming.'
                : code === 2
                  ? 'Invalid track identifier.'
                  : code === 5
                    ? 'Player error. Tap Play to retry.'
                    : 'This track could not be played right now.';
            usePlayerStore.setState({
              playbackStatus: isRestricted ? 'unavailable' : 'error',
              isPlaying: false,
              isLoading: false,
              errorMessage: msg,
            });
          },
        },
      });
    };

    setYtBridge({
      loadVideo: (videoId, startSeconds = 0) => {
        if (ytPlayerRef.current?.loadVideoById) {
          ytPlayerRef.current.loadVideoById({ videoId, startSeconds });
        } else {
          pendingVideoRef.current = { videoId, startSeconds };
        }
      },
      play: () => ytPlayerRef.current?.playVideo?.(),
      pause: () => ytPlayerRef.current?.pauseVideo?.(),
      seek: (secs) => ytPlayerRef.current?.seekTo?.(secs, true),
      setVolume: (vol) => ytPlayerRef.current?.setVolume?.(Math.round(vol * 100)),
      setMuted: (muted) => (muted ? ytPlayerRef.current?.mute?.() : ytPlayerRef.current?.unMute?.()),
      stop: () => ytPlayerRef.current?.stopVideo?.(),
    });

    if (window.YT?.Player) {
      createPlayer();
    } else {
      const existing = document.getElementById('yt-iframe-api');
      if (!existing) {
        const script = document.createElement('script');
        script.id = 'yt-iframe-api';
        script.src = 'https://www.youtube.com/iframe_api';
        script.async = true;
        document.head.appendChild(script);
      }
      window.onYouTubeIframeAPIReady = () => createPlayer();
    }

    return () => {
      if (pollTimer) window.clearInterval(pollTimer);
    };
  }, [handleTrackEnded, setExternalPlayingState, setYtBridge, updateProgress]);

  // Keep background playback alive when screen locks or app is backgrounded
  useEffect(() => {
    let wasPlayingBeforeHide = false;
    const onVisibility = () => {
      const st = usePlayerStore.getState();
      if (document.hidden) {
        wasPlayingBeforeHide = st.isPlaying;
        if (st.isPlaying && st.sourceInfo?.playbackType === 'youtube-embed') {
          audioEngine.startMediaKeepalive();
          window.setTimeout(() => {
            const cur = usePlayerStore.getState();
            const ytState = ytPlayerRef.current?.getPlayerState?.();
            if (wasPlayingBeforeHide && cur.currentTrack && ytState === 2) {
              ytPlayerRef.current?.playVideo?.();
            }
          }, 350);
        }
      } else {
        wasPlayingBeforeHide = false;
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Single-device playback enforcement per user account (SSE + safety poll)
  useEffect(() => {
    const deviceId = getPlaybackDeviceId();
    const es = new EventSource(`/api/playback/events?deviceId=${encodeURIComponent(deviceId)}`);

    es.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as { type?: string; activeDeviceId?: string };
        if (msg.type === 'PAUSED_BY_OTHER_DEVICE' && msg.activeDeviceId !== deviceId) {
          usePlayerStore.getState().pauseForOtherDevice();
        }
      } catch {
        // ignore malformed SSE event
      }
    };

    const statusInterval = window.setInterval(() => {
      if (!usePlayerStore.getState().isPlaying) return;
      void apiRequest<{ isOwner: boolean }>(`/api/playback/status?deviceId=${encodeURIComponent(deviceId)}`)
        .then((res) => {
          if (!res.isOwner && usePlayerStore.getState().isPlaying) {
            usePlayerStore.getState().pauseForOtherDevice();
          }
        })
        .catch(() => {});
    }, 15000);

    return () => {
      es.close();
      window.clearInterval(statusInterval);
    };
  }, []);

  // Native Android Foreground Service + Lock Screen MediaSession bridge
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const duration = usePlayerStore((s) => s.duration);
  const currentTime = usePlayerStore((s) => s.currentTime);
  useEffect(() => {
    const bridge = (
      window as unknown as {
        StillWorksNative?: {
          updateMediaStateV2?: (
            title: string,
            artist: string,
            album: string,
            artworkUrl: string,
            isPlaying: boolean,
            durationMs: number,
            positionMs: number
          ) => void;
          updateMediaState?: (title: string, artist: string, album: string, playing: boolean) => void;
          stopMediaService?: () => void;
        };
      }
    ).StillWorksNative;
    if (!bridge) return;

    if (currentTrack && (bridge.updateMediaStateV2 || bridge.updateMediaState)) {
      let artUrl = currentTrack.artwork || '/icons/icon-512x512.png';
      try {
        artUrl = new URL(artUrl, window.location.origin).href;
      } catch {
        // keep artUrl
      }
      const durMs = Math.max(0, Math.round((duration || currentTrack.duration || 0) * 1000));
      const posMs = Math.max(0, Math.round((currentTime || 0) * 1000));
      if (typeof bridge.updateMediaStateV2 === 'function') {
        bridge.updateMediaStateV2(
          currentTrack.title || 'StillWorks Play',
          currentTrack.artist || 'StillWorks Music',
          currentTrack.album || 'StillWorks Play',
          artUrl,
          isPlaying,
          durMs,
          posMs
        );
      } else if (typeof bridge.updateMediaState === 'function') {
        bridge.updateMediaState(
          currentTrack.title || 'StillWorks Play',
          currentTrack.artist || 'StillWorks Music',
          currentTrack.album || 'StillWorks Play',
          isPlaying
        );
      }
    } else if (!currentTrack && bridge.stopMediaService) {
      bridge.stopMediaService();
    }
  }, [currentTrack, isPlaying, duration]);

  useEffect(() => {
    const onNativeMediaAction = (e: Event) => {
      const action = (e as CustomEvent<string>).detail;
      const st = usePlayerStore.getState();
      if (action === 'play' && !st.isPlaying) void st.play();
      else if (action === 'pause' && st.isPlaying) st.pause();
      else if (action === 'next') void st.playNext();
      else if (action === 'prev') void st.playPrevious();
      else if (typeof action === 'string' && action.startsWith('seek:')) {
        const ms = Number(action.slice(5));
        if (Number.isFinite(ms)) st.seek(ms / 1000);
      }
    };
    window.addEventListener('stillworks-media-action', onNativeMediaAction);
    return () => window.removeEventListener('stillworks-media-action', onNativeMediaAction);
  }, []);

  return (
    <div className="pointer-events-none fixed -bottom-[400px] -left-[400px] h-[200px] w-[200px] overflow-hidden opacity-0">
      <div ref={ytHostRef} className="h-full w-full" />
    </div>
  );
}
