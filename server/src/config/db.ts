import mongoose from 'mongoose';
import { env } from './env.js';

export async function connectDatabase(): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.mongoUri, {
    serverSelectionTimeoutMS: 8000,
    maxPoolSize: 50,
    minPoolSize: 5,
  });
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}

export function getDatabaseHealth(): { connected: boolean; state: number; name: string } {
  return {
    connected: mongoose.connection.readyState === 1,
    state: mongoose.connection.readyState,
    name: mongoose.connection.name || 'stillworks_music',
  };
}
