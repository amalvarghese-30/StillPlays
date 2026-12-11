import type { FastifyReply, FastifyRequest } from 'fastify';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { verifySessionToken, type SessionPayload } from '../services/AuthService.js';

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: SessionPayload;
  }
}

let cachedWorkspaceUser: SessionPayload | null = null;

async function getWorkspaceUser(): Promise<SessionPayload | null> {
  if (cachedWorkspaceUser) return cachedWorkspaceUser;
  const user = await User.findOne().sort({ createdAt: 1 }).lean();
  if (!user) return null;
  const now = Math.floor(Date.now() / 1000);
  cachedWorkspaceUser = {
    userId: String(user._id),
    username: user.username,
    role: 'user',
    iat: now,
    exp: now + 60 * 60 * 24 * 365,
  };
  return cachedWorkspaceUser;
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
 * Allows direct frictionless access to StillWorks Play without a blocking login screen.
 * Uses the signed session cookie when present, or falls back to the primary workspace profile.
 */
export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const user = extractAuthUser(request) || (await getWorkspaceUser());
  if (!user) {
    return reply.status(503).send({ error: 'Workspace profile not initialized' });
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
