# Music Providers & Compliance Matrix

## Repositories Inspected

1. `sigma67/ytmusicapi` (MIT, active) — Python InnerTube API reference for YouTube Music browse/search/lyrics/up-next structure.
2. `snuffyDev/Beatbump` (AGPL-3.0, archived) — Reference for YouTube Music metadata & frontend patterns.
3. `sumitkolhe/jiosaavn-api` (MIT, active) — JioSaavn web API endpoint structure (`search.getResults`, `song.getDetails`, `content.getAlbumDetails`, `artist.getArtistPageDetails`, `playlist.getDetails`, `lyrics.getLyrics`).
4. `Sandipeyy/NepoTuneAPI` (TypeScript) — JioSaavn wrapper reference.
5. `Arnav-lunatic/LunaMusic` — React/Vite/Tailwind UI inspiration.
6. `DominatorStufs/DominatorMusicDesktop` (MIT) — Multi-source desktop UI patterns.

## Provider Capabilities

| Capability | YouTube Music (`youtubei.js`) | JioSaavn (`api.php`) | Local Library (`music-metadata`) |
|---|---|---|---|
| Catalogue Search (Songs, Albums, Artists, Playlists) | Yes | Yes | Yes |
| Suggestions & Explore / Trending | Yes | Yes | N/A |
| Lyrics | Yes (plain) | Yes (plain) | Yes (synced LRC + embedded + custom) |
| Playback Mechanism | YouTube IFrame Player API | Official 96kbps AAC Preview + Official Link | Full HTML5 Audio (`206 Partial Content`) |
| Background & Lock-Screen Media Session | Browser-dependent (iframe limits on iOS/Android lock) | Full for preview `<audio>` | Full (`navigator.mediaSession`) |
| Web Audio EQ & Real FFT Visualizer | Unavailable (cross-origin iframe) | Unavailable (no CORS header on preview CDN) | Full (5-band EQ, Bass, Treble, FFT) |
| Offline Downloads | Unavailable (disabled with explanation) | Unavailable (disabled with explanation) | Authorized (IndexedDB + Cache Storage) |
