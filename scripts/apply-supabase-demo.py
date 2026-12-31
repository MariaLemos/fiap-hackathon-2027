"""Exact-SHA, explicitly authorized demo migrations; no seed/config/Edge/Cron."""
import importlib.util
import json
import os
from pathlib import Path
import re
import sys
import argparse
from urllib.error import HTTPError
from urllib.request import Request, build_opener

# Reuse the exact same pinned CLI, metadata, link, history, plan and isolated
# migration-only workspace checks as the dry-run workflow.
spec = importlib.util.spec_from_file_location("demo_preflight", Path(__file__).with_name("preflight-supabase-demo.py"))
pre = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pre)
require = pre.require
PROJECT = pre.PROJECT
APPROVAL = "APPLY " + PROJECT

PUBLIC_TABLES = ("families", "profiles", "family_memberships", "tasks", "task_assignments",
                 "task_steps", "task_occurrences", "task_occurrence_steps")
PRIVATE_TABLES = ("profile_access", "child_pairing_codes", "pairing_secret", "pairing_policy",
                  "pairing_attempts", "pairing_service_attempts", "task_generation_policy",
                  "family_invitation_policy", "family_invitation_secret", "family_invitations",
                  "family_invitation_audit", "demo_auth_policy", "demo_auth_origins")
AUTH_FUNCTIONS = ("access_context()", "create_family(text,text,text)", "create_child(uuid,text)",
                  "generate_pairing_code(uuid)", "pair_child_device(text,text)", "list_child_devices(uuid)",
                  "revoke_profile_access(uuid)", "revoke_pairing_code(uuid)", "list_task_definitions(uuid,uuid)",
                  "save_task_definition(uuid,uuid,jsonb)", "archive_task_definition(uuid,uuid)",
                  "refresh_task_occurrences(uuid)", "list_guardian_invites(uuid)",
                  "revoke_guardian_invitation(uuid,uuid)", "accept_guardian_invitation(text,text)",
                  "revoke_guardian_membership(uuid,uuid)", "get_my_day()", "get_child_week(uuid,uuid,date)",
                  "get_my_task(uuid)", "start_my_task(uuid)", "complete_my_task_step(uuid,uuid)")
SERVICE_FUNCTIONS = ("issue_guardian_invitation(uuid,uuid,text,uuid)",
                     "record_guardian_invitation_delivery(uuid,uuid,boolean)")


def expected_suffix(value, versions):
    if value == "none":
        return []
    pending = value.split(",")
    require(all(pre.VERSION.fullmatch(v) for v in pending) and pending == versions[-len(pending):],
            "Approval must include an exact ordered migration suffix (comma-separated versions or none).")
    return pending


def verify_applied(payload, names):
    pre.check_target(payload)
    require(payload.get("dryRun") is False, "CLI did not confirm migration application.")
    require(payload.get("seeds") == [] and payload.get("roles") == [], "Unexpected seed/role result.")
    require(payload.get("migrations") == names, "Applied result differs from independently verified plan.")
    require(payload.get("upToDate") is (not names), "Inconsistent apply status.")


def api_json(url, headers, status, *, body=None):
    request_headers = {"Accept": "application/json", **headers}
    data = None
    if body is not None:
        request_headers["Content-Type"] = "application/json"
        data = json.dumps(body).encode("utf-8")
    req = Request(url, headers=request_headers, data=data, method="POST" if body is not None else "GET")
    try:
        with build_opener(pre.NoRedirect()).open(req, timeout=30) as res:
            require(res.status == status, "Unexpected verification API status.")
            raw = res.read(1_000_001)
        require(len(raw) <= 1_000_000, "Unexpected verification API response size.")
        return json.loads(raw)
    except HTTPError:
        raise pre.PreflightError("Verification API refused the request; raw response withheld.") from None
    except (ValueError, OSError):
        raise pre.PreflightError("Verification API unavailable or malformed; raw response withheld.") from None


def management(token, path, status, body=None):
    return api_json("https://api.supabase.com/v1/projects/" + PROJECT + path,
                    {"Authorization": "Bearer " + token}, status, body=body)


def default_publishable_key(keys):
    require(isinstance(keys, list), "API key list malformed.")
    matches = [item.get("api_key") for item in keys if isinstance(item, dict)
               and item.get("name") == "default" and item.get("type") == "publishable"]
    require(len(matches) == 1 and isinstance(matches[0], str)
            and re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", matches[0]), "Unique default publishable key not available.")
    return matches[0]


def verify_readiness(key):
    result = api_json("https://" + PROJECT + ".supabase.co/rest/v1/rpc/backend_readiness",
                      {"apikey": key}, 200)
    require(result == "crescedia-ready-v1", "Read-only Data API readiness marker mismatch.")
    print("Data API readiness marker verified using only the publishable key.")


def values(items):
    # Only hardcoded schema/RPC names from the checked-in migrations.
    return ",".join("('" + item + "')" for item in items)


def schema_query():
    return f"""select
      not exists (
        select 1 from (values {values(PUBLIC_TABLES)}) expected(name)
        left join pg_catalog.pg_class c on c.oid=pg_catalog.to_regclass('public.'||expected.name)
        where c.oid is null or not c.relrowsecurity or c.relkind not in ('r','p')
          or pg_catalog.has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or not pg_catalog.has_table_privilege('authenticated',c.oid,'SELECT')
          or pg_catalog.has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      ) as public_tables_protected,
      not exists (
        select 1 from (values {values(PRIVATE_TABLES)}) expected(name)
        left join pg_catalog.pg_class c on c.oid=pg_catalog.to_regclass('private.'||expected.name)
        where c.oid is null or not c.relrowsecurity or c.relkind not in ('r','p')
          or pg_catalog.has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or pg_catalog.has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      ) and not pg_catalog.has_schema_privilege('anon','private','USAGE')
        and not pg_catalog.has_schema_privilege('authenticated','private','USAGE') as private_tables_protected,
      not exists (
        select 1 from (values {values(AUTH_FUNCTIONS)}) expected(signature)
        left join pg_catalog.pg_proc p on p.oid=pg_catalog.to_regprocedure('public.'||expected.signature)
        where p.oid is null or not pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE')
          or pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE')
      ) as authenticated_rpcs_present,
      not exists (
        select 1 from (values {values(SERVICE_FUNCTIONS)}) expected(signature)
        left join pg_catalog.pg_proc p on p.oid=pg_catalog.to_regprocedure('public.'||expected.signature)
        where p.oid is null or not pg_catalog.has_function_privilege('service_role',p.oid,'EXECUTE')
          or pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE')
          or pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE')
      ) as service_rpcs_restricted,
      exists (
        select 1 from pg_catalog.pg_proc p
        where p.oid=pg_catalog.to_regprocedure('public.backend_readiness()')
          and not p.prosecdef and p.provolatile='s'
          and pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE')
          and pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE')
      ) as readiness_rpc_safe,
      exists (
        select 1 from pg_catalog.pg_proc p
        where p.oid=pg_catalog.to_regprocedure('private.demo_before_user_created(jsonb)')
          and p.prosecdef and pg_catalog.pg_get_userbyid(p.proowner)='postgres'
          and p.prorettype='pg_catalog.jsonb'::regtype
          and 'search_path=""'=any(p.proconfig)
          and pg_catalog.has_function_privilege('supabase_auth_admin',p.oid,'EXECUTE')
          and not pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE')
          and not pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE')
          and not exists (
            select 1 from pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) acl
            where acl.grantee=0 and acl.privilege_type='EXECUTE'
          )
      ) and pg_catalog.has_schema_privilege('supabase_auth_admin','private','USAGE')
        and not exists (
          select 1 from (values ('demo_auth_policy'),('demo_auth_origins')) expected(name)
          left join pg_catalog.pg_class c on c.oid=pg_catalog.to_regclass('private.'||expected.name)
          where c.oid is null or pg_catalog.has_table_privilege('supabase_auth_admin',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
        ) as demo_auth_hook_restricted,
      exists (
        select 1 from pg_catalog.pg_proc p
        where p.oid=pg_catalog.to_regprocedure('private.identity_kind()')
          and p.prosecdef and p.provolatile='s' and pg_catalog.pg_get_userbyid(p.proowner)='postgres'
          and 'search_path=""'=any(p.proconfig)
          and not pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE')
          and not pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE')
      ) as demo_identity_kind_restricted,
      (select count(*)=1 and bool_and(singleton and restricted and anonymous_limit=30
        and anonymous_window=interval '10 minutes') from private.demo_auth_policy) as demo_auth_policy_restricted,
      not exists (
        select 1 from auth.users u left join private.demo_auth_origins o on o.auth_user_id=u.id
        where u.deleted_at is null and u.is_anonymous is true and o.origin is distinct from 'anonymous'
      ) as demo_existing_anonymous_marked"""


SCHEMA_OK = {"public_tables_protected": True, "private_tables_protected": True,
             "authenticated_rpcs_present": True, "service_rpcs_restricted": True, "readiness_rpc_safe": True,
             "demo_auth_hook_restricted": True, "demo_identity_kind_restricted": True,
             "demo_auth_policy_restricted": True, "demo_existing_anonymous_marked": True}


def verify_schema(token):
    payload = management(token, "/database/query", 201, {"query": schema_query(), "read_only": True})
    require(isinstance(payload, list) and len(payload) == 1 and isinstance(payload[0], dict)
            and set(payload[0]) == set(SCHEMA_OK) and all(v is True for v in payload[0].values()),
            "Read-only remote schema/privilege validation failed; do not deploy.")
    print("Expected B04-B08 tables, RLS, grants, restricted RPCs, readiness signature and restricted demo Auth hook verified.")
    # Aggregate-only inventory. No email, auth UID, metadata, or pairing code is
    # returned. Unenrolled adults remain blocked; enrollment is a separate
    # operator decision. This is not a readback of hosted Auth settings.
    inventory = management(token, "/database/query", 201, {"query": """select
      count(*) filter(where u.is_anonymous is false and u.email_confirmed_at is not null and o.origin='guardian') as enrolled_confirmed_adults,
      count(*) filter(where u.is_anonymous is false and u.email_confirmed_at is not null and o.origin is null) as unenrolled_confirmed_adults,
      count(*) filter(where u.is_anonymous is false and o.origin='anonymous') as converted_anonymous
      from auth.users u left join private.demo_auth_origins o on o.auth_user_id=u.id
      where u.deleted_at is null""", "read_only": True})
    require(isinstance(inventory,list) and len(inventory)==1 and isinstance(inventory[0],dict)
            and set(inventory[0])=={"enrolled_confirmed_adults","unenrolled_confirmed_adults","converted_anonymous"}
            and all(type(v) is int and v>=0 for v in inventory[0].values()),
            "Demo Auth aggregate inventory malformed.")
    print("Demo Auth aggregate inventory:", json.dumps(inventory[0],sort_keys=True))
    print("Hosted Auth hook activation, global signup and anonymous settings remain separate gates.")


def apply_after_verified(token, versions, expected, workdir, env, pending, names, key):
    require(pending == expected, "Pending migrations differ from explicitly approved suffix; stopped before apply.")
    if pending:
        # --yes is necessary for pinned CLI JSON/noninteractive hosted mutation.
        # The independently verified scoped PAT excludes Network bans Write.
        # No ambient SUPABASE_YES, network-ban permission escalation or retry.
        print("Applying previously approved and freshly verified migration suffix exactly once.")
        result = pre.cli(["db", "push", "--remote", "--skip-vault", "--yes", "--output-format", "json"],
                         "Approved migration apply", workdir, env)
        verify_applied(result, names)
    else:
        print("No pending migrations; no apply invoked.")
    listed = pre.cli(["migration", "list", "--remote", "--output-format", "json"],
                     "Validate migration history after apply", workdir, env)
    suffix, count = pre.history_pending(listed, versions)
    require(suffix == [] and count == len(versions), "Migration history is incomplete; stop, do not repair or retry.")
    print(f"Verified exact applied migration history: {count}/{len(versions)}.")
    verify_schema(token)
    verify_readiness(key)
    print("Remote migration and read-only verification complete. Auth, live invitations, Edge, Web and physical Android remain separate gates.")


def run():
    require(os.environ.get("GITHUB_ACTIONS") == "true"
            and os.environ.get("GITHUB_REF") == "refs/heads/main"
            and os.environ.get("REF_PROTECTED") == "true", "Requires protected main GitHub Actions dispatch.")
    require(os.environ.get("APPROVAL") == APPROVAL, "Separate actual migration approval required.")
    token = os.environ.get("SUPABASE_ACCESS_TOKEN", "")
    require(token.startswith("sbp_fc") and not any(ch.isspace() for ch in token), "Missing project-scoped PAT; full-account tokens rejected.")
    files, versions = pre.local_migrations(pre.ROOT)
    expected = expected_suffix(os.environ.get("EXPECTED_PENDING", ""), versions)
    pre.check_metadata(pre.project_metadata(token))
    # Confirm read-only verification capability and public API key before the write.
    require(management(token, "/database/query", 201, {"query": "select 1 as ready", "read_only": True}) == [{"ready": 1}],
            "Read-only query capability unavailable.")
    key = default_publishable_key(management(token, "/api-keys?reveal=false", 200))
    pre.dry_run(token, files, versions, lambda workdir, env, pending, names:
                apply_after_verified(token, versions, expected, workdir, env, pending, names, key))


def self_test():
    from unittest.mock import patch
    from tempfile import TemporaryDirectory
    from types import SimpleNamespace
    def rejects(fn, *args):
        try:
            fn(*args)
        except pre.PreflightError:
            return
        raise AssertionError("Expected apply refusal")
    versions = ["20261227223500", "20261228011500"]
    names = [versions[1]+"_probe.sql"]
    target = {"kind":"linked", "project_ref":PROJECT, "environment":"production"}
    result = {"target": target, "dryRun":False, "upToDate":False, "migrations":names, "seeds":[], "roles":[]}
    listed = {"target":target,"migrations":[{"local":v,"remote":v} for v in versions]}
    assert expected_suffix("none", versions) == []
    assert expected_suffix(versions[1], versions) == versions[1:]
    for bad in ("", versions[0], versions[1]+","+versions[0], versions[1]+"\n"):
        rejects(expected_suffix,bad,versions)
    verify_applied(result,names)
    for k,bad in (("dryRun",True),("seeds",["seed.sql"]),("roles",["role.sql"]),("migrations",[]),("target",{"kind":"local"})):
        rejects(verify_applied,{**result,k:bad},names)
    assert default_publishable_key([{"name":"default","type":"publishable","api_key":"sb_publishable_fixture"}]) == "sb_publishable_fixture"
    rejects(default_publishable_key,[{"name":"default","type":"secret","api_key":"sb_secret_fixture"}])
    with patch.object(pre,"cli",side_effect=[result,listed]) as cli, patch(__name__+".verify_schema") as schema, patch(__name__+".verify_readiness") as ready:
        apply_after_verified("fixture",versions,versions[1:],Path("."),{},versions[1:],names,"fixture-key")
        assert cli.call_count == 2 and cli.call_args_list[0].args[0] == ["db","push","--remote","--skip-vault","--yes","--output-format","json"]
        schema.assert_called_once_with("fixture");ready.assert_called_once_with("fixture-key")
    with patch.object(pre,"cli") as cli:
        rejects(apply_after_verified,"fixture",versions,[],Path("."),{},versions[1:],names,"fixture-key")
        cli.assert_not_called()
    with patch.object(pre,"cli",side_effect=pre.PreflightError("fixture failure")) as cli, patch(__name__+".verify_schema") as schema:
        rejects(apply_after_verified,"fixture",versions,versions[1:],Path("."),{},versions[1:],names,"fixture-key")
        assert cli.call_count == 1;schema.assert_not_called()
    with patch.object(pre,"cli",return_value=listed) as cli, patch(__name__+".verify_schema"), patch(__name__+".verify_readiness"):
        apply_after_verified("fixture",versions,[],Path("."),{},[],[],"fixture-key")
        assert cli.call_count == 1 and cli.call_args.args[0][0:2] == ["migration","list"]
    inventory = {"enrolled_confirmed_adults":1,"unenrolled_confirmed_adults":0,"converted_anonymous":0}
    with patch(__name__+".management",side_effect=[[SCHEMA_OK],[inventory]]) as api:
        verify_schema("fixture")
        assert api.call_count == 2 and all(c.args[3]["read_only"] is True for c in api.call_args_list)
    for malformed in ([], [{"enrolled_confirmed_adults":1}], [{**inventory,"converted_anonymous":True}],
                      [{**inventory,"converted_anonymous":-1}]):
        with patch(__name__+".management",side_effect=[[SCHEMA_OK],malformed]):
            rejects(verify_schema,"fixture")
    for name in SCHEMA_OK:
        with patch(__name__+".management",return_value=[{**SCHEMA_OK,name:False}]):
            rejects(verify_schema,"fixture")
    # Exercise the actual shared dry-run routine and callback ordering offline,
    # including malformed plan refusal before any apply callback can execute.
    with TemporaryDirectory() as source_dir:
        source_files = [Path(source_dir)/(v+"_probe.sql") for v in versions]
        for file in source_files:
            file.write_text("select 1;",encoding="utf-8")
        dry_plan = {**result,"dryRun":True}
        partial = {"target":target,"migrations":[{"local":versions[0],"remote":versions[0]},{"local":versions[1],"remote":""}]}
        for accepted in (True,False):
            calls=[]
            def fake_cli(args,step,workdir,env,result=True):
                calls.append(args)
                if args[0]=="link":
                    marker=workdir/"supabase/.temp/project-ref"
                    marker.parent.mkdir()
                    marker.write_text(PROJECT)
                elif args[0]=="migration":
                    return partial
                elif args[0:2]==["db","push"]:
                    return dry_plan if accepted else {**dry_plan,"seeds":["unexpected"]}
                else:
                    raise AssertionError("Unexpected offline CLI operation")
            def verified(workdir,env,pending,files):
                calls.append("verified")
                assert pending==versions[1:] and files==names
            with patch.dict(os.environ,{},clear=True), patch.object(pre.subprocess,"run",return_value=SimpleNamespace(returncode=0,stdout=pre.CLI_VERSION)), patch.object(pre,"cli",side_effect=fake_cli):
                if accepted:
                    pre.dry_run("fixture",source_files,versions,verified)
                    assert calls[-1]=="verified" and calls[-2][0:3]==["db","push","--dry-run"]
                else:
                    rejects(pre.dry_run,"fixture",source_files,versions,verified)
                    assert "verified" not in calls
    print("Apply self-tests passed without provider access: suffix, matching dry-run, one write, failure stop, no-op and schema gates.")


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--self-test",action="store_true")
    args=parser.parse_args()
    try:
        if args.self_test:
            self_test()
        else:
            run()
    except pre.PreflightError as exc:
        raise SystemExit(str(exc)) from None
    except Exception:
        raise SystemExit("Demo apply failed; raw exception withheld. Inspect history via approved read-only preflight; do not retry blindly.") from None
