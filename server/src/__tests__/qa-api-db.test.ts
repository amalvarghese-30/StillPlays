import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { buildApp } from '../app.js';
import { User } from '../models/User.js';
import { Song } from '../models/Song.js';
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

  it('enforces 401 on all private endpoints when unauthenticated (no anonymous fallback)', async () => {
    const privateEndpoints = [
      '/api/playlists',
      '/api/songs',
      '/api/preferences',
      '/api/downloads',
      '/api/playback/status',
      '/api/admin/overview',
    ];
    for (const url of privateEndpoints) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(401);
    }

    const adminDenied = await app.inject({
      method: 'GET',
      url: '/api/admin/overview',
      headers: { cookie: cookieA },
    });
    expect(adminDenied.statusCode).toBe(403);
  });

  it('validates Bearer tokens, rejects expired/tampered tokens, and clears cookie on logout', async () => {
    const validBearer = signSessionToken({ userId: userAId, username: `qa_user_a_${suffix}`, role: 'user' });
    const meOk = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: `Bearer ${validBearer}` },
    });
    expect(meOk.statusCode).toBe(200);

    const expiredToken = signSessionToken({ userId: userAId, username: `qa_user_a_${suffix}`, role: 'user' }, -60);
    const meExpired = await app.inject({
      method: 'GET',
      url: '/api/playlists',
      headers: { authorization: `Bearer ${expiredToken}` },
    });
    expect(meExpired.statusCode).toBe(401);

    const tampered = await app.inject({
      method: 'GET',
      url: '/api/playlists',
      headers: { authorization: `Bearer ${validBearer}tamper` },
    });
    expect(tampered.statusCode).toBe(401);

    const logoutRes = await app.inject({ method: 'POST', url: '/api/auth/logout' });
    expect(logoutRes.statusCode).toBe(200);
    expect(logoutRes.headers['set-cookie']).toBeTruthy();
  });

  it('enforces current-password verification on password change', async () => {
    const badPw = await app.inject({
      method: 'PUT',
      url: '/api/auth/password',
      headers: { cookie: cookieA },
      payload: { currentPassword: 'WrongCurrentPassword', newPassword: 'NewSecurePassword123!' },
    });
    expect(badPw.statusCode).toBe(400);

    const goodPw = await app.inject({
      method: 'PUT',
      url: '/api/auth/password',
      headers: { cookie: cookieA },
      payload: { currentPassword: 'QaTestPass!2026', newPassword: 'NewSecurePassword123!' },
    });
    expect(goodPw.statusCode).toBe(200);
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

  it('validates stream track IDs, supports 206 byte ranges, and blocks artwork path traversal', async () => {
    const badStream = await app.inject({
      method: 'GET',
      url: '/api/stream/invalid_id_format',
      headers: { cookie: cookieA },
    });
    expect(badStream.statusCode).toBe(400);

    const traversal = await app.inject({
      method: 'GET',
      url: '/api/artwork/..%2F..%2Fserver.env.jpg',
    });
    expect(traversal.statusCode).toBe(400);

    await fs.mkdir(env.localMusicDir, { recursive: true });
    const testFileName = `qa_range_${suffix}.mp3`;
    const testFilePath = path.join(env.localMusicDir, testFileName);
    await fs.writeFile(testFilePath, Buffer.from('0123456789ABCDEF'));
    const songDoc = await Song.create({
      provider: 'local',
      providerTrackId: `qa_range_${suffix}`,
      title: 'QA Range Track',
      artist: 'QA',
      album: 'QA',
      duration: 1,
      playbackType: 'native-audio',
      playbackAvailability: 'full',
      downloadAvailability: 'authorized',
      localFileName: testFileName,
      mimeType: 'audio/mpeg',
    });

    try {
      const openEnded = await app.inject({
        method: 'GET',
        url: `/api/stream/local:qa_range_${suffix}`,
        headers: { cookie: cookieA, range: 'bytes=4-' },
      });
      expect(openEnded.statusCode).toBe(206);
      expect(openEnded.headers['content-range']).toBe('bytes 4-15/16');
      expect(openEnded.body).toBe('456789ABCDEF');

      const suffixRange = await app.inject({
        method: 'GET',
        url: `/api/stream/local:qa_range_${suffix}`,
        headers: { cookie: cookieA, range: 'bytes=-4' },
      });
      expect(suffixRange.statusCode).toBe(206);
      expect(suffixRange.headers['content-range']).toBe('bytes 12-15/16');
      expect(suffixRange.body).toBe('CDEF');

      const outOfBounds = await app.inject({
        method: 'GET',
        url: `/api/stream/local:qa_range_${suffix}`,
        headers: { cookie: cookieA, range: 'bytes=999-' },
      });
      expect(outOfBounds.statusCode).toBe(416);
    } finally {
      await Song.deleteOne({ _id: songDoc._id });
      await fs.unlink(testFilePath).catch(() => {});
    }
  });
});
