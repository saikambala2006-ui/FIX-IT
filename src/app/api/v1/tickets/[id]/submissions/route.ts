import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/server-auth';
import { createNotification, getDb, logActivity, newId, nowIso } from '@/lib/server-db';
import { serializeSubmission } from '@/lib/server-serializers';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;

  if (auth.user.role !== 'DEVELOPER') {
    return NextResponse.json({ detail: 'Only developers can submit solutions' }, { status: 403 });
  }

  const { id: ticketId } = await params;
  const db = await getDb();
  const ticket = (await db.query("SELECT * FROM tickets WHERE id = $1", [ticketId])).rows[0] as any;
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

  const latest=(await db.query('SELECT MAX(version) max_v FROM submissions WHERE ticket_id = $1',[ticketId])).rows[0] as {max_v:number|null};
  const nextVersion=(latest?.max_v||0)+1;

  const subId = newId();
  const now = nowIso();
  await db.query('INSERT INTO submissions (id,ticket_id,developer_id,version,explanation,github_repo_url,github_pr_url,code_snippets,attachments,completion_notes,status,submitted_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',
    [subId,ticketId,auth.user.id,nextVersion,explanation,body?.github_repo_url||null,body?.github_pr_url||null,JSON.stringify(body?.code_snippets||{}),JSON.stringify(Array.isArray(body?.attachments)?body.attachments:[]),body?.completion_notes||null,'PENDING_REVIEW',now]);

  await db.query("UPDATE tickets SET status = 'IN_REVIEW', updated_at = $1 WHERE id = $2",[now,ticketId]);

  const proj = (await db.query("SELECT manager_id FROM projects WHERE id = $1", [ticket.project_id])).rows[0] as any;
  if (proj?.manager_id) {
    await createNotification(
      db,
      proj.manager_id,
      `Submission Received: ${ticket.ticket_key}`,
      `${auth.user.name} submitted solution v${nextVersion} for ${ticket.ticket_key}: ${ticket.title}.`,
      'SUBMISSION_RECEIVED',
      'submission',
      subId
    );
  }
  await logActivity(db, auth.user.id, 'SUBMISSION_CREATED', 'submission', subId, `${auth.user.name} submitted v${nextVersion} for ${ticket.ticket_key}.`);

  const created = (await db.query("SELECT * FROM submissions WHERE id = $1", [subId])).rows[0] as any;
  return NextResponse.json(await serializeSubmission(db, created), { status: 201 });
}
