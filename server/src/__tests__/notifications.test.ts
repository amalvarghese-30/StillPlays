import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import { connectDatabase } from '../config/db.js';
import { signSessionToken } from '../services/AuthService.js';
import { User } from '../models/User.js';
import { NotificationRecord } from '../modules/notifications/notification.models.js';
import { isWithinQuietHours } from '../modules/notifications/notification.scheduler.js';
import {
  renderTemplateText,
  resolveRenderedLanguage,
} from '../modules/notifications/notification.templates.js';

describe('Personalized Smart Notification Engine', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let userAToken = '';
  let userBToken = '';
  let userAId = '';

  beforeAll(async () => {
    await connectDatabase();
    app = await buildApp();
    await app.ready();

    const ts = Date.now();
    const uA = await User.create({
      username: `notif_a_${ts}`,
      email: `notif_a_${ts}@stillworks.test`,
      displayName: 'Notif User A',
      passwordHash: 'hash_not_used',
      role: 'user',
    });
    const uB = await User.create({
      username: `notif_b_${ts}`,
      email: `notif_b_${ts}@stillworks.test`,
      displayName: 'Notif User B',
      passwordHash: 'hash_not_used',
      role: 'user',
    });
    userAId = String(uA._id);
    userAToken = signSessionToken({ userId: userAId, username: uA.username, role: 'user' });
    userBToken = signSessionToken({ userId: String(uB._id), username: uB.username, role: 'user' });
  });

  afterAll(async () => {
    if (userAId) await NotificationRecord.deleteMany({ userId: userAId });
    await User.deleteMany({ username: /^notif_[ab]_/ });
    if (app) await app.close();
  });

  it('requires auth for private notification endpoints and admin for analytics', async () => {
    const unauth = await app.inject({ method: 'GET', url: '/api/notifications' });
    expect(unauth.statusCode).toBe(401);

    const nonAdminAnalytics = await app.inject({
      method: 'GET',
      url: '/api/notifications/analytics',
      headers: { authorization: `Bearer ${userAToken}` },
    });
    expect(nonAdminAnalytics.statusCode).toBe(403);
  });

  it('supports guest registration and isolated guest preferences', async () => {
    const guestId = `guest_test_${Date.now()}`;
    const reg = await app.inject({
      method: 'POST',
      url: '/api/guest/notifications/register',
      payload: { guestId, artist: 'Arijit Singh', language: 'hinglish' },
    });
    expect(reg.statusCode).toBe(200);
    expect(reg.json().profile.guestId).toBe(guestId);

    const pref = await app.inject({
      method: 'PUT',
      url: '/api/guest/notifications/preferences',
      payload: { guestId, patch: { language: 'en', pausedPromotional: false } },
    });
    expect(pref.statusCode).toBe(200);
    expect(pref.json().preferences.language).toBe('en');
  });

  it('isolates notifications between users', async () => {
    const doc = await NotificationRecord.create({
      userId: userAId,
      templateId: 'rec_taste_match',
      category: 'recommendation',
      languageUsed: 'en',
      title: 'Private Pick',
      body: 'Only for User A',
      actions: [{ type: 'PLAY_NOW', label: 'Play Now' }],
      payload: {},
    });

    const userBRead = await app.inject({
      method: 'POST',
      url: `/api/notifications/${String(doc._id)}/read`,
      headers: { authorization: `Bearer ${userBToken}` },
    });
    expect(userBRead.statusCode).toBe(404);
  });

  it('renders English & Hinglish templates cleanly and enforces quiet hours', () => {
    const rendered = renderTemplateText('{{artist}} ka naya gaana "{{track}}" suno!', {
      artist: 'Arijit Singh',
      track: 'Kesariya',
    });
    expect(rendered).toBe('Arijit Singh ka naya gaana "Kesariya" suno!');
    expect(rendered).not.toContain('{{');
    expect(resolveRenderedLanguage('hinglish', 'mood')).toBe('hinglish');
    expect(resolveRenderedLanguage('en', 'mood')).toBe('en');

    const overnight = isWithinQuietHours(
      { enabled: true, startHour: 23, endHour: 7, timezone: 'UTC' },
      new Date('2026-12-14T02:00:00Z')
    );
    expect(overnight).toBe(true);
  });
});
