import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/server-auth';
import { getDb } from '@/lib/server-db';
import { serializeSubmission } from '@/lib/server-serializers';

export async function GET(req: NextRequest) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;

  const { searchParams } = new URL(req.url);
  const ticketId = searchParams.get('ticket_id');
  const statusFilter = searchParams.get('status');

  const db = getDb();
  let subs = db.prepare('SELECT * FROM submissions ORDER BY submitted_at DESC').all() as any[];

  if (auth.user.role === 'DEVELOPER') {
    subs = subs.filter((s) => s.developer_id === auth.user.id);
  } else if (auth.user.role === 'MANAGER') {
    const managedProjIds = new Set(
      (db.prepare('SELECT id FROM projects WHERE manager_id = ?').all(auth.user.id) as any[]).map((p) => p.id)
    );
    const allowedTicketIds = new Set(
      (db.prepare('SELECT id, project_id FROM tickets').all() as any[])
        .filter((t) => managedProjIds.has(t.project_id))
        .map((t) => t.id)
    );
    subs = subs.filter((s) => allowedTicketIds.has(s.ticket_id));
  }

  if (ticketId) subs = subs.filter((s) => s.ticket_id === ticketId);
  if (statusFilter) subs = subs.filter((s) => s.status === statusFilter);

  return NextResponse.json(subs.map((s) => serializeSubmission(db, s)));
}
