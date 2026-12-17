import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/server-auth';
import { getDb, hashPassword, logActivity, nowIso, verifyPassword } from '@/lib/server-db';

export async function POST(req: NextRequest) {
  const auth = authenticateRequest(req);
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

  const db = getDb();
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
    hashPassword(newPassword),
    nowIso(),
    auth.user.id
  );
  logActivity(db, auth.user.id, 'PASSWORD_CHANGED', 'user', auth.user.id, `${auth.user.name} updated password.`);
  return NextResponse.json({ message: 'Password updated successfully' });
}
