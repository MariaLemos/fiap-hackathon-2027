-- Infrastructure tests; not B04 family authorization tests.
begin;
set local search_path = public, extensions;
select plan(7);
select has_schema('private', 'versioned backend schema exists');
select ok(not has_schema_privilege('anon', 'private', 'USAGE'), 'anon cannot use private schema');
select ok(not has_schema_privilege('authenticated', 'private', 'USAGE'), 'authenticated cannot use private schema');
select ok(not has_table_privilege('anon', 'private.local_reset_fixture', 'SELECT'), 'anon cannot read fixture');
select ok(not has_table_privilege('authenticated', 'private.local_reset_fixture', 'SELECT'), 'authenticated cannot read fixture');
select results_eq('select fixture_id, marker from private.local_reset_fixture order by fixture_id',
  $$values (1, 'fixture-a'::text), (2, 'fixture-b'::text)$$, 'exact synthetic fixture restored');
select ok(to_regclass('public.local_reset_fixture') is null, 'fixture is not in exposed public schema');
select * from finish();
rollback;
