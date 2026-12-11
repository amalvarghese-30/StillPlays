import mongoose, { Schema, Document } from 'mongoose';
import { TrackSnapshotSchema, type TrackDTO } from './TrackSnapshot.js';

export interface IActiveSession extends Document {
  sessionKey: string;
  userId?: string;
  displayName: string;
  email?: string;
  avatar?: string;
  isGuest: boolean;
  currentTrack?: TrackDTO;
  isPlaying: boolean;
  lastSeenAt: Date;
}

const ActiveSessionSchema = new Schema<IActiveSession>({
  sessionKey: { type: String, required: true, unique: true },
  userId: { type: String },
  displayName: { type: String, default: 'Guest Listener' },
  email: { type: String },
  avatar: { type: String },
  isGuest: { type: Boolean, default: true },
  currentTrack: { type: TrackSnapshotSchema, required: false },
  isPlaying: { type: Boolean, default: false },
  lastSeenAt: { type: Date, default: Date.now, expires: 120 },
});

export const ActiveSession = mongoose.model<IActiveSession>('ActiveSession', ActiveSessionSchema);
