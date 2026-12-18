import { NextRequest, NextResponse } from 'next/server';
import { getDb, logActivity, nowIso, verifyPassword } from '@/lib/server-db';
import { DbUser, serializeUser, signJwt } from '@/lib/server-auth';

export async function POST(req: NextRequest) {
  try {
    let body: { email?: string; password?: string } | null = null;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ detail: 'Invalid request payload' }, { status: 400 });
    }
    const email = String(body?.email || '').toLowerCase().trim();
    const password = String(body?.password || '');

    if (!email || !password) {
      return NextResponse.json({ detail: 'Email and password are required' }, { status: 400 });
    }

    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as DbUser | undefined;
    if (!user || !verifyPassword(password, user.password_hash)) {
      return NextResponse.json({ detail: 'Invalid email or password' }, { status: 401 });
    }
    if (!user.is_active) {
      return NextResponse.json({ detail: 'Account is deactivated. Contact an administrator.' }, { status: 403 });
    }

    const now = nowIso();
    db.prepare('UPDATE users SET last_active_at = ? WHERE id = ?').run(now, user.id);
    logActivity(db, user.id, 'USER_LOGIN', 'user', user.id, `${user.name} (${user.role}) signed in.`);
    user.last_active_at = now;

    const token = signJwt(user.id, user.role);
    return NextResponse.json({
      access_token: token,
      token_type: 'bearer',
      user: serializeUser(user),
    });
  } catch (err) {
    console.error('[login] unexpected error:', err);
    return NextResponse.json({ detail: 'Server error. Please try again.' }, { status: 500 });
  }
}
