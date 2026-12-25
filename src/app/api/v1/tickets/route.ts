import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, requireRole, safeJsonParse } from '@/lib/server-auth';
import { createNotification, getDb, logActivity, newId, nowIso } from '@/lib/server-db';
import { serializeTicket } from '@/lib/server-serializers';

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;

  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get('project_id');
  const developerId = searchParams.get('developer_id');
  const statusFilter = searchParams.get('status');
  const priority = searchParams.get('priority');
  const category = searchParams.get('category');
  const technology = searchParams.get('technology');
  const overdueOnly = searchParams.get('overdue_only') === 'true';
  const search = searchParams.get('search')?.toLowerCase().trim();
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
  const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get('page_size') || '10', 10)));

  const db = await getDb();
  let rows = (await db.query("SELECT * FROM tickets ORDER BY created_at DESC", [])).rows as any[];

  if (auth.user.role === 'MANAGER') {
    const managedIds = new Set(
      ((await db.query("SELECT id FROM projects WHERE manager_id = $1", [auth.user.id])).rows as any[]).map((p) => p.id)
    );
    rows = rows.filter((t) => managedIds.has(t.project_id));
  } else if (auth.user.role === 'DEVELOPER') {
    const memberProjIds = new Set(
      ((await db.query("SELECT project_id FROM project_members WHERE user_id = $1", [auth.user.id])).rows as any[]).map(
        (m) => m.project_id
      )
    );
    rows = rows.filter((t) => t.assigned_developer_id === auth.user.id || memberProjIds.has(t.project_id));
  }

  if (projectId) rows = rows.filter((t) => t.project_id === projectId);
  if (developerId) rows = rows.filter((t) => t.assigned_developer_id === developerId);
  if (statusFilter) rows = rows.filter((t) => t.status === statusFilter);
  if (priority) rows = rows.filter((t) => t.priority === priority);
  if (category) rows = rows.filter((t) => t.category === category);
  if (overdueOnly) {
    const now = Date.now();
    rows = rows.filter((t) => t.deadline && new Date(t.deadline).getTime() < now && t.status !== 'APPROVED');
  }
  if (search) {
    rows = rows.filter(
      (t) =>
        t.title.toLowerCase().includes(search) ||
        t.ticket_key.toLowerCase().includes(search) ||
        t.description.toLowerCase().includes(search)
    );
  }
  if (technology) {
    const techLower = technology.toLowerCase();
    rows = rows.filter((t) =>
      safeJsonParse<string[]>(t.technologies, []).some((item) => item.toLowerCase() === techLower)
    );
  }

  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const offset = (page - 1) * pageSize;
  const pageItems = rows.slice(offset, offset + pageSize);

  return NextResponse.json({
    items: await Promise.all(pageItems.map((t) => serializeTicket(db, t))),
    total,
    page,
    page_size: pageSize,
    total_pages: totalPages,
  });
}

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['MANAGER', 'ADMIN']);
  if (forbidden) return forbidden;

  const body = await req.json();
  const title = String(body?.title || '').trim();
  const projectId = String(body?.project_id || '');
  if (title.length < 3 || !projectId) {
    return NextResponse.json({ detail: 'Title and project_id are required' }, { status: 400 });
  }

  const db = await getDb();
  const proj = (await db.query("SELECT * FROM projects WHERE id = $1", [projectId])).rows[0] as any;
  if (!proj) return NextResponse.json({ detail: 'Project not found' }, { status: 404 });
  if (auth.user.role === 'MANAGER' && proj.manager_id !== auth.user.id) {
    return NextResponse.json({ detail: 'You do not manage this project' }, { status: 403 });
  }

  const voiceIdempotencyKey = String(body?.voice_idempotency_key || '').trim();
  if (voiceIdempotencyKey) {
    const existing = (await db.query(
      'SELECT * FROM tickets WHERE voice_idempotency_key = $1 AND created_by_id = $2 LIMIT 1',
      [voiceIdempotencyKey, auth.user.id]
    )).rows[0] as any;
    if (existing) return NextResponse.json(await serializeTicket(db, existing), { status: 200 });
  }

  let assignedDevId: string | null = body?.assigned_developer_id || null;
  if (assignedDevId) {
    const dev = (await db.query("SELECT id FROM users WHERE id = $1 AND role = 'DEVELOPER' AND is_active = true",[assignedDevId])).rows[0];
    if (!dev) return NextResponse.json({ detail: 'Assigned developer not found or inactive' }, { status: 400 });
    const isMember = (await db.query("SELECT id FROM project_members WHERE project_id = $1 AND user_id = $2", [projectId, assignedDevId])).rows[0];
    if (!isMember) {
      await db.query('INSERT INTO project_members (id,project_id,user_id,role_in_project,added_at) VALUES ($1,$2,$3,$4,$5)',[newId(),projectId,assignedDevId,'Developer',nowIso()]);
    }
  }

  const count = ((await db.query("SELECT COUNT(*) as cnt FROM tickets WHERE project_id = $1", [projectId])).rows[0] as { cnt: number }).cnt;
  let seq = 101 + count;
  let ticketKey = `${proj.code}-${seq}`;
  while ((await db.query("SELECT id FROM tickets WHERE ticket_key = $1", [ticketKey])).rows[0]) {
    ticketKey = `${proj.code}-${++seq}`;
  }

  const id = newId();
  const now = nowIso();
  const initialStatus = assignedDevId ? 'ASSIGNED' : 'OPEN';

  await db.query('INSERT INTO tickets (id,ticket_key,title,project_id,category,description,problem_statement,expected_behaviour,actual_behaviour,reproduction_steps,technologies,priority,difficulty,assigned_developer_id,created_by_id,deadline,status,created_at,updated_at,voice_idempotency_key) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)',
    [id,ticketKey,title,projectId,body?.category||'BUG',String(body?.description||title),String(body?.problem_statement||body?.description||title),String(body?.expected_behaviour||'System behaves as specified.'),String(body?.actual_behaviour||'Unexpected behaviour observed.'),String(body?.reproduction_steps||'1. Reproduce issue in target environment.'),JSON.stringify(Array.isArray(body?.technologies)?body.technologies:[]),body?.priority||'MEDIUM',body?.difficulty||'INTERMEDIATE',assignedDevId,auth.user.id,body?.deadline||null,initialStatus,now,now,voiceIdempotencyKey || null]);

  if (assignedDevId) {
    await createNotification(
      db,
      assignedDevId,
      `Ticket Assigned: ${ticketKey}`,
      `${auth.user.name} assigned you ${body?.priority || 'MEDIUM'} ticket ${ticketKey}: ${title}.`,
      'TICKET_ASSIGNED',
      'ticket',
      id
    );
  }
  await logActivity(db, auth.user.id, 'TICKET_CREATED', 'ticket', id, `${auth.user.name} created ticket ${ticketKey} (${title}).`);

  const created = (await db.query("SELECT * FROM tickets WHERE id = $1", [id])).rows[0] as any;
  return NextResponse.json(await serializeTicket(db, created), { status: 201 });
}
