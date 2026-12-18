import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/server-auth';
import { getDb } from '@/lib/server-db';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;

  const { id } = await params;
  const db = await getDb();
  const notif = (await db.query("SELECT * FROM notifications WHERE id = $1 AND user_id = $2", [id, auth.user.id])).rows[0] as any;
  if (!notif) return NextResponse.json({ detail: 'Notification not found' }, { status: 404 });

  await db.query("UPDATE notifications SET is_read = 1 WHERE id = $1", [id]);
  return NextResponse.json({ ...notif, is_read: true });
}
