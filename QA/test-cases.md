# StillWorks Music — Test Cases & Execution Summary

- **Backend (`server/src/__tests__/`):** 17 test cases across 3 suites (`core.test.ts` [5], `upgrade.test.ts` [6], `qa-api-db.test.ts` [6]) — **17/17 PASS**.
- **Frontend (`client/src/`):** 10 test cases across 4 suites (`usePlayerStore.test.ts` [3], `useDownloadStore.test.ts` [2], `TrackRow.test.tsx` [1], `qa-journeys.test.tsx` [4]) — **10/10 PASS**.
- **Load Benchmark (`QA/k6/load-benchmark.mjs`):** 5 concurrency stages (`1, 5, 10, 25, 50` VUs) — **Executed**.
- **Playwright Chromium/WebKit E2E + axe-core (`client/e2e/app.spec.ts`):** **2 BLOCKED** on VPS (`libatk-1.0.so.0` missing; requires root `playwright install-deps`).
- **Native Android Maestro / Physical iOS:** **NOT TESTED** (no Android SDK/emulator or macOS/iOS device attached).
