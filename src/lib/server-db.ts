import crypto from 'node:crypto';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// Vercel's filesystem is read-only except /tmp, so the SQLite file must live there.
// NOTE: /tmp is per-instance and wiped on cold start, so this is demo-grade storage only.
const ON_VERCEL = !!process.env.VERCEL;
const DB_PATH =
  process.env.FIXIT_DB_PATH ||
  (ON_VERCEL ? '/tmp/fixit.db' : path.join(process.cwd(), 'fixit.db'));

// Seed demo data in development, or in production when explicitly enabled (needed for the Vercel demo).
const SHOULD_SEED = process.env.NODE_ENV !== 'production' || process.env.FIXIT_SEED_DEMO === 'true';

let _db: DatabaseSync | null = null;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const parts = stored.split(':');
    if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
    const [, salt, originalHash] = parts;
    const derived = crypto.scryptSync(password, salt, 64);
    const originalBuf = Buffer.from(originalHash, 'hex');
    if (derived.length !== originalBuf.length) return false;
    return crypto.timingSafeEqual(derived, originalBuf);
  } catch {
    return false;
  }
}

export function newId(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function getDb(): DatabaseSync {
  if (_db) return _db;
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('ADMIN','MANAGER','DEVELOPER')),
      job_title TEXT,
      technologies TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_active_at TEXT
    );
    CREATE INDEX IF NOT EXISTS ix_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS ix_users_role ON users(role);

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      project_type TEXT NOT NULL DEFAULT 'Web Application',
      technologies TEXT NOT NULL DEFAULT '[]',
      github_url TEXT,
      docs_url TEXT,
      start_date TEXT,
      target_date TEXT,
      status TEXT NOT NULL CHECK(status IN ('PLANNING','ACTIVE','ON_HOLD','COMPLETED','ARCHIVED')) DEFAULT 'PLANNING',
      manager_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS ix_projects_manager ON projects(manager_id);
    CREATE INDEX IF NOT EXISTS ix_projects_status ON projects(status);

    CREATE TABLE IF NOT EXISTS project_members (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role_in_project TEXT NOT NULL DEFAULT 'Developer',
      added_at TEXT NOT NULL,
      UNIQUE(project_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS ix_project_members_proj_user ON project_members(project_id, user_id);

    CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY,
      ticket_key TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      category TEXT NOT NULL CHECK(category IN ('BUG','FEATURE','IMPROVEMENT','TASK','API','DATABASE','UI/UX')),
      description TEXT NOT NULL,
      problem_statement TEXT NOT NULL,
      expected_behaviour TEXT NOT NULL,
      actual_behaviour TEXT NOT NULL,
      reproduction_steps TEXT NOT NULL,
      technologies TEXT NOT NULL DEFAULT '[]',
      priority TEXT NOT NULL CHECK(priority IN ('LOW','MEDIUM','HIGH','CRITICAL')) DEFAULT 'MEDIUM',
      difficulty TEXT NOT NULL CHECK(difficulty IN ('BEGINNER','INTERMEDIATE','ADVANCED')) DEFAULT 'INTERMEDIATE',
      assigned_developer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_by_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      deadline TEXT,
      status TEXT NOT NULL CHECK(status IN ('OPEN','ASSIGNED','IN_PROGRESS','IN_REVIEW','APPROVED','REJECTED')) DEFAULT 'OPEN',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS ix_tickets_project_status ON tickets(project_id, status);
    CREATE INDEX IF NOT EXISTS ix_tickets_dev_status ON tickets(assigned_developer_id, status);

    CREATE TABLE IF NOT EXISTS submissions (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      developer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      version INTEGER NOT NULL DEFAULT 1,
      explanation TEXT NOT NULL,
      github_repo_url TEXT,
      github_pr_url TEXT,
      code_snippets TEXT NOT NULL DEFAULT '{}',
      attachments TEXT NOT NULL DEFAULT '[]',
      completion_notes TEXT,
      status TEXT NOT NULL CHECK(status IN ('PENDING_REVIEW','APPROVED','REJECTED')) DEFAULT 'PENDING_REVIEW',
      submitted_at TEXT NOT NULL,
      UNIQUE(ticket_id, version)
    );
    CREATE INDEX IF NOT EXISTS ix_submissions_ticket_status ON submissions(ticket_id, status);

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
      ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      reviewer_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      decision TEXT NOT NULL CHECK(decision IN ('APPROVED','REJECTED')),
      feedback TEXT,
      reviewed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'INFO',
      related_entity_type TEXT,
      related_entity_id TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS ix_notifications_user_read ON notifications(user_id, is_read);

    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      id TEXT PRIMARY KEY,
      key TEXT NOT NULL UNIQUE,
      value TEXT NOT NULL,
      description TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS project_files (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      filename TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      content_type TEXT,
      size INTEGER NOT NULL,
      uploaded_by_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      uploaded_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS ix_project_files_project ON project_files(project_id);
  `);

  const projectColumns = db.prepare('PRAGMA table_info(projects)').all() as Array<{ name: string }>;
  if (!projectColumns.some((column) => column.name === 'requirements')) {
    db.exec("ALTER TABLE projects ADD COLUMN requirements TEXT NOT NULL DEFAULT '';");
  }

  removeDefaultDemoData(db);
  if (SHOULD_SEED) {
    seedIfEmpty(db);
  }

  _db = db;
  return db;
}

export function logActivity(
  db: DatabaseSync,
  actorId: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  details: string
) {
  db.prepare(
    'INSERT INTO activity_logs (id, actor_id, action, entity_type, entity_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(newId(), actorId, action, entityType, entityId, details, nowIso());
}

export function createNotification(
  db: DatabaseSync,
  userId: string,
  title: string,
  message: string,
  type = 'INFO',
  relatedEntityType: string | null = null,
  relatedEntityId: string | null = null
) {
  db.prepare(
    'INSERT INTO notifications (id, user_id, title, message, type, related_entity_type, related_entity_id, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)'
  ).run(newId(), userId, title, message, type, relatedEntityType, relatedEntityId, nowIso());
}

function removeDefaultDemoData(db: DatabaseSync) {
  db.prepare(
    "DELETE FROM projects WHERE (code IN ('FIN', 'LED', 'POR') AND name IN ('FinFlow Checkout Engine', 'LedgerCore Reporting API', 'Internal Ops Portal'))"
  ).run();
  db.prepare(
    "DELETE FROM notifications WHERE title IN ('Ticket Assigned: FIN-101', 'New Submission Ready for Review: FIN-102', 'Ticket Overdue: LED-201')"
  ).run();
  db.prepare(
    "DELETE FROM activity_logs WHERE details IN ('Initialized FIX IT company workspace with default engineering team.', 'Created project FIN (FinFlow Checkout Engine).', 'Approved submission v1 for LED-202 by Rathan.', 'Submitted solution v1 for FIN-102.')"
  ).run();
}

function seedIfEmpty(db: DatabaseSync) {
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if (countRow.cnt > 0) return;

  const now = new Date();
  const isoOffset = (days: number, hours = 0) =>
    new Date(now.getTime() + days * 86400000 + hours * 3600000).toISOString();

  const adminId = 'user-admin';
  const mgr1Id = 'user-marcus';
  const dev1Id = 'user-sai';
  const dev2Id = 'user-aarav';
  const dev3Id = 'user-sofia';
  const dev4Id = newId();
  const dev5Id = newId();

  const insertUser = db.prepare(
    'INSERT INTO users (id, name, email, password_hash, role, job_title, technologies, is_active, created_at, updated_at, last_active_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)'
  );

  insertUser.run(adminId, 'Sai', 'admin@fixit.dev', hashPassword('Admin@123'), 'ADMIN', 'VP of Engineering', JSON.stringify(['Python', 'SQL', 'React']), isoOffset(-30), isoOffset(-30), isoOffset(0));
  insertUser.run(mgr1Id, 'Sirisha', 'marcus@fixit.dev', hashPassword('Manager@123'), 'MANAGER', 'Engineering Manager — Core Platform', JSON.stringify(['React', 'JavaScript', 'Python', 'SQL']), isoOffset(-30), isoOffset(-30), isoOffset(0, -1));
  insertUser.run(dev1Id, 'Rathan', 'sai@fixit.dev', hashPassword('Dev@123'), 'DEVELOPER', 'Full-Stack Developer', JSON.stringify(['HTML', 'CSS', 'JavaScript', 'React', 'Python', 'SQL']), isoOffset(-29), isoOffset(-29), isoOffset(0));
  insertUser.run(dev2Id, 'Nikhil', 'aarav@fixit.dev', hashPassword('Dev@123'), 'DEVELOPER', 'Frontend Engineer', JSON.stringify(['HTML', 'CSS', 'JavaScript', 'React']), isoOffset(-28), isoOffset(-28), isoOffset(0, -3));
  insertUser.run(dev3Id, 'Hemanth', 'sofia@fixit.dev', hashPassword('Dev@123'), 'DEVELOPER', 'Backend & Database Engineer', JSON.stringify(['Python', 'SQL']), isoOffset(-27), isoOffset(-27), isoOffset(0, -5));
  insertUser.run(dev4Id, 'Satya', 'satya@fixit.dev', hashPassword('Dev@123'), 'DEVELOPER', 'QA & Automation Engineer', JSON.stringify(['JavaScript', 'Python', 'SQL']), isoOffset(-26), isoOffset(-26), isoOffset(0, -4));
  insertUser.run(dev5Id, 'Ganesh', 'ganesh@fixit.dev', hashPassword('Dev@123'), 'DEVELOPER', 'Application Developer', JSON.stringify(['HTML', 'CSS', 'JavaScript', 'React']), isoOffset(-25), isoOffset(-25), isoOffset(0, -6));

  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO app_settings (id, key, value, description, updated_at) VALUES (?, ?, ?, ?, ?)'
  );
  insertSetting.run(newId(), 'company_name', 'FIX IT Engineering', 'Display name of the company workspace', nowIso());
  insertSetting.run(newId(), 'max_upload_mb', '5', 'Maximum attachment size in MB', nowIso());
  insertSetting.run(newId(), 'allow_developer_self_assign', 'false', 'Allow developers to claim OPEN tickets', nowIso());
  return;

  const p1Id = newId();
  const p2Id = newId();
  const p3Id = newId();

  const insertProj = db.prepare(
    'INSERT INTO projects (id, code, name, description, project_type, technologies, github_url, docs_url, start_date, target_date, status, manager_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  insertProj.run(p1Id, 'FIN', 'FinFlow Checkout Engine', 'Customer checkout, payment retry orchestration, and webhook reconciliation service.', 'Web Application', JSON.stringify(['HTML', 'CSS', 'JavaScript', 'React', 'Python', 'SQL']), 'https://github.com/fixit-corp/finflow-checkout', 'https://docs.fixit.dev/finflow-checkout', isoOffset(-30), isoOffset(30), 'ACTIVE', mgr1Id, isoOffset(-30), isoOffset(-1));
  insertProj.run(p2Id, 'LED', 'LedgerCore Reporting API', 'High-throughput financial reporting and SQL aggregation microservice.', 'Backend API', JSON.stringify(['Python', 'SQL']), 'https://github.com/fixit-corp/ledgercore-api', 'https://docs.fixit.dev/ledgercore-api', isoOffset(-20), isoOffset(45), 'ACTIVE', mgr1Id, isoOffset(-20), isoOffset(-1));
  insertProj.run(p3Id, 'POR', 'Internal Ops Portal', 'Internal operations console for audit trails, access control, and SLA tracking.', 'Internal Tool', JSON.stringify(['HTML', 'CSS', 'JavaScript', 'React']), 'https://github.com/fixit-corp/ops-portal', 'https://docs.fixit.dev/ops-portal', isoOffset(-10), isoOffset(60), 'PLANNING', mgr1Id, isoOffset(-10), isoOffset(-1));

  const insertMember = db.prepare(
    'INSERT INTO project_members (id, project_id, user_id, role_in_project, added_at) VALUES (?, ?, ?, ?, ?)'
  );
  insertMember.run(newId(), p1Id, dev1Id, 'Full-Stack Developer', isoOffset(-29));
  insertMember.run(newId(), p1Id, dev2Id, 'Frontend Developer', isoOffset(-28));
  insertMember.run(newId(), p2Id, dev1Id, 'Backend Contributor', isoOffset(-20));
  insertMember.run(newId(), p2Id, dev3Id, 'Database Lead', isoOffset(-20));
  insertMember.run(newId(), p3Id, dev2Id, 'UI Developer', isoOffset(-10));
  insertMember.run(newId(), p3Id, dev4Id, 'QA Engineer', isoOffset(-10));
  insertMember.run(newId(), p1Id, dev5Id, 'Application Developer', isoOffset(-9));

  const t1Id = newId();
  const t2Id = newId();
  const t3Id = newId();
  const t4Id = newId();
  const t5Id = newId();

  const insertTicket = db.prepare(
    'INSERT INTO tickets (id, ticket_key, title, project_id, category, description, problem_statement, expected_behaviour, actual_behaviour, reproduction_steps, technologies, priority, difficulty, assigned_developer_id, created_by_id, deadline, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  insertTicket.run(t1Id, 'FIN-101', 'Prevent duplicate checkout submission on double click', p1Id, 'BUG', 'Customers clicking Pay Now twice rapidly trigger two payment intent requests.', 'The checkout submit handler lacks an in-flight lock and idempotency key propagation.', 'Button disables immediately on first click and a single payment intent is created.', 'Two POST /payments requests fire within 150ms, causing duplicate charges.', '1. Open /checkout\n2. Fill valid card details\n3. Double-click Pay Now within 200ms', JSON.stringify(['React', 'JavaScript', 'HTML', 'CSS']), 'CRITICAL', 'INTERMEDIATE', dev1Id, mgr1Id, isoOffset(2), 'IN_PROGRESS', isoOffset(-5), isoOffset(-1));
  insertTicket.run(t2Id, 'FIN-102', 'Fix responsive overflow in order summary drawer on mobile', p1Id, 'UI/UX', 'Line item SKUs overflow horizontally on 375px viewports.', 'Flex container inside OrderSummary.tsx is missing min-w-0 and truncation.', 'Long SKU labels wrap or truncate cleanly without horizontal scroll.', 'Horizontal scrollbar appears on iPhone SE / 375px screens.', '1. Set viewport to 375x667\n2. Open cart drawer with a 40-char product title', JSON.stringify(['HTML', 'CSS', 'React']), 'MEDIUM', 'BEGINNER', dev2Id, mgr1Id, isoOffset(4), 'IN_REVIEW', isoOffset(-4), isoOffset(0, -4));
  insertTicket.run(t3Id, 'LED-201', 'Optimize monthly ledger aggregation SQL query', p2Id, 'DATABASE', 'Monthly reconciliation endpoint times out on accounts with >50k transactions.', 'Missing composite index on (account_id, posted_at) and N+1 Python loop.', 'Aggregation completes in under 250ms using a single indexed GROUP BY query.', 'Query takes 14.2 seconds and triggers 504 gateway timeout.', '1. Seed 50,000 ledger rows for account A-900\n2. GET /api/v1/ledger/monthly?account=A-900', JSON.stringify(['Python', 'SQL']), 'HIGH', 'ADVANCED', dev3Id, mgr1Id, isoOffset(-1), 'ASSIGNED', isoOffset(-6), isoOffset(-2));
  insertTicket.run(t4Id, 'LED-202', 'Add idempotency-key header validation to settlement endpoint', p2Id, 'API', 'Settlement POST endpoint must validate UUIDv4 Idempotency-Key header.', 'Requests without a valid Idempotency-Key currently return 500 instead of 400.', 'Return HTTP 400 with clear JSON error when Idempotency-Key is missing or malformed.', 'Unhandled ValueError raises HTTP 500.', '1. POST /api/v1/settlements without Idempotency-Key header', JSON.stringify(['Python', 'SQL']), 'HIGH', 'INTERMEDIATE', dev1Id, mgr1Id, isoOffset(5), 'APPROVED', isoOffset(-7), isoOffset(-1));
  insertTicket.run(t5Id, 'POR-301', 'Implement role filter bar on audit log table', p3Id, 'FEATURE', 'Allow compliance officers to filter audit entries by actor role.', 'Audit log table currently loads all entries without role filtering.', 'Selecting a role updates the table and URL query parameters.', 'Filter dropdown is not yet implemented.', '1. Navigate to /audit\n2. Attempt to filter by role', JSON.stringify(['React', 'JavaScript', 'CSS']), 'LOW', 'BEGINNER', null, mgr1Id, isoOffset(10), 'OPEN', isoOffset(-2), isoOffset(-2));

  const sub1Id = newId();
  const sub2Id = newId();

  const insertSub = db.prepare(
    'INSERT INTO submissions (id, ticket_id, developer_id, version, explanation, github_repo_url, github_pr_url, code_snippets, attachments, completion_notes, status, submitted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  insertSub.run(
    sub1Id,
    t4Id,
    dev1Id,
    1,
    'Added Pydantic header validator for UUIDv4 Idempotency-Key and unit tests covering missing/invalid keys.',
    'https://github.com/fixit-corp/ledgercore-api',
    'https://github.com/fixit-corp/ledgercore-api/pull/42',
    JSON.stringify({
      'settlement_router.py':
        "from uuid import UUID\nfrom fastapi import Header, HTTPException\n\ndef validate_idempotency_key(idempotency_key: str = Header(...)):\n    try:\n        return str(UUID(idempotency_key, version=4))\n    except ValueError:\n        raise HTTPException(status_code=400, detail='Invalid Idempotency-Key UUIDv4')",
    }),
    '[]',
    'Verified with pytest; all 6 edge cases pass.',
    'APPROVED',
    isoOffset(-2)
  );
  insertSub.run(
    sub2Id,
    t2Id,
    dev2Id,
    1,
    'Added min-w-0 and truncate classes to OrderSummary flex row and tested at 375px viewport.',
    'https://github.com/fixit-corp/finflow-checkout',
    'https://github.com/fixit-corp/finflow-checkout/pull/88',
    JSON.stringify({
      'OrderSummary.tsx':
        '<div className="flex items-center justify-between gap-2 min-w-0">\n  <span className="truncate text-sm">{item.sku}</span>\n</div>',
    }),
    '[]',
    'Tested on Chrome DevTools 375px and 390px viewports.',
    'PENDING_REVIEW',
    isoOffset(0, -4)
  );

  db.prepare(
    'INSERT INTO reviews (id, submission_id, ticket_id, reviewer_id, decision, feedback, reviewed_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(newId(), sub1Id, t4Id, mgr1Id, 'APPROVED', 'Clean validation and clear HTTP 400 error payload. Approved for merge.', isoOffset(-1));

  createNotification(db, dev1Id, 'Ticket Assigned: FIN-101', 'Sirisha assigned you CRITICAL ticket FIN-101: Prevent duplicate checkout submission on double click.', 'TICKET_ASSIGNED', 'ticket', t1Id);
  createNotification(db, mgr1Id, 'New Submission Ready for Review: FIN-102', 'Nikhil submitted v1 solution for FIN-102.', 'SUBMISSION_RECEIVED', 'submission', sub2Id);
  createNotification(db, dev3Id, 'Ticket Overdue: LED-201', 'LED-201 (Optimize monthly ledger aggregation SQL query) has passed its deadline.', 'TICKET_OVERDUE', 'ticket', t3Id);

  logActivity(db, adminId, 'USER_SEEDED', 'system', null, 'Initialized FIX IT company workspace with default engineering team.');
  logActivity(db, mgr1Id, 'PROJECT_CREATED', 'project', p1Id, 'Created project FIN (FinFlow Checkout Engine).');
  logActivity(db, mgr1Id, 'SUBMISSION_APPROVED', 'review', sub1Id, 'Approved submission v1 for LED-202 by Rathan.');
  logActivity(db, dev2Id, 'SUBMISSION_CREATED', 'submission', sub2Id, 'Submitted solution v1 for FIN-102.');

}
