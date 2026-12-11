import mongoose, { Schema, Document, Types } from 'mongoose';
import { TrackSnapshotSchema, type TrackDTO } from './TrackSnapshot.js';
import type { ProviderId } from './Song.js';

export interface IPlaylistTrack extends Document {
  playlistId: Types.ObjectId;
  position: number;
  provider: ProviderId;
  providerTrackId: string;
  trackSnapshot: TrackDTO;
  addedAt: Date;
}

const PlaylistTrackSchema = new Schema<IPlaylistTrack>({
  playlistId: { type: Schema.Types.ObjectId, ref: 'Playlist', required: true, index: true },
  position: { type: Number, required: true, default: 0 },
  provider: { type: String, enum: ['youtube', 'jiosaavn', 'local'], required: true },
  providerTrackId: { type: String, required: true },
  trackSnapshot: { type: TrackSnapshotSchema, required: true },
  addedAt: { type: Date, default: Date.now },
});

PlaylistTrackSchema.index({ playlistId: 1, position: 1 });
PlaylistTrackSchema.index({ playlistId: 1, provider: 1, providerTrackId: 1 });

export const PlaylistTrack = mongoose.model<IPlaylistTrack>('PlaylistTrack', PlaylistTrackSchema);
