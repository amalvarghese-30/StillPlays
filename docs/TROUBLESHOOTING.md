# Troubleshooting

## 1. Provider Search Timeout or Circuit Open
- Check **Admin Studio -> Music Providers** and click **Test Connection**.
- A circuit breaker opens after 4 consecutive failures and resets automatically after 45 seconds.
- Local Library and remaining healthy providers continue operating independently.

## 2. YouTube Music Playback Not Starting on Mobile
- Ensure autoplay/interaction happened via a tap on Play.
- Some mobile browsers (especially iOS Safari) pause hidden `<iframe>` YouTube embeds when locking the screen; Local Library tracks use HTML5 `<audio>` + Media Session API for full OS lock-screen & background playback.

## 3. Web Audio EQ / Spectrum Shows "Artwork Ambient Motion"
- Browsers block `AudioContext.createMediaElementSource` pixel/frequency inspection for cross-origin YouTube IFrame embeds and non-CORS external audio CDNs.
- Full real-time Web Audio FFT & 5-band EQ automatically activate for Local Library & offline IndexedDB tracks.

## 4. PM2 Logs
```bash
pm2 logs stillworks-music --lines 100
```
