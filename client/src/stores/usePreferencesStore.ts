import { create } from 'zustand';
import type { AudioSettings, UserPreferences, VisualizerStyle } from '../types/music';
import { apiRequest } from '../services/api';
import { audioEngine } from '../player/AudioEngine';

const DEFAULT_AUDIO: AudioSettings = {
  eqPreset: 'flat',
  customBands: [0, 0, 0, 0, 0],
  bassBoost: 0,
  treble: 0,
  playbackSpeed: 1,
  crossfadeSeconds: 0,
  gapless: true,
  normalizeVolume: false,
  normalizationLevel: 'normal',
  autoMix: false,
  audioQuality: 'high',
  streamingQuality: 'high',
  downloadQuality: 'high',
  wifiOnlyDownloads: false,
  rememberVolume: true,
  rememberPosition: true,
  volume: 0.85,
};

const DEFAULT_PREFS: UserPreferences = {
  theme: 'dark',
  accentColor: '#9333ea',
  backgroundIntensity: 75,
  backgroundBlur: 72,
  visualizerStyle: 'ambient',
  visualizerEnabled: true,
  reducedMotion: false,
  compactPlayer: false,
  artworkSize: 'large',
  defaultLandingPage: '/',
  defaultProviderFilter: 'all',
  audioSettings: DEFAULT_AUDIO,
};

interface PreferencesState {
  prefs: UserPreferences;
  loaded: boolean;
  offlineMode: boolean;
  loadPreferences: () => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  updateAudioSettings: (patch: Partial<AudioSettings>) => Promise<void>;
  setVisualizerStyle: (style: VisualizerStyle) => Promise<void>;
  setOfflineMode: (val: boolean) => void;
}

function applyThemeToDom(prefs: UserPreferences): void {
  let effective = prefs.theme;
  if (effective === 'system') {
    effective = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  document.documentElement.setAttribute('data-theme', effective);
  document.documentElement.style.setProperty('--sw-accent', prefs.accentColor || '#9333ea');
  if (prefs.reducedMotion) {
    document.documentElement.classList.add('reduced-motion');
  } else {
    document.documentElement.classList.remove('reduced-motion');
  }
}

export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  prefs: DEFAULT_PREFS,
  loaded: false,
  offlineMode: typeof navigator !== 'undefined' ? !navigator.onLine : false,

  loadPreferences: async () => {
    try {
      const data = await apiRequest<{ preferences: UserPreferences }>('/api/preferences');
      const merged: UserPreferences = {
        ...DEFAULT_PREFS,
        ...data.preferences,
        audioSettings: { ...DEFAULT_AUDIO, ...(data.preferences?.audioSettings || {}) },
      };
      applyThemeToDom(merged);
      audioEngine.applyAudioSettings(merged.audioSettings);
      if (merged.audioSettings.rememberVolume) {
        audioEngine.setVolume(merged.audioSettings.volume ?? 0.85);
      }
      set({ prefs: merged, loaded: true });
    } catch {
      applyThemeToDom(DEFAULT_PREFS);
      set({ loaded: true });
    }
  },

  updatePreferences: async (patch) => {
    const next: UserPreferences = { ...get().prefs, ...patch };
    applyThemeToDom(next);
    set({ prefs: next });
    await apiRequest('/api/preferences', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }).catch(() => {});
  },

  updateAudioSettings: async (patch) => {
    const nextAudio: AudioSettings = { ...get().prefs.audioSettings, ...patch };
    const next: UserPreferences = { ...get().prefs, audioSettings: nextAudio };
    audioEngine.applyAudioSettings(nextAudio);
    set({ prefs: next });
    await apiRequest('/api/preferences', {
      method: 'PUT',
      body: JSON.stringify({ audioSettings: nextAudio }),
    }).catch(() => {});
  },

  setVisualizerStyle: async (style) => {
    await get().updatePreferences({ visualizerStyle: style, visualizerEnabled: true });
  },

  setOfflineMode: (val) => set({ offlineMode: val }),
}));
