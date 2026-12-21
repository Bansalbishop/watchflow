import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Calendar, CheckCircle2, Dices, Film, Heart, RefreshCw, Tv, Star } from 'lucide-react';
import { toast } from 'sonner';
import { Modal, Button, Badge, Skeleton } from '@/components/ui/primitives';
import { useUIStore } from '@/store/useUIStore';
import { api, getApiError } from '@/lib/api';
import { WatchlistItem } from '@/lib/types';
import { formatDate, formatRuntime, tmdbPoster } from '@/lib/utils';

type FilterType = 'any' | 'movie' | 'tv_season' | 'favourites';

export function SurpriseMeModal() {
  const { surpriseOpen, setSurpriseOpen } = useUIStore();
  const [filter, setFilter] = useState<FilterType>('any');
  const [loading, setLoading] = useState(false);
  const [pick, setPick] = useState<WatchlistItem | null>(null);
  const [emptyMsg, setEmptyMsg] = useState<string | null>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const roll = async (selectedFilter: FilterType = filter) => {
    setLoading(true);
    setEmptyMsg(null);
    try {
      const { data } = await api.get('/watchlist/surprise', {
        params: { filter: selectedFilter },
      });
      if (data.data.item) {
        setPick(data.data.item);
      } else {
        setPick(null);
        setEmptyMsg(data.data.message || 'No eligible unwatched items found.');
      }
    } catch (err) {
      toast.error(getApiError(err, 'Could not pick a recommendation'));
    } finally {
      setLoading(false);
    }
  };

  const handleFilterClick = (next: FilterType) => {
    setFilter(next);
    roll(next);
  };

  const markWatched = async () => {
    if (!pick) return;
    try {
      await api.patch(`/watchlist/${pick._id}`, { status: 'watched' });
      toast.success(`Marked "${pick.title}" as watched!`);
      queryClient.invalidateQueries({ queryKey: ['watchlist'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['schedule'] });
      setSurpriseOpen(false);
      setPick(null);
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const watchNowDetails = () => {
    if (!pick) return;
    setSurpriseOpen(false);
    if (pick.mediaType === 'movie') navigate(`/movie/${pick.tmdbId}`);
    else navigate(`/tv/${pick.parentSeriesId || pick.tmdbId}`);
  };

  return (
    <Modal
      open={surpriseOpen}
      onClose={() => setSurpriseOpen(false)}
      title="Surprise Me"
      description="Let WATCHFLOW pick your next watch from eligible items in your library."
      maxWidth="max-w-2xl"
    >
      <div className="mb-5 flex flex-wrap gap-2">
        {[
          { key: 'any', label: 'Anything', icon: Dices },
          { key: 'movie', label: 'Movies Only', icon: Film },
          { key: 'tv_season', label: 'TV Series', icon: Tv },
          { key: 'favourites', label: 'Favourites', icon: Heart },
        ].map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => handleFilterClick(key as FilterType)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              filter === key
                ? 'border-accent bg-accent/15 text-white'
                : 'border-border bg-bg-card text-ink-muted hover:text-ink'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex gap-5">
          <Skeleton className="h-56 w-36 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-3 py-2">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-9 w-48" />
          </div>
        </div>
      ) : pick ? (
        <div className="flex flex-col gap-5 sm:flex-row">
          <div className="w-36 shrink-0 overflow-hidden rounded-xl border border-border bg-bg-card poster-shadow">
            {tmdbPoster(pick.metadata.posterPath, 'w342') ? (
              <img
                src={tmdbPoster(pick.metadata.posterPath, 'w342')!}
                alt={pick.title}
                className="aspect-[2/3] w-full object-cover"
              />
            ) : (
              <div className="flex aspect-[2/3] items-center justify-center text-ink-dim">
                {pick.mediaType === 'movie' ? <Film className="h-8 w-8" /> : <Tv className="h-8 w-8" />}
              </div>
            )}
          </div>
          <div className="flex flex-1 flex-col">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={pick.mediaType === 'movie' ? 'movie' : 'tv'}>
                {pick.mediaType === 'movie' ? 'Movie' : `Season ${pick.seasonNumber}`}
              </Badge>
              {pick.metadata.voteAverage > 0 && (
                <Badge>
                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                  {pick.metadata.voteAverage.toFixed(1)}
                </Badge>
              )}
              <Badge>{formatRuntime(pick.metadata.runtime)}</Badge>
            </div>
            <h3 className="mt-2 font-display text-xl font-bold text-ink">{pick.title}</h3>
            {pick.scheduledDate && (
              <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-ink-muted">
                <Calendar className="h-3.5 w-3.5 text-accent" />
                Scheduled: {formatDate(pick.scheduledDate)}
                {pick.mediaType === 'tv_season' && pick.scheduledEndDate
                  ? ` – ${formatDate(pick.scheduledEndDate, 'MMM D')}`
                  : ''}
              </p>
            )}
            <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-ink-muted">
              {pick.metadata.overview || 'Ready to watch whenever you are.'}
            </p>
            <div className="mt-auto flex flex-wrap gap-2 pt-5">
              <Button onClick={watchNowDetails}>Open Details</Button>
              <Button variant="secondary" onClick={markWatched}>
                <CheckCircle2 className="h-4 w-4" />
                Mark Watched
              </Button>
              <Button variant="ghost" onClick={() => roll()}>
                <RefreshCw className="h-4 w-4" />
                Pick Again
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-12 text-center">
          <Dices className="mb-3 h-8 w-8 text-accent" />
          <p className="text-sm font-medium text-ink">
            {emptyMsg || 'Ready to discover tonight’s pick?'}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Completed and unreleased titles are automatically excluded.
          </p>
          <Button className="mt-4" onClick={() => roll()}>
            <Dices className="h-4 w-4" />
            Spin Recommendation
          </Button>
        </div>
      )}
    </Modal>
  );
}
