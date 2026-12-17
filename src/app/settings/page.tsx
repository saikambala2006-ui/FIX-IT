'use client';

import { useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { apiFetch } from '@/lib/api';
import { AppSetting } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Settings } from 'lucide-react';

export default function SettingsPage() {
  const [settings, setSettings] = useState<AppSetting[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const items = await apiFetch<AppSetting[]>('/settings');
      setSettings(items);
      const map: Record<string, string> = {};
      items.forEach((s) => {
        map[s.key] = s.value;
      });
      setDrafts(map);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (key: string) => {
    setError(null);
    setSavedKey(null);
    try {
      await apiFetch('/settings', {
        method: 'PATCH',
        body: JSON.stringify({ key, value: drafts[key] }),
      });
      setSavedKey(key);
      await loadSettings();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save setting');
    }
  };

  return (
    <AppShell allowedRoles={['ADMIN']}>
      <div className="space-y-6 animate-fade-in max-w-3xl">
        <div className="pb-2 border-b border-border">
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Settings className="w-5 h-5" />
            Application Settings
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Configure company-wide FIX IT platform parameters.
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
            {error}
          </div>
        )}

        {loading ? (
          <div className="h-40 rounded-xl border border-border bg-muted/40 animate-pulse" />
        ) : (
          <div className="rounded-xl border border-border bg-card divide-y divide-border">
            {settings.map((s) => (
              <div key={s.key} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-mono font-semibold">{s.key}</p>
                  {s.description && <p className="text-xs text-muted-foreground mt-0.5">{s.description}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    value={drafts[s.key] ?? ''}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [s.key]: e.target.value }))}
                    className="h-8 w-48 text-xs"
                  />
                  <Button size="sm" className="h-8 text-xs" onClick={() => handleSave(s.key)}>
                    {savedKey === s.key ? 'Saved' : 'Save'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
