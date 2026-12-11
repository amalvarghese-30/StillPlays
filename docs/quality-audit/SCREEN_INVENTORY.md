# StillWorks Music — Screen Inventory

| Screen / Surface | Route / Entry | Primary Purpose | Mobile / Desktop Notes |
|---|---|---|---|
| Login Screen | `/login` | Google SSO auth with ambient background video | Glassmorphic card, responsive video crop |
| Home | `/` | Personalized greeting, Quick-Access 2-col grid, Quick Filters, Daily Mixes 1–5, Discover Weekly / Release Radar, Recent | 2-col compact top grid on mobile & desktop |
| Explore / Radio | `/explore` | Moods, genres, radio stations | Responsive grid |
| Search | `/search` | Instant search-as-you-type, Top Result hero, Recent Searches (`×`/Clear All), Category & Mood Browse Grid | Debounced + provider filters |
| Library | `/library` | Collections, Saved Albums, Artists, Downloads, Pinned items | Clear separation of My Playlists vs Imported Playlists |
| Playlists | `/playlists` | Manage user playlists, folders, pins, duplicate, cover customization | Direct Play/Shuffle + Folder grouping |
| Playlist Detail | `/playlists/:id` | Track list, in-playlist search & sort, Enhance/Smart Shuffle, multi-select bulk actions, 1-tap download | Sticky search/sort bar |
| Import Playlist | `/import` | Dedicated import flow for external playlist links | Separated from browsing imported playlists |
| Downloads & Storage | `/downloads` | Offline tracks, Wi-Fi Only toggle, Streaming vs Download quality, Storage Manager + Clear Cache | Offline Mode filtering |
| Recently Played | `/history` | History grouped by Today, Yesterday, Last Week | Exact play context |
| Liked Songs | `/liked` | Favorited tracks | Swipe/tap heart sync |
| Settings & Audio Studio | `/settings` | EQ, Crossfade (0–12s), Volume Normalization, Speed, Theme, Storage Manager | Web Audio disabled cleanly on iOS |
| Mini-Player | Persistent bar | 2px progress hairline, artwork, title/artist, Play/Pause/Next, tap to expand | Positioned above bottom nav on mobile |
| Now Playing Modal | Full-screen overlay | Artwork swipe preview, Context Header, Car Mode toggle, Sleep Timer badge, Synced Lyrics + Lyric Card share, Output Switcher | Stable viewport (`100dvh`), safe-area bottom |
| Queue Drawer | Slide-over / sheet | Priority "Next in Queue" vs "Next from: <context>", drag/reorder/clear | Accessible from Mini-Player & Now Playing |
| Share Deep Link | `/share/:token` | Resolves shared track/playlist with optional `?t=<seconds>` timestamp | Auto-seeks to timestamp on load |
