import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, Film, Star, Trash2, Tv } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiError } from '@/lib/api';
import { WatchHistoryEntry } from '@/lib/types';
import { formatDate, formatRuntime, tmdbPoster } from '@/lib/utils';
import { Badge, Button, EmptyState, Select, Skeleton } from '@/components/ui/primitives';
import { RatingModal } from '@/components/content/RatingModal';

export function WatchedPage() {
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState<WatchHistoryEntry | null>(null);
  const queryClient = useQueryClient();

  const { data: entries = [], isLoading } = useQuery<WatchHistoryEntry[]>({
    queryKey: ['history', filter],
    queryFn: async () => {
      const { data } = await api.get('/history', {
        params: filter !== 'all' ? { mediaType: filter } : undefined,
      });
      return data.data.entries;
    },
  });

  const remove = async (id: string) => {
    try {
      await api.delete(`/history/${id}`);
      toast.success('History entry deleted');
      queryClient.invalidateQueries({ queryKey: ['history'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">Watched History</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Every completed movie, season, and episode with confirmed/estimated runtime tracking.
          </p>
        </div>
        <Select value={filter} onChange={(e) => setFilter(e.target.value)} className="w-44">
          <option value="all">All Activity</option>
          <option value="movie">Movies</option>
          <option value="tv_season">TV Seasons</option>
          <option value="tv_episode">TV Episodes</option>
        </Select>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="Nothing watched yet"
          description="Mark movies or episodes as watched to build your viewing diary and statistics."
        />
      ) : (
        <div className="space-y-2.5">
          {entries.map((entry) => (
            <div
              key={entry._id}
              className="flex flex-col gap-3 rounded-xl border border-border bg-bg-card p-3.5 sm:flex-row sm:items-center"
            >
              <div className="h-16 w-11 shrink-0 overflow-hidden rounded bg-bg-hover">
                {tmdbPoster(entry.posterPath, 'w185') ? (
                  <img
                    src={tmdbPoster(entry.posterPath, 'w185')!}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-ink-dim">
                    {entry.mediaType === 'movie' ? <Film className="h-4 w-4" /> : <Tv className="h-4 w-4" />}
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-display text-sm font-semibold text-ink">
                    {entry.title}
                  </p>
                  <Badge variant={entry.mediaType === 'movie' ? 'movie' : 'tv'}>
                    {entry.mediaType === 'movie'
                      ? 'Movie'
                      : entry.mediaType === 'tv_season'
                      ? `Season ${entry.seasonNumber}`
                      : `Episode`}
                  </Badge>
                  <Badge variant={entry.runtimeSource === 'confirmed' ? 'success' : 'default'}>
                    <Clock className="h-2.5 w-2.5" /> {formatRuntime(entry.runtime)}{' '}
                    {entry.runtimeSource === 'estimated' && '(est.)'}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-ink-dim">
                  Watched {formatDate(entry.watchedDate, 'MMM D, YYYY')}
                </p>
                {entry.review && (
                  <p className="mt-1.5 line-clamp-2 text-xs italic text-ink-muted">“{entry.review}”</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {entry.rating && (
                  <Badge variant="warning">
                    <Star className="h-3 w-3 fill-current" /> {entry.rating}/10
                  </Badge>
                )}
                <Button size="sm" variant="ghost" onClick={() => setEditing(entry)}>
                  Rate
                </Button>
                <Button size="icon" variant="ghost" onClick={() => remove(entry._id)}>
                  <Trash2 className="h-4 w-4 text-red-400" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <RatingModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.title || ''}
        initialRating={editing?.rating ?? null}
        initialReview={editing?.review || ''}
        onSave={async (rating, review) => {
          if (!editing) return;
          try {
            await api.patch(`/history/${editing._id}`, { rating, review });
            toast.success('Review updated');
            queryClient.invalidateQueries({ queryKey: ['history'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard'] });
          } catch (err) {
            toast.error(getApiError(err));
          }
        }}
      />
    </div>
  );
}
