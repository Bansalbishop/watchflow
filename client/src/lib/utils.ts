import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import dayjs from 'dayjs';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function tmdbPoster(path?: string | null, size: 'w185' | 'w342' | 'w500' | 'w780' = 'w342'): string | null {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  return `https://image.tmdb.org/t/p/${size}${path}`;
}

export function tmdbBackdrop(path?: string | null, size: 'w780' | 'w1280' | 'original' = 'w1280'): string | null {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  return `https://image.tmdb.org/t/p/${size}${path}`;
}

export function formatRuntime(minutes?: number | null): string {
  if (!minutes || minutes <= 0) return '—';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatDate(date?: string | Date | null, fmt = 'MMM D, YYYY'): string {
  if (!date) return 'Unscheduled';
  const d = dayjs(date);
  return d.isValid() ? d.format(fmt) : String(date);
}

export function formatYear(date?: string | null): string {
  if (!date) return '';
  return date.slice(0, 4);
}
