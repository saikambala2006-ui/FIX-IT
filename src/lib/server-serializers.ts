import { Pool } from 'pg';
import { DbUser, safeJsonParse, serializeUser } from './server-auth';

export async function serializeProject(db: Pool, p: any) {
  const mgr = (await db.query('SELECT * FROM users WHERE id = $1', [p.manager_id])).rows[0] as DbUser | undefined;
  const membersCount = Number((await db.query('SELECT COUNT(*) cnt FROM project_members WHERE project_id = $1', [p.id])).rows[0]?.cnt || 0);
  const ticketsCount = Number((await db.query('SELECT COUNT(*) cnt FROM tickets WHERE project_id = $1', [p.id])).rows[0]?.cnt || 0);
  const approvedCount = Number((await db.query("SELECT COUNT(*) cnt FROM tickets WHERE project_id = $1 AND status = 'APPROVED'", [p.id])).rows[0]?.cnt || 0);
  const sourceFiles = (await db.query('SELECT id,filename,content_type,size,uploaded_at FROM project_files WHERE project_id = $1 ORDER BY uploaded_at DESC', [p.id])).rows;
  return {
    id:p.id, code:p.code, name:p.name, description:p.description, project_type:p.project_type,
    technologies:safeJsonParse(p.technologies, []), requirements:p.requirements || '', source_files:sourceFiles,
    github_url:p.github_url, docs_url:p.docs_url, start_date:p.start_date, target_date:p.target_date, status:p.status,
    manager_id:p.manager_id, manager:mgr ? serializeUser(mgr) : null, members_count:membersCount, tickets_count:ticketsCount,
    approved_tickets_count:approvedCount, created_at:p.created_at, updated_at:p.updated_at,
  };
}

export async function serializeTicket(db: Pool, t: any) {
  const proj=(await db.query('SELECT id,name,code,manager_id FROM projects WHERE id = $1',[t.project_id])).rows[0];
  const dev=t.assigned_developer_id ? (await db.query('SELECT * FROM users WHERE id = $1',[t.assigned_developer_id])).rows[0] as DbUser|undefined : undefined;
  const creator=(await db.query('SELECT * FROM users WHERE id = $1',[t.created_by_id])).rows[0] as DbUser|undefined;
  const subsCount=Number((await db.query('SELECT COUNT(*) cnt FROM submissions WHERE ticket_id = $1',[t.id])).rows[0]?.cnt||0);
  return {
    id:t.id,ticket_key:t.ticket_key,title:t.title,project_id:t.project_id,project_name:proj?.name||null,project_code:proj?.code||null,
    category:t.category,description:t.description,problem_statement:t.problem_statement,expected_behaviour:t.expected_behaviour,
    actual_behaviour:t.actual_behaviour,reproduction_steps:t.reproduction_steps,technologies:safeJsonParse(t.technologies,[]),
    priority:t.priority,difficulty:t.difficulty,assigned_developer_id:t.assigned_developer_id,assigned_developer:dev?serializeUser(dev):null,
    created_by_id:t.created_by_id,created_by:creator?serializeUser(creator):null,deadline:t.deadline,status:t.status,
    submissions_count:subsCount,created_at:t.created_at,updated_at:t.updated_at,
  };
}

export async function serializeSubmission(db: Pool, sub:any) {
  const ticket=(await db.query('SELECT id,ticket_key,title,project_id FROM tickets WHERE id = $1',[sub.ticket_id])).rows[0];
  const proj=ticket ? (await db.query('SELECT id,name FROM projects WHERE id = $1',[ticket.project_id])).rows[0] : null;
  const dev=(await db.query('SELECT * FROM users WHERE id = $1',[sub.developer_id])).rows[0] as DbUser|undefined;
  const reviews=(await db.query('SELECT * FROM reviews WHERE submission_id = $1 ORDER BY reviewed_at DESC',[sub.id])).rows;
  const serializedReviews=await Promise.all(reviews.map(async(r:any)=>{
    const revUser=(await db.query('SELECT * FROM users WHERE id = $1',[r.reviewer_id])).rows[0] as DbUser|undefined;
    return {id:r.id,submission_id:r.submission_id,ticket_id:r.ticket_id,reviewer_id:r.reviewer_id,reviewer:revUser?serializeUser(revUser):null,decision:r.decision,feedback:r.feedback,reviewed_at:r.reviewed_at};
  }));
  return {id:sub.id,ticket_id:sub.ticket_id,ticket_key:ticket?.ticket_key||null,ticket_title:ticket?.title||null,project_id:ticket?.project_id||null,
    project_name:proj?.name||null,developer_id:sub.developer_id,developer:dev?serializeUser(dev):null,version:sub.version,
    explanation:sub.explanation,github_repo_url:sub.github_repo_url,github_pr_url:sub.github_pr_url,code_snippets:safeJsonParse(sub.code_snippets,{}),
    attachments:safeJsonParse(sub.attachments,[]),completion_notes:sub.completion_notes,status:sub.status,submitted_at:sub.submitted_at,reviews:serializedReviews};
}
