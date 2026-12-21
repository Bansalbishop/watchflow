/**
 * Standalone script that reads moctale-titles.json (351 movies & TV shows),
 * resolves each entry via TMDB using your .env credentials, and outputs a
 * WATCHFLOW v1.0.0 compatible backup file: watchflow-moctale-backup.json
 *
 * Usage:
 *   node build-moctale-backup.mjs                 # Season 1 only for TV shows (default)
 *   node build-moctale-backup.mjs --all-seasons   # All regular seasons for TV shows
 *
 * Then upload watchflow-moctale-backup.json in WATCHFLOW → Import / Export.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ALL_SEASONS = process.argv.includes('--all-seasons');
const INPUT_FILE = path.join(__dirname, 'moctale-titles.json');
const OUTPUT_FILE = path.join(__dirname, 'watchflow-moctale-backup.json');
const ENV_FILE = path.join(__dirname, '.env');

// Load .env without external dependencies
function loadEnv(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const eq = line.indexOf('=');
    out[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return out;
}

const env = { ...loadEnv(ENV_FILE), ...process.env };
const TMDB_API_KEY = (env.TMDB_API_KEY || '').trim();
const TMDB_TOKEN = (env.TMDB_READ_ACCESS_TOKEN || '').trim();

if (!TMDB_API_KEY && !TMDB_TOKEN) {
  console.error('Error: Set TMDB_API_KEY or TMDB_READ_ACCESS_TOKEN in .env first.');
  process.exit(1);
}

// Curated universes (matches server/src/services/franchise.service.ts)
const CURATED = {
  120: ['universe:lotr', 'The Lord of the Rings Trilogy', 1],
  121: ['universe:lotr', 'The Lord of the Rings Trilogy', 2],
  122: ['universe:lotr', 'The Lord of the Rings Trilogy', 3],
  272: ['collection:263', 'The Dark Knight Trilogy', 1],
  155: ['collection:263', 'The Dark Knight Trilogy', 2],
  49026: ['collection:263', 'The Dark Knight Trilogy', 3],
  438631: ['collection:726871', 'Dune Collection', 1],
  693134: ['collection:726871', 'Dune Collection', 2],
  1895: ['universe:starwars', 'Star Wars Saga', 3],
};

function resolveFranchise(tmdbId, colId, colName) {
  if (CURATED[tmdbId]) {
    const [franchiseKey, franchiseName, franchiseOrder] = CURATED[tmdbId];
    return { franchiseKey, franchiseName, franchiseOrder };
  }
  if (colId) {
    return {
      franchiseKey: `collection:${colId}`,
      franchiseName: colName || `Collection #${colId}`,
      franchiseOrder: null,
    };
  }
  return { franchiseKey: null, franchiseName: null, franchiseOrder: null };
}

function normalize(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function tmdbGet(apiPath, params = {}, retries = 2) {
  const url = new URL(`https://api.themoviedb.org/3${apiPath}`);
  url.searchParams.set('language', 'en-US');
  if (!TMDB_TOKEN && TMDB_API_KEY) url.searchParams.set('api_key', TMDB_API_KEY);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }

  const headers = { Accept: 'application/json' };
  if (TMDB_TOKEN) headers.Authorization = `Bearer ${TMDB_TOKEN}`;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers });
      if (res.status === 429 && attempt < retries) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
}

function pickBest(results, title, mediaType, year) {
  if (!results || results.length === 0) return null;
  const target = normalize(title);
  const scored = results.map((r) => {
    const rTitle = mediaType === 'movie' ? r.title || r.original_title : r.name || r.original_name;
    const normR = normalize(rTitle);
    const dStr = mediaType === 'movie' ? r.release_date : r.first_air_date;
    const rYear = dStr ? Number(String(dStr).slice(0, 4)) : null;

    let score = 0;
    if (normR === target) score += 100;
    else if (normR.includes(target) || target.includes(normR)) score += 45;

    if (year && rYear) {
      const diff = Math.abs(rYear - year);
      if (diff === 0) score += 80;
      else if (diff === 1) score += 40;
      else if (diff <= 2) score += 10;
      else score -= 30;
    }

    score += Math.min(20, Number(r.popularity || 0) / 10);
    return { r, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.r || null;
}

async function main() {
  const input = JSON.parse(fs.readFileSync(INPUT_FILE, 'utf8'));
  const items = input.items || input;
  const today = new Date().toISOString().slice(0, 10);
  const basePos = Date.now();

  const watchlist = [];
  const seenKeys = new Set();
  const notFound = [];

  console.log(`Resolving ${items.length} titles from TMDB (${ALL_SEASONS ? 'all TV seasons' : 'Season 1 only'})...`);

  for (let i = 0; i < items.length; i++) {
    const entry = items[i];
    const label = `[${i + 1}/${items.length}] ${entry.title} (${entry.year || '?'})`;
    try {
      const search = await tmdbGet(`/search/${entry.mediaType}`, {
        query: entry.title,
        include_adult: 'false',
      });
      const best = pickBest(search.results, entry.title, entry.mediaType, entry.year);
      if (!best?.id) {
        notFound.push(`${entry.title} (${entry.year || '?'})`);
        console.warn(`  MISS ${label}`);
        continue;
      }

      if (entry.mediaType === 'movie') {
        const key = `movie:${best.id}:null`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        const movie = await tmdbGet(`/movie/${best.id}`);
        const colId = movie.belongs_to_collection?.id ?? null;
        const colName = movie.belongs_to_collection?.name ?? null;
        const fr = resolveFranchise(movie.id, colId, colName);
        const releaseDate = movie.release_date || (entry.year ? `${entry.year}-01-01` : null);
        const isUnreleased = Boolean(releaseDate && releaseDate > today);

        watchlist.push({
          tmdbId: movie.id,
          mediaType: 'movie',
          title: movie.title || entry.title,
          metadata: {
            posterPath: movie.poster_path || null,
            backdropPath: movie.backdrop_path || null,
            overview: movie.overview || '',
            releaseDate,
            runtime: movie.runtime > 0 ? movie.runtime : 110,
            runtimeSource: movie.runtime > 0 ? 'confirmed' : 'estimated',
            genres: (movie.genres || []).map((g) => g.name),
            voteAverage: Number(movie.vote_average || 0),
            tagline: movie.tagline || '',
          },
          collectionId: colId,
          collectionName: colName,
          franchiseKey: fr.franchiseKey,
          franchiseName: fr.franchiseName,
          franchiseOrder: fr.franchiseOrder,
          parentSeriesId: null,
          seasonNumber: null,
          status: isUnreleased ? 'waiting_release' : 'queued',
          priority: 'normal',
          addMode: isUnreleased ? 'on_release' : 'auto',
          locked: false,
          queuePosition: basePos + i * 10,
          rating: null,
          review: '',
          notes: '',
        });
        console.log(`  OK   ${label} → TMDB #${movie.id}${fr.franchiseName ? ` [${fr.franchiseName}]` : ''}`);
      } else {
        const show = await tmdbGet(`/tv/${best.id}`);
        const avgRun =
          Array.isArray(show.episode_run_time) && show.episode_run_time.length > 0
            ? show.episode_run_time[0]
            : 45;
        const regular = (show.seasons || []).filter((s) => s.season_number >= 1);
        const chosen =
          ALL_SEASONS && regular.length > 0
            ? regular
            : regular.length > 0
            ? [regular[0]]
            : [
                {
                  season_number: 1,
                  name: 'Season 1',
                  overview: show.overview || '',
                  air_date: show.first_air_date || (entry.year ? `${entry.year}-01-01` : null),
                  episode_count: 8,
                  poster_path: show.poster_path || null,
                },
              ];

        for (let sIdx = 0; sIdx < chosen.length; sIdx++) {
          const s = chosen[sIdx];
          const key = `tv_season:${show.id}:${s.season_number}`;
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);

          const releaseDate = s.air_date || show.first_air_date || (entry.year ? `${entry.year}-01-01` : null);
          const isUnreleased = Boolean(releaseDate && releaseDate > today);
          const epCount = s.episode_count || 8;

          watchlist.push({
            tmdbId: show.id,
            mediaType: 'tv_season',
            title: `${show.name || entry.title} — ${s.name || `Season ${s.season_number}`}`,
            metadata: {
              posterPath: s.poster_path || show.poster_path || null,
              backdropPath: show.backdrop_path || null,
              overview: s.overview || show.overview || '',
              releaseDate,
              runtime: epCount * avgRun,
              runtimeSource: 'estimated',
              genres: (show.genres || []).map((g) => g.name),
              voteAverage: Number(show.vote_average || 0),
              seriesName: show.name || entry.title,
              seasonName: s.name || `Season ${s.season_number}`,
              episodeCount: epCount,
              averageEpisodeRuntime: avgRun,
            },
            collectionId: null,
            collectionName: null,
            franchiseKey: null,
            franchiseName: null,
            franchiseOrder: null,
            parentSeriesId: show.id,
            seasonNumber: s.season_number,
            status: isUnreleased ? 'waiting_release' : 'queued',
            priority: 'normal',
            addMode: isUnreleased ? 'on_release' : 'auto',
            locked: false,
            queuePosition: basePos + i * 10 + sIdx,
            rating: null,
            review: '',
            notes: '',
          });
        }
        console.log(`  OK   ${label} → TMDB TV #${show.id} (${chosen.length} season${chosen.length === 1 ? '' : 's'})`);
      }
    } catch (err) {
      notFound.push(`${entry.title} (${entry.year || '?'})`);
      console.warn(`  ERR  ${label} → ${err.message}`);
    }
  }

  const backup = {
    app: 'WATCHFLOW',
    schemaVersion: '1.0.0',
    exportedAt: new Date().toISOString(),
    watchlist,
    history: [],
    favourites: [],
    schedule: [],
    episodeProgress: [],
  };

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(backup, null, 2), 'utf8');
  console.log('\nDone!');
  console.log(`  Saved: ${OUTPUT_FILE}`);
  console.log(`  Watchlist entries: ${watchlist.length}`);
  if (notFound.length > 0) {
    console.log(`  Could not match (${notFound.length}):`, notFound.join(', '));
  }
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
