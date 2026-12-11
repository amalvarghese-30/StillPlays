# StillWorks Music — API Inventory (69 Endpoints)

## Health & Binary
- `GET /api/health` — Public service + MongoDB health
- `GET /apk/download` — Public Android APK download (`storage/stillworks-play.apk`)

## Auth (`server/src/routes/auth.ts`)
- `GET /api/auth/sso-status`, `GET /api/auth/google`, `GET /api/auth/google/callback`, `POST /api/auth/app-session`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PUT /api/auth/password` (`requireAuth`)

## Playback & Streaming (`playback.ts`, `stream.ts`)
- `GET /api/playback/events` (SSE), `POST /api/playback/claim`, `POST /api/playback/release`, `GET /api/playback/status` (`requireSignedInUser`)
- `GET /api/stream/:id/info`, `GET /api/stream/:id` (Range 206 + `yt-dlp` cache) (`requireAuth`), `GET /api/artwork/:filename`

## Search & Discovery (`search.ts`, `discovery.ts`, `providers.ts`)
- `GET /api/search`, `/songs`, `/albums`, `/artists`, `/playlists`, `/suggestions`, `/history`, `DELETE /api/search/history` (`requireAuth`)
- `GET /api/discovery/home`, `/explore`, `/radio`, `POST /api/recommendations/events`, `GET/PUT /api/recommendations/profile` (`requireAuth`)
- `GET /api/providers`, `/api/providers/:id/status`, `/api/providers/:id/capabilities` (`requireAuth`)

## Music, Playlists, History, Downloads, Share, Admin
- `music.ts`: `/api/songs` (list, get, like/unlike, lyrics get/put, recently-played), `/api/albums` (list, get, save/unsave), `/api/artists` (list, get, save/unsave), `/api/external-playlists/:id` (`requireAuth`)
- `playlists.ts`: `GET/POST /api/playlists`, `POST /api/playlists/import`, `GET/PUT/DELETE /api/playlists/:id`, `POST /api/playlists/:id/tracks`, `DELETE /api/playlists/:id/tracks/:itemId`, `PUT /api/playlists/:id/reorder` (`requireAuth`)
- `history.ts`: `GET/POST/DELETE /api/history`, `POST /api/analytics/heartbeat`, `GET/PUT /api/preferences` (`requireAuth`)
- `downloads.ts`: `GET/POST /api/downloads`, `DELETE /api/downloads/:id` (`requireAuth`)
- `share.ts`: `GET /share/track/:provider/:providerTrackId`, `GET /api/share/track/:provider/:providerTrackId` (public OG + metadata)
- `admin.ts`: `GET /api/admin/overview`, `GET/PUT /api/admin/sso`, `PUT/POST /api/admin/providers/:id[/test]`, `POST /api/admin/upload`, `POST /api/admin/scan`, `GET /api/admin/scan/status`, `PUT/DELETE /api/admin/songs/:id`, `GET/POST /api/admin/backups` (`requireAdmin`)
