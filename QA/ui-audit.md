# StillWorks Music — UI & Accessibility Audit

- **Tested Screens & Components (Vitest + RTL):** `NowPlayingModal`, `SearchPage`, `DownloadsPage`, `TrackRow`.
- **Verified Behaviors:**
  - `NowPlayingModal`: context header (`Playing from <Collection>`), Car Mode oversized UI toggle, Sleep Timer sheet (`5m..1h`, `End of track`), Share sheet with `?at=<seconds>` timestamp checkbox.
  - `SearchPage`: Mood & Genre tile grid updates search query cleanly.
  - `DownloadsPage`: Streaming/Download quality selects, Wi-Fi Only toggle, Downloaded Audio vs Cache breakdown, Clear Cache button.
  - `TrackRow`: Add to Queue, Like, Download retry state, swipe gestures.
- **Playwright Live DOM / Visual / axe-core Scans:** **BLOCKED** on VPS (`libatk-1.0.so.0` missing for headless Chromium).
- **Accessibility Notes:** Semantic `<button>` / `aria-label` attributes verified on primary player, track row, and downloads controls; keyboard shortcuts (`Space`, `ArrowLeft/Right`, `M`, `L`, `Q`, `Escape`) wired in `NowPlayingModal`.
