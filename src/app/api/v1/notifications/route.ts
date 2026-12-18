import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/server-auth';
import { getDb } from '@/lib/server-db';

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;

  const db = await getDb();
  const rows = (await db.query('SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [auth.user.id])).rows as any[];

  return NextResponse.json(
    rows.map((n) => ({
      ...n,
      is_read: Boolean(n.is_read),
    }))
  );
}
