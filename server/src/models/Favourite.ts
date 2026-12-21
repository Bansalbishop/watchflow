import mongoose, { Schema, Document } from 'mongoose';

export interface IFavourite extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  tmdbId: number;
  mediaType: 'movie' | 'tv';
  title: string;
  metadata: {
    posterPath: string | null;
    backdropPath: string | null;
    overview: string;
    releaseDate: string | null;
    genres: string[];
    voteAverage: number;
    runtime: number;
  };
  rating: number | null;
  review: string;
  createdAt: Date;
  updatedAt: Date;
}

const favouriteSchema = new Schema<IFavourite>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tmdbId: { type: Number, required: true },
    mediaType: { type: String, enum: ['movie', 'tv'], required: true },
    title: { type: String, required: true },
    metadata: {
      posterPath: { type: String, default: null },
      backdropPath: { type: String, default: null },
      overview: { type: String, default: '' },
      releaseDate: { type: String, default: null },
      genres: { type: [String], default: [] },
      voteAverage: { type: Number, default: 0 },
      runtime: { type: Number, default: 0 },
    },
    rating: { type: Number, min: 0.5, max: 10, default: null },
    review: { type: String, default: '', maxlength: 4000 },
  },
  { timestamps: true }
);

favouriteSchema.index({ userId: 1, tmdbId: 1, mediaType: 1 }, { unique: true });

export const Favourite = mongoose.model<IFavourite>('Favourite', favouriteSchema);
