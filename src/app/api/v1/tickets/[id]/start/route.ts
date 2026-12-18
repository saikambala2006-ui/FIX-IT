import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/server-auth';
import { getDb, logActivity, nowIso } from '@/lib/server-db';
import { serializeTicket } from '@/lib/server-serializers';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;

  const { id } = await params;
  const db = await getDb();
  const ticket = (await db.query("SELECT * FROM tickets WHERE id = $1", [id])).rows[0] as any;
  if (!ticket) return NextResponse.json({ detail: 'Ticket not found' }, { status: 404 });

  if (auth.user.role === 'DEVELOPER' && ticket.assigned_developer_id !== auth.user.id) {
    return NextResponse.json({ detail: 'Ticket is not assigned to you' }, { status: 403 });
  }
  if (ticket.status === 'APPROVED') {
    return NextResponse.json({ detail: 'Approved tickets cannot be reopened' }, { status: 400 });
  }

  await db.query("UPDATE tickets SET status = 'IN_PROGRESS', updated_at = $1 WHERE id = $2", [nowIso(), id]);
  await logActivity(db, auth.user.id, 'TICKET_STARTED', 'ticket', id, `${auth.user.name} started working on ${ticket.ticket_key}.`);
  const updated = (await db.query("SELECT * FROM tickets WHERE id = $1", [id])).rows[0] as any;
  return NextResponse.json(await serializeTicket(db, updated));
}
