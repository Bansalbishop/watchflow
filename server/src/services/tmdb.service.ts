import axios, { AxiosInstance } from 'axios';
import { env, hasTmdbCredentials } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

class TtlCache {
  private store = new Map<string, CacheEntry<unknown>>();
  private maxEntries = 500;

  get<T>(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs: number): void {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) this.store.delete(oldestKey);
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
}

const cache = new TtlCache();
const SEARCH_TTL = 5 * 60 * 1000; // 5 mins
const DETAIL_TTL = 30 * 60 * 1000; // 30 mins
const LIST_TTL = 15 * 60 * 1000; // 15 mins

function createClient(): AxiosInstance {
  if (!hasTmdbCredentials()) {
    throw new AppError(
      'TMDB API credentials are not configured. Add TMDB_API_KEY or TMDB_READ_ACCESS_TOKEN in your .env file.',
      503,
      'TMDB_NOT_CONFIGURED'
    );
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  const params: Record<string, string> = { language: 'en-US' };

  if (env.TMDB_READ_ACCESS_TOKEN.trim()) {
    headers.Authorization = `Bearer ${env.TMDB_READ_ACCESS_TOKEN.trim()}`;
  } else {
    params.api_key = env.TMDB_API_KEY.trim();
  }

  return axios.create({
    baseURL: 'https://api.themoviedb.org/3',
    timeout: 10000,
    headers,
    params,
  });
}

async function fetchTmdb<T>(path: string, params: Record<string, unknown> = {}, ttlMs = DETAIL_TTL): Promise<T> {
  const key = `${path}?${JSON.stringify(params)}`;
  const cached = cache.get<T>(key);
  if (cached !== undefined) return cached;

  const client = createClient();
  try {
    const res = await client.get<T>(path, { params });
    cache.set(key, res.data, ttlMs);
    return res.data;
  } catch (err) {
    if (axios.isAxiosError(err)) {
      const status = err.response?.status || 502;
      const tmdbMsg = (err.response?.data as { status_message?: string } | undefined)?.status_message;
      throw new AppError(
        tmdbMsg || `TMDB request failed (${status})`,
        status === 404 ? 404 : status === 401 ? 401 : 502,
        'TMDB_ERROR'
      );
    }
    throw err;
  }
}

export interface TmdbVideo {
  id: string;
  key: string;
  name: string;
  site: string;
  type: string;
  official: boolean;
  published_at?: string;
}

export function rankYoutubeVideos(videos: TmdbVideo[] = []): TmdbVideo[] {
  const yt = videos.filter((v) => v.site === 'YouTube' && v.key);
  const typeScore = (type: string): number => {
    switch (type) {
      case 'Trailer':
        return 400;
      case 'Teaser':
        return 300;
      case 'Clip':
        return 200;
      case 'Featurette':
        return 100;
      default:
        return 0;
    }
  };
  const score = (v: TmdbVideo): number => {
    let s = typeScore(v.type);
    if (v.official) s += 50;
    if (/official trailer/i.test(v.name)) s += 20;
    else if (/main trailer|theatrical trailer/i.test(v.name)) s += 15;
    else if (/trailer/i.test(v.name)) s += 10;
    return s;
  };
  return [...yt].sort((a, b) => score(b) - score(a));
}

export function pickBestTrailer(videos: TmdbVideo[] = []): TmdbVideo | null {
  return rankYoutubeVideos(videos)[0] || null;
}

export async function searchTmdb(params: {
  query: string;
  type?: 'multi' | 'movie' | 'tv' | 'collection';
  page?: number;
}) {
  const type = params.type || 'multi';
  const page = params.page || 1;
  const data = await fetchTmdb<{
    page: number;
    results: Array<Record<string, unknown>>;
    total_pages: number;
    total_results: number;
  }>(`/search/${type}`, { query: params.query, page, include_adult: false }, SEARCH_TTL);

  return {
    ...data,
    results: data.results
      .filter((r) => type !== 'multi' || r.media_type === 'movie' || r.media_type === 'tv')
      .map((r) => ({
        ...r,
        media_type: r.media_type || (type === 'multi' ? 'movie' : type),
      })),
  };
}

export async function getTrending(mediaType: 'all' | 'movie' | 'tv' = 'all', window: 'day' | 'week' = 'week') {
  return fetchTmdb<{ page: number; results: Array<Record<string, unknown>> }>(
    `/trending/${mediaType}/${window}`,
    {},
    LIST_TTL
  );
}

export async function discoverContent(params: {
  type: 'movie' | 'tv';
  page?: number;
  genre?: string;
  sortBy?: string;
  year?: string;
  upcoming?: boolean;
}) {
  if (params.upcoming && params.type === 'movie') {
    return fetchTmdb<{ page: number; results: Array<Record<string, unknown>>; total_pages: number }>(
      '/movie/upcoming',
      { page: params.page || 1 },
      LIST_TTL
    );
  }
  return fetchTmdb<{ page: number; results: Array<Record<string, unknown>>; total_pages: number }>(
    `/discover/${params.type}`,
    {
      page: params.page || 1,
      sort_by: params.sortBy || 'popularity.desc',
      ...(params.genre ? { with_genres: params.genre } : {}),
      ...(params.year
        ? params.type === 'movie'
          ? { primary_release_year: params.year }
          : { first_air_date_year: params.year }
        : {}),
      include_adult: false,
    },
    LIST_TTL
  );
}

export async function getGenres(type: 'movie' | 'tv') {
  return fetchTmdb<{ genres: Array<{ id: number; name: string }> }>(
    `/genre/${type}/list`,
    {},
    24 * 60 * 60 * 1000
  );
}

export async function getMovieDetails(id: number) {
  const data = await fetchTmdb<Record<string, unknown> & {
    videos?: { results?: TmdbVideo[] };
    belongs_to_collection?: { id: number; name: string; poster_path?: string; backdrop_path?: string } | null;
  }>(
    `/movie/${id}`,
    {
      append_to_response: 'credits,videos,recommendations,similar',
      include_video_language: 'en,null',
    },
    DETAIL_TTL
  );

  let rankedVideos = rankYoutubeVideos(data.videos?.results || []);
  if (rankedVideos.length === 0) {
    try {
      const allVids = await fetchTmdb<{ results: TmdbVideo[] }>(
        `/movie/${id}/videos`,
        { language: '' },
        DETAIL_TTL
      );
      rankedVideos = rankYoutubeVideos(allVids.results || []);
    } catch {
      rankedVideos = [];
    }
  }

  let collectionParts: Array<Record<string, unknown>> = [];
  if (data.belongs_to_collection?.id) {
    try {
      const col = await getCollectionDetails(data.belongs_to_collection.id);
      collectionParts = (col.parts || []).sort((a, b) =>
        String(a.release_date || '9999').localeCompare(String(b.release_date || '9999'))
      );
    } catch {
      collectionParts = [];
    }
  }

  return {
    ...data,
    best_trailer: rankedVideos[0] || null,
    trailers: rankedVideos.slice(0, 8),
    collection_parts: collectionParts,
  };
}

export async function getCollectionDetails(collectionId: number) {
  return fetchTmdb<{
    id: number;
    name: string;
    overview: string;
    poster_path: string | null;
    backdrop_path: string | null;
    parts: Array<Record<string, unknown>>;
  }>(`/collection/${collectionId}`, {}, DETAIL_TTL);
}

export async function getTvDetails(id: number) {
  const data = await fetchTmdb<Record<string, unknown> & {
    videos?: { results?: TmdbVideo[] };
  }>(
    `/tv/${id}`,
    {
      append_to_response: 'credits,videos,recommendations,similar',
      include_video_language: 'en,null',
    },
    DETAIL_TTL
  );

  let rankedVideos = rankYoutubeVideos(data.videos?.results || []);
  if (rankedVideos.length === 0) {
    try {
      const allVids = await fetchTmdb<{ results: TmdbVideo[] }>(
        `/tv/${id}/videos`,
        { language: '' },
        DETAIL_TTL
      );
      rankedVideos = rankYoutubeVideos(allVids.results || []);
    } catch {
      rankedVideos = [];
    }
  }

  return {
    ...data,
    best_trailer: rankedVideos[0] || null,
    trailers: rankedVideos.slice(0, 8),
  };
}

export async function getTvSeasonDetails(tvId: number, seasonNumber: number) {
  return fetchTmdb<{
    id: number;
    name: string;
    overview: string;
    air_date: string | null;
    poster_path: string | null;
    season_number: number;
    episodes: Array<{
      id: number;
      name: string;
      overview: string;
      episode_number: number;
      season_number: number;
      runtime: number | null;
      air_date: string | null;
      still_path: string | null;
      vote_average: number;
    }>;
  }>(`/tv/${tvId}/season/${seasonNumber}`, {}, DETAIL_TTL);
}

export async function getTrailers(id: number, type: 'movie' | 'tv') {
  const data = await fetchTmdb<{ results: TmdbVideo[] }>(
    `/${type}/${id}/videos`,
    { include_video_language: 'en,null' },
    DETAIL_TTL
  );
  let ranked = rankYoutubeVideos(data.results || []);
  if (ranked.length === 0) {
    const allVids = await fetchTmdb<{ results: TmdbVideo[] }>(
      `/${type}/${id}/videos`,
      { language: '' },
      DETAIL_TTL
    );
    ranked = rankYoutubeVideos(allVids.results || []);
  }
  return {
    bestTrailer: ranked[0] || null,
    videos: ranked,
  };
}

export { hasTmdbCredentials };
