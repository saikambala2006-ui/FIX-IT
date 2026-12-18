import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, requireRole } from '@/lib/server-auth';
import { getDb, logActivity, nowIso } from '@/lib/server-db';
import { serializeProject } from '@/lib/server-serializers';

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
    const member = db.prepare('SELECT id FROM project_members WHERE project_id = ? AND user_id = ?').get(id, auth.user.id);
    if (!member) return NextResponse.json({ detail: 'You are not assigned to this project' }, { status: 403 });
  }

  return NextResponse.json(serializeProject(db, proj));
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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
  db.prepare(
    'UPDATE projects SET name = ?, description = ?, project_type = ?, technologies = ?, requirements = ?, github_url = ?, docs_url = ?, start_date = ?, target_date = ?, status = ?, manager_id = ?, updated_at = ? WHERE id = ?'
  ).run(
    body?.name ?? proj.name,
    body?.description ?? proj.description,
    body?.project_type ?? proj.project_type,
    body?.technologies !== undefined ? JSON.stringify(body.technologies) : proj.technologies,
    body?.requirements !== undefined ? String(body.requirements) : (proj.requirements || ''),
    body?.github_url !== undefined ? body.github_url : proj.github_url,
    body?.docs_url !== undefined ? body.docs_url : proj.docs_url,
    body?.start_date !== undefined ? body.start_date : proj.start_date,
    body?.target_date !== undefined ? body.target_date : proj.target_date,
    body?.status ?? proj.status,
    auth.user.role === 'ADMIN' && body?.manager_id ? body.manager_id : proj.manager_id,
    nowIso(),
    id
  );

  logActivity(db, auth.user.id, 'PROJECT_UPDATED', 'project', id, `Updated project ${proj.code}.`);
  const updated = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as any;
  return NextResponse.json(serializeProject(db, updated));
}
