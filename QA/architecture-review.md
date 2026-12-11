# StillPlays / StillWorks Music — Architecture Review

- **Baseline Commit SHA:** `d382a1505eb17ac1ce8f4c076ca5ccfff98b034f`
- **Production Domain:** `https://play.stillworks.in` (`127.0.0.1:4010`, PM2 `stillworks-music`)

```
[Client: React 19 + Vite 6 + Zustand + PWA (sw.js)]
   ├── Web / PWA Browser ──▶ AudioEngine.ts (HTMLAudio + Web Audio EQ/FFT) + YT IFrame
   └── Android APK (v1.1.0 WebView) ──▶ StillWorksNative ──▶ StillWorksMediaService (Media3 ExoPlayer)
          │
          ▼ HTTPS / Cloudflare Tunnel
[Server: Fastify 5 + TypeScript + Mongoose 9]
   ├── Auth & Session (requireAuth / requireSignedInUser / requireAdmin)
   ├── Providers (YouTube Music / JioSaavn / Local Vault)
   ├── Streaming (/api/stream/:id with RFC 9110 206 Byte Ranges + yt-dlp cache)
   └── MongoDB (stillworks_music, 18 models)
```

## Platform Status
- **Web / PWA (`client/`):** Complete, built (`dist/` + `sw.js`).
- **Backend (`server/`):** Complete, built (`dist/`), running under PM2.
- **Android (`android-app/`):** Complete WebView + Media3 `MediaSessionService` (`StillWorks-Play.apk` v1.1.0 built & served at `/apk/download`).
- **iOS (`ios-app/`):** Incomplete native Swift skeleton (`Info.plist`, `StillWorksAudioPlayer.swift`, `README.md` only — no `.xcodeproj` or `WKWebView` app target). iOS users currently use the Safari PWA.
