import { create } from 'zustand';

interface VersionPayload {
  android: {
    versionCode: number;
    versionName: string;
    apkAvailable: boolean;
    apkSizeBytes: number;
    apkUpdatedAt: string;
    downloadUrl: string;
  };
  web: {
    version: string;
    buildTag: string;
  };
}

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'permission_required'
  | 'ready'
  | 'error';

interface NativeBridge {
  getAppVersionInfo?: () => string;
  downloadAndInstallUpdate?: (apkUrl: string) => void;
}

function readNativeVersion(): { versionName: string; versionCode: number; isAndroidApp: boolean } {
  try {
    const bridge = (window as unknown as { StillWorksNative?: NativeBridge }).StillWorksNative;
    if (bridge && typeof bridge.getAppVersionInfo === 'function') {
      const parsed = JSON.parse(bridge.getAppVersionInfo()) as {
        versionName?: string;
        versionCode?: number;
      };
      return {
        versionName: parsed.versionName || '1.2.3',
        versionCode: Number(parsed.versionCode) || 6,
        isAndroidApp: true,
      };
    }
    if (navigator.userAgent.includes('StillWorksAndroid')) {
      return { versionName: '1.2.2', versionCode: 5, isAndroidApp: true };
    }
  } catch {
    // ignore parse errors
  }
  return { versionName: '1.2.3', versionCode: 6, isAndroidApp: false };
}

interface AppUpdateState {
  isAndroidApp: boolean;
  installedVersionName: string;
  installedVersionCode: number;
  latestVersionName: string | null;
  latestVersionCode: number | null;
  apkDownloadUrl: string;
  webBuildTag: string | null;
  updateAvailable: boolean;
  updateStatus: UpdateStatus;
  downloadPercent: number;
  lastCheckedAt: string | null;
  dismissed: boolean;
  applyServerVersion: (payload: VersionPayload, autoTrigger?: boolean) => void;
  checkForUpdates: (autoTrigger?: boolean) => Promise<void>;
  triggerInstall: () => void;
  dismissBanner: () => void;
  setProgress: (status: UpdateStatus, percent: number) => void;
}

const initialNative = typeof window !== 'undefined'
  ? readNativeVersion()
  : { versionName: '1.2.3', versionCode: 6, isAndroidApp: false };

export const useAppUpdateStore = create<AppUpdateState>((set, get) => ({
  isAndroidApp: initialNative.isAndroidApp,
  installedVersionName: initialNative.versionName,
  installedVersionCode: initialNative.versionCode,
  latestVersionName: null,
  latestVersionCode: null,
  apkDownloadUrl: '/apk/download',
  webBuildTag: null,
  updateAvailable: false,
  updateStatus: 'idle',
  downloadPercent: 0,
  lastCheckedAt: null,
  dismissed: false,

  applyServerVersion: (payload, autoTrigger = true) => {
    const state = get();
    const nativeInfo = readNativeVersion();
    const installedCode = nativeInfo.versionCode;
    const isAndroid = nativeInfo.isAndroidApp;
    const latestCode = payload.android.versionCode;
    const latestName = payload.android.versionName;
    const apkAvailable = payload.android.apkAvailable;

    if (isAndroid) {
      const hasNewApk = apkAvailable && latestCode > installedCode;
      set({
        isAndroidApp: true,
        installedVersionName: nativeInfo.versionName,
        installedVersionCode: installedCode,
        latestVersionName: latestName,
        latestVersionCode: latestCode,
        apkDownloadUrl: payload.android.downloadUrl || '/apk/download',
        updateAvailable: hasNewApk,
        lastCheckedAt: new Date().toISOString(),
        dismissed: hasNewApk ? false : state.dismissed,
      });

      if (hasNewApk && autoTrigger) {
        const autoKey = `sw_auto_update_${latestCode}`;
        if (!sessionStorage.getItem(autoKey)) {
          sessionStorage.setItem(autoKey, '1');
          get().triggerInstall();
        }
      }
      return;
    }

    // Web / PWA: compare web buildTag across real-time SSE pushes
    const prevTag = state.webBuildTag;
    const nextTag = payload.web.buildTag;
    const webChanged = Boolean(prevTag && nextTag && prevTag !== nextTag);
    set({
      isAndroidApp: false,
      installedVersionName: payload.web.version,
      latestVersionName: latestName,
      latestVersionCode: latestCode,
      webBuildTag: nextTag,
      updateAvailable: webChanged || state.updateAvailable,
      lastCheckedAt: new Date().toISOString(),
    });
  },

  checkForUpdates: async (autoTrigger = false) => {
    set({ updateStatus: 'checking' });
    try {
      const res = await fetch('/api/app/version', { cache: 'no-store' });
      if (!res.ok) throw new Error('Version check failed');
      const data = (await res.json()) as VersionPayload;
      set({ updateStatus: 'idle' });
      get().applyServerVersion(data, autoTrigger);
    } catch {
      set({ updateStatus: 'idle' });
    }
  },

  triggerInstall: () => {
    const { isAndroidApp, apkDownloadUrl } = get();
    if (isAndroidApp) {
      set({ updateStatus: 'downloading', downloadPercent: 2 });
      const bridge = (window as unknown as { StillWorksNative?: NativeBridge }).StillWorksNative;
      if (bridge && typeof bridge.downloadAndInstallUpdate === 'function') {
        const fullUrl = new URL(apkDownloadUrl, window.location.origin).href;
        bridge.downloadAndInstallUpdate(fullUrl);
        return;
      }
      // Fallback for older APKs without downloadAndInstallUpdate bridge: open external browser download
      window.open(new URL(apkDownloadUrl, window.location.origin).href, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => {
        if (get().updateStatus === 'downloading' && get().downloadPercent <= 2) {
          set({ updateStatus: 'ready', downloadPercent: 100 });
        }
      }, 2500);
      return;
    }
    window.location.reload();
  },

  dismissBanner: () => set({ dismissed: true }),

  setProgress: (status, percent) => set({ updateStatus: status, downloadPercent: percent }),
}));
