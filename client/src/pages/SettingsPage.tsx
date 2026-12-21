import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Shield, Save, AlertTriangle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiError } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import { Button, Card, Input, Select, Switch } from '@/components/ui/primitives';

const DAYS = [
  { val: 1, label: 'Mon' },
  { val: 2, label: 'Tue' },
  { val: 3, label: 'Wed' },
  { val: 4, label: 'Thu' },
  { val: 5, label: 'Fri' },
  { val: 6, label: 'Sat' },
  { val: 0, label: 'Sun' },
];

export function SettingsPage() {
  const { user, setUser, logout } = useAuthStore();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [timezone, setTimezone] = useState(user?.timezone || 'UTC');
  const [startDate, setStartDate] = useState(user?.preferences?.startDate || '');
  const [autoReschedule, setAutoReschedule] = useState(user?.preferences?.autoReschedule ?? true);
  const [paused, setPaused] = useState(user?.preferences?.paused ?? false);
  const [excludedDays, setExcludedDays] = useState<number[]>(user?.preferences?.excludedDays || []);
  const [franchiseReleaseMode, setFranchiseReleaseMode] = useState<'wait_for_release' | 'released_first'>(
    user?.preferences?.franchiseReleaseMode || 'released_first'
  );
  const [missedReminders, setMissedReminders] = useState(
    user?.preferences?.notifications?.missedReminders ?? true
  );
  const [releaseAlerts, setReleaseAlerts] = useState(
    user?.preferences?.notifications?.releaseAlerts ?? true
  );
  const [dailyDigest, setDailyDigest] = useState(
    user?.preferences?.notifications?.dailyDigest ?? false
  );
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setTimezone(user.timezone);
    setStartDate(user.preferences?.startDate || '');
    setAutoReschedule(user.preferences?.autoReschedule ?? true);
    setPaused(user.preferences?.paused ?? false);
    setExcludedDays(user.preferences?.excludedDays || []);
    setFranchiseReleaseMode(user.preferences?.franchiseReleaseMode || 'released_first');
  }, [user]);

  const toggleExcluded = (day: number) => {
    setExcludedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const saveSettings = async (rebuildAfter = true) => {
    setSaving(true);
    try {
      const { data } = await api.patch('/auth/me', {
        name,
        timezone,
        preferences: {
          startDate: startDate || null,
          autoReschedule,
          paused,
          excludedDays,
          franchiseReleaseMode,
          notifications: { missedReminders, releaseAlerts, dailyDigest },
        },
      });
      setUser(data.data.user);
      if (rebuildAfter) {
        await api.post('/schedule/generate');
        queryClient.invalidateQueries({ queryKey: ['schedule'] });
        queryClient.invalidateQueries({ queryKey: ['watchlist'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      }
      toast.success('Settings saved & schedule updated');
    } catch (err) {
      toast.error(getApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwSaving(true);
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      toast.success('Password changed successfully');
    } catch (err) {
      toast.error(getApiError(err));
    } finally {
      setPwSaving(false);
    }
  };

  const deleteAccount = async () => {
    const ok = window.confirm(
      'Permanently delete your WATCHFLOW account and all watchlist, history, and schedule data?'
    );
    if (!ok) return;
    try {
      await api.delete('/auth/account');
      await logout();
      toast.success('Account deleted');
      navigate('/');
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">Settings</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Configure your profile, scheduling engine rules, and account security.
        </p>
      </div>

      {/* Profile */}
      <Card className="space-y-4">
        <h2 className="font-display text-base font-bold text-ink">Profile &amp; Timezone</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink-muted">Display Name</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink-muted">Timezone</label>
            <Input value={timezone} onChange={(e) => setTimezone(e.target.value)} placeholder="Asia/Kolkata" />
          </div>
        </div>
      </Card>

      {/* Scheduling Engine */}
      <Card className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-ink">Intelligent Scheduling Engine</h2>
            <p className="text-xs text-ink-muted">
              Movies run Mon–Thu, TV seasons occupy Fri–Sun (1 season per weekend).
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => saveSettings(true)} disabled={saving}>
            <RefreshCw className="h-3.5 w-3.5" /> Save &amp; Regenerate
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink-muted">
              Preferred Start Date
            </label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink-muted">
              Franchise Unreleased Sequel Mode
            </label>
            <Select
              value={franchiseReleaseMode}
              onChange={(e) =>
                setFranchiseReleaseMode(e.target.value as 'wait_for_release' | 'released_first')
              }
            >
              <option value="released_first">Schedule Released First, Append Sequel</option>
              <option value="wait_for_release">Wait for Release (Hold Entire Block)</option>
            </Select>
          </div>
        </div>

        <div className="space-y-3 border-t border-border pt-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-ink">Auto-Reschedule Missed Days</p>
              <p className="text-xs text-ink-dim">
                Shifts missed items and dependent franchise sequences forward automatically.
              </p>
            </div>
            <Switch checked={autoReschedule} onCheckedChange={setAutoReschedule} />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-ink">Pause Scheduling</p>
              <p className="text-xs text-ink-dim">
                Freezes your current schedule without moving items automatically.
              </p>
            </div>
            <Switch checked={paused} onCheckedChange={setPaused} />
          </div>
        </div>

        <div className="border-t border-border pt-4">
          <label className="mb-2 block text-xs font-medium text-ink-muted">
            Excluded Days (never schedule content on these days)
          </label>
          <div className="flex flex-wrap gap-2">
            {DAYS.map((d) => {
              const excluded = excludedDays.includes(d.val);
              return (
                <button
                  key={d.val}
                  type="button"
                  onClick={() => toggleExcluded(d.val)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    excluded
                      ? 'border-red-500/50 bg-red-500/15 text-red-200 line-through'
                      : 'border-border bg-bg-elevated text-ink-muted hover:text-ink'
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3 border-t border-border pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-dim">
            Notification Preferences
          </h3>
          <div className="flex items-center justify-between">
            <span className="text-sm text-ink">Missed item reminders</span>
            <Switch checked={missedReminders} onCheckedChange={setMissedReminders} />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-ink">Upcoming release alerts</span>
            <Switch checked={releaseAlerts} onCheckedChange={setReleaseAlerts} />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-ink">Daily viewing digest</span>
            <Switch checked={dailyDigest} onCheckedChange={setDailyDigest} />
          </div>
        </div>

        <div className="flex justify-end">
          <Button onClick={() => saveSettings(true)} disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save All Changes'}
          </Button>
        </div>
      </Card>

      {/* Password Security */}
      <Card className="space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-accent" />
          <h2 className="font-display text-base font-bold text-ink">Change Password</h2>
        </div>
        <form onSubmit={changePassword} className="grid gap-3 sm:grid-cols-3">
          <Input
            type="password"
            required
            placeholder="Current password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
          <Input
            type="password"
            required
            minLength={8}
            placeholder="New password (8+ chars)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <Button type="submit" variant="secondary" disabled={pwSaving}>
            {pwSaving ? 'Updating...' : 'Update Password'}
          </Button>
        </form>
      </Card>

      {/* Danger Zone */}
      <Card className="flex flex-col gap-3 border-red-900/50 bg-red-950/20 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
          <div>
            <h3 className="font-display text-sm font-bold text-red-200">Delete Account</h3>
            <p className="text-xs text-red-300/75">
              Permanently erases your watchlist, schedule, ratings, and watch history.
            </p>
          </div>
        </div>
        <Button variant="danger" onClick={deleteAccount}>
          Delete Account
        </Button>
      </Card>
    </div>
  );
}
