# StillWorks Music — Known Issues & Environment Limitations (Baseline)

1. **Android APK Native Rebuild:** `gradle`, `java`, and the Android SDK are not installed on this VPS, so `android-app/` (`MainActivity.java` updates) cannot be compiled to `.apk` on this host.
2. **Headless Browser E2E (Playwright Chromium/WebKit):** Playwright binaries are installed, but Linux system shared libraries (`libatk-1.0.so.0`, etc.) are missing and `npx playwright install-deps` requires root.
3. **Missing CLI Tools:** `k6`, `lighthouse`, `zap.sh`, `maestro`, and `docker` are not installed on this VPS.
4. **Auth Endpoint Gap to Verify in Phase 6:** `POST /api/auth/login` vs registration/reset — verify if registration is intentionally disabled (`No public registration in v1`) and check `DELETE /api/search/history/:id` (called by `SearchPage.tsx` `removeHistoryItem` — need to verify if `DELETE /api/search/history/:id` exists on `server/src/routes/search.ts`!).
5. **APK `/api/stream/:id` & Playlist Cover / Download:** Verify `/api/downloads` error handling, `SearchPage` individual delete endpoint, and `rateLimit` / security headers at runtime.
