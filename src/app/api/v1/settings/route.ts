import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, requireRole } from '@/lib/server-auth';
import { getDb, logActivity, nowIso } from '@/lib/server-db';

export async function GET(req: NextRequest) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['ADMIN']);
  if (forbidden) return forbidden;

  const db = getDb();
  const rows = db.prepare('SELECT key, value, description, updated_at FROM app_settings ORDER BY key ASC').all();
  return NextResponse.json(rows);
}

export async function PATCH(req: NextRequest) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['ADMIN']);
  if (forbidden) return forbidden;

  const body = await req.json();
  const key = String(body?.key || '').trim();
  const value = String(body?.value ?? '').trim();
  if (!key) return NextResponse.json({ detail: 'key is required' }, { status: 400 });

  const db = getDb();
  const existing = db.prepare('SELECT * FROM app_settings WHERE key = ?').get(key) as any;
  if (!existing) return NextResponse.json({ detail: 'Setting not found' }, { status: 404 });

  const now = nowIso();
  db.prepare('UPDATE app_settings SET value = ?, updated_at = ? WHERE key = ?').run(value, now, key);
  logActivity(db, auth.user.id, 'SETTING_UPDATED', 'setting', existing.id, `Updated setting '${key}' to '${value}'.`);

  return NextResponse.json({ key, value, description: existing.description, updated_at: now });
}
