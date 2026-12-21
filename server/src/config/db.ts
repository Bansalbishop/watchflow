import mongoose from 'mongoose';
import { env } from './env.js';

export async function connectDB(): Promise<void> {
  mongoose.set('strictQuery', true);
  try {
    await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 8000,
    });
    console.log(`[DB] Connected to MongoDB at ${env.MONGODB_URI.replace(/\/\/.*@/, '//***@')}`);
  } catch (err) {
    console.error('[DB] MongoDB connection failed:', err instanceof Error ? err.message : err);
    throw err;
  }
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
}
