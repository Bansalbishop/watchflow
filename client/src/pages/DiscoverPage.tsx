import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Compass, Film, Search, Star, Tv } from 'lucide-react';
import { api, getApiError, isTmdbNotConfiguredError } from '@/lib/api';
import { TmdbSearchResult } from '@/lib/types';
import { formatYear, tmdbPoster } from '@/lib/utils';
import { Button, Badge, Input, Select, Skeleton, EmptyState } from '@/components/ui/primitives';

export function DiscoverPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || '';
  const [query, setQuery] = useState(initialQ);
  const [debouncedQ, setDebouncedQ] = useState(initialQ);
  const [mediaType, setMediaType] = useState<'movie' | 'tv'>('movie');
  const [genre, setGenre] = useState('');
  const [sortBy, setSortBy] = useState('popularity.desc');
  const [upcomingOnly, setUpcomingOnly] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    const q = searchParams.get('q') || '';
    if (q !== query) setQuery(q);
  }, [searchParams]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(query.trim());
      setPage(1);
    }, 320);
    return () => clearTimeout(t);
  }, [query]);

  const { data: statusData } = useQuery({
    queryKey: ['tmdb-status'],
    queryFn: async () => {
      const { data } = await api.get('/tmdb/status');
      return data.data as { configured: boolean };
    },
  });

  const { data: genres } = useQuery({
    queryKey: ['tmdb-genres', mediaType],
    queryFn: async () => {
      const { data } = await api.get('/tmdb/genres', { params: { type: mediaType } });
      return (data.data.genres || []) as Array<{ id: number; name: string }>;
    },
    enabled: statusData?.configured !== false,
    staleTime: 60 * 60 * 1000,
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ['discover', debouncedQ, mediaType, genre, sortBy, upcomingOnly, page],
    queryFn: async () => {
      if (debouncedQ) {
        const { data } = await api.get('/tmdb/search', {
          params: { q: debouncedQ, type: 'multi', page },
        });
        return data.data as { results: TmdbSearchResult[]; total_pages: number; page: number };
      }
      if (!genre && sortBy === 'popularity.desc' && !upcomingOnly && page === 1) {
        const { data } = await api.get('/tmdb/trending', { params: { type: mediaType } });
        return {
          results: (data.data.results || []).map((r: TmdbSearchResult) => ({
            ...r,
            media_type: r.media_type || mediaType,
          })) as TmdbSearchResult[],
          total_pages: 5,
          page: 1,
        };
      }
      const { data } = await api.get('/tmdb/discover', {
        params: {
          type: mediaType,
          page,
          ...(genre ? { genre } : {}),
          sortBy,
          upcoming: upcomingOnly,
        },
      });
      return {
        results: (data.data.results || []).map((r: TmdbSearchResult) => ({
          ...r,
          media_type: r.media_type || mediaType,
        })) as TmdbSearchResult[],
        total_pages: data.data.total_pages || 1,
        page: data.data.page || 1,
      };
    },
    enabled: statusData?.configured !== false,
  });

  const tmdbMissing = statusData?.configured === false || isTmdbNotConfiguredError(error);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">Discover</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Search movies, TV shows, seasons, and franchises powered by TMDB.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-border bg-bg-elevated p-1">
          {(['movie', 'tv'] as const).map((t) => (
            <button
              key={t}
              onClick={() => {
                setMediaType(t);
                setGenre('');
                setUpcomingOnly(false);
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-medium transition-colors ${
                mediaType === t ? 'bg-accent text-white' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {t === 'movie' ? <Film className="h-3.5 w-3.5" /> : <Tv className="h-3.5 w-3.5" />}
              {t === 'movie' ? 'Movies' : 'TV Shows'}
            </button>
          ))}
        </div>
      </div>

      {tmdbMissing && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5 text-sm text-amber-100">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <div>
            <p className="font-semibold">TMDB API key not configured yet</p>
            <p className="mt-1 text-xs leading-relaxed text-amber-200/90">
              Add <code className="rounded bg-black/40 px-1.5 py-0.5">TMDB_API_KEY</code> or{' '}
              <code className="rounded bg-black/40 px-1.5 py-0.5">TMDB_READ_ACCESS_TOKEN</code> to
              your root <code className="rounded bg-black/40 px-1.5 py-0.5">.env</code> file and
              restart the backend server to unlock live search, posters, cast, trailers, and
              franchise detection.
            </p>
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="grid gap-3 md:grid-cols-4">
        <div className="relative md:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-dim" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (e.target.value.trim()) setSearchParams({ q: e.target.value });
              else setSearchParams({});
            }}
            placeholder="Search Inception, Harry Potter, Breaking Bad..."
            className="pl-9"
          />
        </div>
        <Select
          value={genre}
          disabled={Boolean(debouncedQ)}
          onChange={(e) => {
            setGenre(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Genres</option>
          {(genres || []).map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </Select>
        <Select
          value={upcomingOnly ? 'upcoming' : sortBy}
          disabled={Boolean(debouncedQ)}
          onChange={(e) => {
            if (e.target.value === 'upcoming') {
              setUpcomingOnly(true);
            } else {
              setUpcomingOnly(false);
              setSortBy(e.target.value);
            }
            setPage(1);
          }}
        >
          <option value="popularity.desc">Most Popular</option>
          <option value="vote_average.desc">Top Rated</option>
          <option value="primary_release_date.desc">Newest Releases</option>
          {mediaType === 'movie' && <option value="upcoming">Upcoming Movies</option>}
        </Select>
      </div>

      {/* Results Grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="aspect-[2/3] w-full rounded-xl" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ))}
        </div>
      ) : error && !tmdbMissing ? (
        <EmptyState
          icon={AlertTriangle}
          title="Could not load catalog"
          description={getApiError(error)}
        />
      ) : data && data.results.length > 0 ? (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {data.results.map((item) => {
              const isTv = item.media_type === 'tv';
              const title = item.title || item.name || 'Untitled';
              const poster = tmdbPoster(item.poster_path, 'w342');
              const year = formatYear(item.release_date || item.first_air_date);

              return (
                <Link
                  key={`${item.media_type}-${item.id}`}
                  to={isTv ? `/tv/${item.id}` : `/movie/${item.id}`}
                  className="group flex flex-col overflow-hidden rounded-xl border border-border bg-bg-card transition-all duration-200 hover:-translate-y-0.5 hover:border-border hover:bg-bg-elevated poster-shadow"
                >
                  <div className="relative aspect-[2/3] w-full overflow-hidden bg-bg-hover">
                    {poster ? (
                      <img
                        src={poster}
                        alt={title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-ink-dim">
                        {isTv ? <Tv className="h-8 w-8" /> : <Film className="h-8 w-8" />}
                      </div>
                    )}
                    <div className="absolute left-2 top-2">
                      <Badge variant={isTv ? 'tv' : 'movie'}>{isTv ? 'TV' : 'Movie'}</Badge>
                    </div>
                    {item.vote_average ? (
                      <div className="absolute right-2 top-2 inline-flex items-center gap-0.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold text-amber-400 backdrop-blur">
                        <Star className="h-2.5 w-2.5 fill-current" />
                        {item.vote_average.toFixed(1)}
                      </div>
                    ) : null}
                  </div>
                  <div className="p-3">
                    <p className="truncate text-sm font-semibold text-ink group-hover:text-white">
                      {title}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-dim">{year || 'TBA'}</p>
                  </div>
                </Link>
              );
            })}
          </div>

          {data.total_pages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-4">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="text-xs text-ink-muted">
                Page {page} of {Math.min(data.total_pages, 500)}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= Math.min(data.total_pages, 500)}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      ) : !tmdbMissing ? (
        <EmptyState
          icon={Compass}
          title="No results found"
          description="Try searching for a different title, franchise, or adjusting your filters."
        />
      ) : null}
    </div>
  );
}
