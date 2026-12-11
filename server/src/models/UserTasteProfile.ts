import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IUserTasteProfile extends Document {
  userId: Types.ObjectId;
  artistAffinities: Record<string, number>;
  genreAffinities: Record<string, number>;
  languageAffinities: Record<string, number>;
  blockedArtists: string[];
  hiddenTrackIds: string[];
  dislikedTrackIds: string[];
  preferredLanguages: string[];
  explorationWeight: number;
  learningPaused: boolean;
  updatedAt: Date;
}

const UserTasteProfileSchema = new Schema<IUserTasteProfile>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    artistAffinities: { type: Schema.Types.Mixed, default: {} },
    genreAffinities: { type: Schema.Types.Mixed, default: {} },
    languageAffinities: { type: Schema.Types.Mixed, default: {} },
    blockedArtists: { type: [String], default: [] },
    hiddenTrackIds: { type: [String], default: [] },
    dislikedTrackIds: { type: [String], default: [] },
    preferredLanguages: { type: [String], default: [] },
    explorationWeight: { type: Number, default: 0.35, min: 0, max: 1 },
    learningPaused: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const UserTasteProfile = mongoose.model<IUserTasteProfile>(
  'UserTasteProfile',
  UserTasteProfileSchema
);
