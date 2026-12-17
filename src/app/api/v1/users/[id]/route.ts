import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, DbUser, requireRole, serializeUser } from '@/lib/server-auth';
import { getDb, logActivity, nowIso } from '@/lib/server-db';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['ADMIN']);
  if (forbidden) return forbidden;

  const { id } = await params;
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as DbUser | undefined;
  if (!user) {
    return NextResponse.json({ detail: 'User not found' }, { status: 404 });
  }

  const body = await req.json();
  if (user.id === auth.user.id && body?.is_active === false) {
    return NextResponse.json({ detail: 'You cannot deactivate your own admin account' }, { status: 400 });
  }

  const name = body?.name !== undefined ? String(body.name).trim() : user.name;
  const role = body?.role !== undefined && ['ADMIN', 'MANAGER', 'DEVELOPER'].includes(body.role) ? body.role : user.role;
  const jobTitle = body?.job_title !== undefined ? body.job_title : user.job_title;
  const technologies = body?.technologies !== undefined ? JSON.stringify(body.technologies) : user.technologies;
  const isActive = body?.is_active !== undefined ? (body.is_active ? 1 : 0) : user.is_active;

  db.prepare(
    'UPDATE users SET name = ?, role = ?, job_title = ?, technologies = ?, is_active = ?, updated_at = ? WHERE id = ?'
  ).run(name, role, jobTitle, technologies, isActive, nowIso(), id);

  logActivity(db, auth.user.id, 'USER_UPDATED', 'user', id, `Admin ${auth.user.name} updated user ${name} (active=${Boolean(isActive)}, role=${role}).`);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as DbUser;
  return NextResponse.json(serializeUser(updated));
}
