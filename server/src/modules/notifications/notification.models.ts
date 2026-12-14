import mongoose, { Schema, Document, Types } from 'mongoose';
import type {
  NotificationActionType,
  NotificationCategory,
  NotificationFrequency,
  NotificationLanguagePref,
  NotificationPayloadData,
  NotificationRenderedLanguage,
} from './notification.types.js';

export interface ICategoryToggles {
  recommendation: boolean;
  new_artist_release: boolean;
  mood: boolean;
  playlist_reminder: boolean;
  continuation: boolean;
  discovery: boolean;
  trending: boolean;
  re_engagement: boolean;
  transactional: boolean;
}

export interface IQuietHours {
  enabled: boolean;
  startHour: number; // 0-23
  endHour: number; // 0-23
  timezone: string;
}

export const DEFAULT_CATEGORY_TOGGLES: ICategoryToggles = {
  recommendation: true,
  new_artist_release: true,
  mood: true,
  playlist_reminder: true,
  continuation: true,
  discovery: true,
  trending: true,
  re_engagement: true,
  transactional: true,
};

export const DEFAULT_QUIET_HOURS: IQuietHours = {
  enabled: false,
  startHour: 23,
  endHour: 7,
  timezone: 'Asia/Kolkata',
};

const CategoryTogglesSchema = new Schema<ICategoryToggles>(
  {
    recommendation: { type: Boolean, default: true },
    new_artist_release: { type: Boolean, default: true },
    mood: { type: Boolean, default: true },
    playlist_reminder: { type: Boolean, default: true },
    continuation: { type: Boolean, default: true },
    discovery: { type: Boolean, default: true },
    trending: { type: Boolean, default: true },
    re_engagement: { type: Boolean, default: true },
    transactional: { type: Boolean, default: true },
  },
  { _id: false }
);

const QuietHoursSchema = new Schema<IQuietHours>(
  {
    enabled: { type: Boolean, default: false },
    startHour: { type: Number, default: 23, min: 0, max: 23 },
    endHour: { type: Number, default: 7, min: 0, max: 23 },
    timezone: { type: String, default: 'Asia/Kolkata' },
  },
  { _id: false }
);

export interface INotificationPreference extends Document {
  userId: Types.ObjectId;
  language: NotificationLanguagePref;
  frequency: NotificationFrequency;
  pausedPromotional: boolean;
  channels: {
    inApp: boolean;
    push: boolean;
  };
  quietHours: IQuietHours;
  categories: ICategoryToggles;
  notInterestedKeys: string[];
  updatedAt: Date;
}

const NotificationPreferenceSchema = new Schema<INotificationPreference>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    language: { type: String, enum: ['en', 'hinglish', 'smart'], default: 'smart' },
    frequency: { type: String, enum: ['smart', 'minimal', 'balanced', 'custom'], default: 'smart' },
    pausedPromotional: { type: Boolean, default: false },
    channels: {
      inApp: { type: Boolean, default: true },
      push: { type: Boolean, default: false },
    },
    quietHours: { type: QuietHoursSchema, default: () => ({ ...DEFAULT_QUIET_HOURS }) },
    categories: { type: CategoryTogglesSchema, default: () => ({ ...DEFAULT_CATEGORY_TOGGLES }) },
    notInterestedKeys: { type: [String], default: [] },
  },
  { timestamps: true }
);

export const NotificationPreference = mongoose.model<INotificationPreference>(
  'NotificationPreference',
  NotificationPreferenceSchema
);

export interface IGuestNotificationProfile extends Document {
  guestId: string;
  language: NotificationLanguagePref;
  frequency: NotificationFrequency;
  pausedPromotional: boolean;
  channels: {
    inApp: boolean;
    push: boolean;
  };
  quietHours: IQuietHours;
  categories: ICategoryToggles;
  recentArtists: string[];
  recentGenres: string[];
  recentTrackIds: string[];
  notInterestedKeys: string[];
  lastActiveAt: Date;
  expiresAt: Date;
}

const GuestNotificationProfileSchema = new Schema<IGuestNotificationProfile>(
  {
    guestId: { type: String, required: true, unique: true, index: true },
    language: { type: String, enum: ['en', 'hinglish', 'smart'], default: 'smart' },
    frequency: { type: String, enum: ['smart', 'minimal', 'balanced', 'custom'], default: 'smart' },
    pausedPromotional: { type: Boolean, default: false },
    channels: {
      inApp: { type: Boolean, default: true },
      push: { type: Boolean, default: false },
    },
    quietHours: { type: QuietHoursSchema, default: () => ({ ...DEFAULT_QUIET_HOURS }) },
    categories: { type: CategoryTogglesSchema, default: () => ({ ...DEFAULT_CATEGORY_TOGGLES }) },
    recentArtists: { type: [String], default: [] },
    recentGenres: { type: [String], default: [] },
    recentTrackIds: { type: [String], default: [] },
    notInterestedKeys: { type: [String], default: [] },
    lastActiveAt: { type: Date, default: Date.now },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      index: { expires: 0 },
    },
  },
  { timestamps: true }
);

export const GuestNotificationProfile = mongoose.model<IGuestNotificationProfile>(
  'GuestNotificationProfile',
  GuestNotificationProfileSchema
);

export interface IPushSubscriptionDoc extends Document {
  userId?: Types.ObjectId;
  guestId?: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent: string;
  failureCount: number;
  lastSuccessAt?: Date;
  createdAt: Date;
}

const PushSubscriptionSchema = new Schema<IPushSubscriptionDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    guestId: { type: String, index: true },
    endpoint: { type: String, required: true, unique: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    userAgent: { type: String, default: '' },
    failureCount: { type: Number, default: 0 },
    lastSuccessAt: { type: Date },
  },
  { timestamps: true }
);

export const PushSubscriptionModel = mongoose.model<IPushSubscriptionDoc>(
  'PushSubscription',
  PushSubscriptionSchema
);

export interface INotificationRecord extends Document {
  userId?: Types.ObjectId;
  guestId?: string;
  templateId: string;
  category: NotificationCategory;
  languageUsed: NotificationRenderedLanguage;
  title: string;
  body: string;
  artwork: string;
  priority: number;
  dedupKey: string;
  actions: Array<{ type: NotificationActionType; label: string }>;
  payload: NotificationPayloadData;
  readAt?: Date;
  dismissedAt?: Date;
  interactedAction?: NotificationActionType;
  expiresAt: Date;
  createdAt: Date;
}

const NotificationRecordSchema = new Schema<INotificationRecord>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    guestId: { type: String, index: true },
    templateId: { type: String, required: true },
    category: {
      type: String,
      enum: [
        'recommendation',
        'new_artist_release',
        'mood',
        'playlist_reminder',
        'continuation',
        'discovery',
        'trending',
        're_engagement',
        'transactional',
      ],
      required: true,
      index: true,
    },
    languageUsed: { type: String, enum: ['en', 'hinglish'], required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    artwork: { type: String, default: '' },
    priority: { type: Number, default: 5 },
    dedupKey: { type: String, default: '' },
    actions: {
      type: [
        {
          type: { type: String, required: true },
          label: { type: String, required: true },
        },
      ],
      default: [],
    },
    payload: { type: Schema.Types.Mixed, default: {} },
    readAt: { type: Date },
    dismissedAt: { type: Date },
    interactedAction: { type: String },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      index: { expires: 0 },
    },
  },
  { timestamps: true }
);

NotificationRecordSchema.index({ userId: 1, createdAt: -1 });
NotificationRecordSchema.index({ guestId: 1, createdAt: -1 });
NotificationRecordSchema.index({ userId: 1, dedupKey: 1, createdAt: -1 });
NotificationRecordSchema.index({ guestId: 1, dedupKey: 1, createdAt: -1 });

export const NotificationRecord = mongoose.model<INotificationRecord>(
  'Notification',
  NotificationRecordSchema
);

export interface INotificationAnalyticsEvent extends Document {
  ownerType: 'user' | 'guest';
  ownerId: string;
  notificationId?: Types.ObjectId;
  category: NotificationCategory;
  language: NotificationRenderedLanguage;
  eventType:
    | 'generated'
    | 'delivered'
    | 'failed'
    | 'opened'
    | 'action'
    | 'dismissed'
    | 'not_interested'
    | 'push_opt_in'
    | 'push_opt_out';
  action?: string;
  createdAt: Date;
}

const NotificationAnalyticsEventSchema = new Schema<INotificationAnalyticsEvent>(
  {
    ownerType: { type: String, enum: ['user', 'guest'], required: true },
    ownerId: { type: String, required: true, index: true },
    notificationId: { type: Schema.Types.ObjectId, ref: 'Notification' },
    category: { type: String, required: true, index: true },
    language: { type: String, enum: ['en', 'hinglish'], required: true },
    eventType: {
      type: String,
      enum: [
        'generated',
        'delivered',
        'failed',
        'opened',
        'action',
        'dismissed',
        'not_interested',
        'push_opt_in',
        'push_opt_out',
      ],
      required: true,
      index: true,
    },
    action: { type: String },
  },
  { timestamps: true }
);

NotificationAnalyticsEventSchema.index({ createdAt: -1, category: 1, eventType: 1 });

export const NotificationAnalyticsEvent = mongoose.model<INotificationAnalyticsEvent>(
  'NotificationAnalyticsEvent',
  NotificationAnalyticsEventSchema
);
