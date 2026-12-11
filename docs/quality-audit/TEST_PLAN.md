# StillWorks Music — Test Plan

1. **Backend Unit & API Tests (`server/`):** `npm test` (Vitest) covering auth, playlists, recommendations, share links, and streaming range responses.
2. **Frontend Unit & Component Tests (`client/`):** `npm test` (Vitest + React Testing Library + jsdom) covering:
   - `usePlayerStore`: priority queue vs context queue, sleep timer, normalization presets, crossfade/playback speed settings.
   - `TrackRow`: swipe-right Add to Queue, swipe-left Quick Like, micro-scale feedback.
   - `SearchPage`: Top Result hero, Recent Searches individual `×` and Clear All, Category & Mood grid.
   - `PlaylistDetailPage`: Find-in-playlist search, sorting, multi-select bulk actions, Enhance/Smart Shuffle.
3. **TypeScript & Production Build Gates:**
   - `server`: `npm run typecheck && npm run build`
   - `client`: `npm run typecheck && npm run build`
4. **Live Browser E2E & Accessibility (`client/e2e/`):**
   - Playwright Chromium Desktop (`1440×900`), Chromium Mobile (`360×800`), WebKit iPhone (`390×844`) against running server (`http://127.0.0.1:4010`), plus `@axe-core/playwright` WCAG 2.2 AA scans.
