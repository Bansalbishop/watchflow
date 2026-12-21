import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Clock, Film, Flame, Star, Tv, CheckCircle2 } from 'lucide-react';
import { api } from '@/lib/api';
import { DashboardData } from '@/lib/types';
import { Card, Progress, Skeleton } from '@/components/ui/primitives';

export function StatisticsPage() {
  const { data, isLoading } = useQuery<DashboardData>({
    queryKey: ['dashboard'],
    queryFn: async () => {
      const { data } = await api.get('/dashboard/stats');
      return data.data;
    },
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  const s = data.stats;
  const confirmedPct =
    s.totalWatchHours > 0 ? Math.round((s.confirmedHours / s.totalWatchHours) * 100) : 0;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">Statistics</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Confirmed runtimes are tracked separately from estimated episode durations.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[
          { label: 'Total Hours', value: `${s.totalWatchHours}h`, icon: Clock },
          { label: 'Movies', value: s.moviesWatched, icon: Film },
          { label: 'TV Seasons', value: s.seasonsCompleted, icon: Tv },
          { label: 'Avg Rating', value: s.averageRating ? `${s.averageRating}/10` : '—', icon: Star },
          { label: 'Current Streak', value: `${s.streak} days`, icon: Flame },
        ].map(({ label, value, icon: Icon }) => (
          <Card key={label} className="p-5">
            <div className="flex items-center justify-between text-ink-dim">
              <span className="text-xs">{label}</span>
              <Icon className="h-4 w-4 text-accent" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-ink">{value}</p>
          </Card>
        ))}
      </div>

      {/* Confirmed vs Estimated */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-ink">Runtime Data Quality</h2>
            <p className="text-xs text-ink-muted">
              {s.confirmedHours}h confirmed TMDB runtimes • {s.estimatedHours}h estimated
            </p>
          </div>
          <span className="font-display text-lg font-bold text-accent">{confirmedPct}%</span>
        </div>
        <Progress value={confirmedPct} />
      </Card>

      {/* Monthly Bar Chart */}
      <Card>
        <h2 className="mb-5 font-display text-base font-bold text-ink">Monthly Hours Watched</h2>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.monthlyHistory}>
              <CartesianGrid stroke="#272732" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="month" stroke="#71717a" fontSize={12} />
              <YAxis stroke="#71717a" fontSize={12} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#141419',
                  borderColor: '#272732',
                  borderRadius: 10,
                  fontSize: 12,
                }}
              />
              <Bar dataKey="confirmedHours" stackId="a" fill="#e50914" name="Confirmed (hrs)" radius={[0, 0, 0, 0]} />
              <Bar dataKey="estimatedHours" stackId="a" fill="#e8e4da" name="Estimated (hrs)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Top Genres */}
      <Card className="space-y-4">
        <h2 className="font-display text-base font-bold text-ink">Top Genres</h2>
        {data.genreDistribution.length > 0 ? (
          <div className="space-y-3">
            {data.genreDistribution.map((g) => {
              const max = data.genreDistribution[0]?.value || 1;
              return (
                <div key={g.name} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-ink">{g.name}</span>
                    <span className="text-ink-muted">{g.value} titles</span>
                  </div>
                  <Progress value={(g.value / max) * 100} />
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-ink-dim">
            <CheckCircle2 className="h-4 w-4" /> Log watched titles to populate genre breakdown.
          </div>
        )}
      </Card>
    </div>
  );
}
