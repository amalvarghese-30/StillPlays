# StillPlays — iOS Platform Audit (`ios-app/`)

- **Repository Contents:** `ios-app/README.md`, `ios-app/StillWorksPlay/Info.plist`, `ios-app/StillWorksPlay/StillWorksAudioPlayer.swift`.
- **Finding:** There is **no Xcode project (`.xcodeproj`)**, **no `AppDelegate`/`SceneDelegate`**, and **no `WKWebView` / `ASWebAuthenticationSession` container**. Therefore, native iOS is an **incomplete Swift audio-player skeleton**, NOT a shippable native iOS app.
- **Current iOS Delivery:** Safari PWA (`manifest.webmanifest`, `apple-touch-icon.png`, `sw.js`, Web Audio EQ disabled on iOS in `AudioEngine.ts` to preserve Safari background audio).
- **Implementation Plan:** On macOS with Xcode 15+, create an iOS App target (`in.stillworks.play`), wire `WKWebView` + `WKScriptMessageHandler` (`StillWorksIOS`) to `StillWorksAudioPlayer.swift`, enable Background Modes (`audio`), and test on a physical iPhone.
