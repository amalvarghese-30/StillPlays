# StillWorks Music — Mobile Audit

- **PWA:** `vite-plugin-pwa` generates `dist/sw.js` (38 precached entries, `manifest.webmanifest`).
- **Back Button Navigation:** `BackNavigationBridge` in `client/src/App.tsx` + `OnBackPressedCallback` in `MainActivity.java` handle `QueueDrawer` -> `NowPlayingModal` -> React Router `navigate(-1)` -> `moveTaskToBack(true)`.
- **Limitations:** Physical Android APK rebuild and physical iOS/Android lock-screen / Bluetooth / call-interruption testing are `NOT TESTED` on this headless VPS.
