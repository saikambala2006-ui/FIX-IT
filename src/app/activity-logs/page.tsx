'use client';

import { useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { apiFetch } from '@/lib/api';
import { ActivityLog } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Activity } from 'lucide-react';

export default function ActivityLogsPage() {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<ActivityLog[]>('/activity-logs')
      .then(setLogs)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell allowedRoles={['ADMIN']}>
      <div className="space-y-6 animate-fade-in">
        <div className="pb-2 border-b border-border">
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Activity className="w-5 h-5" />
            Company Activity Logs
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Audit trail of logins, account changes, projects, tickets, submissions, and reviews.
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
            {error}
          </div>
        )}

        {loading ? (
          <div className="h-48 rounded-xl border border-border bg-muted/40 animate-pulse" />
        ) : (
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/30 text-muted-foreground">
                  <tr>
                    <th className="p-3 font-medium">Timestamp</th>
                    <th className="p-3 font-medium">Actor</th>
                    <th className="p-3 font-medium">Action</th>
                    <th className="p-3 font-medium">Entity</th>
                    <th className="p-3 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {logs.map((l) => (
                    <tr key={l.id} className="hover:bg-muted/20">
                      <td className="p-3 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                        {new Date(l.created_at).toLocaleString()}
                      </td>
                      <td className="p-3 font-medium">{l.actor?.name || 'System'}</td>
                      <td className="p-3">
                        <Badge variant="outline" className="font-mono text-[10px]">{l.action}</Badge>
                      </td>
                      <td className="p-3 font-mono text-[11px]">{l.entity_type}</td>
                      <td className="p-3 text-muted-foreground">{l.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
