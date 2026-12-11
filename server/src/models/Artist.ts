import mongoose, { Schema, Document, Types } from 'mongoose';
import type { ProviderId } from './Song.js';

export interface IArtist extends Document {
  provider: ProviderId;
  providerArtistId: string;
  name: string;
  artwork: string;
  bio?: string;
  genres: string[];
  followersText?: string;
  externalUrl?: string;
  savedBy: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const ArtistSchema = new Schema<IArtist>(
  {
    provider: { type: String, enum: ['youtube', 'jiosaavn', 'local'], required: true },
    providerArtistId: { type: String, required: true },
    name: { type: String, required: true, trim: true, index: true },
    artwork: { type: String, default: '' },
    bio: { type: String },
    genres: [{ type: String }],
    followersText: { type: String },
    externalUrl: { type: String },
    savedBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

ArtistSchema.index({ provider: 1, providerArtistId: 1 }, { unique: true });

export const Artist = mongoose.model<IArtist>('Artist', ArtistSchema);
