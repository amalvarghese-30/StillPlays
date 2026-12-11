# StillPlays — Bug & Fix Register

| ID | Severity | Location | Root Cause | Fix & Regression Test | Status |
|---|---|---|---|---|---|
| `BUG-QA-001` | **P2** | `server/src/routes/search.ts` | Missing `DELETE /api/search/history/:id` | Added route scoped to `userId`; verified in `qa-api-db.test.ts` | **Fixed** |
| `BUG-QA-002` | **P1** | `useDownloadStore.ts`, `TrackRow.tsx` | `downloadAvailability !== 'authorized'` blocked `/api/stream/:id` | Enabled stream download + retryable error UI; verified in `useDownloadStore.test.ts` | **Fixed** |
| `BUG-QA-003` | **P1** | `App.tsx`, `MainActivity.java` | No `ErrorBoundary`, no `onRenderProcessGone`, Back closed app | Added `AppErrorBoundary`, `BackNavigationBridge`, `onRenderProcessGone`, APK v1.1.0 | **Fixed** |
| `BUG-QA-004` / `SEC-001` | **P0** | `server/src/middleware/auth.ts` | `requireAuth` fell back to `getWorkspaceUser()` when unauthenticated | Removed fallback; strict `401` verified in `qa-api-db.test.ts` | **Fixed** |
| `BUG-QA-005` | **P2** | `server/src/routes/stream.ts` | Suffix range `Range: bytes=-4` returned `bytes 0-4` instead of last 4 bytes | Added RFC 9110 suffix-range math; verified `bytes 12-15/16` in `qa-api-db.test.ts` | **Fixed** |
| `BUG-QA-006` | **P2** | `AudioVisualizer.tsx`, `NowPlayingModal.tsx` | Canvas `1×1` size & `ctx.roundRect` crash on older Android WebView | Added `ResizeObserver`, `fillRect` fallback, `scale-[1.42]` ring | **Fixed** |
