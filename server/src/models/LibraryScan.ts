import mongoose, { Schema, Document } from 'mongoose';

export interface ILibraryScan extends Document {
  status: 'idle' | 'running' | 'completed' | 'failed';
  totalFiles: number;
  processedFiles: number;
  addedFiles: number;
  updatedFiles: number;
  skippedFiles: number;
  removedFiles: number;
  scanErrors: Array<{ file: string; message: string }>;
  startedAt: Date;
  completedAt?: Date;
}

const LibraryScanSchema = new Schema<ILibraryScan>({
  status: {
    type: String,
    enum: ['idle', 'running', 'completed', 'failed'],
    default: 'idle',
    index: true,
  },
  totalFiles: { type: Number, default: 0 },
  processedFiles: { type: Number, default: 0 },
  addedFiles: { type: Number, default: 0 },
  updatedFiles: { type: Number, default: 0 },
  skippedFiles: { type: Number, default: 0 },
  removedFiles: { type: Number, default: 0 },
  scanErrors: [{ file: String, message: String }],
  startedAt: { type: Date, default: Date.now },
  completedAt: { type: Date },
});

export const LibraryScan = mongoose.model<ILibraryScan>('LibraryScan', LibraryScanSchema);
