import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Download,
  Heart,
  Home,
  Info,
  Library,
  ListMusic,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Search,
  Settings,
  ShieldCheck,
  WifiOff,
  X,
} from 'lucide-react';
import { StillWorksLogo } from '../components/brand/StillWorksLogo';
import { LiveAmbientBackground } from '../components/ambient/LiveAmbientBackground';
import { MiniPlayer } from '../components/player/MiniPlayer';
import { NowPlayingModal } from '../components/player/NowPlayingModal';
import { QueueDrawer } from '../components/player/QueueDrawer';
import {
  NotificationBell,
  NotificationCenterDrawer,
} from '../components/notifications/NotificationCenterDrawer';
import { usePlayerStore } from '../stores/usePlayerStore';
import { usePreferencesStore } from '../stores/usePreferencesStore';
import { useAppUpdateStore } from '../stores/useAppUpdateStore';
import { useDownloadStore } from '../stores/useDownloadStore';
import { useAuthStore } from '../stores/useAuthStore';
import { apiRequest } from '../services/api';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const PRIMARY_NAV = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/radio', label: 'Radio', icon: Radio },
];

const LIBRARY_NAV = [
  { to: '/library', label: 'Your Library', icon: Library },
  { to: '/liked', label: 'Liked Songs', icon: Heart },
  { to: '/playlists', label: 'Playlists', icon: ListMusic },
  { to: '/recent', label: 'Recently Played', icon: Clock },
  { to: '/offline', label: 'Downloads', icon: Download },
];

export function AppShell() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const offlineMode = usePreferencesStore((s) => s.offlineMode);
  const installedVersionName = useAppUpdateStore((s) => s.installedVersionName);
  const updateAvailable = useAppUpdateStore((s) => s.updateAvailable);
  const setOfflineMode = usePreferencesStore((s) => s.setOfflineMode);
  const loadDownloads = useDownloadStore((s) => s.loadDownloads);
  const setQueueOpen = usePlayerStore((s) => s.setQueueOpen);

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const [googleSsoEnabled, setGoogleSsoEnabled] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    void loadDownloads();
    apiRequest<{ googleEnabled: boolean }>('/api/auth/sso-status')
      .then((d) => setGoogleSsoEnabled(d.googleEnabled))
      .catch(() => {});
  }, [loadDownloads]);

  // 15s live presence + listening duration heartbeat
  useEffect(() => {
    let sessionKey = sessionStorage.getItem('sw_session_key');
    if (!sessionKey) {
      sessionKey = Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem('sw_session_key', sessionKey);
    }

    const sendHeartbeat = (deltaSeconds: number) => {
      const st = usePlayerStore.getState();
      void apiRequest('/api/analytics/heartbeat', {
        method: 'POST',
        body: JSON.stringify({
          sessionKey,
          isPlaying: st.isPlaying,
          deltaSeconds: st.isPlaying ? deltaSeconds : 0,
          track: st.currentTrack || undefined,
        }),
      }).catch(() => {});
    };

    sendHeartbeat(0);
    const id = window.setInterval(() => sendHeartbeat(30), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onOnline = () => setOfflineMode(false);
    const onOffline = () => setOfflineMode(true);
    const onInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onInstall);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onInstall);
    };
  }, [setOfflineMode]);

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    if (q) {
      navigate(`/search?q=${encodeURIComponent(q)}`);
    } else {
      navigate('/search');
    }
  };

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-sw-obsidian text-sw-text">
      <LiveAmbientBackground />

      {/* Upper Workspace: Sidebar + Main Content */}
      <div className="sw-app-light-fix relative z-10 flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Collapsible Sidebar */}
        <aside
          className={`sw-glass-panel hidden shrink-0 flex-col border-r border-white/10 transition-all duration-300 md:flex ${
            collapsed ? 'w-[76px]' : 'w-60'
          }`}
        >
          <div className="flex items-center justify-between px-4 py-4">
            <NavLink to="/" className="min-w-0">
              <StillWorksLogo compact={collapsed} />
            </NavLink>
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="rounded-xl p-1.5 text-sw-muted hover:bg-white/10 hover:text-sw-text"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </div>

          <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-2">
            <div className="space-y-1">
              {PRIMARY_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                        isActive
                          ? 'bg-violet-500/20 text-white ring-1 ring-violet-400/30'
                          : 'text-sw-muted hover:bg-white/[0.06] hover:text-sw-text'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </NavLink>
                );
              })}
            </div>

            <div className="space-y-1">
              {!collapsed && (
                <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-sw-subtle">
                  Library
                </p>
              )}
              {LIBRARY_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                        isActive
                          ? 'bg-violet-500/20 text-white ring-1 ring-violet-400/30'
                          : 'text-sw-muted hover:bg-white/[0.06] hover:text-sw-text'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </NavLink>
                );
              })}
            </div>
          </nav>

          {/* Pinned Sidebar Footer — never overlaps player */}
          <div className="shrink-0 space-y-1 border-t border-white/10 p-3">
            <NavLink
              to="/settings"
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium transition ${
                  isActive
                    ? 'bg-violet-500/20 text-white'
                    : 'text-sw-muted hover:bg-white/[0.06] hover:text-sw-text'
                }`
              }
            >
              <Settings className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Settings</span>}
            </NavLink>
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium transition ${
                  isActive
                    ? 'bg-violet-500/20 text-white'
                    : 'text-sw-muted hover:bg-white/[0.06] hover:text-sw-text'
                }`
              }
            >
              <ShieldCheck className="h-4 w-4 shrink-0 text-violet-300" />
              {!collapsed && <span>Studio Admin</span>}
            </NavLink>
            {user && (
              <button
                type="button"
                onClick={() => void logout()}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-rose-400 transition hover:bg-rose-500/15"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                {!collapsed && <span>Logout</span>}
              </button>
            )}
            {installPrompt && !collapsed && (
              <button
                type="button"
                onClick={() => void handleInstallApp()}
                className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-500"
              >
                <Download className="h-3.5 w-3.5" /> Install App
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/settings')}
              title="App Version"
              className="mt-1 flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-[11px] font-medium text-sw-subtle transition hover:bg-white/[0.05] hover:text-sw-text"
            >
              <span>{collapsed ? `v${installedVersionName}` : `StillWorks Play v${installedVersionName}`}</span>
              {updateAvailable && !collapsed && (
                <span className="h-2 w-2 rounded-full bg-violet-400" title="Update available" />
              )}
            </button>
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Sticky Top Bar (Spotify-clean navigation + quick search) */}
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] bg-black/25 px-4 py-2.5 pt-safe backdrop-blur-xl sm:px-6">
            <div className="flex items-center gap-2">
              <div className="md:hidden">
                <NavLink to="/">
                  <StillWorksLogo size="sm" />
                </NavLink>
              </div>
              <div className="hidden items-center gap-1.5 md:flex">
                <button
                  type="button"
                  onClick={() => navigate(-1)}
                  aria-label="Go back"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-sw-text hover:bg-white/20"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate(1)}
                  aria-label="Go forward"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-sw-text hover:bg-white/20"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {location.pathname !== '/search' && (
              <form onSubmit={handleGlobalSearch} className="hidden max-w-md flex-1 sm:block">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sw-muted" />
                  <input
                    type="search"
                    value={quickQuery}
                    onChange={(e) => setQuickQuery(e.target.value)}
                    placeholder="What do you want to play?"
                    className="w-full rounded-full border border-white/10 bg-white/[0.07] py-1.5 pl-10 pr-4 text-xs text-sw-text outline-none transition placeholder:text-sw-subtle focus:border-violet-400 focus:bg-white/[0.12]"
                  />
                </div>
              </form>
            )}

            <div className="flex items-center gap-1.5">
              {user ? (
                <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] py-1 pl-1.5 pr-2 sm:pr-3">
                  <button
                    type="button"
                    onClick={() => navigate('/settings')}
                    title="Profile & App Version"
                    className="flex items-center gap-2 rounded-full pr-1 transition hover:opacity-85"
                  >
                    {user.avatar ? (
                      <img
                        src={user.avatar}
                        alt={user.displayName}
                        className="h-6 w-6 rounded-full object-cover"
                      />
                    ) : (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-violet-600 text-[10px] font-bold text-white">
                        {user.displayName.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span className="hidden max-w-[100px] truncate text-xs font-medium sm:inline">
                      {user.displayName}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    title="Logout"
                    className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-300 transition hover:bg-rose-500/25 hover:text-white"
                  >
                    <LogOut className="h-3 w-3" />
                    <span>Logout</span>
                  </button>
                </div>
              ) : (
                googleSsoEnabled && (
                  <a
                    href="/api/auth/google"
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
                  >
                    Sign in with Google
                  </a>
                )
              )}
              {installPrompt && (
                <button
                  type="button"
                  onClick={() => void handleInstallApp()}
                  className="rounded-full bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white md:hidden"
                >
                  Install
                </button>
              )}
              <NotificationBell />
              <button
                type="button"
                onClick={() => setQueueOpen(true)}
                aria-label="Queue"
                className="rounded-full bg-white/[0.08] p-2 text-sw-muted hover:bg-white/15 hover:text-white"
              >
                <ListMusic className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/settings')}
                aria-label="Settings"
                className="hidden rounded-full bg-white/[0.08] p-2 text-sw-muted hover:bg-white/15 hover:text-white sm:inline-flex"
              >
                <Settings className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
                className="rounded-full bg-white/[0.08] p-2 text-sw-text md:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
            </div>
          </header>

          {offlineMode && (
            <div className="mx-4 mt-2 flex shrink-0 items-center justify-between rounded-xl border border-amber-400/30 bg-amber-500/15 px-4 py-2 text-xs text-amber-200 sm:mx-6">
              <span className="inline-flex items-center gap-2">
                <WifiOff className="h-4 w-4" />
                Offline Mode — Playing saved tracks
              </span>
              <button
                type="button"
                onClick={() => navigate('/offline')}
                className="font-semibold underline"
              >
                Downloads
              </button>
            </div>
          )}

          {/* Scrollable Page Content */}
          <main className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-3 py-4 px-safe sm:px-6 sm:py-5 md:px-8">
            <div className="mx-auto min-w-0 max-w-7xl">
              <Outlet />
            </div>
          </main>
        </div>
      </div>

      {/* Bottom Dock: MiniPlayer + Mobile Nav cleanly stacked in flow (ZERO overlap) */}
      <div className="sw-app-light-fix relative z-20 shrink-0 px-safe">
        <MiniPlayer />

        <nav className="sw-glass-panel flex items-center justify-around border-t border-white/10 px-1.5 py-1.5 pb-safe md:hidden">
          {PRIMARY_NAV.slice(0, 3).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-medium transition ${
                    isActive ? 'text-violet-300' : 'text-sw-muted'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
          <NavLink
            to="/library"
            className={({ isActive }) =>
              `flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-medium transition ${
                isActive ? 'text-violet-300' : 'text-sw-muted'
              }`
            }
          >
            <Library className="h-5 w-5" />
            <span>Library</span>
          </NavLink>
        </nav>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex justify-end md:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="sw-glass-panel relative z-10 flex h-full w-72 flex-col p-5 pt-safe pb-safe">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <StillWorksLogo size="sm" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-full p-2 text-sw-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 flex-1 space-y-1 overflow-y-auto">
              {[...PRIMARY_NAV, ...LIBRARY_NAV].map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
                        isActive ? 'bg-violet-500/20 text-white' : 'text-sw-muted'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </NavLink>
                );
              })}
              <div className="my-3 border-t border-white/10" />
              <NavLink
                to="/settings"
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sw-muted"
              >
                <Settings className="h-4 w-4" /> Settings
              </NavLink>
              <NavLink
                to="/admin"
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-violet-300"
              >
                <ShieldCheck className="h-4 w-4" /> Studio Admin
              </NavLink>
              <NavLink
                to="/about"
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sw-muted"
              >
                <Info className="h-4 w-4" /> About
              </NavLink>
              {user && (
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="mt-2 flex w-full items-center gap-3 rounded-xl bg-rose-500/15 px-3 py-2.5 text-sm font-semibold text-rose-400"
                >
                  <LogOut className="h-4 w-4" /> Logout
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigate('/settings');
                }}
                className="mt-2 flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-sw-subtle hover:bg-white/5"
              >
                <span>StillWorks Play v{installedVersionName}</span>
                {updateAvailable && <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] text-violet-300">Update</span>}
              </button>
            </div>
          </div>
        </div>
      )}

      <NotificationCenterDrawer />
      <NowPlayingModal />
      <QueueDrawer />
    </div>
  );
}
