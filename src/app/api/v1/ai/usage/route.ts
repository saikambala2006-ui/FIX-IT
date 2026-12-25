import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, requireRole } from '@/lib/server-auth';
import { getDb } from '@/lib/server-db';

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['ADMIN']);
  if (forbidden) return forbidden;

  const db = await getDb();
  const total = (await db.query('SELECT COUNT(*)::int AS count FROM ai_conversations')).rows[0].count;
  const errors = (await db.query("SELECT COUNT(*)::int AS count FROM ai_conversations WHERE status = 'error'")).rows[0].count;
  const byDeveloper = (await db.query(`
    SELECT u.id, u.name, COUNT(a.id)::int AS requests,
           COUNT(*) FILTER (WHERE a.status = 'error')::int AS errors
    FROM users u LEFT JOIN ai_conversations a ON a.user_id = u.id
    WHERE u.role = 'DEVELOPER'
    GROUP BY u.id, u.name ORDER BY requests DESC, u.name
  `)).rows;
  const byFeature = (await db.query(`
    SELECT feature, COUNT(*)::int AS requests,
           COUNT(*) FILTER (WHERE status = 'error')::int AS errors
    FROM ai_conversations GROUP BY feature ORDER BY requests DESC
  `)).rows;
  const recent = (await db.query(`
    SELECT a.id, u.name AS developer_name, a.feature, a.status, a.error_code, a.created_at
    FROM ai_conversations a JOIN users u ON u.id = a.user_id
    ORDER BY a.created_at DESC LIMIT 50
  `)).rows;

  return NextResponse.json({ total_requests: total, api_errors: errors, by_developer: byDeveloper, by_feature: byFeature, recent_activity: recent });
}
