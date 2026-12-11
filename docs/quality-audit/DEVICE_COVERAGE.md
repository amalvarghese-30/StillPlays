# StillWorks Music — Device & Environment Coverage

| Target | Method | Status | Notes |
|---|---|---|---|
| Desktop Chrome (`1440×900`) | Playwright Chromium | `BLOCKED` | Missing `libatk-1.0.so.0` shared library on headless VPS (requires root `install-deps`) |
| Mobile Android Viewport (`360×800`) | Playwright Chromium | `BLOCKED` | Same missing `libatk-1.0.so.0` shared library on headless VPS |
| Mobile Safari Engine (`390×844`) | Playwright WebKit (`iPhone 15`) | `BLOCKED` | Missing Linux WebKit system dependencies on headless VPS |
| Physical Android APK (`Media3`) | Manual | `NOT TESTED` | No physical Android device attached to VPS |
| Physical iOS Safari | Manual | `NOT TESTED` | No macOS/Xcode/physical iPhone attached to VPS |
