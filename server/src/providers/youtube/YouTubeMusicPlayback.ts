import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Innertube } from 'youtubei.js';
import type { PlaybackSourceResult } from '../ProviderInterface.js';
import { env } from '../../config/env.js';
import { providerCache } from '../../services/CacheService.js';

const execFileAsync = promisify(execFile);

let playerYtPromise: Promise<Innertube> | null = null;
const inFlightDownloads = new Map<string, Promise<string>>();

const YTDLP_BIN = env.ytDlpBin;
const AUDIO_CACHE_DIR = env.audioCacheDir;

async function getPlayerYt(): Promise<Innertube> {
  if (!playerYtPromise) {
    playerYtPromise = Innertube.create({ retrieve_player: true }).catch((err) => {
      playerYtPromise = null;
      throw err;
    });
  }
  return playerYtPromise;
}

export interface ResolvedAudioStream {
  url: string;
  mimeType: string;
}

const MAX_AUDIO_CACHE_BYTES = 500 * 1024 * 1024;

async function pruneAudioCacheIfNeeded(): Promise<void> {
  try {
    const names = await fsp.readdir(AUDIO_CACHE_DIR);
    const stats = await Promise.all(
      names
        .filter((n) => n.endsWith('.m4a'))
        .map(async (n) => {
          const full = path.join(AUDIO_CACHE_DIR, n);
          const st = await fsp.stat(full);
          return { full, size: st.size, mtimeMs: st.mtimeMs };
        })
    );
    let total = stats.reduce((acc, s) => acc + s.size, 0);
    if (total <= MAX_AUDIO_CACHE_BYTES) return;
    stats.sort((a, b) => a.mtimeMs - b.mtimeMs);
    for (const item of stats) {
      if (total <= MAX_AUDIO_CACHE_BYTES * 0.8) break;
      await fsp.unlink(item.full).catch(() => {});
      total -= item.size;
    }
  } catch {
    // ignore cleanup error
  }
}

export async function ensureCachedAudioFile(videoId: string): Promise<string> {
  if (!/^[a-zA-Z0-9_-]{6,32}$/.test(videoId)) {
    throw new Error('Invalid video ID');
  }

  await fsp.mkdir(AUDIO_CACHE_DIR, { recursive: true });
  const targetPath = path.join(AUDIO_CACHE_DIR, `${videoId}.m4a`);

  try {
    const stat = await fsp.stat(targetPath);
    if (stat.size > 10_000) return targetPath;
  } catch {
    // not cached yet
  }

  const existing = inFlightDownloads.get(videoId);
  if (existing) return existing;

  const job = (async () => {
    const tmpTemplate = path.join(AUDIO_CACHE_DIR, `${videoId}.part.%(ext)s`);
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;

    await execFileAsync(
      YTDLP_BIN,
      [
        '--no-playlist',
        '--no-warnings',
        '--js-runtimes',
        `node:${process.execPath}`,
        '-f',
        'bestaudio[ext=m4a]/bestaudio',
        '-o',
        tmpTemplate,
        watchUrl,
      ],
      { timeout: 60_000, maxBuffer: 4 * 1024 * 1024 }
    );

    const files = await fsp.readdir(AUDIO_CACHE_DIR);
    const downloaded = files.find((f) => f.startsWith(`${videoId}.part.`));
    if (!downloaded) {
      throw new Error('yt-dlp did not produce an audio file');
    }
    const downloadedPath = path.join(AUDIO_CACHE_DIR, downloaded);
    await fsp.rename(downloadedPath, targetPath);
    if (fs.existsSync(targetPath)) {
      void pruneAudioCacheIfNeeded();
      return targetPath;
    }
    throw new Error('Failed to store cached audio file');
  })().finally(() => {
    inFlightDownloads.delete(videoId);
  });

  inFlightDownloads.set(videoId, job);
  return job;
}

export async function resolveYtAudioStream(
  videoId: string,
  forceRefresh = false
): Promise<ResolvedAudioStream | null> {
  const cacheKey = `yt:audio-stream:${videoId}`;
  if (!forceRefresh) {
    const cached = providerCache.get<ResolvedAudioStream>(cacheKey);
    if (cached) return cached;
  }

  try {
    const yt = await getPlayerYt();
    const info = await yt.getBasicInfo(videoId, { client: 'IOS' });
    const formats =
      info.streaming_data?.adaptive_formats?.filter((f) => f.has_audio && !f.has_video && f.url) ||
      [];

    const preferred =
      formats.find((f) => f.itag === 140) ||
      formats.find((f) => String(f.mime_type || '').includes('audio/mp4')) ||
      formats.sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];

    if (!preferred?.url) return null;

    const mimeType = String(preferred.mime_type || 'audio/mp4').split(';')[0].trim() || 'audio/mp4';
    const result: ResolvedAudioStream = { url: preferred.url, mimeType };
    providerCache.set(cacheKey, result, 1000 * 60 * 30);
    return result;
  } catch {
    return null;
  }
}

export async function getYtPlaybackSource(videoId: string): Promise<PlaybackSourceResult> {
  return {
    provider: 'youtube',
    providerTrackId: videoId,
    playbackType: 'youtube-embed',
    playable: true,
    videoId,
    embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?enablejsapi=1&playsinline=1`,
    supportsWebAudio: false,
    supportsDownload: false,
    reason: 'Streamed via YouTube embedded player (foreground/browser-dependent; offline download unsupported).',
  };
}
