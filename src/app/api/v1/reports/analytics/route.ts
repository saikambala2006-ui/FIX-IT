import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, requireRole } from '@/lib/server-auth';
import { getDb } from '@/lib/server-db';

export async function GET(req: NextRequest) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['MANAGER', 'ADMIN']);
  if (forbidden) return forbidden;

  const db = getDb();
  const nowMs = Date.now();

  let projects: any[] = [];
  let tickets: any[] = [];
  let developers: any[] = [];

  if (auth.user.role === 'ADMIN') {
    projects = db.prepare('SELECT * FROM projects').all() as any[];
    tickets = db.prepare('SELECT * FROM tickets').all() as any[];
    developers = db.prepare("SELECT * FROM users WHERE role = 'DEVELOPER'").all() as any[];
  } else {
    projects = db.prepare('SELECT * FROM projects WHERE manager_id = ?').all(auth.user.id) as any[];
    const pIds = new Set(projects.map((p) => p.id));
    tickets = (db.prepare('SELECT * FROM tickets').all() as any[]).filter((t) => pIds.has(t.project_id));
    const devIds = new Set(tickets.map((t) => t.assigned_developer_id).filter(Boolean));
    developers = (db.prepare("SELECT * FROM users WHERE role = 'DEVELOPER'").all() as any[]).filter((d) => devIds.has(d.id));
  }

  const ticketIds = new Set(tickets.map((t) => t.id));
  const reviews = (db.prepare('SELECT * FROM reviews').all() as any[]).filter((r) => ticketIds.has(r.ticket_id));

  const byCategory: Record<string, number> = {};
  const byPriority: Record<string, number> = {};
  const byStatus: Record<string, number> = {};

  for (const t of tickets) {
    byCategory[t.category] = (byCategory[t.category] || 0) + 1;
    byPriority[t.priority] = (byPriority[t.priority] || 0) + 1;
    byStatus[t.status] = (byStatus[t.status] || 0) + 1;
  }

  const projectProgress = projects.map((p) => {
    const pTickets = tickets.filter((t) => t.project_id === p.id);
    const completed = pTickets.filter((t) => t.status === 'APPROVED').length;
    const total = pTickets.length;
    return {
      id: p.id,
      code: p.code,
      name: p.name,
      status: p.status,
      total_tickets: total,
      completed_tickets: completed,
      completion_rate: total > 0 ? Math.round((completed / total) * 100) : 0,
    };
  });

  const developerWorkload = developers.map((d) => {
    const dTickets = tickets.filter((t) => t.assigned_developer_id === d.id);
    return {
      id: d.id,
      name: d.name,
      email: d.email,
      assigned: dTickets.length,
      in_progress: dTickets.filter((t) => t.status === 'IN_PROGRESS').length,
      in_review: dTickets.filter((t) => t.status === 'IN_REVIEW').length,
      completed: dTickets.filter((t) => t.status === 'APPROVED').length,
    };
  });

  return NextResponse.json({
    summary: {
      total_projects: projects.length,
      total_tickets: tickets.length,
      completed_tickets: tickets.filter((t) => t.status === 'APPROVED').length,
      pending_tickets: tickets.filter((t) => t.status !== 'APPROVED').length,
      overdue_tickets: tickets.filter((t) => t.deadline && new Date(t.deadline).getTime() < nowMs && t.status !== 'APPROVED').length,
      approved_reviews: reviews.filter((r) => r.decision === 'APPROVED').length,
      rejected_reviews: reviews.filter((r) => r.decision === 'REJECTED').length,
    },
    by_category: byCategory,
    by_priority: byPriority,
    by_status: byStatus,
    project_progress: projectProgress,
    developer_workload: developerWorkload,
  });
}
