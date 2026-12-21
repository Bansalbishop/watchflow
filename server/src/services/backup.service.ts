import { z } from 'zod';
import { User } from '../models/User.js';
import { WatchlistItem } from '../models/WatchlistItem.js';
import { WatchHistory } from '../models/WatchHistory.js';
import { Favourite } from '../models/Favourite.js';
import { Schedule } from '../models/Schedule.js';
import { EpisodeProgress } from '../models/EpisodeProgress.js';
import { rebuildUserSchedule } from './scheduler.service.js';

export const BACKUP_SCHEMA_VERSION = '1.0.0';

export const backupSchema = z.object({
  schemaVersion: z.string().min(1),
  exportedAt: z.string().optional(),
  app: z.literal('WATCHFLOW').optional(),
  preferences: z
    .object({
      timezone: z.string().optional(),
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
  watchlist: z
    .array(
      z.object({
        tmdbId: z.number().int().positive(),
        mediaType: z.enum(['movie', 'tv_season']),
        title: z.string().min(1),
        metadata: z.record(z.unknown()).optional(),
        collectionId: z.number().nullable().optional(),
        collectionName: z.string().nullable().optional(),
        franchiseKey: z.string().nullable().optional(),
        franchiseName: z.string().nullable().optional(),
        franchiseOrder: z.number().nullable().optional(),
        parentSeriesId: z.number().nullable().optional(),
        seasonNumber: z.number().nullable().optional(),
        status: z
          .enum(['queued', 'scheduled', 'watching', 'watched', 'missed', 'waiting_release'])
          .optional(),
        priority: z.enum(['high', 'normal', 'low']).optional(),
        addMode: z.enum(['auto', 'specific_date', 'end_of_watchlist', 'on_release']).optional(),
        requestedDate: z.string().nullable().optional(),
        scheduledDate: z.string().nullable().optional(),
        scheduledEndDate: z.string().nullable().optional(),
        locked: z.boolean().optional(),
        queuePosition: z.number().optional(),
        completionDate: z.string().nullable().optional(),
        rating: z.number().min(0.5).max(10).nullable().optional(),
        review: z.string().optional(),
        notes: z.string().optional(),
      })
    )
    .default([]),
  history: z
    .array(
      z.object({
        tmdbId: z.number().int().positive(),
        parentSeriesId: z.number().nullable().optional(),
        mediaType: z.enum(['movie', 'tv_season', 'tv_episode']),
        title: z.string().min(1),
        posterPath: z.string().nullable().optional(),
        genres: z.array(z.string()).optional(),
        watchedDate: z.string(),
        runtime: z.number().min(0).optional(),
        runtimeSource: z.enum(['confirmed', 'estimated']).optional(),
        seasonNumber: z.number().nullable().optional(),
        episodeNumber: z.number().nullable().optional(),
        rating: z.number().min(0.5).max(10).nullable().optional(),
        review: z.string().optional(),
        franchiseKey: z.string().nullable().optional(),
        franchiseName: z.string().nullable().optional(),
      })
    )
    .default([]),
  favourites: z
    .array(
      z.object({
        tmdbId: z.number().int().positive(),
        mediaType: z.enum(['movie', 'tv']),
        title: z.string().min(1),
        metadata: z.record(z.unknown()).optional(),
        rating: z.number().min(0.5).max(10).nullable().optional(),
        review: z.string().optional(),
      })
    )
    .default([]),
  schedule: z
    .array(
      z.object({
        date: z.string(),
        scheduleType: z.enum(['movie', 'tv_season', 'empty']).optional(),
        locked: z.boolean().optional(),
      })
    )
    .default([]),
  episodeProgress: z
    .array(
      z.object({
        parentSeriesId: z.number().int().positive(),
        tmdbId: z.number().optional(),
        seasonNumber: z.number().int(),
        episodeNumber: z.number().int(),
        episodeName: z.string().optional(),
        runtime: z.number().optional(),
        runtimeSource: z.enum(['confirmed', 'estimated']).optional(),
        airDate: z.string().nullable().optional(),
        watched: z.boolean(),
        watchedDate: z.string().nullable().optional(),
      })
    )
    .default([]),
});

export type BackupPayload = z.infer<typeof backupSchema>;

export function validateBackupPayload(raw: unknown) {
  return backupSchema.safeParse(raw);
}

export function detectDuplicates(
  existingWatchlist: Array<{ tmdbId: number; mediaType: string; seasonNumber?: number | null }>,
  incomingWatchlist: BackupPayload['watchlist'],
  existingFavs: Array<{ tmdbId: number; mediaType: string }>,
  incomingFavs: BackupPayload['favourites']
) {
  const existingWKeys = new Set(
    existingWatchlist.map((w) => `${w.mediaType}:${w.tmdbId}:${w.seasonNumber ?? ''}`)
  );
  const existingFKeys = new Set(existingFavs.map((f) => `${f.mediaType}:${f.tmdbId}`));

  const watchlistDuplicates = incomingWatchlist.filter((w) =>
    existingWKeys.has(`${w.mediaType}:${w.tmdbId}:${w.seasonNumber ?? ''}`)
  ).length;
  const favouriteDuplicates = incomingFavs.filter((f) =>
    existingFKeys.has(`${f.mediaType}:${f.tmdbId}`)
  ).length;

  return { watchlistDuplicates, favouriteDuplicates };
}

export async function exportUserBackup(userId: string) {
  const [user, watchlist, history, favourites, schedule, episodeProgress] = await Promise.all([
    User.findById(userId),
    WatchlistItem.find({ userId }).lean(),
    WatchHistory.find({ userId }).lean(),
    Favourite.find({ userId }).lean(),
    Schedule.find({ userId }).lean(),
    EpisodeProgress.find({ userId }).lean(),
  ]);

  return {
    app: 'WATCHFLOW' as const,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    preferences: user
      ? {
          timezone: user.timezone,
          ...user.preferences,
        }
      : undefined,
    watchlist: watchlist.map((w) => ({
      tmdbId: w.tmdbId,
      mediaType: w.mediaType,
      title: w.title,
      metadata: w.metadata,
      collectionId: w.collectionId,
      collectionName: w.collectionName,
      franchiseKey: w.franchiseKey,
      franchiseName: w.franchiseName,
      franchiseOrder: w.franchiseOrder,
      parentSeriesId: w.parentSeriesId,
      seasonNumber: w.seasonNumber,
      status: w.status,
      priority: w.priority,
      addMode: w.addMode,
      requestedDate: w.requestedDate,
      scheduledDate: w.scheduledDate,
      scheduledEndDate: w.scheduledEndDate,
      locked: w.locked,
      queuePosition: w.queuePosition,
      completionDate: w.completionDate ? new Date(w.completionDate).toISOString() : null,
      rating: w.rating,
      review: w.review,
      notes: w.notes,
    })),
    history: history.map((h) => ({
      tmdbId: h.tmdbId,
      parentSeriesId: h.parentSeriesId,
      mediaType: h.mediaType,
      title: h.title,
      posterPath: h.posterPath,
      genres: h.genres,
      watchedDate: new Date(h.watchedDate).toISOString(),
      runtime: h.runtime,
      runtimeSource: h.runtimeSource,
      seasonNumber: h.seasonNumber,
      episodeNumber: h.episodeNumber,
      rating: h.rating,
      review: h.review,
      franchiseKey: h.franchiseKey,
      franchiseName: h.franchiseName,
    })),
    favourites: favourites.map((f) => ({
      tmdbId: f.tmdbId,
      mediaType: f.mediaType,
      title: f.title,
      metadata: f.metadata,
      rating: f.rating,
      review: f.review,
    })),
    schedule: schedule.map((s) => ({
      date: s.date,
      scheduleType: s.scheduleType,
      locked: s.locked,
    })),
    episodeProgress: episodeProgress.map((e) => ({
      parentSeriesId: e.parentSeriesId,
      tmdbId: e.tmdbId,
      seasonNumber: e.seasonNumber,
      episodeNumber: e.episodeNumber,
      episodeName: e.episodeName,
      runtime: e.runtime,
      runtimeSource: e.runtimeSource,
      airDate: e.airDate,
      watched: e.watched,
      watchedDate: e.watchedDate ? new Date(e.watchedDate).toISOString() : null,
    })),
  };
}

export async function previewImportBackup(userId: string, payload: BackupPayload) {
  const [existingWatchlist, existingFavs] = await Promise.all([
    WatchlistItem.find({ userId }).select('tmdbId mediaType seasonNumber').lean(),
    Favourite.find({ userId }).select('tmdbId mediaType').lean(),
  ]);

  const duplicates = detectDuplicates(
    existingWatchlist,
    payload.watchlist,
    existingFavs,
    payload.favourites
  );

  return {
    schemaVersion: payload.schemaVersion,
    exportedAt: payload.exportedAt || null,
    counts: {
      watchlist: payload.watchlist.length,
      history: payload.history.length,
      favourites: payload.favourites.length,
      episodeProgress: payload.episodeProgress.length,
      scheduleDays: payload.schedule.length,
      hasPreferences: Boolean(payload.preferences),
    },
    duplicates,
  };
}

export async function executeImportBackup(
  userId: string,
  payload: BackupPayload,
  mode: 'merge' | 'replace'
) {
  if (mode === 'replace') {
    await Promise.all([
      WatchlistItem.deleteMany({ userId }),
      WatchHistory.deleteMany({ userId }),
      Favourite.deleteMany({ userId }),
      Schedule.deleteMany({ userId }),
      EpisodeProgress.deleteMany({ userId }),
    ]);
  }

  let watchlistAdded = 0;
  let watchlistSkipped = 0;
  for (const w of payload.watchlist) {
    const filter = {
      userId,
      tmdbId: w.tmdbId,
      mediaType: w.mediaType,
      seasonNumber: w.seasonNumber ?? null,
    };
    const existing = mode === 'merge' ? await WatchlistItem.findOne(filter) : null;
    if (existing) {
      watchlistSkipped++;
      continue;
    }
    await WatchlistItem.create({
      userId,
      tmdbId: w.tmdbId,
      mediaType: w.mediaType,
      title: w.title,
      metadata: w.metadata || {},
      collectionId: w.collectionId ?? null,
      collectionName: w.collectionName ?? null,
      franchiseKey: w.franchiseKey ?? null,
      franchiseName: w.franchiseName ?? null,
      franchiseOrder: w.franchiseOrder ?? null,
      parentSeriesId: w.parentSeriesId ?? null,
      seasonNumber: w.seasonNumber ?? null,
      status: w.status || 'queued',
      priority: w.priority || 'normal',
      addMode: w.addMode || 'auto',
      requestedDate: w.requestedDate ?? null,
      scheduledDate: w.scheduledDate ?? null,
      scheduledEndDate: w.scheduledEndDate ?? null,
      locked: Boolean(w.locked),
      queuePosition: w.queuePosition ?? Date.now(),
      completionDate: w.completionDate ? new Date(w.completionDate) : null,
      rating: w.rating ?? null,
      review: w.review || '',
      notes: w.notes || '',
    });
    watchlistAdded++;
  }

  let favouritesAdded = 0;
  let favouritesSkipped = 0;
  for (const f of payload.favourites) {
    const existing =
      mode === 'merge'
        ? await Favourite.findOne({ userId, tmdbId: f.tmdbId, mediaType: f.mediaType })
        : null;
    if (existing) {
      favouritesSkipped++;
      continue;
    }
    await Favourite.create({
      userId,
      tmdbId: f.tmdbId,
      mediaType: f.mediaType,
      title: f.title,
      metadata: f.metadata || {},
      rating: f.rating ?? null,
      review: f.review || '',
    });
    favouritesAdded++;
  }

  let historyAdded = 0;
  for (const h of payload.history) {
    await WatchHistory.create({
      userId,
      tmdbId: h.tmdbId,
      parentSeriesId: h.parentSeriesId ?? null,
      mediaType: h.mediaType,
      title: h.title,
      posterPath: h.posterPath ?? null,
      genres: h.genres || [],
      watchedDate: new Date(h.watchedDate),
      runtime: h.runtime || 0,
      runtimeSource: h.runtimeSource || 'estimated',
      seasonNumber: h.seasonNumber ?? null,
      episodeNumber: h.episodeNumber ?? null,
      rating: h.rating ?? null,
      review: h.review || '',
      franchiseKey: h.franchiseKey ?? null,
      franchiseName: h.franchiseName ?? null,
    });
    historyAdded++;
  }

  for (const e of payload.episodeProgress) {
    await EpisodeProgress.updateOne(
      {
        userId,
        parentSeriesId: e.parentSeriesId,
        seasonNumber: e.seasonNumber,
        episodeNumber: e.episodeNumber,
      },
      {
        $set: {
          tmdbId: e.tmdbId || 0,
          episodeName: e.episodeName || '',
          runtime: e.runtime || 45,
          runtimeSource: e.runtimeSource || 'estimated',
          airDate: e.airDate ?? null,
          watched: e.watched,
          watchedDate: e.watchedDate ? new Date(e.watchedDate) : null,
        },
      },
      { upsert: true }
    );
  }

  if (payload.preferences && mode === 'replace') {
    const { timezone, ...prefs } = payload.preferences;
    const user = await User.findById(userId);
    if (user) {
      if (timezone) user.timezone = timezone;
      user.preferences = {
        ...user.preferences,
        ...prefs,
        notifications: {
          ...user.preferences.notifications,
          ...(prefs.notifications || {}),
        },
      };
      await user.save();
    }
  }

  // Rebuild schedule cleanly from imported watchlist
  await rebuildUserSchedule(userId);

  return {
    mode,
    watchlistAdded,
    watchlistSkipped,
    favouritesAdded,
    favouritesSkipped,
    historyAdded,
    episodeProgressSynced: payload.episodeProgress.length,
  };
}
