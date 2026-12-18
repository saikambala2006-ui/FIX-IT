import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, requireRole } from '@/lib/server-auth';
import { getDb, logActivity, nowIso } from '@/lib/server-db';
import { serializeProject } from '@/lib/server-serializers';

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
    const member = (await db.query("SELECT id FROM project_members WHERE project_id = $1 AND user_id = $2", [id, auth.user.id])).rows[0];
    if (!member) return NextResponse.json({ detail: 'You are not assigned to this project' }, { status: 403 });
  }

  return NextResponse.json(await serializeProject(db, proj));
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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
  await db.query('UPDATE projects SET name=$1,description=$2,project_type=$3,technologies=$4,requirements=$5,github_url=$6,docs_url=$7,start_date=$8,target_date=$9,status=$10,manager_id=$11,updated_at=$12 WHERE id=$13',
    [body?.name??proj.name,body?.description??proj.description,body?.project_type??proj.project_type,body?.technologies!==undefined?JSON.stringify(body.technologies):proj.technologies,
     body?.requirements!==undefined?String(body.requirements):(proj.requirements||''),body?.github_url!==undefined?body.github_url:proj.github_url,body?.docs_url!==undefined?body.docs_url:proj.docs_url,
     body?.start_date!==undefined?body.start_date:proj.start_date,body?.target_date!==undefined?body.target_date:proj.target_date,body?.status??proj.status,
     auth.user.role==='ADMIN'&&body?.manager_id?body.manager_id:proj.manager_id,nowIso(),id]);

  await logActivity(db, auth.user.id, 'PROJECT_UPDATED', 'project', id, `Updated project ${proj.code}.`);
  const updated = (await db.query("SELECT * FROM projects WHERE id = $1", [id])).rows[0] as any;
  return NextResponse.json(await serializeProject(db, updated));
}
