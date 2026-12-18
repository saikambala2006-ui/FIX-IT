import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/server-auth';
import { getDb, hashPassword, logActivity, nowIso, verifyPassword } from '@/lib/server-db';

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const body = await req.json();
  const currentPassword = String(body?.current_password || '');
  const newPassword = String(body?.new_password || '');

  if (!verifyPassword(currentPassword, auth.user.password_hash)) {
    return NextResponse.json({ detail: 'Current password is incorrect' }, { status: 400 });
  }
  if (newPassword.length < 8) {
    return NextResponse.json({ detail: 'New password must be at least 8 characters' }, { status: 400 });
  }

  const db = await getDb();
  await db.query('UPDATE users SET password_hash = $1, updated_at = $2 WHERE id = $3', [hashPassword(newPassword), nowIso(), auth.user.id]);
  await logActivity(db, auth.user.id, 'PASSWORD_CHANGED', 'user', auth.user.id, `${auth.user.name} updated password.`);
  return NextResponse.json({ message: 'Password updated successfully' });
}
