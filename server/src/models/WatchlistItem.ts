import mongoose, { Schema, Document } from 'mongoose';

export type WatchlistMediaType = 'movie' | 'tv_season';
export type WatchStatus =
  | 'queued'
  | 'scheduled'
  | 'watching'
  | 'watched'
  | 'missed'
  | 'waiting_release';
export type WatchPriority = 'high' | 'normal' | 'low';
export type AddMode = 'auto' | 'specific_date' | 'end_of_watchlist' | 'on_release';

export interface MediaMetadata {
  posterPath: string | null;
  backdropPath: string | null;
  overview: string;
  releaseDate: string | null; // YYYY-MM-DD
  runtime: number; // minutes (total season runtime for tv_season)
  runtimeSource: 'confirmed' | 'estimated';
  genres: string[];
  voteAverage: number;
  tagline?: string;
  seriesName?: string;
  seasonName?: string;
  episodeCount?: number;
  averageEpisodeRuntime?: number;
  originalLanguage?: string;
}

export interface IWatchlistItem extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  tmdbId: number;
  mediaType: WatchlistMediaType;
  title: string;
  metadata: MediaMetadata;
  collectionId: number | null;
  collectionName: string | null;
  franchiseKey: string | null;
  franchiseName: string | null;
  franchiseOrder: number | null;
  parentSeriesId: number | null;
  seasonNumber: number | null;
  status: WatchStatus;
  priority: WatchPriority;
  addMode: AddMode;
  requestedDate: string | null; // YYYY-MM-DD if specific_date
  scheduledDate: string | null; // YYYY-MM-DD (Friday for tv_season)
  scheduledEndDate: string | null; // YYYY-MM-DD (Sunday for tv_season)
  locked: boolean;
  queuePosition: number;
  completionDate: Date | null;
  rating: number | null;
  review: string;
  notes: string;
  missedCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const metadataSchema = new Schema<MediaMetadata>(
  {
    posterPath: { type: String, default: null },
    backdropPath: { type: String, default: null },
    overview: { type: String, default: '' },
    releaseDate: { type: String, default: null },
    runtime: { type: Number, default: 0 },
    runtimeSource: { type: String, enum: ['confirmed', 'estimated'], default: 'estimated' },
    genres: { type: [String], default: [] },
    voteAverage: { type: Number, default: 0 },
    tagline: { type: String, default: '' },
    seriesName: { type: String },
    seasonName: { type: String },
    episodeCount: { type: Number, default: 0 },
    averageEpisodeRuntime: { type: Number, default: 0 },
    originalLanguage: { type: String, default: 'en' },
  },
  { _id: false }
);

const watchlistItemSchema = new Schema<IWatchlistItem>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tmdbId: { type: Number, required: true },
    mediaType: { type: String, enum: ['movie', 'tv_season'], required: true },
    title: { type: String, required: true, trim: true },
    metadata: { type: metadataSchema, default: () => ({}) },
    collectionId: { type: Number, default: null },
    collectionName: { type: String, default: null },
    franchiseKey: { type: String, default: null, index: true },
    franchiseName: { type: String, default: null },
    franchiseOrder: { type: Number, default: null },
    parentSeriesId: { type: Number, default: null, index: true },
    seasonNumber: { type: Number, default: null },
    status: {
      type: String,
      enum: ['queued', 'scheduled', 'watching', 'watched', 'missed', 'waiting_release'],
      default: 'queued',
      index: true,
    },
    priority: { type: String, enum: ['high', 'normal', 'low'], default: 'normal' },
    addMode: {
      type: String,
      enum: ['auto', 'specific_date', 'end_of_watchlist', 'on_release'],
      default: 'auto',
    },
    requestedDate: { type: String, default: null },
    scheduledDate: { type: String, default: null, index: true },
    scheduledEndDate: { type: String, default: null },
    locked: { type: Boolean, default: false },
    queuePosition: { type: Number, default: () => Date.now() },
    completionDate: { type: Date, default: null },
    rating: { type: Number, min: 0.5, max: 10, default: null },
    review: { type: String, default: '', maxlength: 4000 },
    notes: { type: String, default: '', maxlength: 2000 },
    missedCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

watchlistItemSchema.index(
  { userId: 1, tmdbId: 1, mediaType: 1, seasonNumber: 1 },
  { unique: true }
);
watchlistItemSchema.index({ userId: 1, scheduledDate: 1 });
watchlistItemSchema.index({ userId: 1, franchiseKey: 1, franchiseOrder: 1 });

export const WatchlistItem = mongoose.model<IWatchlistItem>('WatchlistItem', watchlistItemSchema);
