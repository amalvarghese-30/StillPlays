# StillWorks Music — Upgrade Audit & Architecture Findings

**Date:** 2026-12-10  
**Scope:** Full-stack audit of `/home/stillworks/apps/stillworks-music` (React/Vite client, Fastify/MongoDB server, Android wrapper, PWA/offline storage, and recommendation engine).

## 1. Security & Repository Hygiene Findings
- **Root `.gitignore` missing:** Added root `.gitignore` excluding `node_modules/`, `dist/`, `build/`, `.gradle/`, `*.apk`, `*.aab`, `.env`, `storage/`, and logs.
- **Secret rotation requirement:** Because `server/.env` existed in the local/archive workspace, any database credentials, session signing secrets, or OAuth client secrets from earlier distributions must be rotated before public/open-source distribution, and `server/.env.example` must be used as the sole template.
- **Hard-coded binary paths:** `YouTubeMusicPlayback.ts` referenced `/home/stillworks/.local/bin/yt-dlp`; all binary/storage paths should be environment-driven (`YTDLP_BIN`, `STORAGE_ROOT`) with graceful fallback when absent.

## 2. Playback State Machine & Provider Findings
- **State accuracy:** `usePlayerStore.ts` previously set `isPlaying: true` even when `audio.play()` rejected, and lacked a request-cancellation token for rapid track switches.
- **Offline fallback:** Missing/corrupted IndexedDB blobs could leave the player stuck in `isLoading: true` instead of falling back cleanly to online resolution or error state.
- **MediaSession:** `play` and `pause` handlers both called `togglePlayPause()` instead of explicit `play()` / `pause()`.
- **YouTube IFrame compliance:** `YouTubePlayerController.tsx` used a `1x1` off-screen host, violating YouTube IFrame API's minimum `200x200` viewport guideline.
- **JioSaavn matching:** `JioSaavnPlayback.ts` picked the first YouTube search candidate without scoring title/artist/duration/version similarity.
- **Provider truthfulness & downloads:** `useDownloadStore.ts` attempted downloads regardless of `downloadAvailability`; third-party streams must not be misrepresented as authorized offline downloads.

## 3. Seeking, Gestures & Mobile UI Findings
- **Scrubbing:** Range inputs in `NowPlayingModal.tsx` and `MiniPlayer.tsx` committed `seek()` on every `onChange` without a local drag draft state, causing thumb jitter during `timeupdate`.
- **Gesture conflicts:** Whole-modal touch handlers in `NowPlayingModal.tsx` intercepted slider/volume/lyrics drags as track skips or dismisses.
- **Short-screen layout:** Large fixed artwork heights crowded title/artist/controls on compact viewports (`<= 667px` height) and landscape phones.

## 4. Playlists & Imports Findings
- **Missing add-to-playlist on mobile/detail:** `PlaylistDetailPage.tsx` omitted `onAddToPlaylist` on `TrackRow`, and `TrackRow.tsx` hid the add button below `sm`.
- **Model separation:** `Playlist` lacked `originType` (`created` vs `imported`), `sourceProvider`, `sourcePlaylistUrl`, `importedAt`, and match counts.
- **Import safety:** `PlaylistImportService.ts` used loose `hostname.includes()` checks instead of exact HTTPS allowlists and SSRF/private-IP guards, and lacked candidate confidence review.

## 5. Recommendation Engine Findings
- **Single-seed bias:** `RecommendationService.ts` seeded primarily from `recentlyPlayed[0]`, causing short single-language sessions to overwrite long-term multi-language taste.
- **Missing feedback signals:** `ListeningHistory` lacked structured event types (`track_skipped_early`, `track_completed`, `track_disliked`, `artist_blocked`, `track_hidden`) and a persistent multi-dimensional `UserTasteProfile`.

## 6. Platform Findings (Android & iOS)
- **Android:** `android-app` relied on a hidden-WebView lifecycle workaround (`onWindowVisibilityChanged`) and `PLAYBACK_POSITION_UNKNOWN` in `StillWorksMediaService.java` rather than Media3 `ExoPlayer` / `MediaSessionService` for native audio.
- **iOS:** No native iOS (`AVAudioSession` / `AVPlayer`) target existed in the repository; browser/PWA iOS cannot guarantee background playback for YouTube iframe embeds.
