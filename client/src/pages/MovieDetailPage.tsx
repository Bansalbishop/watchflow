import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  Clock,
  Film,
  Heart,
  Layers,
  Play,
  Plus,
  Star,
  Check,
  ArrowLeft,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiError } from '@/lib/api';
import { FavouriteItem, TmdbVideo, WatchlistItem } from '@/lib/types';
import { formatDate, formatRuntime, formatYear, tmdbBackdrop, tmdbPoster } from '@/lib/utils';
import { Button, Badge, Skeleton, EmptyState } from '@/components/ui/primitives';
import { AddToWatchlistDialog } from '@/components/content/AddToWatchlistDialog';
import { useUIStore } from '@/store/useUIStore';

interface MovieDetailResponse {
  id: number;
  title: string;
  tagline?: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string | null;
  runtime: number;
  vote_average: number;
  genres: Array<{ id: number; name: string }>;
  production_companies?: Array<{ id: number; name: string }>;
  credits?: {
    cast?: Array<{ id: number; name: string; character: string; profile_path: string | null }>;
    crew?: Array<{ id: number; name: string; job: string }>;
  };
  best_trailer?: TmdbVideo | null;
  trailers?: TmdbVideo[];
  collection_parts?: Array<{
    id: number;
    title: string;
    poster_path: string | null;
    release_date: string | null;
  }>;
  recommendations?: {
    results?: Array<{ id: number; title: string; poster_path: string | null; release_date?: string }>;
  };
  franchise?: { franchiseKey: string | null; franchiseName: string | null; franchiseOrder: number | null };
}

export function MovieDetailPage() {
  const { id } = useParams();
  const movieId = Number(id);
  const [addOpen, setAddOpen] = useState(false);
  const openTrailer = useUIStore((s) => s.openTrailer);
  const queryClient = useQueryClient();

  const { data: movie, isLoading, error } = useQuery<MovieDetailResponse>({
    queryKey: ['tmdb-movie', movieId],
    queryFn: async () => {
      const { data } = await api.get(`/tmdb/movie/${movieId}`);
      return data.data;
    },
    enabled: Boolean(movieId),
  });

  const { data: watchlist = [] } = useQuery<WatchlistItem[]>({
    queryKey: ['watchlist'],
    queryFn: async () => {
      const { data } = await api.get('/watchlist');
      return data.data.items;
    },
  });

  const { data: favourites = [] } = useQuery<FavouriteItem[]>({
    queryKey: ['favourites'],
    queryFn: async () => {
      const { data } = await api.get('/favourites');
      return data.data.favourites;
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-[380px] w-full rounded-2xl" />
        <Skeleton className="h-6 w-1/3" />
        <Skeleton className="h-24 w-2/3" />
      </div>
    );
  }

  if (error || !movie) {
    return (
      <EmptyState
        icon={Film}
        title="Movie not found"
        description={getApiError(error, 'Unable to load movie details from TMDB.')}
        action={
          <Link to="/discover">
            <Button variant="secondary">Back to Discover</Button>
          </Link>
        }
      />
    );
  }

  const inWatchlist = watchlist.find((w) => w.mediaType === 'movie' && w.tmdbId === movie.id);
  const existingFav = favourites.find((f) => f.mediaType === 'movie' && f.tmdbId === movie.id);
  const backdrop = tmdbBackdrop(movie.backdrop_path, 'w1280');
  const poster = tmdbPoster(movie.poster_path, 'w500');
  const directors = (movie.credits?.crew || []).filter((c) => c.job === 'Director');
  const cast = (movie.credits?.cast || []).slice(0, 10);

  const toggleFavourite = async () => {
    try {
      if (existingFav) {
        await api.delete(`/favourites/${existingFav._id}`);
        toast.success('Removed from favourites');
      } else {
        await api.post('/favourites', {
          tmdbId: movie.id,
          mediaType: 'movie',
          title: movie.title,
          metadata: {
            posterPath: movie.poster_path,
            backdropPath: movie.backdrop_path,
            overview: movie.overview,
            releaseDate: movie.release_date,
            genres: movie.genres.map((g) => g.name),
            voteAverage: movie.vote_average,
            runtime: movie.runtime,
          },
        });
        toast.success('Added to favourites');
      }
      queryClient.invalidateQueries({ queryKey: ['favourites'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  return (
    <div className="space-y-10">
      <Link
        to="/discover"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Discover
      </Link>

      {/* Hero Backdrop */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-bg-elevated">
        {backdrop && (
          <img
            src={backdrop}
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-bg-elevated via-bg-elevated/80 to-bg-elevated/40" />

        <div className="relative flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-end lg:gap-8">
          <button
            onClick={() =>
              movie.best_trailer &&
              openTrailer(movie.title, movie.best_trailer.key, movie.trailers || [movie.best_trailer])
            }
            className="group relative w-44 shrink-0 overflow-hidden rounded-xl border border-border bg-bg-card poster-shadow sm:w-52"
          >
            {poster ? (
              <img src={poster} alt={movie.title} className="aspect-[2/3] w-full object-cover" />
            ) : (
              <div className="flex aspect-[2/3] items-center justify-center text-ink-dim">
                <Film className="h-10 w-10" />
              </div>
            )}
            {movie.best_trailer && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-white shadow-lg">
                  <Play className="ml-0.5 h-5 w-5 fill-current" />
                </div>
              </div>
            )}
          </button>

          <div className="flex-1 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="movie">Movie</Badge>
              {movie.franchise?.franchiseName && (
                <Badge variant="warning">
                  <Layers className="h-3 w-3" /> {movie.franchise.franchiseName}
                </Badge>
              )}
              {movie.vote_average > 0 && (
                <Badge>
                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                  {movie.vote_average.toFixed(1)}
                </Badge>
              )}
            </div>

            <div>
              <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">
                {movie.title}
              </h1>
              {movie.tagline && <p className="mt-1 text-sm italic text-ink-muted">{movie.tagline}</p>}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" /> {formatDate(movie.release_date)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" /> {formatRuntime(movie.runtime)}
              </span>
              {directors.length > 0 && (
                <span>
                  Directed by <strong className="text-ink">{directors.map((d) => d.name).join(', ')}</strong>
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {movie.genres.map((g) => (
                <Badge key={g.id}>{g.name}</Badge>
              ))}
            </div>

            <p className="max-w-3xl text-sm leading-relaxed text-ink/90">{movie.overview}</p>

            <div className="flex flex-wrap gap-2.5 pt-2">
              {inWatchlist ? (
                <Link to="/watchlist">
                  <Button variant="secondary">
                    <Check className="h-4 w-4 text-emerald-400" />
                    In Watchlist ({inWatchlist.status.replace('_', ' ')})
                  </Button>
                </Link>
              ) : (
                <Button onClick={() => setAddOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Add to Watchlist
                </Button>
              )}
              {movie.best_trailer && (
                <Button
                  variant="warm"
                  onClick={() =>
                    openTrailer(
                      movie.title,
                      movie.best_trailer!.key,
                      movie.trailers || [movie.best_trailer!]
                    )
                  }
                >
                  <Play className="h-4 w-4 fill-current" />
                  Watch Trailer
                </Button>
              )}
              <Button variant="outline" onClick={toggleFavourite}>
                <Heart
                  className={`h-4 w-4 ${existingFav ? 'fill-accent text-accent' : ''}`}
                />
                {existingFav ? 'Favourited' : 'Favourite'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Franchise / Collection */}
      {movie.collection_parts && movie.collection_parts.length > 1 && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-accent" />
            <h2 className="font-display text-xl font-bold text-ink">
              {movie.franchise?.franchiseName || 'Franchise Collection'}
            </h2>
          </div>
          <p className="text-xs text-ink-muted">
            Selected movies from this franchise are automatically scheduled together as one atomic
            consecutive sequence.
          </p>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 md:grid-cols-6">
            {movie.collection_parts.map((part, idx) => (
              <Link
                key={part.id}
                to={`/movie/${part.id}`}
                className={`group overflow-hidden rounded-xl border bg-bg-card transition-colors hover:bg-bg-elevated ${
                  part.id === movie.id ? 'border-accent' : 'border-border'
                }`}
              >
                <div className="relative aspect-[2/3] bg-bg-hover">
                  {tmdbPoster(part.poster_path, 'w342') ? (
                    <img
                      src={tmdbPoster(part.poster_path, 'w342')!}
                      alt={part.title}
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                  <span className="absolute left-2 top-2 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-warm">
                    #{idx + 1}
                  </span>
                </div>
                <div className="p-2.5">
                  <p className="truncate text-xs font-semibold text-ink">{part.title}</p>
                  <p className="text-[11px] text-ink-dim">{formatYear(part.release_date)}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Cast */}
      {cast.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-ink">Top Cast</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {cast.map((person) => (
              <div
                key={person.id}
                className="flex items-center gap-3 rounded-xl border border-border bg-bg-card p-2.5"
              >
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-bg-hover">
                  {person.profile_path && (
                    <img
                      src={tmdbPoster(person.profile_path, 'w185')!}
                      alt={person.name}
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-ink">{person.name}</p>
                  <p className="truncate text-[11px] text-ink-dim">{person.character}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Related Movies */}
      {movie.recommendations?.results && movie.recommendations.results.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-ink">Recommended Next</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 md:grid-cols-6">
            {movie.recommendations.results.slice(0, 6).map((rec) => (
              <Link
                key={rec.id}
                to={`/movie/${rec.id}`}
                className="overflow-hidden rounded-xl border border-border bg-bg-card transition-transform hover:-translate-y-0.5"
              >
                <div className="aspect-[2/3] bg-bg-hover">
                  {tmdbPoster(rec.poster_path, 'w342') && (
                    <img
                      src={tmdbPoster(rec.poster_path, 'w342')!}
                      alt={rec.title}
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <p className="truncate p-2.5 text-xs font-semibold text-ink">{rec.title}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <AddToWatchlistDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        tmdbId={movie.id}
        mediaType="movie"
        title={movie.title}
        releaseDate={movie.release_date}
        franchiseName={movie.franchise?.franchiseName}
      />
    </div>
  );
}
