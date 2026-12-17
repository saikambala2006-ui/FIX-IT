import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/server-auth';
import { getDb } from '@/lib/server-db';

export async function GET(req: NextRequest) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;

  const db = getDb();
  const nowMs = Date.now();
  const isOverdue = (t: any) => Boolean(t.deadline && new Date(t.deadline).getTime() < nowMs && t.status !== 'APPROVED');

  if (auth.user.role === 'ADMIN') {
    const totalDevs = (db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'DEVELOPER' AND is_active = 1").get() as { cnt: number }).cnt;
    const totalMgrs = (db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'MANAGER' AND is_active = 1").get() as { cnt: number }).cnt;
    const totalProjects = (db.prepare('SELECT COUNT(*) as cnt FROM projects').get() as { cnt: number }).cnt;
    const tickets = db.prepare('SELECT * FROM tickets ORDER BY created_at DESC').all() as any[];
    const rejectedSubs = (db.prepare("SELECT COUNT(*) as cnt FROM submissions WHERE status = 'REJECTED'").get() as { cnt: number }).cnt;
    const logs = db.prepare('SELECT a.*, u.name as actor_name FROM activity_logs a LEFT JOIN users u ON u.id = a.actor_id ORDER BY a.created_at DESC LIMIT 10').all() as any[];

    const projMap = new Map((db.prepare('SELECT id, name FROM projects').all() as any[]).map((p) => [p.id, p.name]));
    const userMap = new Map((db.prepare('SELECT id, name FROM users').all() as any[]).map((u) => [u.id, u.name]));

    return NextResponse.json({
      role: 'ADMIN',
      stats: {
        total_developers: totalDevs,
        total_managers: totalMgrs,
        total_projects: totalProjects,
        total_tickets: tickets.length,
        open_tickets: tickets.filter((t) => t.status === 'OPEN' || t.status === 'ASSIGNED').length,
        in_progress_tickets: tickets.filter((t) => t.status === 'IN_PROGRESS').length,
        pending_reviews: tickets.filter((t) => t.status === 'IN_REVIEW').length,
        approved_tickets: tickets.filter((t) => t.status === 'APPROVED').length,
        rejected_submissions: rejectedSubs,
        overdue_tickets: tickets.filter(isOverdue).length,
      },
      recent_tickets: tickets.slice(0, 6).map((t) => ({
        id: t.id,
        ticket_key: t.ticket_key,
        title: t.title,
        status: t.status,
        priority: t.priority,
        project_name: projMap.get(t.project_id) || null,
        assigned_developer: t.assigned_developer_id ? userMap.get(t.assigned_developer_id) || null : null,
        created_at: t.created_at,
      })),
      recent_activity: logs.map((l) => ({
        id: l.id,
        action: l.action,
        details: l.details,
        actor_name: l.actor_name || 'System',
        created_at: l.created_at,
      })),
    });
  }

  if (auth.user.role === 'MANAGER') {
    const projects = db.prepare('SELECT * FROM projects WHERE manager_id = ?').all(auth.user.id) as any[];
    const projectIds = new Set(projects.map((p) => p.id));
    const tickets = (db.prepare('SELECT * FROM tickets ORDER BY created_at DESC').all() as any[]).filter((t) =>
      projectIds.has(t.project_id)
    );
    const ticketIds = new Set(tickets.map((t) => t.id));
    const memberIds = new Set(
      (db.prepare('SELECT project_id, user_id FROM project_members').all() as any[])
        .filter((m) => projectIds.has(m.project_id))
        .map((m) => m.user_id)
    );
    const rejectedSubs = (db.prepare("SELECT ticket_id FROM submissions WHERE status = 'REJECTED'").all() as any[]).filter((s) =>
      ticketIds.has(s.ticket_id)
    ).length;

    const projMap = new Map(projects.map((p) => [p.id, p.name]));
    const userMap = new Map((db.prepare('SELECT id, name FROM users').all() as any[]).map((u) => [u.id, u.name]));
    const logs = (
      db
        .prepare('SELECT a.*, u.name as actor_name FROM activity_logs a LEFT JOIN users u ON u.id = a.actor_id ORDER BY a.created_at DESC LIMIT 40')
        .all() as any[]
    )
      .filter((l) => l.actor_id === auth.user.id || projectIds.has(l.entity_id) || ticketIds.has(l.entity_id))
      .slice(0, 10);

    return NextResponse.json({
      role: 'MANAGER',
      stats: {
        projects_managed: projects.length,
        assigned_developers: memberIds.size,
        total_tickets: tickets.length,
        open_tickets: tickets.filter((t) => t.status === 'OPEN' || t.status === 'ASSIGNED').length,
        in_progress_tickets: tickets.filter((t) => t.status === 'IN_PROGRESS').length,
        pending_reviews: tickets.filter((t) => t.status === 'IN_REVIEW').length,
        approved_tickets: tickets.filter((t) => t.status === 'APPROVED').length,
        rejected_submissions: rejectedSubs,
        overdue_tickets: tickets.filter(isOverdue).length,
      },
      recent_tickets: tickets.slice(0, 6).map((t) => ({
        id: t.id,
        ticket_key: t.ticket_key,
        title: t.title,
        status: t.status,
        priority: t.priority,
        project_name: projMap.get(t.project_id) || null,
        assigned_developer: t.assigned_developer_id ? userMap.get(t.assigned_developer_id) || null : null,
        created_at: t.created_at,
      })),
      recent_activity: logs.map((l) => ({
        id: l.id,
        action: l.action,
        details: l.details,
        actor_name: l.actor_name || 'System',
        created_at: l.created_at,
      })),
    });
  }

  // DEVELOPER
  const assignedProjectsCount = (db.prepare('SELECT COUNT(*) as cnt FROM project_members WHERE user_id = ?').get(auth.user.id) as { cnt: number }).cnt;
  const tickets = db.prepare('SELECT * FROM tickets WHERE assigned_developer_id = ? ORDER BY created_at DESC').all(auth.user.id) as any[];
  const subs = db.prepare('SELECT * FROM submissions WHERE developer_id = ?').all(auth.user.id) as any[];
  const projMap = new Map((db.prepare('SELECT id, name FROM projects').all() as any[]).map((p) => [p.id, p.name]));

  const upcoming = tickets
    .filter((t) => t.deadline && t.status !== 'APPROVED')
    .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime())
    .slice(0, 6);

  const logs = db
    .prepare('SELECT * FROM activity_logs WHERE actor_id = ? ORDER BY created_at DESC LIMIT 8')
    .all(auth.user.id) as any[];

  return NextResponse.json({
    role: 'DEVELOPER',
    stats: {
      assigned_projects: assignedProjectsCount,
      total_assigned_tickets: tickets.length,
      open_tickets: tickets.filter((t) => t.status === 'OPEN' || t.status === 'ASSIGNED').length,
      in_progress_tickets: tickets.filter((t) => t.status === 'IN_PROGRESS').length,
      pending_review: tickets.filter((t) => t.status === 'IN_REVIEW').length,
      approved_submissions: subs.filter((s) => s.status === 'APPROVED').length,
      rejected_submissions: subs.filter((s) => s.status === 'REJECTED').length,
      overdue_tickets: tickets.filter(isOverdue).length,
    },
    upcoming_deadlines: upcoming.map((t) => ({
      id: t.id,
      ticket_key: t.ticket_key,
      title: t.title,
      status: t.status,
      priority: t.priority,
      deadline: t.deadline,
      project_name: projMap.get(t.project_id) || null,
    })),
    recent_activity: logs.map((l) => ({
      id: l.id,
      action: l.action,
      details: l.details,
      actor_name: auth.user.name,
      created_at: l.created_at,
    })),
  });
}
