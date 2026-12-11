# StillWorks Music — Project Baseline

- **Repository root:** `/home/stillworks/apps/stillworks-music`
- **Production URL:** `https://play.stillworks.in`
- **Local runtime / PM2 process:** `stillworks-music` (`127.0.0.1:4010`)
- **Frontend stack:** React 19, Vite 6.1.1, TypeScript 5.7.3, Tailwind CSS 3.4.17, Zustand 5.0.3, React Router 7.2.0, Lucide React, Framer Motion 12, `vite-plugin-pwa`
- **Backend stack:** Node.js v24.23.0, Fastify 5.2.1, TypeScript 5.7.3, Mongoose 8.10.1, `youtubei.js`, `music-metadata`, `sharp`, `zod`
- **Android wrapper:** `/home/stillworks/apps/stillworks-music/android-app` (AndroidX Media3 native wrapper, APK served at `/apk/download`)
- **iOS native target:** None (served as mobile PWA / Safari web app)
- **Installed `.agents/skills/`:** `web-design-guidelines`, `vercel-react-best-practices`, `vercel-composition-patterns`, plus `addyosmani/agent-skills` bundle
- **MCP config:** `/home/stillworks/apps/stillworks-music/.agents/mcp_config.json` (`playwright-chromium`, `playwright-webkit-iphone`, `maestro`)
- **Baseline checks:**
  - Server Vitest (`server/`): `11/11` passing prior to new feature slices
  - Client Vitest (`client/`): configured via `client/vitest.config.ts`
  - Playwright + `@axe-core/playwright`: configured via `client/playwright.config.ts`
