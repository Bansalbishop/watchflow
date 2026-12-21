import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Heart,
  Play,
  Plus,
  Star,
  Tv,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiError } from '@/lib/api';
import { FavouriteItem, TmdbVideo, WatchlistItem } from '@/lib/types';
import { formatDate, formatRuntime, tmdbBackdrop, tmdbPoster } from '@/lib/utils';
import { Button, Badge, Skeleton, EmptyState } from '@/components/ui/primitives';
import { AddToWatchlistDialog } from '@/components/content/AddToWatchlistDialog';
import { useUIStore } from '@/store/useUIStore';

interface TvDetailResponse {
  id: number;
  name: string;
  tagline?: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  first_air_date: string | null;
  vote_average: number;
  number_of_seasons: number;
  number_of_episodes: number;
  genres: Array<{ id: number; name: string }>;
  created_by?: Array<{ id: number; name: string }>;
  seasons: Array<{
    id: number;
    season_number: number;
    name: string;
    overview: string;
    air_date: string | null;
    episode_count: number;
    poster_path: string | null;
  }>;
  best_trailer?: TmdbVideo | null;
  trailers?: TmdbVideo[];
}

interface SeasonDetail {
  season_number: number;
  name: string;
  episodes: Array<{
    id: number;
    episode_number: number;
    name: string;
    overview: string;
    runtime: number | null;
    air_date: string | null;
  }>;
}

export function TvDetailPage() {
  const { id } = useParams();
  const tvId = Number(id);
  const [addOpen, setAddOpen] = useState(false);
  const [expandedSeason, setExpandedSeason] = useState<number>(1);
  const openTrailer = useUIStore((s) => s.openTrailer);
  const queryClient = useQueryClient();

  const { data: show, isLoading, error } = useQuery<TvDetailResponse>({
    queryKey: ['tmdb-tv', tvId],
    queryFn: async () => {
      const { data } = await api.get(`/tmdb/tv/${tvId}`);
      return data.data;
    },
    enabled: Boolean(tvId),
  });

  const { data: seasonDetail } = useQuery<SeasonDetail>({
    queryKey: ['tmdb-season', tvId, expandedSeason],
    queryFn: async () => {
      const { data } = await api.get(`/tmdb/tv/${tvId}/season/${expandedSeason}`);
      return data.data;
    },
    enabled: Boolean(tvId && expandedSeason >= 1),
  });

  const { data: epProgress = [] } = useQuery<Array<{ episodeNumber: number; watched: boolean }>>({
    queryKey: ['episodes', tvId, expandedSeason],
    queryFn: async () => {
      const { data } = await api.get(`/history/episodes/${tvId}/${expandedSeason}`);
      return data.data.episodes || [];
    },
    enabled: Boolean(tvId && expandedSeason >= 1),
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
        <Skeleton className="h-[360px] w-full rounded-2xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    );
  }

  if (error || !show) {
    return (
      <EmptyState
        icon={Tv}
        title="TV show not found"
        description={getApiError(error, 'Unable to load TV show details from TMDB.')}
        action={
          <Link to="/discover">
            <Button variant="secondary">Back to Discover</Button>
          </Link>
        }
      />
    );
  }

  const regularSeasons = (show.seasons || []).filter((s) => s.season_number >= 1);
  const existingFav = favourites.find((f) => f.mediaType === 'tv' && f.tmdbId === show.id);
  const trackedSeasons = watchlist.filter(
    (w) => w.mediaType === 'tv_season' && w.parentSeriesId === show.id
  );
  const watchedEpSet = new Set(epProgress.filter((e) => e.watched).map((e) => e.episodeNumber));

  const toggleEpisode = async (ep: SeasonDetail['episodes'][number]) => {
    const nextWatched = !watchedEpSet.has(ep.episode_number);
    try {
      const { data } = await api.post('/history/episode', {
        parentSeriesId: show.id,
        seasonNumber: expandedSeason,
        episodeNumber: ep.episode_number,
        episodeName: ep.name,
        runtime: ep.runtime || 45,
        runtimeSource: ep.runtime ? 'confirmed' : 'estimated',
        watched: nextWatched,
        seriesTitle: show.name,
        posterPath: show.poster_path,
        genres: show.genres.map((g) => g.name),
      });
      if (data.data.seasonCompleted) {
        toast.success(`Season ${expandedSeason} completed! Next season unlocked.`);
      }
      queryClient.invalidateQueries({ queryKey: ['episodes', tvId, expandedSeason] });
      queryClient.invalidateQueries({ queryKey: ['watchlist'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['history'] });
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const toggleFavourite = async () => {
    try {
      if (existingFav) {
        await api.delete(`/favourites/${existingFav._id}`);
        toast.success('Removed from favourites');
      } else {
        await api.post('/favourites', {
          tmdbId: show.id,
          mediaType: 'tv',
          title: show.name,
          metadata: {
            posterPath: show.poster_path,
            backdropPath: show.backdrop_path,
            overview: show.overview,
            releaseDate: show.first_air_date,
            genres: show.genres.map((g) => g.name),
            voteAverage: show.vote_average,
          },
        });
        toast.success('Added to favourites');
      }
      queryClient.invalidateQueries({ queryKey: ['favourites'] });
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  return (
    <div className="space-y-8">
      <Link
        to="/discover"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Discover
      </Link>

      {/* Hero */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-bg-elevated">
        {tmdbBackdrop(show.backdrop_path, 'w1280') && (
          <img
            src={tmdbBackdrop(show.backdrop_path, 'w1280')!}
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-bg-elevated via-bg-elevated/80 to-bg-elevated/40" />
        <div className="relative flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-end lg:gap-8">
          <button
            onClick={() =>
              show.best_trailer &&
              openTrailer(show.name, show.best_trailer.key, show.trailers || [show.best_trailer])
            }
            className="group relative w-44 shrink-0 overflow-hidden rounded-xl border border-border bg-bg-card poster-shadow sm:w-52"
          >
            {tmdbPoster(show.poster_path, 'w500') && (
              <img
                src={tmdbPoster(show.poster_path, 'w500')!}
                alt={show.name}
                className="aspect-[2/3] w-full object-cover"
              />
            )}
            {show.best_trailer && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-white shadow-lg">
                  <Play className="ml-0.5 h-5 w-5 fill-current" />
                </div>
              </div>
            )}
          </button>
          <div className="flex-1 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="tv">TV Series • Weekend Block (Fri–Sun)</Badge>
              {show.vote_average > 0 && (
                <Badge>
                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                  {show.vote_average.toFixed(1)}
                </Badge>
              )}
              <Badge>
                {show.number_of_seasons} Seasons • {show.number_of_episodes} Episodes
              </Badge>
            </div>
            <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">{show.name}</h1>
            <div className="flex flex-wrap items-center gap-4 text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" /> First aired {formatDate(show.first_air_date)}
              </span>
              {show.created_by && show.created_by.length > 0 && (
                <span>
                  Created by <strong className="text-ink">{show.created_by.map((c) => c.name).join(', ')}</strong>
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {show.genres.map((g) => (
                <Badge key={g.id}>{g.name}</Badge>
              ))}
            </div>
            <p className="max-w-3xl text-sm leading-relaxed text-ink/90">{show.overview}</p>
            <div className="flex flex-wrap gap-2.5 pt-2">
              <Button onClick={() => setAddOpen(true)}>
                <Plus className="h-4 w-4" />
                {trackedSeasons.length > 0 ? 'Add More Seasons' : 'Add Series / Seasons'}
              </Button>
              {show.best_trailer && (
                <Button
                  variant="warm"
                  onClick={() =>
                    openTrailer(
                      show.name,
                      show.best_trailer!.key,
                      show.trailers || [show.best_trailer!]
                    )
                  }
                >
                  <Play className="h-4 w-4 fill-current" /> Watch Trailer
                </Button>
              )}
              <Button variant="outline" onClick={toggleFavourite}>
                <Heart className={`h-4 w-4 ${existingFav ? 'fill-accent text-accent' : ''}`} />
                {existingFav ? 'Favourited' : 'Favourite'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Seasons Tabs & Episode Tracker */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-ink">Seasons &amp; Episodes</h2>
        <div className="flex flex-wrap gap-2">
          {regularSeasons.map((s) => {
            const tracked = trackedSeasons.find((t) => t.seasonNumber === s.season_number);
            return (
              <button
                key={s.season_number}
                onClick={() => setExpandedSeason(s.season_number)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
                  expandedSeason === s.season_number
                    ? 'border-accent bg-accent/15 text-white'
                    : 'border-border bg-bg-card text-ink-muted hover:text-ink'
                }`}
              >
                <span>Season {s.season_number}</span>
                {tracked?.status === 'watched' && (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                )}
              </button>
            );
          })}
        </div>

        <div className="space-y-2 rounded-2xl border border-border bg-bg-card p-4">
          {seasonDetail?.episodes?.map((ep) => {
            const watched = watchedEpSet.has(ep.episode_number);
            return (
              <div
                key={ep.id}
                className="flex items-start gap-3 rounded-xl border border-border/60 bg-bg-elevated p-3 transition-colors hover:border-border"
              >
                <button
                  onClick={() => toggleEpisode(ep)}
                  className="mt-0.5 shrink-0 text-ink-muted hover:text-accent"
                  title={watched ? 'Mark unwatched' : 'Mark watched'}
                >
                  {watched ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  ) : (
                    <Circle className="h-5 w-5" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-accent">E{ep.episode_number}</span>
                    <p className={`text-sm font-semibold ${watched ? 'text-ink-muted line-through' : 'text-ink'}`}>
                      {ep.name}
                    </p>
                    <span className="text-[11px] text-ink-dim">
                      {formatRuntime(ep.runtime || 45)} {!ep.runtime && '(est.)'}
                    </span>
                    {ep.air_date && (
                      <span className="text-[11px] text-ink-dim">{formatDate(ep.air_date)}</span>
                    )}
                  </div>
                  {ep.overview && (
                    <p className="mt-1 line-clamp-2 text-xs text-ink-muted">{ep.overview}</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <AddToWatchlistDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        tmdbId={show.id}
        mediaType="tv"
        title={show.name}
        releaseDate={show.first_air_date}
        availableSeasons={regularSeasons}
      />
    </div>
  );
}
