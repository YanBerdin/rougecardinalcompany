-- =============================================================================
-- Migration: fix the daily-data-retention-cleanup pg_cron job (pg_net)
-- =============================================================================
-- Purpose
--   The pg_cron job `daily-data-retention-cleanup` (schedule `0 2 * * *`,
--   02:00 UTC daily) invokes the `scheduled-cleanup` Edge Function through the
--   legacy `http` extension API (`extensions.http_post` /
--   `extensions.http_header`). That extension is NOT installed on these
--   Supabase Postgres 17 projects (only `pg_cron` 1.6.4 and `pg_net` 0.19.5
--   are), so every nightly run fails with:
--     ERROR: function extensions.http_header(unknown, unknown) does not exist
--   Consequence: no automated data-retention purge has run since 2026-03-17
--   (last rows of public.data_retention_audit), while the RGPD retention
--   periods are announced to the public on the privacy policy page.
--
-- Fix
--   Recreate the job with `net.http_post` from pg_net, the API provided by the
--   installed extension. Headers are passed as a jsonb object; the 5-argument
--   signature is (url, body, params, headers, timeout_milliseconds).
--
-- Secret rotation (CRON_SECRET) — REQUIRED before applying
--   The previous Bearer token was stored in cleartext in cron.job.command and
--   leaked in cron.job_run_details.return_message. It MUST be rotated:
--     1. Generate a new secret locally (do not commit it):
--          openssl rand -base64 36
--     2. Set it as an Edge Function secret on the target project:
--          supabase secrets set CRON_SECRET=<new-secret> --project-ref <ref>
--        (or: Supabase dashboard -> Edge Functions -> scheduled-cleanup ->
--         Secrets -> CRON_SECRET)
--     3. Replace BOTH placeholders in this file before applying:
--          __PROJECT_REF__  project ref of the target project
--                           (production: hjmwctzqljfszuwkaadd
--                            staging:    yvtrlvmbofklefxcxrzv)
--          __CRON_SECRET__  the new secret generated in step 1
--   The placeholders keep the secret out of version control: this file must
--   only ever be committed with placeholders, never with real values.
--
-- Apply (once per project, after substitution)
--   supabase db push --project-ref <ref>
--   (or paste the substituted content in the Supabase SQL editor)
--
-- Verification
--   select status, start_time, return_message
--   from cron.job_run_details order by start_time desc limit 3;
--   -> status 'succeeded' at the next 02:00 UTC run, then new rows in
--      public.data_retention_audit and updated last_run_at in
--      public.data_retention_config.
--
-- Declarative counterpart: none (cron.job lives in the cron schema and is
-- invisible to supabase db diff); this migration is the versioned source of
-- the schedule.
--
-- Local environments: supabase start does not install pg_cron, so the cron
-- schema is absent there. The whole block is therefore guarded by an
-- pg_extension check and is a no-op when pg_cron is not installed (CI,
-- local development). Remote projects keep the exact behavior below.
-- =============================================================================

do $do$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    -- Recreate the job idempotently (no-op when the job does not exist yet).
    perform cron.unschedule(jobid)
    from cron.job
    where jobname = 'daily-data-retention-cleanup';

    perform cron.schedule(
      'daily-data-retention-cleanup',
      '0 2 * * *',
      $command$
select net.http_post(
  'https://__PROJECT_REF__.supabase.co/functions/v1/scheduled-cleanup',
  '{}'::jsonb,
  '{}'::jsonb,
  jsonb_build_object(
    'Content-Type', 'application/json',
    'Authorization', 'Bearer __CRON_SECRET__'
  ),
  10000
);
$command$
    );
  end if;
end
$do$;
