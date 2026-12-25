import crypto from 'node:crypto';
import { Pool, PoolClient } from 'pg';

const globalForDb = globalThis as typeof globalThis & { __fixitPool?: Pool; __fixitSchema?: Promise<void> };

function sslConfig() {
  const url = process.env.DATABASE_URL;
  if (!url) return undefined;
  return /(?:sslmode=require|ssl=true|localhost|127\.0\.0\.1)/i.test(url)
    ? { rejectUnauthorized: false }
    : undefined;
}

export const pool =
  globalForDb.__fixitPool ??
  (globalForDb.__fixitPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: sslConfig(),
    max: Number(process.env.PG_POOL_MAX || 10),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  }));

const schemaSql = `
CREATE TABLE IF NOT EXISTS users (
 id text PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE, password_hash text NOT NULL,
 role text NOT NULL CHECK(role IN ('ADMIN','MANAGER','DEVELOPER')), job_title text,
 technologies text NOT NULL DEFAULT '[]', is_active boolean NOT NULL DEFAULT true,
 created_at text NOT NULL, updated_at text NOT NULL, last_active_at text
);
CREATE TABLE IF NOT EXISTS projects (
 id text PRIMARY KEY, code text NOT NULL UNIQUE, name text NOT NULL, description text NOT NULL,
 requirements text NOT NULL DEFAULT '', project_type text NOT NULL DEFAULT 'Web Application',
 technologies text NOT NULL DEFAULT '[]', github_url text, docs_url text, start_date text, target_date text,
 status text NOT NULL CHECK(status IN ('PLANNING','ACTIVE','ON_HOLD','COMPLETED','ARCHIVED')) DEFAULT 'PLANNING',
 manager_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT, created_at text NOT NULL, updated_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS project_members (
 id text PRIMARY KEY, project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
 user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE, role_in_project text NOT NULL DEFAULT 'Developer',
 added_at text NOT NULL, UNIQUE(project_id,user_id)
);
CREATE TABLE IF NOT EXISTS tickets (
 id text PRIMARY KEY, ticket_key text NOT NULL UNIQUE, title text NOT NULL, project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
 category text NOT NULL, description text NOT NULL, problem_statement text NOT NULL, expected_behaviour text NOT NULL,
 actual_behaviour text NOT NULL, reproduction_steps text NOT NULL, technologies text NOT NULL DEFAULT '[]',
 priority text NOT NULL DEFAULT 'MEDIUM', difficulty text NOT NULL DEFAULT 'INTERMEDIATE',
 assigned_developer_id text REFERENCES users(id) ON DELETE SET NULL, created_by_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 deadline text, status text NOT NULL DEFAULT 'OPEN', created_at text NOT NULL, updated_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS submissions (
 id text PRIMARY KEY, ticket_id text NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
 developer_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE, version integer NOT NULL DEFAULT 1,
 explanation text NOT NULL, github_repo_url text, github_pr_url text, code_snippets text NOT NULL DEFAULT '{}',
 attachments text NOT NULL DEFAULT '[]', completion_notes text, status text NOT NULL DEFAULT 'PENDING_REVIEW',
 submitted_at text NOT NULL, UNIQUE(ticket_id,version)
);
CREATE TABLE IF NOT EXISTS reviews (
 id text PRIMARY KEY, submission_id text NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
 ticket_id text NOT NULL REFERENCES tickets(id) ON DELETE CASCADE, reviewer_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 decision text NOT NULL, feedback text, reviewed_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS notifications (
 id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE, title text NOT NULL, message text NOT NULL,
 type text NOT NULL DEFAULT 'INFO', related_entity_type text, related_entity_id text, is_read boolean NOT NULL DEFAULT false, created_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS activity_logs (
 id text PRIMARY KEY, actor_id text REFERENCES users(id) ON DELETE SET NULL, action text NOT NULL, entity_type text NOT NULL,
 entity_id text, details text NOT NULL, created_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS app_settings (
 id text PRIMARY KEY, key text NOT NULL UNIQUE, value text NOT NULL, description text, updated_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS project_files (
 id text PRIMARY KEY, project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE, filename text NOT NULL,
 stored_name text NOT NULL, content_type text, size bigint NOT NULL, uploaded_by_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 uploaded_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS ai_conversations (
 id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 ticket_id text REFERENCES tickets(id) ON DELETE SET NULL, feature text NOT NULL,
 model text NOT NULL, request_hash text NOT NULL, response_text text,
 status text NOT NULL, error_code text, created_at text NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_ai_conversations_user ON ai_conversations(user_id);
CREATE INDEX IF NOT EXISTS ix_ai_conversations_created ON ai_conversations(created_at);
CREATE INDEX IF NOT EXISTS ix_ai_conversations_feature ON ai_conversations(feature);
ALTER TABLE projects ADD COLUMN IF NOT EXISTS requirements text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS ix_users_email ON users(email);
CREATE INDEX IF NOT EXISTS ix_users_role ON users(role);
CREATE INDEX IF NOT EXISTS ix_projects_manager ON projects(manager_id);
CREATE INDEX IF NOT EXISTS ix_projects_status ON projects(status);
CREATE INDEX IF NOT EXISTS ix_tickets_project_status ON tickets(project_id,status);
CREATE INDEX IF NOT EXISTS ix_tickets_dev_status ON tickets(assigned_developer_id,status);
CREATE INDEX IF NOT EXISTS ix_notifications_user_read ON notifications(user_id,is_read);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS voice_idempotency_key text;
`;

export async function ensureSchema() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not configured');
  if (!globalForDb.__fixitSchema) {
    globalForDb.__fixitSchema = pool.query(schemaSql).then(() => undefined).catch((error) => {
      globalForDb.__fixitSchema = undefined;
      throw error;
    });
  }
  await globalForDb.__fixitSchema;
}

export async function getDb(): Promise<Pool> {
  await ensureSchema();
  return pool;
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  await ensureSchema();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  return `scrypt:${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
}
export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [, salt, originalHash] = stored.split(':');
    if (!salt || !originalHash) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const original = Buffer.from(originalHash, 'hex');
    return derived.length === original.length && crypto.timingSafeEqual(derived, original);
  } catch { return false; }
}
export function newId(): string { return crypto.randomUUID(); }
export function nowIso(): string { return new Date().toISOString(); }

export async function logActivity(db: Pool | PoolClient, actorId: string | null, action: string, entityType: string, entityId: string | null, details: string) {
  await db.query('INSERT INTO activity_logs (id,actor_id,action,entity_type,entity_id,details,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [newId(), actorId, action, entityType, entityId, details, nowIso()]);
}
export async function createNotification(db: Pool | PoolClient, userId: string, title: string, message: string, type = 'INFO', relatedEntityType: string | null = null, relatedEntityId: string | null = null) {
  await db.query('INSERT INTO notifications (id,user_id,title,message,type,related_entity_type,related_entity_id,is_read,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,false,$8)',
    [newId(), userId, title, message, type, relatedEntityType, relatedEntityId, nowIso()]);
}
