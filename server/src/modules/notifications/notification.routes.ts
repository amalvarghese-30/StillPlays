import type { FastifyInstance } from 'fastify';
import mongoose, { Types } from 'mongoose';
import { z } from 'zod';
import { extractAuthUser, requireAdmin, requireAuth } from '../../middleware/auth.js';
import { GuestNotificationProfile, NotificationAnalyticsEvent, NotificationRecord } from './notification.models.js';
import {
  generateContextualUserNotification,
  getNotificationAnalyticsSummary,
  getUserNotificationPreferences,
  interactWithUserNotification,
  listAndMaybeGenerateGuestNotifications,
  listUserNotifications,
  mergeGuestProfileToUser,
  registerOrGetGuestProfile,
  resetUserNotificationPreferences,
  updateUserNotificationPreferences,
} from './notification.service.js';
import {
  deleteUserPushSubscriptionById,
  getVapidPublicKey,
  listUserPushSubscriptions,
  removePushSubscription,
  savePushSubscription,
} from './push.service.js';
import type { NotificationActionType } from './notification.types.js';

const preferencesPatchSchema = z.object({
  language: z.enum(['en', 'hinglish', 'smart']).optional(),
  frequency: z.enum(['smart', 'minimal', 'balanced', 'custom']).optional(),
  pausedPromotional: z.boolean().optional(),
  channels: z
    .object({
      inApp: z.boolean().optional(),
      push: z.boolean().optional(),
    })
    .optional(),
  quietHours: z
    .object({
      enabled: z.boolean().optional(),
      startHour: z.number().int().min(0).max(23).optional(),
      endHour: z.number().int().min(0).max(23).optional(),
      timezone: z.string().min(2).max(80).optional(),
    })
    .optional(),
  categories: z
    .object({
      recommendation: z.boolean().optional(),
      new_artist_release: z.boolean().optional(),
      mood: z.boolean().optional(),
      playlist_reminder: z.boolean().optional(),
      continuation: z.boolean().optional(),
      discovery: z.boolean().optional(),
      trending: z.boolean().optional(),
      re_engagement: z.boolean().optional(),
      transactional: z.boolean().optional(),
    })
    .optional(),
});

const ACTION_VALUES = [
  'PLAY_NOW',
  'ADD_TO_QUEUE',
  'SAVE_SONG',
  'NOT_INTERESTED',
  'LISTEN_NOW',
  'VIEW_ARTIST',
  'PLAY_PLAYLIST',
  'SHUFFLE',
  'OPEN_LIBRARY',
  'CONTINUE_LISTENING',
  'OPEN_QUEUE',
  'DISMISS',
] as const;

const interactSchema = z.object({
  action: z.enum(ACTION_VALUES),
});

const pushSubscribeSchema = z.object({
  endpoint: z.string().url().max(1500),
  keys: z.object({
    p256dh: z.string().min(8).max(500),
    auth: z.string().min(8).max(200),
  }),
  guestId: z.string().min(8).max(120).optional(),
});

export async function notificationRoutes(app: FastifyInstance): Promise<void> {
  // Authenticated User Notification Routes
  app.get('/api/notifications', { preHandler: [requireAuth] }, async (request) => {
    const userId = new Types.ObjectId(request.authUser!.userId);
    const { category } = request.query as { category?: string };
    return listUserNotifications(userId, category);
  });

  app.get('/api/notifications/unread-count', { preHandler: [requireAuth] }, async (request) => {
    const userId = new Types.ObjectId(request.authUser!.userId);
    const unreadCount = await NotificationRecord.countDocuments({
      userId,
      dismissedAt: { $exists: false },
      readAt: { $exists: false },
    });
    return { unreadCount };
  });

  app.post('/api/notifications/generate', { preHandler: [requireAuth] }, async (request) => {
    const userId = new Types.ObjectId(request.authUser!.userId);
    return generateContextualUserNotification(userId);
  });

  // Used by the Android background worker when the app is closed
  app.get('/api/notifications/next-engagement', async (request) => {
    const session = extractAuthUser(request);
    if (session) {
      const userId = new Types.ObjectId(session.userId);
      const res = await generateContextualUserNotification(userId);
      if (res.generated && res.notification) {
        return { ready: true, notification: res.notification };
      }
      return { ready: false, reason: res.reason || 'cooldown' };
    }
    const { guestId } = request.query as { guestId?: string };
    const cleanGuestId =
      guestId && guestId.length >= 8 ? guestId : 'android_bg_default_guest';
    await registerOrGetGuestProfile(cleanGuestId, { language: 'hinglish' });
    const guestRes = await listAndMaybeGenerateGuestNotifications(cleanGuestId);
    const latest = guestRes.notifications.find((n) => !n.readAt && !n.dismissedAt);
    if (latest) {
      return { ready: true, notification: latest };
    }
    return { ready: false, reason: 'cooldown' };
  });

  app.get('/api/notifications/preferences', { preHandler: [requireAuth] }, async (request) => {
    const userId = new Types.ObjectId(request.authUser!.userId);
    const preferences = await getUserNotificationPreferences(userId);
    return { preferences };
  });

  app.put('/api/notifications/preferences', { preHandler: [requireAuth] }, async (request, reply) => {
    const parsed = preferencesPatchSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid notification preferences payload' });
    }
    const userId = new Types.ObjectId(request.authUser!.userId);
    const preferences = await updateUserNotificationPreferences(userId, parsed.data);
    return { preferences };
  });

  app.post('/api/notifications/preferences/reset', { preHandler: [requireAuth] }, async (request) => {
    const userId = new Types.ObjectId(request.authUser!.userId);
    const preferences = await resetUserNotificationPreferences(userId);
    return { preferences };
  });

  app.post('/api/notifications/:id/read', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return reply.status(400).send({ error: 'Invalid notification id' });
    }
    const userId = new Types.ObjectId(request.authUser!.userId);
    const updated = await NotificationRecord.findOneAndUpdate(
      { _id: id, userId },
      { $set: { readAt: new Date() } },
      { returnDocument: 'after' }
    );
    if (!updated) return reply.status(404).send({ error: 'Notification not found' });
    await NotificationAnalyticsEvent.create({
      ownerType: 'user',
      ownerId: String(userId),
      notificationId: updated._id,
      category: updated.category,
      language: updated.languageUsed,
      eventType: 'opened',
    }).catch(() => {});
    return { ok: true };
  });

  app.post('/api/notifications/:id/dismiss', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const userId = new Types.ObjectId(request.authUser!.userId);
    const updated = await interactWithUserNotification({
      userId,
      notificationId: id,
      action: 'DISMISS',
    });
    if (!updated) return reply.status(404).send({ error: 'Notification not found' });
    return { notification: updated };
  });

  app.post('/api/notifications/:id/interact', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = interactSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid action' });
    const userId = new Types.ObjectId(request.authUser!.userId);
    const updated = await interactWithUserNotification({
      userId,
      notificationId: id,
      action: parsed.data.action as NotificationActionType,
    });
    if (!updated) return reply.status(404).send({ error: 'Notification not found' });
    return { notification: updated };
  });

  app.post('/api/notifications/mark-all-read', { preHandler: [requireAuth] }, async (request) => {
    const userId = new Types.ObjectId(request.authUser!.userId);
    await NotificationRecord.updateMany(
      { userId, readAt: { $exists: false } },
      { $set: { readAt: new Date() } }
    );
    return { ok: true };
  });

  app.delete('/api/notifications/history', { preHandler: [requireAuth] }, async (request) => {
    const userId = new Types.ObjectId(request.authUser!.userId);
    await NotificationRecord.deleteMany({ userId });
    return { ok: true };
  });

  app.get('/api/notifications/analytics', { preHandler: [requireAdmin] }, async () => {
    return getNotificationAnalyticsSummary();
  });

  // Guest Notification Routes (strictly isolated by guestId)
  app.post('/api/guest/notifications/register', async (request, reply) => {
    const bodySchema = z.object({
      guestId: z.string().min(8).max(120),
      artist: z.string().max(120).optional(),
      genre: z.string().max(80).optional(),
      trackId: z.string().max(120).optional(),
      language: z.enum(['en', 'hinglish', 'smart']).optional(),
    });
    const parsed = bodySchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid guest payload' });
    const profile = await registerOrGetGuestProfile(parsed.data.guestId, parsed.data);
    return { profile };
  });

  app.get('/api/guest/notifications', async (request, reply) => {
    const { guestId } = request.query as { guestId?: string };
    if (!guestId || guestId.length < 8) {
      return reply.status(400).send({ error: 'Invalid guestId' });
    }
    return listAndMaybeGenerateGuestNotifications(guestId);
  });

  app.put('/api/guest/notifications/preferences', async (request, reply) => {
    const bodySchema = z.object({
      guestId: z.string().min(8).max(120),
      patch: preferencesPatchSchema,
    });
    const parsed = bodySchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid guest preferences' });

    const existing = await GuestNotificationProfile.findOne({ guestId: parsed.data.guestId }).lean();
    if (!existing) return reply.status(404).send({ error: 'Guest profile not found' });

    const next = await GuestNotificationProfile.findOneAndUpdate(
      { guestId: parsed.data.guestId },
      {
        $set: {
          language: parsed.data.patch.language ?? existing.language,
          frequency: parsed.data.patch.frequency ?? existing.frequency,
          pausedPromotional: parsed.data.patch.pausedPromotional ?? existing.pausedPromotional,
          channels: { ...existing.channels, ...(parsed.data.patch.channels || {}) },
          quietHours: { ...existing.quietHours, ...(parsed.data.patch.quietHours || {}) },
          categories: { ...existing.categories, ...(parsed.data.patch.categories || {}) },
        },
      },
      { returnDocument: 'after' }
    ).lean();
    return { preferences: next };
  });

  app.post('/api/guest/notifications/interact', async (request, reply) => {
    const bodySchema = z.object({
      guestId: z.string().min(8).max(120),
      notificationId: z.string(),
      action: z.enum(ACTION_VALUES),
    });
    const parsed = bodySchema.safeParse(request.body);
    if (!parsed.success || !mongoose.Types.ObjectId.isValid(parsed.data.notificationId)) {
      return reply.status(400).send({ error: 'Invalid interaction payload' });
    }
    const doc = await NotificationRecord.findOne({
      _id: parsed.data.notificationId,
      guestId: parsed.data.guestId,
    });
    if (!doc) return reply.status(404).send({ error: 'Notification not found' });

    doc.readAt = doc.readAt || new Date();
    doc.interactedAction = parsed.data.action;
    if (parsed.data.action === 'DISMISS' || parsed.data.action === 'NOT_INTERESTED') {
      doc.dismissedAt = new Date();
    }
    await doc.save();

    if (parsed.data.action === 'NOT_INTERESTED') {
      const track = doc.payload?.track as { id?: string } | undefined;
      if (track?.id) {
        await GuestNotificationProfile.updateOne(
          { guestId: parsed.data.guestId },
          { $addToSet: { notInterestedKeys: `track:${track.id}` } }
        );
      }
    }
    return { ok: true };
  });

  app.post('/api/guest/notifications/merge', { preHandler: [requireAuth] }, async (request, reply) => {
    const bodySchema = z.object({ guestId: z.string().min(8).max(120) });
    const parsed = bodySchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid guestId' });
    const userId = new Types.ObjectId(request.authUser!.userId);
    return mergeGuestProfileToUser(parsed.data.guestId, userId);
  });

  // Push Notification Routes
  app.get('/api/push/vapid-public-key', async () => {
    const publicKey = getVapidPublicKey();
    return { supported: Boolean(publicKey), publicKey };
  });

  app.post('/api/push/subscribe', async (request, reply) => {
    const parsed = pushSubscribeSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid push subscription' });

    const session = extractAuthUser(request);
    if (!session && !parsed.data.guestId) {
      return reply.status(401).send({ error: 'Authentication or guestId required' });
    }

    await savePushSubscription({
      userId: session ? new Types.ObjectId(session.userId) : undefined,
      guestId: session ? undefined : parsed.data.guestId,
      endpoint: parsed.data.endpoint,
      keys: parsed.data.keys,
      userAgent: request.headers['user-agent'] || '',
    });
    return { ok: true };
  });

  app.post('/api/push/unsubscribe', async (request, reply) => {
    const bodySchema = z.object({
      endpoint: z.string().url(),
      guestId: z.string().optional(),
    });
    const parsed = bodySchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Invalid endpoint' });

    const session = extractAuthUser(request);
    if (!session && !parsed.data.guestId) {
      return reply.status(401).send({ error: 'Authentication or guestId required' });
    }

    const removed = await removePushSubscription({
      userId: session ? new Types.ObjectId(session.userId) : undefined,
      guestId: session ? undefined : parsed.data.guestId,
      endpoint: parsed.data.endpoint,
    });
    return { ok: true, removed };
  });

  app.get('/api/push/subscriptions', { preHandler: [requireAuth] }, async (request) => {
    const userId = new Types.ObjectId(request.authUser!.userId);
    return { subscriptions: await listUserPushSubscriptions(userId) };
  });

  app.delete('/api/push/subscriptions/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return reply.status(400).send({ error: 'Invalid subscription id' });
    }
    const userId = new Types.ObjectId(request.authUser!.userId);
    const removed = await deleteUserPushSubscriptionById(userId, id);
    if (!removed) return reply.status(404).send({ error: 'Subscription not found' });
    return { ok: true };
  });
}
