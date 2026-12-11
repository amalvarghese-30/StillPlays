import mongoose, { Schema, Document, Types } from 'mongoose';
import { TrackSnapshotSchema, type TrackDTO } from './TrackSnapshot.js';
import type { ProviderId } from './Song.js';

export interface IListeningHistory extends Document {
  userId: Types.ObjectId;
  provider: ProviderId;
  providerTrackId: string;
  trackSnapshot: TrackDTO;
  playedAt: Date;
  durationListened: number;
  completed: boolean;
}

const ListeningHistorySchema = new Schema<IListeningHistory>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  provider: { type: String, enum: ['youtube', 'jiosaavn', 'local'], required: true },
  providerTrackId: { type: String, required: true },
  trackSnapshot: { type: TrackSnapshotSchema, required: true },
  playedAt: { type: Date, default: Date.now, index: true },
  durationListened: { type: Number, default: 0 },
  completed: { type: Boolean, default: false },
});

ListeningHistorySchema.index({ userId: 1, playedAt: -1 });
ListeningHistorySchema.index({ userId: 1, provider: 1, providerTrackId: 1 });

export const ListeningHistory = mongoose.model<IListeningHistory>(
  'ListeningHistory',
  ListeningHistorySchema
);
