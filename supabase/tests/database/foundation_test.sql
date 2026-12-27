-- Foundation integration probe, not a product table or a business rule.
-- Runs on the ephemeral local database; rollback removes all fixture state.
begin;
set local search_path = public, extensions;
select plan(4);

create table public._foundation_rls_probe (owner_id uuid primary key, marker text not null);
insert into public._foundation_rls_probe values
  ('00000000-0000-4000-8000-000000000011', 'fixture-a'),
  ('00000000-0000-4000-8000-000000000022', 'fixture-b');
alter table public._foundation_rls_probe enable row level security;
grant select on public._foundation_rls_probe to authenticated, anon;
create policy fixture_owner_only on public._foundation_rls_probe
  for select to authenticated using (owner_id = (select auth.uid()));

set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000011","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000011', true); end $$;
do $$ begin perform set_config('foundation.probe_a', coalesce((select string_agg(marker, ',' order by marker) from public._foundation_rls_probe), ''), true); end $$;
reset role;

set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000022","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000022', true); end $$;
do $$ begin perform set_config('foundation.probe_b', coalesce((select string_agg(marker, ',' order by marker) from public._foundation_rls_probe), ''), true); end $$;
reset role;

set local role anon;
do $$ begin perform set_config('request.jwt.claims', '{"role":"anon"}', true); end $$;
do $$ begin perform set_config('request.jwt.claim.sub', '', true); end $$;
do $$ begin perform set_config('foundation.probe_anon', (select count(*)::text from public._foundation_rls_probe), true); end $$;
reset role;

select is(current_setting('foundation.probe_a'), 'fixture-a', 'first authenticated fixture sees only its row');
select is(current_setting('foundation.probe_b'), 'fixture-b', 'second authenticated fixture sees only its row');
select is(current_setting('foundation.probe_anon'), '0', 'anonymous profile sees no protected fixture rows');
select is((select count(*)::integer from public._foundation_rls_probe), 2, 'both rows exist; isolation was actually tested');
select * from finish();
rollback;
