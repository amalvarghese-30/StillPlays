# StillPlays — Security Audit

- **Dependency Vulnerabilities (`npm audit --omit=dev --audit-level=high`):**
  - `server/`: **0 vulnerabilities** (upgraded `@fastify/static@11`, `mongoose@9.13.4`, `sharp@0.35.6`, `zod@4.6.7`, `music-metadata@13.2.2`).
  - `client/`: **0 vulnerabilities**.
- **P0 Auth & Isolation (`SEC-001` — RESOLVED):**
  - Removed `getWorkspaceUser()` anonymous fallback in `server/src/middleware/auth.ts`; all private endpoints now return HTTP `401` without a valid signed session cookie or Bearer token.
  - Added `profile.email_verified === false` rejection on Google OAuth account linking in `server/src/routes/auth.ts`.
  - Verified cross-user playlist isolation (`404`), expired/tampered token rejection (`401`), non-admin `/api/admin/*` rejection (`403`), and artwork path-traversal blocking (`400`).
- **SSRF & Headers:** `PlaylistImportService.ts` enforces HTTPS-only + `ALLOWED_IMPORT_HOSTS` + private-IP blocking (`isPrivateIp`). `@fastify/helmet` enforces CSP and `x-content-type-options: nosniff`; `@fastify/rate-limit` enforces 300 req/min (15 req/min on `/api/auth/login`).
- **Secret Scan:** 0 hardcoded API keys or credentials in `client/src/` or `server/src/`.
