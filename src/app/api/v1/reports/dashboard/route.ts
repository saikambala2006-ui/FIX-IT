import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/server-auth';
import { getDb } from '@/lib/server-db';
/* eslint-disable @typescript-eslint/no-explicit-any */

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;

  const db = await getDb();
  const nowMs = Date.now();
  const isOverdue = (t: any) => Boolean(t.deadline && new Date(t.deadline).getTime() < nowMs && t.status !== 'APPROVED');

  if (auth.user.role === 'ADMIN') {
    const totalDevs = Number((await db.query("SELECT COUNT(*) cnt FROM users WHERE role = 'DEVELOPER' AND is_active = true")).rows[0]?.cnt || 0);
    const totalMgrs = Number((await db.query("SELECT COUNT(*) cnt FROM users WHERE role = 'MANAGER' AND is_active = true")).rows[0]?.cnt || 0);
    const totalProjects = ((await db.query("SELECT COUNT(*) as cnt FROM projects", [])).rows[0] as { cnt: number }).cnt;
    const tickets = (await db.query("SELECT * FROM tickets ORDER BY created_at DESC", [])).rows as any[];
    const rejectedSubs = Number((await db.query("SELECT COUNT(*) cnt FROM submissions WHERE status = 'REJECTED'")).rows[0]?.cnt || 0);
    const logs = (await db.query("SELECT a.*, u.name as actor_name FROM activity_logs a LEFT JOIN users u ON u.id = a.actor_id ORDER BY a.created_at DESC LIMIT 10", [])).rows as any[];

    const projMap = new Map(((await db.query("SELECT id, name FROM projects", [])).rows as any[]).map((p) => [p.id, p.name]));
    const userMap = new Map(((await db.query("SELECT id, name FROM users", [])).rows as any[]).map((u) => [u.id, u.name]));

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
      recent_projects: (await db.query("SELECT id, code, name, status FROM projects ORDER BY created_at DESC LIMIT 6")).rows,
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
    const projects = (await db.query(
      'SELECT DISTINCT p.* FROM projects p LEFT JOIN project_members pm ON pm.project_id = p.id WHERE p.manager_id = $1 OR pm.user_id = $1',
      [auth.user.id]
    )).rows as any[];
    const projectIds = new Set(projects.map((p) => p.id));
    const tickets = ((await db.query("SELECT * FROM tickets ORDER BY created_at DESC", [])).rows as any[]).filter((t) =>
      projectIds.has(t.project_id)
    );
    const ticketIds = new Set(tickets.map((t) => t.id));
    const memberIds = new Set(
      ((await db.query("SELECT project_id, user_id FROM project_members", [])).rows as any[])
        .filter((m) => projectIds.has(m.project_id))
        .map((m) => m.user_id)
    );
    const rejectedSubs = ((await db.query("SELECT ticket_id FROM submissions WHERE status = 'REJECTED'")).rows as any[]).filter((s) =>
      ticketIds.has(s.ticket_id)
    ).length;

    const projMap = new Map(projects.map((p) => [p.id, p.name]));
    const userMap = new Map(((await db.query("SELECT id, name FROM users", [])).rows as any[]).map((u) => [u.id, u.name]));
    const logs = ((await db.query('SELECT a.*, u.name as actor_name FROM activity_logs a LEFT JOIN users u ON u.id = a.actor_id ORDER BY a.created_at DESC LIMIT 40')).rows as any[])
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
      recent_projects: projects.slice(0, 6).map((p) => ({ id: p.id, code: p.code, name: p.name, status: p.status })),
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
  const assignedProjectsCount = ((await db.query("SELECT COUNT(*) as cnt FROM project_members WHERE user_id = $1", [auth.user.id])).rows[0] as { cnt: number }).cnt;
  const tickets = (await db.query("SELECT * FROM tickets WHERE assigned_developer_id = $1 ORDER BY created_at DESC", [auth.user.id])).rows as any[];
  const subs = (await db.query("SELECT * FROM submissions WHERE developer_id = $1", [auth.user.id])).rows as any[];
  const projMap = new Map(((await db.query("SELECT id, name FROM projects", [])).rows as any[]).map((p) => [p.id, p.name]));
  const recentProjects = (await db.query(
    'SELECT DISTINCT p.id, p.code, p.name, p.status, p.created_at FROM projects p INNER JOIN project_members pm ON pm.project_id = p.id WHERE pm.user_id = $1 ORDER BY p.created_at DESC LIMIT 6',
    [auth.user.id]
  )).rows;

  const upcoming = tickets
    .filter((t) => t.deadline && t.status !== 'APPROVED')
    .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime())
    .slice(0, 6);

  const logs = (await db.query('SELECT * FROM activity_logs WHERE actor_id = $1 ORDER BY created_at DESC LIMIT 8',[auth.user.id])).rows as any[];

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
    recent_projects: recentProjects,
    recent_activity: logs.map((l) => ({
      id: l.id,
      action: l.action,
      details: l.details,
      actor_name: auth.user.name,
      created_at: l.created_at,
    })),
  });
}
