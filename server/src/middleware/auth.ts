import type { FastifyReply, FastifyRequest } from 'fastify';
import { env } from '../config/env.js';
import { verifySessionToken, type SessionPayload } from '../services/AuthService.js';

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: SessionPayload;
  }
}

export function extractAuthUser(request: FastifyRequest): SessionPayload | null {
  const cookieToken = request.cookies?.[env.cookieName];
  if (cookieToken) {
    const verified = verifySessionToken(cookieToken);
    if (verified) return verified;
  }
  const authHeader = request.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const verified = verifySessionToken(token);
    if (verified) return verified;
  }
  return null;
}

/**
 * Requires a valid signed session cookie or Bearer token for all private endpoints.
 */
export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const user = extractAuthUser(request);
  if (!user) {
    return reply.status(401).send({ error: 'Authentication required' });
  }
  request.authUser = user;
}

export async function requireSignedInUser(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const user = extractAuthUser(request);
  if (!user) {
    return reply.status(401).send({ error: 'Please sign in to import playlists to your account' });
  }
  request.authUser = user;
}

export async function requireAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const user = extractAuthUser(request);
  if (!user) {
    return reply.status(401).send({ error: 'Administrator authentication required' });
  }
  if (user.role !== 'admin') {
    return reply.status(403).send({ error: 'Administrator privileges required' });
  }
  request.authUser = user;
}
