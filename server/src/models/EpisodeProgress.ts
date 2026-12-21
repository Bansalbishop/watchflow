import mongoose, { Schema, Document } from 'mongoose';

export interface IEpisodeProgress extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  watchlistItemId: mongoose.Types.ObjectId | null;
  parentSeriesId: number;
  tmdbId: number; // episode or season TMDB id
  seasonNumber: number;
  episodeNumber: number;
  episodeName: string;
  runtime: number;
  runtimeSource: 'confirmed' | 'estimated';
  airDate: string | null;
  watched: boolean;
  watchedDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const episodeProgressSchema = new Schema<IEpisodeProgress>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    watchlistItemId: { type: Schema.Types.ObjectId, ref: 'WatchlistItem', default: null },
    parentSeriesId: { type: Number, required: true },
    tmdbId: { type: Number, default: 0 },
    seasonNumber: { type: Number, required: true },
    episodeNumber: { type: Number, required: true },
    episodeName: { type: String, default: '' },
    runtime: { type: Number, default: 45 },
    runtimeSource: { type: String, enum: ['confirmed', 'estimated'], default: 'estimated' },
    airDate: { type: String, default: null },
    watched: { type: Boolean, default: false },
    watchedDate: { type: Date, default: null },
  },
  { timestamps: true }
);

episodeProgressSchema.index(
  { userId: 1, parentSeriesId: 1, seasonNumber: 1, episodeNumber: 1 },
  { unique: true }
);

export const EpisodeProgress = mongoose.model<IEpisodeProgress>(
  'EpisodeProgress',
  episodeProgressSchema
);
