import { create } from 'zustand';
import { apiRequest } from '../services/api';
import { useAuthStore } from './useAuthStore';
import { usePlayerStore } from './usePlayerStore';
import type { Track } from '../types/music';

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

export interface AppNotificationItem {
  id: string;
  templateId: string;
  category: NotificationCategory;
  languageUsed: 'en' | 'hinglish';
  title: string;
  body: string;
  artwork: string;
  priority: number;
  actions: Array<{ type: NotificationActionType; label: string }>;
  payload: {
    track?: Track;
    artistId?: string;
    artistName?: string;
    playlistId?: string;
    playlistName?: string;
    route?: string;
    reason?: string;
  };
  readAt: string | null;
  dismissedAt: string | null;
  interactedAction: NotificationActionType | null;
  createdAt: string;
}

export interface NotificationPrefs {
  language: 'en' | 'hinglish' | 'smart';
  frequency: 'smart' | 'minimal' | 'balanced' | 'custom';
  pausedPromotional: boolean;
  channels: { inApp: boolean; push: boolean };
  quietHours: { enabled: boolean; startHour: number; endHour: number; timezone: string };
  categories: Record<NotificationCategory, boolean>;
}

const DEFAULT_PREFS: NotificationPrefs = {
  language: 'smart',
  frequency: 'smart',
  pausedPromotional: false,
  channels: { inApp: true, push: false },
  quietHours: { enabled: false, startHour: 23, endHour: 7, timezone: 'Asia/Kolkata' },
  categories: {
    recommendation: true,
    new_artist_release: true,
    mood: true,
    playlist_reminder: true,
    continuation: true,
    discovery: true,
    trending: true,
    re_engagement: true,
    transactional: true,
  },
};

function getOrCreateGuestId(): string {
  try {
    let id = localStorage.getItem('sw_guest_id');
    if (!id || id.length < 8) {
      id = `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('sw_guest_id', id);
    }
    return id;
  } catch {
    return 'guest_session_default';
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

interface NotificationStoreState {
  notifications: AppNotificationItem[];
  unreadCount: number;
  preferences: NotificationPrefs;
  drawerOpen: boolean;
  loading: boolean;
  pushBannerDismissed: boolean;
  actionFeedback: string | null;
  setDrawerOpen: (open: boolean) => void;
  dismissPushBanner: () => void;
  loadNotifications: () => Promise<void>;
  generateContextual: () => Promise<void>;
  loadPreferences: () => Promise<void>;
  updatePreferences: (patch: Partial<NotificationPrefs>) => Promise<void>;
  resetPreferences: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  clearHistory: () => Promise<void>;
  executeAction: (
    notif: AppNotificationItem,
    action: NotificationActionType,
    navigate: (path: string) => void
  ) => Promise<void>;
  enablePushNotifications: () => Promise<'granted' | 'denied' | 'unsupported'>;
}

export const useNotificationStore = create<NotificationStoreState>((set, get) => ({
  notifications: [],
  unreadCount: 0,
  preferences: DEFAULT_PREFS,
  drawerOpen: false,
  loading: false,
  pushBannerDismissed:
    typeof localStorage !== 'undefined' && localStorage.getItem('sw_push_banner_dismissed') === '1',
  actionFeedback: null,

  setDrawerOpen: (open) => set({ drawerOpen: open }),

  dismissPushBanner: () => {
    try {
      localStorage.setItem('sw_push_banner_dismissed', '1');
    } catch {
      // ignore
    }
    set({ pushBannerDismissed: true });
  },

  loadNotifications: async () => {
    const user = useAuthStore.getState().user;
    set({ loading: true });
    try {
      if (user) {
        const res = await apiRequest<{
          notifications: AppNotificationItem[];
          unreadCount: number;
        }>('/api/notifications');
        set({
          notifications: res.notifications || [],
          unreadCount: res.unreadCount || 0,
          loading: false,
        });
      } else {
        const guestId = getOrCreateGuestId();
        await apiRequest('/api/guest/notifications/register', {
          method: 'POST',
          body: JSON.stringify({ guestId }),
        }).catch(() => {});
        const res = await apiRequest<{
          notifications: AppNotificationItem[];
          unreadCount: number;
          preferences?: NotificationPrefs;
        }>(`/api/guest/notifications?guestId=${encodeURIComponent(guestId)}`);
        set({
          notifications: res.notifications || [],
          unreadCount: res.unreadCount || 0,
          preferences: res.preferences ? { ...DEFAULT_PREFS, ...res.preferences } : get().preferences,
          loading: false,
        });
      }
    } catch {
      set({ loading: false });
    }
  },

  generateContextual: async () => {
    const user = useAuthStore.getState().user;
    if (!user) {
      await get().loadNotifications();
      return;
    }
    try {
      const res = await apiRequest<{ generated: boolean; notification: AppNotificationItem | null }>(
        '/api/notifications/generate',
        { method: 'POST' }
      );
      if (res.generated && res.notification) {
        set((s) => ({
          notifications: [res.notification!, ...s.notifications.filter((n) => n.id !== res.notification!.id)],
          unreadCount: s.unreadCount + 1,
        }));
      }
    } catch {
      // ignore generation throttle
    }
  },

  loadPreferences: async () => {
    const user = useAuthStore.getState().user;
    try {
      if (user) {
        const res = await apiRequest<{ preferences: NotificationPrefs }>('/api/notifications/preferences');
        if (res.preferences) {
          set({ preferences: { ...DEFAULT_PREFS, ...res.preferences } });
        }
      } else {
        await get().loadNotifications();
      }
    } catch {
      // keep defaults
    }
  },

  updatePreferences: async (patch) => {
    const user = useAuthStore.getState().user;
    const optimistic: NotificationPrefs = {
      ...get().preferences,
      ...patch,
      channels: { ...get().preferences.channels, ...(patch.channels || {}) },
      quietHours: { ...get().preferences.quietHours, ...(patch.quietHours || {}) },
      categories: { ...get().preferences.categories, ...(patch.categories || {}) },
    };
    set({ preferences: optimistic });
    try {
      if (user) {
        const res = await apiRequest<{ preferences: NotificationPrefs }>('/api/notifications/preferences', {
          method: 'PUT',
          body: JSON.stringify(patch),
        });
        if (res.preferences) set({ preferences: { ...DEFAULT_PREFS, ...res.preferences } });
      } else {
        const guestId = getOrCreateGuestId();
        await apiRequest('/api/guest/notifications/preferences', {
          method: 'PUT',
          body: JSON.stringify({ guestId, patch }),
        });
      }
    } catch {
      // ignore
    }
  },

  resetPreferences: async () => {
    const user = useAuthStore.getState().user;
    set({ preferences: DEFAULT_PREFS });
    if (user) {
      await apiRequest('/api/notifications/preferences/reset', { method: 'POST' }).catch(() => {});
    } else {
      await get().updatePreferences(DEFAULT_PREFS);
    }
  },

  markAsRead: async (id) => {
    const user = useAuthStore.getState().user;
    set((s) => ({
      notifications: s.notifications.map((n) =>
        n.id === id && !n.readAt ? { ...n, readAt: new Date().toISOString() } : n
      ),
      unreadCount: Math.max(
        0,
        s.unreadCount - (s.notifications.some((n) => n.id === id && !n.readAt) ? 1 : 0)
      ),
    }));
    if (user) {
      await apiRequest(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }).catch(() => {});
    }
  },

  markAllAsRead: async () => {
    const user = useAuthStore.getState().user;
    set((s) => ({
      notifications: s.notifications.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() })),
      unreadCount: 0,
    }));
    if (user) {
      await apiRequest('/api/notifications/mark-all-read', { method: 'POST' }).catch(() => {});
    }
  },

  clearHistory: async () => {
    const user = useAuthStore.getState().user;
    set({ notifications: [], unreadCount: 0 });
    if (user) {
      await apiRequest('/api/notifications/history', { method: 'DELETE' }).catch(() => {});
    }
  },

  executeAction: async (notif, action, navigate) => {
    const user = useAuthStore.getState().user;
    const player = usePlayerStore.getState();

    // Execute real music/navigation action
    const track = notif.payload?.track;
    if ((action === 'PLAY_NOW' || action === 'LISTEN_NOW' || action === 'CONTINUE_LISTENING') && track) {
      void player.playTrack(track, [track], 0, {
        label: 'Notifications',
        sublabel: notif.title,
      });
      set({ drawerOpen: false, actionFeedback: `Playing "${track.title}"` });
    } else if (action === 'ADD_TO_QUEUE' && track) {
      player.addToQueue(track);
      set({ actionFeedback: `Added "${track.title}" to queue` });
    } else if (action === 'SAVE_SONG' && track) {
      await apiRequest(`/api/songs/${encodeURIComponent(track.id)}/like`, {
        method: 'POST',
        body: JSON.stringify({ track }),
      }).catch(() => {});
      set({ actionFeedback: `Saved "${track.title}" to Liked Songs` });
    } else if (action === 'VIEW_ARTIST') {
      const target = notif.payload?.artistId
        ? `/artist/${encodeURIComponent(notif.payload.artistId)}`
        : `/search?q=${encodeURIComponent(notif.payload?.artistName || track?.artist || '')}`;
      set({ drawerOpen: false });
      navigate(target);
    } else if ((action === 'PLAY_PLAYLIST' || action === 'SHUFFLE') && notif.payload?.playlistId) {
      try {
        const res = await apiRequest<{ tracks: Array<{ track: Track }> }>(
          `/api/playlists/${encodeURIComponent(notif.payload.playlistId)}`
        );
        const list = (res.tracks || []).map((t) => t.track).filter(Boolean);
        if (list.length > 0) {
          if (action === 'SHUFFLE' && !player.shuffle) player.toggleShuffle();
          void player.playTrack(list[0], list, 0, {
            label: notif.payload.playlistName || 'Playlist',
            route: `/playlist/${notif.payload.playlistId}`,
          });
          set({ drawerOpen: false });
        }
      } catch {
        set({ drawerOpen: false });
        navigate(`/playlist/${notif.payload.playlistId}`);
      }
    } else if (action === 'OPEN_LIBRARY') {
      set({ drawerOpen: false });
      navigate('/library');
    } else if (action === 'OPEN_QUEUE') {
      set({ drawerOpen: false });
      player.setQueueOpen(true);
    }

    // Record interaction on backend
    if (action === 'DISMISS' || action === 'NOT_INTERESTED') {
      set((s) => ({
        notifications: s.notifications.filter((n) => n.id !== notif.id),
        unreadCount: Math.max(0, s.unreadCount - (!notif.readAt ? 1 : 0)),
      }));
    } else {
      await get().markAsRead(notif.id);
    }

    if (user) {
      await apiRequest(`/api/notifications/${encodeURIComponent(notif.id)}/interact`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      }).catch(() => {});
    } else {
      const guestId = getOrCreateGuestId();
      await apiRequest('/api/guest/notifications/interact', {
        method: 'POST',
        body: JSON.stringify({ guestId, notificationId: notif.id, action }),
      }).catch(() => {});
    }

    window.setTimeout(() => {
      if (get().actionFeedback) set({ actionFeedback: null });
    }, 2500);
  },

  enablePushNotifications: async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return 'denied';

    try {
      const vapid = await apiRequest<{ supported: boolean; publicKey?: string }>(
        '/api/push/vapid-public-key'
      );
      if (vapid.supported && vapid.publicKey && 'serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        const appServerKey = urlBase64ToUint8Array(vapid.publicKey);
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appServerKey.buffer as ArrayBuffer,
        });
        const json = sub.toJSON();
        if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
          const user = useAuthStore.getState().user;
          await apiRequest('/api/push/subscribe', {
            method: 'POST',
            body: JSON.stringify({
              endpoint: json.endpoint,
              keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
              guestId: user ? undefined : getOrCreateGuestId(),
            }),
          });
        }
      }
      await get().updatePreferences({ channels: { ...get().preferences.channels, push: true } });
    } catch {
      // Push subscription optional when VAPID keys aren't configured
    }
    return 'granted';
  },
}));
