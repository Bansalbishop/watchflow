export interface UserPreferences {
  startDate: string | null;
  autoReschedule: boolean;
  paused: boolean;
  excludedDays: number[];
  franchiseReleaseMode: 'wait_for_release' | 'released_first';
  calendarView: 'month' | 'week' | 'timeline' | 'upcoming';
  notifications: {
    missedReminders: boolean;
    releaseAlerts: boolean;
    dailyDigest: boolean;
  };
}

export interface User {
  id: string;
  name: string;
  email: string;
  timezone: string;
  preferences: UserPreferences;
  createdAt?: string;
}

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
  releaseDate: string | null;
  runtime: number;
  runtimeSource: 'confirmed' | 'estimated';
  genres: string[];
  voteAverage: number;
  tagline?: string;
  seriesName?: string;
  seasonName?: string;
  episodeCount?: number;
  averageEpisodeRuntime?: number;
}

export interface WatchlistItem {
  _id: string;
  tmdbId: number;
  mediaType: 'movie' | 'tv_season';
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
  requestedDate: string | null;
  scheduledDate: string | null;
  scheduledEndDate: string | null;
  locked: boolean;
  queuePosition: number;
  completionDate: string | null;
  rating: number | null;
  review: string;
  notes: string;
  missedCount: number;
  createdAt: string;
}

export interface WatchHistoryEntry {
  _id: string;
  watchlistItemId: string | null;
  tmdbId: number;
  parentSeriesId: number | null;
  mediaType: 'movie' | 'tv_season' | 'tv_episode';
  title: string;
  posterPath: string | null;
  genres: string[];
  watchedDate: string;
  runtime: number;
  runtimeSource: 'confirmed' | 'estimated';
  seasonNumber: number | null;
  episodeNumber: number | null;
  rating: number | null;
  review: string;
  franchiseKey: string | null;
  franchiseName: string | null;
}

export interface FavouriteItem {
  _id: string;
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
  createdAt: string;
}

export interface TmdbSearchResult {
  id: number;
  media_type?: 'movie' | 'tv' | 'collection';
  title?: string;
  name?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  overview?: string;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  genre_ids?: number[];
}

export interface TmdbVideo {
  id: string;
  key: string;
  name: string;
  site: string;
  type: string;
  official: boolean;
}

export interface DashboardData {
  today: string;
  timezone: string;
  stats: {
    moviesWatched: number;
    seasonsCompleted: number;
    episodesWatched: number;
    totalWatchHours: number;
    confirmedHours: number;
    estimatedHours: number;
    remainingItems: number;
    streak: number;
    missedCount: number;
    favouritesCount: number;
    averageRating: number | null;
    totalWatchlist: number;
  };
  todayItems: WatchlistItem[];
  continueWatching: Array<{
    item: WatchlistItem;
    watchedEpisodes: number;
    totalEpisodes: number;
    progressPct: number;
    nextEpisode: { episodeNumber: number; name: string; runtime: number };
  }>;
  next7Days: WatchlistItem[];
  nextWeekendSeason: WatchlistItem | null;
  upcomingReleases: WatchlistItem[];
  missedItems: WatchlistItem[];
  franchiseProgress: Array<{
    key: string;
    name: string;
    total: number;
    watched: number;
    progressPct: number;
  }>;
  favouriteMovies: FavouriteItem[];
  favouriteShows: FavouriteItem[];
  favouriteGenres: Array<{ name: string; value: number }>;
  monthlyHistory: Array<{
    month: string;
    confirmedHours: number;
    estimatedHours: number;
    totalHours: number;
    count: number;
  }>;
  genreDistribution: Array<{ name: string; value: number }>;
}
