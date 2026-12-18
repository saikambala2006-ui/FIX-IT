import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, DbUser, requireRole, serializeUser } from '@/lib/server-auth';
import { getDb } from '@/lib/server-db';

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['MANAGER', 'ADMIN']);
  if (forbidden) return forbidden;

  const db = await getDb();
  const rows = (await db.query("SELECT * FROM users WHERE role = 'DEVELOPER' AND is_active = true ORDER BY name ASC")).rows as unknown as DbUser[];
  return NextResponse.json(rows.map(serializeUser));
}
