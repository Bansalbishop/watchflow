import { describe, it, expect } from 'vitest';
import {
  validateBackupPayload,
  detectDuplicates,
  BACKUP_SCHEMA_VERSION,
} from '../services/backup.service.js';

describe('WATCHFLOW JSON Backup Validation & Duplicate Detection', () => {
  it('validates a well-formed versioned backup payload', () => {
    const valid = {
      app: 'WATCHFLOW',
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: '2026-01-05T10:00:00.000Z',
      watchlist: [
        {
          tmdbId: 671,
          mediaType: 'movie',
          title: 'Harry Potter and the Philosopher\'s Stone',
          priority: 'high',
          status: 'scheduled',
        },
      ],
      history: [],
      favourites: [
        { tmdbId: 671, mediaType: 'movie', title: 'Harry Potter and the Philosopher\'s Stone' },
      ],
      schedule: [],
      episodeProgress: [],
    };

    const res = validateBackupPayload(valid);
    expect(res.success).toBe(true);
  });

  it('rejects invalid backup files gracefully', () => {
    const bad = { foo: 'bar', watchlist: [{ tmdbId: 'not-a-number' }] };
    const res = validateBackupPayload(bad);
    expect(res.success).toBe(false);
  });

  it('detects duplicate movies, TV seasons, and favourites using TMDB IDs', () => {
    const existingW = [
      { tmdbId: 671, mediaType: 'movie', seasonNumber: null },
      { tmdbId: 1396, mediaType: 'tv_season', seasonNumber: 1 },
    ];
    const incomingW = [
      { tmdbId: 671, mediaType: 'movie' as const, title: 'HP1' },
      { tmdbId: 672, mediaType: 'movie' as const, title: 'HP2' },
      { tmdbId: 1396, mediaType: 'tv_season' as const, seasonNumber: 1, title: 'BB S1' },
      { tmdbId: 1396, mediaType: 'tv_season' as const, seasonNumber: 2, title: 'BB S2' },
    ];
    const existingF = [{ tmdbId: 671, mediaType: 'movie' }];
    const incomingF = [
      { tmdbId: 671, mediaType: 'movie' as const, title: 'HP1' },
      { tmdbId: 155, mediaType: 'movie' as const, title: 'The Dark Knight' },
    ];

    const dups = detectDuplicates(existingW, incomingW, existingF, incomingF);
    expect(dups.watchlistDuplicates).toBe(2);
    expect(dups.favouriteDuplicates).toBe(1);
  });
});
