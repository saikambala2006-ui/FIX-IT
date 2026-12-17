import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, requireRole } from '@/lib/server-auth';
import { createNotification, getDb, logActivity, newId, nowIso } from '@/lib/server-db';
import { serializeTicket } from '@/lib/server-serializers';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;

  const { id } = await params;
  const db = getDb();
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id) as any;
  if (!ticket) return NextResponse.json({ detail: 'Ticket not found' }, { status: 404 });

  if (auth.user.role === 'MANAGER') {
    const proj = db.prepare('SELECT manager_id FROM projects WHERE id = ?').get(ticket.project_id) as any;
    if (!proj || proj.manager_id !== auth.user.id) {
      return NextResponse.json({ detail: 'You do not manage this ticket project' }, { status: 403 });
    }
  } else if (auth.user.role === 'DEVELOPER') {
    const member = db.prepare('SELECT id FROM project_members WHERE project_id = ? AND user_id = ?').get(ticket.project_id, auth.user.id);
    if (!member && ticket.assigned_developer_id !== auth.user.id) {
      return NextResponse.json({ detail: 'You are not authorized to view this ticket' }, { status: 403 });
    }
  }

  return NextResponse.json(serializeTicket(db, ticket));
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['MANAGER', 'ADMIN']);
  if (forbidden) return forbidden;

  const { id } = await params;
  const db = getDb();
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id) as any;
  if (!ticket) return NextResponse.json({ detail: 'Ticket not found' }, { status: 404 });

  const proj = db.prepare('SELECT manager_id FROM projects WHERE id = ?').get(ticket.project_id) as any;
  if (auth.user.role === 'MANAGER' && proj?.manager_id !== auth.user.id) {
    return NextResponse.json({ detail: 'You do not manage this project' }, { status: 403 });
  }

  const body = await req.json();
  const prevDevId = ticket.assigned_developer_id;
  let nextDevId = body?.assigned_developer_id !== undefined ? body.assigned_developer_id : prevDevId;
  let nextStatus = body?.status ?? ticket.status;

  if (body?.assigned_developer_id && body.assigned_developer_id !== prevDevId) {
    const dev = db.prepare("SELECT id FROM users WHERE id = ? AND role = 'DEVELOPER' AND is_active = 1").get(body.assigned_developer_id);
    if (!dev) return NextResponse.json({ detail: 'Invalid developer' }, { status: 400 });
    const isMember = db.prepare('SELECT id FROM project_members WHERE project_id = ? AND user_id = ?').get(ticket.project_id, body.assigned_developer_id);
    if (!isMember) {
      db.prepare('INSERT INTO project_members (id, project_id, user_id, role_in_project, added_at) VALUES (?, ?, ?, ?, ?)').run(
        newId(),
        ticket.project_id,
        body.assigned_developer_id,
        'Developer',
        nowIso()
      );
    }
    if (nextStatus === 'OPEN') nextStatus = 'ASSIGNED';
    createNotification(db, body.assigned_developer_id, `Ticket Assigned: ${ticket.ticket_key}`, `${auth.user.name} assigned you ticket ${ticket.ticket_key}: ${ticket.title}.`, 'TICKET_ASSIGNED', 'ticket', id);
  }

  db.prepare(
    'UPDATE tickets SET title = ?, category = ?, description = ?, problem_statement = ?, expected_behaviour = ?, actual_behaviour = ?, reproduction_steps = ?, technologies = ?, priority = ?, difficulty = ?, assigned_developer_id = ?, deadline = ?, status = ?, updated_at = ? WHERE id = ?'
  ).run(
    body?.title ?? ticket.title,
    body?.category ?? ticket.category,
    body?.description ?? ticket.description,
    body?.problem_statement ?? ticket.problem_statement,
    body?.expected_behaviour ?? ticket.expected_behaviour,
    body?.actual_behaviour ?? ticket.actual_behaviour,
    body?.reproduction_steps ?? ticket.reproduction_steps,
    body?.technologies !== undefined ? JSON.stringify(body.technologies) : ticket.technologies,
    body?.priority ?? ticket.priority,
    body?.difficulty ?? ticket.difficulty,
    nextDevId,
    body?.deadline !== undefined ? body.deadline : ticket.deadline,
    nextStatus,
    nowIso(),
    id
  );

  logActivity(db, auth.user.id, 'TICKET_UPDATED', 'ticket', id, `Updated ticket ${ticket.ticket_key}.`);
  const updated = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id) as any;
  return NextResponse.json(serializeTicket(db, updated));
}
