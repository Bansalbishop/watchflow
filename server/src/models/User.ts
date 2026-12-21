import mongoose, { Schema, Document } from 'mongoose';

export type FranchiseReleaseMode = 'wait_for_release' | 'released_first';
export type CalendarViewType = 'month' | 'week' | 'timeline' | 'upcoming';

export interface UserPreferences {
  startDate: string | null; // YYYY-MM-DD
  autoReschedule: boolean;
  paused: boolean;
  excludedDays: number[]; // 0=Sun..6=Sat
  franchiseReleaseMode: FranchiseReleaseMode;
  calendarView: CalendarViewType;
  notifications: {
    missedReminders: boolean;
    releaseAlerts: boolean;
    dailyDigest: boolean;
  };
}

export interface IUser extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  timezone: string;
  preferences: UserPreferences;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: { type: String, required: true, select: false },
    timezone: { type: String, default: 'UTC' },
    preferences: {
      startDate: { type: String, default: null },
      autoReschedule: { type: Boolean, default: true },
      paused: { type: Boolean, default: false },
      excludedDays: { type: [Number], default: [] },
      franchiseReleaseMode: {
        type: String,
        enum: ['wait_for_release', 'released_first'],
        default: 'released_first',
      },
      calendarView: {
        type: String,
        enum: ['month', 'week', 'timeline', 'upcoming'],
        default: 'month',
      },
      notifications: {
        missedReminders: { type: Boolean, default: true },
        releaseAlerts: { type: Boolean, default: true },
        dailyDigest: { type: Boolean, default: false },
      },
    },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>('User', userSchema);
