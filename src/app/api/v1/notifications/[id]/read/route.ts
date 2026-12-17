import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/server-auth';
import { getDb } from '@/lib/server-db';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;

  const { id } = await params;
  const db = getDb();
  const notif = db.prepare('SELECT * FROM notifications WHERE id = ? AND user_id = ?').get(id, auth.user.id) as any;
  if (!notif) return NextResponse.json({ detail: 'Notification not found' }, { status: 404 });

  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(id);
  return NextResponse.json({ ...notif, is_read: true });
}
