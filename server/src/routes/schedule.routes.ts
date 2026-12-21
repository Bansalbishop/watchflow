import { Router } from 'express';
import { z } from 'zod';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import { Schedule } from '../models/Schedule.js';
import { WatchlistItem } from '../models/WatchlistItem.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, validate, AppError } from '../middleware/errorHandler.js';
import {
  rebuildUserSchedule,
  getLocalToday,
  isMovieWeekday,
  fridayOfWeekend,
} from '../services/scheduler.service.js';

dayjs.extend(utc);

const router = Router();
router.use(requireAuth);

const moveSchema = z.object({
  itemId: z.string().min(1).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  locked: z.boolean().optional(),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const from = req.query.from ? String(req.query.from) : undefined;
    const to = req.query.to ? String(req.query.to) : undefined;

    const filter: Record<string, unknown> = { userId };
    if (from || to) {
      filter.date = {
        ...(from ? { $gte: from } : {}),
        ...(to ? { $lte: to } : {}),
      };
    }

    const [entries, items] = await Promise.all([
      Schedule.find(filter).sort({ date: 1 }).populate('itemIds'),
      WatchlistItem.find({ userId, status: { $ne: 'watched' } }).sort({ scheduledDate: 1 }),
    ]);

    res.json({
      success: true,
      data: {
        today: getLocalToday(req.user?.timezone || 'UTC'),
        entries,
        scheduledItems: items,
      },
    });
  })
);

router.post(
  '/generate',
  asyncHandler(async (req, res) => {
    const result = await rebuildUserSchedule(req.userId!);
    const entries = await Schedule.find({ userId: req.userId! }).sort({ date: 1 }).populate('itemIds');
    res.json({ success: true, data: { entries, stats: result.stats } });
  })
);

router.post(
  '/reschedule',
  asyncHandler(async (req, res) => {
    const result = await rebuildUserSchedule(req.userId!);
    const entries = await Schedule.find({ userId: req.userId! }).sort({ date: 1 }).populate('itemIds');
    res.json({
      success: true,
      data: {
        entries,
        stats: result.stats,
        message:
          result.stats.rescheduledCount > 0
            ? `Rescheduled ${result.stats.rescheduledCount} item(s) while preserving franchise & weekend continuity.`
            : 'Schedule is already optimal.',
      },
    });
  })
);

router.patch(
  '/:id',
  validate(moveSchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const { itemId, date, locked } = req.body;

    // Support locking a schedule date directly by YYYY-MM-DD or Schedule _id
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(req.params.id)) && !itemId) {
      const dateStr = String(req.params.id);
      const doc = await Schedule.findOneAndUpdate(
        { userId, date: dateStr },
        { $set: { locked: locked ?? true } },
        { upsert: true, new: true }
      );
      await rebuildUserSchedule(userId);
      res.json({ success: true, data: { schedule: doc } });
      return;
    }

    // Move a WatchlistItem manually via calendar drag-and-drop
    const targetItemId = itemId || req.params.id;
    const item = await WatchlistItem.findOne({ _id: targetItemId, userId });
    if (!item) {
      const schedDoc = await Schedule.findOne({ _id: req.params.id, userId });
      if (!schedDoc) throw new AppError('Schedule entry or item not found', 404);
      if (locked !== undefined) schedDoc.locked = locked;
      await schedDoc.save();
      res.json({ success: true, data: { schedule: schedDoc } });
      return;
    }

    if (date) {
      const today = getLocalToday(req.user?.timezone || 'UTC');
      if (item.metadata?.releaseDate && date < item.metadata.releaseDate) {
        throw new AppError(
          `Cannot schedule "${item.title}" before its official release date (${item.metadata.releaseDate})`,
          400
        );
      }

      if (item.mediaType === 'movie') {
        if (!isMovieWeekday(date)) {
          throw new AppError('Movies can only be scheduled Monday–Thursday. Pick a weekday.', 400);
        }
        item.scheduledDate = date;
        item.scheduledEndDate = date;
      } else {
        const fri = fridayOfWeekend(date);
        if (fri < today && date >= today) {
          throw new AppError('Please choose an upcoming Friday–Sunday weekend.', 400);
        }
        item.scheduledDate = fri;
        item.scheduledEndDate = dayjs.utc(fri).add(2, 'day').format('YYYY-MM-DD');
      }

      item.addMode = 'specific_date';
      item.requestedDate = item.scheduledDate;
      item.locked = locked ?? true;
      item.status = item.metadata?.releaseDate && item.metadata.releaseDate > today ? 'waiting_release' : 'scheduled';
    } else if (locked !== undefined) {
      item.locked = locked;
    }

    await item.save();
    const result = await rebuildUserSchedule(userId);
    const updated = await WatchlistItem.findById(item._id);
    res.json({ success: true, data: { item: updated, stats: result.stats } });
  })
);

export default router;
