# StillPlays — Provider Integration & Compliance Audit

| Provider | Catalogue Search | Metadata / Artwork | Playback Method | Metadata `downloadAvailability` |
|---|---|---|---|---|
| **Local Vault** | `PASS` | `music-metadata` + `sharp` | Direct `/api/stream/local:*` (206 Range) | `authorized` |
| **YouTube Music** | `youtubei.js` | `youtubei.js` | YT IFrame + `/api/stream/youtube:*` (`yt-dlp` cache) | `unavailable` (3rd-party) |
| **JioSaavn** | JioSaavn JSON API | JioSaavn API | Direct preview / resolved stream + `/api/stream/jiosaavn:*` | `unavailable` (3rd-party) |

## Compliance & Reliability Notes
- **Third-Party Labelling:** Provider metadata (`YouTubeMusicProvider`, `JioSaavnProvider`) strictly marks `downloadAvailability: 'unavailable'`, while `LocalMusicProvider` marks `'authorized'`.
- **Circuit Breakers & Deduplication:** `CircuitBreaker.ts` isolates provider outages; `RecommendationService` and `PlaylistImportService` score candidate matches and enforce HTTPS + private-IP SSRF blocking (`ALLOWED_IMPORT_HOSTS`, `isPrivateIp`).
