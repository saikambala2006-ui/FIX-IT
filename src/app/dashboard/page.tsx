'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/app-shell';
import { useAuthStore } from '@/lib/store';
import { apiFetch } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Briefcase, Bug, CheckCircle2, Clock, AlertCircle,
  Users, FolderKanban, GitPullRequest, XCircle, ArrowRight, Activity
} from 'lucide-react';

interface DashboardResponse {
  role: 'ADMIN' | 'MANAGER' | 'DEVELOPER';
  stats: Record<string, number>;
  recent_projects?: Array<{ id: string; code: string; name: string; status: string }>;
  recent_tickets?: Array<{
    id: string;
    ticket_key: string;
    title: string;
    status: string;
    priority: string;
    project_name?: string | null;
    assigned_developer?: string | null;
    created_at: string;
  }>;
  upcoming_deadlines?: Array<{
    id: string;
    ticket_key: string;
    title: string;
    status: string;
    priority: string;
    deadline: string;
    project_name?: string | null;
  }>;
  recent_activity: Array<{
    id: string;
    action: string;
    details: string;
    actor_name: string;
    created_at: string;
  }>;
}

export default function DashboardPage() {
  const { user } = useAuthStore();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<DashboardResponse>('/reports/dashboard')
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const stats = data?.stats || {};

  const cards =
    user?.role === 'ADMIN'
      ? [
          { label: 'Total Developers', value: stats.total_developers ?? 0, icon: Users },
          { label: 'Total Managers', value: stats.total_managers ?? 0, icon: Briefcase },
          { label: 'Total Projects', value: stats.total_projects ?? 0, icon: FolderKanban },
          { label: 'Total Tickets', value: stats.total_tickets ?? 0, icon: Bug },
          { label: 'Open Tickets', value: stats.open_tickets ?? 0, icon: AlertCircle },
          { label: 'In Progress', value: stats.in_progress_tickets ?? 0, icon: Clock },
          { label: 'Pending Reviews', value: stats.pending_reviews ?? 0, icon: GitPullRequest },
          { label: 'Approved Tickets', value: stats.approved_tickets ?? 0, icon: CheckCircle2 },
          { label: 'Rejected Submissions', value: stats.rejected_submissions ?? 0, icon: XCircle },
        ]
      : user?.role === 'MANAGER'
      ? [
          { label: 'Projects Managed', value: stats.projects_managed ?? 0, icon: FolderKanban },
          { label: 'Assigned Developers', value: stats.assigned_developers ?? 0, icon: Users },
          { label: 'Total Tickets', value: stats.total_tickets ?? 0, icon: Bug },
          { label: 'Open Tickets', value: stats.open_tickets ?? 0, icon: AlertCircle },
          { label: 'In Progress', value: stats.in_progress_tickets ?? 0, icon: Clock },
          { label: 'Pending Reviews', value: stats.pending_reviews ?? 0, icon: GitPullRequest },
          { label: 'Approved Tickets', value: stats.approved_tickets ?? 0, icon: CheckCircle2 },
          { label: 'Rejected Submissions', value: stats.rejected_submissions ?? 0, icon: XCircle },
          { label: 'Overdue Tickets', value: stats.overdue_tickets ?? 0, icon: AlertCircle },
        ]
      : [
          { label: 'Assigned Projects', value: stats.assigned_projects ?? 0, icon: FolderKanban },
          { label: 'Total Assigned Tickets', value: stats.total_assigned_tickets ?? 0, icon: Bug },
          { label: 'Open Tickets', value: stats.open_tickets ?? 0, icon: AlertCircle },
          { label: 'In Progress', value: stats.in_progress_tickets ?? 0, icon: Clock },
          { label: 'Pending Review', value: stats.pending_review ?? 0, icon: GitPullRequest },
          { label: 'Approved Submissions', value: stats.approved_submissions ?? 0, icon: CheckCircle2 },
          { label: 'Rejected Submissions', value: stats.rejected_submissions ?? 0, icon: XCircle },
        ];

  return (
    <AppShell>
      <div className="space-y-8 animate-fade-in">
        {/* Top Welcome Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-border">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h1 className="text-2xl font-bold tracking-tight">
                Welcome back, {user?.name?.split(' ')[0] || 'User'}
              </h1>
              <Badge variant="outline" className="text-xs uppercase font-mono">
                {user?.role}
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground">
              {user?.role === 'ADMIN'
                ? 'Company-wide engineering overview across projects, tickets, and team activity.'
                : user?.role === 'MANAGER'
                ? 'Manage your software projects, assign tickets, and review developer submissions.'
                : 'View your assigned projects, active tickets, deadlines, and review feedback.'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link href="/projects">
              <Button variant="outline" size="sm" className="h-9 text-xs">
                Projects
              </Button>
            </Link>
            <Link href="/tasks">
              <Button size="sm" className="h-9 text-xs font-semibold shadow-xs">
                {user?.role === 'DEVELOPER' ? 'My Tickets' : 'Manage Tickets'}
                <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
              </Button>
            </Link>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            {error}
          </div>
        )}

        {/* Stats Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="h-28 rounded-xl border border-border bg-muted/40 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 stagger-children">
            {cards.map((c) => (
              <div key={c.label} className="rounded-xl border border-border p-5 bg-card flex flex-col justify-between">
                <div className="flex items-center justify-between text-muted-foreground mb-2">
                  <span className="text-xs font-medium uppercase tracking-wider">{c.label}</span>
                  <c.icon className="w-4 h-4 text-foreground" />
                </div>
                <div className="text-3xl font-extrabold tracking-tight">{c.value}</div>
              </div>
            ))}
          </div>
        )}

        {/* Bottom Two-Column Section */}
        {(data?.recent_projects?.length || 0) > 0 && (
          <div className="rounded-xl border border-border bg-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Demo &amp; Recent Projects</h2>
              <Link href="/projects" className="text-xs text-muted-foreground hover:text-foreground">View all →</Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data?.recent_projects?.map((project) => (
                <Link key={project.id} href="/projects" className="rounded-lg border border-border p-4 hover:bg-muted/30 transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold">{project.code}</span>
                    <Badge variant="outline" className="text-[10px]">{project.status}</Badge>
                  </div>
                  <p className="mt-2 text-sm font-medium">{project.name}</p>
                </Link>
              ))}
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: Recent Tickets or Upcoming Deadlines */}
          <div className="rounded-xl border border-border bg-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">
                {user?.role === 'DEVELOPER' ? 'Upcoming Deadlines' : 'Recently Created Tickets'}
              </h2>
              <Link href="/tasks" className="text-xs text-muted-foreground hover:text-foreground">
                View all →
              </Link>
            </div>

            {user?.role === 'DEVELOPER' ? (
              (data?.upcoming_deadlines?.length || 0) === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">No upcoming deadlines.</p>
              ) : (
                <div className="divide-y divide-border">
                  {data?.upcoming_deadlines?.map((t) => (
                    <Link
                      key={t.id}
                      href={`/workspace?ticketId=${t.id}`}
                      className="py-3 flex items-center justify-between gap-3 hover:bg-muted/30 px-2 rounded-md transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold">{t.ticket_key}</span>
                          <Badge variant="outline" className="text-[10px]">{t.priority}</Badge>
                        </div>
                        <p className="text-xs font-medium truncate mt-0.5">{t.title}</p>
                      </div>
                      <span className="text-[11px] text-muted-foreground shrink-0">
                        Due {new Date(t.deadline).toLocaleDateString()}
                      </span>
                    </Link>
                  ))}
                </div>
              )
            ) : (data?.recent_tickets?.length || 0) === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">No tickets created yet.</p>
            ) : (
              <div className="divide-y divide-border">
                {data?.recent_tickets?.map((t) => (
                  <Link
                    key={t.id}
                    href={`/workspace?ticketId=${t.id}`}
                    className="py-3 flex items-center justify-between gap-3 hover:bg-muted/30 px-2 rounded-md transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold">{t.ticket_key}</span>
                        <Badge variant="outline" className="text-[10px]">{t.status}</Badge>
                        <Badge variant="secondary" className="text-[10px]">{t.priority}</Badge>
                      </div>
                      <p className="text-xs font-medium truncate mt-0.5">{t.title}</p>
                    </div>
                    <span className="text-[11px] text-muted-foreground shrink-0">
                      {t.assigned_developer || 'Unassigned'}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Right: Recent Activity */}
          <div className="rounded-xl border border-border bg-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold flex items-center gap-2">
                <Activity className="w-4 h-4" />
                Recent Activity
              </h2>
              {user?.role === 'ADMIN' && (
                <Link href="/activity-logs" className="text-xs text-muted-foreground hover:text-foreground">
                  Full audit log →
                </Link>
              )}
            </div>

            {(data?.recent_activity?.length || 0) === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">No recent activity recorded.</p>
            ) : (
              <div className="divide-y divide-border">
                {data?.recent_activity.map((a) => (
                  <div key={a.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono text-[11px] font-semibold">{a.action}</span>
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(a.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">{a.details}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
