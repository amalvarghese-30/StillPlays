# StillWorks Music — QA Tools & Configuration (`QA/TOOLS.md`)

## 1. Installed & Available Tools
| Tool | Location / Version | Purpose | Execution Command |
|---|---|---|---|
| **Vitest (Server)** | `server/node_modules/vitest` (v3.0.7 / runner 5.1.2) | Backend unit, API (`app.inject`), & DB integration tests | `cd server && npm test` |
| **Vitest + RTL (Client)** | `client/vitest.config.ts` (`jsdom`, `@testing-library/react`, `@testing-library/jest-dom`) | Frontend store, player, & UI component tests | `cd client && npm test` |
| **TypeScript (`tsc`)** | `server/` & `client/` (`5.7.3`) | Static type verification | `npm run typecheck` |
| **Playwright + axe-core** | `client/playwright.config.ts` (`@playwright/test`, `@axe-core/playwright`) | Browser E2E & WCAG 2.2 AA accessibility scans | `cd client && npm run test:e2e` |
| **npm audit** | Node/npm built-in | Dependency vulnerability scanning | `npm audit --omit=dev` |
| **Node Load Benchmark** | `QA/k6/load-benchmark.mjs` | Local concurrent HTTP load & latency profiling (`127.0.0.1:4010`) | `node QA/k6/load-benchmark.mjs` |

## 2. MCP Configuration (`.agents/mcp_config.json`)
- `playwright-chromium`: `npx -y @playwright/mcp@latest --browser=chrome`
- `playwright-webkit-iphone`: `npx -y @playwright/mcp@latest --browser=webkit --device=iPhone 15`
- `maestro`: `maestro mcp`

## 3. Environment Limitations on This VPS
- **Playwright headless browsers:** Chromium/WebKit binaries are installed, but Linux shared libraries (`libatk-1.0.so.0`, etc.) are missing and `npx playwright install-deps` requires root.
- **Maestro / Android Emulator / iOS Simulator:** Not installed on this headless Linux VPS; `gradle`/`java`/Android SDK are also not present.
- **Grafana k6 / Lighthouse / OWASP ZAP:** Not installed globally on this VPS; replaced with an open-source Node concurrent HTTP benchmark (`QA/k6/load-benchmark.mjs`), Vite bundle/asset size analysis, `npm audit`, and automated Fastify security/header/auth tests.
