import { neon } from "@neondatabase/serverless";

let ready = null;

export async function db() {
  const sql = neon(process.env.DATABASE_URL);
  if (!ready) {
    ready = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        area TEXT NOT NULL,
        owner TEXT NOT NULL DEFAULT 'Both',
        due DATE,
        done BOOLEAN NOT NULL DEFAULT FALSE,
        source TEXT,
        created_by TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
      await sql`CREATE TABLE IF NOT EXISTS linked_accounts (
        email TEXT PRIMARY KEY,
        refresh_token_enc TEXT NOT NULL,
        linked_by TEXT,
        needs_relink BOOLEAN NOT NULL DEFAULT FALSE,
        linked_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
      await sql`CREATE TABLE IF NOT EXISTS email_digests (
        account TEXT NOT NULL,
        message_id TEXT NOT NULL,
        digest JSONB NOT NULL,
        model TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (account, message_id)
      )`;
      await sql`CREATE TABLE IF NOT EXISTS action_state (
        key TEXT PRIMARY KEY,
        state TEXT NOT NULL,
        updated_by TEXT,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  await ready;
  return sql;
}
