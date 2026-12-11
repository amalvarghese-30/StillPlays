# StillWorks Music — Accessibility Audit

- **Automated RTL / Keyboard Checks:**
  - Verified `aria-label` and `role="button"` on `TrackRow`, `NowPlayingModal` (Car Mode, Sleep Timer, Share), `DownloadsPage` (`Streaming quality`, `Download quality`, `Clear Cache`).
- **Playwright + `@axe-core/playwright` (`client/e2e/app.spec.ts`):**
  - `BLOCKED` on this VPS due to missing `libatk-1.0.so.0` shared library for headless Chromium.
