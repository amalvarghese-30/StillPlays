import type { AudioSettings, Track } from '../types/music';

const IS_IOS =
  typeof navigator !== 'undefined' &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

const EQ_FREQS = [60, 230, 910, 3600, 14000];

export const EQ_PRESETS: Record<AudioSettings['eqPreset'], number[]> = {
  flat: [0, 0, 0, 0, 0],
  bass: [5, 3.5, 0, -1, 0],
  vocal: [-2, 0, 3.5, 4, 1.5],
  club: [4, 2, -1, 2.5, 4],
  acoustic: [2, 1, 1.5, 2.5, 2],
  'late-night': [3, 1.5, 0, -1.5, -2],
  custom: [0, 0, 0, 0, 0],
};

// 1-second silent PCM WAV so browsers activate MediaSession notification during embed playback
const SILENT_KEEPALIVE_WAV =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

class PersistentAudioEngine {
  private readonly audio: HTMLAudioElement;
  private keepaliveAudio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private bassNode: BiquadFilterNode | null = null;
  private trebleNode: BiquadFilterNode | null = null;
  private gainNode: GainNode | null = null;
  private webAudioConnected = false;
  private webAudioEligible = false;
  private activeSource = false;
  private activeObjectUrl: string | null = null;

  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private timeData: Uint8Array<ArrayBuffer> | null = null;
  private preloadAudio: HTMLAudioElement | null = null;
  private currentCrossfadeSeconds = 0;
  private currentNormalizationGain = 1.0;

  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'auto';
  }

  preloadNext(url: string | null): void {
    if (!url || url.startsWith('blob:')) return;
    try {
      if (!this.preloadAudio) {
        this.preloadAudio = new Audio();
        this.preloadAudio.preload = 'auto';
        this.preloadAudio.volume = 0;
      }
      if (this.preloadAudio.src !== url) {
        this.preloadAudio.src = url;
      }
    } catch {
      // Ignore preload errors
    }
  }

  async setOutputDevice(deviceId: string): Promise<boolean> {
    const el = this.audio as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
    if (typeof el.setSinkId !== 'function') return false;
    try {
      await el.setSinkId(deviceId);
      return true;
    } catch {
      return false;
    }
  }

  getElement(): HTMLAudioElement {
    return this.audio;
  }

  hasActiveSource(): boolean {
    return this.activeSource;
  }

  hasRealAnalyser(): boolean {
    return this.webAudioConnected && this.webAudioEligible && Boolean(this.analyser);
  }

  private ensureWebAudioGraph(): boolean {
    if (this.webAudioConnected) return true;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return false;
    try {
      this.audioCtx = new Ctx();
      this.sourceNode = this.audioCtx.createMediaElementSource(this.audio);

      this.filters = EQ_FREQS.map((freq, idx) => {
        const f = this.audioCtx!.createBiquadFilter();
        f.type = idx === 0 ? 'lowshelf' : idx === EQ_FREQS.length - 1 ? 'highshelf' : 'peaking';
        f.frequency.value = freq;
        f.Q.value = 1.1;
        f.gain.value = 0;
        return f;
      });

      this.bassNode = this.audioCtx.createBiquadFilter();
      this.bassNode.type = 'lowshelf';
      this.bassNode.frequency.value = 110;
      this.bassNode.gain.value = 0;

      this.trebleNode = this.audioCtx.createBiquadFilter();
      this.trebleNode.type = 'highshelf';
      this.trebleNode.frequency.value = 8000;
      this.trebleNode.gain.value = 0;

      this.gainNode = this.audioCtx.createGain();
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.78;

      this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      this.timeData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

      let prev: AudioNode = this.sourceNode;
      for (const f of this.filters) {
        prev.connect(f);
        prev = f;
      }
      prev.connect(this.bassNode);
      this.bassNode.connect(this.trebleNode);
      this.trebleNode.connect(this.gainNode);
      this.gainNode.connect(this.analyser);
      this.analyser.connect(this.audioCtx.destination);

      this.webAudioConnected = true;
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Starts loading and playing synchronously within the user's tap/click call stack
   * so macOS/iOS Safari and mobile Chrome never block playback with NotAllowedError/NotSupportedError.
   */
  loadAndPlay(url: string, enableWebAudio: boolean, startAtSeconds = 0): Promise<void> {
    if (this.activeObjectUrl && this.activeObjectUrl !== url) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
    if (url.startsWith('blob:')) {
      this.activeObjectUrl = url;
    }

    const shouldUseWebAudio = enableWebAudio && !IS_IOS;
    this.webAudioEligible = shouldUseWebAudio;

    if (shouldUseWebAudio) {
      this.ensureWebAudioGraph();
      if (this.audioCtx?.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }
    }

    this.activeSource = true;
    this.audio.preservesPitch = true;
    this.audio.defaultPlaybackRate = 1;
    this.audio.playbackRate = 1;
    this.audio.src = url;

    if (this.gainNode && this.audioCtx && this.currentCrossfadeSeconds > 0) {
      const now = this.audioCtx.currentTime;
      const fadeDur = Math.min(this.currentCrossfadeSeconds, 6);
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.setValueAtTime(0.05, now);
      this.gainNode.gain.linearRampToValueAtTime(this.currentNormalizationGain, now + fadeDur);
    }

    if (startAtSeconds > 0) {
      const seekOnReady = () => {
        if (Number.isFinite(this.audio.duration) && startAtSeconds < this.audio.duration) {
          this.audio.currentTime = startAtSeconds;
        }
        this.audio.removeEventListener('loadedmetadata', seekOnReady);
      };
      this.audio.addEventListener('loadedmetadata', seekOnReady);
    }

    return this.audio.play();
  }

  async play(): Promise<void> {
    if (this.audioCtx?.state === 'suspended') {
      await this.audioCtx.resume().catch(() => {});
    }
    await this.audio.play();
  }

  pause(): void {
    this.audio.pause();
  }

  stop(): void {
    this.activeSource = false;
    this.audio.pause();
    if (this.audio.getAttribute('src')) {
      this.audio.removeAttribute('src');
    }
    this.stopMediaKeepalive();
  }

  startMediaKeepalive(): void {
    if (this.activeSource) return;
    try {
      if (!this.keepaliveAudio) {
        this.keepaliveAudio = new Audio(SILENT_KEEPALIVE_WAV);
        this.keepaliveAudio.loop = true;
        this.keepaliveAudio.volume = 0.01;
      }
      if (this.keepaliveAudio.paused) {
        void this.keepaliveAudio.play().catch(() => {});
      }
    } catch {
      // ignore autoplay restriction
    }
  }

  stopMediaKeepalive(): void {
    try {
      if (this.keepaliveAudio && !this.keepaliveAudio.paused) {
        this.keepaliveAudio.pause();
      }
    } catch {
      // ignore
    }
  }

  seek(seconds: number): void {
    if (Number.isFinite(seconds) && seconds >= 0) {
      this.audio.currentTime = seconds;
    }
  }

  setVolume(vol: number): void {
    const clamped = Math.max(0, Math.min(1, vol));
    this.audio.volume = clamped;
  }

  setMuted(muted: boolean): void {
    this.audio.muted = muted;
  }

  applyAudioSettings(settings: AudioSettings): void {
    this.audio.preservesPitch = true;
    this.audio.playbackRate = settings.playbackSpeed || 1;
    this.currentCrossfadeSeconds = Math.max(0, Math.min(12, settings.crossfadeSeconds || 0));
    const normMap: Record<'quiet' | 'normal' | 'loud', number> = {
      quiet: 0.72,
      normal: 0.92,
      loud: 1.08,
    };
    this.currentNormalizationGain = settings.normalizeVolume
      ? normMap[settings.normalizationLevel || 'normal']
      : 1.0;

    if (!this.webAudioConnected) return;

    const bands =
      settings.eqPreset === 'custom'
        ? settings.customBands
        : EQ_PRESETS[settings.eqPreset] || EQ_PRESETS.flat;

    this.filters.forEach((f, idx) => {
      f.gain.value = bands[idx] ?? 0;
    });
    if (this.bassNode) this.bassNode.gain.value = settings.bassBoost || 0;
    if (this.trebleNode) this.trebleNode.gain.value = settings.treble || 0;
    if (this.gainNode) {
      this.gainNode.gain.value = this.currentNormalizationGain;
    }
  }

  getFrequencyData(): Uint8Array | null {
    if (!this.hasRealAnalyser() || !this.analyser || !this.freqData) return null;
    this.analyser.getByteFrequencyData(this.freqData);
    return this.freqData;
  }

  getTimeDomainData(): Uint8Array | null {
    if (!this.hasRealAnalyser() || !this.analyser || !this.timeData) return null;
    this.analyser.getByteTimeDomainData(this.timeData);
    return this.timeData;
  }

  syncMediaSession(
    track: Track | null,
    isPlaying: boolean,
    duration: number,
    position: number,
    handlers: {
      onPlay: () => void;
      onPause: () => void;
      onNext: () => void;
      onPrev: () => void;
      onSeek: (pos: number) => void;
    }
  ): void {
    if (!('mediaSession' in navigator)) return;

    if (!track) {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
      return;
    }

    const rawArt = track.artwork || '/icons/icon-512x512.png';
    let artworkUrl = rawArt;
    try {
      artworkUrl = new URL(rawArt, window.location.origin).href;
    } catch {
      // keep rawArt
    }

    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: track.album || 'StillWorks Play',
      artwork: [
        { src: artworkUrl, sizes: '96x96' },
        { src: artworkUrl, sizes: '128x128' },
        { src: artworkUrl, sizes: '192x192' },
        { src: artworkUrl, sizes: '256x256' },
        { src: artworkUrl, sizes: '384x384' },
        { src: artworkUrl, sizes: '512x512' },
      ],
    });

    this.updateMediaSessionPosition(duration, position, isPlaying);

    const ms = navigator.mediaSession;
    ms.setActionHandler('play', handlers.onPlay);
    ms.setActionHandler('pause', handlers.onPause);
    ms.setActionHandler('nexttrack', handlers.onNext);
    ms.setActionHandler('previoustrack', handlers.onPrev);
    ms.setActionHandler('stop', handlers.onPause);
    ms.setActionHandler('seekto', (details) => {
      if (typeof details.seekTime === 'number') handlers.onSeek(details.seekTime);
    });
    ms.setActionHandler('seekbackward', (details) => {
      const cur = Number.isFinite(this.audio.currentTime) ? this.audio.currentTime : position;
      handlers.onSeek(Math.max(0, cur - (details.seekOffset || 10)));
    });
    ms.setActionHandler('seekforward', (details) => {
      const cur = Number.isFinite(this.audio.currentTime) ? this.audio.currentTime : position;
      const dur = Number.isFinite(this.audio.duration) && this.audio.duration > 0 ? this.audio.duration : duration;
      handlers.onSeek(Math.min(dur || cur + 10, cur + (details.seekOffset || 10)));
    });
  }

  updateMediaSessionPosition(duration: number, position: number, isPlaying: boolean): void {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    if (
      'setPositionState' in navigator.mediaSession &&
      Number.isFinite(duration) &&
      duration > 0
    ) {
      try {
        navigator.mediaSession.setPositionState({
          duration,
          playbackRate: this.audio.playbackRate || 1,
          position: Math.min(Math.max(0, position), duration),
        });
      } catch {
        // ignore invalid position state
      }
    }
  }
}

export const audioEngine = new PersistentAudioEngine();
