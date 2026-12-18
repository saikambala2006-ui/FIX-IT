import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, DbUser, requireRole, serializeUser } from '@/lib/server-auth';
import { getDb } from '@/lib/server-db';

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['ADMIN']);
  if (forbidden) return forbidden;

  const db = await getDb();
  const logs = (await db.query("SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 100", [])).rows as any[];
  const users = new Map(
    ((await db.query("SELECT * FROM users", [])).rows as unknown as DbUser[]).map((u) => [u.id, serializeUser(u)])
  );

  return NextResponse.json(
    logs.map((l) => ({
      id: l.id,
      actor_id: l.actor_id,
      actor: l.actor_id ? users.get(l.actor_id) || null : null,
      action: l.action,
      entity_type: l.entity_type,
      entity_id: l.entity_id,
      details: l.details,
      created_at: l.created_at,
    }))
  );
}
