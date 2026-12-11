# StillWorks Music — Deployment & Operations Guide

## 1. Environment Configuration
1. Copy `server/.env.example` to `server/.env`.
2. Rotate and populate all secrets before public deployment:
   - `MONGODB_URI`: MongoDB connection string (keep bound to `127.0.0.1` or private network).
   - `SESSION_SECRET`: 64+ character random hex string (`openssl rand -hex 32`).
   - `PUBLIC_ORIGIN`: `https://play.stillworks.in`
   - `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (optional for Google SSO).
   - `AUDIO_CACHE_DIR` / `YTDLP_BIN` (environment-driven paths; optional).
3. Never commit `server/.env` or expose it in archives.

## 2. Reproducible Build & Migration Commands
```bash
# 1. Install dependencies
cd server && npm ci
cd ../client && npm ci

# 2. Run idempotent database migration (safe on existing data)
cd ../server && npm run migrate

# 3. Typecheck, test, and build
cd ../server && npm run typecheck && npm test && npm run build
cd ../client && npm run typecheck && npm run build
```

## 3. Staging & PM2 Service Control (Isolated)
Restart **only** `stillworks-music`—never run `pm2 restart all` or `pm2 stop all` on a shared VPS:
```bash
pm2 restart stillworks-music
```

## 4. Health & Smoke Checks
```bash
curl -fsS https://play.stillworks.in/api/health
curl -fsS https://play.stillworks.in/api/auth/sso-status
```

## 5. Database Backup & Restore
```bash
cd /home/stillworks/apps/stillworks-music/server && npm run backup
```

## 6. Rollback Procedure
1. Restore the previous release build/commit (`git checkout <previous-tag>`).
2. Re-run `npm run build` in `server/` and `client/`.
3. Restart only this service: `pm2 restart stillworks-music`.
4. Verify `GET /api/health` returns `200` and `status: "ok"`.
