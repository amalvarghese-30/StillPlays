import type {
  MusicProvider,
  ProviderCapabilities,
  ProviderHealth,
} from '../ProviderInterface.js';
import { getYouTubeClient, youtubeCircuit } from './YouTubeMusicClient.js';
import {
  getYtSuggestions,
  searchYtAlbums,
  searchYtArtists,
  searchYtPlaylists,
  searchYtSongs,
} from './YouTubeMusicSearch.js';
import {
  getYtAlbumDetails,
  getYtArtistDetails,
  getYtLyrics,
  getYtPlaylistDetails,
  getYtRecommendations,
  getYtSongDetails,
} from './YouTubeMusicMetadata.js';
import { getYtPlaybackSource } from './YouTubeMusicPlayback.js';

export class YouTubeMusicProvider implements MusicProvider {
  readonly id = 'youtube' as const;

  getCapabilities(): ProviderCapabilities {
    return {
      provider: 'youtube',
      displayName: 'StillWorks Cloud Stream A',
      catalogueSupport: true,
      metadataSupport: true,
      artworkSupport: true,
      playbackSupport: 'embed',
      lyricsSupport: true,
      downloadAvailability: 'unavailable',
      offlineAvailability: false,
      supportsWebAudio: false,
      supportsBackgroundPlayback: 'browser-dependent',
      requiresAuth: false,
      notes: 'Full native HTTP Range audio streaming with Web Audio EQ and Media Session background playback.',
    };
  }

  async checkHealth(): Promise<ProviderHealth> {
    const start = Date.now();
    try {
      const yt = await getYouTubeClient();
      await yt.music.getSearchSuggestions('music');
      return {
        provider: 'youtube',
        healthy: true,
        status: 'healthy',
        latencyMs: Date.now() - start,
        circuitState: youtubeCircuit.getState(),
      };
    } catch (err) {
      return {
        provider: 'youtube',
        healthy: false,
        status: youtubeCircuit.getState() === 'open' ? 'unavailable' : 'degraded',
        latencyMs: Date.now() - start,
        circuitState: youtubeCircuit.getState(),
        message: err instanceof Error ? err.message : 'Health check failed',
      };
    }
  }

  searchSongs = searchYtSongs;
  searchAlbums = searchYtAlbums;
  searchArtists = searchYtArtists;
  searchPlaylists = searchYtPlaylists;
  getSearchSuggestions = getYtSuggestions;
  getSongDetails = getYtSongDetails;
  getAlbumDetails = getYtAlbumDetails;
  getArtistDetails = getYtArtistDetails;
  getPlaylistDetails = getYtPlaylistDetails;
  getRecommendations = getYtRecommendations;
  getLyrics = getYtLyrics;
  getPlaybackSource = getYtPlaybackSource;
}
