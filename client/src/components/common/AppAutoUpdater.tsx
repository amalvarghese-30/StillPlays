import { useEffect } from 'react';
import { Download, RefreshCw, Sparkles, X } from 'lucide-react';
import { useAppUpdateStore, type UpdateStatus } from '../../stores/useAppUpdateStore';

export function AppAutoUpdater() {
  const updateAvailable = useAppUpdateStore((s) => s.updateAvailable);
  const updateStatus = useAppUpdateStore((s) => s.updateStatus);
  const downloadPercent = useAppUpdateStore((s) => s.downloadPercent);
  const latestVersionName = useAppUpdateStore((s) => s.latestVersionName);
  const isAndroidApp = useAppUpdateStore((s) => s.isAndroidApp);
  const dismissed = useAppUpdateStore((s) => s.dismissed);
  const applyServerVersion = useAppUpdateStore((s) => s.applyServerVersion);
  const checkForUpdates = useAppUpdateStore((s) => s.checkForUpdates);
  const triggerInstall = useAppUpdateStore((s) => s.triggerInstall);
  const dismissBanner = useAppUpdateStore((s) => s.dismissBanner);
  const setProgress = useAppUpdateStore((s) => s.setProgress);

  useEffect(() => {
    void checkForUpdates(true);

    const es = new EventSource('/api/app/version/events');
    es.addEventListener('version', (evt) => {
      try {
        const payload = JSON.parse((evt as MessageEvent).data);
        applyServerVersion(payload, true);
      } catch {
        // ignore malformed SSE
      }
    });

    const onProgress = (e: Event) => {
      const detail = (e as CustomEvent<{ status?: UpdateStatus; percent?: number }>).detail;
      if (detail?.status) {
        setProgress(detail.status, detail.percent ?? 0);
      }
    };
    window.addEventListener('stillworks-update-progress', onProgress);

    const onFocus = () => {
      void checkForUpdates(true);
    };
    window.addEventListener('focus', onFocus);

    return () => {
      es.close();
      window.removeEventListener('stillworks-update-progress', onProgress);
      window.removeEventListener('focus', onFocus);
    };
  }, [applyServerVersion, checkForUpdates, setProgress]);

  if (dismissed || (!updateAvailable && updateStatus !== 'downloading' && updateStatus !== 'permission_required')) {
    return null;
  }

  return (
    <div className="fixed left-3 right-3 top-3 z-[80] mx-auto max-w-md rounded-2xl border border-violet-400/35 bg-[#12101d]/90 p-3.5 text-white shadow-2xl backdrop-blur-xl">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-600/30 text-violet-300">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold">
              {updateStatus === 'downloading'
                ? `Downloading StillWorks Play v${latestVersionName || ''} (${downloadPercent}%)`
                : updateStatus === 'permission_required'
                  ? 'Allow App Updates to Finish'
                  : `New Update Ready${latestVersionName ? ` (v${latestVersionName})` : ''}`}
            </p>
            <p className="mt-0.5 text-[11px] text-white/70">
              {updateStatus === 'permission_required'
                ? 'Enable "Allow from this source" in Android settings, then tap Install.'
                : isAndroidApp
                  ? 'A newer Android release is available for automatic installation.'
                  : 'Refresh to load the latest features and stability fixes.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={dismissBanner}
          aria-label="Dismiss update notice"
          className="rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {updateStatus === 'downloading' ? (
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full rounded-full bg-violet-500 transition-all duration-300"
            style={{ width: `${Math.max(4, downloadPercent)}%` }}
          />
        </div>
      ) : (
        <div className="mt-2.5 flex justify-end">
          <button
            type="button"
            onClick={triggerInstall}
            className="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg transition-all duration-200 active:scale-95 hover:bg-violet-500"
          >
            {isAndroidApp ? (
              <>
                <Download className="h-3.5 w-3.5 animate-bounce" /> Install Update
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Update Now
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
