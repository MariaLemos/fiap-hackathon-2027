begin;
set local search_path = public, extensions;
select plan(4);
select ok(has_function_privilege('anon', 'public.backend_readiness()', 'EXECUTE'), 'anon can execute harmless readiness probe');
select ok(has_function_privilege('authenticated', 'public.backend_readiness()', 'EXECUTE'), 'authenticated can execute harmless readiness probe');
select is(public.backend_readiness(), 'crescedia-ready-v1', 'probe returns only fixed marker');
select ok(not (select prosecdef from pg_proc where oid = 'public.backend_readiness()'::regprocedure), 'probe does not elevate privileges');
select * from finish();
rollback;
