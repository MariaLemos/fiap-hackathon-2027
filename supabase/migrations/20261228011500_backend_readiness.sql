-- B02 infrastructure probe: proves the Data API reached Postgres.
-- No domain data, identifiers, privileges or state mutations are exposed.
create or replace function public.backend_readiness()
returns text
language sql stable security invoker
set search_path = ''
as $$ select 'crescedia-ready-v1'::text $$;
revoke all on function public.backend_readiness() from public;
grant execute on function public.backend_readiness() to anon, authenticated;
comment on function public.backend_readiness() is 'Non-sensitive, read-only infrastructure smoke marker; not an authorization check.';
