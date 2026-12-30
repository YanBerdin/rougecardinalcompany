-- Migration: schedule the daily data retention cleanup with pg_net and Vault
--
-- Purpose: the previous job called extensions.http_post, from the `http`
--   extension, which is not installed. It also stored CRON_SECRET in cleartext.
-- Affected: cron.job `daily-data-retention-cleanup`.
-- Requires, per project: Vault secrets `project_url` and `cron_secret`, and the
--   `scheduled-cleanup` Edge Function deployed with --no-verify-jwt.
--   Procedure: supabase/migrations/migrations.md.

create extension if not exists pg_cron with schema pg_catalog;

-- `into strict` makes the run fail when a Vault secret is missing; pg_net would
-- otherwise send an unauthenticated request and the run would look successful.
select cron.schedule(
  'daily-data-retention-cleanup',
  '0 2 * * *',
  $command$
  do $job$
  declare
    v_project_url text;
    v_cron_secret text;
  begin
    select decrypted_secret into strict v_project_url
    from vault.decrypted_secrets
    where name = 'project_url';

    select decrypted_secret into strict v_cron_secret
    from vault.decrypted_secrets
    where name = 'cron_secret';

    perform net.http_post(
      url := v_project_url || '/functions/v1/scheduled-cleanup',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || v_cron_secret
      ),
      timeout_milliseconds := 10000
    );
  end
  $job$;
  $command$
);
