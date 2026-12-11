# StillWorks Music — Application Feature Map

| Domain | Feature | Primary Files | Status |
|---|---|---|---|
| **Auth** | Google SSO + App Deep-Link Token + Password Login/Logout | `auth.ts`, `LoginPage.tsx`, `useAuthStore.ts` | Implemented |
| **Playback** | Unified `AudioEngine` + YT IFrame + Android Media3 Native Bridge | `AudioEngine.ts`, `YouTubePlayerController.tsx`, `usePlayerStore.ts` | Implemented |
| **Queue** | Priority `Next in Queue` vs `Next from: <Context>`, Reorder, Undo | `usePlayerStore.ts`, `QueueDrawer.tsx` | Implemented |
| **Now Playing** | Dynamic Backdrop, Artwork Swipe Preview, Car Mode, Sleep Timer, Output Switcher, Speed | `NowPlayingModal.tsx`, `AudioVisualizer.tsx` | Implemented |
| **Lyrics** | Synced LRC Tap-to-Seek, Import `.lrc`, Edit, Shareable Lyric Card | `LyricsPanel.tsx`, `music.ts` | Implemented |
| **Search** | Multi-provider (`local`, `youtube`, `jiosaavn`), Top Result, Recent `×`, Mood Tiles | `SearchPage.tsx`, `search.ts` | Implemented |
| **Discovery** | Quick-Access Grid, Quick Filters, Daily Mixes, Personal Radio | `HomePage.tsx`, `ExplorePage.tsx`, `RadioPage.tsx`, `discovery.ts` | Implemented |
| **Playlists** | Create, Edit, Pin, Folders, Duplicate, In-Playlist Search/Sort, Enhance, Bulk Actions, Import | `PlaylistsPage.tsx`, `PlaylistDetailPage.tsx`, `ImportPlaylistSection.tsx`, `playlists.ts` | Implemented |
| **Offline** | Solo & Playlist Download via `/api/stream/:id`, IndexedDB vault, Wi-Fi Only, Clear Cache | `useDownloadStore.ts`, `DownloadsPage.tsx`, `offlineStorage.ts` | Implemented |
| **Sharing** | Deep links `play.stillworks.in/share/track/...` with OG tags & `?at=<sec>` timestamp | `share.ts`, `utils/share.ts`, `App.tsx` | Implemented |
| **Admin** | Analytics overview, SSO config, Provider test, Local upload/scan, DB backup | `AdminPage.tsx`, `admin.ts` | Implemented |
