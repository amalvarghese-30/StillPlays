import { useEffect, useState } from 'react';
import { Bell, Globe, Moon, RefreshCw, Trash2 } from 'lucide-react';
import {
  useNotificationStore,
  type NotificationCategory,
} from '../../stores/useNotificationStore';

const CATEGORY_LABELS: Array<{ key: NotificationCategory; label: string }> = [
  { key: 'recommendation', label: 'Personalized Music Recommendations' },
  { key: 'new_artist_release', label: 'New Releases from Favourite Artists' },
  { key: 'mood', label: 'Mood & Time-of-Day Mixes' },
  { key: 'playlist_reminder', label: 'Playlist Reminders' },
  { key: 'continuation', label: 'Listening Continuation' },
  { key: 'discovery', label: 'Music Discovery' },
  { key: 'trending', label: 'Trending Music' },
  { key: 're_engagement', label: 'Occasional Re-engagement' },
];

export function NotificationSettingsSection() {
  const preferences = useNotificationStore((s) => s.preferences);
  const loadPreferences = useNotificationStore((s) => s.loadPreferences);
  const updatePreferences = useNotificationStore((s) => s.updatePreferences);
  const resetPreferences = useNotificationStore((s) => s.resetPreferences);
  const clearHistory = useNotificationStore((s) => s.clearHistory);
  const enablePushNotifications = useNotificationStore((s) => s.enablePushNotifications);
  const [pushMsg, setPushMsg] = useState('');

  useEffect(() => {
    void loadPreferences();
  }, [loadPreferences]);

  return (
    <section className="sw-glass-panel space-y-5 rounded-3xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Bell className="h-5 w-5 text-violet-300" />
          <h2 className="font-display text-xl font-bold">Notifications &amp; Personalization</h2>
        </div>
        <button
          type="button"
          onClick={() => void resetPreferences()}
          className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium hover:bg-white/20"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Reset Defaults
        </button>
      </div>

      {/* Language Selector */}
      <div className="space-y-2">
        <label className="flex items-center gap-1.5 text-xs font-semibold text-sw-muted">
          <Globe className="h-3.5 w-3.5 text-violet-300" /> Notification Language
        </label>
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'en', label: 'English' },
              { id: 'hinglish', label: 'Hinglish' },
              { id: 'smart', label: 'Smart Mix' },
            ] as const
          ).map((lang) => (
            <button
              key={lang.id}
              type="button"
              onClick={() => void updatePreferences({ language: lang.id })}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                preferences.language === lang.id
                  ? 'bg-violet-600 text-white'
                  : 'bg-white/10 text-sw-muted hover:text-white'
              }`}
            >
              {lang.label}
            </button>
          ))}
        </div>
      </div>

      {/* Frequency Selector */}
      <div className="space-y-2">
        <label className="text-xs font-semibold text-sw-muted">Frequency</label>
        <div className="flex flex-wrap gap-2">
          {(['smart', 'minimal', 'balanced', 'custom'] as const).map((freq) => (
            <button
              key={freq}
              type="button"
              onClick={() => void updatePreferences({ frequency: freq })}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize transition ${
                preferences.frequency === freq
                  ? 'bg-white text-black'
                  : 'bg-white/10 text-sw-muted hover:text-white'
              }`}
            >
              {freq}
            </button>
          ))}
        </div>
      </div>

      {/* Channels & Pause */}
      <div className="grid gap-2.5 sm:grid-cols-2">
        <label className="flex cursor-pointer items-center justify-between rounded-2xl bg-white/[0.04] px-4 py-3 text-xs font-medium">
          <span>In-App Notifications</span>
          <input
            type="checkbox"
            checked={preferences.channels.inApp}
            onChange={(e) =>
              void updatePreferences({
                channels: { ...preferences.channels, inApp: e.target.checked },
              })
            }
            className="h-4 w-4 accent-violet-500"
          />
        </label>

        <div className="flex items-center justify-between rounded-2xl bg-white/[0.04] px-4 py-3 text-xs font-medium">
          <span>Browser Push Alerts</span>
          <button
            type="button"
            onClick={async () => {
              if (preferences.channels.push) {
                await updatePreferences({
                  channels: { ...preferences.channels, push: false },
                });
                setPushMsg('Push alerts paused');
              } else {
                const res = await enablePushNotifications();
                setPushMsg(
                  res === 'granted'
                    ? 'Push enabled'
                    : res === 'denied'
                      ? 'Blocked in browser settings'
                      : 'Unsupported on this browser'
                );
              }
            }}
            className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
              preferences.channels.push
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-violet-600 text-white'
            }`}
          >
            {preferences.channels.push ? 'Enabled' : 'Enable Push'}
          </button>
        </div>
      </div>
      {pushMsg && <p className="text-xs text-violet-300">{pushMsg}</p>}

      {/* Quiet Hours */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
        <label className="flex cursor-pointer items-center justify-between text-xs font-semibold">
          <span className="inline-flex items-center gap-1.5">
            <Moon className="h-3.5 w-3.5 text-violet-300" /> Quiet Hours
          </span>
          <input
            type="checkbox"
            checked={preferences.quietHours.enabled}
            onChange={(e) =>
              void updatePreferences({
                quietHours: { ...preferences.quietHours, enabled: e.target.checked },
              })
            }
            className="h-4 w-4 accent-violet-500"
          />
        </label>
        {preferences.quietHours.enabled && (
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div>
              <span className="text-[10px] text-sw-subtle">Start (Hour)</span>
              <input
                type="number"
                min={0}
                max={23}
                value={preferences.quietHours.startHour}
                onChange={(e) =>
                  void updatePreferences({
                    quietHours: { ...preferences.quietHours, startHour: Number(e.target.value) },
                  })
                }
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-2.5 py-1.5"
              />
            </div>
            <div>
              <span className="text-[10px] text-sw-subtle">End (Hour)</span>
              <input
                type="number"
                min={0}
                max={23}
                value={preferences.quietHours.endHour}
                onChange={(e) =>
                  void updatePreferences({
                    quietHours: { ...preferences.quietHours, endHour: Number(e.target.value) },
                  })
                }
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-2.5 py-1.5"
              />
            </div>
            <div>
              <span className="text-[10px] text-sw-subtle">Timezone</span>
              <input
                type="text"
                value={preferences.quietHours.timezone}
                onChange={(e) =>
                  void updatePreferences({
                    quietHours: { ...preferences.quietHours, timezone: e.target.value },
                  })
                }
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-2.5 py-1.5"
              />
            </div>
          </div>
        )}
      </div>

      {/* Category Toggles */}
      <div className="grid gap-2 sm:grid-cols-2">
        {CATEGORY_LABELS.map((cat) => (
          <label
            key={cat.key}
            className="flex cursor-pointer items-center justify-between rounded-2xl bg-white/[0.04] px-4 py-2.5 text-xs"
          >
            <span>{cat.label}</span>
            <input
              type="checkbox"
              checked={preferences.categories[cat.key] !== false}
              onChange={(e) =>
                void updatePreferences({
                  categories: { ...preferences.categories, [cat.key]: e.target.checked },
                })
              }
              className="h-4 w-4 accent-violet-500"
            />
          </label>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <label className="flex cursor-pointer items-center gap-2 text-xs text-sw-muted">
          <input
            type="checkbox"
            checked={preferences.pausedPromotional}
            onChange={(e) => void updatePreferences({ pausedPromotional: e.target.checked })}
            className="h-4 w-4 accent-violet-500"
          />
          Pause all promotional notifications
        </label>
        <button
          type="button"
          onClick={() => void clearHistory()}
          className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-3.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/25"
        >
          <Trash2 className="h-3.5 w-3.5" /> Clear Notification History
        </button>
      </div>
    </section>
  );
}
