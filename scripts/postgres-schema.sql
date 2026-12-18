-- Runtime initialization is in src/lib/server-db.ts; this file documents the
-- additive PostgreSQL schema for operators and migration tooling.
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
