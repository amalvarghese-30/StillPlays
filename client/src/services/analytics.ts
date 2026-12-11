/**
 * Privacy-conscious PostHog product analytics helper.
 * Transmits only sanitized operational/playback telemetry (no PII, emails, tokens, cookies, or track titles).
 */
export type AnalyticsEventName =
  | 'sw_playback_requested'
  | 'sw_playback_succeeded'
  | 'sw_playback_failed'
  | 'sw_playback_recovered'
  | 'sw_provider_error'
  | 'sw_search_executed'
  | 'sw_playlist_created'
  | 'sw_download_completed';

export interface AnalyticsProperties {
  provider?: string;
  playbackType?: string;
  errorCode?: string;
  durationMs?: number;
  resultCount?: number;
  category?: string;
}

const POSTHOG_KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
const POSTHOG_HOST = (import.meta.env.VITE_POSTHOG_HOST as string | undefined) || 'https://us.i.posthog.com';

function detectPlatform(): 'android-webview' | 'pwa-standalone' | 'web' {
  if (typeof navigator !== 'undefined' && navigator.userAgent.includes('StillWorksAndroid')) {
    return 'android-webview';
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches) {
    return 'pwa-standalone';
  }
  return 'web';
}

function getAnonymousDistinctId(): string {
  try {
    const key = 'sw_anon_telemetry_id';
    let id = localStorage.getItem(key);
    if (!id) {
      id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `anon_${Date.now()}`;
      localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return 'anon_ephemeral';
  }
}

export function trackAnalyticsEvent(
  event: AnalyticsEventName,
  properties: AnalyticsProperties = {}
): void {
  const payload = {
    api_key: POSTHOG_KEY || '',
    event,
    distinct_id: getAnonymousDistinctId(),
    properties: {
      ...properties,
      platform: detectPlatform(),
      appVersion: '1.1.0',
    },
    timestamp: new Date().toISOString(),
  };

  if (!POSTHOG_KEY || typeof fetch !== 'function') return;

  void fetch(`${POSTHOG_HOST.replace(/\/$/, '')}/capture/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    keepalive: true,
  }).catch(() => {});
}
