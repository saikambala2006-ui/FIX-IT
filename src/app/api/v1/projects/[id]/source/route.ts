import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/server-auth';
import { getDb, logActivity, newId, nowIso } from '@/lib/server-db';

const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

function canAccessProject(authUser: any, db: ReturnType<typeof getDb>, projectId: string, project: any) {
  if (authUser.role === 'ADMIN') return true;
  if (authUser.role === 'MANAGER') return project.manager_id === authUser.id;
  return !!db.prepare('SELECT id FROM project_members WHERE project_id = ? AND user_id = ?').get(projectId, authUser.id);
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const { id } = await params;
  const db = getDb();
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as any;
  if (!project) return NextResponse.json({ detail: 'Project not found' }, { status: 404 });
  if (!canAccessProject(auth.user, db, id, project)) {
    return NextResponse.json({ detail: 'You do not have access to this project' }, { status: 403 });
  }

  const fileId = new URL(req.url).searchParams.get('file_id');
  if (!fileId) {
    const files = db.prepare('SELECT id, filename, content_type, size, uploaded_at FROM project_files WHERE project_id = ? ORDER BY uploaded_at DESC').all(id);
    return NextResponse.json(files);
  }

  const file = db.prepare('SELECT * FROM project_files WHERE id = ? AND project_id = ?').get(fileId, id) as any;
  if (!file) return NextResponse.json({ detail: 'Source file not found' }, { status: 404 });
  const filePath = path.join(process.cwd(), 'uploads', 'projects', id, file.stored_name);
  if (!fs.existsSync(filePath)) return NextResponse.json({ detail: 'Stored source file not found' }, { status: 404 });

  return new NextResponse(new Uint8Array(fs.readFileSync(filePath)), {
    headers: {
      'Content-Type': file.content_type || 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${file.filename.replace(/["\\r\\n]/g, '_')}"`,
    },
  });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;
  if (auth.user.role !== 'MANAGER' && auth.user.role !== 'ADMIN') {
    return NextResponse.json({ detail: 'Only managers or admins can upload project sources' }, { status: 403 });
  }

  const { id } = await params;
  const db = getDb();
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as any;
  if (!project) return NextResponse.json({ detail: 'Project not found' }, { status: 404 });
  if (auth.user.role === 'MANAGER' && project.manager_id !== auth.user.id) {
    return NextResponse.json({ detail: 'You do not manage this project' }, { status: 403 });
  }

  const formData = await req.formData();
  const file = formData.get('file') as File | null;
  if (!file || !file.name) return NextResponse.json({ detail: 'ZIP file is required' }, { status: 400 });
  if (path.extname(file.name).toLowerCase() !== '.zip') {
    return NextResponse.json({ detail: 'Only ZIP source archives are accepted' }, { status: 400 });
  }

  const data = Buffer.from(await file.arrayBuffer());
  if (data.byteLength > MAX_SOURCE_BYTES) {
    return NextResponse.json({ detail: 'Source archive exceeds maximum size of 25 MB' }, { status: 413 });
  }

  const storedName = `${crypto.randomUUID()}.zip`;
  const projectDir = path.join(process.cwd(), 'uploads', 'projects', id);
  fs.mkdirSync(projectDir, { recursive: true });
  fs.writeFileSync(path.join(projectDir, storedName), data);

  const fileId = newId();
  const now = nowIso();
  db.prepare(
    'INSERT INTO project_files (id, project_id, filename, stored_name, content_type, size, uploaded_by_id, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(fileId, id, file.name, storedName, file.type || 'application/zip', data.byteLength, auth.user.id, now);
  logActivity(db, auth.user.id, 'PROJECT_SOURCE_UPLOADED', 'project', id, `${auth.user.name} uploaded source archive ${file.name}.`);

  return NextResponse.json({
    id: fileId,
    filename: file.name,
    content_type: file.type || 'application/zip',
    size: data.byteLength,
    uploaded_at: now,
  }, { status: 201 });
}
