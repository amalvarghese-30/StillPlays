import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { parseFile } from 'music-metadata';
import sharp from 'sharp';
import { env } from '../config/env.js';
import { Song } from '../models/Song.js';
import { LibraryScan } from '../models/LibraryScan.js';
import { ErrorLog } from '../models/ErrorLog.js';

export const ALLOWED_AUDIO_EXTS = new Set([
  '.mp3',
  '.flac',
  '.wav',
  '.aac',
  '.m4a',
  '.ogg',
  '.opus',
]);

const MIME_MAP: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.wav': 'audio/wav',
  '.aac': 'audio/aac',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
};

async function collectAudioFiles(dir: string, baseDir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectAudioFiles(fullPath, baseDir)));
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (ALLOWED_AUDIO_EXTS.has(ext)) {
        files.push(path.relative(baseDir, fullPath));
      }
    }
  }
  return files;
}

export async function extractAndSaveArtwork(
  pictureBuffer: Uint8Array,
): Promise<string> {
  await fs.mkdir(env.artworkDir, { recursive: true });
  const hash = crypto.createHash('sha256').update(pictureBuffer).digest('hex').slice(0, 24);
  const filename = `${hash}.jpg`;
  const outPath = path.join(env.artworkDir, filename);
  try {
    await fs.access(outPath);
    return `/api/artwork/${filename}`;
  } catch {
    await sharp(pictureBuffer)
      .resize(600, 600, { fit: 'cover', withoutEnlargement: true })
      .jpeg({ quality: 88 })
      .toFile(outPath);
    return `/api/artwork/${filename}`;
  }
}

export async function indexSingleLocalFile(relPath: string): Promise<'added' | 'updated' | 'skipped'> {
  const fullPath = path.resolve(env.localMusicDir, relPath);
  if (!fullPath.startsWith(env.localMusicDir + path.sep)) {
    throw new Error('Invalid local music file path');
  }

  const stat = await fs.stat(fullPath);
  const ext = path.extname(relPath).toLowerCase();
  const providerTrackId = crypto.createHash('sha1').update(relPath).digest('hex').slice(0, 20);

  const meta = await parseFile(fullPath, { duration: true }).catch(() => null);
  const common = meta?.common;
  const format = meta?.format;

  const fallbackTitle = path.basename(relPath, ext).replace(/[-_]+/g, ' ').trim();
  const title = common?.title?.trim() || fallbackTitle || 'Untitled Track';
  const artist =
    common?.artist?.trim() ||
    common?.artists?.join(', ')?.trim() ||
    common?.albumArtist?.trim() ||
    'Local Artist';
  const album = common?.album?.trim() || 'Local Library';
  const genre = common?.genres?.[0]?.trim();
  const releaseYear = common?.year;
  const duration = Math.round(format?.duration || 0);
  const bitrate = format?.bitrate ? Math.round(format.bitrate / 1000) : undefined;
  const sampleRate = format?.sampleRate;

  let artwork = '';
  const pic = common?.picture?.[0];
  if (pic?.data) {
    artwork = await extractAndSaveArtwork(pic.data).catch(() => '');
  }

  let embeddedLyrics = '';
  if (Array.isArray(common?.lyrics) && common.lyrics.length > 0) {
    const first = common.lyrics[0] as unknown;
    if (typeof first === 'string') {
      embeddedLyrics = first;
    } else if (first && typeof first === 'object') {
      const obj = first as { text?: string; syncText?: Array<{ timestamp: number; text: string }> };
      if (Array.isArray(obj.syncText) && obj.syncText.length > 0) {
        embeddedLyrics = obj.syncText
          .map((line) => {
            const totalMs = line.timestamp || 0;
            const mins = String(Math.floor(totalMs / 60000)).padStart(2, '0');
            const secs = String(Math.floor((totalMs % 60000) / 1000)).padStart(2, '0');
            const cs = String(Math.floor((totalMs % 1000) / 10)).padStart(2, '0');
            return `[${mins}:${secs}.${cs}]${line.text}`;
          })
          .join('\n');
      } else if (obj.text) {
        embeddedLyrics = obj.text;
      }
    }
  }

  // Check for sidecar .lrc file
  if (!embeddedLyrics) {
    const lrcPath = fullPath.slice(0, -ext.length) + '.lrc';
    try {
      embeddedLyrics = await fs.readFile(lrcPath, 'utf8');
    } catch {
      // no sidecar lrc
    }
  }

  const existing = await Song.findOne({ provider: 'local', providerTrackId });
  const mimeType = MIME_MAP[ext] || 'audio/mpeg';

  if (existing) {
    existing.title = existing.title || title;
    existing.artist = existing.artist || artist;
    existing.album = existing.album || album;
    if (artwork && !existing.artwork) existing.artwork = artwork;
    existing.duration = duration || existing.duration;
    existing.localFileName = relPath;
    existing.localFileSize = stat.size;
    existing.mimeType = mimeType;
    existing.bitrate = bitrate;
    existing.sampleRate = sampleRate;
    if (embeddedLyrics && !existing.embeddedLyrics) {
      existing.embeddedLyrics = embeddedLyrics;
      existing.lyricsAvailability = true;
    }
    await existing.save();
    return 'updated';
  }

  await Song.create({
    provider: 'local',
    providerTrackId,
    title,
    artist,
    album,
    artwork,
    duration,
    genre,
    releaseYear,
    playbackType: 'native-audio',
    playbackAvailability: 'full',
    downloadAvailability: 'authorized',
    lyricsAvailability: Boolean(embeddedLyrics),
    localFileName: relPath,
    localFileSize: stat.size,
    mimeType,
    bitrate,
    sampleRate,
    embeddedLyrics: embeddedLyrics || undefined,
  });

  return 'added';
}

let activeScanRunning = false;

export async function startLibraryScan(): Promise<{ scanId: string; started: boolean }> {
  if (activeScanRunning) {
    const latest = await LibraryScan.findOne().sort({ startedAt: -1 });
    return { scanId: String(latest?._id || ''), started: false };
  }

  activeScanRunning = true;
  await fs.mkdir(env.localMusicDir, { recursive: true });
  const scan = await LibraryScan.create({ status: 'running', startedAt: new Date() });

  void (async () => {
    try {
      const files = await collectAudioFiles(env.localMusicDir, env.localMusicDir);
      scan.totalFiles = files.length;
      await scan.save();

      const seenTrackIds = new Set<string>();
      for (const rel of files) {
        try {
          const outcome = await indexSingleLocalFile(rel);
          const tid = crypto.createHash('sha1').update(rel).digest('hex').slice(0, 20);
          seenTrackIds.add(tid);
          if (outcome === 'added') scan.addedFiles += 1;
          else if (outcome === 'updated') scan.updatedFiles += 1;
          else scan.skippedFiles += 1;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Scan parse error';
          scan.scanErrors.push({ file: rel, message });
          scan.skippedFiles += 1;
        }
        scan.processedFiles += 1;
        if (scan.processedFiles % 10 === 0) {
          await scan.save();
        }
      }

      // Remove stale local DB entries whose files no longer exist
      const existingLocal = await Song.find({ provider: 'local' }).select('providerTrackId');
      for (const doc of existingLocal) {
        if (!seenTrackIds.has(doc.providerTrackId)) {
          await Song.deleteOne({ _id: doc._id });
          scan.removedFiles += 1;
        }
      }

      scan.status = 'completed';
      scan.completedAt = new Date();
      await scan.save();
    } catch (err) {
      scan.status = 'failed';
      scan.completedAt = new Date();
      const message = err instanceof Error ? err.message : 'Unknown scan error';
      scan.scanErrors.push({ file: 'scanner', message });
      await scan.save();
      void ErrorLog.create({ level: 'error', source: 'local-scanner', message }).catch(() => {});
    } finally {
      activeScanRunning = false;
    }
  })();

  return { scanId: String(scan._id), started: true };
}
