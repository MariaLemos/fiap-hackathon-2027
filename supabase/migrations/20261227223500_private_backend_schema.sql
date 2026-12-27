-- B02: foundation for server-only implementation. No product table or policy;
-- family access and domain grants are implemented and verified in B04.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
comment on schema private is 'Server-only implementation; never expose via Data API.';
