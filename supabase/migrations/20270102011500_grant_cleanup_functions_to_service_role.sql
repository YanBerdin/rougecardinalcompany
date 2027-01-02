-- Migration: let service_role execute the data retention functions
--
-- Purpose: on production, service_role lacked EXECUTE on the cleanup functions,
--   so scheduled-cleanup failed with 42501 on every table.
-- Affected: EXECUTE privilege of the four functions below. No data, no schema.
-- Note: `supabase db diff` does not capture grants.

grant execute on function public.cleanup_expired_audit_logs() to service_role;
grant execute on function public.cleanup_expired_data(text) to service_role;
grant execute on function public.cleanup_old_contact_messages() to service_role;
grant execute on function public.cleanup_unsubscribed_newsletter() to service_role;
