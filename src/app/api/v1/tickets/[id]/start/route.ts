import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/server-auth';
import { getDb, logActivity, nowIso } from '@/lib/server-db';
import { serializeTicket } from '@/lib/server-serializers';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;

  const { id } = await params;
  const db = getDb();
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id) as any;
  if (!ticket) return NextResponse.json({ detail: 'Ticket not found' }, { status: 404 });

  if (auth.user.role === 'DEVELOPER' && ticket.assigned_developer_id !== auth.user.id) {
    return NextResponse.json({ detail: 'Ticket is not assigned to you' }, { status: 403 });
  }
  if (ticket.status === 'APPROVED') {
    return NextResponse.json({ detail: 'Approved tickets cannot be reopened' }, { status: 400 });
  }

  db.prepare("UPDATE tickets SET status = 'IN_PROGRESS', updated_at = ? WHERE id = ?").run(nowIso(), id);
  logActivity(db, auth.user.id, 'TICKET_STARTED', 'ticket', id, `${auth.user.name} started working on ${ticket.ticket_key}.`);
  const updated = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id) as any;
  return NextResponse.json(serializeTicket(db, updated));
}
