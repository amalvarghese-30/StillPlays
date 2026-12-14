import type { Types } from 'mongoose';
import {
  NotificationRecord,
  type ICategoryToggles,
  type IQuietHours,
} from './notification.models.js';
import type { NotificationCategory, NotificationFrequency } from './notification.types.js';

export function getLocalHourForTimezone(timezone: string, now = new Date()): number {
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      hour12: false,
      timeZone: timezone || 'Asia/Kolkata',
    });
    const hour = Number(fmt.format(now));
    return Number.isFinite(hour) ? hour % 24 : now.getUTCHours();
  } catch {
    return now.getUTCHours();
  }
}

export function isWithinQuietHours(quietHours: IQuietHours, now = new Date()): boolean {
  if (!quietHours.enabled) return false;
  const currentHour = getLocalHourForTimezone(quietHours.timezone, now);
  const { startHour, endHour } = quietHours;
  if (startHour === endHour) return false;
  if (startHour < endHour) {
    return currentHour >= startHour && currentHour < endHour;
  }
  // Overnight quiet window (e.g., 23:00 -> 07:00)
  return currentHour >= startHour || currentHour < endHour;
}

export function getFrequencyMultiplier(frequency: NotificationFrequency): number {
  switch (frequency) {
    case 'minimal':
      return 0.5;
    case 'balanced':
      return 1;
    case 'custom':
    case 'smart':
    default:
      return 1;
  }
}

export async function canDeliverCategory(params: {
  ownerFilter: { userId: Types.ObjectId } | { guestId: string };
  category: NotificationCategory;
  dedupKey: string;
  maxPerDay: number;
  maxPerWeek: number;
  cooldownHours: number;
  pausedPromotional: boolean;
  categories: ICategoryToggles;
  quietHours: IQuietHours;
  frequency: NotificationFrequency;
}): Promise<{ allowed: boolean; reason?: string }> {
  const {
    ownerFilter,
    category,
    dedupKey,
    maxPerDay,
    maxPerWeek,
    cooldownHours,
    pausedPromotional,
    categories,
    quietHours,
    frequency,
  } = params;

  if (category === 'transactional') {
    return { allowed: categories.transactional !== false };
  }

  if (pausedPromotional) {
    return { allowed: false, reason: 'promotional_paused' };
  }

  if (categories[category] === false) {
    return { allowed: false, reason: 'category_disabled' };
  }

  if (isWithinQuietHours(quietHours)) {
    return { allowed: false, reason: 'quiet_hours' };
  }

  const now = Date.now();
  const dayAgo = new Date(now - 24 * 60 * 60 * 1000);
  const weekAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);
  const cooldownAgo = new Date(now - cooldownHours * 60 * 60 * 1000);

  // Global promotional cap: never send multiple promotional notifications within 3 hours
  const recentPromo = await NotificationRecord.findOne({
    ...ownerFilter,
    category: { $ne: 'transactional' },
    createdAt: { $gte: new Date(now - 3 * 60 * 60 * 1000) },
  }).lean();
  if (recentPromo) {
    return { allowed: false, reason: 'global_cooldown' };
  }

  // Duplicate suppression
  if (dedupKey) {
    const dup = await NotificationRecord.findOne({
      ...ownerFilter,
      dedupKey,
      createdAt: { $gte: cooldownAgo },
    }).lean();
    if (dup) {
      return { allowed: false, reason: 'duplicate_suppressed' };
    }
  }

  const mult = getFrequencyMultiplier(frequency);
  const effectiveDayCap = Math.max(1, Math.floor(maxPerDay * mult));
  const effectiveWeekCap = Math.max(1, Math.floor(maxPerWeek * mult));

  const [dayCount, weekCount] = await Promise.all([
    NotificationRecord.countDocuments({
      ...ownerFilter,
      category,
      createdAt: { $gte: dayAgo },
    }),
    NotificationRecord.countDocuments({
      ...ownerFilter,
      category,
      createdAt: { $gte: weekAgo },
    }),
  ]);

  if (dayCount >= effectiveDayCap) {
    return { allowed: false, reason: 'daily_cap_reached' };
  }
  if (weekCount >= effectiveWeekCap) {
    return { allowed: false, reason: 'weekly_cap_reached' };
  }

  return { allowed: true };
}
