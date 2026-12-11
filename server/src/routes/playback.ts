import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireSignedInUser } from '../middleware/auth.js';

interface ActiveStreamRecord {
  deviceId: string;
  trackTitle: string;
  updatedAt: number;
}

interface SseSubscriber {
  deviceId: string;
  write: (chunk: string) => void;
}

const activeStreams = new Map<string, ActiveStreamRecord>();
const sseSubscribers = new Map<string, Set<SseSubscriber>>();

const claimSchema = z.object({
  deviceId: z.string().min(4).max(120),
  trackTitle: z.string().max(200).optional(),
});

export async function playbackRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/playback/events', { preHandler: [requireSignedInUser] }, async (request, reply) => {
    const userId = request.authUser!.userId;
    const { deviceId } = request.query as { deviceId?: string };
    if (!deviceId) {
      return reply.status(400).send({ error: 'deviceId is required' });
    }

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    reply.raw.flushHeaders?.();
    reply.raw.write(': connected\n\n');

    const subscriber: SseSubscriber = {
      deviceId,
      write: (chunk: string) => {
        try {
          reply.raw.write(chunk);
        } catch {
          // ignore closed stream
        }
      },
    };

    let set = sseSubscribers.get(userId);
    if (!set) {
      set = new Set();
      sseSubscribers.set(userId, set);
    }
    set.add(subscriber);

    const keepAlive = setInterval(() => {
      subscriber.write(': ping\n\n');
    }, 25000);

    request.raw.on('close', () => {
      clearInterval(keepAlive);
      set?.delete(subscriber);
      if (set && set.size === 0) {
        sseSubscribers.delete(userId);
      }
    });

    return reply;
  });

  app.post('/api/playback/claim', { preHandler: [requireSignedInUser] }, async (request, reply) => {
    const parsed = claimSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid deviceId' });
    }

    const userId = request.authUser!.userId;
    const { deviceId, trackTitle } = parsed.data;

    activeStreams.set(userId, {
      deviceId,
      trackTitle: trackTitle || '',
      updatedAt: Date.now(),
    });

    const subs = sseSubscribers.get(userId);
    if (subs) {
      const payload = `data: ${JSON.stringify({
        type: 'PAUSED_BY_OTHER_DEVICE',
        activeDeviceId: deviceId,
        trackTitle: trackTitle || '',
      })}\n\n`;

      for (const sub of subs) {
        if (sub.deviceId !== deviceId) {
          sub.write(payload);
        }
      }
    }

    return { ok: true, activeDeviceId: deviceId };
  });

  app.post('/api/playback/release', { preHandler: [requireSignedInUser] }, async (request) => {
    const body = request.body as { deviceId?: string } | undefined;
    const userId = request.authUser!.userId;
    const current = activeStreams.get(userId);
    if (current && body?.deviceId && current.deviceId === body.deviceId) {
      activeStreams.delete(userId);
    }
    return { ok: true };
  });

  app.get('/api/playback/status', { preHandler: [requireSignedInUser] }, async (request) => {
    const userId = request.authUser!.userId;
    const { deviceId } = request.query as { deviceId?: string };
    const current = activeStreams.get(userId);
    const isOwner = !current || !deviceId || current.deviceId === deviceId;
    return {
      isOwner,
      activeDeviceId: current?.deviceId || null,
    };
  });
}
