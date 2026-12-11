# StillPlays — Offline Storage Audit

- **Storage Backends (`client/src/services/offlineStorage.ts` & `useDownloadStore.ts`):**
  - **Audio Blobs:** IndexedDB (`stillworks_offline_v1`), requested with `navigator.storage.persist()`.
  - **App Shell & Artwork Cache:** Workbox `sw.js` (`41` precached entries, `navigateFallbackDenylist: [/^\/api\//, /^\/apk\//, /^\/share\//]`).
  - **Clear Cache (`DownloadsPage.tsx`):** Deletes `window.caches` entries without touching IndexedDB downloaded audio.
- **Verified Behaviors (`useDownloadStore.test.ts`, `qa-journeys.test.tsx`):**
  - Solo & playlist batch downloads via `/api/stream/:id` with throttled progress updates and retryable error states.
  - Wi-Fi Only guard, Streaming vs Download quality selectors, and Offline Mode view.
