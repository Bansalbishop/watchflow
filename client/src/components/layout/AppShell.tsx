import React, { useState, useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  Bell,
  Calendar,
  CheckCircle2,
  Compass,
  Dices,
  Film,
  Heart,
  LayoutDashboard,
  ListVideo,
  LogOut,
  Menu,
  Search,
  Settings,
  Tv,
  Upload,
  X,
  Star,
} from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import { useUIStore } from '@/store/useUIStore';
import { api } from '@/lib/api';
import { DashboardData, TmdbSearchResult } from '@/lib/types';
import { cn, formatYear, tmdbPoster } from '@/lib/utils';
import { Button } from '@/components/ui/primitives';
import { SurpriseMeModal } from '@/components/surprise/SurpriseMeModal';
import { TrailerModal } from '@/components/content/TrailerModal';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/discover', label: 'Discover', icon: Compass },
  { to: '/watchlist', label: 'My Watchlist', icon: ListVideo },
  { to: '/calendar', label: 'Calendar', icon: Calendar },
  { to: '/watched', label: 'Watched', icon: CheckCircle2 },
  { to: '/favourites', label: 'Favourites', icon: Heart },
  { to: '/statistics', label: 'Statistics', icon: BarChart3 },
  { to: '/import-export', label: 'Import / Export', icon: Upload },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell() {
  const { user, logout } = useAuthStore();
  const { mobileMenuOpen, setMobileMenuOpen, setSurpriseOpen } = useUIStore();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchQuery.trim()), 320);
    return () => clearTimeout(t);
  }, [searchQuery]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const { data: searchResults } = useQuery({
    queryKey: ['global-search', debouncedQuery],
    queryFn: async () => {
      if (!debouncedQuery) return [];
      const { data } = await api.get('/tmdb/search', {
        params: { q: debouncedQuery, type: 'multi', page: 1 },
      });
      return (data.data.results || []).slice(0, 7) as TmdbSearchResult[];
    },
    enabled: debouncedQuery.length >= 2,
    staleTime: 60_000,
  });

  const { data: dashData } = useQuery<DashboardData>({
    queryKey: ['dashboard'],
    queryFn: async () => {
      const { data } = await api.get('/dashboard/stats');
      return data.data;
    },
    staleTime: 30_000,
  });

  const notifCount = (dashData?.missedItems?.length || 0) + (dashData?.upcomingReleases?.length ? 1 : 0);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearchOpen(false);
    navigate(`/discover?q=${encodeURIComponent(searchQuery.trim())}`);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const SidebarContent = (
    <div className="flex h-full flex-col">
      <Link
        to="/dashboard"
        onClick={() => setMobileMenuOpen(false)}
        className="flex h-16 items-center gap-2.5 border-b border-border px-5"
      >
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white shadow-sm">
          <Film className="h-4 w-4" />
        </div>
        <span className="font-display text-lg font-bold tracking-tight text-ink">
          WATCH<span className="text-accent">FLOW</span>
        </span>
      </Link>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => setMobileMenuOpen(false)}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-accent/15 text-white border border-accent/25'
                  : 'text-ink-muted hover:bg-bg-hover hover:text-ink border border-transparent'
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-border p-4">
        <div className="rounded-xl border border-border bg-bg-card p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-dim">
            Weekly Rhythm
          </p>
          <div className="mt-2 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-warm">
              <span>Mon – Thu</span>
              <span className="text-ink-muted">Movies</span>
            </div>
            <div className="flex items-center justify-between text-red-400">
              <span>Fri – Sun</span>
              <span className="text-ink-muted">1 TV Season</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-bg text-ink">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-border bg-bg-elevated lg:block">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative h-full w-64 border-r border-border bg-bg-elevated shadow-2xl">
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-ink-muted hover:bg-bg-hover"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-bg/90 px-4 backdrop-blur-md lg:px-6">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-lg p-2 text-ink-muted hover:bg-bg-hover hover:text-ink lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          {/* Global Search */}
          <div ref={searchRef} className="relative flex-1 max-w-xl">
            <form onSubmit={handleSearchSubmit}>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-dim" />
              <input
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search movies, TV shows, franchises..."
                className="h-9 w-full rounded-lg border border-border bg-bg-elevated pl-9 pr-3 text-sm text-ink placeholder:text-ink-dim focus:border-accent/60 focus:outline-none"
              />
            </form>

            {searchOpen && debouncedQuery.length >= 2 && searchResults && searchResults.length > 0 && (
              <div className="absolute left-0 right-0 top-11 z-40 overflow-hidden rounded-xl border border-border bg-bg-elevated shadow-2xl">
                {searchResults.map((r) => {
                  const title = r.title || r.name || 'Untitled';
                  const isTv = r.media_type === 'tv';
                  const poster = tmdbPoster(r.poster_path, 'w185');
                  return (
                    <button
                      key={`${r.media_type}-${r.id}`}
                      onClick={() => {
                        setSearchOpen(false);
                        setSearchQuery('');
                        navigate(isTv ? `/tv/${r.id}` : `/movie/${r.id}`);
                      }}
                      className="flex w-full items-center gap-3 border-b border-border/50 px-3 py-2 text-left transition-colors last:border-b-0 hover:bg-bg-hover"
                    >
                      <div className="h-11 w-8 shrink-0 overflow-hidden rounded bg-bg-card">
                        {poster ? (
                          <img src={poster} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-ink-dim">
                            {isTv ? <Tv className="h-3.5 w-3.5" /> : <Film className="h-3.5 w-3.5" />}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink">{title}</p>
                        <div className="flex items-center gap-2 text-[11px] text-ink-dim">
                          <span className="uppercase">{isTv ? 'TV' : 'Movie'}</span>
                          <span>{formatYear(r.release_date || r.first_air_date)}</span>
                          {r.vote_average ? (
                            <span className="inline-flex items-center gap-0.5 text-amber-400">
                              <Star className="h-2.5 w-2.5 fill-current" />
                              {r.vote_average.toFixed(1)}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </button>
                  );
                })}
                <button
                  onClick={() => {
                    setSearchOpen(false);
                    navigate(`/discover?q=${encodeURIComponent(searchQuery.trim())}`);
                  }}
                  className="w-full bg-bg-card px-3 py-2 text-center text-xs font-medium text-accent hover:bg-bg-hover"
                >
                  View all results for “{debouncedQuery}”
                </button>
              </div>
            )}
          </div>

          <div className="ml-auto flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setSurpriseOpen(true)}
              className="hidden sm:inline-flex"
            >
              <Dices className="h-3.5 w-3.5 text-accent" />
              Surprise Me
            </Button>
            <Button
              size="icon"
              variant="secondary"
              onClick={() => setSurpriseOpen(true)}
              className="sm:hidden"
              aria-label="Surprise Me"
            >
              <Dices className="h-4 w-4 text-accent" />
            </Button>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="relative rounded-lg border border-border bg-bg-elevated p-2 text-ink-muted hover:bg-bg-hover hover:text-ink"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {notifCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-accent" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-11 z-40 w-80 rounded-xl border border-border bg-bg-elevated p-4 shadow-2xl">
                  <h4 className="font-display text-sm font-semibold text-ink">Notifications</h4>
                  <div className="mt-3 space-y-2 text-xs">
                    {dashData?.missedItems && dashData.missedItems.length > 0 ? (
                      <button
                        onClick={() => {
                          setNotifOpen(false);
                          navigate('/calendar');
                        }}
                        className="w-full rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-left text-red-200 hover:bg-red-500/15"
                      >
                        {dashData.missedItems.length} missed item(s) ready to reschedule.
                      </button>
                    ) : null}
                    {dashData?.upcomingReleases && dashData.upcomingReleases.length > 0 ? (
                      <button
                        onClick={() => {
                          setNotifOpen(false);
                          navigate('/watchlist?status=waiting_release');
                        }}
                        className="w-full rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-left text-amber-200 hover:bg-amber-500/15"
                      >
                        {dashData.upcomingReleases.length} upcoming release(s) tracked.
                      </button>
                    ) : null}
                    {!dashData?.missedItems?.length && !dashData?.upcomingReleases?.length && (
                      <p className="py-4 text-center text-ink-dim">All caught up! No alerts.</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile */}
            <div className="relative">
              <button
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex h-9 items-center gap-2 rounded-lg border border-border bg-bg-elevated px-2.5 hover:bg-bg-hover"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-accent/20 text-xs font-bold text-accent">
                  {user?.name?.slice(0, 1).toUpperCase() || 'U'}
                </div>
                <span className="hidden max-w-[110px] truncate text-xs font-medium text-ink md:block">
                  {user?.name}
                </span>
              </button>
              {profileOpen && (
                <div className="absolute right-0 top-11 z-40 w-52 overflow-hidden rounded-xl border border-border bg-bg-elevated shadow-2xl">
                  <div className="border-b border-border px-3.5 py-2.5">
                    <p className="truncate text-sm font-medium text-ink">{user?.name}</p>
                    <p className="truncate text-xs text-ink-dim">{user?.email}</p>
                  </div>
                  <Link
                    to="/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs text-ink-muted hover:bg-bg-hover hover:text-ink"
                  >
                    <Settings className="h-3.5 w-3.5" /> Settings
                  </Link>
                  <button
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs text-red-400 hover:bg-bg-hover"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>

      <SurpriseMeModal />
      <TrailerModal />
    </div>
  );
}
