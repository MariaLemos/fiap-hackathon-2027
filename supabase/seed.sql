-- Local-only deterministic fixture to exercise repeatable resets.
-- Do not use db push --include-seed or copy these fixtures to the demo.
create table if not exists private.local_reset_fixture (
  fixture_id integer primary key,
  marker text not null
);
revoke all on private.local_reset_fixture from public, anon, authenticated;
insert into private.local_reset_fixture (fixture_id, marker)
values (1, 'fixture-a'), (2, 'fixture-b')
on conflict (fixture_id) do update set marker = excluded.marker;

-- Local reset only permits fixture registrations. Never include-seed remotely.
update private.demo_auth_policy set restricted=false where singleton;
