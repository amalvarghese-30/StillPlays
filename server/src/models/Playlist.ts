import mongoose, { Schema, Document, Types } from 'mongoose';

export type PlaylistOriginType = 'created' | 'imported';

export interface IPlaylist extends Document {
  userId: Types.ObjectId;
  name: string;
  description: string;
  artwork: string;
  isSystem: boolean;
  originType: PlaylistOriginType;
  sourceProvider?: string;
  sourcePlaylistId?: string;
  sourcePlaylistUrl?: string;
  importedAt?: Date;
  importStatus?: 'completed' | 'partial' | 'failed';
  sourceTrackCount?: number;
  matchedTrackCount?: number;
  unmatchedTrackCount?: number;
  trackCount: number;
  totalDuration: number;
  createdAt: Date;
  updatedAt: Date;
}

const PlaylistSchema = new Schema<IPlaylist>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    artwork: { type: String, default: '' },
    isSystem: { type: Boolean, default: false },
    originType: { type: String, enum: ['created', 'imported'], default: 'created' },
    sourceProvider: { type: String },
    sourcePlaylistId: { type: String },
    sourcePlaylistUrl: { type: String },
    importedAt: { type: Date },
    importStatus: { type: String, enum: ['completed', 'partial', 'failed'] },
    sourceTrackCount: { type: Number },
    matchedTrackCount: { type: Number },
    unmatchedTrackCount: { type: Number },
    trackCount: { type: Number, default: 0 },
    totalDuration: { type: Number, default: 0 },
  },
  { timestamps: true }
);

PlaylistSchema.index({ userId: 1, originType: 1, updatedAt: -1 });

export const Playlist = mongoose.model<IPlaylist>('Playlist', PlaylistSchema);
