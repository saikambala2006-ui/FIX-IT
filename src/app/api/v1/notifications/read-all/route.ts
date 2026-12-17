import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/server-auth';
import { getDb } from '@/lib/server-db';

export async function POST(req: NextRequest) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;

  const db = getDb();
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0').run(auth.user.id);
  return NextResponse.json({ message: 'All notifications marked as read' });
}
