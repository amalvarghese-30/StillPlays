# StillWorks Music — Interaction Matrix

| ID | Control | Screen | Expected Action & State Change | Persistence / API | Status |
|---|---|---|---|---|---|
| `PLAYER-SEEK-001` | Progress seek slider | Now Playing | Drag/tap updates `seek(sec)` smoothly without triggering swipe | `usePlayerStore` + `AudioEngine` / YT IFrame | Target |
| `PLAYER-SWIPE-002` | Artwork swipe card | Now Playing | Horizontal swipe shows adjacent artwork preview; release changes track | `usePlayerStore.next()` / `prev()` | Target |
| `PLAYER-SLEEP-003` | Sleep Timer menu | Now Playing | Sets `end-of-track` or 5m–60m timer with live countdown badge | `usePlayerStore.setSleepTimer()` | Target |
| `PLAYER-CAR-004` | Car Mode toggle | Now Playing | Switches to simplified high-contrast oversized controls | Local state / prefs | Target |
| `PLAYER-OUTPUT-005` | Audio Output Switcher | Now Playing | Opens device picker sheet (`This Phone`, `Bluetooth`, `Desktop`) | `navigator.mediaDevices` / `setSinkId` | Target |
| `ROW-SWIPE-006` | TrackRow swipe gestures | Any list | Swipe right → Add to Queue (green flash); Swipe left → Quick Like | `usePlayerStore` + `/api/library/like` | Target |
| `LYRIC-SEEK-007` | Synced lyric line | Lyrics Panel | Tap line → `seek(line.time)`; multi-select 1–4 lines → Lyric Card | `LyricsPanel.tsx` | Target |
| `SHARE-TS-008` | Timestamp share toggle | Share / Now Playing | Appends `?t=<seconds>` to `play.stillworks.in/share/...` | `ShareTrackResolver` | Target |
| `HOME-GRID-009` | Quick-Access 2-col grid | Home | 1-tap play/open pinned or recent playlist/Liked Songs | `HomePage.tsx` | Target |
| `HOME-FILTER-010` | Quick Filter pills | Home | Filters feed (`All`, `Music`, `Radio`, mood/language) | `HomePage.tsx` | Target |
| `SEARCH-TOP-011` | Top Result & Recent `×` | Search | Shows Top Result hero; removes individual recent search or clears all | `SearchPage.tsx` + localStorage | Target |
| `PLAYLIST-FILTER-012` | Find & Sort in playlist | Playlist Detail | Filters tracks & sorts by Title/Artist/Album/Added/Duration | `PlaylistDetailPage.tsx` | Target |
| `PLAYLIST-ENHANCE-013` | Enhance / Smart Shuffle | Playlist Detail | Sprinkles recommended tracks with sparkle badge; keep or dismiss | `/api/discovery/recommendations` | Target |
| `PLAYLIST-BULK-014` | Multi-select bulk actions | Playlist Detail | Select multiple → Add to playlist, Remove, or Download | `PlaylistDetailPage.tsx` | Target |
| `OFFLINE-MGR-015` | Wi-Fi Only & Clear Cache | Downloads / Settings | Enforces Wi-Fi download guard; clears artwork cache while keeping offline audio | `usePreferencesStore` + Cache Storage | Target |
