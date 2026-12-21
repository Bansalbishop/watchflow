import React, { useState, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download, Upload, FileJson, CheckCircle2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiError } from '@/lib/api';
import { Button, Card, Badge } from '@/components/ui/primitives';

interface ImportPreview {
  schemaVersion: string;
  exportedAt: string | null;
  counts: {
    watchlist: number;
    history: number;
    favourites: number;
    episodeProgress: number;
    scheduleDays: number;
    hasPreferences: boolean;
  };
  duplicates: {
    watchlistDuplicates: number;
    favouriteDuplicates: number;
  };
}

export function ImportExportPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [backupJson, setBackupJson] = useState<unknown>(null);
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [confirmedReplace, setConfirmedReplace] = useState(false);
  const [summary, setSummary] = useState<Record<string, number | string> | null>(null);
  const [loading, setLoading] = useState(false);
  const queryClient = useQueryClient();

  const handleExport = async () => {
    try {
      const { data } = await api.get('/backup/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `watchflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('JSON backup downloaded!');
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSummary(null);
    setConfirmedReplace(false);
    setFileName(file.name);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      setBackupJson(parsed);

      const { data } = await api.post('/backup/import', {
        backup: parsed,
        dryRun: true,
      });
      setPreview(data.data.preview);
      toast.success('Backup validated — review preview below');
    } catch (err) {
      setBackupJson(null);
      setPreview(null);
      toast.error(getApiError(err, 'Invalid JSON backup file'));
    }
  };

  const executeImport = async () => {
    if (!backupJson) return;
    if (mode === 'replace' && !confirmedReplace) {
      toast.error('Please confirm before replacing your entire library');
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post('/backup/import', {
        backup: backupJson,
        mode,
        dryRun: false,
        confirmed: mode === 'replace' ? confirmedReplace : true,
      });
      setSummary(data.data.summary);
      setPreview(null);
      setBackupJson(null);
      queryClient.invalidateQueries();
      toast.success('Import completed & schedule regenerated!');
    } catch (err) {
      toast.error(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">Import / Export</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Download a complete versioned JSON backup of your library or restore from a file.
        </p>
      </div>

      {/* Export */}
      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-bg-elevated text-accent">
            <FileJson className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-ink">Export JSON Backup</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Includes watchlist, history, favourites, ratings, reviews, schedule, episode progress
              &amp; preferences (Schema v1.0.0).
            </p>
          </div>
        </div>
        <Button onClick={handleExport}>
          <Download className="h-4 w-4" /> Download Backup
        </Button>
      </Card>

      {/* Import */}
      <Card className="space-y-5">
        <div>
          <h2 className="font-display text-base font-bold text-ink">Import JSON Backup</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Files are validated and checked for duplicate TMDB IDs before modifying your account.
          </p>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-border bg-bg-elevated px-6 py-10 text-center transition-colors hover:border-accent/60 hover:bg-bg-hover"
        >
          <Upload className="mb-3 h-7 w-7 text-accent" />
          <p className="text-sm font-medium text-ink">
            {fileName ? `Selected: ${fileName}` : 'Click to upload a WATCHFLOW JSON file'}
          </p>
          <p className="mt-1 text-xs text-ink-dim">Versioned JSON backup (.json)</p>
        </button>

        {preview && (
          <div className="space-y-4 rounded-xl border border-border bg-bg-elevated p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-ink">Import Preview</h3>
              <Badge variant="success">Schema v{preview.schemaVersion}</Badge>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div className="rounded-lg bg-bg-card p-3">
                <p className="text-ink-dim">Watchlist</p>
                <p className="mt-1 text-lg font-bold text-ink">{preview.counts.watchlist}</p>
              </div>
              <div className="rounded-lg bg-bg-card p-3">
                <p className="text-ink-dim">History</p>
                <p className="mt-1 text-lg font-bold text-ink">{preview.counts.history}</p>
              </div>
              <div className="rounded-lg bg-bg-card p-3">
                <p className="text-ink-dim">Favourites</p>
                <p className="mt-1 text-lg font-bold text-ink">{preview.counts.favourites}</p>
              </div>
              <div className="rounded-lg bg-bg-card p-3">
                <p className="text-ink-dim">Duplicates</p>
                <p className="mt-1 text-lg font-bold text-amber-400">
                  {preview.duplicates.watchlistDuplicates + preview.duplicates.favouriteDuplicates}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setMode('merge');
                  setConfirmedReplace(false);
                }}
                className={`rounded-lg border px-4 py-2 text-xs font-medium ${
                  mode === 'merge'
                    ? 'border-accent bg-accent/15 text-white'
                    : 'border-border bg-bg-card text-ink-muted'
                }`}
              >
                Merge (Skip Duplicates)
              </button>
              <button
                type="button"
                onClick={() => setMode('replace')}
                className={`rounded-lg border px-4 py-2 text-xs font-medium ${
                  mode === 'replace'
                    ? 'border-red-500 bg-red-500/20 text-red-100'
                    : 'border-border bg-bg-card text-ink-muted'
                }`}
              >
                Replace Entire Library
              </button>
            </div>

            {mode === 'replace' && (
              <label className="flex items-start gap-2.5 rounded-lg border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-200">
                <input
                  type="checkbox"
                  checked={confirmedReplace}
                  onChange={(e) => setConfirmedReplace(e.target.checked)}
                  className="mt-0.5 accent-red-500"
                />
                <span>
                  <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />I understand this will
                  permanently replace my existing watchlist, history, favourites, and schedule.
                </span>
              </label>
            )}

            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                onClick={() => {
                  setPreview(null);
                  setBackupJson(null);
                  setFileName('');
                }}
              >
                Cancel
              </Button>
              <Button onClick={executeImport} disabled={loading}>
                {loading ? 'Importing...' : `Confirm ${mode === 'replace' ? 'Replace' : 'Merge'} Import`}
              </Button>
            </div>
          </div>
        )}

        {summary && (
          <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-100">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div className="space-y-1">
              <p className="font-semibold">Import Complete ({String(summary.mode)})</p>
              <p>
                Added {String(summary.watchlistAdded)} watchlist item(s) (skipped{' '}
                {String(summary.watchlistSkipped)} dup), {String(summary.favouritesAdded)}{' '}
                favourite(s), {String(summary.historyAdded)} history record(s).
              </p>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
