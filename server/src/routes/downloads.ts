import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { DownloadMetadata } from '../models/DownloadMetadata.js';
import { requireAuth } from '../middleware/auth.js';

const recordDownloadSchema = z.object({
  trackId: z.string().min(1),
  provider: z.enum(['youtube', 'jiosaavn', 'local']),
  providerTrackId: z.string().min(1),
  title: z.string().min(1),
  artist: z.string().min(1),
  album: z.string().default('Single'),
  artwork: z.string().default(''),
  duration: z.number().default(0),
  quality: z.string().default('original'),
  sizeBytes: z.number().min(0),
  storageBackend: z.enum(['indexeddb', 'cache-storage', 'opfs']).default('indexeddb'),
});

export async function downloadRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/downloads', { preHandler: [requireAuth] }, async (request) => {
    const items = await DownloadMetadata.find({
      userId: request.authUser!.userId,
      status: 'completed',
    })
      .sort({ downloadedAt: -1 })
      .lean();
    return {
      downloads: items.map((d) => ({
        id: String(d._id),
        trackId: d.trackId,
        provider: d.provider,
        providerTrackId: d.providerTrackId,
        title: d.title,
        artist: d.artist,
        album: d.album,
        artwork: d.artwork,
        duration: d.duration,
        quality: d.quality,
        sizeBytes: d.sizeBytes,
        storageBackend: d.storageBackend,
        downloadedAt: d.downloadedAt,
      })),
    };
  });

  app.post('/api/downloads', { preHandler: [requireAuth] }, async (request, reply) => {
    const parsed = recordDownloadSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid download metadata' });

    if (parsed.data.provider !== 'local') {
      return reply.status(403).send({
        error: 'Offline downloads are only authorized for local library tracks.',
      });
    }

    const doc = await DownloadMetadata.findOneAndUpdate(
      { userId: request.authUser!.userId, trackId: parsed.data.trackId },
      { ...parsed.data, userId: request.authUser!.userId, status: 'completed', downloadedAt: new Date() },
      { upsert: true, new: true }
    );
    return { id: String(doc._id) };
  });

  app.delete('/api/downloads/:id', { preHandler: [requireAuth] }, async (request) => {
    const { id } = request.params as { id: string };
    await DownloadMetadata.deleteOne({
      userId: request.authUser!.userId,
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : undefined }, { trackId: id }],
    });
    return { ok: true };
  });
}
