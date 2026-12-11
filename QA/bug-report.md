# StillWorks Music — Bug & Regression Report

## Bugs Identified & Fixed
| ID | Severity | Component | Description | Root Cause | Fix & Regression Test |
|---|---|---|---|---|---|
| `BUG-QA-001` | **P2** | `server/src/routes/search.ts` | Individual recent search `×` delete failed (`404`) | `DELETE /api/search/history/:id` route was missing on server | Added `DELETE /api/search/history/:id` scoped to `userId`; verified in `qa-api-db.test.ts` |
| `BUG-QA-002` | **P1** | `useDownloadStore.ts`, `TrackRow.tsx`, `PlaylistDetailPage.tsx` | Solo & playlist downloads rejected non-local tracks & stuck on error | `downloadAvailability !== 'authorized'` guard blocked `/api/stream/:id` | Enabled stream download for all providers + retryable error state; verified in `useDownloadStore.test.ts` |
| `BUG-QA-003` | **P1** | `App.tsx`, `MainActivity.java` | Frequent crashes & Back button closing app instead of navigating back | Missing `ErrorBoundary`, unthrottled download state updates, no `onRenderProcessGone`, no JS back bridge | Added `AppErrorBoundary`, `BackNavigationBridge`, throttled progress, `onRenderProcessGone` |

## Remaining Open Findings
- **P1 Security (`SEC-001`):** `requireAuth` in `server/src/middleware/auth.ts` falls back to `getWorkspaceUser()` when no session cookie is present. Recommended: require a valid session cookie on all user-data endpoints (`requireSignedInUser`) once frictionless guest mode is no longer desired.
- **P2 Native APK Rebuild:** `android-app/MainActivity.java` updates require rebuilding `storage/stillworks-play.apk` on a host with Gradle + Android SDK.
