import mongoose, { Schema, Document, Types } from 'mongoose';
import type { ProviderId } from './Song.js';

export interface IDownloadMetadata extends Document {
  userId: Types.ObjectId;
  trackId: string;
  provider: ProviderId;
  providerTrackId: string;
  title: string;
  artist: string;
  album: string;
  artwork: string;
  duration: number;
  quality: string;
  sizeBytes: number;
  storageBackend: 'indexeddb' | 'cache-storage' | 'opfs';
  status: 'completed' | 'removed';
  downloadedAt: Date;
}

const DownloadMetadataSchema = new Schema<IDownloadMetadata>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  trackId: { type: String, required: true },
  provider: { type: String, enum: ['youtube', 'jiosaavn', 'local'], required: true },
  providerTrackId: { type: String, required: true },
  title: { type: String, required: true },
  artist: { type: String, required: true },
  album: { type: String, default: 'Single' },
  artwork: { type: String, default: '' },
  duration: { type: Number, default: 0 },
  quality: { type: String, default: 'original' },
  sizeBytes: { type: Number, default: 0 },
  storageBackend: {
    type: String,
    enum: ['indexeddb', 'cache-storage', 'opfs'],
    default: 'indexeddb',
  },
  status: { type: String, enum: ['completed', 'removed'], default: 'completed' },
  downloadedAt: { type: Date, default: Date.now },
});

DownloadMetadataSchema.index({ userId: 1, trackId: 1 }, { unique: true });

export const DownloadMetadata = mongoose.model<IDownloadMetadata>(
  'DownloadMetadata',
  DownloadMetadataSchema
);
