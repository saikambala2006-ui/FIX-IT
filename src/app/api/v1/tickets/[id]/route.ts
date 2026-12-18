import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, requireRole } from '@/lib/server-auth';
import { createNotification, getDb, logActivity, newId, nowIso } from '@/lib/server-db';
import { serializeTicket } from '@/lib/server-serializers';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;

  const { id } = await params;
  const db = await getDb();
  const ticket = (await db.query("SELECT * FROM tickets WHERE id = $1", [id])).rows[0] as any;
  if (!ticket) return NextResponse.json({ detail: 'Ticket not found' }, { status: 404 });

  if (auth.user.role === 'MANAGER') {
    const proj = (await db.query("SELECT manager_id FROM projects WHERE id = $1", [ticket.project_id])).rows[0] as any;
    if (!proj || proj.manager_id !== auth.user.id) {
      return NextResponse.json({ detail: 'You do not manage this ticket project' }, { status: 403 });
    }
  } else if (auth.user.role === 'DEVELOPER') {
    const member = (await db.query("SELECT id FROM project_members WHERE project_id = $1 AND user_id = $2", [ticket.project_id, auth.user.id])).rows[0];
    if (!member && ticket.assigned_developer_id !== auth.user.id) {
      return NextResponse.json({ detail: 'You are not authorized to view this ticket' }, { status: 403 });
    }
  }

  return NextResponse.json(await serializeTicket(db, ticket));
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['MANAGER', 'ADMIN']);
  if (forbidden) return forbidden;

  const { id } = await params;
  const db = await getDb();
  const ticket = (await db.query("SELECT * FROM tickets WHERE id = $1", [id])).rows[0] as any;
  if (!ticket) return NextResponse.json({ detail: 'Ticket not found' }, { status: 404 });

  const proj = (await db.query("SELECT manager_id FROM projects WHERE id = $1", [ticket.project_id])).rows[0] as any;
  if (auth.user.role === 'MANAGER' && proj?.manager_id !== auth.user.id) {
    return NextResponse.json({ detail: 'You do not manage this project' }, { status: 403 });
  }

  const body = await req.json();
  const prevDevId = ticket.assigned_developer_id;
  let nextDevId = body?.assigned_developer_id !== undefined ? body.assigned_developer_id : prevDevId;
  let nextStatus = body?.status ?? ticket.status;

  if (body?.assigned_developer_id && body.assigned_developer_id !== prevDevId) {
    const dev = (await db.query("SELECT id FROM users WHERE id = $1 AND role = 'DEVELOPER' AND is_active = true", [body.assigned_developer_id])).rows[0];
    if (!dev) return NextResponse.json({ detail: 'Invalid developer' }, { status: 400 });
    const isMember = (await db.query("SELECT id FROM project_members WHERE project_id = $1 AND user_id = $2", [ticket.project_id, body.assigned_developer_id])).rows[0];
    if (!isMember) {
      await db.query('INSERT INTO project_members (id,project_id,user_id,role_in_project,added_at) VALUES ($1,$2,$3,$4,$5)',[newId(),ticket.project_id,body.assigned_developer_id,'Developer',nowIso()]);
    }
    if (nextStatus === 'OPEN') nextStatus = 'ASSIGNED';
    await createNotification(db, body.assigned_developer_id, `Ticket Assigned: ${ticket.ticket_key}`, `${auth.user.name} assigned you ticket ${ticket.ticket_key}: ${ticket.title}.`, 'TICKET_ASSIGNED', 'ticket', id);
  }

  await db.query('UPDATE tickets SET title=$1,category=$2,description=$3,problem_statement=$4,expected_behaviour=$5,actual_behaviour=$6,reproduction_steps=$7,technologies=$8,priority=$9,difficulty=$10,assigned_developer_id=$11,deadline=$12,status=$13,updated_at=$14 WHERE id=$15',
    [body?.title??ticket.title,body?.category??ticket.category,body?.description??ticket.description,body?.problem_statement??ticket.problem_statement,body?.expected_behaviour??ticket.expected_behaviour,
     body?.actual_behaviour??ticket.actual_behaviour,body?.reproduction_steps??ticket.reproduction_steps,body?.technologies!==undefined?JSON.stringify(body.technologies):ticket.technologies,
     body?.priority??ticket.priority,body?.difficulty??ticket.difficulty,nextDevId,body?.deadline!==undefined?body.deadline:ticket.deadline,nextStatus,nowIso(),id]);

  await logActivity(db, auth.user.id, 'TICKET_UPDATED', 'ticket', id, `Updated ticket ${ticket.ticket_key}.`);
  const updated = (await db.query("SELECT * FROM tickets WHERE id = $1", [id])).rows[0] as any;
  return NextResponse.json(await serializeTicket(db, updated));
}
