# StillPlays — Authentication & User Isolation Audit

## P0 Finding Fixed (`SEC-001` / `BUG-QA-004`)
- **File:** `server/src/middleware/auth.ts`
- **Root Cause:** `requireAuth` previously fell back to `getWorkspaceUser()` when no session cookie or Bearer token was provided, allowing anonymous callers to access the primary workspace user's private endpoints.
- **Fix Applied:** Removed `getWorkspaceUser()` and `cachedWorkspaceUser` completely. `requireAuth` now strictly calls `extractAuthUser(request)` and returns HTTP `401` (`Authentication required`) if no valid signed session exists.
- **OAuth Account Linking Hardening:** Added `profile.email_verified === false` rejection in `server/src/routes/auth.ts` (`/api/auth/google/callback`).
- **Intentionally Public Endpoints:** `GET /api/health`, `GET /apk/download`, `GET /api/auth/sso-status`, `GET /api/auth/google*`, `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/app-session`, `GET /api/auth/me` (returns 401 when unauth), `GET /share/track/*`, `GET /api/share/track/*`, `GET /api/artwork/:filename`.
- **Verified Tests (`server/src/__tests__/qa-api-db.test.ts`):**
  - Unauthenticated `/api/playlists`, `/api/songs`, `/api/preferences`, `/api/downloads`, `/api/playback/status`, `/api/admin/overview` -> all `401`.
  - Valid Bearer token -> `200`; expired & tampered tokens -> `401`.
  - Logout clears `sw_play_session` cookie.
  - Non-admin user on `/api/admin/overview` -> `403`.
  - User B accessing/deleting User A's playlist -> `404`.
  - Password change rejects incorrect current password (`400`) and accepts valid current password (`200`).
