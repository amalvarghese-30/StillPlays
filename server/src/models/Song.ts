import mongoose, { Schema, Document, Types } from 'mongoose';

export type ProviderId = 'youtube' | 'jiosaavn' | 'local';
export type PlaybackType = 'native-audio' | 'youtube-embed' | 'audio-preview' | 'external-only';
export type PlaybackAvailability = 'full' | 'preview' | 'embed' | 'external-only' | 'unavailable';
export type DownloadAvailability = 'authorized' | 'unavailable';

export interface ISong extends Document {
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
  /** Relative filename inside storage/local-music — never exposed in API responses */
  localFileName?: string;
  localFileSize?: number;
  mimeType?: string;
  bitrate?: number;
  sampleRate?: number;
  embeddedLyrics?: string;
  customLyrics?: string;
  playCount: number;
  likedBy: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const SongSchema = new Schema<ISong>(
  {
    provider: { type: String, enum: ['youtube', 'jiosaavn', 'local'], required: true, index: true },
    providerTrackId: { type: String, required: true },
    title: { type: String, required: true, trim: true, index: true },
    artist: { type: String, required: true, trim: true, index: true },
    artistId: { type: String },
    album: { type: String, default: 'Single', trim: true },
    albumId: { type: String },
    artwork: { type: String, default: '' },
    duration: { type: Number, default: 0 },
    genre: { type: String, trim: true },
    releaseYear: { type: Number },
    playbackType: {
      type: String,
      enum: ['native-audio', 'youtube-embed', 'audio-preview', 'external-only'],
      required: true,
    },
    playbackAvailability: {
      type: String,
      enum: ['full', 'preview', 'embed', 'external-only', 'unavailable'],
      required: true,
    },
    downloadAvailability: {
      type: String,
      enum: ['authorized', 'unavailable'],
      default: 'unavailable',
    },
    lyricsAvailability: { type: Boolean, default: false },
    externalUrl: { type: String },
    localFileName: { type: String, select: false },
    localFileSize: { type: Number },
    mimeType: { type: String },
    bitrate: { type: Number },
    sampleRate: { type: Number },
    embeddedLyrics: { type: String },
    customLyrics: { type: String },
    playCount: { type: Number, default: 0 },
    likedBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

SongSchema.index({ provider: 1, providerTrackId: 1 }, { unique: true });
SongSchema.index({ title: 'text', artist: 'text', album: 'text', genre: 'text' });

export const Song = mongoose.model<ISong>('Song', SongSchema);
