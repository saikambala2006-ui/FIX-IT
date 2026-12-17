'use client';

import { useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { apiFetch } from '@/lib/api';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { BarChart3 } from 'lucide-react';

interface AnalyticsResponse {
  summary: {
    total_projects: number;
    total_tickets: number;
    completed_tickets: number;
    pending_tickets: number;
    overdue_tickets: number;
    approved_reviews: number;
    rejected_reviews: number;
  };
  by_category: Record<string, number>;
  by_priority: Record<string, number>;
  by_status: Record<string, number>;
  project_progress: Array<{
    id: string;
    code: string;
    name: string;
    status: string;
    total_tickets: number;
    completed_tickets: number;
    completion_rate: number;
  }>;
  developer_workload: Array<{
    id: string;
    name: string;
    email: string;
    assigned: number;
    in_progress: number;
    in_review: number;
    completed: number;
  }>;
}

export default function ReportsPage() {
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<AnalyticsResponse>('/reports/analytics')
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell allowedRoles={['ADMIN', 'MANAGER']}>
      <div className="space-y-6 animate-fade-in">
        <div className="pb-2 border-b border-border">
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <BarChart3 className="w-5 h-5" />
            Engineering Reports &amp; Analytics
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Real-time database metrics for project progress, ticket distribution, review outcomes, and developer workload.
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
            {error}
          </div>
        )}

        {loading || !data ? (
          <div className="h-64 rounded-xl border border-border bg-muted/40 animate-pulse" />
        ) : (
          <>
            {/* Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {[
                { label: 'Projects', val: data.summary.total_projects },
                { label: 'Total Tickets', val: data.summary.total_tickets },
                { label: 'Completed', val: data.summary.completed_tickets },
                { label: 'Pending', val: data.summary.pending_tickets },
                { label: 'Overdue', val: data.summary.overdue_tickets },
                { label: 'Approved Reviews', val: data.summary.approved_reviews },
                { label: 'Rejected Reviews', val: data.summary.rejected_reviews },
              ].map((s) => (
                <div key={s.label} className="rounded-xl border border-border bg-card p-4">
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{s.label}</div>
                  <div className="text-2xl font-bold mt-1">{s.val}</div>
                </div>
              ))}
            </div>

            {/* Breakdown Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                { title: 'Tickets by Status', map: data.by_status },
                { title: 'Tickets by Priority', map: data.by_priority },
                { title: 'Tickets by Category', map: data.by_category },
              ].map((section) => (
                <div key={section.title} className="rounded-xl border border-border bg-card p-5 space-y-3">
                  <h2 className="text-sm font-semibold">{section.title}</h2>
                  {Object.keys(section.map).length === 0 ? (
                    <p className="text-xs text-muted-foreground">No data available.</p>
                  ) : (
                    <div className="space-y-2">
                      {Object.entries(section.map).map(([k, v]) => (
                        <div key={k} className="flex items-center justify-between text-xs">
                          <Badge variant="outline" className="font-mono text-[10px]">{k}</Badge>
                          <span className="font-semibold">{v}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Project Progress & Developer Workload */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-xl border border-border bg-card p-5 space-y-4">
                <h2 className="text-base font-semibold">Project Progress</h2>
                <div className="space-y-4">
                  {data.project_progress.map((p) => (
                    <div key={p.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium">
                          <span className="font-mono text-muted-foreground mr-1.5">{p.code}</span>
                          {p.name}
                        </span>
                        <span className="text-muted-foreground">
                          {p.completed_tickets}/{p.total_tickets} ({p.completion_rate}%)
                        </span>
                      </div>
                      <Progress value={p.completion_rate} className="h-2" />
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card p-5 space-y-4">
                <h2 className="text-base font-semibold">Developer Workload</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border text-muted-foreground">
                      <tr>
                        <th className="py-2 font-medium">Developer</th>
                        <th className="py-2 font-medium text-right">Assigned</th>
                        <th className="py-2 font-medium text-right">In Progress</th>
                        <th className="py-2 font-medium text-right">In Review</th>
                        <th className="py-2 font-medium text-right">Completed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {data.developer_workload.map((d) => (
                        <tr key={d.id}>
                          <td className="py-2.5 font-medium">{d.name}</td>
                          <td className="py-2.5 text-right">{d.assigned}</td>
                          <td className="py-2.5 text-right">{d.in_progress}</td>
                          <td className="py-2.5 text-right">{d.in_review}</td>
                          <td className="py-2.5 text-right font-semibold">{d.completed}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
