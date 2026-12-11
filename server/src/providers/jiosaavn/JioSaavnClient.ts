import { CircuitBreaker } from '../../services/CircuitBreaker.js';
import { env } from '../../config/env.js';

export const jiosaavnCircuit = new CircuitBreaker('jiosaavn', 4, 45_000);

const BASE_URL = 'https://www.jiosaavn.com/api.php';

export async function fetchJioSaavn<T = Record<string, unknown>>(
  params: Record<string, string | number>,
  signal?: AbortSignal
): Promise<T> {
  return jiosaavnCircuit.execute(async () => {
    const url = new URL(BASE_URL);
    url.searchParams.set('_format', 'json');
    url.searchParams.set('_marker', '0');
    url.searchParams.set('ctx', 'web6dot0');
    for (const [k, v] of Object.entries(params)) {
      url.searchParams.set(k, String(v));
    }

    const timeoutController = new AbortController();
    const timer = setTimeout(() => timeoutController.abort(), env.providerTimeoutMs);

    const onParentAbort = () => timeoutController.abort();
    signal?.addEventListener('abort', onParentAbort, { once: true });

    try {
      const res = await fetch(url.toString(), {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'application/json, text/plain, */*',
        },
        signal: timeoutController.signal,
      });

      if (!res.ok) {
        throw new Error(`JioSaavn HTTP ${res.status}`);
      }
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onParentAbort);
    }
  });
}

export function decodeHtml(str?: string | null): string {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

export function upgradeSaavnArtwork(url?: string | null): string {
  if (!url) return '';
  return url
    .replace(/^http:\/\//i, 'https://')
    .replace(/-(?:50x50|150x150)\.jpg$/i, '-500x500.jpg')
    .replace(/_(?:50x50|150x150)\.jpg$/i, '_500x500.jpg');
}
