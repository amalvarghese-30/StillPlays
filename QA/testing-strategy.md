# StillWorks Music — Testing Strategy

1. **Static & Type Safety:** `tsc --noEmit` on both `server/` and `client/`.
2. **Backend API & DB Integration (`server/`):** Vitest + Fastify `app.inject()` against isolated test user/records (without touching production user data), verifying status codes, auth enforcement (`401` unauthenticated, `403` non-admin on `/api/admin/*`), Zod input validation (`400`), CRUD persistence, and `/api/stream/:id` Range headers.
3. **Frontend Unit & Component Tests (`client/`):** Vitest + React Testing Library + jsdom covering `usePlayerStore`, `useDownloadStore`, `TrackRow`, `NowPlayingModal`, `SearchPage`, and `PlaylistDetailPage`.
4. **Performance & Load Testing:** Node/autocannon or custom concurrent HTTP benchmark against `127.0.0.1:4010` (1, 5, 10, 25, 50 concurrent virtual users) + Vite bundle analysis (since `k6` and `lighthouse` are not installed globally on this VPS).
5. **Security Audit:** `npm audit` on `server/` and `client/`, secret/PII scan, HTTP security header verification (`@fastify/helmet` CSP, HSTS/X-Content-Type-Options/X-Frame-Options), CORS & auth isolation tests.
6. **Continuous QA:** Documented npm scripts + `.github/workflows/qa.yml`.
