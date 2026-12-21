import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { getDashboardStats, getDashboardActivity } from '../services/dashboard.service.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/stats',
  asyncHandler(async (req, res) => {
    const data = await getDashboardStats(req.userId!);
    res.json({ success: true, data });
  })
);

router.get(
  '/activity',
  asyncHandler(async (req, res) => {
    const data = await getDashboardActivity(req.userId!);
    res.json({ success: true, data });
  })
);

export default router;
