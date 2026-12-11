import mongoose, { Schema, Document } from 'mongoose';
import type { ProviderId } from './Song.js';

export interface IProviderConfiguration extends Document {
  providerId: ProviderId;
  displayName: string;
  enabled: boolean;
  priority: number;
  timeoutMs: number;
  rateLimitPerMin: number;
  circuitState: 'closed' | 'open' | 'half-open';
  consecutiveFailures: number;
  lastHealthCheckAt?: Date;
  lastHealthStatus: 'healthy' | 'degraded' | 'unavailable' | 'unknown';
  lastError?: string;
  settings: Record<string, unknown>;
  updatedAt: Date;
}

const ProviderConfigurationSchema = new Schema<IProviderConfiguration>(
  {
    providerId: {
      type: String,
      enum: ['youtube', 'jiosaavn', 'local'],
      required: true,
      unique: true,
    },
    displayName: { type: String, required: true },
    enabled: { type: Boolean, default: true },
    priority: { type: Number, default: 1 },
    timeoutMs: { type: Number, default: 12000 },
    rateLimitPerMin: { type: Number, default: 120 },
    circuitState: {
      type: String,
      enum: ['closed', 'open', 'half-open'],
      default: 'closed',
    },
    consecutiveFailures: { type: Number, default: 0 },
    lastHealthCheckAt: { type: Date },
    lastHealthStatus: {
      type: String,
      enum: ['healthy', 'degraded', 'unavailable', 'unknown'],
      default: 'unknown',
    },
    lastError: { type: String },
    settings: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

export const ProviderConfiguration = mongoose.model<IProviderConfiguration>(
  'ProviderConfiguration',
  ProviderConfigurationSchema
);
