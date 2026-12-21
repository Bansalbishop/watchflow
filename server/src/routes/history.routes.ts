import { Router } from 'express';
import { z } from 'zod';
import { WatchHistory } from '../models/WatchHistory.js';
import { WatchlistItem } from '../models/WatchlistItem.js';
import { EpisodeProgress } from '../models/EpisodeProgress.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, validate, AppError } from '../middleware/errorHandler.js';
import { rebuildUserSchedule } from '../services/scheduler.service.js';

const router = Router();
router.use(requireAuth);

const createHistorySchema = z.object({
  watchlistItemId: z.string().optional(),
  tmdbId: z.number().int().positive(),
  parentSeriesId: z.number().nullable().optional(),
  mediaType: z.enum(['movie', 'tv_season', 'tv_episode']),
  title: z.string().min(1),
  posterPath: z.string().nullable().optional(),
  genres: z.array(z.string()).optional().default([]),
  watchedDate: z.string().optional(),
  runtime: z.number().min(0).optional().default(0),
  runtimeSource: z.enum(['confirmed', 'estimated']).optional().default('estimated'),
  seasonNumber: z.number().nullable().optional(),
  episodeNumber: z.number().nullable().optional(),
  rating: z.number().min(0.5).max(10).nullable().optional(),
  review: z.string().max(4000).optional().default(''),
  franchiseKey: z.string().nullable().optional(),
  franchiseName: z.string().nullable().optional(),
});

const patchHistorySchema = z.object({
  rating: z.number().min(0.5).max(10).nullable().optional(),
  review: z.string().max(4000).optional(),
  watchedDate: z.string().optional(),
  runtime: z.number().min(0).optional(),
});

const toggleEpisodeSchema = z.object({
  parentSeriesId: z.number().int().positive(),
  seasonNumber: z.number().int().min(0),
  episodeNumber: z.number().int().positive(),
  episodeName: z.string().optional().default(''),
  runtime: z.number().min(0).optional().default(45),
  runtimeSource: z.enum(['confirmed', 'estimated']).optional().default('estimated'),
  watched: z.boolean(),
  seriesTitle: z.string().optional(),
  posterPath: z.string().nullable().optional(),
  genres: z.array(z.string()).optional().default([]),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const mediaType = req.query.mediaType ? String(req.query.mediaType) : undefined;
    const filter: Record<string, unknown> = { userId };
    if (mediaType && mediaType !== 'all') filter.mediaType = mediaType;

    const entries = await WatchHistory.find(filter).sort({ watchedDate: -1 }).limit(300);
    res.json({ success: true, data: { entries, total: entries.length } });
  })
);

router.get(
  '/episodes/:seriesId/:seasonNumber',
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const parentSeriesId = Number(req.params.seriesId);
    const seasonNumber = Number(req.params.seasonNumber);
    const episodes = await EpisodeProgress.find({ userId, parentSeriesId, seasonNumber }).sort({
      episodeNumber: 1,
    });
    res.json({ success: true, data: { episodes } });
  })
);

router.post(
  '/episode',
  validate(toggleEpisodeSchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const body = req.body;

    const ep = await EpisodeProgress.findOneAndUpdate(
      {
        userId,
        parentSeriesId: body.parentSeriesId,
        seasonNumber: body.seasonNumber,
        episodeNumber: body.episodeNumber,
      },
      {
        $set: {
          episodeName: body.episodeName || `Episode ${body.episodeNumber}`,
          runtime: body.runtime || 45,
          runtimeSource: body.runtimeSource || 'estimated',
          watched: body.watched,
          watchedDate: body.watched ? new Date() : null,
        },
      },
      { upsert: true, new: true }
    );

    if (body.watched) {
      await WatchHistory.create({
        userId,
        tmdbId: body.parentSeriesId,
        parentSeriesId: body.parentSeriesId,
        mediaType: 'tv_episode',
        title: `${body.seriesTitle || `Series #${body.parentSeriesId}`} — S${body.seasonNumber}E${body.episodeNumber}${body.episodeName ? `: ${body.episodeName}` : ''}`,
        posterPath: body.posterPath ?? null,
        genres: body.genres || [],
        watchedDate: new Date(),
        runtime: body.runtime || 45,
        runtimeSource: body.runtimeSource || 'estimated',
        seasonNumber: body.seasonNumber,
        episodeNumber: body.episodeNumber,
      });
    } else {
      await WatchHistory.findOneAndDelete({
        userId,
        parentSeriesId: body.parentSeriesId,
        mediaType: 'tv_episode',
        seasonNumber: body.seasonNumber,
        episodeNumber: body.episodeNumber,
      });
    }

    // Check linked watchlist season status
    const seasonItem = await WatchlistItem.findOne({
      userId,
      parentSeriesId: body.parentSeriesId,
      mediaType: 'tv_season',
      seasonNumber: body.seasonNumber,
    });
    let seasonCompleted = false;
    if (seasonItem) {
      const allEps = await EpisodeProgress.find({
        userId,
        parentSeriesId: body.parentSeriesId,
        seasonNumber: body.seasonNumber,
      });
      const watchedCount = allEps.filter((e) => e.watched).length;
      const totalExpected = seasonItem.metadata?.episodeCount || allEps.length;

      if (watchedCount > 0 && watchedCount >= totalExpected && seasonItem.status !== 'watched') {
        seasonItem.status = 'watched';
        seasonItem.completionDate = new Date();
        seasonCompleted = true;
        await seasonItem.save();
        await rebuildUserSchedule(userId);
      } else if (watchedCount > 0 && seasonItem.status !== 'watching' && seasonItem.status !== 'watched') {
        seasonItem.status = 'watching';
        await seasonItem.save();
      }
    }

    res.json({ success: true, data: { episode: ep, seasonCompleted } });
  })
);

router.post(
  '/',
  validate(createHistorySchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const body = req.body;
    const watchedDate = body.watchedDate ? new Date(body.watchedDate) : new Date();

    const entry = await WatchHistory.create({
      userId,
      ...body,
      watchedDate,
    });

    if (body.watchlistItemId) {
      const item = await WatchlistItem.findOne({ _id: body.watchlistItemId, userId });
      if (item && item.status !== 'watched') {
        item.status = 'watched';
        item.completionDate = watchedDate;
        if (body.rating !== undefined) item.rating = body.rating;
        if (body.review !== undefined) item.review = body.review;
        await item.save();
        await rebuildUserSchedule(userId);
      }
    }

    res.status(201).json({ success: true, data: { entry } });
  })
);

router.patch(
  '/:id',
  validate(patchHistorySchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const entry = await WatchHistory.findOne({ _id: req.params.id, userId });
    if (!entry) throw new AppError('Watch history entry not found', 404);

    if (req.body.rating !== undefined) entry.rating = req.body.rating;
    if (req.body.review !== undefined) entry.review = req.body.review;
    if (req.body.watchedDate !== undefined) entry.watchedDate = new Date(req.body.watchedDate);
    if (req.body.runtime !== undefined) entry.runtime = req.body.runtime;
    await entry.save();

    if (entry.watchlistItemId) {
      await WatchlistItem.findOneAndUpdate(
        { _id: entry.watchlistItemId, userId },
        {
          $set: {
            ...(req.body.rating !== undefined ? { rating: req.body.rating } : {}),
            ...(req.body.review !== undefined ? { review: req.body.review } : {}),
          },
        }
      );
    }

    res.json({ success: true, data: { entry } });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const entry = await WatchHistory.findOneAndDelete({ _id: req.params.id, userId: req.userId! });
    if (!entry) throw new AppError('Watch history entry not found', 404);
    res.json({ success: true, data: { deletedId: req.params.id } });
  })
);

export default router;
