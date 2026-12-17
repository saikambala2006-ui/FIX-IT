import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/server-auth';
import { getDb, logActivity } from '@/lib/server-db';

export async function POST(req: NextRequest) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const db = getDb();
  logActivity(db, auth.user.id, 'USER_LOGOUT', 'user', auth.user.id, `${auth.user.name} signed out.`);
  return NextResponse.json({ message: 'Signed out successfully' });
}
