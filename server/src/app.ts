import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { env } from './config/env.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { errorHandler } from './middleware/errorHandler.js';

import authRoutes from './routes/auth.routes.js';
import tmdbRoutes from './routes/tmdb.routes.js';
import watchlistRoutes from './routes/watchlist.routes.js';
import scheduleRoutes from './routes/schedule.routes.js';
import historyRoutes from './routes/history.routes.js';
import favouritesRoutes from './routes/favourites.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import backupRoutes from './routes/backup.routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: env.CLIENT_URL.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '15mb' }));
  app.use(cookieParser());
  if (env.NODE_ENV !== 'test') {
    app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  }
  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'WATCHFLOW API', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/tmdb', tmdbRoutes);
  app.use('/api/watchlist', watchlistRoutes);
  app.use('/api/schedule', scheduleRoutes);
  app.use('/api/history', historyRoutes);
  app.use('/api/favourites', favouritesRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/backup', backupRoutes);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ success: false, message: 'API endpoint not found' });
  });

  app.use(errorHandler);
  return app;
}
