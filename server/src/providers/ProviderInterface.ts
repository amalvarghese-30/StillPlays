import type { TrackDTO } from '../models/TrackSnapshot.js';
import type { ProviderId } from '../models/Song.js';

export interface AlbumSummary {
  id: string;
  provider: ProviderId;
  providerAlbumId: string;
  title: string;
  artist: string;
  artistId?: string;
  artwork: string;
  releaseYear?: number;
  trackCount?: number;
  externalUrl?: string;
}

export interface AlbumDetails extends AlbumSummary {
  tracks: TrackDTO[];
}

export interface ArtistSummary {
  id: string;
  provider: ProviderId;
  providerArtistId: string;
  name: string;
  artwork: string;
  followersText?: string;
  externalUrl?: string;
}

export interface ArtistDetails extends ArtistSummary {
  bio?: string;
  topTracks: TrackDTO[];
  albums: AlbumSummary[];
  similarArtists: ArtistSummary[];
}

export interface PlaylistSummary {
  id: string;
  provider: ProviderId;
  providerPlaylistId: string;
  title: string;
  author: string;
  artwork: string;
  trackCount?: number;
  externalUrl?: string;
}

export interface PlaylistDetails extends PlaylistSummary {
  description?: string;
  tracks: TrackDTO[];
}

export interface LyricsResult {
  available: boolean;
  synced: boolean;
  source: ProviderId | 'custom' | 'embedded';
  lines?: Array<{ timeMs: number; text: string }>;
  plainText?: string;
  attribution?: string;
}

export interface PlaybackSourceResult {
  provider: ProviderId;
  providerTrackId: string;
  playbackType: 'native-audio' | 'youtube-embed' | 'audio-preview' | 'external-only';
  playable: boolean;
  streamUrl?: string;
  videoId?: string;
  embedUrl?: string;
  externalUrl?: string;
  mimeType?: string;
  isPreview?: boolean;
  expiresAt?: number;
  supportsWebAudio: boolean;
  supportsDownload: boolean;
  reason?: string;
}

export interface ProviderCapabilities {
  provider: ProviderId;
  displayName: string;
  catalogueSupport: boolean;
  metadataSupport: boolean;
  artworkSupport: boolean;
  playbackSupport: 'full-native' | 'embed' | 'preview-and-link' | 'none';
  lyricsSupport: boolean;
  downloadAvailability: 'authorized' | 'unavailable';
  offlineAvailability: boolean;
  supportsWebAudio: boolean;
  supportsBackgroundPlayback: 'full' | 'browser-dependent' | 'unavailable';
  requiresAuth: boolean;
  notes: string;
}

export interface ProviderHealth {
  provider: ProviderId;
  healthy: boolean;
  status: 'healthy' | 'degraded' | 'unavailable';
  latencyMs: number;
  circuitState: 'closed' | 'open' | 'half-open';
  message?: string;
}

export interface MusicProvider {
  readonly id: ProviderId;
  getCapabilities(): ProviderCapabilities;
  checkHealth(): Promise<ProviderHealth>;
  searchSongs(query: string, limit?: number, signal?: AbortSignal): Promise<TrackDTO[]>;
  searchAlbums(query: string, limit?: number, signal?: AbortSignal): Promise<AlbumSummary[]>;
  searchArtists(query: string, limit?: number, signal?: AbortSignal): Promise<ArtistSummary[]>;
  searchPlaylists(query: string, limit?: number, signal?: AbortSignal): Promise<PlaylistSummary[]>;
  getSearchSuggestions?(query: string, signal?: AbortSignal): Promise<string[]>;
  getSongDetails(providerTrackId: string, signal?: AbortSignal): Promise<TrackDTO | null>;
  getAlbumDetails(providerAlbumId: string, signal?: AbortSignal): Promise<AlbumDetails | null>;
  getArtistDetails(providerArtistId: string, signal?: AbortSignal): Promise<ArtistDetails | null>;
  getPlaylistDetails(providerPlaylistId: string, signal?: AbortSignal): Promise<PlaylistDetails | null>;
  getRecommendations(providerTrackId?: string, signal?: AbortSignal): Promise<TrackDTO[]>;
  getLyrics(providerTrackId: string, signal?: AbortSignal): Promise<LyricsResult>;
  getPlaybackSource(providerTrackId: string, signal?: AbortSignal): Promise<PlaybackSourceResult>;
}
