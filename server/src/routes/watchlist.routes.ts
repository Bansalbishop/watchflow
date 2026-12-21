import { Router } from 'express';
import { z } from 'zod';
import { WatchlistItem } from '../models/WatchlistItem.js';
import { WatchHistory } from '../models/WatchHistory.js';
import { EpisodeProgress } from '../models/EpisodeProgress.js';
import { Favourite } from '../models/Favourite.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, validate, AppError } from '../middleware/errorHandler.js';
import { getMovieDetails, getTvDetails, getTvSeasonDetails } from '../services/tmdb.service.js';
import { resolveFranchise } from '../services/franchise.service.js';
import { rebuildUserSchedule, getLocalToday, fridayOfWeekend } from '../services/scheduler.service.js';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';

dayjs.extend(utc);

const router = Router();
router.use(requireAuth);

const addWatchlistSchema = z.object({
  tmdbId: z.number().int().positive(),
  mediaType: z.enum(['movie', 'tv_season', 'tv_series']),
  seasonNumbers: z.array(z.number().int().min(0)).optional(),
  addMode: z.enum(['auto', 'specific_date', 'end_of_watchlist', 'on_release']).default('auto'),
  requestedDate: z.string().nullable().optional(),
  priority: z.enum(['high', 'normal', 'low']).default('normal'),
  notes: z.string().max(2000).optional().default(''),
  franchiseKey: z.string().nullable().optional(),
  franchiseName: z.string().nullable().optional(),
  franchiseOrder: z.number().nullable().optional(),
  // Optional client-supplied metadata fallback when adding offline/without TMDB key
  fallbackMetadata: z
    .object({
      title: z.string().min(1),
      posterPath: z.string().nullable().optional(),
      backdropPath: z.string().nullable().optional(),
      overview: z.string().optional(),
      releaseDate: z.string().nullable().optional(),
      runtime: z.number().optional(),
      genres: z.array(z.string()).optional(),
      voteAverage: z.number().optional(),
      collectionId: z.number().nullable().optional(),
      collectionName: z.string().nullable().optional(),
      episodeCount: z.number().optional(),
      seasonName: z.string().optional(),
    })
    .optional(),
});

const patchWatchlistSchema = z.object({
  status: z.enum(['queued', 'scheduled', 'watching', 'watched', 'missed', 'waiting_release']).optional(),
  priority: z.enum(['high', 'normal', 'low']).optional(),
  addMode: z.enum(['auto', 'specific_date', 'end_of_watchlist', 'on_release']).optional(),
  requestedDate: z.string().nullable().optional(),
  scheduledDate: z.string().nullable().optional(),
  locked: z.boolean().optional(),
  franchiseKey: z.string().nullable().optional(),
  franchiseName: z.string().nullable().optional(),
  franchiseOrder: z.number().nullable().optional(),
  rating: z.number().min(0.5).max(10).nullable().optional(),
  review: z.string().max(4000).optional(),
  notes: z.string().max(2000).optional(),
  rescheduleAfter: z.boolean().optional(),
});

const reorderFranchiseSchema = z.object({
  franchiseKey: z.string().min(1),
  orderedIds: z.array(z.string().min(1)).min(1),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const status = req.query.status ? String(req.query.status) : undefined;
    const mediaType = req.query.mediaType ? String(req.query.mediaType) : undefined;
    const priority = req.query.priority ? String(req.query.priority) : undefined;
    const franchiseKey = req.query.franchiseKey ? String(req.query.franchiseKey) : undefined;
    const q = req.query.q ? String(req.query.q).trim() : '';

    const filter: Record<string, unknown> = { userId };
    if (status && status !== 'all') filter.status = status;
    if (mediaType && mediaType !== 'all') filter.mediaType = mediaType;
    if (priority && priority !== 'all') filter.priority = priority;
    if (franchiseKey) filter.franchiseKey = franchiseKey;
    if (q) filter.title = { $regex: q, $options: 'i' };

    const items = await WatchlistItem.find(filter).sort({ scheduledDate: 1, queuePosition: 1, createdAt: 1 });
    res.json({ success: true, data: { items, total: items.length } });
  })
);

router.get(
  '/surprise',
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const filterType = String(req.query.filter || 'any'); // any | movie | tv_season | favourites
    const today = getLocalToday(req.user?.timezone || 'UTC');

    const query: Record<string, unknown> = {
      userId,
      status: { $nin: ['watched', 'waiting_release'] },
    };
    if (filterType === 'movie') query.mediaType = 'movie';
    if (filterType === 'tv_season') query.mediaType = 'tv_season';

    let candidates = await WatchlistItem.find(query);
    // Exclude unreleased items
    candidates = candidates.filter(
      (c) => !c.metadata?.releaseDate || c.metadata.releaseDate <= today
    );

    if (filterType === 'favourites') {
      const favs = await Favourite.find({ userId });
      const favKeys = new Set(favs.map((f) => `${f.mediaType}:${f.tmdbId}`));
      candidates = candidates.filter((c) => {
        const key = c.mediaType === 'movie' ? `movie:${c.tmdbId}` : `tv:${c.parentSeriesId || c.tmdbId}`;
        return favKeys.has(key);
      });
    }

    if (candidates.length === 0) {
      res.json({ success: true, data: { item: null, message: 'No eligible items match this filter.' } });
      return;
    }

    // Weight items scheduled soon or high priority higher
    const weighted: typeof candidates = [];
    for (const c of candidates) {
      let weight = 1;
      if (c.priority === 'high') weight += 3;
      if (c.status === 'missed') weight += 2;
      if (c.scheduledDate && c.scheduledDate <= dayjs.utc(today).add(7, 'day').format('YYYY-MM-DD')) {
        weight += 2;
      }
      for (let i = 0; i < weight; i++) weighted.push(c);
    }

    const picked = weighted[Math.floor(Math.random() * weighted.length)];
    res.json({ success: true, data: { item: picked } });
  })
);

router.post(
  '/',
  validate(addWatchlistSchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const body = req.body;
    const today = getLocalToday(req.user?.timezone || 'UTC');
    const createdItems = [];

    if (body.mediaType === 'movie') {
      let title = body.fallbackMetadata?.title || 'Untitled Movie';
      let collectionId: number | null = body.fallbackMetadata?.collectionId ?? null;
      let collectionName: string | null = body.fallbackMetadata?.collectionName ?? null;
      let metadata = {
        posterPath: body.fallbackMetadata?.posterPath ?? null,
        backdropPath: body.fallbackMetadata?.backdropPath ?? null,
        overview: body.fallbackMetadata?.overview || '',
        releaseDate: body.fallbackMetadata?.releaseDate ?? null,
        runtime: body.fallbackMetadata?.runtime ?? 110,
        runtimeSource: (body.fallbackMetadata?.runtime ? 'confirmed' : 'estimated') as 'confirmed' | 'estimated',
        genres: body.fallbackMetadata?.genres || [],
        voteAverage: body.fallbackMetadata?.voteAverage ?? 0,
        tagline: '',
      };

      try {
        const tmdbMovie = await getMovieDetails(body.tmdbId) as Record<string, unknown> & {
          belongs_to_collection?: { id: number; name: string } | null;
          genres?: Array<{ name: string }>;
          runtime?: number;
        };
        title = String(tmdbMovie.title || title);
        collectionId = tmdbMovie.belongs_to_collection?.id ?? null;
        collectionName = tmdbMovie.belongs_to_collection?.name ?? null;
        metadata = {
          posterPath: (tmdbMovie.poster_path as string) || null,
          backdropPath: (tmdbMovie.backdrop_path as string) || null,
          overview: String(tmdbMovie.overview || ''),
          releaseDate: (tmdbMovie.release_date as string) || null,
          runtime: tmdbMovie.runtime && tmdbMovie.runtime > 0 ? tmdbMovie.runtime : 110,
          runtimeSource: tmdbMovie.runtime && tmdbMovie.runtime > 0 ? 'confirmed' : 'estimated',
          genres: (tmdbMovie.genres || []).map((g) => g.name),
          voteAverage: Number(tmdbMovie.vote_average || 0),
          tagline: String(tmdbMovie.tagline || ''),
        };
      } catch (err) {
        if (!body.fallbackMetadata) throw err;
      }

      const franchise = resolveFranchise({
        tmdbId: body.tmdbId,
        collectionId,
        collectionName,
        customFranchiseKey: body.franchiseKey,
        customFranchiseName: body.franchiseName,
        customFranchiseOrder: body.franchiseOrder,
      });

      const isUnreleased = Boolean(metadata.releaseDate && metadata.releaseDate > today);
      const existing = await WatchlistItem.findOne({
        userId,
        tmdbId: body.tmdbId,
        mediaType: 'movie',
        seasonNumber: null,
      });
      if (existing) {
        throw new AppError(`"${title}" is already in your watchlist`, 409);
      }

      const item = await WatchlistItem.create({
        userId,
        tmdbId: body.tmdbId,
        mediaType: 'movie',
        title,
        metadata,
        collectionId,
        collectionName,
        franchiseKey: franchise.franchiseKey,
        franchiseName: franchise.franchiseName,
        franchiseOrder: franchise.franchiseOrder,
        status: isUnreleased && body.addMode === 'on_release' ? 'waiting_release' : 'queued',
        priority: body.priority,
        addMode: body.addMode,
        requestedDate: body.addMode === 'specific_date' ? body.requestedDate || null : null,
        notes: body.notes || '',
        queuePosition: Date.now(),
      });
      createdItems.push(item);
    } else {
      // tv_season or tv_series
      const tmdbShow = (await getTvDetails(body.tmdbId)) as Record<string, unknown> & {
        name?: string;
        genres?: Array<{ name: string }>;
        episode_run_time?: number[];
        seasons?: Array<{
          id: number;
          season_number: number;
          name: string;
          overview: string;
          air_date: string | null;
          episode_count: number;
          poster_path: string | null;
        }>;
      };

      const seriesName = String(tmdbShow.name || 'TV Series');
      const avgRunFromShow =
        Array.isArray(tmdbShow.episode_run_time) && tmdbShow.episode_run_time.length > 0
          ? tmdbShow.episode_run_time[0]
          : 45;
      const availableSeasons = (tmdbShow.seasons || []).filter((s) => s.season_number >= 1);
      const targetNumbers =
        body.seasonNumbers && body.seasonNumbers.length > 0
          ? body.seasonNumbers
          : availableSeasons.map((s) => s.season_number);

      let offset = 0;
      for (const sn of [...targetNumbers].sort((a, b) => a - b)) {
        const sMeta = availableSeasons.find((s) => s.season_number === sn);
        const existing = await WatchlistItem.findOne({
          userId,
          tmdbId: body.tmdbId,
          mediaType: 'tv_season',
          seasonNumber: sn,
        });
        if (existing) continue;

        let episodes: Array<{
          id: number;
          name: string;
          episode_number: number;
          runtime: number | null;
          air_date: string | null;
        }> = [];
        try {
          const sd = await getTvSeasonDetails(body.tmdbId, sn);
          episodes = sd.episodes || [];
        } catch {
          episodes = [];
        }

        const confirmedEpSum = episodes.reduce((acc, ep) => acc + (ep.runtime || 0), 0);
        const hasAllConfirmed = episodes.length > 0 && episodes.every((ep) => ep.runtime && ep.runtime > 0);
        const epCount = episodes.length || sMeta?.episode_count || 0;
        const totalRuntime = confirmedEpSum > 0 ? confirmedEpSum : epCount * avgRunFromShow;

        const releaseDate = sMeta?.air_date || episodes[0]?.air_date || null;
        const isUnreleased = Boolean(releaseDate && releaseDate > today);

        const item = await WatchlistItem.create({
          userId,
          tmdbId: body.tmdbId,
          mediaType: 'tv_season',
          title: `${seriesName} — ${sMeta?.name || `Season ${sn}`}`,
          metadata: {
            posterPath: sMeta?.poster_path || (tmdbShow.poster_path as string) || null,
            backdropPath: (tmdbShow.backdrop_path as string) || null,
            overview: sMeta?.overview || String(tmdbShow.overview || ''),
            releaseDate,
            runtime: totalRuntime,
            runtimeSource: hasAllConfirmed ? 'confirmed' : 'estimated',
            genres: (tmdbShow.genres || []).map((g) => g.name),
            voteAverage: Number(tmdbShow.vote_average || 0),
            seriesName,
            seasonName: sMeta?.name || `Season ${sn}`,
            episodeCount: epCount,
            averageEpisodeRuntime:
              epCount > 0 ? Math.round(totalRuntime / epCount) : avgRunFromShow,
          },
          parentSeriesId: body.tmdbId,
          seasonNumber: sn,
          status: isUnreleased && body.addMode === 'on_release' ? 'waiting_release' : 'queued',
          priority: body.priority,
          addMode: body.addMode,
          requestedDate: body.addMode === 'specific_date' ? body.requestedDate || null : null,
          notes: body.notes || '',
          queuePosition: Date.now() + offset++,
        });

        // Pre-seed episode progress rows if episode metadata was returned
        if (episodes.length > 0) {
          await EpisodeProgress.bulkWrite(
            episodes.map((ep) => ({
              updateOne: {
                filter: {
                  userId,
                  parentSeriesId: body.tmdbId,
                  seasonNumber: sn,
                  episodeNumber: ep.episode_number,
                },
                update: {
                  $setOnInsert: {
                    watchlistItemId: item._id,
                    tmdbId: ep.id || 0,
                    episodeName: ep.name || `Episode ${ep.episode_number}`,
                    runtime: ep.runtime || avgRunFromShow,
                    runtimeSource: ep.runtime ? 'confirmed' : 'estimated',
                    airDate: ep.air_date || null,
                    watched: false,
                  },
                },
                upsert: true,
              },
            }))
          );
        }

        createdItems.push(item);
      }

      if (createdItems.length === 0) {
        throw new AppError('Selected season(s) are already in your watchlist', 409);
      }
    }

    const scheduleResult = await rebuildUserSchedule(userId);
    const refreshed = await WatchlistItem.find({
      _id: { $in: createdItems.map((i) => i._id) },
    });

    res.status(201).json({
      success: true,
      data: { items: refreshed, scheduleStats: scheduleResult.stats },
    });
  })
);

router.post(
  '/reorder-franchise',
  validate(reorderFranchiseSchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const { franchiseKey, orderedIds } = req.body;

    const ops = orderedIds.map((id: string, index: number) => ({
      updateOne: {
        filter: { _id: id, userId, franchiseKey },
        update: { $set: { franchiseOrder: index + 1 } },
      },
    }));
    await WatchlistItem.bulkWrite(ops);

    const scheduleResult = await rebuildUserSchedule(userId);
    const updated = await WatchlistItem.find({ userId, franchiseKey }).sort({ franchiseOrder: 1 });
    res.json({ success: true, data: { items: updated, scheduleStats: scheduleResult.stats } });
  })
);

router.patch(
  '/:id',
  validate(patchWatchlistSchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const item = await WatchlistItem.findOne({ _id: req.params.id, userId });
    if (!item) throw new AppError('Watchlist item not found', 404);

    const prevStatus = item.status;
    const body = req.body;

    if (body.priority !== undefined) item.priority = body.priority;
    if (body.addMode !== undefined) item.addMode = body.addMode;
    if (body.requestedDate !== undefined) item.requestedDate = body.requestedDate;
    if (body.locked !== undefined) item.locked = body.locked;
    if (body.franchiseKey !== undefined) item.franchiseKey = body.franchiseKey;
    if (body.franchiseName !== undefined) item.franchiseName = body.franchiseName;
    if (body.franchiseOrder !== undefined) item.franchiseOrder = body.franchiseOrder;
    if (body.rating !== undefined) item.rating = body.rating;
    if (body.review !== undefined) item.review = body.review;
    if (body.notes !== undefined) item.notes = body.notes;

    if (body.scheduledDate !== undefined) {
      item.scheduledDate = body.scheduledDate;
      if (body.scheduledDate && item.mediaType === 'tv_season') {
        const fri = fridayOfWeekend(body.scheduledDate);
        item.scheduledDate = fri;
        item.scheduledEndDate = dayjs.utc(fri).add(2, 'day').format('YYYY-MM-DD');
      } else {
        item.scheduledEndDate = body.scheduledDate;
      }
      if (body.scheduledDate) {
        item.addMode = 'specific_date';
        item.requestedDate = item.scheduledDate;
        item.locked = body.locked ?? true;
      }
    }

    if (body.status !== undefined) {
      item.status = body.status;
      if (body.status === 'watched' && prevStatus !== 'watched') {
        item.completionDate = new Date();
        // Record watch history entry automatically
        await WatchHistory.create({
          userId,
          watchlistItemId: item._id,
          tmdbId: item.tmdbId,
          parentSeriesId: item.parentSeriesId,
          mediaType: item.mediaType === 'movie' ? 'movie' : 'tv_season',
          title: item.title,
          posterPath: item.metadata?.posterPath || null,
          genres: item.metadata?.genres || [],
          watchedDate: item.completionDate,
          runtime: item.metadata?.runtime || 0,
          runtimeSource: item.metadata?.runtimeSource || 'estimated',
          seasonNumber: item.seasonNumber,
          rating: item.rating,
          review: item.review,
          franchiseKey: item.franchiseKey,
          franchiseName: item.franchiseName,
        });

        // If completing a TV season, mark its episodes watched too
        if (item.mediaType === 'tv_season' && item.parentSeriesId && item.seasonNumber !== null) {
          await EpisodeProgress.updateMany(
            { userId, parentSeriesId: item.parentSeriesId, seasonNumber: item.seasonNumber },
            { $set: { watched: true, watchedDate: item.completionDate } }
          );
        }
      } else if (body.status === 'missed' && prevStatus !== 'missed') {
        item.missedCount += 1;
      }
    }

    await item.save();

    const shouldRebuild =
      body.rescheduleAfter !== false &&
      (body.status !== undefined ||
        body.priority !== undefined ||
        body.addMode !== undefined ||
        body.locked !== undefined ||
        body.franchiseKey !== undefined ||
        body.franchiseOrder !== undefined ||
        body.scheduledDate !== undefined);

    const scheduleResult = shouldRebuild ? await rebuildUserSchedule(userId) : null;
    const fresh = await WatchlistItem.findById(item._id);

    res.json({
      success: true,
      data: { item: fresh, scheduleStats: scheduleResult?.stats || null },
    });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const item = await WatchlistItem.findOneAndDelete({ _id: req.params.id, userId });
    if (!item) throw new AppError('Watchlist item not found', 404);

    if (item.mediaType === 'tv_season' && item.parentSeriesId && item.seasonNumber !== null) {
      await EpisodeProgress.deleteMany({
        userId,
        parentSeriesId: item.parentSeriesId,
        seasonNumber: item.seasonNumber,
      });
    }

    const scheduleResult = await rebuildUserSchedule(userId);
    res.json({ success: true, data: { deletedId: req.params.id, scheduleStats: scheduleResult.stats } });
  })
);

export default router;
