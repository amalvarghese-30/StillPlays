import { useState } from 'react';
import { CheckCircle2, Download, Lock, LogOut, Palette, RefreshCw, Sliders, Smartphone, Sparkles, User as UserIcon } from 'lucide-react';
import { usePreferencesStore } from '../stores/usePreferencesStore';
import { useAuthStore } from '../stores/useAuthStore';
import { useAppUpdateStore } from '../stores/useAppUpdateStore';
import { EQ_PRESETS } from '../player/AudioEngine';
import { apiRequest } from '../services/api';
import { NotificationSettingsSection } from '../components/notifications/NotificationSettingsSection';
import type { AudioSettings, VisualizerStyle } from '../types/music';

const EQ_LABELS = ['60Hz', '230Hz', '910Hz', '3.6kHz', '14kHz'];

export function SettingsPage() {
  const prefs = usePreferencesStore((s) => s.prefs);
  const updatePreferences = usePreferencesStore((s) => s.updatePreferences);
  const updateAudioSettings = usePreferencesStore((s) => s.updateAudioSettings);
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const isAndroidApp = useAppUpdateStore((s) => s.isAndroidApp);
  const installedVersionName = useAppUpdateStore((s) => s.installedVersionName);
  const installedVersionCode = useAppUpdateStore((s) => s.installedVersionCode);
  const latestVersionName = useAppUpdateStore((s) => s.latestVersionName);
  const updateAvailable = useAppUpdateStore((s) => s.updateAvailable);
  const updateStatus = useAppUpdateStore((s) => s.updateStatus);
  const downloadPercent = useAppUpdateStore((s) => s.downloadPercent);
  const checkForUpdates = useAppUpdateStore((s) => s.checkForUpdates);
  const triggerInstall = useAppUpdateStore((s) => s.triggerInstall);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState('');

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg('');
    try {
      await apiRequest('/api/auth/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setPwMsg('Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      setPwMsg(err instanceof Error ? err.message : 'Failed to update password');
    }
  };

  return (
    <div className="space-y-8 pb-8">
      <div>
        <h1 className="font-display text-3xl font-extrabold">Profile &amp; Settings</h1>
        <p className="mt-1 text-sm text-sw-muted">
          Your account, app version &amp; automatic updates, audio preferences, and appearance.
        </p>
      </div>

      {/* Profile & App Version Card */}
      <section className="sw-glass-panel space-y-5 rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt={user.displayName}
                className="h-14 w-14 rounded-2xl object-cover shadow-md"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white shadow-md">
                <UserIcon className="h-7 w-7" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate font-display text-xl font-bold">
                  {user?.displayName || user?.username || 'StillWorks Listener'}
                </h2>
                {user?.role === 'admin' && (
                  <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                    Admin
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-sw-muted">
                {user?.email || user?.username || 'Signed in'}
              </p>
            </div>
          </div>

          {user && (
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/25 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sw-subtle">
              App Version
            </p>
            <p className="mt-0.5 font-display text-sm font-bold">
              StillWorks Play v{installedVersionName}
              {isAndroidApp ? ` (Build ${installedVersionCode})` : ' (Web App)'}
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-sw-muted">
              {updateStatus === 'downloading' ? (
                <>Downloading update ({downloadPercent}%)...</>
              ) : updateAvailable ? (
                <>Update available: v{latestVersionName}</>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  Up to date • Real-time auto-update enabled
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {updateAvailable ? (
              <button
                type="button"
                disabled={updateStatus === 'downloading'}
                onClick={triggerInstall}
                className="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-4 py-2 text-xs font-semibold text-white transition active:scale-95 hover:bg-violet-500 disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" />
                {updateStatus === 'downloading' ? `${downloadPercent}%` : 'Install Update'}
              </button>
            ) : (
              <button
                type="button"
                disabled={updateStatus === 'checking'}
                onClick={() => void checkForUpdates(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold transition active:scale-95 hover:bg-white/20 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${updateStatus === 'checking' ? 'animate-spin' : ''}`} />
                {updateStatus === 'checking' ? 'Checking...' : 'Check for Updates'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Audio Studio */}
      <section className="sw-glass-panel space-y-5 rounded-3xl p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Sliders className="h-5 w-5 text-violet-300" />
            <h2 className="font-display text-xl font-bold">Audio Studio</h2>
          </div>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap gap-2">
          {(Object.keys(EQ_PRESETS) as AudioSettings['eqPreset'][]).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => void updateAudioSettings({ eqPreset: preset })}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                prefs.audioSettings.eqPreset === preset
                  ? 'bg-violet-600 text-white'
                  : 'bg-white/10 text-sw-muted hover:text-white'
              }`}
            >
              {preset.replace('-', ' ')}
            </button>
          ))}
        </div>

        {/* 5-Band EQ */}
        <div className="grid grid-cols-5 gap-3 pt-2">
          {EQ_LABELS.map((label, idx) => {
            const val =
              prefs.audioSettings.eqPreset === 'custom'
                ? prefs.audioSettings.customBands[idx] ?? 0
                : EQ_PRESETS[prefs.audioSettings.eqPreset]?.[idx] ?? 0;
            return (
              <div key={label} className="flex flex-col items-center gap-2">
                <span className="text-xs font-semibold tabular-nums text-violet-300">
                  {val > 0 ? `+${val}` : val} dB
                </span>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={0.5}
                  value={val}
                  onChange={(e) => {
                    const bands = [...(prefs.audioSettings.customBands || [0, 0, 0, 0, 0])];
                    bands[idx] = Number(e.target.value);
                    void updateAudioSettings({ eqPreset: 'custom', customBands: bands });
                  }}
                  className="h-24 w-2 cursor-pointer accent-violet-400"
                  style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                />
                <span className="text-[11px] text-sw-muted">{label}</span>
              </div>
            );
          })}
        </div>

        <div className="grid gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="flex justify-between text-xs text-sw-muted">
              <span>Bass Boost</span>
              <span>{prefs.audioSettings.bassBoost} dB</span>
            </label>
            <input
              type="range"
              min={0}
              max={10}
              step={0.5}
              value={prefs.audioSettings.bassBoost}
              onChange={(e) => void updateAudioSettings({ bassBoost: Number(e.target.value) })}
              className="mt-1.5 w-full accent-violet-400"
            />
          </div>

          <div>
            <label className="flex justify-between text-xs text-sw-muted">
              <span>Treble</span>
              <span>{prefs.audioSettings.treble} dB</span>
            </label>
            <input
              type="range"
              min={-6}
              max={10}
              step={0.5}
              value={prefs.audioSettings.treble}
              onChange={(e) => void updateAudioSettings({ treble: Number(e.target.value) })}
              className="mt-1.5 w-full accent-violet-400"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs text-sw-muted">
              <span>Playback Speed ({prefs.audioSettings.playbackSpeed}x)</span>
              {prefs.audioSettings.playbackSpeed !== 1 && (
                <button
                  type="button"
                  onClick={() => void updateAudioSettings({ playbackSpeed: 1 })}
                  className="font-semibold text-violet-300 hover:underline"
                >
                  Reset 1.0x
                </button>
              )}
            </div>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={prefs.audioSettings.playbackSpeed}
              onChange={(e) =>
                void updateAudioSettings({ playbackSpeed: Number(e.target.value) })
              }
              className="mt-1.5 w-full accent-violet-400"
            />
          </div>

          <div>
            <label className="flex justify-between text-xs text-sw-muted">
              <span>Crossfade</span>
              <span>{prefs.audioSettings.crossfadeSeconds || 0}s</span>
            </label>
            <input
              type="range"
              min={0}
              max={12}
              step={1}
              value={prefs.audioSettings.crossfadeSeconds || 0}
              onChange={(e) =>
                void updateAudioSettings({ crossfadeSeconds: Number(e.target.value) })
              }
              className="mt-1.5 w-full accent-violet-400"
            />
          </div>

          <div>
            <label className="block text-xs text-sw-muted">Volume Normalization Level</label>
            <div className="mt-1.5 flex gap-1.5">
              {(['quiet', 'normal', 'loud'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() =>
                    void updateAudioSettings({ normalizeVolume: true, normalizationLevel: lvl })
                  }
                  className={`flex-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold capitalize transition ${
                    prefs.audioSettings.normalizeVolume &&
                    (prefs.audioSettings.normalizationLevel || 'normal') === lvl
                      ? 'bg-violet-600 text-white'
                      : 'bg-white/10 text-sw-muted hover:text-white'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-4 pt-2 text-xs">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={prefs.audioSettings.normalizeVolume}
              onChange={(e) => void updateAudioSettings({ normalizeVolume: e.target.checked })}
              className="accent-violet-500"
            />
            Volume Normalization
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={prefs.audioSettings.gapless}
              onChange={(e) => void updateAudioSettings({ gapless: e.target.checked })}
              className="accent-violet-500"
            />
            Gapless Playback
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={Boolean(prefs.audioSettings.autoMix)}
              onChange={(e) => void updateAudioSettings({ autoMix: e.target.checked })}
              className="accent-violet-500"
            />
            AutoMix Seamless Transitions
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={prefs.audioSettings.rememberPosition}
              onChange={(e) => void updateAudioSettings({ rememberPosition: e.target.checked })}
              className="accent-violet-500"
            />
            Resume Last Session
          </label>
        </div>
      </section>

      {/* Ambient Visualizer & Personalization */}
      <section className="sw-glass-panel space-y-5 rounded-3xl p-6">
        <div className="flex items-center gap-2.5">
          <Sparkles className="h-5 w-5 text-violet-300" />
          <h2 className="font-display text-xl font-bold">Live Background & Visualizer</h2>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['ambient', 'spectrum', 'waveform', 'circular'] as VisualizerStyle[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => void updatePreferences({ visualizerStyle: mode })}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize ${
                prefs.visualizerStyle === mode
                  ? 'bg-violet-600 text-white'
                  : 'bg-white/10 text-sw-muted hover:text-white'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="flex justify-between text-xs text-sw-muted">
              <span>Ambient Intensity</span>
              <span>{prefs.backgroundIntensity}%</span>
            </label>
            <input
              type="range"
              min={0}
              max={100}
              value={prefs.backgroundIntensity}
              onChange={(e) =>
                void updatePreferences({ backgroundIntensity: Number(e.target.value) })
              }
              className="mt-1.5 w-full accent-violet-400"
            />
          </div>
          <div>
            <label className="flex justify-between text-xs text-sw-muted">
              <span>Background Blur</span>
              <span>{prefs.backgroundBlur}px</span>
            </label>
            <input
              type="range"
              min={24}
              max={120}
              value={prefs.backgroundBlur}
              onChange={(e) =>
                void updatePreferences({ backgroundBlur: Number(e.target.value) })
              }
              className="mt-1.5 w-full accent-violet-400"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-4 text-xs">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={prefs.visualizerEnabled}
              onChange={(e) => void updatePreferences({ visualizerEnabled: e.target.checked })}
              className="accent-violet-500"
            />
            Enable Live Background
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={prefs.reducedMotion}
              onChange={(e) => void updatePreferences({ reducedMotion: e.target.checked })}
              className="accent-violet-500"
            />
            Reduced Motion
          </label>
        </div>
      </section>

      {/* Theme & Defaults */}
      <section className="sw-glass-panel space-y-4 rounded-3xl p-6">
        <div className="flex items-center gap-2.5">
          <Palette className="h-5 w-5 text-violet-300" />
          <h2 className="font-display text-xl font-bold">Appearance & Defaults</h2>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['dark', 'light', 'system'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => void updatePreferences({ theme: t })}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize ${
                prefs.theme === t
                  ? 'bg-white text-black'
                  : 'bg-white/10 text-sw-muted hover:text-white'
              }`}
            >
              {t} Theme
            </button>
          ))}
        </div>
      </section>

      {/* Notifications & Personalization */}
      <NotificationSettingsSection />

      {/* PWA Installation Guide */}
      <section className="sw-glass-panel space-y-3 rounded-3xl p-6">
        <div className="flex items-center gap-2.5">
          <Smartphone className="h-5 w-5 text-violet-300" />
          <h2 className="font-display text-xl font-bold">Install StillWorks Play App</h2>
        </div>
        <div className="grid gap-4 text-xs text-sw-muted sm:grid-cols-2">
          <div className="rounded-2xl bg-white/[0.04] p-4">
            <p className="font-semibold text-sw-text">Android (Chrome / Edge)</p>
            <ol className="mt-2 list-decimal space-y-1 pl-4">
              <li>Open https://play.stillworks.in in Chrome.</li>
              <li>Tap the browser menu (⋮) and choose “Install app” or “Add to Home screen”.</li>
              <li>Launch StillWorks Play from your home screen for full-screen standalone audio.</li>
            </ol>
          </div>
          <div className="rounded-2xl bg-white/[0.04] p-4">
            <p className="font-semibold text-sw-text">iPhone / iPad (Safari)</p>
            <ol className="mt-2 list-decimal space-y-1 pl-4">
              <li>Open https://play.stillworks.in in Safari.</li>
              <li>Tap the Share button at the bottom of Safari.</li>
              <li>Select “Add to Home Screen” and tap “Add”.</li>
            </ol>
          </div>
        </div>
      </section>

      {user?.role === 'admin' && (
        <section className="sw-glass-panel space-y-4 rounded-3xl p-6">
          <div className="flex items-center gap-2.5">
            <Lock className="h-5 w-5 text-violet-300" />
            <h2 className="font-display text-xl font-bold">Admin Security</h2>
          </div>
          <form onSubmit={(e) => void handlePasswordChange(e)} className="grid gap-3 sm:grid-cols-3">
            <input
              type="password"
              required
              placeholder="Current password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="rounded-2xl border border-white/10 bg-black/30 px-4 py-2.5 text-xs outline-none focus:border-violet-400"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="New password (min 8 chars)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="rounded-2xl border border-white/10 bg-black/30 px-4 py-2.5 text-xs outline-none focus:border-violet-400"
            />
            <button
              type="submit"
              className="rounded-2xl bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-500"
            >
              Update Password
            </button>
          </form>
          {pwMsg && <p className="text-xs text-violet-300">{pwMsg}</p>}
        </section>
      )}
    </div>
  );
}
