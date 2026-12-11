# StillPlays — Target 500+ Listener Architecture

```
[500+ Mobile / Web Listeners]
        │
        ▼
[Cloudflare CDN / Tunnel] ──▶ [Cloudflare R2 / Nginx X-Accel-Redirect (Audio Bytes)]
        │
        ▼ (Auth, Search, Playlists, Heartbeat, SSE only)
[PM2 Cluster: 4x Fastify Workers]
        ├──▶ [Redis] (Rate Limit Store, 45s Presence TTL, SSE Pub/Sub)
        └──▶ [MongoDB] (maxPoolSize: 50, Playlists, Users, Batched ListeningHistory)
```

## Key Architectural Changes for Horizontal Scale
1. **Decouple Audio Bytes from Node.js:** Fastify authenticates `/api/stream/:id` and issues an `X-Accel-Redirect` internal header to Nginx (or a short-lived signed URL to R2), dropping Node CPU/memory overhead by ~70%.
2. **Redis Presence + Batched History:** Store active sessions in Redis (`SETEX hb:<sessionKey> 60 ...`) and flush `ListeningHistory` increments to MongoDB every 60–120s.
3. **Redis Pub/Sub for SSE:** Publish `PAUSED_BY_OTHER_DEVICE` events to a Redis channel so multi-worker PM2 clusters notify devices connected to any worker.
