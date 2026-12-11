# StillWorks Music — Project Inventory (Phase 1)

## 1. Architecture & Tech Stack
- **Frontend (`client/`):** React 19.0, Vite 6.1.1 (build 6.4.6), TypeScript 5.7.3, Tailwind CSS 3.4.17, React Router 7.2.0, Zustand 5.0.3, Lucide React 0.475.0, Framer Motion 12.0.0, `vite-plugin-pwa` 0.21.1 (Workbox `generateSW`, 38 precached entries).
- **Backend (`server/`):** Node.js v24.23.0, Fastify 5.2.1, TypeScript 5.7.3, Mongoose 8.10.1, `youtubei.js` 18.3.0, `music-metadata` 10.6.3, `sharp` 0.33.5, `zod` 3.24.2, `yt-dlp` 2026.12.06.
- **Database:** MongoDB (`stillworks_music`), 18 Mongoose models in `server/src/models/`.
- **Mobile (`android-app/`):** Native Android WebView + Media3 ExoPlayer `MediaSessionService` (`MainActivity.java`, `StillWorksWebView.java`, `StillWorksMediaService.java`). No native iOS target (served as PWA/Safari web app).
- **Production Deployment:** PM2 process `stillworks-music` (`127.0.0.1:4010`), proxied via Cloudflare Tunnel to `https://play.stillworks.in`.

## 2. Frontend Inventory (`client/src/`)
- **Pages (13):** `LoginPage`, `HomePage`, `ExplorePage`, `SearchPage`, `RadioPage`, `LibraryPage`, `PlaylistsPage`, `PlaylistDetailPage`, `DownloadsPage`, `CatalogPages` (`AlbumsPage`, `AlbumDetailPage`, `ArtistsPage`, `ArtistDetailPage`, `ExternalPlaylistDetailPage`, `LikedSongsPage`, `HistoryPage`), `SettingsPage`, `AdminPage`, `AboutPage`.
- **Stores (4):** `useAuthStore`, `usePlayerStore`, `usePreferencesStore`, `useDownloadStore`.
- **Player & Audio Engine (`client/src/player/`):** `AudioEngine.ts` (persistent `HTMLAudioElement`, Web Audio 5-band EQ/bass/treble/gain/analyser disabled on iOS, Media Session API), `YouTubePlayerController.tsx` (`PersistentPlaybackBridge`, hidden 200x200 YT IFrame, SSE single-device lock, `StillWorksNative` bridge).
- **Components (11):** `LiveAmbientBackground`, `StillWorksLogo`, `MediaCard`, `PlaylistPickerModal`, `TrackRow`, `LyricsPanel`, `MiniPlayer`, `NowPlayingModal`, `QueueDrawer`, `ImportPlaylistSection`, `AudioVisualizer`.

## 3. Existing Tests
- `server/src/__tests__/core.test.ts` (5 tests: auth password hashing, provider registry)
- `server/src/__tests__/upgrade.test.ts` (6 tests: playlist import, recommendation scoring, share metadata)
- `client/src/stores/usePlayerStore.test.ts` (3 tests)
- `client/src/stores/useDownloadStore.test.ts` (2 tests)
- `client/src/components/common/TrackRow.test.tsx` (1 test)
