# StillWorks Music — iOS & Android Test Matrix

## 1. Automated Verification Status (Run on Linux VPS)
| Suite | Scope | Status |
|---|---|---|
| `server` TypeScript (`npm run typecheck`) | Backend routes, providers, models, ranker | Verified |
| `server` Vitest (`npm test`) | Auth, provider capabilities, LRC, candidate scoring, SSRF, taste profile ranker | Verified |
| `client` TypeScript & Vite (`npm run typecheck && npm run build`) | Player state machine, seek sliders, responsive UI, playlists | Verified |
| `android-app` Gradle (`assembleRelease`) | AndroidX Media3 `ExoPlayer` + `MediaSessionService` APK | Verified on Linux |
| `ios-app` Xcode (`xcodebuild`) | `StillWorksAudioPlayer.swift` (`AVPlayer` + `AVAudioSession`) | **Pending (macOS/Xcode required)** |

## 2. Manual Physical Device Verification Checklist
### Android Physical Devices (Chrome PWA & Native Media3 APK)
- [ ] Lock-screen & notification shade controls (Play, Pause, Next, Previous, Seek) for Local Vault audio.
- [ ] Phone call interruption, Doze/battery optimization, and Bluetooth headset connect/disconnect.
- [ ] Offline playback of authorized Local Vault downloads with Airplane Mode enabled.
- [ ] Responsive layout at 360px, 390px, 414px (portrait & landscape).

### iOS Physical Devices (Safari, Home Screen PWA, Native iOS Build on Mac)
- [ ] Native `AVPlayer` lock-screen/Control Center playback with screen locked & silent switch on.
- [ ] AirPlay / Bluetooth route change & incoming call interruption recovery.
- [ ] Confirm YouTube IFrame sources clearly behave as foreground-only without claiming iOS lock-screen support.
- [ ] Responsive layout & safe-area insets on notched / Dynamic Island iPhones (375px–430px).
