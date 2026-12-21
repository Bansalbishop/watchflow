import mongoose, { Schema, Document } from 'mongoose';

export type HistoryMediaType = 'movie' | 'tv_season' | 'tv_episode';

export interface IWatchHistory extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  watchlistItemId: mongoose.Types.ObjectId | null;
  tmdbId: number;
  parentSeriesId: number | null;
  mediaType: HistoryMediaType;
  title: string;
  posterPath: string | null;
  genres: string[];
  watchedDate: Date;
  runtime: number; // minutes
  runtimeSource: 'confirmed' | 'estimated';
  seasonNumber: number | null;
  episodeNumber: number | null;
  rating: number | null;
  review: string;
  franchiseKey: string | null;
  franchiseName: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const watchHistorySchema = new Schema<IWatchHistory>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    watchlistItemId: { type: Schema.Types.ObjectId, ref: 'WatchlistItem', default: null },
    tmdbId: { type: Number, required: true },
    parentSeriesId: { type: Number, default: null },
    mediaType: { type: String, enum: ['movie', 'tv_season', 'tv_episode'], required: true },
    title: { type: String, required: true },
    posterPath: { type: String, default: null },
    genres: { type: [String], default: [] },
    watchedDate: { type: Date, default: () => new Date(), index: true },
    runtime: { type: Number, default: 0 },
    runtimeSource: { type: String, enum: ['confirmed', 'estimated'], default: 'estimated' },
    seasonNumber: { type: Number, default: null },
    episodeNumber: { type: Number, default: null },
    rating: { type: Number, min: 0.5, max: 10, default: null },
    review: { type: String, default: '', maxlength: 4000 },
    franchiseKey: { type: String, default: null },
    franchiseName: { type: String, default: null },
  },
  { timestamps: true }
);

watchHistorySchema.index({ userId: 1, watchedDate: -1 });

export const WatchHistory = mongoose.model<IWatchHistory>('WatchHistory', watchHistorySchema);
