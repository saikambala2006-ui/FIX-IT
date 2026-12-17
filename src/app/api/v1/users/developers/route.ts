import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, DbUser, requireRole, serializeUser } from '@/lib/server-auth';
import { getDb } from '@/lib/server-db';

export async function GET(req: NextRequest) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['MANAGER', 'ADMIN']);
  if (forbidden) return forbidden;

  const db = getDb();
  const rows = db.prepare("SELECT * FROM users WHERE role = 'DEVELOPER' AND is_active = 1 ORDER BY name ASC").all() as unknown as DbUser[];
  return NextResponse.json(rows.map(serializeUser));
}
