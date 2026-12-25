import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/server-auth';
import { getDb } from '@/lib/server-db';

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;

  const db = await getDb();
  await db.query("UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE", [auth.user.id]);
  return NextResponse.json({ message: 'All notifications marked as read' });
}
