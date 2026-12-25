import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, requireRole } from '@/lib/server-auth';
import { createNotification, getDb, logActivity, newId, nowIso } from '@/lib/server-db';
import { serializeProject } from '@/lib/server-serializers';

interface DbProject {
  id: string;
  code: string;
  name: string;
  description: string;
  project_type: string;
  technologies: string;
  requirements: string;
  github_url: string | null;
  docs_url: string | null;
  start_date: string | null;
  target_date: string | null;
  status: string;
  manager_id: string;
  created_at: string;
  updated_at: string;
}

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const db = await getDb();

  let projects: DbProject[] = [];
  if (auth.user.role === 'ADMIN') {
    projects = (await db.query("SELECT * FROM projects ORDER BY created_at DESC", [])).rows as unknown as DbProject[];
  } else if (auth.user.role === 'MANAGER') {
    projects = (await db.query(
      'SELECT DISTINCT p.* FROM projects p LEFT JOIN project_members pm ON pm.project_id = p.id WHERE p.manager_id = $1 OR pm.user_id = $1 ORDER BY p.created_at DESC',
      [auth.user.id]
    )).rows as unknown as DbProject[];
  } else {
    projects = (await db.query('SELECT DISTINCT p.* FROM projects p INNER JOIN project_members pm ON pm.project_id = p.id WHERE pm.user_id = $1 ORDER BY p.created_at DESC', [auth.user.id])).rows as unknown as DbProject[];
  }

  return NextResponse.json(await Promise.all(projects.map((p) => serializeProject(db, p))));
}

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['MANAGER', 'ADMIN']);
  if (forbidden) return forbidden;

  const body = await req.json();
  const name = String(body?.name || '').trim();
  const description = String(body?.description || '').trim();
  if (name.length < 2 || description.length < 5) {
    return NextResponse.json({ detail: 'Project name and description are required' }, { status: 400 });
  }

  const db = await getDb();
  let managerId = auth.user.id;
  if (auth.user.role === 'ADMIN' && body?.manager_id) {
    const mgr = (await db.query("SELECT id FROM users WHERE id = $1 AND role IN ('MANAGER','ADMIN')", [body.manager_id])).rows[0];
    if (!mgr) return NextResponse.json({ detail: 'Invalid manager_id' }, { status: 400 });
    managerId = body.manager_id;
  }

  const rawCode = (body?.code ? String(body.code) : name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4) || 'PRJ').toUpperCase();
  let code = rawCode;
  let suffix = 1;
  while ((await db.query("SELECT id FROM projects WHERE code = $1", [code])).rows[0]) {
    code = `${rawCode.slice(0, 3)}${suffix++}`;
  }

  const id = newId();
  const now = nowIso();
  await db.query('INSERT INTO projects (id, code, name, description, project_type, technologies, requirements, github_url, docs_url, start_date, target_date, status, manager_id, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)',
    [id,code,name,description,String(body?.project_type||'Web Application'),JSON.stringify(Array.isArray(body?.technologies)?body.technologies:[]),String(body?.requirements||''),body?.github_url||null,body?.docs_url||null,body?.start_date||null,body?.target_date||null,body?.status||'PLANNING',managerId,now,now]);

  const memberIds: string[] = Array.isArray(body?.member_ids) ? body.member_ids : [];
  for (const devId of new Set(memberIds)) {
    const dev = (await db.query("SELECT id FROM users WHERE id = $1 AND is_active = true", [devId])).rows[0];
    if (dev) {
      await db.query('INSERT INTO project_members (id,project_id,user_id,role_in_project,added_at) VALUES ($1,$2,$3,$4,$5)',[newId(),id,devId,'Developer',now]);
      await createNotification(db, devId, `Added to Project: ${name}`, `${auth.user.name} added you to project ${code} (${name}).`, 'PROJECT_MEMBER_ADDED', 'project', id);
    }
  }

  await logActivity(db, auth.user.id, 'PROJECT_CREATED', 'project', id, `${auth.user.name} created project ${code} (${name}).`);
  const created = (await db.query("SELECT * FROM projects WHERE id = $1", [id])).rows[0] as unknown as DbProject;
  return NextResponse.json(await serializeProject(db, created), { status: 201 });
}
