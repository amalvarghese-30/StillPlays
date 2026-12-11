import { Song, type ISong } from '../../models/Song.js';
import type { TrackDTO } from '../../models/TrackSnapshot.js';
import type {
  AlbumDetails,
  AlbumSummary,
  ArtistDetails,
  ArtistSummary,
  LyricsResult,
  MusicProvider,
  PlaybackSourceResult,
  PlaylistDetails,
  PlaylistSummary,
  ProviderCapabilities,
  ProviderHealth,
} from '../ProviderInterface.js';

export function mapLocalSongToDTO(doc: ISong, userId?: string): TrackDTO {
  const liked = userId ? doc.likedBy?.some((id) => String(id) === userId) : false;
  return {
    id: `local:${doc.providerTrackId}`,
    provider: 'local',
    providerTrackId: doc.providerTrackId,
    title: doc.title,
    artist: doc.artist,
    artistId: `local-artist:${encodeURIComponent(doc.artist)}`,
    album: doc.album || 'Local Library',
    albumId: `local-album:${encodeURIComponent(doc.album || 'Local Library')}`,
    artwork: doc.artwork || '',
    duration: doc.duration || 0,
    genre: doc.genre,
    releaseYear: doc.releaseYear,
    playbackType: 'native-audio',
    playbackAvailability: 'full',
    downloadAvailability: 'authorized',
    lyricsAvailability: Boolean(doc.customLyrics || doc.embeddedLyrics),
    liked,
    audioQuality: doc.bitrate ? `${doc.bitrate} kbps` : 'Local Lossless / Audio',
  };
}

export function parseLrc(lrcText: string): Array<{ timeMs: number; text: string }> {
  const lines: Array<{ timeMs: number; text: string }> = [];
  const regex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\](.*)/;
  for (const rawLine of lrcText.split(/\r?\n/)) {
    const match = rawLine.match(regex);
    if (match) {
      const mins = Number(match[1]);
      const secs = Number(match[2]);
      const msRaw = match[3] || '0';
      const ms = Number(msRaw.padEnd(3, '0').slice(0, 3));
      const text = match[4].trim();
      lines.push({ timeMs: mins * 60_000 + secs * 1000 + ms, text });
    }
  }
  return lines.sort((a, b) => a.timeMs - b.timeMs);
}

export class LocalMusicProvider implements MusicProvider {
  readonly id = 'local' as const;

  getCapabilities(): ProviderCapabilities {
    return {
      provider: 'local',
      displayName: 'Local Library',
      catalogueSupport: true,
      metadataSupport: true,
      artworkSupport: true,
      playbackSupport: 'full-native',
      lyricsSupport: true,
      downloadAvailability: 'authorized',
      offlineAvailability: true,
      supportsWebAudio: true,
      supportsBackgroundPlayback: 'full',
      requiresAuth: false,
      notes:
        'Full HTML5 audio with HTTP 206 seeking, Web Audio EQ/visualizer, Media Session background playback, synced LRC lyrics, and authorized offline downloads.',
    };
  }

  async checkHealth(): Promise<ProviderHealth> {
    const start = Date.now();
    try {
      await Song.countDocuments({ provider: 'local' });
      return {
        provider: 'local',
        healthy: true,
        status: 'healthy',
        latencyMs: Date.now() - start,
        circuitState: 'closed',
      };
    } catch (err) {
      return {
        provider: 'local',
        healthy: false,
        status: 'unavailable',
        latencyMs: Date.now() - start,
        circuitState: 'open',
        message: err instanceof Error ? err.message : 'Database unreachable',
      };
    }
  }

  async searchSongs(query: string, limit = 25): Promise<TrackDTO[]> {
    const q = query.trim();
    const filter: Record<string, unknown> = q
      ? {
          provider: 'local',
          $or: [
            { title: { $regex: q, $options: 'i' } },
            { artist: { $regex: q, $options: 'i' } },
            { album: { $regex: q, $options: 'i' } },
            { genre: { $regex: q, $options: 'i' } },
          ],
        }
      : { provider: 'local' };

    const docs = await Song.find(filter).sort({ createdAt: -1 }).limit(limit);
    return docs.map((d) => mapLocalSongToDTO(d));
  }

  async searchAlbums(query: string, limit = 15): Promise<AlbumSummary[]> {
    const q = query.trim();
    const match: Record<string, unknown> = { provider: 'local' };
    if (q) {
      match.$or = [
        { album: { $regex: q, $options: 'i' } },
        { artist: { $regex: q, $options: 'i' } },
      ];
    }
    const rows = await Song.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$album',
          artist: { $first: '$artist' },
          artwork: { $first: '$artwork' },
          releaseYear: { $first: '$releaseYear' },
          trackCount: { $sum: 1 },
        },
      },
      { $limit: limit },
    ]);

    return rows.map((r) => ({
      id: `local:local-album:${encodeURIComponent(r._id || 'Local Library')}`,
      provider: 'local',
      providerAlbumId: `local-album:${encodeURIComponent(r._id || 'Local Library')}`,
      title: r._id || 'Local Library',
      artist: r.artist || 'Local Artist',
      artwork: r.artwork || '',
      releaseYear: r.releaseYear,
      trackCount: r.trackCount,
    }));
  }

  async searchArtists(query: string, limit = 15): Promise<ArtistSummary[]> {
    const q = query.trim();
    const match: Record<string, unknown> = { provider: 'local' };
    if (q) {
      match.artist = { $regex: q, $options: 'i' };
    }
    const rows = await Song.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$artist',
          artwork: { $first: '$artwork' },
          count: { $sum: 1 },
        },
      },
      { $limit: limit },
    ]);
    return rows.map((r) => ({
      id: `local:local-artist:${encodeURIComponent(r._id || 'Local Artist')}`,
      provider: 'local',
      providerArtistId: `local-artist:${encodeURIComponent(r._id || 'Local Artist')}`,
      name: r._id || 'Local Artist',
      artwork: r.artwork || '',
      followersText: `${r.count} local track${r.count === 1 ? '' : 's'}`,
    }));
  }

  async searchPlaylists(): Promise<PlaylistSummary[]> {
    return [];
  }

  async getSongDetails(providerTrackId: string): Promise<TrackDTO | null> {
    const doc = await Song.findOne({ provider: 'local', providerTrackId });
    return doc ? mapLocalSongToDTO(doc) : null;
  }

  async getAlbumDetails(providerAlbumId: string): Promise<AlbumDetails | null> {
    const albumName = decodeURIComponent(providerAlbumId.replace(/^local-album:/, ''));
    const docs = await Song.find({ provider: 'local', album: albumName }).sort({ title: 1 });
    if (docs.length === 0) return null;
    const tracks = docs.map((d) => mapLocalSongToDTO(d));
    return {
      id: `local:${providerAlbumId}`,
      provider: 'local',
      providerAlbumId,
      title: albumName,
      artist: docs[0].artist,
      artwork: docs[0].artwork || '',
      releaseYear: docs[0].releaseYear,
      trackCount: tracks.length,
      tracks,
    };
  }

  async getArtistDetails(providerArtistId: string): Promise<ArtistDetails | null> {
    const artistName = decodeURIComponent(providerArtistId.replace(/^local-artist:/, ''));
    const docs = await Song.find({ provider: 'local', artist: artistName }).sort({ playCount: -1 });
    if (docs.length === 0) return null;
    const topTracks = docs.map((d) => mapLocalSongToDTO(d));
    const albumsMap = new Map<string, AlbumSummary>();
    for (const d of docs) {
      const alb = d.album || 'Local Library';
      if (!albumsMap.has(alb)) {
        albumsMap.set(alb, {
          id: `local:local-album:${encodeURIComponent(alb)}`,
          provider: 'local',
          providerAlbumId: `local-album:${encodeURIComponent(alb)}`,
          title: alb,
          artist: artistName,
          artwork: d.artwork || '',
          releaseYear: d.releaseYear,
        });
      }
    }
    return {
      id: `local:${providerArtistId}`,
      provider: 'local',
      providerArtistId,
      name: artistName,
      artwork: docs[0].artwork || '',
      topTracks,
      albums: Array.from(albumsMap.values()),
      similarArtists: [],
    };
  }

  async getPlaylistDetails(): Promise<PlaylistDetails | null> {
    return null;
  }

  async getRecommendations(): Promise<TrackDTO[]> {
    const docs = await Song.find({ provider: 'local' }).sort({ playCount: -1, createdAt: -1 }).limit(15);
    return docs.map((d) => mapLocalSongToDTO(d));
  }

  async getLyrics(providerTrackId: string): Promise<LyricsResult> {
    const doc = await Song.findOne({ provider: 'local', providerTrackId });
    const text = doc?.customLyrics || doc?.embeddedLyrics || '';
    if (!text.trim()) {
      return { available: false, synced: false, source: 'local' };
    }
    const parsed = parseLrc(text);
    if (parsed.length > 0) {
      return {
        available: true,
        synced: true,
        source: doc?.customLyrics ? 'custom' : 'embedded',
        lines: parsed,
        plainText: parsed.map((l) => l.text).join('\n'),
      };
    }
    return {
      available: true,
      synced: false,
      source: doc?.customLyrics ? 'custom' : 'embedded',
      plainText: text.trim(),
    };
  }

  async getPlaybackSource(providerTrackId: string): Promise<PlaybackSourceResult> {
    const doc = await Song.findOne({ provider: 'local', providerTrackId });
    if (!doc) {
      return {
        provider: 'local',
        providerTrackId,
        playbackType: 'external-only',
        playable: false,
        supportsWebAudio: false,
        supportsDownload: false,
        reason: 'Local audio file not found in library.',
      };
    }
    return {
      provider: 'local',
      providerTrackId,
      playbackType: 'native-audio',
      playable: true,
      streamUrl: `/api/stream/local:${encodeURIComponent(providerTrackId)}`,
      mimeType: doc.mimeType || 'audio/mpeg',
      supportsWebAudio: true,
      supportsDownload: true,
    };
  }
}
