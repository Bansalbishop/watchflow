import React, { useEffect, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useUIStore } from '@/store/useUIStore';

export function TrailerModal() {
  const { trailer, setTrailerKey, closeTrailer } = useUIStore();
  const [useNoCookie, setUseNoCookie] = useState(true);

  useEffect(() => {
    if (!trailer.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTrailer();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [trailer.open, closeTrailer]);

  const activeVideo = trailer.videos.find((v) => v.key === trailer.youtubeKey);
  const embedHost = useNoCookie ? 'https://www.youtube-nocookie.com' : 'https://www.youtube.com';
  const embedSrc = trailer.youtubeKey
    ? `${embedHost}/embed/${encodeURIComponent(trailer.youtubeKey)}?autoplay=1&rel=0&playsinline=1`
    : '';
  const watchUrl = trailer.youtubeKey
    ? `https://www.youtube.com/watch?v=${encodeURIComponent(trailer.youtubeKey)}`
    : '';

  return (
    <AnimatePresence>
      {trailer.open && trailer.youtubeKey && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-8">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeTrailer}
            className="absolute inset-0 bg-black/90 backdrop-blur-md"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 w-full max-w-5xl overflow-hidden rounded-2xl border border-border bg-black shadow-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-bg-elevated px-5 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="h-2 w-2 shrink-0 rounded-full bg-accent" />
                <p className="truncate font-display text-sm font-semibold text-ink">
                  {trailer.title} — {activeVideo?.name || 'Trailer'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setUseNoCookie((v) => !v)}
                  className="rounded-lg border border-border bg-bg-card px-2.5 py-1 text-[11px] font-medium text-ink-muted hover:text-ink"
                  title="Switch YouTube embed domain if video is blocked"
                >
                  {useNoCookie ? 'Try standard player' : 'Try privacy player'}
                </button>
                <a
                  href={watchUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-bg-card px-2.5 py-1 text-[11px] font-medium text-ink hover:bg-bg-hover"
                >
                  YouTube <ExternalLink className="h-3 w-3" />
                </a>
                <button
                  onClick={closeTrailer}
                  className="rounded-lg p-1.5 text-ink-muted hover:bg-bg-hover hover:text-ink"
                  aria-label="Close trailer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="aspect-video w-full bg-black">
              <iframe
                key={`${trailer.youtubeKey}-${useNoCookie}`}
                src={embedSrc}
                title={trailer.title}
                className="h-full w-full border-0"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>

            {trailer.videos.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto border-t border-border/70 bg-bg-elevated px-4 py-2.5">
                {trailer.videos.map((v) => (
                  <button
                    key={v.id || v.key}
                    onClick={() => setTrailerKey(v.key)}
                    className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                      v.key === trailer.youtubeKey
                        ? 'border-accent bg-accent/15 text-white'
                        : 'border-border bg-bg-card text-ink-muted hover:text-ink'
                    }`}
                  >
                    <span className="font-medium">{v.type}</span>
                    {v.name ? ` · ${v.name.slice(0, 32)}${v.name.length > 32 ? '…' : ''}` : ''}
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
