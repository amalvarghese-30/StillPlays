import type { FastifyInstance } from 'fastify';
import type { ProviderId } from '../models/Song.js';
import { ProviderConfiguration } from '../models/ProviderConfiguration.js';
import { providerRegistry } from '../providers/ProviderRegistry.js';
import { requireAuth } from '../middleware/auth.js';

export async function providerRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/providers', { preHandler: [requireAuth] }, async () => {
    const configs = await ProviderConfiguration.find().sort({ priority: 1 }).lean();
    const caps = providerRegistry.getAllCapabilities();
    return {
      providers: caps.map((c) => {
        const cfg = configs.find((x) => x.providerId === c.provider);
        return {
          ...c,
          enabled: cfg ? cfg.enabled : true,
          priority: cfg ? cfg.priority : 1,
          lastHealthStatus: cfg?.lastHealthStatus || 'unknown',
          lastHealthCheckAt: cfg?.lastHealthCheckAt,
          circuitState: cfg?.circuitState || 'closed',
        };
      }),
    };
  });

  app.get('/api/providers/:id/status', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: ProviderId };
    const provider = providerRegistry.get(id);
    if (!provider) return reply.status(404).send({ error: 'Unknown provider' });
    return provider.checkHealth();
  });

  app.get(
    '/api/providers/:id/capabilities',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: ProviderId };
      const provider = providerRegistry.get(id);
      if (!provider) return reply.status(404).send({ error: 'Unknown provider' });
      return provider.getCapabilities();
    }
  );
}
