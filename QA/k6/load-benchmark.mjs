import { performance } from 'node:perf_hooks';

const BASE = process.env.QA_BASE_URL || 'http://127.0.0.1:4010';
const LEVELS = [1, 5, 10, 25, 50];
const DURATION_MS = 2500;

async function runStage(concurrency) {
  const latencies = [];
  let ok = 0;
  let err = 0;
  const deadline = performance.now() + DURATION_MS;

  async function worker(idx) {
    const urls = [
      `${BASE}/api/health`,
      `${BASE}/api/auth/sso-status`,
      `${BASE}/share/track/youtube/dQw4w9WgXcQ?t=Benchmark&a=QA`,
    ];
    let i = idx;
    while (performance.now() < deadline) {
      const url = urls[i % urls.length];
      i++;
      const t0 = performance.now();
      try {
        const res = await fetch(url);
        await res.arrayBuffer();
        const dt = performance.now() - t0;
        latencies.push(dt);
        if (res.ok) ok++;
        else err++;
      } catch {
        err++;
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, (_, i) => worker(i)));
  latencies.sort((a, b) => a - b);
  const pct = (p) => latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * p))] || 0;
  const rps = Math.round(((ok + err) / DURATION_MS) * 1000);

  return {
    concurrency,
    requests: ok + err,
    ok,
    err,
    rps,
    p50Ms: Number(pct(0.5).toFixed(2)),
    p95Ms: Number(pct(0.95).toFixed(2)),
    p99Ms: Number(pct(0.99).toFixed(2)),
  };
}

const results = [];
for (const c of LEVELS) {
  results.push(await runStage(c));
}
console.log(JSON.stringify(results, null, 2));
