import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/server-auth';
import { createNotification, getDb, logActivity, newId, nowIso } from '@/lib/server-db';
import { serializeSubmission } from '@/lib/server-serializers';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;

  if (auth.user.role !== 'DEVELOPER') {
    return NextResponse.json({ detail: 'Only developers can submit solutions' }, { status: 403 });
  }

  const { id: ticketId } = await params;
  const db = getDb();
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticketId) as any;
  if (!ticket) return NextResponse.json({ detail: 'Ticket not found' }, { status: 404 });

  if (ticket.assigned_developer_id !== auth.user.id) {
    return NextResponse.json({ detail: 'You are not assigned to this ticket' }, { status: 403 });
  }
  if (ticket.status === 'APPROVED') {
    return NextResponse.json({ detail: 'Ticket is already approved' }, { status: 400 });
  }

  const body = await req.json();
  const explanation = String(body?.explanation || '').trim();
  if (explanation.length < 10) {
    return NextResponse.json({ detail: 'Solution explanation must be at least 10 characters' }, { status: 400 });
  }

  const latest = db
    .prepare('SELECT MAX(version) as max_v FROM submissions WHERE ticket_id = ?')
    .get(ticketId) as { max_v: number | null };
  const nextVersion = (latest?.max_v || 0) + 1;

  const subId = newId();
  const now = nowIso();
  db.prepare(
    'INSERT INTO submissions (id, ticket_id, developer_id, version, explanation, github_repo_url, github_pr_url, code_snippets, attachments, completion_notes, status, submitted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    subId,
    ticketId,
    auth.user.id,
    nextVersion,
    explanation,
    body?.github_repo_url || null,
    body?.github_pr_url || null,
    JSON.stringify(body?.code_snippets || {}),
    JSON.stringify(Array.isArray(body?.attachments) ? body.attachments : []),
    body?.completion_notes || null,
    'PENDING_REVIEW',
    now
  );

  db.prepare("UPDATE tickets SET status = 'IN_REVIEW', updated_at = ? WHERE id = ?").run(now, ticketId);

  const proj = db.prepare('SELECT manager_id FROM projects WHERE id = ?').get(ticket.project_id) as any;
  if (proj?.manager_id) {
    createNotification(
      db,
      proj.manager_id,
      `Submission Received: ${ticket.ticket_key}`,
      `${auth.user.name} submitted solution v${nextVersion} for ${ticket.ticket_key}: ${ticket.title}.`,
      'SUBMISSION_RECEIVED',
      'submission',
      subId
    );
  }
  logActivity(db, auth.user.id, 'SUBMISSION_CREATED', 'submission', subId, `${auth.user.name} submitted v${nextVersion} for ${ticket.ticket_key}.`);

  const created = db.prepare('SELECT * FROM submissions WHERE id = ?').get(subId) as any;
  return NextResponse.json(serializeSubmission(db, created), { status: 201 });
}
