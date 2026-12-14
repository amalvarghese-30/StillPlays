import type { Types } from 'mongoose';
import {
  NotificationAnalyticsEvent,
  PushSubscriptionModel,
} from './notification.models.js';
import type { NotificationCategory, NotificationRenderedLanguage } from './notification.types.js';

export function getVapidPublicKey(): string | null {
  const key = (process.env.VAPID_PUBLIC_KEY || '').trim();
  return key || null;
}

export function isWebPushConfigured(): boolean {
  return Boolean(
    (process.env.VAPID_PUBLIC_KEY || '').trim() &&
      (process.env.VAPID_PRIVATE_KEY || '').trim()
  );
}

export async function savePushSubscription(params: {
  userId?: Types.ObjectId;
  guestId?: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  userAgent?: string;
}) {
  const update: Record<string, unknown> = {
    keys: params.keys,
    userAgent: params.userAgent || '',
    failureCount: 0,
  };
  if (params.userId) {
    update.userId = params.userId;
    update.guestId = undefined;
  } else if (params.guestId) {
    update.guestId = params.guestId;
  }

  const doc = await PushSubscriptionModel.findOneAndUpdate(
    { endpoint: params.endpoint },
    { $set: update },
    { upsert: true, returnDocument: 'after' }
  ).lean();

  await NotificationAnalyticsEvent.create({
    ownerType: params.userId ? 'user' : 'guest',
    ownerId: params.userId ? String(params.userId) : params.guestId || 'unknown',
    category: 'transactional',
    language: 'en',
    eventType: 'push_opt_in',
  }).catch(() => {});

  return doc;
}

export async function removePushSubscription(params: {
  userId?: Types.ObjectId;
  guestId?: string;
  endpoint: string;
}) {
  const filter: Record<string, unknown> = { endpoint: params.endpoint };
  if (params.userId) filter.userId = params.userId;
  else if (params.guestId) filter.guestId = params.guestId;

  const deleted = await PushSubscriptionModel.findOneAndDelete(filter).lean();
  if (deleted) {
    await NotificationAnalyticsEvent.create({
      ownerType: params.userId ? 'user' : 'guest',
      ownerId: params.userId ? String(params.userId) : params.guestId || 'unknown',
      category: 'transactional',
      language: 'en',
      eventType: 'push_opt_out',
    }).catch(() => {});
  }
  return Boolean(deleted);
}

export async function listUserPushSubscriptions(userId: Types.ObjectId) {
  const list = await PushSubscriptionModel.find({ userId }).sort({ updatedAt: -1 }).lean();
  return list.map((s) => ({
    id: String(s._id),
    endpoint: s.endpoint,
    userAgent: s.userAgent,
    lastSuccessAt: s.lastSuccessAt,
    createdAt: s.createdAt,
  }));
}

export async function deleteUserPushSubscriptionById(userId: Types.ObjectId, id: string) {
  const res = await PushSubscriptionModel.findOneAndDelete({ _id: id, userId });
  return Boolean(res);
}

export async function sendWebPushIfConfigured(params: {
  ownerFilter: { userId: Types.ObjectId } | { guestId: string };
  title: string;
  body: string;
  artwork?: string;
  url?: string;
  category: NotificationCategory;
  language: NotificationRenderedLanguage;
}): Promise<{ attempted: number; delivered: number }> {
  if (!isWebPushConfigured()) return { attempted: 0, delivered: 0 };

  const subs = await PushSubscriptionModel.find(params.ownerFilter).lean();
  if (subs.length === 0) return { attempted: 0, delivered: 0 };

  // Dynamic optional import of web-push if installed in node_modules
  let webpush: {
    setVapidDetails: (subject: string, pub: string, priv: string) => void;
    sendNotification: (sub: unknown, payload: string) => Promise<unknown>;
  } | null = null;
  try {
    // @ts-expect-error optional peer dependency when VAPID keys are configured
    webpush = (await import('web-push')).default;
  } catch {
    return { attempted: 0, delivered: 0 };
  }
  if (!webpush) return { attempted: 0, delivered: 0 };

  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:support@stillworks.in',
    process.env.VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );

  let delivered = 0;
  const payload = JSON.stringify({
    title: params.title,
    body: params.body,
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-192x192.png',
    image: params.artwork || undefined,
    data: { url: params.url || '/' },
  });

  for (const sub of subs) {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, payload);
      delivered++;
      await PushSubscriptionModel.updateOne(
        { _id: sub._id },
        { $set: { lastSuccessAt: new Date(), failureCount: 0 } }
      );
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await PushSubscriptionModel.deleteOne({ _id: sub._id });
      } else {
        await PushSubscriptionModel.updateOne(
          { _id: sub._id },
          { $inc: { failureCount: 1 } }
        );
      }
    }
  }

  return { attempted: subs.length, delivered };
}
