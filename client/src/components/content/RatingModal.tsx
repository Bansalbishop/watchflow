import React, { useState, useEffect } from 'react';
import { Star } from 'lucide-react';
import { Modal, Button, Textarea } from '@/components/ui/primitives';

export function RatingModal({
  open,
  onClose,
  title,
  initialRating,
  initialReview,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  initialRating: number | null;
  initialReview: string;
  onSave: (rating: number | null, review: string) => Promise<void>;
}) {
  const [rating, setRating] = useState<number>(initialRating ?? 8);
  const [review, setReview] = useState(initialReview || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setRating(initialRating ?? 8);
    setReview(initialReview || '');
  }, [initialRating, initialReview, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(rating, review);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Rate & Review" description={title} maxWidth="max-w-md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-medium text-ink-muted">Your Rating</label>
            <span className="font-display text-lg font-bold text-amber-400">
              {rating.toFixed(1)} / 10
            </span>
          </div>
          <input
            type="range"
            min={0.5}
            max={10}
            step={0.5}
            value={rating}
            onChange={(e) => setRating(Number(e.target.value))}
            className="w-full accent-accent"
          />
          <div className="mt-2 flex items-center gap-1">
            {Array.from({ length: 10 }, (_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setRating(idx + 1)}
                className="p-0.5"
              >
                <Star
                  className={`h-4 w-4 ${
                    idx + 1 <= rating ? 'fill-amber-400 text-amber-400' : 'text-zinc-700'
                  }`}
                />
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-ink-muted">Review</label>
          <Textarea
            value={review}
            onChange={(e) => setReview(e.target.value)}
            placeholder="Share your thoughts..."
          />
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save Review'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
