import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, serializeUser } from '@/lib/server-auth';

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;
  return NextResponse.json(serializeUser(auth.user));
}
