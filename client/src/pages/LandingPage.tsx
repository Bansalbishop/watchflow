import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Calendar,
  Film,
  Layers,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tv,
} from 'lucide-react';
import { Button } from '@/components/ui/primitives';

export function LandingPage() {
  return (
    <div className="min-h-screen bg-bg text-ink">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-border/80 bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white">
              <Film className="h-4 w-4" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight">
              WATCH<span className="text-accent">FLOW</span>
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/login">
              <Button variant="ghost" size="sm">
                Sign in
              </Button>
            </Link>
            <Link to="/register">
              <Button size="sm">Get Started</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/60">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(229,9,20,0.14),_transparent_58%)]" />
        <div className="mx-auto max-w-6xl px-6 py-24 lg:py-32">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="max-w-3xl"
          >
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-border bg-bg-card px-3.5 py-1 text-xs font-medium text-ink-muted">
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              Intelligent Franchise &amp; Weekend Scheduling Engine
            </div>
            <h1 className="font-display text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-6xl">
              Your watchlist, finally organized like cinema deserves.
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-ink-muted sm:text-lg">
              Add 50 movies and TV shows. WATCHFLOW automatically schedules movies on Mon–Thu,
              reserves Fri–Sun for one uninterrupted TV season, keeps every franchise block
              strictly consecutive, and reschedules missed days intelligently.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link to="/register">
                <Button size="lg">
                  Start Scheduling Free
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/login">
                <Button size="lg" variant="secondary">
                  I already have an account
                </Button>
              </Link>
            </div>
          </motion.div>

          {/* Visual Preview Strip */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12 }}
            className="mt-16 grid grid-cols-2 gap-3 rounded-2xl border border-border bg-bg-elevated p-4 sm:grid-cols-4 lg:grid-cols-7"
          >
            {[
              { day: 'MON', type: 'movie', title: 'Fellowship of the Ring', sub: 'LOTR • 1/3' },
              { day: 'TUE', type: 'movie', title: 'The Two Towers', sub: 'LOTR • 2/3' },
              { day: 'WED', type: 'movie', title: 'Return of the King', sub: 'LOTR • 3/3' },
              { day: 'THU', type: 'movie', title: 'John Wick', sub: 'JW • 1/4' },
              { day: 'FRI', type: 'tv', title: 'Breaking Bad S1', sub: 'Weekend Block' },
              { day: 'SAT', type: 'tv', title: 'Breaking Bad S1', sub: 'Day 2 of 3' },
              { day: 'SUN', type: 'tv', title: 'Breaking Bad S1', sub: 'Season Finale' },
            ].map((slot) => (
              <div
                key={slot.day}
                className={`rounded-xl border p-3 ${
                  slot.type === 'tv'
                    ? 'border-accent/35 bg-accent/10'
                    : 'border-warm/20 bg-bg-card'
                }`}
              >
                <p
                  className={`text-[10px] font-bold tracking-widest ${
                    slot.type === 'tv' ? 'text-red-400' : 'text-warm/80'
                  }`}
                >
                  {slot.day}
                </p>
                <p className="mt-2 line-clamp-2 text-xs font-semibold text-ink">{slot.title}</p>
                <p className="mt-1 text-[10px] text-ink-dim">{slot.sub}</p>
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Feature Grid */}
      <section className="mx-auto max-w-6xl px-6 py-20">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: Layers,
              title: 'Atomic Franchise Blocks',
              desc: 'Harry Potter, LOTR, John Wick, and MCU sequels are never interleaved with unrelated movies. Every block stays strictly consecutive.',
            },
            {
              icon: Tv,
              title: 'Dedicated TV Weekends',
              desc: 'Friday through Sunday belongs to one TV season at a time, automatically advancing to consecutive weekends for the next season.',
            },
            {
              icon: RefreshCw,
              title: 'Missed-Day Recovery',
              desc: 'Skip Monday? WATCHFLOW shifts the missed film and its dependent franchise sequence forward without breaking order or overwriting locked dates.',
            },
            {
              icon: Calendar,
              title: 'Interactive Smart Calendar',
              desc: 'Switch between Monthly, Weekly, Timeline, and Upcoming views with drag-and-drop rescheduling and one-click completion.',
            },
            {
              icon: ShieldCheck,
              title: 'Release-Date Aware',
              desc: 'Never schedules unreleased titles early. Choose Wait for Release or Released First for franchises with upcoming sequels.',
            },
            {
              icon: Film,
              title: 'TMDB Discovery & Trailers',
              desc: 'Search movies, TV shows, collections, and official YouTube trailers through a cached, secure backend proxy.',
            },
          ].map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="rounded-2xl border border-border bg-bg-card p-6 transition-colors hover:border-border/90 hover:bg-bg-elevated"
            >
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-bg-elevated text-accent">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="font-display text-base font-semibold text-ink">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-border py-8 text-center text-xs text-ink-dim">
        WATCHFLOW — Smart Movie &amp; TV Series Watchlist Management Platform. Powered by TMDB API.
      </footer>
    </div>
  );
}
