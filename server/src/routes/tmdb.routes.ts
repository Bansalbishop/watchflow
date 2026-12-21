import { Router } from 'express';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import {
  searchTmdb,
  getTrending,
  discoverContent,
  getGenres,
  getMovieDetails,
  getTvDetails,
  getTvSeasonDetails,
  getCollectionDetails,
  getTrailers,
  hasTmdbCredentials,
} from '../services/tmdb.service.js';
import { resolveFranchise } from '../services/franchise.service.js';

const router = Router();

router.get('/status', (_req, res) => {
  res.json({ success: true, data: { configured: hasTmdbCredentials() } });
});

router.get(
  '/search',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || req.query.query || '').trim();
    if (!q) {
      res.json({ success: true, data: { page: 1, results: [], total_pages: 0, total_results: 0 } });
      return;
    }
    const type = (['multi', 'movie', 'tv', 'collection'].includes(String(req.query.type))
      ? String(req.query.type)
      : 'multi') as 'multi' | 'movie' | 'tv' | 'collection';
    const page = Math.max(1, Number(req.query.page) || 1);

    const data = await searchTmdb({ query: q, type, page });
    res.json({ success: true, data });
  })
);

router.get(
  '/trending',
  asyncHandler(async (req, res) => {
    const mediaType = (['all', 'movie', 'tv'].includes(String(req.query.type))
      ? String(req.query.type)
      : 'all') as 'all' | 'movie' | 'tv';
    const window = req.query.window === 'day' ? 'day' : 'week';
    const data = await getTrending(mediaType, window);
    res.json({ success: true, data });
  })
);

router.get(
  '/discover',
  asyncHandler(async (req, res) => {
    const type = req.query.type === 'tv' ? 'tv' : 'movie';
    const data = await discoverContent({
      type,
      page: Math.max(1, Number(req.query.page) || 1),
      genre: req.query.genre ? String(req.query.genre) : undefined,
      sortBy: req.query.sortBy ? String(req.query.sortBy) : undefined,
      year: req.query.year ? String(req.query.year) : undefined,
      upcoming: req.query.upcoming === 'true',
    });
    res.json({ success: true, data });
  })
);

router.get(
  '/genres',
  asyncHandler(async (req, res) => {
    const type = req.query.type === 'tv' ? 'tv' : 'movie';
    const data = await getGenres(type);
    res.json({ success: true, data });
  })
);

router.get(
  '/movie/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new AppError('Invalid movie ID', 400);
    const data = await getMovieDetails(id);
    const franchise = resolveFranchise({
      tmdbId: id,
      collectionId: data.belongs_to_collection?.id ?? null,
      collectionName: data.belongs_to_collection?.name ?? null,
    });
    res.json({ success: true, data: { ...data, franchise } });
  })
);

router.get(
  '/collection/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new AppError('Invalid collection ID', 400);
    const data = await getCollectionDetails(id);
    res.json({ success: true, data });
  })
);

router.get(
  '/tv/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new AppError('Invalid TV show ID', 400);
    const data = await getTvDetails(id);
    res.json({ success: true, data });
  })
);

router.get(
  '/tv/:id/season/:seasonNumber',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const seasonNumber = Number(req.params.seasonNumber);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(seasonNumber) || seasonNumber < 0) {
      throw new AppError('Invalid TV show or season number', 400);
    }
    const data = await getTvSeasonDetails(id, seasonNumber);
    res.json({ success: true, data });
  })
);

router.get(
  '/trailer/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const type = req.query.type === 'tv' ? 'tv' : 'movie';
    if (!Number.isInteger(id) || id <= 0) throw new AppError('Invalid ID', 400);
    const data = await getTrailers(id, type);
    res.json({ success: true, data });
  })
);

export default router;
