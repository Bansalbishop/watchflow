import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Film, Heart, Star, Trash2, Tv } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiError } from '@/lib/api';
import { FavouriteItem } from '@/lib/types';
import { formatYear, tmdbPoster } from '@/lib/utils';
import { Badge, Button, EmptyState, Select, Skeleton } from '@/components/ui/primitives';
import { RatingModal } from '@/components/content/RatingModal';

export function FavouritesPage() {
  const [mediaFilter, setMediaFilter] = useState('all');
  const [genreFilter, setGenreFilter] = useState('all');
  const [sortBy, setSortBy] = useState('recent');
  const [editing, setEditing] = useState<FavouriteItem | null>(null);
  const queryClient = useQueryClient();

  const { data: favourites = [], isLoading } = useQuery<FavouriteItem[]>({
    queryKey: ['favourites', mediaFilter, genreFilter, sortBy],
    queryFn: async () => {
      const { data } = await api.get('/favourites', {
        params: { mediaType: mediaFilter, genre: genreFilter, sortBy },
      });
      return data.data.favourites;
    },
  });

  const allGenres = useMemo(() => {
    const set = new Set<string>();
    for (const f of favourites) {
      for (const g of f.metadata?.genres || []) set.add(g);
    }
    return Array.from(set).sort();
  }, [favourites]);

  const removeFav = async (id: string) => {
    try {
      await api.delete(`/favourites/${id}`);
      toast.success('Removed from favourites');
      queryClient.invalidateQueries({ queryKey: ['favourites'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">Favourites</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Your personal hall of fame — completely independent from watchlist status.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Select value={mediaFilter} onChange={(e) => setMediaFilter(e.target.value)}>
          <option value="all">Movies &amp; TV</option>
          <option value="movie">Movies Only</option>
          <option value="tv">TV Shows Only</option>
        </Select>
        <Select value={genreFilter} onChange={(e) => setGenreFilter(e.target.value)}>
          <option value="all">All Genres</option>
          {allGenres.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </Select>
        <Select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
          <option value="recent">Recently Added</option>
          <option value="rating">Highest Rated</option>
          <option value="year">Release Year</option>
          <option value="title">Title (A–Z)</option>
        </Select>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[2/3] rounded-xl" />
          ))}
        </div>
      ) : favourites.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="No favourites yet"
          description="Tap the heart icon on any movie or TV show detail page to curate your favourites."
          action={
            <Link to="/discover">
              <Button>Browse Discover</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {favourites.map((fav) => (
            <div
              key={fav._id}
              className="group flex flex-col overflow-hidden rounded-xl border border-border bg-bg-card poster-shadow"
            >
              <Link
                to={fav.mediaType === 'movie' ? `/movie/${fav.tmdbId}` : `/tv/${fav.tmdbId}`}
                className="relative aspect-[2/3] bg-bg-hover"
              >
                {tmdbPoster(fav.metadata?.posterPath, 'w342') ? (
                  <img
                    src={tmdbPoster(fav.metadata?.posterPath, 'w342')!}
                    alt={fav.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-ink-dim">
                    {fav.mediaType === 'movie' ? <Film className="h-8 w-8" /> : <Tv className="h-8 w-8" />}
                  </div>
                )}
                <div className="absolute left-2 top-2">
                  <Badge variant={fav.mediaType === 'movie' ? 'movie' : 'tv'}>
                    {fav.mediaType === 'movie' ? 'Movie' : 'TV'}
                  </Badge>
                </div>
                {fav.rating && (
                  <div className="absolute right-2 top-2 inline-flex items-center gap-0.5 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-bold text-amber-400">
                    <Star className="h-2.5 w-2.5 fill-current" /> {fav.rating}
                  </div>
                )}
              </Link>
              <div className="flex flex-1 flex-col p-3">
                <p className="truncate text-sm font-semibold text-ink">{fav.title}</p>
                <p className="text-xs text-ink-dim">{formatYear(fav.metadata?.releaseDate)}</p>
                {fav.review && (
                  <p className="mt-1.5 line-clamp-2 text-[11px] italic text-ink-muted">
                    “{fav.review}”
                  </p>
                )}
                <div className="mt-auto flex items-center justify-between pt-3">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(fav)}>
                    <Star className="h-3.5 w-3.5" /> Rate
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => removeFav(fav._id)}>
                    <Trash2 className="h-3.5 w-3.5 text-red-400" />
                  </Button>
                </div>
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
            await api.patch(`/favourites/${editing._id}`, { rating, review });
            toast.success('Favourite rating saved');
            queryClient.invalidateQueries({ queryKey: ['favourites'] });
          } catch (err) {
            toast.error(getApiError(err));
          }
        }}
      />
    </div>
  );
}
