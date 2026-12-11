import mongoose, { Schema, Document, Types } from 'mongoose';
import type { ProviderId } from './Song.js';

export interface IAlbum extends Document {
  provider: ProviderId;
  providerAlbumId: string;
  title: string;
  artist: string;
  artistId?: string;
  artwork: string;
  releaseYear?: number;
  trackCount: number;
  externalUrl?: string;
  savedBy: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const AlbumSchema = new Schema<IAlbum>(
  {
    provider: { type: String, enum: ['youtube', 'jiosaavn', 'local'], required: true },
    providerAlbumId: { type: String, required: true },
    title: { type: String, required: true, trim: true, index: true },
    artist: { type: String, required: true, trim: true },
    artistId: { type: String },
    artwork: { type: String, default: '' },
    releaseYear: { type: Number },
    trackCount: { type: Number, default: 0 },
    externalUrl: { type: String },
    savedBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

AlbumSchema.index({ provider: 1, providerAlbumId: 1 }, { unique: true });

export const Album = mongoose.model<IAlbum>('Album', AlbumSchema);
