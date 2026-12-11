import mongoose, { Schema, Document, Types } from 'mongoose';

export type RecommendationEventType =
  | 'track_started'
  | 'track_completed'
  | 'track_skipped_early'
  | 'track_skipped_late'
  | 'track_replayed'
  | 'track_liked'
  | 'track_unliked'
  | 'track_disliked'
  | 'artist_followed'
  | 'artist_blocked'
  | 'track_hidden_from_recommendations'
  | 'track_searched'
  | 'track_added_to_queue'
  | 'track_played_next'
  | 'track_added_to_playlist'
  | 'recommendation_shown'
  | 'recommendation_clicked';

export interface IRecommendationEvent extends Document {
  userId: Types.ObjectId;
  eventType: RecommendationEventType;
  trackId?: string;
  artist?: string;
  genre?: string;
  language?: string;
  completionRatio?: number;
  mood?: string;
  createdAt: Date;
}

const RecommendationEventSchema = new Schema<IRecommendationEvent>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    eventType: { type: String, required: true },
    trackId: { type: String },
    artist: { type: String },
    genre: { type: String },
    language: { type: String },
    completionRatio: { type: Number },
    mood: { type: String },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

RecommendationEventSchema.index({ userId: 1, createdAt: -1 });
RecommendationEventSchema.index({ userId: 1, eventType: 1, createdAt: -1 });

export const RecommendationEvent = mongoose.model<IRecommendationEvent>(
  'RecommendationEvent',
  RecommendationEventSchema
);
