import { create } from 'zustand';
import type { Track } from '../types/music';
import { apiRequest } from '../services/api';
import { trackAnalyticsEvent } from '../services/analytics';
import { usePreferencesStore } from './usePreferencesStore';
import {
  getStorageEstimate,
  listOfflineTracks,
  removeOfflineTrack,
  requestPersistentStorage,
  saveOfflineTrack,
  type OfflineTrackRecord,
} from '../services/offlineStorage';

export interface ActiveDownload {
  track: Track;
  progress: number;
  status: 'downloading' | 'error';
  error?: string;
  controller: AbortController;
}

interface DownloadState {
  offlineTracks: OfflineTrackRecord[];
  activeDownloads: Record<string, ActiveDownload>;
  storage: {
    usageBytes: number;
    quotaBytes: number;
    persisted: boolean;
    opfsSupported: boolean;
  };
  loadDownloads: () => Promise<void>;
  downloadTrack: (track: Track) => Promise<void>;
  downloadPlaylist: (tracks: Track[]) => Promise<void>;
  cancelDownload: (trackId: string) => void;
  deleteDownload: (trackId: string) => Promise<void>;
  isDownloaded: (trackId: string) => boolean;
}

export const useDownloadStore = create<DownloadState>((set, get) => ({
  offlineTracks: [],
  activeDownloads: {},
  storage: { usageBytes: 0, quotaBytes: 0, persisted: false, opfsSupported: false },

  loadDownloads: async () => {
    const [records, est] = await Promise.all([
      listOfflineTracks().catch(() => []),
      getStorageEstimate().catch(() => ({
        usageBytes: 0,
        quotaBytes: 0,
        persisted: false,
        opfsSupported: false,
      })),
    ]);
    set({ offlineTracks: records, storage: est });
  },

  isDownloaded: (trackId) => get().offlineTracks.some((t) => t.trackId === trackId),

  downloadTrack: async (track) => {
    if (!track?.id) {
      throw new Error('Track identifier missing');
    }
    const wifiOnly = usePreferencesStore.getState().prefs.audioSettings.wifiOnlyDownloads;
    const conn = (navigator as Navigator & { connection?: { type?: string } }).connection;
    if (wifiOnly && conn?.type === 'cellular') {
      throw new Error('Download over Wi-Fi Only is enabled.');
    }
    const existing = get().activeDownloads[track.id];
    if (get().isDownloaded(track.id) || (existing && existing.status === 'downloading')) {
      return;
    }

    await requestPersistentStorage();
    const controller = new AbortController();

    set((s) => ({
      activeDownloads: {
        ...s.activeDownloads,
        [track.id]: { track, progress: 0, status: 'downloading', controller },
      },
    }));

    try {
      const res = await fetch(`/api/stream/${encodeURIComponent(track.id)}`, {
        credentials: 'include',
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Download failed (${res.status})`);

      const contentLength = Number(res.headers.get('content-length') || 0);
      const mimeType = res.headers.get('content-type') || 'audio/mpeg';
      const reader = res.body?.getReader();
      const chunks: Uint8Array<ArrayBuffer>[] = [];
      let received = 0;

      if (reader) {
        let lastReportedProgress = -1;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            const copy = new Uint8Array(new ArrayBuffer(value.byteLength));
            copy.set(value);
            chunks.push(copy);
            received += value.byteLength;
            const progress = contentLength > 0 ? Math.min(99, Math.round((received / contentLength) * 100)) : 50;
            if (progress - lastReportedProgress >= 3 || progress === 99) {
              lastReportedProgress = progress;
              set((s) => ({
                activeDownloads: s.activeDownloads[track.id]
                  ? {
                      ...s.activeDownloads,
                      [track.id]: { ...s.activeDownloads[track.id], progress },
                    }
                  : s.activeDownloads,
              }));
            }
          }
        }
      }

      const blob = new Blob(chunks, { type: mimeType });
      await saveOfflineTrack(track, blob, mimeType);
      trackAnalyticsEvent('sw_download_completed', { provider: track.provider });

      await apiRequest('/api/downloads', {
        method: 'POST',
        body: JSON.stringify({
          trackId: track.id,
          provider: track.provider,
          providerTrackId: track.providerTrackId,
          title: track.title,
          artist: track.artist,
          album: track.album,
          artwork: track.artwork,
          duration: track.duration,
          quality: track.audioQuality || 'original',
          sizeBytes: blob.size,
          storageBackend: 'indexeddb',
        }),
      }).catch(() => {});

      set((s) => {
        const nextActive = { ...s.activeDownloads };
        delete nextActive[track.id];
        return { activeDownloads: nextActive };
      });
      await get().loadDownloads();
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        set((s) => {
          const nextActive = { ...s.activeDownloads };
          delete nextActive[track.id];
          return { activeDownloads: nextActive };
        });
        return;
      }
      set((s) => ({
        activeDownloads: {
          ...s.activeDownloads,
          [track.id]: {
            track,
            progress: 0,
            status: 'error',
            error: err instanceof Error ? err.message : 'Download error',
            controller,
          },
        },
      }));
    }
  },

  downloadPlaylist: async (tracks) => {
    const pending = tracks.filter((t) => {
      const active = get().activeDownloads[t.id];
      return !get().isDownloaded(t.id) && (!active || active.status === 'error');
    });
    const batchSize = 2;
    for (let i = 0; i < pending.length; i += batchSize) {
      await Promise.all(
        pending.slice(i, i + batchSize).map((t) => get().downloadTrack(t).catch(() => {}))
      );
    }
  },

  cancelDownload: (trackId) => {
    const active = get().activeDownloads[trackId];
    active?.controller.abort();
    set((s) => {
      const next = { ...s.activeDownloads };
      delete next[trackId];
      return { activeDownloads: next };
    });
  },

  deleteDownload: async (trackId) => {
    await removeOfflineTrack(trackId);
    await apiRequest(`/api/downloads/${encodeURIComponent(trackId)}`, {
      method: 'DELETE',
    }).catch(() => {});
    await get().loadDownloads();
  },
}));
