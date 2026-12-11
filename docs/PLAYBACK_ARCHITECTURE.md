# StillWorks Music — Playback Architecture

## 1. Authoritative State Machine
`usePlayerStore.ts` maintains one authoritative `playbackStatus`:
`idle` → `resolving` → `loading` → `buffering` → `playing` / `paused` / `ended` / `unavailable` / `error`.

- `isPlaying` is derived strictly from actual `HTMLAudioElement` or YouTube IFrame `PLAYING` events—never optimistically assumed before playback starts.
- Every `playTrack()` increments `playRequestSeq` and creates an `AbortController` so rapid track taps cancel/ignore stale resolutions.
- If a track marked downloaded is missing or unreadable in IndexedDB, `playTrack()` revokes the stale blob URL and falls through to online source resolution.
- Media Session handlers wire `play` to explicit `play()` and `pause` to explicit `pause()` (never toggle).

## 2. Capability Matrix & Restrictions
| Provider / Source | Playback Type | Seek | Web Audio / EQ | Offline Download | Background Playback |
|---|---|---|---|---|---|
| Local Vault (`local`) | `native-audio` (HTTP 206 Range) | Supported | Supported (disabled on iOS for CoreAudio stability) | Authorized | Full (Browser/PWA + Android Media3 + iOS AVPlayer) |
| Offline IndexedDB (`local-blob`) | `native-audio` (Blob URL) | Supported | Supported (non-iOS) | Saved locally | Full |
| YouTube Music (`youtube`) | `youtube-embed` (≥200×200 IFrame host) | Supported | Unsupported | Unsupported | Foreground/browser-dependent (not guaranteed when iPhone locks) |
| JioSaavn (`jiosaavn`) | Candidate-scored match (`score >= 0.55`) → `youtube-embed` or `external-only` | Supported when matched | Unsupported | Unsupported | Foreground/browser-dependent |

## 3. Native Platform Ownership
- **Android (`android-app`):** `StillWorksMediaService` extends AndroidX Media3 `MediaSessionService` with `ExoPlayer`, `AudioAttributes` (`USAGE_MEDIA`, `CONTENT_TYPE_MUSIC`), audio-focus/noisy handling, and lock-screen/notification controls.
- **iOS (`ios-app`):** `StillWorksAudioPlayer.swift` provides `AVPlayer`, `AVAudioSession (.playback)`, `MPNowPlayingInfoCenter`, and `MPRemoteCommandCenter` for authorized remote and local audio. *(Note: iOS compilation requires macOS/Xcode.)*
