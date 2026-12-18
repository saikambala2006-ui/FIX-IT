import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from './server-db';

const SECRET_KEY = process.env.SECRET_KEY || 'fixit-local-dev-secret-key-do-not-use-in-prod-2026';
const TOKEN_TTL_SECONDS = 60 * 60 * 8; // 8 hours

export interface DbUser {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: 'ADMIN' | 'MANAGER' | 'DEVELOPER';
  job_title: string | null;
  technologies: string;
  is_active: boolean | number;
  created_at: string;
  updated_at: string;
  last_active_at: string | null;
}

export function serializeUser(u: DbUser) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    job_title: u.job_title,
    technologies: safeJsonParse(u.technologies, []),
    is_active: Boolean(u.is_active),
    created_at: u.created_at,
    last_active_at: u.last_active_at,
  };
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(b64, 'base64').toString('utf8');
}

export function signJwt(userId: string, role: string): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncode(
    JSON.stringify({ sub: userId, role, iat: now, exp: now + TOKEN_TTL_SECONDS })
  );
  const sig = base64UrlEncode(
    crypto.createHmac('sha256', SECRET_KEY).update(`${header}.${payload}`).digest()
  );
  return `${header}.${payload}.${sig}`;
}

export function verifyJwt(token: string): { sub: string; role: string } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, sig] = parts;
    const expectedSig = base64UrlEncode(
      crypto.createHmac('sha256', SECRET_KEY).update(`${header}.${payload}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const decoded = JSON.parse(base64UrlDecode(payload)) as { sub: string; role: string; exp: number };
    if (decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return { sub: decoded.sub, role: decoded.role };
  } catch {
    return null;
  }
}

export async function authenticateRequest(req: NextRequest): Promise<{ user: DbUser } | { error: NextResponse }> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { error: NextResponse.json({ detail: 'Authentication required' }, { status: 401 }) };
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyJwt(token);
  if (!payload) {
    return { error: NextResponse.json({ detail: 'Invalid or expired authentication token' }, { status: 401 }) };
  }
  const db = await getDb();
  const { rows } = await db.query('SELECT * FROM users WHERE id = $1', [payload.sub]);
  const user = rows[0] as DbUser | undefined;
  if (!user) {
    return { error: NextResponse.json({ detail: 'User not found' }, { status: 401 }) };
  }
  if (!user.is_active) {
    return {
      error: NextResponse.json({ detail: 'Account is deactivated. Contact an administrator.' }, { status: 403 }),
    };
  }
  return { user };
}

export function requireRole(user: DbUser, roles: Array<'ADMIN' | 'MANAGER' | 'DEVELOPER'>): NextResponse | null {
  if (!roles.includes(user.role)) {
    return NextResponse.json({ detail: 'You do not have permission to perform this action' }, { status: 403 });
  }
  return null;
}
