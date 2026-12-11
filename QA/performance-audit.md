# StillWorks Music — Performance & Load Audit

- **Load Benchmark (`QA/k6/load-benchmark.mjs` -> `QA/k6/results.json`) against `127.0.0.1:4010`:**
  - `concurrency=1`: 336 requests in 2.5s (`300` HTTP 200, `36` HTTP 429 rate-limited), `134 rps`, `p50: 4.93ms`, `p95: 11.08ms`, `p99: 22.68ms`.
  - `concurrency=5, 10, 25, 50`: Rate limiter (`max: 300 / 1 min`) enforced 429 cleanly (`p50: 8.47ms–61.74ms`, `564–696 rps` handled without server errors or crashes).
- **Client Bundle (`vite build`):**
  - 2045 modules transformed; main entry chunk `index-*.js` is `522.63 kB` (`160.45 kB` gzipped), route pages are lazy-loaded (`3 kB–20 kB` each).
