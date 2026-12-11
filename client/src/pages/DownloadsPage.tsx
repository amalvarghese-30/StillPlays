import { useEffect, useState } from 'react';
import { Check, Download, HardDrive, Info, Play, Trash2, Wifi, WifiOff, X } from 'lucide-react';
import { useDownloadStore } from '../stores/useDownloadStore';
import { usePlayerStore } from '../stores/usePlayerStore';
import { usePreferencesStore } from '../stores/usePreferencesStore';
import { formatBytes, formatDuration } from '../utils/format';

type QualityTier = 'low' | 'normal' | 'high' | 'very-high';

export function DownloadsPage() {
  const offlineTracks = useDownloadStore((s) => s.offlineTracks);
  const activeDownloads = useDownloadStore((s) => s.activeDownloads);
  const storage = useDownloadStore((s) => s.storage);
  const loadDownloads = useDownloadStore((s) => s.loadDownloads);
  const cancelDownload = useDownloadStore((s) => s.cancelDownload);
  const downloadTrack = useDownloadStore((s) => s.downloadTrack);
  const deleteDownload = useDownloadStore((s) => s.deleteDownload);

  const playTrack = usePlayerStore((s) => s.playTrack);
  const offlineMode = usePreferencesStore((s) => s.offlineMode);
  const setOfflineMode = usePreferencesStore((s) => s.setOfflineMode);
  const audioSettings = usePreferencesStore((s) => s.prefs.audioSettings);
  const updateAudioSettings = usePreferencesStore((s) => s.updateAudioSettings);
  const [cacheCleared, setCacheCleared] = useState(false);

  const downloadedAudioBytes = offlineTracks.reduce(
    (sum, r) => sum + (r.sizeBytes || r.audioBlob?.size || 0),
    0
  );
  const otherCacheBytes = Math.max(0, storage.usageBytes - downloadedAudioBytes);

  const handleClearCache = async () => {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      await loadDownloads();
      setCacheCleared(true);
      window.setTimeout(() => setCacheCleared(false), 2000);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadDownloads();
  }, [loadDownloads]);

  const activeList = Object.values(activeDownloads);
  const tracks = offlineTracks.map((r) => r.track);

  return (
    <div className="space-y-8 pb-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold">Offline Downloads</h1>
          <p className="mt-1 text-sm text-sw-muted">
            Authorized local library tracks stored securely on this device for offline playback.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setOfflineMode(!offlineMode)}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
            offlineMode
              ? 'bg-amber-500 text-black'
              : 'border border-white/15 bg-white/10 text-sw-text hover:bg-white/20'
          }`}
        >
          <WifiOff className="h-3.5 w-3.5" />
          {offlineMode ? 'Offline Mode Active' : 'Enable Offline Mode'}
        </button>
      </div>

      {/* Storage Quota & Persistence Card */}
      <div className="sw-glass-panel grid gap-4 rounded-3xl p-5 sm:grid-cols-4">
        <div className="flex items-center gap-3">
          <HardDrive className="h-8 w-8 text-violet-300" />
          <div>
            <p className="text-xs text-sw-muted">Downloaded Audio</p>
            <p className="font-display text-lg font-bold">
              {formatBytes(downloadedAudioBytes)}
            </p>
          </div>
        </div>
        <div>
          <p className="text-xs text-sw-muted">Artwork &amp; App Cache</p>
          <p className="font-display text-lg font-bold">
            {formatBytes(otherCacheBytes)}
          </p>
        </div>
        <div>
          <p className="text-xs text-sw-muted">Quota &amp; Persistence</p>
          <p className="font-display text-sm font-semibold text-emerald-300">
            {storage.quotaBytes ? formatBytes(storage.quotaBytes) : 'Dynamic'}
            {storage.persisted ? ' • Persistent' : ''}
          </p>
        </div>
        <div className="flex items-center sm:justify-end">
          <button
            type="button"
            onClick={() => void handleClearCache()}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold hover:bg-white/20"
          >
            {cacheCleared ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Trash2 className="h-3.5 w-3.5" />}
            {cacheCleared ? 'Cache Cleared' : 'Clear Cache'}
          </button>
        </div>
      </div>

      {/* Download & Streaming Quality Controls */}
      <div className="sw-surface-card grid gap-4 rounded-3xl p-5 sm:grid-cols-3">
        <div>
          <label className="block text-xs font-medium text-sw-muted">Streaming Quality</label>
          <select
            value={audioSettings.streamingQuality || 'high'}
            onChange={(e) => void updateAudioSettings({ streamingQuality: e.target.value as QualityTier })}
            aria-label="Streaming quality"
            className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs font-semibold text-sw-text outline-none"
          >
            <option value="low">Low (Data Saver)</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="very-high">Very High</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-sw-muted">Download Quality</label>
          <select
            value={audioSettings.downloadQuality || 'high'}
            onChange={(e) => void updateAudioSettings({ downloadQuality: e.target.value as QualityTier })}
            aria-label="Download quality"
            className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs font-semibold text-sw-text outline-none"
          >
            <option value="low">Low (Data Saver)</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="very-high">Very High</option>
          </select>
        </div>
        <div className="flex items-end">
          <label className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-black/25 px-3.5 py-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-2">
              <Wifi className="h-4 w-4 text-violet-300" />
              Download over Wi-Fi Only
            </span>
            <input
              type="checkbox"
              checked={Boolean(audioSettings.wifiOnlyDownloads)}
              onChange={(e) => void updateAudioSettings({ wifiOnlyDownloads: e.target.checked })}
              className="h-4 w-4 accent-violet-500"
            />
          </label>
        </div>
      </div>

      {/* Provider Policy Notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-xs text-sw-muted">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" />
        <p>
          Offline device storage is available for tracks uploaded to your StillWorks Local Vault.
          Saved tracks play directly from IndexedDB even when your connection is offline.
        </p>
      </div>

      {/* Active Queue */}
      {activeList.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold">Download Queue</h2>
          <div className="space-y-2">
            {activeList.map((item) => (
              <div
                key={item.track.id}
                className="sw-surface-card flex items-center justify-between gap-4 rounded-2xl p-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{item.track.title}</p>
                  {item.status === 'error' ? (
                    <p className="text-xs text-rose-300">{item.error}</p>
                  ) : (
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full bg-violet-500 transition-all"
                        style={{ width: `${item.progress}%` }}
                      />
                    </div>
                  )}
                </div>
                {item.status === 'error' ? (
                  <button
                    type="button"
                    onClick={() => void downloadTrack(item.track)}
                    className="rounded-full bg-violet-600 px-3 py-1 text-xs font-semibold text-white"
                  >
                    Retry
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => cancelDownload(item.track.id)}
                    className="rounded-full p-1.5 text-sw-muted hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Offline Library */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">
            Downloaded Tracks ({offlineTracks.length})
          </h2>
          {tracks.length > 0 && (
            <button
              type="button"
              onClick={() => void playTrack(tracks[0], tracks)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-black"
            >
              <Play className="h-3.5 w-3.5 fill-current" /> Play Offline
            </button>
          )}
        </div>

        {offlineTracks.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/10 p-10 text-center">
            <Download className="mx-auto mb-3 h-10 w-10 text-violet-400/60" />
            <p className="font-display text-base font-semibold">No offline downloads yet</p>
            <p className="mt-1 text-xs text-sw-muted">
              Tap the download icon on any Local Library track to save it for offline listening.
            </p>
          </div>
        ) : (
          <div className="sw-surface-card space-y-1 rounded-3xl p-3">
            {offlineTracks.map((rec) => (
              <div
                key={rec.trackId}
                className="flex items-center justify-between gap-3 rounded-2xl p-2.5 hover:bg-white/5"
              >
                <button
                  type="button"
                  onClick={() => void playTrack(rec.track, tracks)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <img
                    src={rec.track.artwork || '/stillworks-play-logo.webp'}
                    alt={rec.track.title}
                    className="h-12 w-12 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{rec.track.title}</p>
                    <p className="truncate text-xs text-sw-muted">
                      {rec.track.artist} • {formatBytes(rec.sizeBytes)} •{' '}
                      {formatDuration(rec.track.duration)}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void deleteDownload(rec.trackId)}
                  title="Remove offline copy"
                  className="rounded-full p-2 text-sw-muted hover:bg-rose-500/15 hover:text-rose-300"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
