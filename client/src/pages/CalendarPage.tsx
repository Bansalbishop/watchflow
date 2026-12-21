import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Lock,
  RefreshCw,
  Trash2,
  Tv,
  Unlock,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiError } from '@/lib/api';
import { WatchlistItem } from '@/lib/types';
import { formatDate, formatRuntime, tmdbPoster } from '@/lib/utils';
import { Button, Badge, Modal, Skeleton, EmptyState } from '@/components/ui/primitives';

type CalendarView = 'month' | 'week' | 'timeline' | 'upcoming';

export function CalendarPage() {
  const [view, setView] = useState<CalendarView>('month');
  const [cursor, setCursor] = useState(() => dayjs());
  const [selectedItem, setSelectedItem] = useState<WatchlistItem | null>(null);
  const [draggedItem, setDraggedItem] = useState<WatchlistItem | null>(null);
  const [dropTargetDate, setDropTargetDate] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['schedule'],
    queryFn: async () => {
      const { data } = await api.get('/schedule');
      return data.data as { today: string; scheduledItems: WatchlistItem[] };
    },
  });

  const today = data?.today || dayjs().format('YYYY-MM-DD');
  const items = data?.scheduledItems || [];

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['schedule'] });
    queryClient.invalidateQueries({ queryKey: ['watchlist'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  // Build map from YYYY-MM-DD -> items scheduled on that day
  const itemsByDate = useMemo(() => {
    const map = new Map<string, WatchlistItem[]>();
    for (const item of items) {
      if (!item.scheduledDate) continue;
      if (item.mediaType === 'movie') {
        const list = map.get(item.scheduledDate) || [];
        list.push(item);
        map.set(item.scheduledDate, list);
      } else {
        const start = dayjs(item.scheduledDate);
        for (let offset = 0; offset < 3; offset++) {
          const dStr = start.add(offset, 'day').format('YYYY-MM-DD');
          const list = map.get(dStr) || [];
          list.push(item);
          map.set(dStr, list);
        }
      }
    }
    return map;
  }, [items]);

  const handleDropOnDate = async (dateStr: string) => {
    setDropTargetDate(null);
    if (!draggedItem) return;
    try {
      await api.patch(`/schedule/${draggedItem._id}`, {
        itemId: draggedItem._id,
        date: dateStr,
        locked: true,
      });
      toast.success(`Moved "${draggedItem.title}" to ${formatDate(dateStr)} (locked)`);
      invalidateAll();
    } catch (err) {
      toast.error(getApiError(err, 'Could not move item to that date'));
    } finally {
      setDraggedItem(null);
    }
  };

  const handleAction = async (item: WatchlistItem, patch: Record<string, unknown>, msg: string) => {
    try {
      await api.patch(`/watchlist/${item._id}`, patch);
      toast.success(msg);
      invalidateAll();
      setSelectedItem(null);
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const handleReschedule = async () => {
    try {
      const { data } = await api.post('/schedule/reschedule');
      toast.success(data.data.message || 'Schedule recalculated');
      invalidateAll();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  // Month grid starting Monday
  const monthDays = useMemo(() => {
    const startOfMonth = cursor.startOf('month');
    const offset = (startOfMonth.day() + 6) % 7; // Mon=0..Sun=6
    const start = startOfMonth.subtract(offset, 'day');
    return Array.from({ length: 42 }, (_, i) => start.add(i, 'day'));
  }, [cursor]);

  // Week grid starting Monday
  const weekDays = useMemo(() => {
    const offset = (cursor.day() + 6) % 7;
    const start = cursor.subtract(offset, 'day');
    return Array.from({ length: 7 }, (_, i) => start.add(i, 'day'));
  }, [cursor]);

  const upcomingItems = useMemo(() => {
    return [...items]
      .filter((i) => i.scheduledDate)
      .sort((a, b) => (a.scheduledDate || '').localeCompare(b.scheduledDate || ''));
  }, [items]);

  const renderChip = (item: WatchlistItem, dateStr: string, compact = false) => {
    const isTv = item.mediaType === 'tv_season';
    const isMissed = item.status === 'missed';
    const isWaiting = item.status === 'waiting_release';
    const isContinuation = isTv && item.scheduledDate !== dateStr;

    return (
      <div
        key={`${item._id}-${dateStr}`}
        draggable
        onDragStart={() => setDraggedItem(item)}
        onClick={(e) => {
          e.stopPropagation();
          setSelectedItem(item);
        }}
        className={`group cursor-pointer rounded-lg border px-2 py-1.5 text-[11px] transition-all hover:brightness-110 ${
          isMissed
            ? 'border-red-500/60 bg-red-500/20 text-red-100'
            : isWaiting
            ? 'border-amber-500/40 bg-amber-500/15 text-amber-100'
            : isTv
            ? 'border-accent/40 bg-accent/15 text-red-100'
            : 'border-warm/25 bg-warm/10 text-warm'
        }`}
      >
        <div className="flex items-center gap-1 truncate font-medium">
          {item.locked && <Lock className="h-2.5 w-2.5 shrink-0 opacity-80" />}
          {isTv ? <Tv className="h-2.5 w-2.5 shrink-0" /> : <Film className="h-2.5 w-2.5 shrink-0" />}
          <span className="truncate">{item.title}</span>
        </div>
        {!compact && (
          <p className="mt-0.5 truncate text-[10px] opacity-75">
            {isContinuation
              ? 'Weekend block'
              : item.franchiseName
              ? item.franchiseName
              : isWaiting
              ? `Releases ${item.metadata.releaseDate}`
              : isMissed
              ? 'Missed • Click to reschedule'
              : formatRuntime(item.metadata.runtime)}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">Smart Calendar</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Drag &amp; drop to reschedule. Movies stay Mon–Thu • TV seasons span Fri–Sun.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-border bg-bg-elevated p-1">
            {(['month', 'week', 'timeline', 'upcoming'] as CalendarView[]).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                  view === v ? 'bg-accent text-white' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
          <Button size="sm" variant="secondary" onClick={handleReschedule}>
            <RefreshCw className="h-3.5 w-3.5" />
            Auto-Reschedule
          </Button>
        </div>
      </div>

      {/* Legend & Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-bg-elevated px-4 py-3">
        <div className="flex items-center gap-2">
          <Button
            size="icon"
            variant="ghost"
            onClick={() => setCursor((c) => c.subtract(1, view === 'week' ? 'week' : 'month'))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[140px] text-center font-display text-sm font-semibold text-ink">
            {view === 'week'
              ? `${weekDays[0].format('MMM D')} – ${weekDays[6].format('MMM D, YYYY')}`
              : cursor.format('MMMM YYYY')}
          </span>
          <Button
            size="icon"
            variant="ghost"
            onClick={() => setCursor((c) => c.add(1, view === 'week' ? 'week' : 'month'))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setCursor(dayjs())}>
            Today
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-warm/70" /> Movie (Mon–Thu)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-accent" /> TV Season (Fri–Sun)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> Waiting Release
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-red-500" /> Missed
          </span>
        </div>
      </div>

      {isLoading ? (
        <Skeleton className="h-[520px] w-full rounded-2xl" />
      ) : view === 'month' ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-bg-elevated">
          <div className="grid grid-cols-7 border-b border-border bg-bg-card text-center text-[11px] font-semibold uppercase tracking-wider text-ink-dim">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => (
              <div key={d} className={`py-2.5 ${i >= 4 ? 'text-red-400/90' : 'text-warm/80'}`}>
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {monthDays.map((day) => {
              const dateStr = day.format('YYYY-MM-DD');
              const inMonth = day.month() === cursor.month();
              const isToday = dateStr === today;
              const isWknd = day.day() === 5 || day.day() === 6 || day.day() === 0;
              const dayItems = itemsByDate.get(dateStr) || [];

              return (
                <div
                  key={dateStr}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropTargetDate(dateStr);
                  }}
                  onDragLeave={() => setDropTargetDate(null)}
                  onDrop={() => handleDropOnDate(dateStr)}
                  className={`min-h-[110px] border-b border-r border-border/70 p-2 transition-colors ${
                    !inMonth ? 'opacity-40' : ''
                  } ${isWknd ? 'bg-accent/[0.03]' : 'bg-bg-elevated'} ${
                    dropTargetDate === dateStr ? 'ring-2 ring-inset ring-accent bg-accent/10' : ''
                  }`}
                >
                  <div className="mb-1.5 flex items-center justify-between">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium ${
                        isToday ? 'bg-accent text-white' : 'text-ink-muted'
                      }`}
                    >
                      {day.date()}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {dayItems.map((it) => renderChip(it, dateStr, true))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : view === 'week' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
          {weekDays.map((day) => {
            const dateStr = day.format('YYYY-MM-DD');
            const isToday = dateStr === today;
            const isWknd = day.day() === 5 || day.day() === 6 || day.day() === 0;
            const dayItems = itemsByDate.get(dateStr) || [];

            return (
              <div
                key={dateStr}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropTargetDate(dateStr);
                }}
                onDragLeave={() => setDropTargetDate(null)}
                onDrop={() => handleDropOnDate(dateStr)}
                className={`min-h-[260px] rounded-2xl border p-3 transition-colors ${
                  isWknd ? 'border-accent/25 bg-accent/[0.05]' : 'border-border bg-bg-card'
                } ${dropTargetDate === dateStr ? 'ring-2 ring-accent' : ''}`}
              >
                <div className="mb-3 flex items-center justify-between border-b border-border/60 pb-2">
                  <div>
                    <p className={`text-[10px] font-bold uppercase tracking-wider ${isWknd ? 'text-red-400' : 'text-warm/80'}`}>
                      {day.format('ddd')}
                    </p>
                    <p className={`font-display text-lg font-bold ${isToday ? 'text-accent' : 'text-ink'}`}>
                      {day.format('D')}
                    </p>
                  </div>
                  <span className="text-[10px] text-ink-dim">{isWknd ? 'TV' : 'Movie'}</span>
                </div>
                <div className="space-y-2">
                  {dayItems.length > 0 ? (
                    dayItems.map((it) => renderChip(it, dateStr, false))
                  ) : (
                    <p className="py-6 text-center text-[11px] text-ink-dim">Free slot</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : view === 'timeline' ? (
        upcomingItems.length === 0 ? (
          <EmptyState
            icon={CalendarIcon}
            title="No scheduled items yet"
            description="Add movies or TV seasons from Discover to generate your viewing timeline."
          />
        ) : (
          <div className="relative space-y-3 border-l border-border pl-6">
            {upcomingItems.map((item) => (
              <div
                key={item._id}
                onClick={() => setSelectedItem(item)}
                className="relative flex cursor-pointer items-center gap-4 rounded-xl border border-border bg-bg-card p-3.5 transition-colors hover:bg-bg-elevated"
              >
                <span
                  className={`absolute -left-[31px] h-3 w-3 rounded-full border-2 border-bg ${
                    item.mediaType === 'tv_season' ? 'bg-accent' : 'bg-warm'
                  }`}
                />
                <div className="w-28 shrink-0 text-xs">
                  <p className="font-semibold text-ink">{formatDate(item.scheduledDate, 'ddd, MMM D')}</p>
                  <p className="text-[11px] text-ink-dim">
                    {item.mediaType === 'tv_season' && item.scheduledEndDate
                      ? `to ${formatDate(item.scheduledEndDate, 'ddd, MMM D')}`
                      : formatRuntime(item.metadata.runtime)}
                  </p>
                </div>
                <div className="h-14 w-10 shrink-0 overflow-hidden rounded bg-bg-hover">
                  {tmdbPoster(item.metadata.posterPath, 'w185') && (
                    <img
                      src={tmdbPoster(item.metadata.posterPath, 'w185')!}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-sm font-semibold text-ink">{item.title}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Badge variant={item.mediaType === 'movie' ? 'movie' : 'tv'}>
                      {item.mediaType === 'movie' ? 'Movie' : `Season ${item.seasonNumber}`}
                    </Badge>
                    {item.franchiseName && <Badge variant="warning">{item.franchiseName}</Badge>}
                    {item.locked && <Badge variant="locked">Locked</Badge>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {upcomingItems.map((item) => (
            <div
              key={item._id}
              onClick={() => setSelectedItem(item)}
              className="flex cursor-pointer gap-3.5 rounded-xl border border-border bg-bg-card p-3.5 transition-colors hover:bg-bg-elevated"
            >
              <div className="h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-bg-hover">
                {tmdbPoster(item.metadata.posterPath, 'w185') && (
                  <img
                    src={tmdbPoster(item.metadata.posterPath, 'w185')!}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-sm font-semibold text-ink">{item.title}</p>
                <p className="mt-1 text-xs text-accent">
                  {formatDate(item.scheduledDate, 'ddd, MMM D, YYYY')}
                </p>
                <div className="mt-2 flex flex-wrap gap-1">
                  <Badge variant={item.mediaType === 'movie' ? 'movie' : 'tv'}>
                    {item.mediaType === 'movie' ? 'Movie' : `S${item.seasonNumber}`}
                  </Badge>
                  {item.status === 'waiting_release' && <Badge variant="warning">Upcoming</Badge>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail / Action Modal */}
      <Modal
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title={selectedItem?.title}
        description={
          selectedItem?.scheduledDate
            ? `Scheduled for ${formatDate(selectedItem.scheduledDate, 'dddd, MMM D, YYYY')}${
                selectedItem.mediaType === 'tv_season' && selectedItem.scheduledEndDate
                  ? ` – ${formatDate(selectedItem.scheduledEndDate, 'dddd, MMM D')}`
                  : ''
              }`
            : undefined
        }
        maxWidth="max-w-lg"
      >
        {selectedItem && (
          <div className="space-y-5">
            <div className="flex gap-4">
              <div className="h-32 w-22 shrink-0 overflow-hidden rounded-lg border border-border bg-bg-card">
                {tmdbPoster(selectedItem.metadata.posterPath, 'w342') && (
                  <img
                    src={tmdbPoster(selectedItem.metadata.posterPath, 'w342')!}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="space-y-2 text-xs text-ink-muted">
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant={selectedItem.mediaType === 'movie' ? 'movie' : 'tv'}>
                    {selectedItem.mediaType === 'movie' ? 'Movie' : `Season ${selectedItem.seasonNumber}`}
                  </Badge>
                  {selectedItem.franchiseName && (
                    <Badge variant="warning">{selectedItem.franchiseName}</Badge>
                  )}
                </div>
                <p className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" /> {formatRuntime(selectedItem.metadata.runtime)}
                </p>
                <p className="line-clamp-4 leading-relaxed">{selectedItem.metadata.overview}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => handleAction(selectedItem, { status: 'watched' }, 'Marked as watched!')}
              >
                <CheckCircle2 className="h-4 w-4" /> Mark Watched
              </Button>
              <Button
                variant="secondary"
                onClick={() => handleAction(selectedItem, { status: 'missed' }, 'Marked missed & rescheduled')}
              >
                <AlertCircle className="h-4 w-4 text-amber-400" /> Missed
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  handleAction(
                    selectedItem,
                    { locked: !selectedItem.locked },
                    selectedItem.locked ? 'Unlocked date' : 'Date locked'
                  )
                }
              >
                {selectedItem.locked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                {selectedItem.locked ? 'Unlock' : 'Lock'}
              </Button>
              <Link
                to={
                  selectedItem.mediaType === 'movie'
                    ? `/movie/${selectedItem.tmdbId}`
                    : `/tv/${selectedItem.parentSeriesId || selectedItem.tmdbId}`
                }
              >
                <Button variant="ghost">Details</Button>
              </Link>
              <Button
                variant="danger"
                onClick={async () => {
                  try {
                    await api.delete(`/watchlist/${selectedItem._id}`);
                    toast.success('Removed from watchlist');
                    invalidateAll();
                    setSelectedItem(null);
                  } catch (err) {
                    toast.error(getApiError(err));
                  }
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
