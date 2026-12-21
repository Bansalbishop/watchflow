import { Router } from 'express';
import { z } from 'zod';
import { Favourite } from '../models/Favourite.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, validate, AppError } from '../middleware/errorHandler.js';

const router = Router();
router.use(requireAuth);

const addFavSchema = z.object({
  tmdbId: z.number().int().positive(),
  mediaType: z.enum(['movie', 'tv']),
  title: z.string().min(1),
  metadata: z
    .object({
      posterPath: z.string().nullable().optional(),
      backdropPath: z.string().nullable().optional(),
      overview: z.string().optional(),
      releaseDate: z.string().nullable().optional(),
      genres: z.array(z.string()).optional(),
      voteAverage: z.number().optional(),
      runtime: z.number().optional(),
    })
    .optional(),
  rating: z.number().min(0.5).max(10).nullable().optional(),
  review: z.string().max(4000).optional().default(''),
});

const patchFavSchema = z.object({
  rating: z.number().min(0.5).max(10).nullable().optional(),
  review: z.string().max(4000).optional(),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const mediaType = req.query.mediaType ? String(req.query.mediaType) : undefined;
    const genre = req.query.genre ? String(req.query.genre) : undefined;
    const sortBy = String(req.query.sortBy || 'recent');

    const filter: Record<string, unknown> = { userId };
    if (mediaType && mediaType !== 'all') filter.mediaType = mediaType;
    if (genre && genre !== 'all') filter['metadata.genres'] = genre;

    let sort: Record<string, 1 | -1> = { createdAt: -1 };
    if (sortBy === 'rating') sort = { rating: -1, 'metadata.voteAverage': -1 };
    else if (sortBy === 'year') sort = { 'metadata.releaseDate': -1 };
    else if (sortBy === 'title') sort = { title: 1 };

    const favourites = await Favourite.find(filter).sort(sort);
    res.json({ success: true, data: { favourites, total: favourites.length } });
  })
);

router.post(
  '/',
  validate(addFavSchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const existing = await Favourite.findOne({
      userId,
      tmdbId: req.body.tmdbId,
      mediaType: req.body.mediaType,
    });
    if (existing) {
      res.json({ success: true, data: { favourite: existing, alreadyExists: true } });
      return;
    }

    const favourite = await Favourite.create({
      userId,
      tmdbId: req.body.tmdbId,
      mediaType: req.body.mediaType,
      title: req.body.title,
      metadata: req.body.metadata || {},
      rating: req.body.rating ?? null,
      review: req.body.review || '',
    });

    res.status(201).json({ success: true, data: { favourite } });
  })
);

router.patch(
  '/:id',
  validate(patchFavSchema),
  asyncHandler(async (req, res) => {
    const fav = await Favourite.findOne({ _id: req.params.id, userId: req.userId! });
    if (!fav) throw new AppError('Favourite not found', 404);
    if (req.body.rating !== undefined) fav.rating = req.body.rating;
    if (req.body.review !== undefined) fav.review = req.body.review;
    await fav.save();
    res.json({ success: true, data: { favourite: fav } });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const fav = await Favourite.findOneAndDelete({ _id: req.params.id, userId: req.userId! });
    if (!fav) throw new AppError('Favourite not found', 404);
    res.json({ success: true, data: { deletedId: req.params.id } });
  })
);

export default router;
