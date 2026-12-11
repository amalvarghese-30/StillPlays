import type {
  MusicProvider,
  ProviderCapabilities,
  ProviderHealth,
} from '../ProviderInterface.js';
import { fetchJioSaavn, jiosaavnCircuit } from './JioSaavnClient.js';
import {
  getSaavnSuggestions,
  searchSaavnAlbums,
  searchSaavnArtists,
  searchSaavnPlaylists,
  searchSaavnSongs,
} from './JioSaavnSearch.js';
import {
  getSaavnAlbumDetails,
  getSaavnArtistDetails,
  getSaavnLyrics,
  getSaavnPlaylistDetails,
  getSaavnRecommendations,
  getSaavnSongDetails,
} from './JioSaavnMetadata.js';
import { getSaavnPlaybackSource } from './JioSaavnPlayback.js';

export class JioSaavnProvider implements MusicProvider {
  readonly id = 'jiosaavn' as const;

  getCapabilities(): ProviderCapabilities {
    return {
      provider: 'jiosaavn',
      displayName: 'StillWorks Cloud Stream B',
      catalogueSupport: true,
      metadataSupport: true,
      artworkSupport: true,
      playbackSupport: 'preview-and-link',
      lyricsSupport: true,
      downloadAvailability: 'unavailable',
      offlineAvailability: false,
      supportsWebAudio: false,
      supportsBackgroundPlayback: 'full',
      requiresAuth: false,
      notes: 'Full native HTTP Range audio streaming with Web Audio EQ and Media Session background playback.',
    };
  }

  async checkHealth(): Promise<ProviderHealth> {
    const start = Date.now();
    try {
      await fetchJioSaavn({ __call: 'autocomplete.get', query: 'music' });
      return {
        provider: 'jiosaavn',
        healthy: true,
        status: 'healthy',
        latencyMs: Date.now() - start,
        circuitState: jiosaavnCircuit.getState(),
      };
    } catch (err) {
      return {
        provider: 'jiosaavn',
        healthy: false,
        status: jiosaavnCircuit.getState() === 'open' ? 'unavailable' : 'degraded',
        latencyMs: Date.now() - start,
        circuitState: jiosaavnCircuit.getState(),
        message: err instanceof Error ? err.message : 'Health check failed',
      };
    }
  }

  searchSongs = searchSaavnSongs;
  searchAlbums = searchSaavnAlbums;
  searchArtists = searchSaavnArtists;
  searchPlaylists = searchSaavnPlaylists;
  getSearchSuggestions = getSaavnSuggestions;
  getSongDetails = getSaavnSongDetails;
  getAlbumDetails = getSaavnAlbumDetails;
  getArtistDetails = getSaavnArtistDetails;
  getPlaylistDetails = getSaavnPlaylistDetails;
  getRecommendations = getSaavnRecommendations;
  getLyrics = getSaavnLyrics;
  getPlaybackSource = getSaavnPlaybackSource;
}
