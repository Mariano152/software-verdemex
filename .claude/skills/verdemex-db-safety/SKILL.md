---
name: verdemex-db-safety
description: Mandatory data-safety rules for ANY work in the Verdemex repo. Load before touching backend code, models, migrations, SQL, or running any command. The database holds irreplaceable production data.
---

# Verdemex database safety (non-negotiable)

The Postgres/Supabase DB behind `backend/.env` is **production** and contains important business data.
Nothing done in this repo may delete, overwrite, or alter existing data.

## Never
- Run `npm run migrate`, any `backend/src/migrations/*.js`, `setup-triggers.js`, `check-*.js`, `test-table.js`.
  (`migrations/run.js` re-executes EVERY migration including seeds — catastrophic.)
- Start the backend (`npm run dev` / `npm start` / `node src/server.js`): it connects to the live DB,
  and any test request could write data.
- Use `psql`, `pg_dump`, `pg_restore`, the Supabase CLI, or open `supabase-database-backup*`.
- Read or print `backend/.env` (secrets). Use `backend/.env.example` for variable names.
- Write SQL containing `DROP`, `TRUNCATE`, `DELETE FROM`, or column type changes / `ALTER ... DROP`.
- Edit an existing migration file. They have already been applied.
- Change a model query so that it deletes rows, or makes an existing delete wider (more rows, fewer WHERE conditions).

## If a schema change is truly needed
1. Create the next numbered file `backend/src/migrations/0NN_description.sql`.
2. Make it additive and idempotent only: `CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS` with a default,
   `CREATE INDEX IF NOT EXISTS`.
3. The owner authorized ONE way to apply it (2026-12-09): first
   `node scripts/apply-additive-migration.mjs --dry-run src/migrations/0NN_name.sql`, then the same without `--dry-run`
   (from `backend/`, nothing chained). The script rejects anything but `CREATE TABLE/INDEX IF NOT EXISTS`, is transactional,
   and only accepts 041+. Never use `run.js`. If a change would alter/drop an existing table or touch data, do NOT do it:
   report it to the owner and wait for their decision.

## How to verify instead
- Frontend: `cd frontend && npm run lint && npm run build`, plus `npx vitest run` if it is set up.
- Backend: `node --check <file>` for syntax, and `node --test` unit tests that mock `config/database.js`.
  Never use a real connection.
- Static reasoning about routes, permissions, and SQL.

A PreToolUse hook (`.claude/hooks/db-guard.mjs`) enforces most of this. Don't try to get around it. If it blocks you,
change your approach.
