'use client';

import { useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { useAuthStore } from '@/lib/store';
import { apiFetch } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { User as UserIcon, KeyRound } from 'lucide-react';

export default function ProfilePage() {
  const { user } = useAuthStore();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setMessage('Password updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update password');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6 animate-fade-in max-w-2xl">
        <div className="pb-2 border-b border-border">
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <UserIcon className="w-5 h-5" />
            Profile &amp; Security
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Your FIX IT account details and password management.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold">{user?.name}</h2>
              <p className="text-xs text-muted-foreground">{user?.email}</p>
            </div>
            <Badge variant="outline" className="font-mono text-xs">{user?.role}</Badge>
          </div>
          {user?.job_title && (
            <p className="text-xs text-muted-foreground">Title: <strong className="text-foreground">{user.job_title}</strong></p>
          )}
          {(user?.technologies?.length || 0) > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {user?.technologies.map((t) => (
                <Badge key={t} variant="secondary" className="text-[10px] font-mono">{t}</Badge>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <KeyRound className="w-4 h-4" /> Change Password
          </h2>
          {message && (
            <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs font-medium">{message}</div>
          )}
          {error && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">{error}</div>
          )}
          <form onSubmit={handleChangePassword} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="cur-pw" className="text-xs">Current Password</Label>
              <Input
                id="cur-pw"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="new-pw" className="text-xs">New Password (min 8 characters)</Label>
              <Input
                id="new-pw"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
              />
            </div>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? 'Updating...' : 'Update Password'}
            </Button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
