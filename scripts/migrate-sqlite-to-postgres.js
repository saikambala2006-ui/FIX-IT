const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { Client } = require('pg');

function readEnv(name) {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return process.env[name];
  const match = fs.readFileSync(envPath, 'utf8').match(new RegExp(`^${name}=(.*)$`, 'm'));
  const value = match?.[1]?.trim().replace(/^["']|["']$/g, '');
  return value && !value.includes('[SENSITIVE]') ? value : process.env[name];
}

const sqlitePath = process.env.SQLITE_DB_PATH || path.join(process.cwd(), 'fixit.db');
const connectionString = readEnv('DATABASE_URL');
if (!connectionString) throw new Error('DATABASE_URL is not configured');
if (!fs.existsSync(sqlitePath)) throw new Error(`SQLite database not found: ${sqlitePath}`);

const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });
const postgres = new Client({
  connectionString,
  ssl: /sslmode=require|ssl=true/i.test(connectionString) ? { rejectUnauthorized: false } : undefined,
});

const tables = [
  ['users', ['id','name','email','password_hash','role','job_title','technologies','is_active','created_at','updated_at','last_active_at'], r => ({...r, is_active: Boolean(r.is_active)})],
  ['projects', ['id','code','name','description','project_type','technologies','github_url','docs_url','start_date','target_date','status','manager_id','created_at','updated_at','requirements'], r => ({...r, requirements: r.requirements || ''})],
  ['project_members', ['id','project_id','user_id','role_in_project','added_at'], r => r],
  ['tickets', ['id','ticket_key','title','project_id','category','description','problem_statement','expected_behaviour','actual_behaviour','reproduction_steps','technologies','priority','difficulty','assigned_developer_id','created_by_id','deadline','status','created_at','updated_at'], r => r],
  ['submissions', ['id','ticket_id','developer_id','version','explanation','github_repo_url','github_pr_url','code_snippets','attachments','completion_notes','status','submitted_at'], r => r],
  ['reviews', ['id','submission_id','ticket_id','reviewer_id','decision','feedback','reviewed_at'], r => r],
  ['notifications', ['id','user_id','title','message','type','related_entity_type','related_entity_id','is_read','created_at'], r => ({...r, is_read: Boolean(r.is_read)})],
  ['activity_logs', ['id','actor_id','action','entity_type','entity_id','details','created_at'], r => r],
  ['app_settings', ['id','key','value','description','updated_at'], r => r],
  ['project_files', ['id','project_id','filename','stored_name','content_type','size','uploaded_by_id','uploaded_at'], r => r],
];

(async () => {
  await postgres.connect();
  await postgres.query('BEGIN');
  try {
    for (const [table, columns, transform] of tables) {
      const rows = sqlite.prepare(`SELECT * FROM ${table}`).all();
      let inserted = 0;
      for (const source of rows) {
        const row = transform(source);
        const values = columns.map(column => row[column] ?? null);
        const placeholders = columns.map((_, i) => `$${i + 1}`).join(',');
        const result = await postgres.query(
          `INSERT INTO ${table} (${columns.join(',')}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`,
          values
        );
        inserted += result.rowCount || 0;
      }
      console.log(`${table}: ${rows.length} inspected, ${inserted} inserted`);
    }
    await postgres.query('COMMIT');
  } catch (error) {
    await postgres.query('ROLLBACK');
    throw error;
  } finally {
    await postgres.end();
    sqlite.close();
  }
})().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
