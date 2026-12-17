import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, requireRole } from '@/lib/server-auth';
import { createNotification, getDb, logActivity, newId, nowIso } from '@/lib/server-db';
import { serializeSubmission } from '@/lib/server-serializers';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['MANAGER', 'ADMIN']);
  if (forbidden) return forbidden;

  const { id: submissionId } = await params;
  const db = getDb();
  const sub = db.prepare('SELECT * FROM submissions WHERE id = ?').get(submissionId) as any;
  if (!sub) return NextResponse.json({ detail: 'Submission not found' }, { status: 404 });

  if (sub.developer_id === auth.user.id) {
    return NextResponse.json({ detail: 'You cannot review your own submission' }, { status: 403 });
  }

  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(sub.ticket_id) as any;
  if (!ticket) return NextResponse.json({ detail: 'Associated ticket not found' }, { status: 404 });

  const proj = db.prepare('SELECT manager_id FROM projects WHERE id = ?').get(ticket.project_id) as any;
  if (auth.user.role === 'MANAGER' && proj?.manager_id !== auth.user.id) {
    return NextResponse.json({ detail: 'You cannot review submissions belonging to a project you do not manage' }, { status: 403 });
  }

  if (sub.status !== 'PENDING_REVIEW') {
    return NextResponse.json({ detail: 'This submission has already been reviewed' }, { status: 400 });
  }

  const body = await req.json();
  const decision = String(body?.decision || '').toUpperCase();
  const feedback = body?.feedback ? String(body.feedback).trim() : null;

  if (!['APPROVED', 'REJECTED'].includes(decision)) {
    return NextResponse.json({ detail: 'Decision must be APPROVED or REJECTED' }, { status: 400 });
  }
  if (decision === 'REJECTED' && (!feedback || feedback.length < 5)) {
    return NextResponse.json({ detail: 'Meaningful feedback (at least 5 characters) is required when rejecting' }, { status: 400 });
  }

  const now = nowIso();
  const reviewId = newId();
  db.prepare(
    'INSERT INTO reviews (id, submission_id, ticket_id, reviewer_id, decision, feedback, reviewed_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(reviewId, submissionId, ticket.id, auth.user.id, decision, feedback, now);

  if (decision === 'APPROVED') {
    db.prepare("UPDATE submissions SET status = 'APPROVED' WHERE id = ?").run(submissionId);
    db.prepare("UPDATE tickets SET status = 'APPROVED', updated_at = ? WHERE id = ?").run(now, ticket.id);
    createNotification(
      db,
      sub.developer_id,
      `Submission Approved: ${ticket.ticket_key}`,
      `${auth.user.name} approved your submission v${sub.version} for ${ticket.ticket_key}.${feedback ? ' Feedback: ' + feedback : ''}`,
      'SUBMISSION_APPROVED',
      'ticket',
      ticket.id
    );
    logActivity(db, auth.user.id, 'SUBMISSION_APPROVED', 'review', reviewId, `${auth.user.name} approved v${sub.version} for ${ticket.ticket_key}.`);
  } else {
    db.prepare("UPDATE submissions SET status = 'REJECTED' WHERE id = ?").run(submissionId);
    db.prepare("UPDATE tickets SET status = 'IN_PROGRESS', updated_at = ? WHERE id = ?").run(now, ticket.id);
    createNotification(
      db,
      sub.developer_id,
      `Submission Rejected: ${ticket.ticket_key}`,
      `${auth.user.name} requested changes on v${sub.version} for ${ticket.ticket_key}. Feedback: ${feedback}`,
      'SUBMISSION_REJECTED',
      'ticket',
      ticket.id
    );
    logActivity(db, auth.user.id, 'SUBMISSION_REJECTED', 'review', reviewId, `${auth.user.name} rejected v${sub.version} for ${ticket.ticket_key}.`);
  }

  const updated = db.prepare('SELECT * FROM submissions WHERE id = ?').get(submissionId) as any;
  return NextResponse.json(serializeSubmission(db, updated));
}
