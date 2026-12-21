import React, { useState, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  CheckCircle2,
  Clock,
  Film,
  Layers,
  ListVideo,
  Lock,
  RefreshCw,
  Star,
  Trash2,
  Tv,
  Unlock,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiError } from '@/lib/api';
import { WatchlistItem } from '@/lib/types';
import { formatDate, formatRuntime, tmdbPoster } from '@/lib/utils';
import { Button, Badge, Input, Select, Skeleton, EmptyState } from '@/components/ui/primitives';
import { RatingModal } from '@/components/content/RatingModal';

const STATUS_BADGE: Record<string, { label: string; variant: 'default' | 'success' | 'warning' | 'danger' | 'movie' | 'tv' }> = {
  scheduled: { label: 'Scheduled', variant: 'movie' },
  queued: { label: 'Queued', variant: 'default' },
  watching: { label: 'Watching', variant: 'tv' },
  watched: { label: 'Watched', variant: 'success' },
  missed: { label: 'Missed', variant: 'danger' },
  waiting_release: { label: 'Waiting Release', variant: 'warning' },
};

export function WatchlistPage() {
  const [searchParams] = useSearchParams();
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [groupFranchises, setGroupFranchises] = useState(true);
  const [ratingTarget, setRatingTarget] = useState<WatchlistItem | null>(null);
  const queryClient = useQueryClient();

  const { data: items = [], isLoading } = useQuery<WatchlistItem[]>({
    queryKey: ['watchlist'],
    queryFn: async () => {
      const { data } = await api.get('/watchlist');
      return data.data.items;
    },
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['watchlist'] });
    queryClient.invalidateQueries({ queryKey: ['schedule'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['history'] });
  };

  const regenerate = async () => {
    try {
      const { data } = await api.post('/schedule/reschedule');
      toast.success(data.data.message || 'Schedule regenerated');
      invalidateAll();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const updateItem = async (id: string, patch: Record<string, unknown>, msg?: string) => {
    try {
      await api.patch(`/watchlist/${id}`, patch);
      if (msg) toast.success(msg);
      invalidateAll();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const deleteItem = async (item: WatchlistItem) => {
    try {
      await api.delete(`/watchlist/${item._id}`);
      toast.success(`Removed "${item.title}"`);
      invalidateAll();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const moveWithinFranchise = async (franchiseKey: string, list: WatchlistItem[], index: number, dir: -1 | 1) => {
    const nextIdx = index + dir;
    if (nextIdx < 0 || nextIdx >= list.length) return;
    const copy = [...list];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    try {
      await api.post('/watchlist/reorder-franchise', {
        franchiseKey,
        orderedIds: copy.map((i) => i._id),
      });
      toast.success('Franchise order updated & rescheduled');
      invalidateAll();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (typeFilter !== 'all' && item.mediaType !== typeFilter) return false;
      if (search.trim() && !item.title.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [items, statusFilter, typeFilter, search]);

  const franchiseGroups = useMemo(() => {
    const map = new Map<string, { name: string; items: WatchlistItem[] }>();
    const standalone: WatchlistItem[] = [];
    for (const item of filtered) {
      if (groupFranchises && item.mediaType === 'movie' && item.franchiseKey) {
        const g = map.get(item.franchiseKey) || {
          name: item.franchiseName || item.franchiseKey,
          items: [],
        };
        g.items.push(item);
        map.set(item.franchiseKey, g);
      } else {
        standalone.push(item);
      }
    }
    const multiFranchises = Array.from(map.entries())
      .filter(([, g]) => {
        if (g.items.length > 1) return true;
        standalone.push(g.items[0]);
        return false;
      })
      .map(([key, g]) => ({
        key,
        name: g.name,
        items: g.items.sort((a, b) => (a.franchiseOrder ?? 999) - (b.franchiseOrder ?? 999)),
      }));
    return { multiFranchises, standalone };
  }, [filtered, groupFranchises]);

  const renderRow = (
    item: WatchlistItem,
    franchiseCtx?: { key: string; list: WatchlistItem[]; index: number }
  ) => {
    const poster = tmdbPoster(item.metadata.posterPath, 'w185');
    const st = STATUS_BADGE[item.status] || STATUS_BADGE.queued;
    return (
      <div
        key={item._id}
        className="flex flex-col gap-3 rounded-xl border border-border bg-bg-card p-3 transition-colors hover:border-border sm:flex-row sm:items-center"
      >
        <Link
          to={item.mediaType === 'movie' ? `/movie/${item.tmdbId}` : `/tv/${item.parentSeriesId || item.tmdbId}`}
          className="h-20 w-14 shrink-0 overflow-hidden rounded-lg bg-bg-hover"
        >
          {poster ? (
            <img src={poster} alt={item.title} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-ink-dim">
              {item.mediaType === 'movie' ? <Film className="h-5 w-5" /> : <Tv className="h-5 w-5" />}
            </div>
          )}
        </Link>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={item.mediaType === 'movie' ? `/movie/${item.tmdbId}` : `/tv/${item.parentSeriesId || item.tmdbId}`}
              className="truncate font-display text-sm font-semibold text-ink hover:text-accent"
            >
              {item.title}
            </Link>
            <Badge variant={st.variant}>{st.label}</Badge>
            <Badge variant={item.mediaType === 'movie' ? 'movie' : 'tv'}>
              {item.mediaType === 'movie' ? 'Movie' : `S${item.seasonNumber}`}
            </Badge>
            {item.priority === 'high' && <Badge variant="danger">High Priority</Badge>}
            {item.locked && (
              <Badge variant="locked">
                <Lock className="h-2.5 w-2.5" /> Locked
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3 text-accent" />
              {item.scheduledDate
                ? `${formatDate(item.scheduledDate, 'ddd, MMM D, YYYY')}${
                    item.mediaType === 'tv_season' && item.scheduledEndDate
                      ? ` – ${formatDate(item.scheduledEndDate, 'ddd, MMM D')}`
                      : ''
                  }`
                : 'Unscheduled'}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" /> {formatRuntime(item.metadata.runtime)}
            </span>
            {item.rating && (
              <span className="inline-flex items-center gap-1 text-amber-400">
                <Star className="h-3 w-3 fill-current" /> {item.rating}/10
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {franchiseCtx && (
            <div className="mr-1 flex items-center gap-0.5">
              <Button
                size="icon"
                variant="ghost"
                disabled={franchiseCtx.index === 0}
                onClick={() => moveWithinFranchise(franchiseCtx.key, franchiseCtx.list, franchiseCtx.index, -1)}
                title="Move earlier in franchise"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                disabled={franchiseCtx.index === franchiseCtx.list.length - 1}
                onClick={() => moveWithinFranchise(franchiseCtx.key, franchiseCtx.list, franchiseCtx.index, 1)}
                title="Move later in franchise"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}

          {item.status !== 'watched' && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => updateItem(item._id, { status: 'watched' }, `Completed "${item.title}"`)}
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              Watched
            </Button>
          )}
          <Button
            size="icon"
            variant="ghost"
            onClick={() => setRatingTarget(item)}
            title="Rate & Review"
          >
            <Star className="h-4 w-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            onClick={() =>
              updateItem(
                item._id,
                { locked: !item.locked },
                item.locked ? 'Item unlocked' : 'Item locked in place'
              )
            }
            title={item.locked ? 'Unlock item' : 'Lock date'}
          >
            {item.locked ? <Lock className="h-4 w-4 text-amber-400" /> : <Unlock className="h-4 w-4" />}
          </Button>
          <Button
            size="icon"
            variant="ghost"
            onClick={() => deleteItem(item)}
            title="Remove from watchlist"
          >
            <Trash2 className="h-4 w-4 text-red-400" />
          </Button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">My Watchlist</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {items.length} item(s) total • Franchise blocks remain strictly consecutive.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => setGroupFranchises((g) => !g)}>
            <Layers className="h-3.5 w-3.5" />
            {groupFranchises ? 'Franchise Grouping: On' : 'Franchise Grouping: Off'}
          </Button>
          <Button size="sm" onClick={regenerate}>
            <RefreshCw className="h-3.5 w-3.5" />
            Reschedule All
          </Button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-4">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by title..."
          className="md:col-span-2"
        />
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">All Statuses</option>
          <option value="scheduled">Scheduled</option>
          <option value="watching">Watching</option>
          <option value="missed">Missed</option>
          <option value="waiting_release">Waiting Release</option>
          <option value="watched">Watched</option>
        </Select>
        <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="all">Movies &amp; TV</option>
          <option value="movie">Movies Only</option>
          <option value="tv_season">TV Seasons Only</option>
        </Select>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={ListVideo}
          title="Your watchlist is empty"
          description="Discover movies, franchises, and TV shows to let WATCHFLOW build your smart schedule."
          action={
            <Link to="/discover">
              <Button>Explore Discover</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {franchiseGroups.multiFranchises.map((fg) => (
            <div key={fg.key} className="space-y-2.5 rounded-2xl border border-warm/20 bg-warm/[0.03] p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-warm" />
                  <h2 className="font-display text-sm font-bold text-warm">
                    {fg.name} — Atomic Sequence ({fg.items.length} movies)
                  </h2>
                </div>
                <span className="text-[11px] text-ink-dim">Reorder with arrows</span>
              </div>
              <div className="space-y-2">
                {fg.items.map((item, idx) =>
                  renderRow(item, { key: fg.key, list: fg.items, index: idx })
                )}
              </div>
            </div>
          ))}

          {franchiseGroups.standalone.length > 0 && (
            <div className="space-y-2.5">
              {franchiseGroups.multiFranchises.length > 0 && (
                <h2 className="font-display text-sm font-semibold text-ink-muted">
                  Individual Movies &amp; TV Seasons
                </h2>
              )}
              {franchiseGroups.standalone.map((item) => renderRow(item))}
            </div>
          )}
        </div>
      )}

      <RatingModal
        open={Boolean(ratingTarget)}
        onClose={() => setRatingTarget(null)}
        title={ratingTarget?.title || ''}
        initialRating={ratingTarget?.rating ?? null}
        initialReview={ratingTarget?.review || ''}
        onSave={async (rating, review) => {
          if (!ratingTarget) return;
          await updateItem(ratingTarget._id, { rating, review, rescheduleAfter: false }, 'Rating saved');
        }}
      />
    </div>
  );
}
