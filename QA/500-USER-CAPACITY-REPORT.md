# StillPlays — 500 Concurrent Listener Capacity Report

## 1. Executive Verdict (Honest Assessment)
- **Can the current single-VPS deployment reliably sustain 500 simultaneous music listeners within all latency targets?** **NO — NOT within the `<300 ms` API / `<1,000 ms` first-byte latency targets on the current single-process 4-vCPU / 4.8 GB shared VPS.**
- **Maximum Verified Concurrent Listeners (within latency targets):** **~10–25 concurrent aggressive listeners** (`10 VUs`: `apiP95 = 88.3 ms`, `streamTtfbP95 = 220.91 ms`, `SSE = 10/10`, `100%` success).
- **Maximum Concurrent Connections Survived Without Errors:** **600 concurrent listeners** (`600/600` SSE connected, `100%` HTTP 200/206 success, `0` HTTP 429s, `0` crashes, `RSS = 519 MB`, `openFds = 1,328`), **but** p95 latency degrades to `5.1s–12.5s` under high request rates because 1 Node.js event loop (`fork` mode) saturates a single CPU core (`~115%` CPU).
- **30-Minute Sustained 500-User Soak Test:** `NOT EXECUTED` for the full 30-minute duration in this session; short-stage ramp (`10 -> 600` VUs) was executed against an isolated test server on `127.0.0.1:4099`.

## 2. Measured Results (`QA/500-USER-LOAD-RESULTS.json`)
| Concurrent Listeners | SSE Connected | API / Stream Success | HTTP 429 | Outbound Mbps | API p95 (ms) | Heartbeat p95 (ms) | Stream TTFB p95 (ms) | Event-Loop p95 (ms) | RSS (MB) | Open FDs |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **10** | 10 / 10 | 100% | 0 | 7.82 | 88.30 | 590.10 | 220.91 | 51.25 | 222 | 67 |
| **25** | 25 / 25 | 100% | 0 | 12.70 | 343.05 | 664.77 | 509.13 | 91.23 | 265 | 107 |
| **100** | 100 / 100 | 100% | 0 | 15.55 | 700.19 | 4,366.05 | 4,146.91 | 168.95 | 343 | 297 |
| **200** | 200 / 200 | 100% | 0 | 16.26 | 622.06 | 7,230.16 | 6,448.75 | 226.23 | 383 | 518 |
| **300** | 300 / 300 | 100% | 0 | 17.12 | — | 6,695.40 | 5,240.95 | 212.34 | 440 | 728 |
| **400** | 400 / 400 | 100% | 0 | 33.84 | 418.30 | 6,082.05 | 1,723.48 | 174.06 | 454 | 928 |
| **500** | 500 / 500 | 100% | 0 | 18.16 | — | 10,761.29 | 8,174.50 | 232.00 | 518 | 1,128 |
| **600** | 600 / 600 | 100% | 0 | 19.35 | — | 12,541.83 | 5,107.39 | 260.31 | 519 | 1,328 |

## 3. Concurrent Listeners vs Latency & Resource Curves
```mermaid
xychart-beta
    title "Concurrent Listeners vs Stream TTFB p95 (ms)"
    x-axis [10, 25, 100, 200, 300, 400, 500, 600]
    y-axis "Latency (ms)" 0 --> 9000
    line [221, 509, 4147, 6449, 5241, 1723, 8175, 5107]
```

```mermaid
xychart-beta
    title "Concurrent Listeners vs Memory RSS (MB)"
    x-axis [10, 25, 100, 200, 300, 400, 500, 600]
    y-axis "RSS (MB)" 0 --> 600
    bar [222, 265, 343, 383, 440, 454, 518, 519]
```
