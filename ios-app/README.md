# StillWorks Play — iOS Native Shell

This directory provides the native iOS `AVPlayer` + `AVAudioSession` + `MPNowPlayingInfoCenter` + `MPRemoteCommandCenter` implementation for **StillWorks Play**.

> **Build Limitation Notice:** The production VPS runs Linux, where Xcode and `xcodebuild` are not available. iOS compilation, code signing, Simulator runs, and physical iPhone verification must be executed on macOS with Xcode 15+.

## Mac / Xcode Setup & Validation Steps
1. Open Xcode on macOS and create an iOS App target (`in.stillworks.play`, Deployment Target iOS 16.0+) importing `StillWorksPlay/Info.plist` and `StillWorksPlay/StillWorksAudioPlayer.swift`.
2. Enable **Signing & Capabilities -> Background Modes -> Audio, AirPlay, and Picture in Picture**.
3. Wire `WKWebView` loading `https://play.stillworks.in/` with a `WKScriptMessageHandler` (`StillWorksIOS`) and `ASWebAuthenticationSession` for `in.stillworks.play://auth`.
4. Test on a physical iPhone:
   - Lock screen & Control Center controls (Play, Pause, Next, Previous, Seek) for Local Vault / authorized audio.
   - Phone call interruption, silent switch, and Bluetooth/AirPlay route changes.
   - Verify YouTube IFrame sources remain foreground-only (do not promise background playback for YouTube embeds on iOS).
