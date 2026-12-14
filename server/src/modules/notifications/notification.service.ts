import mongoose, { type Types } from 'mongoose';
import {
  DEFAULT_CATEGORY_TOGGLES,
  DEFAULT_QUIET_HOURS,
  GuestNotificationProfile,
  NotificationAnalyticsEvent,
  NotificationPreference,
  NotificationRecord,
  type INotificationRecord,
} from './notification.models.js';
import { buildGuestCandidates, buildUserCandidates } from './notification.personalization.js';
import { canDeliverCategory } from './notification.scheduler.js';
import { renderTemplateText, resolveRenderedLanguage } from './notification.templates.js';
import { sendWebPushIfConfigured } from './push.service.js';
import type {
  NotificationActionType,
  NotificationCategory,
  NotificationFrequency,
  NotificationLanguagePref,
  NotificationPayloadData,
} from './notification.types.js';

export function formatNotificationDto(doc: INotificationRecord | Record<string, unknown>) {
  const d = doc as INotificationRecord;
  return {
    id: String(d._id),
    templateId: d.templateId,
    category: d.category,
    languageUsed: d.languageUsed,
    title: d.title,
    body: d.body,
    artwork: d.artwork || '',
    priority: d.priority,
    actions: d.actions || [],
    payload: d.payload || {},
    readAt: d.readAt || null,
    dismissedAt: d.dismissedAt || null,
    interactedAction: d.interactedAction || null,
    createdAt: d.createdAt,
    expiresAt: d.expiresAt,
  };
}

export async function getUserNotificationPreferences(userId: Types.ObjectId) {
  let doc = await NotificationPreference.findOne({ userId }).lean();
  if (!doc) {
    doc = (
      await NotificationPreference.create({
        userId,
        language: 'smart',
        frequency: 'smart',
        pausedPromotional: false,
        channels: { inApp: true, push: false },
        quietHours: { ...DEFAULT_QUIET_HOURS },
        categories: { ...DEFAULT_CATEGORY_TOGGLES },
      })
    ).toObject();
  }
  return doc;
}

export async function updateUserNotificationPreferences(
  userId: Types.ObjectId,
  patch: {
    language?: NotificationLanguagePref;
    frequency?: NotificationFrequency;
    pausedPromotional?: boolean;
    channels?: { inApp?: boolean; push?: boolean };
    quietHours?: { enabled?: boolean; startHour?: number; endHour?: number; timezone?: string };
    categories?: Partial<typeof DEFAULT_CATEGORY_TOGGLES>;
  }
) {
  const current = await getUserNotificationPreferences(userId);
  const next = {
    language: patch.language ?? current.language,
    frequency: patch.frequency ?? current.frequency,
    pausedPromotional: patch.pausedPromotional ?? current.pausedPromotional,
    channels: { ...current.channels, ...(patch.channels || {}) },
    quietHours: { ...current.quietHours, ...(patch.quietHours || {}) },
    categories: { ...current.categories, ...(patch.categories || {}), transactional: true },
  };
  return NotificationPreference.findOneAndUpdate(
    { userId },
    { $set: next },
    { upsert: true, returnDocument: 'after' }
  ).lean();
}

export async function resetUserNotificationPreferences(userId: Types.ObjectId) {
  return NotificationPreference.findOneAndUpdate(
    { userId },
    {
      $set: {
        language: 'smart',
        frequency: 'smart',
        pausedPromotional: false,
        channels: { inApp: true, push: false },
        quietHours: { ...DEFAULT_QUIET_HOURS },
        categories: { ...DEFAULT_CATEGORY_TOGGLES },
      },
    },
    { upsert: true, returnDocument: 'after' }
  ).lean();
}

export async function listUserNotifications(userId: Types.ObjectId, category?: string) {
  const filter: Record<string, unknown> = {
    userId,
    dismissedAt: { $exists: false },
  };
  if (category && category !== 'all') {
    filter.category = category;
  }
  const docs = await NotificationRecord.find(filter).sort({ createdAt: -1 }).limit(40).lean();
  const unreadCount = await NotificationRecord.countDocuments({
    userId,
    dismissedAt: { $exists: false },
    readAt: { $exists: false },
  });
  return {
    notifications: docs.map((d) => formatNotificationDto(d)),
    unreadCount,
  };
}

export async function generateContextualUserNotification(userId: Types.ObjectId) {
  const prefs = await getUserNotificationPreferences(userId);
  if (!prefs.channels.inApp && !prefs.channels.push) {
    return { generated: false, reason: 'all_channels_disabled', notification: null };
  }

  const candidates = await buildUserCandidates({
    userId,
    timezone: prefs.quietHours.timezone,
    notInterestedKeys: prefs.notInterestedKeys || [],
  });

  for (const cand of candidates) {
    const check = await canDeliverCategory({
      ownerFilter: { userId },
      category: cand.template.category,
      dedupKey: cand.dedupKey,
      maxPerDay: cand.template.maxPerDay,
      maxPerWeek: cand.template.maxPerWeek,
      cooldownHours: cand.template.cooldownHours,
      pausedPromotional: prefs.pausedPromotional,
      categories: prefs.categories,
      quietHours: prefs.quietHours,
      frequency: prefs.frequency,
    });

    if (!check.allowed) continue;

    const lang = resolveRenderedLanguage(prefs.language, cand.template.category);
    const title = renderTemplateText(cand.template.title[lang], cand.vars);
    const body = renderTemplateText(cand.template.body[lang], cand.vars);
    const actions = cand.template.actions.map((a) => ({
      type: a.type,
      label: lang === 'hinglish' ? a.labelHinglish : a.labelEn,
    }));

    const created = await NotificationRecord.create({
      userId,
      templateId: cand.template.id,
      category: cand.template.category,
      languageUsed: lang,
      title,
      body,
      artwork: cand.artwork,
      priority: cand.template.priority,
      dedupKey: cand.dedupKey,
      actions,
      payload: cand.payload,
      expiresAt: new Date(Date.now() + cand.template.expiryHours * 60 * 60 * 1000),
    });

    await NotificationAnalyticsEvent.create({
      ownerType: 'user',
      ownerId: String(userId),
      notificationId: created._id,
      category: cand.template.category,
      language: lang,
      eventType: 'generated',
    }).catch(() => {});

    if (prefs.channels.push) {
      const pushRes = await sendWebPushIfConfigured({
        ownerFilter: { userId },
        title,
        body,
        artwork: cand.artwork,
        url: cand.payload.route || '/',
        category: cand.template.category,
        language: lang,
      });
      if (pushRes.delivered > 0) {
        await NotificationAnalyticsEvent.create({
          ownerType: 'user',
          ownerId: String(userId),
          notificationId: created._id,
          category: cand.template.category,
          language: lang,
          eventType: 'delivered',
        }).catch(() => {});
      }
    }

    return {
      generated: true,
      notification: formatNotificationDto(created),
    };
  }

  return { generated: false, reason: 'frequency_or_quiet_hours', notification: null };
}

export async function createTransactionalNotification(params: {
  userId: Types.ObjectId;
  title: string;
  body: string;
  artwork?: string;
  payload?: NotificationPayloadData;
}) {
  const prefs = await getUserNotificationPreferences(params.userId);
  if (prefs.categories.transactional === false) return null;

  const doc = await NotificationRecord.create({
    userId: params.userId,
    templateId: 'transactional_event',
    category: 'transactional',
    languageUsed: 'en',
    title: params.title,
    body: params.body,
    artwork: params.artwork || '',
    priority: 1,
    dedupKey: '',
    actions: [{ type: 'DISMISS', label: 'Dismiss' }],
    payload: params.payload || {},
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });
  return formatNotificationDto(doc);
}

export async function interactWithUserNotification(params: {
  userId: Types.ObjectId;
  notificationId: string;
  action: NotificationActionType;
}) {
  if (!mongoose.Types.ObjectId.isValid(params.notificationId)) return null;
  const doc = await NotificationRecord.findOne({
    _id: params.notificationId,
    userId: params.userId,
  });
  if (!doc) return null;

  doc.readAt = doc.readAt || new Date();
  doc.interactedAction = params.action;
  if (params.action === 'DISMISS' || params.action === 'NOT_INTERESTED') {
    doc.dismissedAt = new Date();
  }
  await doc.save();

  if (params.action === 'NOT_INTERESTED') {
    const keysToBlock: string[] = [];
    const track = doc.payload?.track as { id?: string; artist?: string } | undefined;
    if (track?.id) keysToBlock.push(`track:${track.id}`);
    if (doc.payload?.artistName) {
      keysToBlock.push(`artist:${doc.payload.artistName.toLowerCase()}`);
    } else if (track?.artist) {
      keysToBlock.push(`artist:${track.artist.split(',')[0].trim().toLowerCase()}`);
    }
    if (keysToBlock.length > 0) {
      await NotificationPreference.updateOne(
        { userId: params.userId },
        { $addToSet: { notInterestedKeys: { $each: keysToBlock } } }
      );
    }
  }

  await NotificationAnalyticsEvent.create({
    ownerType: 'user',
    ownerId: String(params.userId),
    notificationId: doc._id,
    category: doc.category,
    language: doc.languageUsed,
    eventType:
      params.action === 'DISMISS'
        ? 'dismissed'
        : params.action === 'NOT_INTERESTED'
          ? 'not_interested'
          : 'action',
    action: params.action,
  }).catch(() => {});

  return formatNotificationDto(doc);
}

// Guest Notification Service
export async function registerOrGetGuestProfile(
  guestId: string,
  signals?: { artist?: string; genre?: string; trackId?: string; language?: NotificationLanguagePref }
) {
  let guest = await GuestNotificationProfile.findOne({ guestId });
  if (!guest) {
    guest = await GuestNotificationProfile.create({
      guestId,
      language: signals?.language || 'smart',
      recentArtists: signals?.artist ? [signals.artist] : [],
      recentGenres: signals?.genre ? [signals.genre] : [],
      recentTrackIds: signals?.trackId ? [signals.trackId] : [],
    });
  } else {
    guest.lastActiveAt = new Date();
    guest.expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    if (signals?.artist && !guest.recentArtists.includes(signals.artist)) {
      guest.recentArtists = [signals.artist, ...guest.recentArtists].slice(0, 15);
    }
    if (signals?.genre && !guest.recentGenres.includes(signals.genre)) {
      guest.recentGenres = [signals.genre, ...guest.recentGenres].slice(0, 15);
    }
    if (signals?.trackId && !guest.recentTrackIds.includes(signals.trackId)) {
      guest.recentTrackIds = [signals.trackId, ...guest.recentTrackIds].slice(0, 30);
    }
    await guest.save();
  }
  return guest.toObject();
}

export async function listAndMaybeGenerateGuestNotifications(guestId: string) {
  const guest = await GuestNotificationProfile.findOne({ guestId });
  if (!guest) {
    return { notifications: [], unreadCount: 0, preferences: null };
  }

  const existingCount = await NotificationRecord.countDocuments({
    guestId,
    dismissedAt: { $exists: false },
  });

  if (existingCount === 0 && guest.channels.inApp) {
    const candidates = await buildGuestCandidates(guest);
    for (const cand of candidates) {
      const check = await canDeliverCategory({
        ownerFilter: { guestId },
        category: cand.template.category,
        dedupKey: cand.dedupKey,
        maxPerDay: cand.template.maxPerDay,
        maxPerWeek: cand.template.maxPerWeek,
        cooldownHours: cand.template.cooldownHours,
        pausedPromotional: guest.pausedPromotional,
        categories: guest.categories,
        quietHours: guest.quietHours,
        frequency: guest.frequency,
      });
      if (!check.allowed) continue;
      const lang = resolveRenderedLanguage(guest.language, cand.template.category);
      const created = await NotificationRecord.create({
        guestId,
        templateId: cand.template.id,
        category: cand.template.category,
        languageUsed: lang,
        title: renderTemplateText(cand.template.title[lang], cand.vars),
        body: renderTemplateText(cand.template.body[lang], cand.vars),
        artwork: cand.artwork,
        priority: cand.template.priority,
        dedupKey: cand.dedupKey,
        actions: cand.template.actions.map((a) => ({
          type: a.type,
          label: lang === 'hinglish' ? a.labelHinglish : a.labelEn,
        })),
        payload: cand.payload,
        expiresAt: new Date(Date.now() + cand.template.expiryHours * 60 * 60 * 1000),
      });
      await NotificationAnalyticsEvent.create({
        ownerType: 'guest',
        ownerId: guestId,
        notificationId: created._id,
        category: cand.template.category,
        language: lang,
        eventType: 'generated',
      }).catch(() => {});
      break;
    }
  }

  const docs = await NotificationRecord.find({
    guestId,
    dismissedAt: { $exists: false },
  })
    .sort({ createdAt: -1 })
    .limit(25)
    .lean();

  const unreadCount = await NotificationRecord.countDocuments({
    guestId,
    dismissedAt: { $exists: false },
    readAt: { $exists: false },
  });

  return {
    notifications: docs.map((d) => formatNotificationDto(d)),
    unreadCount,
    preferences: guest.toObject(),
  };
}

export async function mergeGuestProfileToUser(guestId: string, userId: Types.ObjectId) {
  const guest = await GuestNotificationProfile.findOne({ guestId }).lean();
  if (!guest) return { merged: false };

  await NotificationPreference.findOneAndUpdate(
    { userId },
    {
      $set: {
        language: guest.language,
        frequency: guest.frequency,
        quietHours: guest.quietHours,
      },
      $addToSet: {
        notInterestedKeys: { $each: guest.notInterestedKeys || [] },
      },
    },
    { upsert: true }
  );

  await GuestNotificationProfile.deleteOne({ guestId });
  return { merged: true };
}

export async function getNotificationAnalyticsSummary() {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [byEvent, byCategory, byLanguage] = await Promise.all([
    NotificationAnalyticsEvent.aggregate([
      { $match: { createdAt: { $gte: thirtyDaysAgo } } },
      { $group: { _id: '$eventType', count: { $sum: 1 } } },
    ]),
    NotificationAnalyticsEvent.aggregate([
      { $match: { createdAt: { $gte: thirtyDaysAgo } } },
      { $group: { _id: { category: '$category', eventType: '$eventType' }, count: { $sum: 1 } } },
    ]),
    NotificationAnalyticsEvent.aggregate([
      { $match: { createdAt: { $gte: thirtyDaysAgo } } },
      { $group: { _id: { language: '$language', eventType: '$eventType' }, count: { $sum: 1 } } },
    ]),
  ]);

  const counts: Record<string, number> = {};
  for (const row of byEvent) {
    counts[String(row._id)] = Number(row.count);
  }

  return {
    windowDays: 30,
    totals: {
      generated: counts.generated || 0,
      delivered: counts.delivered || 0,
      failed: counts.failed || 0,
      opened: counts.opened || 0,
      actionClicks: counts.action || 0,
      dismissed: counts.dismissed || 0,
      notInterested: counts.not_interested || 0,
      pushOptIns: counts.push_opt_in || 0,
      pushOptOuts: counts.push_opt_out || 0,
    },
    byCategory,
    byLanguage,
  };
}
