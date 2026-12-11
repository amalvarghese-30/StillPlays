# StillWorks Music

**Your music. Your space. Your experience.**  
Production Domain: `https://play.stillworks.in`

StillWorks Music is a self-hosted, mobile-first Progressive Web App (PWA) music streaming platform unifying **YouTube Music**, **JioSaavn**, and a private **Local Music Library** with an artwork-reactive ambient live background, 4 visualizer modes, Audio Studio EQ, Media Session background controls, and authorized offline downloads.

## Project Structure

- `client/` — React 19 + TypeScript + Vite + Tailwind CSS + Zustand + Workbox PWA
- `server/` — Fastify + TypeScript + Mongoose + `youtubei.js` + `music-metadata` + `sharp`
- `storage/local-music/` — Private local audio storage (MP3, FLAC, WAV, AAC, M4A, OGG, OPUS)
- `storage/artwork/` — Extracted & optimized album artwork
- `storage/backups/` — MongoDB JSON export backups
- `docs/` — Deployment, environment, backup, troubleshooting, and provider documentation

## Quick Commands

```bash
# Backend
cd /home/stillworks/apps/stillworks-music/server
npm run build
npm run init-admin
npm test

# Frontend
cd /home/stillworks/apps/stillworks-music/client
npm run build

# PM2
pm2 start /home/stillworks/apps/stillworks-music/ecosystem.config.cjs
pm2 save
```
