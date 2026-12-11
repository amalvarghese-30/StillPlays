# StillPlays — Identified Bottlenecks (500-Listener Audit)

1. **Single-Process Event-Loop CPU Saturation (First Latency Bottleneck at ~50 VUs):**
   - PM2 runs `stillworks-music` in `fork` mode (1 Node.js worker). Under concurrent audio Range streaming + MongoDB heartbeat writes, 1 CPU core saturates (`109%–116%` CPU, event-loop p95 `168–260 ms`), pushing stream TTFB p95 above `1,000 ms`.
2. **OS File Descriptor Limit (`ulimit -n = 1024`) (Fixed/Mitigated in Stress Test, Risk in Production):**
   - 500 concurrent listeners holding 1 SSE socket + 1 audio socket + keep-alive API sockets require `~1,128–1,500+` open FDs (`1,128` measured at `500 VUs`, `1,328` at `600 VUs`). Production systemd/PM2 must set `LimitNOFILE=65536`.
3. **Heartbeat MongoDB Write Amplification (Fixed):**
   - **Before:** Every 15s heartbeat executed 4 sequential MongoDB queries (`User.findById`, `User.updateOne`, `ActiveSession.findOneAndUpdate`, `ListeningHistory.findOneAndUpdate`) on `maxPoolSize: 15`.
   - **Fixed:** Raised `maxPoolSize` to `50` (`minPoolSize: 5`), cached user metadata for 5m in `providerCache`, throttled `lastActiveAt` updates to 60s, parallelized DB writes (`Promise.all`), and moved client heartbeat interval to `30s`.
4. **Per-IP Rate Limiter Under Carrier NAT (Fixed):**
   - **Before:** Global `300 req/min` per IP blocked shared-IP / carrier NAT users.
   - **Fixed:** Keyed `@fastify/rate-limit` by `extractAuthUser(request)?.userId || request.ip` (`600/min` authenticated, `180/min` unauthenticated).
5. **Direct Node.js Audio Streaming vs Nginx / Object Storage:**
   - Streaming `/api/stream/:id` directly through Fastify consumes Node event-loop & memory (`518 MB` RSS at `500 VUs`). Offloading static/local audio via Nginx `X-Accel-Redirect` or Cloudflare R2/S3 signed URLs removes media bytes from Node.js completely.
