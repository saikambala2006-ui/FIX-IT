import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, requireRole } from '@/lib/server-auth';
import { getDb, logActivity, nowIso } from '@/lib/server-db';

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['ADMIN']);
  if (forbidden) return forbidden;

  const db = await getDb();
  const rows = (await db.query("SELECT key, value, description, updated_at FROM app_settings ORDER BY key ASC", [])).rows;
  return NextResponse.json(rows);
}

export async function PATCH(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['ADMIN']);
  if (forbidden) return forbidden;

  const body = await req.json();
  const key = String(body?.key || '').trim();
  const value = String(body?.value ?? '').trim();
  if (!key) return NextResponse.json({ detail: 'key is required' }, { status: 400 });

  const db = await getDb();
  const existing = (await db.query("SELECT * FROM app_settings WHERE key = $1", [key])).rows[0] as any;
  if (!existing) return NextResponse.json({ detail: 'Setting not found' }, { status: 404 });

  const now = nowIso();
  await db.query("UPDATE app_settings SET value = $1, updated_at = $2 WHERE key = $3", [value, now, key]);
  await logActivity(db, auth.user.id, 'SETTING_UPDATED', 'setting', existing.id, `Updated setting '${key}' to '${value}'.`);

  return NextResponse.json({ key, value, description: existing.description, updated_at: now });
}
