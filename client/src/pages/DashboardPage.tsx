import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import dayjs from 'dayjs';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Film,
  Flame,
  Layers,
  ListVideo,
  Tv,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiError } from '@/lib/api';
import { DashboardData } from '@/lib/types';
import { useAuthStore } from '@/store/useAuthStore';
import { formatDate, formatRuntime, tmdbPoster } from '@/lib/utils';
import { Button, Badge, Card, Progress, Skeleton } from '@/components/ui/primitives';

const CHART_COLORS = ['#e50914', '#e8e4da', '#a1a1aa', '#dc2626', '#71717a', '#f59e0b'];

export function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<DashboardData>({
    queryKey: ['dashboard'],
    queryFn: async () => {
      const { data } = await api.get('/dashboard/stats');
      return data.data;
    },
  });

  const markWatched = async (id: string, title: string) => {
    try {
      await api.patch(`/watchlist/${id}`, { status: 'watched' });
      toast.success(`Marked "${title}" as watched!`);
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['watchlist'] });
      queryClient.invalidateQueries({ queryKey: ['schedule'] });
      queryClient.invalidateQueries({ queryKey: ['history'] });
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  const s = data.stats;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-gradient-to-r from-bg-elevated via-bg-card to-accent/[0.08] p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-accent">
            {dayjs(data.today).format('dddd, MMMM D, YYYY')}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
            {greeting}, {user?.name?.split(' ')[0]}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {data.todayItems.length > 0
              ? `You have ${data.todayItems.length} title(s) planned for today.`
              : 'Your day is open — browse Discover or spin Surprise Me.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/discover">
            <Button>
              <Compass className="h-4 w-4" /> Discover
            </Button>
          </Link>
          <Link to="/calendar">
            <Button variant="secondary">
              <Calendar className="h-4 w-4" /> Calendar
            </Button>
          </Link>
        </div>
      </div>

      {/* Missed alert */}
      {data.missedItems.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-red-500/35 bg-red-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 text-sm text-red-100">
            <AlertCircle className="h-5 w-5 shrink-0 text-red-400" />
            <span>
              <strong>{data.missedItems.length}</strong> missed item(s) detected. Reschedule to keep
              your franchise blocks consecutive.
            </span>
          </div>
          <Button
            size="sm"
            variant="danger"
            onClick={async () => {
              try {
                const res = await api.post('/schedule/reschedule');
                toast.success(res.data.data.message || 'Rescheduled!');
                queryClient.invalidateQueries({ queryKey: ['dashboard'] });
                queryClient.invalidateQueries({ queryKey: ['schedule'] });
                queryClient.invalidateQueries({ queryKey: ['watchlist'] });
              } catch (err) {
                toast.error(getApiError(err));
              }
            }}
          >
            Auto-Reschedule Now
          </Button>
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Movies Watched', value: s.moviesWatched, icon: Film },
          { label: 'Seasons Done', value: s.seasonsCompleted, icon: Tv },
          { label: 'Episodes', value: s.episodesWatched, icon: CheckCircle2 },
          {
            label: 'Watch Time',
            value: `${s.totalWatchHours}h`,
            sub: `${s.confirmedHours}h conf • ${s.estimatedHours}h est`,
            icon: Clock,
          },
          { label: 'Remaining', value: s.remainingItems, icon: ListVideo },
          { label: 'Streak', value: `${s.streak}d`, icon: Flame, accent: true },
        ].map(({ label, value, sub, icon: Icon, accent }) => (
          <Card key={label} className="p-4">
            <div className="flex items-center justify-between text-ink-dim">
              <span className="text-[11px] font-medium uppercase tracking-wide">{label}</span>
              <Icon className={`h-4 w-4 ${accent ? 'text-accent' : ''}`} />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-ink">{value}</p>
            {sub && <p className="mt-0.5 truncate text-[10px] text-ink-dim">{sub}</p>}
          </Card>
        ))}
      </div>

      {/* Today's Plan & Next Weekend */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-ink">Today’s Viewing Plan</h2>
            <Link to="/calendar" className="text-xs font-medium text-accent hover:underline">
              Full calendar
            </Link>
          </div>
          {data.todayItems.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {data.todayItems.map((item) => (
                <Card key={item._id} className="flex gap-4 p-4">
                  <div className="h-28 w-20 shrink-0 overflow-hidden rounded-lg bg-bg-hover">
                    {tmdbPoster(item.metadata.posterPath, 'w342') && (
                      <img
                        src={tmdbPoster(item.metadata.posterPath, 'w342')!}
                        alt={item.title}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-center gap-1.5">
                      <Badge variant={item.mediaType === 'movie' ? 'movie' : 'tv'}>
                        {item.mediaType === 'movie' ? 'Movie' : `S${item.seasonNumber}`}
                      </Badge>
                      {item.franchiseName && (
                        <Badge variant="warning" className="truncate max-w-[120px]">
                          {item.franchiseName}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1.5 truncate font-display text-base font-bold text-ink">
                      {item.title}
                    </p>
                    <p className="text-xs text-ink-muted">{formatRuntime(item.metadata.runtime)}</p>
                    <div className="mt-auto pt-3">
                      <Button size="sm" onClick={() => markWatched(item._id, item.title)}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Mark Watched
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Card className="flex flex-col items-center justify-center py-10 text-center">
              <Calendar className="mb-2 h-6 w-6 text-ink-dim" />
              <p className="text-sm font-medium text-ink">Nothing scheduled today</p>
              <p className="mt-1 text-xs text-ink-muted">
                Add titles from Discover to populate your Mon–Thu &amp; Fri–Sun schedule.
              </p>
            </Card>
          )}
        </div>

        {/* Next Weekend */}
        <div className="space-y-3">
          <h2 className="font-display text-lg font-bold text-ink">Next Weekend TV</h2>
          {data.nextWeekendSeason ? (
            <Card className="flex gap-3.5 p-4 border-accent/25 bg-accent/[0.04]">
              <div className="h-28 w-20 shrink-0 overflow-hidden rounded-lg bg-bg-hover">
                {tmdbPoster(data.nextWeekendSeason.metadata.posterPath, 'w342') && (
                  <img
                    src={tmdbPoster(data.nextWeekendSeason.metadata.posterPath, 'w342')!}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <Badge variant="tv">Fri – Sun Block</Badge>
                <p className="mt-1.5 truncate font-display text-sm font-bold text-ink">
                  {data.nextWeekendSeason.title}
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  {formatDate(data.nextWeekendSeason.scheduledDate, 'MMM D')} –{' '}
                  {formatDate(data.nextWeekendSeason.scheduledEndDate, 'MMM D')}
                </p>
                <p className="mt-1 text-[11px] text-ink-dim">
                  {data.nextWeekendSeason.metadata.episodeCount || '?'} episodes •{' '}
                  {formatRuntime(data.nextWeekendSeason.metadata.runtime)}
                </p>
              </div>
            </Card>
          ) : (
            <Card className="py-10 text-center text-xs text-ink-dim">
              No TV season queued for an upcoming weekend yet.
            </Card>
          )}
        </div>
      </div>

      {/* Continue Watching & Franchise Progress */}
      {(data.continueWatching.length > 0 || data.franchiseProgress.length > 0) && (
        <div className="grid gap-6 lg:grid-cols-2">
          {data.continueWatching.length > 0 && (
            <Card className="space-y-4">
              <h2 className="font-display text-base font-bold text-ink">Continue Watching</h2>
              <div className="space-y-3">
                {data.continueWatching.map((cw) => (
                  <Link
                    key={cw.item._id}
                    to={`/tv/${cw.item.parentSeriesId || cw.item.tmdbId}`}
                    className="block rounded-xl border border-border bg-bg-elevated p-3 hover:border-accent/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-ink">{cw.item.title}</p>
                      <span className="text-xs font-medium text-accent">{cw.progressPct}%</span>
                    </div>
                    <p className="mt-1 text-xs text-ink-dim">
                      Next: E{cw.nextEpisode.episodeNumber} — {cw.nextEpisode.name}
                    </p>
                    <Progress value={cw.progressPct} className="mt-2.5" />
                  </Link>
                ))}
              </div>
            </Card>
          )}

          {data.franchiseProgress.length > 0 && (
            <Card className="space-y-4">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-warm" />
                <h2 className="font-display text-base font-bold text-ink">Franchise Progress</h2>
              </div>
              <div className="space-y-3">
                {data.franchiseProgress.map((fp) => (
                  <div key={fp.key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink">{fp.name}</span>
                      <span className="text-ink-muted">
                        {fp.watched} / {fp.total} watched
                      </span>
                    </div>
                    <Progress value={fp.progressPct} barClassName="bg-warm" />
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-ink">Monthly Watch Time (Hours)</h2>
            <span className="text-[11px] text-ink-dim">Confirmed vs Estimated</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.monthlyHistory}>
                <XAxis dataKey="month" stroke="#71717a" fontSize={11} />
                <YAxis stroke="#71717a" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#141419',
                    borderColor: '#272732',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="confirmedHours"
                  stackId="1"
                  stroke="#e50914"
                  fill="#e50914"
                  fillOpacity={0.28}
                  name="Confirmed hrs"
                />
                <Area
                  type="monotone"
                  dataKey="estimatedHours"
                  stackId="1"
                  stroke="#e8e4da"
                  fill="#e8e4da"
                  fillOpacity={0.18}
                  name="Estimated hrs"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <h2 className="mb-4 font-display text-base font-bold text-ink">Genre Distribution</h2>
          {data.genreDistribution.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.genreDistribution}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={80}
                    paddingAngle={3}
                  >
                    {data.genreDistribution.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#141419',
                      borderColor: '#272732',
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center text-xs text-ink-dim">
              Add or watch titles to unlock genre analytics.
            </div>
          )}
        </Card>
      </div>

      {/* Next 7 Days */}
      {data.next7Days.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold text-ink">Coming Up — Next 7 Days</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {data.next7Days.slice(0, 6).map((item) => (
              <Link
                key={item._id}
                to={
                  item.mediaType === 'movie'
                    ? `/movie/${item.tmdbId}`
                    : `/tv/${item.parentSeriesId || item.tmdbId}`
                }
                className="overflow-hidden rounded-xl border border-border bg-bg-card transition-transform hover:-translate-y-0.5"
              >
                <div className="relative aspect-[2/3] bg-bg-hover">
                  {tmdbPoster(item.metadata.posterPath, 'w342') && (
                    <img
                      src={tmdbPoster(item.metadata.posterPath, 'w342')!}
                      alt={item.title}
                      className="h-full w-full object-cover"
                    />
                  )}
                  <span className="absolute bottom-2 left-2 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {formatDate(item.scheduledDate, 'ddd MMM D')}
                  </span>
                </div>
                <p className="truncate p-2.5 text-xs font-semibold text-ink">{item.title}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
