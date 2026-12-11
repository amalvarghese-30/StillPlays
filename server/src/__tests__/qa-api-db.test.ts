import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { buildApp } from '../app.js';
import { User } from '../models/User.js';
import { Playlist } from '../models/Playlist.js';
import { UserPreferences } from '../models/UserPreferences.js';
import { SearchHistory } from '../models/SearchHistory.js';
import { signSessionToken, hashPassword } from '../services/AuthService.js';

describe('QA Phase 6 & 7: API, Auth, Security & MongoDB Integrity', () => {
  let app: FastifyInstance;
  let userAId = '';
  let userBId = '';
  let cookieA = '';
  let cookieB = '';
  const suffix = Date.now();

  beforeAll(async () => {
    await connectDatabase();
    app = await buildApp();

    const pwHash = await hashPassword('QaTestPass!2026');
    const userA = await User.create({
      username: `qa_user_a_${suffix}`,
      email: `qa_a_${suffix}@stillworks.test`,
      passwordHash: pwHash,
      role: 'user',
      displayName: 'QA User A',
    });
    const userB = await User.create({
      username: `qa_user_b_${suffix}`,
      email: `qa_b_${suffix}@stillworks.test`,
      passwordHash: pwHash,
      role: 'user',
      displayName: 'QA User B',
    });

    userAId = String(userA._id);
    userBId = String(userB._id);

    const tokenA = signSessionToken({
      userId: userAId,
      username: userA.username,
      role: 'user',
    });
    const tokenB = signSessionToken({
      userId: userBId,
      username: userB.username,
      role: 'user',
    });
    cookieA = `${env.cookieName}=${tokenA}`;
    cookieB = `${env.cookieName}=${tokenB}`;
  });

  afterAll(async () => {
    await Playlist.deleteMany({ userId: { $in: [userAId, userBId] } });
    await UserPreferences.deleteMany({ userId: { $in: [userAId, userBId] } });
    await SearchHistory.deleteMany({ userId: { $in: [userAId, userBId] } });
    await User.deleteMany({ _id: { $in: [userAId, userBId] } });
    await app.close();
    await disconnectDatabase();
  });

  it('serves health check and security headers', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe('ok');
    expect(body.database.connected).toBe(true);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeTruthy();
  });

  it('enforces 401 on strict signed-in/admin endpoints and 403 on admin endpoints for standard users', async () => {
    const unauthPlayback = await app.inject({ method: 'GET', url: '/api/playback/status' });
    expect(unauthPlayback.statusCode).toBe(401);

    const unauthAdmin = await app.inject({ method: 'GET', url: '/api/admin/overview' });
    expect(unauthAdmin.statusCode).toBe(401);

    const adminDenied = await app.inject({
      method: 'GET',
      url: '/api/admin/overview',
      headers: { cookie: cookieA },
    });
    expect(adminDenied.statusCode).toBe(403);
  });

  it('rejects invalid login credentials with 401', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: `qa_user_a_${suffix}`, password: 'WrongPassword!' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('enforces playlist CRUD persistence and strict user data isolation', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/playlists',
      headers: { cookie: cookieA },
      payload: { name: 'QA Isolation Mix', description: 'Test playlist' },
    });
    expect(createRes.statusCode).toBe(200);
    const playlistId = createRes.json().playlist.id;

    // User B must NOT be able to read or delete User A's playlist
    const readB = await app.inject({
      method: 'GET',
      url: `/api/playlists/${playlistId}`,
      headers: { cookie: cookieB },
    });
    expect([403, 404]).toContain(readB.statusCode);

    const delB = await app.inject({
      method: 'DELETE',
      url: `/api/playlists/${playlistId}`,
      headers: { cookie: cookieB },
    });
    expect([403, 404]).toContain(delB.statusCode);

    // User A can update and delete
    const putA = await app.inject({
      method: 'PUT',
      url: `/api/playlists/${playlistId}`,
      headers: { cookie: cookieA },
      payload: { name: 'QA Renamed Mix' },
    });
    expect(putA.statusCode).toBe(200);
    expect(putA.json().playlist.name).toBe('QA Renamed Mix');

    const delA = await app.inject({
      method: 'DELETE',
      url: `/api/playlists/${playlistId}`,
      headers: { cookie: cookieA },
    });
    expect(delA.statusCode).toBe(200);
  });

  it('persists preferences and supports individual search history deletion', async () => {
    const prefRes = await app.inject({
      method: 'PUT',
      url: '/api/preferences',
      headers: { cookie: cookieA },
      payload: { theme: 'dark', reducedMotion: true },
    });
    expect(prefRes.statusCode).toBe(200);

    const getPref = await app.inject({
      method: 'GET',
      url: '/api/preferences',
      headers: { cookie: cookieA },
    });
    expect(getPref.statusCode).toBe(200);
    expect(getPref.json().preferences.reducedMotion).toBe(true);

    const hist = await SearchHistory.create({ userId: userAId, query: 'qa-test-query' });
    const delHist = await app.inject({
      method: 'DELETE',
      url: `/api/search/history/${String(hist._id)}`,
      headers: { cookie: cookieA },
    });
    expect(delHist.statusCode).toBe(200);
    const remaining = await SearchHistory.findById(hist._id);
    expect(remaining).toBeNull();
  });

  it('validates stream track IDs and rejects malformed IDs with 400', async () => {
    const badStream = await app.inject({
      method: 'GET',
      url: '/api/stream/invalid_id_format',
      headers: { cookie: cookieA },
    });
    expect(badStream.statusCode).toBe(400);
  });
});
