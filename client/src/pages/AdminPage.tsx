import { useEffect, useState } from 'react';
import {
  Activity,
  Clock,
  Database,
  HardDrive,
  KeyRound,
  Lock,
  LogOut,
  Radio,
  RefreshCw,
  Server,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type { Track } from '../types/music';
import { apiRequest } from '../services/api';
import { useAuthStore } from '../stores/useAuthStore';
import { formatBytes, formatTotalDuration } from '../utils/format';

interface AdminOverview {
  server: {
    uptimeSeconds: number;
    nodeVersion: string;
    memoryMB: number;
    loadAvg: number[];
    database: { connected: boolean; name: string };
  };
  storage: { localMusicBytes: number; artworkBytes: number; totalBytes: number };
  analytics: {
    totalUsers: number;
    liveUsersCount: number;
    totalListeningSeconds: number;
    localSongsCount: number;
    likedSongsCount: number;
    playlistsCount: number;
    historyCount: number;
    downloadsCount: number;
    topPlayed: Array<{ _id: string; plays: number; totalSeconds: number; track: Track }>;
    liveUsers: Array<{
      sessionKey: string;
      displayName: string;
      email?: string;
      avatar?: string;
      isGuest: boolean;
      isPlaying: boolean;
      lastSeenAt: string;
      currentTrack?: Track;
    }>;
    userAnalytics: Array<{
      userId: string;
      displayName: string;
      email: string;
      avatar?: string;
      plays: number;
      totalDurationSeconds: number;
      topArtists: string[];
      topGenres: string[];
      lastPlayedAt: string;
    }>;
    topInterests: {
      artists: Array<{ name: string; plays: number; totalSeconds: number }>;
      genres: Array<{ name: string; plays: number; totalSeconds: number }>;
    };
  };
  providers: Array<{
    providerId: string;
    displayName: string;
    enabled: boolean;
    priority: number;
    lastHealthStatus: string;
    circuitState: string;
    lastError?: string;
  }>;
  latestScan?: {
    status: string;
    totalFiles: number;
    processedFiles: number;
    addedFiles: number;
    updatedFiles: number;
  };
  recentErrors: Array<{ _id: string; level: string; source: string; message: string; createdAt: string }>;
}

export function AdminPage() {
  const user = useAuthStore((s) => s.user);
  const login = useAuthStore((s) => s.login);
  const logout = useAuthStore((s) => s.logout);
  const [loginUsername, setLoginUsername] = useState('admin');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginErr, setLoginErr] = useState('');

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [localSongs, setLocalSongs] = useState<Track[]>([]);
  const [backups, setBackups] = useState<Array<{ filename: string; sizeBytes: number; createdAt: string }>>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState('');
  const [editingSong, setEditingSong] = useState<Track | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');
  const [editAlbum, setEditAlbum] = useState('');
  const [ssoClientId, setSsoClientId] = useState('');
  const [ssoClientSecret, setSsoClientSecret] = useState('');
  const [ssoCallbackUrl, setSsoCallbackUrl] = useState('');
  const [ssoHasSecret, setSsoHasSecret] = useState(false);
  const [ssoMsg, setSsoMsg] = useState('');

  const loadAll = async () => {
    const [ov, songsRes, bkRes, ssoRes] = await Promise.all([
      apiRequest<AdminOverview>('/api/admin/overview'),
      apiRequest<{ songs: Track[] }>('/api/songs?filter=local'),
      apiRequest<{ backups: Array<{ filename: string; sizeBytes: number; createdAt: string }> }>(
        '/api/admin/backups'
      ),
      apiRequest<{ googleClientId: string; hasSecret: boolean; callbackUrl: string }>(
        '/api/admin/sso'
      ),
    ]);
    setOverview(ov);
    setLocalSongs(songsRes.songs);
    setBackups(bkRes.backups);
    setSsoClientId(ssoRes.googleClientId || '');
    setSsoHasSecret(ssoRes.hasSecret);
    setSsoCallbackUrl(ssoRes.callbackUrl);
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      void loadAll().catch(() => {});
    }
  }, [user?.role]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    setUploadMsg('');
    try {
      const form = new FormData();
      Array.from(files).forEach((f) => form.append('files', f));
      const res = await apiRequest<{ uploaded: Array<{ filename: string; status: string }> }>(
        '/api/admin/upload',
        { method: 'POST', body: form }
      );
      setUploadMsg(`Uploaded & indexed ${res.uploaded.length} file(s).`);
      await loadAll();
    } catch (err) {
      setUploadMsg(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const triggerScan = async () => {
    await apiRequest('/api/admin/scan', { method: 'POST' });
    setTimeout(() => void loadAll(), 1500);
  };

  const testProvider = async (id: string) => {
    await apiRequest(`/api/admin/providers/${id}/test`, { method: 'POST' });
    await loadAll();
  };

  const toggleProvider = async (id: string, enabled: boolean) => {
    await apiRequest(`/api/admin/providers/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ enabled: !enabled }),
    });
    await loadAll();
  };

  const createBackup = async () => {
    await apiRequest('/api/admin/backups', { method: 'POST' });
    await loadAll();
  };

  const saveEditSong = async () => {
    if (!editingSong) return;
    await apiRequest(`/api/admin/songs/${encodeURIComponent(editingSong.id)}`, {
      method: 'PUT',
      body: JSON.stringify({ title: editTitle, artist: editArtist, album: editAlbum }),
    });
    setEditingSong(null);
    await loadAll();
  };

  const deleteSong = async (id: string) => {
    await apiRequest(`/api/admin/songs/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadAll();
  };

  if (user?.role !== 'admin') {
    const handleAdminLogin = async (e: React.FormEvent) => {
      e.preventDefault();
      setLoginErr('');
      try {
        await login(loginUsername, loginPassword);
      } catch (err) {
        setLoginErr(err instanceof Error ? err.message : 'Sign-in failed');
      }
    };

    return (
      <div className="mx-auto max-w-md py-12">
        <div className="sw-glass-panel space-y-5 rounded-3xl p-7">
          <div className="flex items-center gap-2.5 text-violet-300">
            <Lock className="h-5 w-5" />
            <h1 className="font-display text-xl font-bold text-sw-text">Studio Admin Sign-In</h1>
          </div>
          <p className="text-xs text-sw-muted">
            Sign in with your administrator credentials to manage uploads, sources, and backups.
          </p>
          {loginErr && (
            <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-200">{loginErr}</p>
          )}
          <form onSubmit={(e) => void handleAdminLogin(e)} className="space-y-3">
            <input
              type="text"
              required
              value={loginUsername}
              onChange={(e) => setLoginUsername(e.target.value)}
              placeholder="Username"
              className="w-full rounded-2xl border border-white/10 bg-black/30 px-4 py-2.5 text-sm outline-none focus:border-violet-400"
            />
            <input
              type="password"
              required
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              placeholder="Password"
              className="w-full rounded-2xl border border-white/10 bg-black/30 px-4 py-2.5 text-sm outline-none focus:border-violet-400"
            />
            <button
              type="submit"
              className="w-full rounded-2xl bg-violet-600 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
            >
              Unlock Admin Studio
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!overview) {
    return <div className="py-12 text-center text-sm text-sw-muted">Loading Admin Studio...</div>;
  }

  return (
    <div className="space-y-8 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">
            <ShieldCheck className="h-4 w-4" /> Administrator Control
          </div>
          <h1 className="mt-1 font-display text-3xl font-extrabold">StillWorks Admin Studio</h1>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold hover:bg-white/20"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/15"
          >
            <LogOut className="h-3.5 w-3.5" /> Lock Studio
          </button>
        </div>
      </div>

      {/* System Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sw-glass-panel rounded-3xl p-4">
          <div className="flex items-center gap-2 text-xs text-sw-muted">
            <Server className="h-4 w-4 text-violet-300" /> Server Health
          </div>
          <p className="mt-2 font-display text-xl font-bold">
            {overview.server.memoryMB} MB RSS
          </p>
          <p className="text-xs text-sw-subtle">
            Node {overview.server.nodeVersion} • Up {Math.round(overview.server.uptimeSeconds / 60)}m
          </p>
        </div>

        <div className="sw-glass-panel rounded-3xl p-4">
          <div className="flex items-center gap-2 text-xs text-sw-muted">
            <Database className="h-4 w-4 text-emerald-300" /> MongoDB
          </div>
          <p className="mt-2 font-display text-xl font-bold">
            {overview.server.database.connected ? 'Connected' : 'Disconnected'}
          </p>
          <p className="text-xs text-sw-subtle">{overview.server.database.name}</p>
        </div>

        <div className="sw-glass-panel rounded-3xl p-4">
          <div className="flex items-center gap-2 text-xs text-sw-muted">
            <HardDrive className="h-4 w-4 text-sky-300" /> Storage Used
          </div>
          <p className="mt-2 font-display text-xl font-bold">
            {formatBytes(overview.storage.totalBytes)}
          </p>
          <p className="text-xs text-sw-subtle">
            {overview.analytics.localSongsCount} local tracks
          </p>
        </div>

        <div className="sw-glass-panel rounded-3xl p-4">
          <div className="flex items-center gap-2 text-xs text-sw-muted">
            <Users className="h-4 w-4 text-emerald-300" /> Live Users / Total Users
          </div>
          <p className="mt-2 font-display text-xl font-bold">
            {overview.analytics.liveUsersCount} live • {overview.analytics.totalUsers} users
          </p>
          <p className="text-xs text-sw-subtle">
            {overview.analytics.historyCount} total plays
          </p>
        </div>

        <div className="sw-glass-panel rounded-3xl p-4">
          <div className="flex items-center gap-2 text-xs text-sw-muted">
            <Clock className="h-4 w-4 text-amber-300" /> Total Listening Time
          </div>
          <p className="mt-2 font-display text-xl font-bold">
            {formatTotalDuration(overview.analytics.totalListeningSeconds)}
          </p>
          <p className="text-xs text-sw-subtle">
            {overview.analytics.playlistsCount} playlists • {overview.analytics.likedSongsCount} liked
          </p>
        </div>
      </div>

      {/* Live Users Right Now */}
      <section className="sw-glass-panel space-y-4 rounded-3xl p-6">
        <div className="flex items-center gap-2.5">
          <Radio className="h-5 w-5 text-emerald-400" />
          <h2 className="font-display text-xl font-bold">
            Live Listeners ({overview.analytics.liveUsers.length})
          </h2>
        </div>
        {overview.analytics.liveUsers.length === 0 ? (
          <p className="text-xs text-sw-muted">No active listeners in the last 60 seconds.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {overview.analytics.liveUsers.map((lu) => (
              <div
                key={lu.sessionKey}
                className="sw-surface-card flex items-center gap-3 rounded-2xl p-3"
              >
                {lu.avatar ? (
                  <img src={lu.avatar} alt={lu.displayName} className="h-10 w-10 rounded-full" />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-600/30 text-xs font-bold text-violet-200">
                    {lu.displayName.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-xs font-bold">{lu.displayName}</p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${
                        lu.isPlaying
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-white/10 text-sw-muted'
                      }`}
                    >
                      {lu.isPlaying ? 'Playing' : 'Browsing'}
                    </span>
                  </div>
                  <p className="truncate text-[11px] text-sw-muted">
                    {lu.currentTrack
                      ? `${lu.currentTrack.title} — ${lu.currentTrack.artist}`
                      : lu.email || 'Idle'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Per-User Plays, Durations & Interests */}
      <section className="sw-glass-panel space-y-4 rounded-3xl p-6">
        <div className="flex items-center gap-2.5">
          <Activity className="h-5 w-5 text-violet-300" />
          <h2 className="font-display text-xl font-bold">
            User Listening Durations & Interests
          </h2>
        </div>

        {overview.analytics.userAnalytics.length === 0 ? (
          <p className="text-xs text-sw-muted">No listening telemetry recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-sw-subtle">
                <tr>
                  <th className="pb-2 pr-4">User</th>
                  <th className="pb-2 pr-4">Total Plays</th>
                  <th className="pb-2 pr-4">Listening Time</th>
                  <th className="pb-2 pr-4">Top Artists (Interests)</th>
                  <th className="pb-2">Genres</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {overview.analytics.userAnalytics.map((u) => (
                  <tr key={u.userId}>
                    <td className="py-2.5 pr-4 font-semibold">
                      {u.displayName}
                      {u.email && <div className="text-[10px] font-normal text-sw-subtle">{u.email}</div>}
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums">{u.plays}</td>
                    <td className="py-2.5 pr-4 tabular-nums">
                      {formatTotalDuration(u.totalDurationSeconds)}
                    </td>
                    <td className="py-2.5 pr-4 text-violet-200">
                      {u.topArtists.join(', ') || '—'}
                    </td>
                    <td className="py-2.5 text-sw-muted">{u.topGenres.join(', ') || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {overview.analytics.topInterests.artists.length > 0 && (
          <div className="pt-2">
            <p className="mb-2 text-xs font-semibold text-sw-muted">
              Most Played Interests Across All Users
            </p>
            <div className="flex flex-wrap gap-2">
              {overview.analytics.topInterests.artists.map((a) => (
                <span
                  key={a.name}
                  className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 text-[11px]"
                >
                  {a.name} ({a.plays} plays)
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Google SSO Configuration */}
      <section className="sw-glass-panel space-y-4 rounded-3xl p-6">
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-5 w-5 text-violet-300" />
          <h2 className="font-display text-xl font-bold">Google SSO Configuration</h2>
        </div>
        <p className="text-xs text-sw-muted">
          Authorized Redirect URI for Google Cloud Console:{' '}
          <code className="rounded bg-black/40 px-2 py-0.5 text-violet-200">
            {ssoCallbackUrl || 'https://play.stillworks.in/api/auth/google/callback'}
          </code>
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSsoMsg('');
            void apiRequest('/api/admin/sso', {
              method: 'PUT',
              body: JSON.stringify({
                googleClientId: ssoClientId,
                googleClientSecret: ssoClientSecret || undefined,
              }),
            })
              .then(() => {
                setSsoMsg('Google SSO settings saved.');
                setSsoClientSecret('');
                void loadAll();
              })
              .catch((err) => setSsoMsg(err instanceof Error ? err.message : 'Save failed'));
          }}
          className="grid gap-3 sm:grid-cols-3"
        >
          <input
            type="text"
            value={ssoClientId}
            onChange={(e) => setSsoClientId(e.target.value)}
            placeholder="Google Client ID"
            className="rounded-2xl border border-white/10 bg-black/30 px-4 py-2 text-xs outline-none focus:border-violet-400"
          />
          <input
            type="password"
            value={ssoClientSecret}
            onChange={(e) => setSsoClientSecret(e.target.value)}
            placeholder={ssoHasSecret ? 'Client Secret (saved — enter to replace)' : 'Google Client Secret'}
            className="rounded-2xl border border-white/10 bg-black/30 px-4 py-2 text-xs outline-none focus:border-violet-400"
          />
          <button
            type="submit"
            className="rounded-2xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
          >
            Save Google SSO
          </button>
        </form>
        {ssoMsg && <p className="text-xs text-emerald-300">{ssoMsg}</p>}
      </section>

      {/* Providers */}
      <section className="sw-glass-panel space-y-4 rounded-3xl p-6">
        <h2 className="font-display text-xl font-bold">Music Providers & Circuit Health</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {overview.providers.map((p) => (
            <div key={p.providerId} className="sw-surface-card space-y-3 rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <p className="font-display text-base font-bold">{p.displayName}</p>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                    p.lastHealthStatus === 'healthy'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {p.lastHealthStatus}
                </span>
              </div>
              <p className="text-xs text-sw-muted">
                Circuit: {p.circuitState} • Priority {p.priority}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void toggleProvider(p.providerId, p.enabled)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    p.enabled ? 'bg-violet-600 text-white' : 'bg-white/10 text-sw-muted'
                  }`}
                >
                  {p.enabled ? 'Enabled' : 'Disabled'}
                </button>
                <button
                  type="button"
                  onClick={() => void testProvider(p.providerId)}
                  className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium hover:bg-white/20"
                >
                  Test Connection
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Local Music Upload & Library Scanner */}
      <section className="sw-glass-panel space-y-4 rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold">Local Music Library</h2>
            <p className="text-xs text-sw-muted">
              Supports MP3, FLAC, WAV, AAC, M4A, OGG, OPUS with automatic metadata & cover extraction.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="cursor-pointer inline-flex items-center gap-2 rounded-full bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500">
              <Upload className="h-3.5 w-3.5" />
              {uploading ? 'Uploading...' : 'Upload Audio Files'}
              <input
                type="file"
                multiple
                accept=".mp3,.flac,.wav,.aac,.m4a,.ogg,.opus"
                className="hidden"
                onChange={(e) => void handleUpload(e)}
              />
            </label>
            <button
              type="button"
              onClick={() => void triggerScan()}
              className="rounded-full bg-white/10 px-4 py-2 text-xs font-semibold hover:bg-white/20"
            >
              Scan Storage Folder
            </button>
          </div>
        </div>

        {uploadMsg && <p className="text-xs text-emerald-300">{uploadMsg}</p>}
        {overview.latestScan && (
          <p className="text-xs text-sw-muted">
            Last scan: {overview.latestScan.status} ({overview.latestScan.processedFiles}/
            {overview.latestScan.totalFiles} files, +{overview.latestScan.addedFiles} added)
          </p>
        )}

        {editingSong && (
          <div className="sw-surface-card space-y-3 rounded-2xl p-4">
            <p className="text-xs font-semibold text-violet-300">Editing Metadata</p>
            <div className="grid gap-2 sm:grid-cols-3">
              <input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Title"
                className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs"
              />
              <input
                value={editArtist}
                onChange={(e) => setEditArtist(e.target.value)}
                placeholder="Artist"
                className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs"
              />
              <input
                value={editAlbum}
                onChange={(e) => setEditAlbum(e.target.value)}
                placeholder="Album"
                className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void saveEditSong()}
                className="rounded-full bg-violet-600 px-4 py-1.5 text-xs font-semibold text-white"
              >
                Save Changes
              </button>
              <button
                type="button"
                onClick={() => setEditingSong(null)}
                className="rounded-full bg-white/10 px-4 py-1.5 text-xs"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="max-h-72 space-y-1.5 overflow-y-auto">
          {localSongs.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between gap-3 rounded-2xl bg-white/[0.04] px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold">{s.title}</p>
                <p className="truncate text-[11px] text-sw-muted">
                  {s.artist} • {s.album}
                </p>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditingSong(s);
                    setEditTitle(s.title);
                    setEditArtist(s.artist);
                    setEditAlbum(s.album);
                  }}
                  className="rounded-full bg-white/10 px-3 py-1 text-[11px] hover:bg-white/20"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void deleteSong(s.id)}
                  className="rounded-full p-1.5 text-rose-300 hover:bg-rose-500/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Backups & Error Logs */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="sw-glass-panel space-y-4 rounded-3xl p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Database Backups</h2>
            <button
              type="button"
              onClick={() => void createBackup()}
              className="rounded-full bg-violet-600 px-4 py-1.5 text-xs font-semibold text-white"
            >
              Create Backup Now
            </button>
          </div>
          <div className="space-y-2">
            {backups.length === 0 ? (
              <p className="text-xs text-sw-muted">No backups generated yet.</p>
            ) : (
              backups.slice(0, 6).map((b) => (
                <div
                  key={b.filename}
                  className="flex items-center justify-between rounded-2xl bg-white/[0.04] px-3 py-2 text-xs"
                >
                  <span className="truncate font-mono">{b.filename}</span>
                  <span className="text-sw-muted">{formatBytes(b.sizeBytes)}</span>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="sw-glass-panel space-y-4 rounded-3xl p-6">
          <h2 className="font-display text-lg font-bold">Recent Error & Provider Logs</h2>
          <div className="max-h-56 space-y-2 overflow-y-auto">
            {overview.recentErrors.length === 0 ? (
              <p className="text-xs text-emerald-300">No errors logged.</p>
            ) : (
              overview.recentErrors.map((e) => (
                <div
                  key={e._id}
                  className="rounded-2xl bg-white/[0.04] px-3 py-2 text-[11px]"
                >
                  <p className="font-semibold text-amber-300">{e.source}</p>
                  <p className="text-sw-muted">{e.message}</p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
