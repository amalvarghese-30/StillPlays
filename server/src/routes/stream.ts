import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { Song } from '../models/Song.js';
import { env } from '../config/env.js';
import { providerRegistry } from '../providers/ProviderRegistry.js';
import { ensureCachedAudioFile } from '../providers/youtube/YouTubeMusicPlayback.js';
import { resolveSaavnVideoId } from '../providers/jiosaavn/JioSaavnPlayback.js';
import { requireAuth } from '../middleware/auth.js';
import { parseCompositeId } from './music.js';
import { providerCache } from '../services/CacheService.js';

async function streamFileWithRanges(
  filePath: string,
  mimeType: string,
  request: FastifyRequest,
  reply: FastifyReply
) {
  let fileSize = providerCache.get<number>(`stream:stat:${filePath}`);
  if (typeof fileSize !== 'number') {
    try {
      const stat = await fsp.stat(filePath);
      fileSize = stat.size;
      providerCache.set(`stream:stat:${filePath}`, fileSize, 30_000);
    } catch {
      return reply.status(404).send({ error: 'Audio file missing on disk' });
    }
  }
  const rangeHeader = request.headers.range;

  if (rangeHeader) {
    const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
    if (!match || (!match[1] && !match[2])) {
      return reply.status(416).header('Content-Range', `bytes */${fileSize}`).send();
    }
    let start: number;
    let end: number;
    if (!match[1] && match[2]) {
      const suffixLength = Number(match[2]);
      if (Number.isNaN(suffixLength) || suffixLength <= 0) {
        return reply.status(416).header('Content-Range', `bytes */${fileSize}`).send();
      }
      start = Math.max(0, fileSize - suffixLength);
      end = fileSize - 1;
    } else {
      start = Number(match[1]);
      end = match[2] ? Math.min(Number(match[2]), fileSize - 1) : fileSize - 1;
    }

    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
      return reply.status(416).header('Content-Range', `bytes */${fileSize}`).send();
    }

    const chunkSize = end - start + 1;
    const stream = fs.createReadStream(filePath, { start, end });
    return reply
      .code(206)
      .headers({
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(chunkSize),
        'Content-Type': mimeType,
        'Cache-Control': 'private, max-age=3600',
      })
      .send(stream);
  }

  const stream = fs.createReadStream(filePath);
  return reply
    .code(200)
    .headers({
      'Accept-Ranges': 'bytes',
      'Content-Length': String(fileSize),
      'Content-Type': mimeType,
      'Cache-Control': 'private, max-age=3600',
    })
    .send(stream);
}

export async function streamRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/stream/:id/info', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = parseCompositeId(id);
    if (!parsed) return reply.status(400).send({ error: 'Invalid track id' });

    const provider = providerRegistry.get(parsed.provider);
    if (!provider) return reply.status(404).send({ error: 'Provider not found' });

    const source = await provider.getPlaybackSource(parsed.itemId);
    return { source };
  });

  app.get('/api/stream/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = parseCompositeId(id);
    if (!parsed) {
      return reply.status(400).send({ error: 'Invalid track id' });
    }

    if (parsed.provider === 'youtube' || parsed.provider === 'jiosaavn') {
      const videoId =
        parsed.provider === 'youtube'
          ? parsed.itemId
          : await resolveSaavnVideoId(parsed.itemId);

      if (!videoId) {
        return reply.status(404).send({ error: 'Audio stream unavailable for this track' });
      }

      try {
        const cachedFilePath = await ensureCachedAudioFile(videoId);
        return await streamFileWithRanges(cachedFilePath, 'audio/mp4', request, reply);
      } catch (err) {
        request.log.error({ err, videoId }, 'yt-dlp audio cache failed');
        return reply.status(502).send({ error: 'Unable to prepare audio download for this track' });
      }
    }

    if (parsed.provider !== 'local') {
      return reply.status(403).send({
        error: 'Streaming is not supported for this provider.',
      });
    }

    const doc = await Song.findOne({
      provider: 'local',
      providerTrackId: parsed.itemId,
    }).select('+localFileName');
    if (!doc || !doc.localFileName) {
      return reply.status(404).send({ error: 'Local audio file not found' });
    }

    const filePath = path.resolve(env.localMusicDir, doc.localFileName);
    if (!filePath.startsWith(env.localMusicDir + path.sep)) {
      return reply.status(403).send({ error: 'Access denied' });
    }

    return streamFileWithRanges(filePath, doc.mimeType || 'audio/mpeg', request, reply);
  });

  const ALLOWED_ART_HOSTS = [
    'ytimg.com',
    'googleusercontent.com',
    'ggpht.com',
    'saavncdn.com',
    'mzstatic.com',
    'scdn.co',
    'stillworks.in',
  ];

  app.get('/api/artwork/proxy', async (request, reply) => {
    const rawUrl = ((request.query as { url?: string }).url || '').trim();
    if (!rawUrl) return reply.status(400).send({ error: 'Missing url' });
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return reply.status(400).send({ error: 'Invalid url' });
    }
    if (parsed.protocol !== 'https:') {
      return reply.status(400).send({ error: 'HTTPS required' });
    }
    const host = parsed.hostname.toLowerCase();
    const allowed = ALLOWED_ART_HOSTS.some((d) => host === d || host.endsWith('.' + d));
    if (!allowed) {
      return reply.status(403).send({ error: 'Artwork host not permitted' });
    }
    try {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 5000);
      const upstream = await fetch(parsed.toString(), { signal: ac.signal });
      clearTimeout(timer);
      if (!upstream.ok) return reply.status(502).send({ error: 'Upstream artwork error' });
      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) {
        return reply.status(400).send({ error: 'Invalid artwork content-type' });
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      return reply
        .headers({
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=86400',
        })
        .send(buf);
    } catch {
      return reply.status(502).send({ error: 'Artwork proxy failed' });
    }
  });

  app.get('/api/artwork/:filename', async (request, reply) => {
    const { filename } = request.params as { filename: string };
    if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(filename)) {
      return reply.status(400).send({ error: 'Invalid artwork filename' });
    }
    const artPath = path.resolve(env.artworkDir, filename);
    if (!artPath.startsWith(env.artworkDir + path.sep)) {
      return reply.status(403).send({ error: 'Access denied' });
    }
    try {
      await fsp.access(artPath);
      const stream = fs.createReadStream(artPath);
      return reply
        .headers({
          'Content-Type': 'image/jpeg',
          'Cache-Control': 'private, max-age=86400',
        })
        .send(stream);
    } catch {
      return reply.status(404).send({ error: 'Artwork not found' });
    }
  });
}
