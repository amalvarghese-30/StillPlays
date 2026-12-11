# StillPlays — Server & Infrastructure Recommendation for 500+ Listeners

## Current VPS
- **Specs:** 4 vCPUs, 4,877 MB RAM (1.88 GB used by 16 other PM2 apps + MongoDB), `ulimit -n = 1024`, no Redis.
- **Realistic Safe Capacity Today:** ~25–50 simultaneous active streamers within strict `<300 ms` API / `<1,000 ms` TTFB targets (up to 600 concurrent SSE/idle connections).

## Recommended Upgrade for Reliable 500 Concurrent Listeners
1. **Dedicated Application + DB Node (or Upgraded VPS):**
   - **8 vCPUs / 16 GB RAM** (or separate 4-vCPU/8GB app server + 4-vCPU/8GB MongoDB/Redis node), **1 Gbps unmetered/high-bandwidth NIC** (500 listeners × 256 kbps ≈ **128 Mbps** sustained outbound; 320 kbps ≈ **160 Mbps**).
2. **OS Tuning:**
   - Set `/etc/security/limits.conf` and PM2 systemd `LimitNOFILE=65536`.
3. **Media Offload:**
   - Serve local/cached audio via **Nginx `X-Accel-Redirect`** or **Cloudflare R2** signed URLs so Node.js handles only auth, metadata, and playlists.
4. **PM2 Cluster + Redis:**
   - Run `stillworks-music` in `cluster` mode (`instances: 4`) backed by **Redis** for `@fastify/rate-limit`, presence TTL (`SETEX`), and SSE `PAUSED_BY_OTHER_DEVICE` Pub/Sub.
