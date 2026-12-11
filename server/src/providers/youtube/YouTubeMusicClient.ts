import { Innertube } from 'youtubei.js';
import { CircuitBreaker } from '../../services/CircuitBreaker.js';
import { env } from '../../config/env.js';

let clientPromise: Promise<Innertube> | null = null;
export const youtubeCircuit = new CircuitBreaker('youtube', 4, 45_000);

export async function getYouTubeClient(): Promise<Innertube> {
  if (!clientPromise) {
    clientPromise = Innertube.create({ retrieve_player: false }).catch((err) => {
      clientPromise = null;
      throw err;
    });
  }
  return clientPromise;
}

export async function withYouTubeTimeout<T>(
  fn: (yt: Innertube) => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  return youtubeCircuit.execute(async () => {
    const yt = await getYouTubeClient();
    const timeoutMs = env.providerTimeoutMs;
    return await new Promise<T>((resolve, reject) => {
      if (signal?.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      const timer = setTimeout(() => {
        reject(new Error(`YouTube Music request timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      const onAbort = () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });

      fn(yt)
        .then((res) => {
          clearTimeout(timer);
          signal?.removeEventListener('abort', onAbort);
          resolve(res);
        })
        .catch((err) => {
          clearTimeout(timer);
          signal?.removeEventListener('abort', onAbort);
          reject(err);
        });
    });
  });
}

export function upscaleYtArtwork(
  thumbnails?: Array<{ url?: string; width?: number; height?: number }> | { contents?: Array<{ url?: string }> } | null,
  size = 544
): string {
  const list = Array.isArray(thumbnails) ? thumbnails : thumbnails?.contents;
  if (!list || list.length === 0) return '';
  const best = list[0]?.url || list[list.length - 1]?.url || '';
  if (!best) return '';
  if (best.includes('googleusercontent.com') || best.includes('ggpht.com')) {
    return best.replace(/=w\d+-h\d+[^&?]*/i, `=w${size}-h${size}-l90-rj`);
  }
  return best;
}

export function extractText(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (typeof obj.text === 'string') return obj.text;
    if (typeof obj.name === 'string') return obj.name;
    if (Array.isArray(obj.runs)) {
      return obj.runs.map((r) => (r as { text?: string }).text || '').join('');
    }
  }
  return '';
}
