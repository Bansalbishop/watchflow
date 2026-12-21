import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User, IUser } from '../models/User.js';
import { WatchlistItem } from '../models/WatchlistItem.js';
import { WatchHistory } from '../models/WatchHistory.js';
import { Favourite } from '../models/Favourite.js';
import { Schedule } from '../models/Schedule.js';
import { EpisodeProgress } from '../models/EpisodeProgress.js';
import { requireAuth } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { asyncHandler, validate, AppError } from '../middleware/errorHandler.js';
import { signToken, setAuthCookie, clearAuthCookie } from '../utils/jwt.js';

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
  timezone: z.string().optional().default('UTC'),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  timezone: z.string().min(1).max(64).optional(),
  preferences: z
    .object({
      startDate: z.string().nullable().optional(),
      autoReschedule: z.boolean().optional(),
      paused: z.boolean().optional(),
      excludedDays: z.array(z.number().int().min(0).max(6)).optional(),
      franchiseReleaseMode: z.enum(['wait_for_release', 'released_first']).optional(),
      calendarView: z.enum(['month', 'week', 'timeline', 'upcoming']).optional(),
      notifications: z
        .object({
          missedReminders: z.boolean().optional(),
          releaseAlerts: z.boolean().optional(),
          dailyDigest: z.boolean().optional(),
        })
        .optional(),
    })
    .optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

function sanitizeUser(user: IUser) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    timezone: user.timezone,
    preferences: user.preferences,
    createdAt: user.createdAt,
  };
}

router.post(
  '/register',
  authLimiter,
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    const { name, email, password, timezone } = req.body;
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      throw new AppError('An account with this email already exists', 409);
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
      timezone: timezone || 'UTC',
    });

    const token = signToken({ userId: user._id.toString(), email: user.email });
    setAuthCookie(res, token);

    res.status(201).json({ success: true, data: { user: sanitizeUser(user) } });
  })
);

router.post(
  '/login',
  authLimiter,
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
    if (!user) {
      throw new AppError('Invalid email or password', 401);
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      throw new AppError('Invalid email or password', 401);
    }

    const token = signToken({ userId: user._id.toString(), email: user.email });
    setAuthCookie(res, token);

    res.json({ success: true, data: { user: sanitizeUser(user) } });
  })
);

router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ success: true, message: 'Signed out' });
});

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: { user: sanitizeUser(req.user!) } });
  })
);

router.patch(
  '/me',
  requireAuth,
  validate(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const { name, timezone, preferences } = req.body;
    if (name !== undefined) user.name = name;
    if (timezone !== undefined) user.timezone = timezone;
    if (preferences) {
      user.preferences = {
        ...user.preferences,
        ...preferences,
        notifications: {
          ...user.preferences.notifications,
          ...(preferences.notifications || {}),
        },
      };
    }
    await user.save();
    res.json({ success: true, data: { user: sanitizeUser(user) } });
  })
);

router.post(
  '/change-password',
  requireAuth,
  validate(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.userId).select('+passwordHash');
    if (!user) throw new AppError('Account not found', 404);

    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) throw new AppError('Current password is incorrect', 400);

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    await user.save();

    res.json({ success: true, message: 'Password updated successfully' });
  })
);

router.delete(
  '/account',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    await Promise.all([
      WatchlistItem.deleteMany({ userId }),
      WatchHistory.deleteMany({ userId }),
      Favourite.deleteMany({ userId }),
      Schedule.deleteMany({ userId }),
      EpisodeProgress.deleteMany({ userId }),
      User.findByIdAndDelete(userId),
    ]);
    clearAuthCookie(res);
    res.json({ success: true, message: 'Account and all associated data deleted' });
  })
);

export default router;
