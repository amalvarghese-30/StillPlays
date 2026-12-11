import mongoose, { Schema, Document } from 'mongoose';

export interface IErrorLog extends Document {
  level: 'error' | 'warn' | 'info';
  source: string;
  message: string;
  details?: string;
  createdAt: Date;
}

const ErrorLogSchema = new Schema<IErrorLog>({
  level: { type: String, enum: ['error', 'warn', 'info'], default: 'error' },
  source: { type: String, required: true, index: true },
  message: { type: String, required: true },
  details: { type: String },
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 30 },
});

export const ErrorLog = mongoose.model<IErrorLog>('ErrorLog', ErrorLogSchema);
