# StillPlays — Android Native Audit (`android-app/`)

- **Build & Packaging:** `compileSdk 35`, `minSdk 24`, `targetSdk 35`, `versionCode 2` (`1.1.0`), Media3 `1.4.1` (`ExoPlayer` + `MediaSessionService`).
- **Release APK Built:** `storage/stillworks-play.apk` (`5,465,663` bytes), served at `https://play.stillworks.in/apk/download` (`HTTP/2 200`).
- **Fixes Applied in `MainActivity.java`:**
  - `onRenderProcessGone` WebView recovery on OS memory pressure.
  - `OnBackPressedCallback` invoking `window.__stillworksHandleBack()` before `webView.goBack()` or `moveTaskToBack(true)`.
  - `try/catch` guards around `startForegroundService` / `startService` bridge calls.
- **Device Verification Status:** Physical-device lock-screen, incoming call, Bluetooth disconnect, and Doze testing remain `NOT TESTED` on this headless Linux VPS (no physical Android phone or emulator attached).
