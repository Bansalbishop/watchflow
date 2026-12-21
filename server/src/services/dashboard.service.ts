import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';
import { WatchlistItem } from '../models/WatchlistItem.js';
import { WatchHistory } from '../models/WatchHistory.js';
import { Favourite } from '../models/Favourite.js';
import { EpisodeProgress } from '../models/EpisodeProgress.js';
import { User } from '../models/User.js';
import { getLocalToday } from './scheduler.service.js';

dayjs.extend(utc);
dayjs.extend(timezone);

export async function getDashboardStats(userId: string) {
  const user = await User.findById(userId);
  const tz = user?.timezone || 'UTC';
  const today = getLocalToday(tz);
  const next7End = dayjs.utc(today).add(6, 'day').format('YYYY-MM-DD');

  const [watchlist, history, favourites, episodes] = await Promise.all([
    WatchlistItem.find({ userId }),
    WatchHistory.find({ userId }).sort({ watchedDate: -1 }),
    Favourite.find({ userId }).sort({ createdAt: -1 }),
    EpisodeProgress.find({ userId, watched: true }),
  ]);

  const moviesWatched = history.filter((h) => h.mediaType === 'movie').length;
  const seasonsCompleted = watchlist.filter((w) => w.mediaType === 'tv_season' && w.status === 'watched').length;
  const episodesWatched = episodes.length;

  let confirmedMinutes = 0;
  let estimatedMinutes = 0;
  for (const h of history) {
    if (h.runtimeSource === 'confirmed') confirmedMinutes += h.runtime || 0;
    else estimatedMinutes += h.runtime || 0;
  }
  const totalMinutes = confirmedMinutes + estimatedMinutes;

  const remainingItems = watchlist.filter((w) => w.status !== 'watched').length;
  const missedItems = watchlist.filter((w) => w.status === 'missed');
  const upcomingReleases = watchlist
    .filter((w) => w.status === 'waiting_release' && w.metadata?.releaseDate && w.metadata.releaseDate >= today)
    .sort((a, b) => (a.metadata.releaseDate || '').localeCompare(b.metadata.releaseDate || ''))
    .slice(0, 8);

  // Compute watching streak (consecutive days ending today or yesterday with watch history)
  const watchedDaySet = new Set(
    history.map((h) => dayjs(h.watchedDate).tz(tz).format('YYYY-MM-DD'))
  );
  let streak = 0;
  let cursor = dayjs.utc(today);
  if (!watchedDaySet.has(cursor.format('YYYY-MM-DD'))) {
    cursor = cursor.subtract(1, 'day');
  }
  while (watchedDaySet.has(cursor.format('YYYY-MM-DD'))) {
    streak++;
    cursor = cursor.subtract(1, 'day');
  }

  // Today's planned content (movie or TV season spanning Fri–Sun)
  const todayItems = watchlist.filter((w) => {
    if (w.status === 'watched') return false;
    if (!w.scheduledDate) return false;
    if (w.mediaType === 'movie') return w.scheduledDate === today;
    return w.scheduledDate <= today && (w.scheduledEndDate || w.scheduledDate) >= today;
  });

  // Next 7 days
  const next7Days = watchlist
    .filter((w) => {
      if (w.status === 'watched' || !w.scheduledDate) return false;
      const end = w.scheduledEndDate || w.scheduledDate;
      return w.scheduledDate <= next7End && end >= today;
    })
    .sort((a, b) => (a.scheduledDate || '').localeCompare(b.scheduledDate || ''));

  // Next weekend TV season
  const nextWeekendSeason =
    watchlist
      .filter((w) => w.mediaType === 'tv_season' && w.status !== 'watched' && w.scheduledDate && w.scheduledDate >= today)
      .sort((a, b) => (a.scheduledDate || '').localeCompare(b.scheduledDate || ''))[0] ||
    watchlist.find((w) => w.mediaType === 'tv_season' && w.status !== 'watched' && w.scheduledDate && w.scheduledDate <= today && (w.scheduledEndDate || '') >= today) ||
    null;

  // Continue watching (in-progress TV seasons)
  const watchingSeasons = watchlist.filter(
    (w) => w.mediaType === 'tv_season' && w.status === 'watching'
  );
  const continueWatching = await Promise.all(
    watchingSeasons.map(async (season) => {
      const seasonEpisodes = await EpisodeProgress.find({
        userId,
        parentSeriesId: season.parentSeriesId,
        seasonNumber: season.seasonNumber,
      }).sort({ episodeNumber: 1 });
      const watchedCount = seasonEpisodes.filter((e) => e.watched).length;
      const totalCount = season.metadata?.episodeCount || seasonEpisodes.length || 1;
      const nextEp = seasonEpisodes.find((e) => !e.watched) || null;
      return {
        item: season,
        watchedEpisodes: watchedCount,
        totalEpisodes: totalCount,
        progressPct: Math.min(100, Math.round((watchedCount / Math.max(1, totalCount)) * 100)),
        nextEpisode: nextEp
          ? { episodeNumber: nextEp.episodeNumber, name: nextEp.episodeName, runtime: nextEp.runtime }
          : { episodeNumber: watchedCount + 1, name: `Episode ${watchedCount + 1}`, runtime: season.metadata?.averageEpisodeRuntime || 45 },
      };
    })
  );

  // Franchise progress
  const franchiseMap = new Map<
    string,
    { key: string; name: string; total: number; watched: number; items: typeof watchlist }
  >();
  for (const w of watchlist) {
    if (w.mediaType !== 'movie' || !w.franchiseKey) continue;
    const entry = franchiseMap.get(w.franchiseKey) || {
      key: w.franchiseKey,
      name: w.franchiseName || w.franchiseKey,
      total: 0,
      watched: 0,
      items: [],
    };
    entry.total++;
    if (w.status === 'watched') entry.watched++;
    entry.items.push(w);
    franchiseMap.set(w.franchiseKey, entry);
  }
  const franchiseProgress = Array.from(franchiseMap.values())
    .filter((f) => f.total > 1)
    .map((f) => ({
      key: f.key,
      name: f.name,
      total: f.total,
      watched: f.watched,
      progressPct: Math.round((f.watched / Math.max(1, f.total)) * 100),
    }));

  // Monthly watch time (last 6 months)
  const monthlyMap = new Map<string, { month: string; confirmedHours: number; estimatedHours: number; count: number }>();
  for (let i = 5; i >= 0; i--) {
    const m = dayjs.utc(today).subtract(i, 'month');
    const key = m.format('YYYY-MM');
    monthlyMap.set(key, { month: m.format('MMM YY'), confirmedHours: 0, estimatedHours: 0, count: 0 });
  }
  for (const h of history) {
    const key = dayjs(h.watchedDate).tz(tz).format('YYYY-MM');
    const bucket = monthlyMap.get(key);
    if (!bucket) continue;
    bucket.count++;
    const hrs = (h.runtime || 0) / 60;
    if (h.runtimeSource === 'confirmed') bucket.confirmedHours += hrs;
    else bucket.estimatedHours += hrs;
  }
  const monthlyHistory = Array.from(monthlyMap.values()).map((b) => ({
    ...b,
    confirmedHours: Number(b.confirmedHours.toFixed(1)),
    estimatedHours: Number(b.estimatedHours.toFixed(1)),
    totalHours: Number((b.confirmedHours + b.estimatedHours).toFixed(1)),
  }));

  // Genre distribution (from watch history + watchlist)
  const genreCounts = new Map<string, number>();
  const sourceForGenres = history.length > 0 ? history : watchlist;
  for (const entry of sourceForGenres) {
    const genres = 'genres' in entry ? entry.genres : entry.metadata?.genres || [];
    for (const g of genres || []) {
      genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
    }
  }
  const genreDistribution = Array.from(genreCounts.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  // Average rating
  const ratedHistory = history.filter((h) => h.rating !== null);
  const averageRating =
    ratedHistory.length > 0
      ? Number((ratedHistory.reduce((acc, h) => acc + (h.rating || 0), 0) / ratedHistory.length).toFixed(1))
      : null;

  return {
    today,
    timezone: tz,
    stats: {
      moviesWatched,
      seasonsCompleted,
      episodesWatched,
      totalWatchHours: Number((totalMinutes / 60).toFixed(1)),
      confirmedHours: Number((confirmedMinutes / 60).toFixed(1)),
      estimatedHours: Number((estimatedMinutes / 60).toFixed(1)),
      remainingItems,
      streak,
      missedCount: missedItems.length,
      favouritesCount: favourites.length,
      averageRating,
      totalWatchlist: watchlist.length,
    },
    todayItems,
    continueWatching,
    next7Days,
    nextWeekendSeason,
    upcomingReleases,
    missedItems,
    franchiseProgress,
    favouriteMovies: favourites.filter((f) => f.mediaType === 'movie').slice(0, 6),
    favouriteShows: favourites.filter((f) => f.mediaType === 'tv').slice(0, 6),
    favouriteGenres: genreDistribution.slice(0, 5),
    monthlyHistory,
    genreDistribution,
  };
}

export async function getDashboardActivity(userId: string) {
  const [recentlyWatched, recentlyAdded] = await Promise.all([
    WatchHistory.find({ userId }).sort({ watchedDate: -1 }).limit(12),
    WatchlistItem.find({ userId }).sort({ createdAt: -1 }).limit(12),
  ]);
  return { recentlyWatched, recentlyAdded };
}
