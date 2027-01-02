-- ===========================================================================
-- JalSanket PostgreSQL Row-Level Security (defence in depth)
-- ===========================================================================
-- The API already enforces ownership server-side (every query filters by the
-- authenticated user id). This migration adds database-level policies so a
-- compromised or buggy query cannot read or write another account's rows.
--
-- The local/development database is SQLite, which has no RLS; this file is
-- for PostgreSQL deployments (including Supabase/Neon/RDS).
--
-- How the policies identify the caller
-- ------------------------------------
-- The application (or PostgREST/Supabase) must set the caller id once per
-- transaction/request:
--
--     SET LOCAL app.current_user_id = '42';
--
-- `app_current_user_id()` returns NULL when unset, and every predicate then
-- evaluates to NULL/false (deny by default). Because FastAPI currently runs
-- as the table owner and owners bypass RLS unless FORCE is enabled, run the
-- API under a dedicated non-owner role, e.g.:
--
--     CREATE ROLE jalsanket_app LOGIN PASSWORD '...' NOSUPERUSER NOBYPASSRLS;
--     GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO jalsanket_app;
--     GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO jalsanket_app;
--
-- ...and make the backend set `app.current_user_id` on each pooled
-- connection/transaction (e.g. a SQLAlchemy `after_begin` event). Only switch
-- on FORCE ROW LEVEL SECURITY below once that hook is in place, otherwise the
-- owner connection would see no rows.
--
-- Seed scripts, registration lookups and admin maintenance should use a
-- trusted owner/service-role connection, which is intentionally not subject to
-- these policies.
-- ===========================================================================

BEGIN;

CREATE OR REPLACE FUNCTION app_current_user_id() RETURNS BIGINT
LANGUAGE sql
STABLE
AS $$
    SELECT NULLIF(current_setting('app.current_user_id', true), '')::bigint
$$;

-- ---------------------------------------------------------------------------
-- 1. Accounts: users only see / update their own row.
--    (Passwords are argon2id hashes; the API never selects password_hash into
--    a response schema.)
-- ---------------------------------------------------------------------------
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE users FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS users_select_own ON users;
CREATE POLICY users_select_own ON users
    FOR SELECT
    USING (id = app_current_user_id());

DROP POLICY IF EXISTS users_update_own ON users;
CREATE POLICY users_update_own ON users
    FOR UPDATE
    USING (id = app_current_user_id())
    WITH CHECK (id = app_current_user_id());

DROP POLICY IF EXISTS users_insert_self ON users;
CREATE POLICY users_insert_self ON users
    FOR INSERT
    WITH CHECK (id = app_current_user_id());

-- No DELETE policy: account deletion is a privileged maintenance operation.

-- ---------------------------------------------------------------------------
-- 2. Strictly private per-user tables: full CRUD limited to the owner.
-- ---------------------------------------------------------------------------
ALTER TABLE saved_locations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS saved_locations_owner_all ON saved_locations;
CREATE POLICY saved_locations_owner_all ON saved_locations
    FOR ALL
    USING (user_id = app_current_user_id())
    WITH CHECK (user_id = app_current_user_id());

ALTER TABLE circle_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS circle_members_owner_all ON circle_members;
CREATE POLICY circle_members_owner_all ON circle_members
    FOR ALL
    USING (owner_user_id = app_current_user_id())
    WITH CHECK (owner_user_id = app_current_user_id());

ALTER TABLE user_safety_status ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_safety_status_owner_all ON user_safety_status;
CREATE POLICY user_safety_status_owner_all ON user_safety_status
    FOR ALL
    USING (user_id = app_current_user_id())
    WITH CHECK (user_id = app_current_user_id());

ALTER TABLE sos_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sos_events_owner_all ON sos_events;
CREATE POLICY sos_events_owner_all ON sos_events
    FOR ALL
    USING (user_id = app_current_user_id())
    WITH CHECK (user_id = app_current_user_id());

ALTER TABLE help_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS help_requests_owner_all ON help_requests;
CREATE POLICY help_requests_owner_all ON help_requests
    FOR ALL
    USING (user_id IS NOT NULL AND user_id = app_current_user_id())
    WITH CHECK (user_id = app_current_user_id());

ALTER TABLE alert_dispatches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS alert_dispatches_owner_all ON alert_dispatches;
CREATE POLICY alert_dispatches_owner_all ON alert_dispatches
    FOR ALL
    USING (user_id IS NOT NULL AND user_id = app_current_user_id())
    WITH CHECK (user_id = app_current_user_id());

ALTER TABLE rainfall_alerts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rainfall_alerts_owner_all ON rainfall_alerts;
CREATE POLICY rainfall_alerts_owner_all ON rainfall_alerts
    FOR ALL
    USING (user_id = app_current_user_id())
    WITH CHECK (user_id = app_current_user_id());

ALTER TABLE alert_notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS alert_notifications_owner_all ON alert_notifications;
CREATE POLICY alert_notifications_owner_all ON alert_notifications
    FOR ALL
    USING (user_id = app_current_user_id())
    WITH CHECK (user_id = app_current_user_id());

ALTER TABLE email_verification_tokens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS email_verification_tokens_owner_all ON email_verification_tokens;
CREATE POLICY email_verification_tokens_owner_all ON email_verification_tokens
    FOR ALL
    USING (user_id = app_current_user_id())
    WITH CHECK (user_id = app_current_user_id());

-- ---------------------------------------------------------------------------
-- 3. Community flood reports: every signed-in user may read the shared board,
--    but only the author may insert/update/delete their own submissions; new
--    rows are forced to start as unverified user submissions. Seeded sample
--    rows (user_id IS NULL) stay readable and are writable only by the owner
--    /service role.
-- ---------------------------------------------------------------------------
ALTER TABLE flood_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS flood_reports_read_shared ON flood_reports;
CREATE POLICY flood_reports_read_shared ON flood_reports
    FOR SELECT
    USING (true);

DROP POLICY IF EXISTS flood_reports_insert_own ON flood_reports;
CREATE POLICY flood_reports_insert_own ON flood_reports
    FOR INSERT
    WITH CHECK (
        user_id IS NOT NULL
        AND user_id = app_current_user_id()
        AND status = 'unverified'
        AND data_label = 'user_submitted'
    );

DROP POLICY IF EXISTS flood_reports_update_own ON flood_reports;
CREATE POLICY flood_reports_update_own ON flood_reports
    FOR UPDATE
    USING (user_id IS NOT NULL AND user_id = app_current_user_id())
    WITH CHECK (user_id = app_current_user_id());

DROP POLICY IF EXISTS flood_reports_delete_own ON flood_reports;
CREATE POLICY flood_reports_delete_own ON flood_reports
    FOR DELETE
    USING (user_id IS NOT NULL AND user_id = app_current_user_id());

-- ---------------------------------------------------------------------------
-- 4. Global reference content: readable by any signed-in user, never written
--    through the public API (only the owner /service role may modify).
-- ---------------------------------------------------------------------------
ALTER TABLE alerts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS alerts_read_all ON alerts;
CREATE POLICY alerts_read_all ON alerts FOR SELECT USING (true);

ALTER TABLE shelters ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS shelters_read_all ON shelters;
CREATE POLICY shelters_read_all ON shelters FOR SELECT USING (true);

ALTER TABLE timeline_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS timeline_events_read_all ON timeline_events;
CREATE POLICY timeline_events_read_all ON timeline_events FOR SELECT USING (true);

COMMIT;

-- ===========================================================================
-- Verification queries (run after a deployment with the app role):
--   SELECT tablename, rowsecurity FROM pg_tables
--    WHERE schemaname = 'public' AND tablename IN (...);
--   SELECT tablename, policyname, cmd FROM pg_policies WHERE schemaname = 'public';
-- ===========================================================================
