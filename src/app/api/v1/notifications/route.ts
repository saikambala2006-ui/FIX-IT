import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/server-auth';
import { getDb } from '@/lib/server-db';

export async function GET(req: NextRequest) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;

  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(auth.user.id) as any[];

  return NextResponse.json(
    rows.map((n) => ({
      ...n,
      is_read: Boolean(n.is_read),
    }))
  );
}
