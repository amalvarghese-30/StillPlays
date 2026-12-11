# StillWorks Music — API & Database Audit

- **API Inventory:** 69 endpoints across 12 Fastify route modules + `app.ts`.
- **Verified (`server/src/__tests__/qa-api-db.test.ts` — 6/6 PASS):**
  - `GET /api/health` (`200`, `database.connected: true`)
  - `GET /api/playback/status` (`401` unauthenticated via `requireSignedInUser`)
  - `GET /api/admin/overview` (`401` unauthenticated, `403` non-admin via `requireAdmin`)
  - `POST /api/auth/login` (`401` on invalid credentials)
  - Playlist CRUD (`POST`, `GET`, `PUT`, `DELETE /api/playlists`) + cross-user data isolation (`404` when User B accesses User A's playlist)
  - `PUT/GET /api/preferences` persistence in MongoDB
  - `DELETE /api/search/history/:id` (added to fix `BUG-QA-001`)
  - `GET /api/stream/invalid_id_format` (`400` validation)
