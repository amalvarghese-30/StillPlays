import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ISearchHistory extends Document {
  userId: Types.ObjectId;
  query: string;
  providerFilter: 'all' | 'youtube' | 'jiosaavn' | 'local';
  category: 'all' | 'songs' | 'albums' | 'artists' | 'playlists';
  searchedAt: Date;
}

const SearchHistorySchema = new Schema<ISearchHistory>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  query: { type: String, required: true, trim: true },
  providerFilter: {
    type: String,
    enum: ['all', 'youtube', 'jiosaavn', 'local'],
    default: 'all',
  },
  category: {
    type: String,
    enum: ['all', 'songs', 'albums', 'artists', 'playlists'],
    default: 'all',
  },
  searchedAt: { type: Date, default: Date.now, index: true },
});

SearchHistorySchema.index({ userId: 1, searchedAt: -1 });

export const SearchHistory = mongoose.model<ISearchHistory>('SearchHistory', SearchHistorySchema);
