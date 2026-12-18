import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, DbUser, requireRole, serializeUser } from '@/lib/server-auth';
import { createNotification, getDb, logActivity, newId, nowIso } from '@/lib/server-db';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const { id } = await params;
  const db = getDb();

  const proj = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as any;
  if (!proj) return NextResponse.json({ detail: 'Project not found' }, { status: 404 });

  if (auth.user.role === 'MANAGER' && proj.manager_id !== auth.user.id) {
    return NextResponse.json({ detail: 'You do not manage this project' }, { status: 403 });
  }
  if (auth.user.role === 'DEVELOPER') {
    const m = db.prepare('SELECT id FROM project_members WHERE project_id = ? AND user_id = ?').get(id, auth.user.id);
    if (!m) return NextResponse.json({ detail: 'You are not assigned to this project' }, { status: 403 });
  }

  const rows = db.prepare('SELECT * FROM project_members WHERE project_id = ?').all(id) as any[];
  const result = rows.map((r) => {
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(r.user_id) as unknown as DbUser;
    return {
      id: r.id,
      project_id: r.project_id,
      user_id: r.user_id,
      role_in_project: r.role_in_project,
      added_at: r.added_at,
      user: serializeUser(u),
    };
  });
  return NextResponse.json(result);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['MANAGER', 'ADMIN']);
  if (forbidden) return forbidden;

  const { id } = await params;
  const db = getDb();
  const proj = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as any;
  if (!proj) return NextResponse.json({ detail: 'Project not found' }, { status: 404 });
  if (auth.user.role === 'MANAGER' && proj.manager_id !== auth.user.id) {
    return NextResponse.json({ detail: 'You do not manage this project' }, { status: 403 });
  }

  const body = await req.json();
  const userId = String(body?.user_id || '');
  const roleInProject = String(body?.role_in_project || 'Developer');

  const target = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'DEVELOPER' AND is_active = 1").get(userId) as unknown as DbUser | undefined;
  if (!target) return NextResponse.json({ detail: 'Active developer not found' }, { status: 404 });

  const existing = db.prepare('SELECT id FROM project_members WHERE project_id = ? AND user_id = ?').get(id, userId);
  if (existing) return NextResponse.json({ detail: 'User is already a member of this project' }, { status: 409 });

  const memberId = newId();
  const now = nowIso();
  db.prepare('INSERT INTO project_members (id, project_id, user_id, role_in_project, added_at) VALUES (?, ?, ?, ?, ?)').run(
    memberId,
    id,
    userId,
    roleInProject,
    now
  );

  createNotification(db, userId, `Added to Project: ${proj.name}`, `${auth.user.name} added you to project ${proj.code} (${proj.name}).`, 'PROJECT_MEMBER_ADDED', 'project', id);
  logActivity(db, auth.user.id, 'MEMBER_ADDED', 'project', id, `Added ${target.name} to ${proj.code}.`);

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
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['MANAGER', 'ADMIN']);
  if (forbidden) return forbidden;

  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const userId = searchParams.get('user_id');
  if (!userId) return NextResponse.json({ detail: 'user_id is required' }, { status: 400 });

  const db = getDb();
  const proj = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as any;
  if (!proj) return NextResponse.json({ detail: 'Project not found' }, { status: 404 });
  if (auth.user.role === 'MANAGER' && proj.manager_id !== auth.user.id) {
    return NextResponse.json({ detail: 'You do not manage this project' }, { status: 403 });
  }

  db.prepare('DELETE FROM project_members WHERE project_id = ? AND user_id = ?').run(id, userId);
  logActivity(db, auth.user.id, 'MEMBER_REMOVED', 'project', id, `Removed member ${userId} from ${proj.code}.`);
  return new NextResponse(null, { status: 204 });
}
