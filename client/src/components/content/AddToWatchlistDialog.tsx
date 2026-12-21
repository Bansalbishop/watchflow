import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Calendar, Sparkles, Clock, ListEnd, Star } from 'lucide-react';
import { toast } from 'sonner';
import { Modal, Button, Input, Select, Textarea, Badge } from '@/components/ui/primitives';
import { api, getApiError } from '@/lib/api';
import { AddMode, WatchPriority } from '@/lib/types';

interface AddToWatchlistDialogProps {
  open: boolean;
  onClose: () => void;
  tmdbId: number;
  mediaType: 'movie' | 'tv';
  title: string;
  releaseDate?: string | null;
  franchiseName?: string | null;
  availableSeasons?: Array<{ season_number: number; name: string; episode_count: number; air_date: string | null }>;
}

export function AddToWatchlistDialog({
  open,
  onClose,
  tmdbId,
  mediaType,
  title,
  releaseDate,
  franchiseName,
  availableSeasons = [],
}: AddToWatchlistDialogProps) {
  const today = new Date().toISOString().slice(0, 10);
  const isUnreleased = Boolean(releaseDate && releaseDate > today);

  const [addMode, setAddMode] = useState<AddMode>(isUnreleased ? 'on_release' : 'auto');
  const [requestedDate, setRequestedDate] = useState('');
  const [priority, setPriority] = useState<WatchPriority>('normal');
  const [notes, setNotes] = useState('');
  const [selectedSeasons, setSelectedSeasons] = useState<number[]>(
    availableSeasons.length > 0 ? availableSeasons.map((s) => s.season_number) : []
  );
  const [submitting, setSubmitting] = useState(false);
  const queryClient = useQueryClient();

  const toggleSeason = (sn: number) => {
    setSelectedSeasons((prev) =>
      prev.includes(sn) ? prev.filter((x) => x !== sn) : [...prev, sn].sort((a, b) => a - b)
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addMode === 'specific_date' && !requestedDate) {
      toast.error('Please pick a specific date');
      return;
    }
    if (mediaType === 'tv' && availableSeasons.length > 0 && selectedSeasons.length === 0) {
      toast.error('Select at least one season to add');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        tmdbId,
        mediaType: mediaType === 'movie' ? 'movie' : 'tv_series',
        ...(mediaType === 'tv' ? { seasonNumbers: selectedSeasons } : {}),
        addMode,
        requestedDate: addMode === 'specific_date' ? requestedDate : null,
        priority,
        notes,
      };
      const { data } = await api.post('/watchlist', payload);
      const addedCount = data.data.items?.length || 1;
      toast.success(
        `Added ${addedCount > 1 ? `${addedCount} seasons of ` : ''}"${title}" & updated your schedule`
      );
      queryClient.invalidateQueries({ queryKey: ['watchlist'] });
      queryClient.invalidateQueries({ queryKey: ['schedule'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
    } catch (err) {
      toast.error(getApiError(err, 'Failed to add to watchlist'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Add to Watchlist`}
      description={title}
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {franchiseName && (
          <div className="flex items-center gap-2 rounded-lg border border-warm/25 bg-warm/5 px-3 py-2 text-xs text-warm">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>
              Franchise detected: <strong>{franchiseName}</strong>. Selected movies will be grouped
              into one uninterrupted sequence automatically.
            </span>
          </div>
        )}

        {isUnreleased && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            Official release date: <strong>{releaseDate}</strong>. WATCHFLOW will never schedule it
            before this date.
          </div>
        )}

        {mediaType === 'tv' && availableSeasons.length > 0 && (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-xs font-medium text-ink-muted">
                Seasons to Include (scheduled consecutive weekends)
              </label>
              <button
                type="button"
                onClick={() =>
                  setSelectedSeasons(
                    selectedSeasons.length === availableSeasons.length
                      ? []
                      : availableSeasons.map((s) => s.season_number)
                  )
                }
                className="text-xs text-accent hover:underline"
              >
                {selectedSeasons.length === availableSeasons.length ? 'Clear all' : 'Select all'}
              </button>
            </div>
            <div className="grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3">
              {availableSeasons.map((s) => {
                const checked = selectedSeasons.includes(s.season_number);
                return (
                  <button
                    key={s.season_number}
                    type="button"
                    onClick={() => toggleSeason(s.season_number)}
                    className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                      checked
                        ? 'border-accent bg-accent/15 text-white'
                        : 'border-border bg-bg-card text-ink-muted hover:text-ink'
                    }`}
                  >
                    <span className="truncate font-medium">S{s.season_number}</span>
                    <span className="text-[10px] opacity-75">{s.episode_count} ep</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-ink-muted">Scheduling Option</label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {[
              { id: 'auto', label: 'Automatic Schedule', desc: 'Smart Mon–Thu / Fri–Sun placement', icon: Sparkles },
              { id: 'specific_date', label: 'Specific Date', desc: 'Lock to a date you choose', icon: Calendar },
              { id: 'end_of_watchlist', label: 'End of Watchlist', desc: 'Queue after current schedule', icon: ListEnd },
              ...(isUnreleased
                ? [{ id: 'on_release', label: 'On Release Date', desc: `Wait until ${releaseDate}`, icon: Clock }]
                : []),
            ].map(({ id, label, desc, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setAddMode(id as AddMode)}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                  addMode === id
                    ? 'border-accent bg-accent/10 text-ink'
                    : 'border-border bg-bg-card text-ink-muted hover:bg-bg-hover'
                }`}
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <div>
                  <p className="text-xs font-semibold text-ink">{label}</p>
                  <p className="text-[11px] text-ink-dim">{desc}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {addMode === 'specific_date' && (
          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink-muted">
              Preferred Date {mediaType === 'movie' ? '(Mon–Thu recommended)' : '(Fri–Sun weekend)'}
            </label>
            <Input
              type="date"
              min={releaseDate && releaseDate > today ? releaseDate : today}
              value={requestedDate}
              onChange={(e) => setRequestedDate(e.target.value)}
            />
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink-muted">Priority</label>
            <Select value={priority} onChange={(e) => setPriority(e.target.value as WatchPriority)}>
              <option value="high">High Priority</option>
              <option value="normal">Normal</option>
              <option value="low">Low Priority</option>
            </Select>
          </div>
          <div className="flex items-end">
            <Badge className="h-10 w-full justify-center gap-1.5 text-xs">
              <Star className="h-3.5 w-3.5 text-amber-400" />
              {mediaType === 'movie' ? 'Movies: Mon – Thu' : 'TV: Fri – Sun (1/wknd)'}
            </Badge>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-ink-muted">Personal Notes (optional)</label>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Who recommended this, viewing order reminder, etc."
            className="min-h-[68px]"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Scheduling...' : 'Add & Auto-Schedule'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
