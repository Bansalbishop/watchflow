# WATCHFLOW — Smart Movie & TV Series Watchlist Management Platform

A production-quality, full-stack movie & TV series watchlist platform with an intelligent franchise-aware auto-scheduling engine, TMDB v3 proxy integration, interactive calendar, analytics dashboard, and versioned JSON backup/restore.

## Key Features

- **Intelligent Auto-Scheduling Engine (`server/src/services/scheduler.service.ts`)**
  - **Movies (Mon–Thu)** and **TV Series (Fri–Sun, 1 season per weekend occupying all 3 days)**.
  - **Strict Atomic Franchise Blocks**: Movies belonging to the same TMDB collection or curated cinematic universe (Harry Potter, LOTR, The Hobbit, John Wick, Mission: Impossible, Spider-Man trilogies, Avengers, Dune, Matrix, Star Wars, Dark Knight) are scheduled together as an uninterrupted consecutive sequence—never interleaved with unrelated movies.
  - **Consecutive TV Weekends**: Seasons of the same show advance across consecutive available weekends; completing Season *N* unlocks Season *N+1*.
  - **Missed-Day Recovery**: Missing a movie shifts that movie *and* all subsequent dependent franchise movies forward together while preserving order and respecting locked/watched items.
  - **Release-Date Modes**: Never schedules unreleased titles early. Choose between `released_first` (watch released titles now, append sequel on release date) or `wait_for_release` (hold the entire remaining franchise sequence unbroken until the sequel releases).
  - **Loop-free Guarantee**: Monotonic forward cursor with bounded safety iteration cap.
- **TMDB Discovery & Cinematic Details**
  - Debounced global search, suggestions, genre/year/sort filters, pagination.
  - Full movie & TV detail pages with posters, backdrops, cast, directors/creators, collections, seasons, per-episode completion tracking, and embedded YouTube official trailers.
  - Secure backend TMDB proxy with in-memory TTL caching (API keys never reach the browser).
- **Interactive Smart Calendar**
  - Monthly, Weekly, Timeline, and Upcoming views with drag-and-drop rescheduling, lock controls, missed-item badges, and quick completion actions.
- **Dashboard, Statistics, Favourites & Surprise Me**
  - Personalized greeting, today's plan, streak, confirmed vs. estimated watch-time hours, franchise progress bars, continue watching, monthly Area/Bar charts, and genre distribution.
  - Surprise Me recommender with Movies / TV / Any / Favourites filters.
- **Auth & Isolation**
  - JWT stored in HTTP-only cookies, `bcrypt` password hashing, Zod request validation, rate limiting, profile editing, password change, and account deletion.
- **Versioned JSON Import / Export**
  - Export entire account (watchlist, history, favourites, ratings, reviews, schedule, episode progress, preferences).
  - Upload, validate, preview, detect duplicates by TMDB ID, and choose Merge or confirmed Replace.

## Project Structure

```
moviehub/
├── package.json              # Root npm workspaces
├── docker-compose.yml        # MongoDB 7 + Express API + Nginx React client
├── .env.example              # Environment variable template
├── server/                   # Node.js + Express + TypeScript + Mongoose + Vitest
└── client/                   # React 18 + Vite + TypeScript + Tailwind + Recharts
```

## Quick Start (Local Development)

### 1. Environment Variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Fill in:
- `MONGODB_URI` (e.g., `mongodb://127.0.0.1:27017/watchflow` or MongoDB Atlas URI)
- `JWT_SECRET` (strong random 32+ character string)
- `TMDB_API_KEY` or `TMDB_READ_ACCESS_TOKEN` (free at https://www.themoviedb.org/settings/api)

### 2. Start MongoDB (via Docker if not installed locally)

```bash
docker run -d --name watchflow-mongo -p 27017:27017 mongo:7
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Run Tests & Development Servers

```bash
# Run scheduling engine & backup automated tests
npm test

# Start both backend (http://localhost:5000) and frontend (http://localhost:5173)
npm run dev
```

## Docker Compose Deployment

```bash
# Ensure .env contains TMDB_API_KEY / TMDB_READ_ACCESS_TOKEN and a strong JWT_SECRET
docker compose up --build -d
```

- Frontend: http://localhost:8080
- Backend API: http://localhost:5000/api/health

## Main REST API Endpoints

| Group | Endpoints |
|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/me`, `POST /api/auth/change-password`, `DELETE /api/auth/account` |
| TMDB | `GET /api/tmdb/status`, `GET /api/tmdb/search`, `GET /api/tmdb/trending`, `GET /api/tmdb/discover`, `GET /api/tmdb/genres`, `GET /api/tmdb/movie/:id`, `GET /api/tmdb/tv/:id`, `GET /api/tmdb/tv/:id/season/:seasonNumber`, `GET /api/tmdb/collection/:id`, `GET /api/tmdb/trailer/:id` |
| Watchlist | `GET /api/watchlist`, `POST /api/watchlist`, `PATCH /api/watchlist/:id`, `DELETE /api/watchlist/:id`, `GET /api/watchlist/surprise`, `POST /api/watchlist/reorder-franchise` |
| Schedule | `GET /api/schedule`, `POST /api/schedule/generate`, `POST /api/schedule/reschedule`, `PATCH /api/schedule/:id` |
| History | `GET /api/history`, `POST /api/history`, `PATCH /api/history/:id`, `DELETE /api/history/:id`, `GET /api/history/episodes/:seriesId/:seasonNumber`, `POST /api/history/episode` |
| Favourites | `GET /api/favourites`, `POST /api/favourites`, `PATCH /api/favourites/:id`, `DELETE /api/favourites/:id` |
| Dashboard | `GET /api/dashboard/stats`, `GET /api/dashboard/activity` |
| Backup | `GET /api/backup/export`, `POST /api/backup/import` |

## Testing

The backend includes automated Vitest suites covering:
- Mon–Thu movie vs Fri–Sun TV season allocation
- Strict consecutive multi-week franchise blocks (e.g., 8-movie Harry Potter series)
- Multiple separate atomic franchises
- Missed-day cascading inside franchise blocks
- Locked dates never splitting franchise continuity
- `released_first` vs `wait_for_release` franchise sequel modes
- TV series consecutive weekends and untouched watched items
- Excluded weekdays and paused scheduling
- 50-item stress test (zero collisions, zero loops)
- Backup schema validation & duplicate detection

Run with:

```bash
npm test
```
