import { DbUser, safeJsonParse, serializeUser } from './server-auth';
import { getDb } from './server-db';

export function serializeProject(db: ReturnType<typeof getDb>, p: any) {
  const mgr = db.prepare('SELECT * FROM users WHERE id = ?').get(p.manager_id) as unknown as DbUser | undefined;
  const membersCount = (db.prepare('SELECT COUNT(*) as cnt FROM project_members WHERE project_id = ?').get(p.id) as { cnt: number }).cnt;
  const ticketsCount = (db.prepare('SELECT COUNT(*) as cnt FROM tickets WHERE project_id = ?').get(p.id) as { cnt: number }).cnt;
  const approvedCount = (db.prepare("SELECT COUNT(*) as cnt FROM tickets WHERE project_id = ? AND status = 'APPROVED'").get(p.id) as { cnt: number }).cnt;
  const sourceFiles = (db.prepare('SELECT id, filename, content_type, size, uploaded_at FROM project_files WHERE project_id = ? ORDER BY uploaded_at DESC').all(p.id) as any[])
    .map((file) => ({
      id: file.id,
      filename: file.filename,
      content_type: file.content_type,
      size: file.size,
      uploaded_at: file.uploaded_at,
    }));

  return {
    id: p.id,
    code: p.code,
    name: p.name,
    description: p.description,
    project_type: p.project_type,
    technologies: safeJsonParse(p.technologies, []),
    requirements: p.requirements || '',
    source_files: sourceFiles,
    github_url: p.github_url,
    docs_url: p.docs_url,
    start_date: p.start_date,
    target_date: p.target_date,
    status: p.status,
    manager_id: p.manager_id,
    manager: mgr ? serializeUser(mgr) : null,
    members_count: membersCount,
    tickets_count: ticketsCount,
    approved_tickets_count: approvedCount,
    created_at: p.created_at,
    updated_at: p.updated_at,
  };
}

export function serializeTicket(db: ReturnType<typeof getDb>, t: any) {
  const proj = db.prepare('SELECT id, name, code, manager_id FROM projects WHERE id = ?').get(t.project_id) as any;
  const dev = t.assigned_developer_id
    ? (db.prepare('SELECT * FROM users WHERE id = ?').get(t.assigned_developer_id) as unknown as DbUser | undefined)
    : undefined;
  const creator = db.prepare('SELECT * FROM users WHERE id = ?').get(t.created_by_id) as unknown as DbUser | undefined;
  const subsCount = (db.prepare('SELECT COUNT(*) as cnt FROM submissions WHERE ticket_id = ?').get(t.id) as { cnt: number }).cnt;

  return {
    id: t.id,
    ticket_key: t.ticket_key,
    title: t.title,
    project_id: t.project_id,
    project_name: proj?.name || null,
    project_code: proj?.code || null,
    category: t.category,
    description: t.description,
    problem_statement: t.problem_statement,
    expected_behaviour: t.expected_behaviour,
    actual_behaviour: t.actual_behaviour,
    reproduction_steps: t.reproduction_steps,
    technologies: safeJsonParse(t.technologies, []),
    priority: t.priority,
    difficulty: t.difficulty,
    assigned_developer_id: t.assigned_developer_id,
    assigned_developer: dev ? serializeUser(dev) : null,
    created_by_id: t.created_by_id,
    created_by: creator ? serializeUser(creator) : null,
    deadline: t.deadline,
    status: t.status,
    submissions_count: subsCount,
    created_at: t.created_at,
    updated_at: t.updated_at,
  };
}

export function serializeSubmission(db: ReturnType<typeof getDb>, sub: any) {
  const ticket = db.prepare('SELECT id, ticket_key, title, project_id FROM tickets WHERE id = ?').get(sub.ticket_id) as any;
  const proj = ticket ? (db.prepare('SELECT id, name FROM projects WHERE id = ?').get(ticket.project_id) as any) : null;
  const dev = db.prepare('SELECT * FROM users WHERE id = ?').get(sub.developer_id) as unknown as DbUser | undefined;
  const reviews = db.prepare('SELECT * FROM reviews WHERE submission_id = ? ORDER BY reviewed_at DESC').all(sub.id) as any[];

  return {
    id: sub.id,
    ticket_id: sub.ticket_id,
    ticket_key: ticket?.ticket_key || null,
    ticket_title: ticket?.title || null,
    project_id: ticket?.project_id || null,
    project_name: proj?.name || null,
    developer_id: sub.developer_id,
    developer: dev ? serializeUser(dev) : null,
    version: sub.version,
    explanation: sub.explanation,
    github_repo_url: sub.github_repo_url,
    github_pr_url: sub.github_pr_url,
    code_snippets: safeJsonParse(sub.code_snippets, {}),
    attachments: safeJsonParse(sub.attachments, []),
    completion_notes: sub.completion_notes,
    status: sub.status,
    submitted_at: sub.submitted_at,
    reviews: reviews.map((r) => {
      const revUser = db.prepare('SELECT * FROM users WHERE id = ?').get(r.reviewer_id) as unknown as DbUser | undefined;
      return {
        id: r.id,
        submission_id: r.submission_id,
        ticket_id: r.ticket_id,
        reviewer_id: r.reviewer_id,
        reviewer: revUser ? serializeUser(revUser) : null,
        decision: r.decision,
        feedback: r.feedback,
        reviewed_at: r.reviewed_at,
      };
    }),
  };
}
