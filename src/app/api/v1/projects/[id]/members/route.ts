import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, DbUser, requireRole, serializeUser } from '@/lib/server-auth';
import { createNotification, getDb, logActivity, newId, nowIso } from '@/lib/server-db';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const { id } = await params;
  const db = await getDb();

  const proj = (await db.query("SELECT * FROM projects WHERE id = $1", [id])).rows[0] as any;
  if (!proj) return NextResponse.json({ detail: 'Project not found' }, { status: 404 });

  if (auth.user.role === 'MANAGER' && proj.manager_id !== auth.user.id) {
    return NextResponse.json({ detail: 'You do not manage this project' }, { status: 403 });
  }
  if (auth.user.role === 'DEVELOPER') {
    const m = (await db.query("SELECT id FROM project_members WHERE project_id = $1 AND user_id = $2", [id, auth.user.id])).rows[0];
    if (!m) return NextResponse.json({ detail: 'You are not assigned to this project' }, { status: 403 });
  }

  const rows = (await db.query("SELECT * FROM project_members WHERE project_id = $1", [id])).rows as any[];
  const result = await Promise.all(rows.map(async (r) => {
    const u = (await db.query("SELECT * FROM users WHERE id = $1", [r.user_id])).rows[0] as unknown as DbUser;
    return {
      id: r.id,
      project_id: r.project_id,
      user_id: r.user_id,
      role_in_project: r.role_in_project,
      added_at: r.added_at,
      user: serializeUser(u),
    };
  }));
  return NextResponse.json(result);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['MANAGER', 'ADMIN']);
  if (forbidden) return forbidden;

  const { id } = await params;
  const db = await getDb();
  const proj = (await db.query("SELECT * FROM projects WHERE id = $1", [id])).rows[0] as any;
  if (!proj) return NextResponse.json({ detail: 'Project not found' }, { status: 404 });
  if (auth.user.role === 'MANAGER' && proj.manager_id !== auth.user.id) {
    return NextResponse.json({ detail: 'You do not manage this project' }, { status: 403 });
  }

  const body = await req.json();
  const userId = String(body?.user_id || '');
  const roleInProject = String(body?.role_in_project || 'Developer');

  const target = (await db.query("SELECT * FROM users WHERE id = $1 AND role = 'DEVELOPER' AND is_active = true", [userId])).rows[0] as unknown as DbUser | undefined;
  if (!target) return NextResponse.json({ detail: 'Active developer not found' }, { status: 404 });

  const existing = (await db.query("SELECT id FROM project_members WHERE project_id = $1 AND user_id = $2", [id, userId])).rows[0];
  if (existing) return NextResponse.json({ detail: 'User is already a member of this project' }, { status: 409 });

  const memberId = newId();
  const now = nowIso();
  await db.query('INSERT INTO project_members (id,project_id,user_id,role_in_project,added_at) VALUES ($1,$2,$3,$4,$5)',[memberId,id,userId,roleInProject,now]);

  await createNotification(db, userId, `Added to Project: ${proj.name}`, `${auth.user.name} added you to project ${proj.code} (${proj.name}).`, 'PROJECT_MEMBER_ADDED', 'project', id);
  await logActivity(db, auth.user.id, 'MEMBER_ADDED', 'project', id, `Added ${target.name} to ${proj.code}.`);

  return NextResponse.json(
    {
      id: memberId,
      project_id: id,
      user_id: userId,
      role_in_project: roleInProject,
      added_at: now,
      user: serializeUser(target),
    },
    { status: 201 }
  );
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['MANAGER', 'ADMIN']);
  if (forbidden) return forbidden;

  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const userId = searchParams.get('user_id');
  if (!userId) return NextResponse.json({ detail: 'user_id is required' }, { status: 400 });

  const db = await getDb();
  const proj = (await db.query("SELECT * FROM projects WHERE id = $1", [id])).rows[0] as any;
  if (!proj) return NextResponse.json({ detail: 'Project not found' }, { status: 404 });
  if (auth.user.role === 'MANAGER' && proj.manager_id !== auth.user.id) {
    return NextResponse.json({ detail: 'You do not manage this project' }, { status: 403 });
  }

  await db.query("DELETE FROM project_members WHERE project_id = $1 AND user_id = $2", [id, userId]);
  await logActivity(db, auth.user.id, 'MEMBER_REMOVED', 'project', id, `Removed member ${userId} from ${proj.code}.`);
  return new NextResponse(null, { status: 204 });
}
