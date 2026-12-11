# StillWorks Music — Music Player & Mobile Audit

- **Architecture:** Persistent `HTMLAudioElement` (`AudioEngine.ts`) + off-screen YouTube IFrame (`YouTubePlayerController.tsx`) + Android Media3 `StillWorksMediaService` (`StillWorksNative` JS bridge).
- **Verified Player State Machine (`usePlayerStore.test.ts`, `qa-journeys.test.tsx`):**
  - Priority queue (`priorityQueue` / `Next in Queue`) separated from collection context (`queue` / `Next from: <Context>`).
  - Shuffle, Repeat (`off` -> `all` -> `one`), Mute/Unmute, Sleep Timer (`5m–1h`, `end-of-track`), and `playbackContext` navigation.
- **Mobile & Android Native (`android-app/`):**
  - `MainActivity.java`: updated with `onRenderProcessGone` crash recovery, `try/catch` around `startForegroundService`, and `window.__stillworksHandleBack()` integration.
  - **Physical Android / iOS Device Audio & Lock Screen:** `NOT TESTED` (no physical mobile device or macOS/Xcode attached to VPS; APK rebuild requires Gradle + Android SDK).
