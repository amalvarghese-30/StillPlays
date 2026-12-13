import { Component, Suspense, lazy, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAuthStore } from './stores/useAuthStore';
import { usePreferencesStore } from './stores/usePreferencesStore';
import { useDownloadStore } from './stores/useDownloadStore';
import { usePlayerStore } from './stores/usePlayerStore';
import { apiRequest } from './services/api';
import type { Track } from './types/music';
import { PersistentPlaybackBridge } from './player/YouTubePlayerController';
import { AppAutoUpdater } from './components/common/AppAutoUpdater';
import { AppShell } from './layouts/AppShell';
import { LoginPage } from './pages/LoginPage';

const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })));
const ExplorePage = lazy(() =>
  import('./pages/ExplorePage').then((m) => ({ default: m.ExplorePage }))
);
const SearchPage = lazy(() =>
  import('./pages/SearchPage').then((m) => ({ default: m.SearchPage }))
);
const RadioPage = lazy(() => import('./pages/RadioPage').then((m) => ({ default: m.RadioPage })));
const LibraryPage = lazy(() =>
  import('./pages/LibraryPage').then((m) => ({ default: m.LibraryPage }))
);
const PlaylistsPage = lazy(() =>
  import('./pages/PlaylistsPage').then((m) => ({ default: m.PlaylistsPage }))
);
const PlaylistDetailPage = lazy(() =>
  import('./pages/PlaylistDetailPage').then((m) => ({ default: m.PlaylistDetailPage }))
);
const DownloadsPage = lazy(() =>
  import('./pages/DownloadsPage').then((m) => ({ default: m.DownloadsPage }))
);
const AppDownloadPage = lazy(() =>
  import('./pages/AppDownloadPage').then((m) => ({ default: m.AppDownloadPage }))
);
const AlbumsPage = lazy(() =>
  import('./pages/CatalogPages').then((m) => ({ default: m.AlbumsPage }))
);
const AlbumDetailPage = lazy(() =>
  import('./pages/CatalogPages').then((m) => ({ default: m.AlbumDetailPage }))
);
const ArtistsPage = lazy(() =>
  import('./pages/CatalogPages').then((m) => ({ default: m.ArtistsPage }))
);
const ArtistDetailPage = lazy(() =>
  import('./pages/CatalogPages').then((m) => ({ default: m.ArtistDetailPage }))
);
const ExternalPlaylistDetailPage = lazy(() =>
  import('./pages/CatalogPages').then((m) => ({ default: m.ExternalPlaylistDetailPage }))
);
const LikedSongsPage = lazy(() =>
  import('./pages/CatalogPages').then((m) => ({ default: m.LikedSongsPage }))
);
const HistoryPage = lazy(() =>
  import('./pages/CatalogPages').then((m) => ({ default: m.HistoryPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })));

function PageLoader() {
  return (
    <div className="flex h-64 items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
    </div>
  );
}

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('StillWorks ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#07070b] p-6 text-center text-white">
          <div className="max-w-sm space-y-4 rounded-3xl border border-white/10 bg-[#121218] p-6 shadow-2xl">
            <h2 className="font-display text-xl font-bold">Something went wrong</h2>
            <p className="text-xs text-white/65">{this.state.message}</p>
            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="rounded-full bg-violet-600 px-5 py-2 text-xs font-semibold text-white"
              >
                Recover
              </button>
              <button
                type="button"
                onClick={() => window.location.assign('/')}
                className="rounded-full bg-white/10 px-5 py-2 text-xs font-semibold text-white"
              >
                Go Home
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function BackNavigationBridge() {
  const location = useLocation();
  const navigate = useNavigate();
  const nowPlayingOpen = usePlayerStore((s) => s.nowPlayingOpen);
  const queueOpen = usePlayerStore((s) => s.queueOpen);
  const setNowPlayingOpen = usePlayerStore((s) => s.setNowPlayingOpen);
  const setQueueOpen = usePlayerStore((s) => s.setQueueOpen);

  useEffect(() => {
    const w = window as unknown as {
      __stillworksHandleBack?: () => 'handled' | 'root';
    };
    w.__stillworksHandleBack = () => {
      const state = usePlayerStore.getState();
      if (state.queueOpen) {
        state.setQueueOpen(false);
        return 'handled';
      }
      if (state.nowPlayingOpen) {
        state.setNowPlayingOpen(false);
        return 'handled';
      }
      if (location.pathname !== '/') {
        navigate(-1);
        return 'handled';
      }
      return 'root';
    };
    return () => {
      delete w.__stillworksHandleBack;
    };
  }, [location.pathname, navigate]);

  useEffect(() => {
    if (!nowPlayingOpen && !queueOpen) return;
    const onPopState = () => {
      const state = usePlayerStore.getState();
      if (state.queueOpen) {
        setQueueOpen(false);
      } else if (state.nowPlayingOpen) {
        setNowPlayingOpen(false);
      }
    };
    window.history.pushState({ swOverlay: true }, '');
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, [nowPlayingOpen, queueOpen, setNowPlayingOpen, setQueueOpen]);

  return null;
}

function ShareTrackResolver() {
  const { provider = 'youtube', providerTrackId = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const playTrack = usePlayerStore((s) => s.playTrack);
  const setNowPlayingOpen = usePlayerStore((s) => s.setNowPlayingOpen);

  useEffect(() => {
    let active = true;
    const url = `/api/share/track/${encodeURIComponent(provider)}/${encodeURIComponent(providerTrackId)}${location.search}`;
    apiRequest<{ track: Track }>(url)
      .then((res) => {
        if (!active || !res.track) return;
        const params = new URLSearchParams(location.search);
        const startAt = Number(params.get('at') || params.get('start') || 0);
        const safeStart = Number.isFinite(startAt) && startAt > 0 ? startAt : 0;
        void playTrack(res.track, [res.track], safeStart, { label: 'Shared Link' });
        setNowPlayingOpen(true);
        navigate('/', { replace: true });
      })
      .catch(() => {
        if (active) navigate('/', { replace: true });
      });
    return () => {
      active = false;
    };
  }, [location.search, navigate, playTrack, provider, providerTrackId, setNowPlayingOpen]);

  return <PageLoader />;
}

export function App() {
  const user = useAuthStore((s) => s.user);
  const checked = useAuthStore((s) => s.checked);
  const checkAuth = useAuthStore((s) => s.checkAuth);
  const loadPreferences = usePreferencesStore((s) => s.loadPreferences);
  const loadDownloads = useDownloadStore((s) => s.loadDownloads);
  const restoreLastSession = usePlayerStore((s) => s.restoreLastSession);

  useEffect(() => {
    void checkAuth();
    const w = window as unknown as {
      __stillworksAppLogin?: (token: string) => Promise<void>;
    };
    w.__stillworksAppLogin = async (token: string) => {
      try {
        await apiRequest('/api/auth/app-session', {
          method: 'POST',
          body: JSON.stringify({ token }),
        });
        await checkAuth();
      } catch {
        // ignore invalid deep link token
      }
    };
    return () => {
      delete w.__stillworksAppLogin;
    };
  }, [checkAuth]);

  useEffect(() => {
    if (user) {
      restoreLastSession();
      void loadPreferences().then(() => {
        const lastSession = usePreferencesStore.getState().prefs.lastSession;
        if (lastSession?.track) restoreLastSession(lastSession);
      });
      void loadDownloads();
    }
  }, [user, loadPreferences, loadDownloads, restoreLastSession]);

  if (!checked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#07070b]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    if (window.location.pathname === '/downloads') {
      return (
        <AppErrorBoundary>
          <Suspense fallback={<PageLoader />}>
            <AppDownloadPage />
          </Suspense>
        </AppErrorBoundary>
      );
    }
    return <LoginPage />;
  }

  return (
    <AppErrorBoundary>
      <BrowserRouter>
        <BackNavigationBridge />
        <PersistentPlaybackBridge />
        <AppAutoUpdater />
        <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/downloads" element={<AppDownloadPage />} />
          <Route element={<AppShell />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/explore" element={<ExplorePage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/radio" element={<RadioPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/playlists" element={<PlaylistsPage />} />
            <Route path="/playlist/:id" element={<PlaylistDetailPage />} />
            <Route path="/albums" element={<AlbumsPage />} />
            <Route path="/album/:id" element={<AlbumDetailPage />} />
            <Route path="/artists" element={<ArtistsPage />} />
            <Route path="/artist/:id" element={<ArtistDetailPage />} />
            <Route path="/external-playlist/:id" element={<ExternalPlaylistDetailPage />} />
            <Route path="/liked" element={<LikedSongsPage />} />
            <Route path="/offline" element={<DownloadsPage />} />
            <Route path="/recent" element={<HistoryPage recentOnly />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/share/track/:provider/:providerTrackId" element={<ShareTrackResolver />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      </BrowserRouter>
    </AppErrorBoundary>
  );
}

export default App;
