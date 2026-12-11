import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import { performance, monitorEventLoopDelay } from 'node:perf_hooks';
import { connectDatabase, disconnectDatabase } from '../../server/dist/config/db.js';
import { env } from '../../server/dist/config/env.js';
import { buildApp } from '../../server/dist/app.js';
import { User } from '../../server/dist/models/User.js';
import { Song } from '../../server/dist/models/Song.js';
import { ActiveSession } from '../../server/dist/models/AppActiveSession.js';
import { ListeningHistory } from '../../server/dist/models/ListeningHistory.js';
import { signSessionToken, hashPassword } from '../../server/dist/services/AuthService.js';

const PORT = 4099;
const BASE = `http://127.0.0.1:${PORT}`;
const LEVELS = [10, 25, 50, 100, 200, 300, 400, 500, 600];
const STAGE_MS = Number(process.env.STRESS_STAGE_MS || 4000);
const sseAgent = new http.Agent({ keepAlive: true, maxSockets: 2000 });

function pct(sorted, p) {
  if (!sorted.length) return 0;
  return Number((sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] || 0).toFixed(2));
}

async function openSse(cookie, deviceId) {
  return new Promise((resolve) => {
    const req = http.get(
      `${BASE}/api/playback/events?deviceId=${encodeURIComponent(deviceId)}`,
      { headers: { Cookie: cookie }, agent: sseAgent },
      (res) => {
        res.on('data', () => {});
        resolve({ status: res.statusCode || 0, destroy: () => req.destroy() });
      }
    );
    req.on('error', () => resolve({ status: 0, destroy: () => {} }));
    req.setTimeout(4000, () => {
      req.destroy();
      resolve({ status: 0, destroy: () => {} });
    });
  });
}

async function main() {
  await connectDatabase();
  const app = await buildApp();
  await app.listen({ host: '127.0.0.1', port: PORT });

  const suffix = Date.now();
  const pwHash = await hashPassword('StressPass!2026');
  const maxUsers = 600;
  const users = [];
  const cookies = [];

  // Create isolated test users
  const userDocs = await User.insertMany(
    Array.from({ length: maxUsers }, (_, i) => ({
      username: `qa_stress_${suffix}_${i}`,
      email: `qa_stress_${suffix}_${i}@stillworks.test`,
      passwordHash: pwHash,
      role: 'user',
      displayName: `Listener ${i}`,
    }))
  );
  for (const u of userDocs) {
    users.push(u);
    const token = signSessionToken({
      userId: String(u._id),
      username: u.username,
      role: 'user',
    });
    cookies.push(`${env.cookieName}=${token}`);
  }

  // Create synthetic 512 KB audio fixture (~128-320kbps chunk test)
  await fs.mkdir(env.localMusicDir, { recursive: true });
  const fixtureName = `qa_stress_${suffix}.mp3`;
  const fixturePath = path.join(env.localMusicDir, fixtureName);
  const fixtureBuf = Buffer.alloc(512 * 1024, 0x41);
  await fs.writeFile(fixturePath, fixtureBuf);

  const songDoc = await Song.create({
    provider: 'local',
    providerTrackId: `qa_stress_${suffix}`,
    title: 'Synthetic Stress Track',
    artist: 'QA Benchmark',
    album: 'Load Suite',
    duration: 180,
    playbackType: 'native-audio',
    playbackAvailability: 'full',
    downloadAvailability: 'authorized',
    localFileName: fixtureName,
    mimeType: 'audio/mpeg',
  });
  const trackId = `local:qa_stress_${suffix}`;

  const elMonitor = monitorEventLoopDelay({ resolution: 20 });
  elMonitor.enable();

  const report = [];

  try {
    for (const vus of LEVELS) {
      elMonitor.reset();
      const cpuStart = process.cpuUsage();
      const wallStart = performance.now();

      const apiLat = [];
      const hbLat = [];
      const streamTtfb = [];
      let apiOk = 0;
      let api429 = 0;
      let apiErr = 0;
      let streamOk = 0;
      let stream429 = 0;
      let streamErr = 0;
      let bytesDelivered = 0;
      let sseOk = 0;
      let sseFail = 0;

      // Open SSE connections for this VU tier (capped safely per stage)
      const sseHandles = await Promise.all(
        Array.from({ length: vus }, (_, i) => openSse(cookies[i], `dev_${suffix}_${i}`))
      );
      for (const h of sseHandles) {
        if (h.status === 200) sseOk++;
        else sseFail++;
      }

      const deadline = performance.now() + STAGE_MS;

      await Promise.all(
        Array.from({ length: vus }, async (_, i) => {
          const cookie = cookies[i];
          const fakeIp = `10.${Math.floor(i / 250) + 1}.${(i % 250) + 1}.1`;
          const headers = { Cookie: cookie, 'X-Forwarded-For': fakeIp };
          let step = 0;

          while (performance.now() < deadline) {
            step++;
            // 1. Heartbeat
            const tHb = performance.now();
            try {
              const r = await fetch(`${BASE}/api/analytics/heartbeat`, {
                method: 'POST',
                headers: { ...headers, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  sessionKey: `sess_${suffix}_${i}`,
                  isPlaying: true,
                  deltaSeconds: 15,
                  track: {
                    id: trackId,
                    provider: 'local',
                    providerTrackId: `qa_stress_${suffix}`,
                    title: 'Synthetic Stress Track',
                    artist: 'QA Benchmark',
                    album: 'Load Suite',
                    duration: 180,
                    artwork: '',
                    playbackType: 'native-audio',
                    playbackAvailability: 'full',
                  },
                }),
              });
              await r.arrayBuffer();
              hbLat.push(performance.now() - tHb);
              if (r.status === 200) apiOk++;
              else if (r.status === 429) api429++;
              else apiErr++;
            } catch {
              apiErr++;
            }

            // 2. Audio Stream Range Seek (simulate 128-320kbps chunk delivery)
            const tSt = performance.now();
            try {
              const startByte = (step % 4) * 65536;
              const endByte = startByte + 65535;
              const r = await fetch(`${BASE}/api/stream/${encodeURIComponent(trackId)}`, {
                headers: { ...headers, Range: `bytes=${startByte}-${endByte}` },
              });
              streamTtfb.push(performance.now() - tSt);
              const buf = await r.arrayBuffer();
              bytesDelivered += buf.byteLength;
              if (r.status === 206 || r.status === 200) streamOk++;
              else if (r.status === 429) stream429++;
              else streamErr++;
            } catch {
              streamErr++;
            }

            // 3. Occasional API metadata / playlists read
            if (step % 2 === 0) {
              const tApi = performance.now();
              try {
                const r = await fetch(`${BASE}/api/playlists`, { headers });
                await r.arrayBuffer();
                apiLat.push(performance.now() - tApi);
                if (r.status === 200) apiOk++;
                else if (r.status === 429) api429++;
                else apiErr++;
              } catch {
                apiErr++;
              }
            }

            await new Promise((res) => setTimeout(res, 400));
          }
        })
      );

      for (const h of sseHandles) h.destroy();

      const wallMs = performance.now() - wallStart;
      const cpuDelta = process.cpuUsage(cpuStart);
      const cpuPct = Number((((cpuDelta.user + cpuDelta.system) / 1000) / wallMs * 100).toFixed(1));
      const mem = process.memoryUsage();
      let openFds = -1;
      try {
        openFds = (await fs.readdir(`/proc/${process.pid}/fd`)).length;
      } catch {}

      apiLat.sort((a, b) => a - b);
      hbLat.sort((a, b) => a - b);
      streamTtfb.sort((a, b) => a - b);

      const outboundMbps = Number(((bytesDelivered * 8) / (wallMs / 1000) / 1_000_000).toFixed(2));
      const totalApi = apiOk + api429 + apiErr;
      const totalStream = streamOk + stream429 + streamErr;

      report.push({
        vus,
        sseOk,
        sseFail,
        apiOk,
        api429,
        apiErr,
        apiSuccessPct: totalApi ? Number(((apiOk / totalApi) * 100).toFixed(2)) : 100,
        streamOk,
        stream429,
        streamErr,
        streamSuccessPct: totalStream ? Number(((streamOk / totalStream) * 100).toFixed(2)) : 100,
        outboundMbps,
        bytesDelivered,
        apiP50Ms: pct(apiLat, 0.5),
        apiP95Ms: pct(apiLat, 0.95),
        hbP95Ms: pct(hbLat, 0.95),
        streamTtfbP95Ms: pct(streamTtfb, 0.95),
        cpuPct,
        rssMb: Math.round(mem.rss / 1024 / 1024),
        heapMb: Math.round(mem.heapUsed / 1024 / 1024),
        eventLoopP95Ms: Number((elMonitor.percentile(95) / 1e6).toFixed(2)),
        openFds,
      });

      console.error(`[STAGE ${vus} VUs] SSE=${sseOk}/${vus} API=${apiOk}/${totalApi} (429=${api429}) Stream=${streamOk}/${totalStream} (429=${stream429}) hbP95=${pct(hbLat, 0.95)}ms streamP95=${pct(streamTtfb, 0.95)}ms Mbps=${outboundMbps} RSS=${Math.round(mem.rss/1024/1024)}MB FDs=${openFds}`);
    }
  } finally {
    elMonitor.disable();
    await ActiveSession.deleteMany({ sessionKey: { $regex: `^sess_${suffix}_` } });
    await ListeningHistory.deleteMany({ providerTrackId: `qa_stress_${suffix}` });
    await Song.deleteOne({ _id: songDoc._id });
    await User.deleteMany({ _id: { $in: users.map((u) => u._id) } });
    await fs.unlink(fixturePath).catch(() => {});
    await app.close();
    await disconnectDatabase();
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
