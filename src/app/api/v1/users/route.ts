import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, DbUser, requireRole, serializeUser } from '@/lib/server-auth';
import { getDb, hashPassword, logActivity, newId, nowIso } from '@/lib/server-db';

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['ADMIN']);
  if (forbidden) return forbidden;

  const { searchParams } = new URL(req.url);
  const role = searchParams.get('role');
  const search = searchParams.get('search')?.toLowerCase().trim();

  const db = await getDb();
  let rows = (await db.query('SELECT * FROM users ORDER BY created_at DESC')).rows as unknown as DbUser[];
  if (role) rows = rows.filter((u) => u.role === role);
  if (search) rows = rows.filter((u) => u.name.toLowerCase().includes(search) || u.email.toLowerCase().includes(search));

  return NextResponse.json(rows.map(serializeUser));
}

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['ADMIN']);
  if (forbidden) return forbidden;

  const body = await req.json();
  const name = String(body?.name || '').trim();
  const email = String(body?.email || '').toLowerCase().trim();
  const password = String(body?.password || '');
  const role = String(body?.role || '').toUpperCase();
  const jobTitle = body?.job_title ? String(body.job_title).trim() : null;
  const technologies = Array.isArray(body?.technologies) ? body.technologies : [];

  if (name.length < 2 || !email.includes('@') || password.length < 6) {
    return NextResponse.json({ detail: 'Valid name, email, and password (min 6 chars) are required' }, { status: 400 });
  }
  if (!['ADMIN', 'MANAGER', 'DEVELOPER'].includes(role)) {
    return NextResponse.json({ detail: 'Invalid role' }, { status: 400 });
  }

  const db = await getDb();
  const existing = await db.query('SELECT id FROM users WHERE email = $1', [email]);
  if (existing.rows[0]) {
    return NextResponse.json({ detail: 'A user with this email already exists' }, { status: 409 });
  }

  const id = newId();
  const now = nowIso();
  await db.query(
    'INSERT INTO users (id,name,email,password_hash,role,job_title,technologies,is_active,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,true,$8,$9)',
    [id,name,email,hashPassword(password),role,jobTitle,JSON.stringify(technologies),now,now]
  );

  await logActivity(db, auth.user.id, 'USER_CREATED', 'user', id, `Admin ${auth.user.name} created ${role} account for ${name} (${email}).`);
  const created = (await db.query('SELECT * FROM users WHERE id = $1', [id])).rows[0] as unknown as DbUser;
  return NextResponse.json(serializeUser(created), { status: 201 });
}
