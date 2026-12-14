export type NotificationCategory =
  | 'recommendation'
  | 'new_artist_release'
  | 'mood'
  | 'playlist_reminder'
  | 'continuation'
  | 'discovery'
  | 'trending'
  | 're_engagement'
  | 'transactional';

export type NotificationLanguagePref = 'en' | 'hinglish' | 'smart';
export type NotificationRenderedLanguage = 'en' | 'hinglish';
export type NotificationFrequency = 'smart' | 'minimal' | 'balanced' | 'custom';

export type NotificationActionType =
  | 'PLAY_NOW'
  | 'ADD_TO_QUEUE'
  | 'SAVE_SONG'
  | 'NOT_INTERESTED'
  | 'LISTEN_NOW'
  | 'VIEW_ARTIST'
  | 'PLAY_PLAYLIST'
  | 'SHUFFLE'
  | 'OPEN_LIBRARY'
  | 'CONTINUE_LISTENING'
  | 'OPEN_QUEUE'
  | 'DISMISS';

export interface NotificationActionDef {
  type: NotificationActionType;
  labelEn: string;
  labelHinglish: string;
}

export interface NotificationTemplateDef {
  id: string;
  category: NotificationCategory;
  title: {
    en: string;
    hinglish: string;
  };
  body: {
    en: string;
    hinglish: string;
  };
  actions: NotificationActionDef[];
  priority: number; // 1 (highest) - 10 (lowest)
  cooldownHours: number;
  maxPerDay: number;
  maxPerWeek: number;
  expiryHours: number;
  moodPeriod?: 'morning' | 'evening' | 'night' | 'focus';
}

export interface NotificationPayloadData {
  track?: Record<string, unknown>;
  artistId?: string;
  artistName?: string;
  playlistId?: string;
  playlistName?: string;
  route?: string;
  reason?: string;
}
