import type Database from 'better-sqlite3';

/**
 * Returns a database to its pre-organization (0011) shape, before definitions (0013) too, so older migrations can be replayed against legacy data.
 * Synthetic fixtures only: projects, tasks and invitations keep their rows, organizations and memberships go.
 */
export function undoOrganizations(database: Database.Database): void {
  database.pragma('foreign_keys = OFF');
  // Before organizations, the auth identity itself carried the organization's role.
  database.exec("UPDATE user SET role = COALESCE((SELECT role FROM membership WHERE membership.user_id = user.id ORDER BY created_at LIMIT 1), role)");
  // The old task table copy below still carries the type and department columns.
  undoLabelCatalog(database);
  database.exec(`
    DROP TABLE IF EXISTS skill_publication; DROP TABLE IF EXISTS skill_version; DROP TABLE IF EXISTS skill;
    DROP TABLE IF EXISTS agent_version; DROP TABLE IF EXISTS agent; DROP TABLE IF EXISTS repository;
    DROP TABLE IF EXISTS membership; DROP TABLE IF EXISTS user_mfa; DROP TABLE IF EXISTS publication; DROP TABLE IF EXISTS task_label;
    ALTER TABLE user DROP COLUMN last_organization_id;
    ALTER TABLE user DROP COLUMN instance_owner;
    DROP INDEX IF EXISTS chat_session_organization_idx;
    ALTER TABLE chat_session DROP COLUMN organization_id;
    CREATE TABLE task_project_legacy (key TEXT PRIMARY KEY NOT NULL, acronym TEXT NOT NULL UNIQUE, counter INTEGER NOT NULL DEFAULT 0 CHECK (counter >= 0));
    INSERT INTO task_project_legacy SELECT key, prefix, counter FROM task_project WHERE system = 0;
    CREATE TABLE task_legacy AS SELECT id, identifier, title, description, project_key, assignee_agent_key, priority, status, version, created_by, created_at, updated_at, type, department, target_date, resolution, archived_at, repositories FROM task;
    DROP TABLE task;
    CREATE TABLE task (
      id TEXT PRIMARY KEY NOT NULL, identifier TEXT NOT NULL UNIQUE, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
      project_key TEXT NOT NULL REFERENCES task_project(key), assignee_agent_key TEXT REFERENCES task_agent(key), priority TEXT NOT NULL DEFAULT 'medium',
      status TEXT NOT NULL DEFAULT 'backlog', version INTEGER NOT NULL DEFAULT 1, created_by TEXT NOT NULL REFERENCES user(id),
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, type TEXT NOT NULL DEFAULT 'task', department TEXT, target_date TEXT,
      resolution TEXT, archived_at INTEGER, repositories TEXT NOT NULL DEFAULT '[]'
    );
    INSERT INTO task SELECT * FROM task_legacy;
    DROP TABLE task_legacy;
    DROP TABLE task_project;
    ALTER TABLE task_project_legacy RENAME TO task_project;
    CREATE INDEX task_project_idx ON task(project_key);
    CREATE INDEX task_created_idx ON task(created_at);
    CREATE INDEX task_archived_idx ON task(archived_at);
    CREATE TABLE invitation_legacy (email TEXT PRIMARY KEY NOT NULL COLLATE NOCASE, name TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, created_by TEXT NOT NULL REFERENCES user(id));
    INSERT INTO invitation_legacy SELECT email, name, token_hash, expires_at, created_by FROM invitation;
    DROP TABLE invitation;
    ALTER TABLE invitation_legacy RENAME TO invitation;
    DROP TABLE organization;
  `);
  // 0012 names the first organization after the installation snapshot, which current installations no longer write.
  database.prepare("INSERT OR IGNORE INTO installation (id, revision, snapshot, initialized_at) VALUES (1, 'legacy', json_object('organization', json_object('key', 'arzov', 'name', 'Arzov')), ?)").run(Date.now());
  database.prepare('DELETE FROM __drizzle_migrations WHERE created_at >= 1793000000012').run();
}

/** Returns a database to its pre-label-catalog shape (0021): the `type` and `department` columns are back and the vocabulary is gone. */
export function undoLabelCatalog(database: Database.Database): void {
  database.exec('DROP TABLE IF EXISTS task_label;');
  const columns = (database.prepare("SELECT name FROM pragma_table_info('task')").all() as { name: string }[]).map((column) => column.name);
  if (!columns.includes('type')) database.exec("ALTER TABLE task ADD COLUMN type TEXT NOT NULL DEFAULT 'task';");
  if (!columns.includes('department')) database.exec('ALTER TABLE task ADD COLUMN department TEXT;');
  // Migrations 0023 and 0024 added the responsible person and the worktree registry; replays add them again.
  database.exec('DROP TABLE IF EXISTS worktree; DROP TABLE IF EXISTS task_comment; DROP TABLE IF EXISTS organization_logo;');
  if ((database.prepare("SELECT name FROM pragma_table_info('organization')").all() as { name: string }[]).some((column) => column.name === 'logo_updated_at')) database.exec('ALTER TABLE organization DROP COLUMN logo_updated_at;');
  if ((database.prepare("SELECT name FROM pragma_table_info('chat_session')").all() as { name: string }[]).some((column) => column.name === 'project_key')) database.exec('ALTER TABLE chat_session DROP COLUMN project_key;');
  if (columns.includes('assignee_id')) database.exec('DROP INDEX IF EXISTS task_assignee_idx; ALTER TABLE task DROP COLUMN assignee_id;');
  database.prepare('DELETE FROM __drizzle_migrations WHERE created_at >= 1793000000021').run();
}
