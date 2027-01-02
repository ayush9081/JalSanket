# Database migrations

The local/development database is SQLite (`backend/jalsanket.db`). Small,
idempotent compatibility migrations (new columns / rebuilt tables) run
automatically at startup from `backend/app/database.py`.

## PostgreSQL / Supabase

`postgres_rls.sql` enables Row-Level Security and ownership policies for every
per-user table, plus read-only policies for shared reference content and the
community flood-report board. It is idempotent (`DROP POLICY IF EXISTS` followed
by `CREATE POLICY`) and is **not** executed automatically.

Before applying it, read the header of the SQL file: the API role must be a
non-owner role and the backend must set `app.current_user_id` on each
transaction, or the owner connection will bypass the policies (the default
PostgreSQL behaviour unless `FORCE ROW LEVEL SECURITY` is enabled).

Application-level ownership checks remain the primary control on every
endpoint; these policies are defence in depth for PostgreSQL deployments.
