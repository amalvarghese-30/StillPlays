import { z } from 'zod';
import { Schema } from 'mongoose';
import type {
  DownloadAvailability,
  PlaybackAvailability,
  PlaybackType,
  ProviderId,
} from './Song.js';

export interface TrackDTO {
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
}

export const trackSnapshotZodSchema = z.object({
  id: z.string().min(1),
  provider: z.enum(['youtube', 'jiosaavn', 'local']),
  providerTrackId: z.string().min(1),
  title: z.string().min(1),
  artist: z.string().nullish().transform((v) => (v && v.trim() ? v.trim() : 'Unknown Artist')),
  artistId: z.string().nullish().transform((v) => v || undefined),
  album: z.string().nullish().transform((v) => (v && v.trim() ? v.trim() : 'Single')),
  albumId: z.string().nullish().transform((v) => v || undefined),
  artwork: z.string().nullish().transform((v) => v || ''),
  duration: z.number().nullish().transform((v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)),
  genre: z.string().nullish().transform((v) => v || undefined),
  releaseYear: z.number().nullish().transform((v) => v ?? undefined),
  playbackType: z.enum(['native-audio', 'youtube-embed', 'audio-preview', 'external-only']).default('youtube-embed'),
  playbackAvailability: z.enum(['full', 'preview', 'embed', 'external-only', 'unavailable']).default('embed'),
  downloadAvailability: z.enum(['authorized', 'unavailable']).default('unavailable'),
  lyricsAvailability: z.boolean().default(false),
  externalUrl: z.string().nullish().transform((v) => v || undefined),
  audioQuality: z.string().nullish().transform((v) => v || undefined),
});

export const TrackSnapshotSchema = new Schema<TrackDTO>(
  {
    id: { type: String, required: true },
    provider: { type: String, enum: ['youtube', 'jiosaavn', 'local'], required: true },
    providerTrackId: { type: String, required: true },
    title: { type: String, required: true },
    artist: { type: String, required: true },
    artistId: { type: String },
    album: { type: String, default: 'Single' },
    albumId: { type: String },
    artwork: { type: String, default: '' },
    duration: { type: Number, default: 0 },
    genre: { type: String },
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
    audioQuality: { type: String },
  },
  { _id: false }
);
