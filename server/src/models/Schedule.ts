import mongoose, { Schema, Document } from 'mongoose';

export interface ISchedule extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  date: string; // YYYY-MM-DD in user's local timezone
  itemIds: mongoose.Types.ObjectId[];
  scheduleType: 'movie' | 'tv_season' | 'empty';
  locked: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const scheduleSchema = new Schema<ISchedule>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: String, required: true },
    itemIds: [{ type: Schema.Types.ObjectId, ref: 'WatchlistItem' }],
    scheduleType: { type: String, enum: ['movie', 'tv_season', 'empty'], default: 'empty' },
    locked: { type: Boolean, default: false },
  },
  { timestamps: true }
);

scheduleSchema.index({ userId: 1, date: 1 }, { unique: true });

export const Schedule = mongoose.model<ISchedule>('Schedule', scheduleSchema);
