export type ProviderId = 'youtube' | 'jiosaavn' | 'local';
export type PlaybackType = 'native-audio' | 'youtube-embed' | 'audio-preview' | 'external-only';
export type PlaybackAvailability = 'full' | 'preview' | 'embed' | 'external-only' | 'unavailable';
export type PlaybackStatus =
  | 'idle'
  | 'resolving'
  | 'loading'
  | 'buffering'
  | 'playing'
  | 'paused'
  | 'ended'
  | 'unavailable'
  | 'error';
export type CapabilitySupport = 'supported' | 'unsupported' | 'unknown' | 'not_applicable';
export type DownloadAvailability = 'authorized' | 'unavailable';
export type VisualizerStyle = 'ambient' | 'spectrum' | 'waveform' | 'circular';

export interface Track {
  id: string;
  provider: ProviderId;
  providerTrackId: string;
  title: string;
  artist: string;
  artistId?: string;
  album: string;
  albumId?: string;
  artwork: string;
  duration: number;
  genre?: string;
  releaseYear?: number;
  playbackType: PlaybackType;
  playbackAvailability: PlaybackAvailability;
  downloadAvailability: DownloadAvailability;
  lyricsAvailability: boolean;
  externalUrl?: string;
  liked?: boolean;
  audioQuality?: string;
  offlineBlobUrl?: string;
}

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
  saved?: boolean;
}

export interface AlbumDetails extends AlbumSummary {
  tracks: Track[];
}

export interface ArtistSummary {
  id: string;
  provider: ProviderId;
  providerArtistId: string;
  name: string;
  artwork: string;
  followersText?: string;
  externalUrl?: string;
  saved?: boolean;
}

export interface ArtistDetails extends ArtistSummary {
  bio?: string;
  topTracks: Track[];
  albums: AlbumSummary[];
  similarArtists: ArtistSummary[];
}

export interface PlaylistSummary {
  id: string;
  name: string;
  description: string;
  artwork: string;
  trackCount: number;
  totalDuration: number;
  originType?: 'created' | 'imported';
  sourceProvider?: string;
  sourcePlaylistUrl?: string;
  importedAt?: string;
  sourceTrackCount?: number;
  matchedTrackCount?: number;
  unmatchedTrackCount?: number;
  pinned?: boolean;
  folder?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PlaybackContextInfo {
  label: string;
  sublabel?: string;
  route?: string;
}

export interface ExternalPlaylistSummary {
  id: string;
  provider: ProviderId;
  providerPlaylistId: string;
  title: string;
  author: string;
  artwork: string;
  trackCount?: number;
  externalUrl?: string;
}

export interface ExternalPlaylistDetails extends ExternalPlaylistSummary {
  description?: string;
  tracks: Track[];
}

export interface PlaybackSourceInfo {
  provider: ProviderId;
  providerTrackId: string;
  playbackType: PlaybackType;
  playable: boolean;
  streamUrl?: string;
  videoId?: string;
  embedUrl?: string;
  externalUrl?: string;
  mimeType?: string;
  isPreview?: boolean;
  supportsWebAudio: boolean;
  supportsDownload: boolean;
  reason?: string;
}

export interface LyricsData {
  available: boolean;
  synced: boolean;
  source: string;
  lines?: Array<{ timeMs: number; text: string }>;
  plainText?: string;
  attribution?: string;
}

export interface AudioSettings {
  eqPreset: 'flat' | 'bass' | 'vocal' | 'club' | 'acoustic' | 'late-night' | 'custom';
  customBands: number[];
  bassBoost: number;
  treble: number;
  playbackSpeed: number;
  crossfadeSeconds: number;
  gapless: boolean;
  normalizeVolume: boolean;
  normalizationLevel?: 'quiet' | 'normal' | 'loud';
  autoMix?: boolean;
  audioQuality: 'high' | 'medium' | 'low';
  streamingQuality?: 'low' | 'normal' | 'high' | 'very-high';
  downloadQuality?: 'low' | 'normal' | 'high' | 'very-high';
  wifiOnlyDownloads?: boolean;
  rememberVolume: boolean;
  rememberPosition: boolean;
  volume: number;
}

export interface UserPreferences {
  theme: 'dark' | 'light' | 'system';
  accentColor: string;
  backgroundIntensity: number;
  backgroundBlur: number;
  visualizerStyle: VisualizerStyle;
  visualizerEnabled: boolean;
  reducedMotion: boolean;
  compactPlayer: boolean;
  artworkSize: 'standard' | 'large' | 'immersive';
  defaultLandingPage: string;
  defaultProviderFilter: 'all' | 'youtube' | 'jiosaavn' | 'local';
  audioSettings: AudioSettings;
  lastSession?: {
    track?: Track;
    positionSeconds: number;
    queue: Track[];
  };
}

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  role: 'admin' | 'user';
  displayName: string;
  avatar?: string;
  lastLoginAt?: string;
}

export interface ProviderCapability {
  provider: ProviderId;
  displayName: string;
  catalogueSupport: boolean;
  metadataSupport: boolean;
  artworkSupport: boolean;
  playbackSupport: string;
  lyricsSupport: boolean;
  downloadAvailability: DownloadAvailability;
  offlineAvailability: boolean;
  supportsWebAudio: boolean;
  supportsBackgroundPlayback: string;
  requiresAuth: boolean;
  notes: string;
  enabled?: boolean;
  lastHealthStatus?: string;
  circuitState?: string;
}
