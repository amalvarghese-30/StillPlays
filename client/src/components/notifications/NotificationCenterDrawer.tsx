import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Music2, Sparkles, Trash2, X } from 'lucide-react';
import {
  useNotificationStore,
  type AppNotificationItem,
  type NotificationCategory,
} from '../../stores/useNotificationStore';

const CATEGORY_TABS: Array<{ id: 'all' | NotificationCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'recommendation', label: 'For You' },
  { id: 'new_artist_release', label: 'Artists' },
  { id: 'mood', label: 'Moods' },
  { id: 'playlist_reminder', label: 'Playlists' },
  { id: 'trending', label: 'Trending' },
];

function groupNotifications(list: AppNotificationItem[]) {
  const today: AppNotificationItem[] = [];
  const yesterday: AppNotificationItem[] = [];
  const earlier: AppNotificationItem[] = [];

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;

  for (const item of list) {
    const ts = new Date(item.createdAt).getTime();
    if (ts >= startOfToday) today.push(item);
    else if (ts >= startOfYesterday) yesterday.push(item);
    else earlier.push(item);
  }
  return { today, yesterday, earlier };
}

export function NotificationBell() {
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const drawerOpen = useNotificationStore((s) => s.drawerOpen);
  const setDrawerOpen = useNotificationStore((s) => s.setDrawerOpen);
  const loadNotifications = useNotificationStore((s) => s.loadNotifications);
  const generateContextual = useNotificationStore((s) => s.generateContextual);

  useEffect(() => {
    void loadNotifications();
    const timer = window.setTimeout(() => {
      void generateContextual();
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [loadNotifications, generateContextual]);

  return (
    <button
      type="button"
      onClick={() => setDrawerOpen(!drawerOpen)}
      aria-label="Notifications"
      className="relative rounded-full bg-white/[0.08] p-2 text-sw-muted transition active:scale-95 hover:bg-white/15 hover:text-white"
    >
      <Bell className="h-4 w-4" />
      {unreadCount > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-violet-500 px-1 text-[9px] font-bold text-white shadow">
          {unreadCount > 9 ? '9+' : unreadCount}
        </span>
      )}
    </button>
  );
}

export function NotificationCenterDrawer() {
  const navigate = useNavigate();
  const drawerOpen = useNotificationStore((s) => s.drawerOpen);
  const setDrawerOpen = useNotificationStore((s) => s.setDrawerOpen);
  const notifications = useNotificationStore((s) => s.notifications);
  const loading = useNotificationStore((s) => s.loading);
  const actionFeedback = useNotificationStore((s) => s.actionFeedback);
  const pushBannerDismissed = useNotificationStore((s) => s.pushBannerDismissed);
  const dismissPushBanner = useNotificationStore((s) => s.dismissPushBanner);
  const markAllAsRead = useNotificationStore((s) => s.markAllAsRead);
  const clearHistory = useNotificationStore((s) => s.clearHistory);
  const executeAction = useNotificationStore((s) => s.executeAction);
  const enablePushNotifications = useNotificationStore((s) => s.enablePushNotifications);
  const generateContextual = useNotificationStore((s) => s.generateContextual);

  const [activeTab, setActiveTab] = useState<'all' | NotificationCategory>('all');
  const [pushStatus, setPushStatus] = useState<string>('');

  const filtered = useMemo(() => {
    if (activeTab === 'all') return notifications;
    return notifications.filter((n) => n.category === activeTab);
  }, [activeTab, notifications]);

  const grouped = useMemo(() => groupNotifications(filtered), [filtered]);

  if (!drawerOpen) return null;

  const canPromptPush =
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'default' &&
    !pushBannerDismissed;

  const renderCard = (n: AppNotificationItem) => (
    <div
      key={n.id}
      className={`group rounded-2xl border p-3.5 transition ${
        n.readAt
          ? 'border-white/10 bg-white/[0.03]'
          : 'border-violet-400/30 bg-violet-500/[0.08]'
      }`}
    >
      <div className="flex items-start gap-3">
        {n.artwork ? (
          <img
            src={n.artwork}
            alt=""
            className="h-12 w-12 shrink-0 rounded-xl object-cover shadow"
          />
        ) : (
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-600/25 text-violet-300">
            <Music2 className="h-5 w-5" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold capitalize text-violet-200">
              {n.category.replace(/_/g, ' ')}
            </span>
            <button
              type="button"
              onClick={() => void executeAction(n, 'DISMISS', navigate)}
              aria-label="Dismiss notification"
              className="rounded-full p-1 text-sw-subtle hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-1 font-display text-sm font-bold leading-snug">{n.title}</p>
          <p className="mt-0.5 text-xs text-sw-muted">{n.body}</p>

          {n.actions.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {n.actions.slice(0, 3).map((act, idx) => (
                <button
                  key={`${n.id}-${act.type}`}
                  type="button"
                  onClick={() => void executeAction(n, act.type, navigate)}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition active:scale-95 ${
                    idx === 0
                      ? 'bg-violet-600 text-white hover:bg-violet-500'
                      : 'bg-white/10 text-sw-text hover:bg-white/20'
                  }`}
                >
                  {act.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const renderSection = (label: string, items: AppNotificationItem[]) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-sw-subtle">{label}</p>
        {items.map(renderCard)}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onClick={() => setDrawerOpen(false)}>
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" />
      <aside
        className="sw-glass-panel relative z-10 flex h-full w-full max-w-md flex-col border-l border-white/15 p-5 shadow-2xl pt-safe pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-violet-300" />
            <h2 className="font-display text-lg font-bold">Notifications</h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void markAllAsRead()}
              title="Mark all as read"
              className="rounded-full p-2 text-sw-muted hover:bg-white/10 hover:text-white"
            >
              <CheckCheck className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void clearHistory()}
              title="Clear history"
              className="rounded-full p-2 text-sw-muted hover:bg-white/10 hover:text-rose-300"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close notifications"
              className="rounded-full p-2 text-sw-muted hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                activeTab === tab.id
                  ? 'bg-violet-600 text-white'
                  : 'bg-white/[0.06] text-sw-muted hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {actionFeedback && (
          <div className="mt-3 rounded-xl bg-emerald-500/20 px-3 py-2 text-xs font-medium text-emerald-300">
            {actionFeedback}
          </div>
        )}

        {/* Contextual Push Permission Prompt (never shown if denied or dismissed) */}
        {canPromptPush && (
          <div className="mt-3 rounded-2xl border border-violet-400/25 bg-violet-500/10 p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-bold">
              <Sparkles className="h-3.5 w-3.5 text-violet-300" />
              Get personalized song drops
            </p>
            <p className="mt-1 text-[11px] text-sw-muted">
              Allow browser notifications for new tracks from artists you listen to. No spam, quiet hours respected.
            </p>
            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await enablePushNotifications();
                  setPushStatus(res === 'granted' ? 'Enabled!' : 'Disabled');
                }}
                className="rounded-full bg-violet-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-violet-500"
              >
                Enable Alerts
              </button>
              <button
                type="button"
                onClick={dismissPushBanner}
                className="rounded-full bg-white/10 px-3 py-1 text-[11px] text-sw-muted hover:text-white"
              >
                Not Now
              </button>
            </div>
            {pushStatus && <p className="mt-1 text-[11px] text-violet-300">{pushStatus}</p>}
          </div>
        )}

        <div className="mt-4 flex-1 space-y-5 overflow-y-auto pr-1">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-2xl bg-white/5" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-white/10 p-8 text-center">
              <Bell className="mb-2 h-8 w-8 text-violet-400/60" />
              <p className="text-sm font-semibold">All caught up</p>
              <p className="mt-1 text-xs text-sw-muted">
                Personalized music picks and artist updates will appear here.
              </p>
              <button
                type="button"
                onClick={() => void generateContextual()}
                className="mt-3 rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold hover:bg-white/20"
              >
                Check for Picks
              </button>
            </div>
          ) : (
            <>
              {renderSection('Today', grouped.today)}
              {renderSection('Yesterday', grouped.yesterday)}
              {renderSection('Earlier', grouped.earlier)}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
