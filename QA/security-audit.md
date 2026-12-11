# StillWorks Music — Security Audit

- **Dependency Vulnerabilities (`npm audit --omit=dev`):**
  - `server/`: **0 vulnerabilities** (`QA/security/server-npm-audit.json`)
  - `client/`: **0 vulnerabilities** (`QA/security/client-npm-audit.json`)
- **Secret Scan:** 0 hardcoded API keys or credentials in `client/src/` or `server/src/`.
- **Security Headers (`@fastify/helmet`):** Verified `x-content-type-options: nosniff` and `content-security-policy` on `/api/health`.
- **Rate Limiting (`@fastify/rate-limit`):** Verified `300 req/min` enforcement during load benchmark.
- **Finding `SEC-001` (High / P1):** `requireAuth` in `server/src/middleware/auth.ts` falls back to `getWorkspaceUser()` when no session cookie is sent. While `requireSignedInUser` and `requireAdmin` strictly return `401`/`403`, endpoints using `requireAuth` allow unauthenticated callers to access the default workspace profile's playlists/preferences.
