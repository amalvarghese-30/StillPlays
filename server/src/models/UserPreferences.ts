import mongoose, { Schema, Document, Types } from 'mongoose';
import { TrackSnapshotSchema, type TrackDTO } from './TrackSnapshot.js';

export interface AudioSettings {
  eqPreset: 'flat' | 'bass' | 'vocal' | 'club' | 'acoustic' | 'late-night' | 'custom';
  customBands: number[];
  bassBoost: number;
  treble: number;
  playbackSpeed: number;
  crossfadeSeconds: number;
  gapless: boolean;
  normalizeVolume: boolean;
  audioQuality: 'high' | 'medium' | 'low';
  rememberVolume: boolean;
  rememberPosition: boolean;
  volume: number;
}

export interface IUserPreferences extends Document {
  userId: Types.ObjectId;
  theme: 'dark' | 'light' | 'system';
  accentColor: string;
  backgroundIntensity: number;
  backgroundBlur: number;
  visualizerStyle: 'ambient' | 'spectrum' | 'waveform' | 'circular';
  visualizerEnabled: boolean;
  reducedMotion: boolean;
  compactPlayer: boolean;
  artworkSize: 'standard' | 'large' | 'immersive';
  defaultLandingPage: string;
  defaultProviderFilter: 'all' | 'youtube' | 'jiosaavn' | 'local';
  audioSettings: AudioSettings;
  lastSession?: {
    track?: TrackDTO;
    positionSeconds: number;
    queue: TrackDTO[];
    updatedAt: Date;
  };
  updatedAt: Date;
}

const UserPreferencesSchema = new Schema<IUserPreferences>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    theme: { type: String, enum: ['dark', 'light', 'system'], default: 'dark' },
    accentColor: { type: String, default: '#9333ea' },
    backgroundIntensity: { type: Number, default: 75, min: 0, max: 100 },
    backgroundBlur: { type: Number, default: 72, min: 20, max: 120 },
    visualizerStyle: {
      type: String,
      enum: ['ambient', 'spectrum', 'waveform', 'circular'],
      default: 'ambient',
    },
    visualizerEnabled: { type: Boolean, default: true },
    reducedMotion: { type: Boolean, default: false },
    compactPlayer: { type: Boolean, default: false },
    artworkSize: { type: String, enum: ['standard', 'large', 'immersive'], default: 'large' },
    defaultLandingPage: { type: String, default: '/' },
    defaultProviderFilter: {
      type: String,
      enum: ['all', 'youtube', 'jiosaavn', 'local'],
      default: 'all',
    },
    audioSettings: {
      eqPreset: { type: String, default: 'flat' },
      customBands: { type: [Number], default: [0, 0, 0, 0, 0] },
      bassBoost: { type: Number, default: 0 },
      treble: { type: Number, default: 0 },
      playbackSpeed: { type: Number, default: 1.0 },
      crossfadeSeconds: { type: Number, default: 0 },
      gapless: { type: Boolean, default: true },
      normalizeVolume: { type: Boolean, default: false },
      audioQuality: { type: String, enum: ['high', 'medium', 'low'], default: 'high' },
      rememberVolume: { type: Boolean, default: true },
      rememberPosition: { type: Boolean, default: true },
      volume: { type: Number, default: 0.85 },
    },
    lastSession: {
      track: { type: TrackSnapshotSchema, required: false },
      positionSeconds: { type: Number, default: 0 },
      queue: { type: [TrackSnapshotSchema], default: [] },
      updatedAt: { type: Date },
    },
  },
  { timestamps: true }
);

export const UserPreferences = mongoose.model<IUserPreferences>(
  'UserPreferences',
  UserPreferencesSchema
);
