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
# Exact ordered migration contracts supported by this verifier. B04-only remains
# valid; the next B09 contract is opt-in by actual local/remote lineage, never by guess.
B04_VERSIONS = ("20261227223500","20261228011500","20261228031000","20261228140000","20261228150000","20261228160000","20261228170000","20261228180000","20261228190000","20261228195000","20261228195900")
B09_VERSION = "20261228200000"
B09_VERSIONS = B04_VERSIONS + (B09_VERSION,)
B09_RPC_TABLES = ("public.task_groups", "public.task_group_items", "public.task_group_assignments", "public.task_group_occurrences")
B09_PRIVATE_TABLES = ("private.task_overlap_preferences", "private.task_overlap_authorizations")
B09_AUTH_FUNCTIONS = (
    ("get_my_choices()","s"),
    ("choose_my_group_item(uuid,uuid,uuid)","v"),
    ("reorder_my_group(uuid,uuid[])","v"),
    ("get_my_task_overlap_preference()","s"),
    ("set_my_task_overlap_preference(boolean)","v"),
    ("list_group_task_templates(uuid)","s"),
    ("save_group_task_template(uuid,uuid,jsonb)","v"),
    ("list_task_groups(uuid)","s"),
    ("save_task_group(uuid,uuid,jsonb)","v"),
    ("archive_task_group(uuid,uuid)","v"),
)
B09_PRIVATE_FUNCTIONS = ("group_item_snapshot(uuid)","group_has_execution(uuid)","group_choice_summary(uuid)","own_group_family(uuid)","lock_own_group(uuid)","materialize_group_item(uuid,uuid,integer)","live_guardian_profile()","task_overlap_window(date,date,smallint[])","family_task_overlaps(uuid,date)","enforce_family_task_overlaps(uuid,uuid,boolean)","reconcile_task_group(uuid,integer,date)","refresh_task_groups_for_definition(uuid)","group_template_summary(uuid)","task_group_summary(uuid)")
B09_COLUMNS = (
    ("public.task_occurrences","assignment_id","pg_catalog.uuid",False,None),
    ("public.task_occurrences","group_occurrence_id","pg_catalog.uuid",False,None),
    ("public.task_occurrences","group_item_id","pg_catalog.uuid",False,None),
    ("public.task_occurrences","group_id","pg_catalog.uuid",False,None),
    ("public.task_occurrences","position","pg_catalog.int4",False,None),
    ("public.tasks","group_only","pg_catalog.bool",True,"false"),
    ("public.task_groups","id","pg_catalog.uuid",True,None),
    ("public.task_groups","family_id","pg_catalog.uuid",True,None),
    ("public.task_groups","mode","pg_catalog.text",True,None),
    ("public.task_groups","recurrence","pg_catalog.text",True,None),
    ("public.task_groups","starts_on","pg_catalog.date",True,None),
    ("public.task_groups","archived_at","pg_catalog.timestamptz",False,None),
    ("public.task_group_items","id","pg_catalog.uuid",True,None),
    ("public.task_group_items","group_id","pg_catalog.uuid",True,None),
    ("public.task_group_items","family_id","pg_catalog.uuid",True,None),
    ("public.task_group_items","task_id","pg_catalog.uuid",True,None),
    ("public.task_group_items","position","pg_catalog.int4",True,None),
    ("public.task_group_items","archived_at","pg_catalog.timestamptz",False,None),
    ("public.task_group_assignments","id","pg_catalog.uuid",True,None),
    ("public.task_group_assignments","group_id","pg_catalog.uuid",True,None),
    ("public.task_group_assignments","family_id","pg_catalog.uuid",True,None),
    ("public.task_group_assignments","child_profile_id","pg_catalog.uuid",True,None),
    ("public.task_group_assignments","starts_on","pg_catalog.date",True,None),
    ("public.task_group_assignments","ends_on","pg_catalog.date",False,None),
    ("public.task_group_assignments","archived_at","pg_catalog.timestamptz",False,None),
    ("public.task_group_occurrences","id","pg_catalog.uuid",True,None),
    ("public.task_group_occurrences","group_assignment_id","pg_catalog.uuid",True,None),
    ("public.task_group_occurrences","group_id","pg_catalog.uuid",True,None),
    ("public.task_group_occurrences","family_id","pg_catalog.uuid",True,None),
    ("public.task_group_occurrences","child_profile_id","pg_catalog.uuid",True,None),
    ("public.task_group_occurrences","scheduled_date","pg_catalog.date",True,None),
    ("public.task_group_occurrences","mode","pg_catalog.text",True,None),
    ("public.task_group_occurrences","items_snapshot","pg_catalog.jsonb",True,None),
    ("public.task_group_occurrences","selected_item_id","pg_catalog.uuid",False,None),
    ("public.task_group_occurrences","selected_at","pg_catalog.timestamptz",False,None),
    ("public.task_group_occurrences","selected_by","pg_catalog.uuid",False,None),
    ("public.task_group_occurrences","cancelled_at","pg_catalog.timestamptz",False,None),
    ("public.task_group_occurrences","cancellation_reason","pg_catalog.text",False,None),
    ("private.task_overlap_preferences","guardian_profile_id","pg_catalog.uuid",True,None),
    ("private.task_overlap_preferences","allow_overlap","pg_catalog.bool",True,"true"),
    ("private.task_overlap_preferences","updated_at","pg_catalog.timestamptz",True,None),
    ("private.task_overlap_authorizations","id","pg_catalog.uuid",True,None),
    ("private.task_overlap_authorizations","family_id","pg_catalog.uuid",True,None),
    ("private.task_overlap_authorizations","group_id","pg_catalog.uuid",True,None),
    ("private.task_overlap_authorizations","task_id","pg_catalog.uuid",True,None),
    ("private.task_overlap_authorizations","child_profile_id","pg_catalog.uuid",True,None),
    ("private.task_overlap_authorizations","first_date","pg_catalog.date",True,None),
    ("private.task_overlap_authorizations","last_date","pg_catalog.date",False,None),
    ("private.task_overlap_authorizations","weekdays","pg_catalog.int2[]",True,None),
    ("private.task_overlap_authorizations","approved_by","pg_catalog.uuid",True,None),
    ("private.task_overlap_authorizations","approved_at","pg_catalog.timestamptz",True,None),
    ("private.task_overlap_authorizations","retired_at","pg_catalog.timestamptz",False,None),
)
B09_KEYS = (
    ("public.task_groups","p",("id",),"",()),
    ("public.task_group_items","p",("id",),"",()),
    ("public.task_group_assignments","p",("id",),"",()),
    ("public.task_group_occurrences","p",("id",),"",()),
    ("private.task_overlap_preferences","p",("guardian_profile_id",),"",()),
    ("private.task_overlap_authorizations","p",("id",),"",()),
    ("public.task_groups","u",("id","family_id"),"",()),
    ("public.profiles","u",("id","child_family_id"),"",()),
    ("public.task_group_items","u",("id","group_id"),"",()),
    ("public.task_group_items","u",("id","group_id","task_id"),"",()),
    ("public.task_group_assignments","u",("id","group_id","child_profile_id","family_id"),"",()),
    ("public.task_group_occurrences","u",("group_assignment_id","scheduled_date"),"",()),
    ("public.task_group_occurrences","u",("group_id","child_profile_id","scheduled_date"),"",()),
    ("public.task_group_occurrences","u",("id","group_id","child_profile_id","scheduled_date"),"",()),
    ("public.task_occurrences","u",("group_occurrence_id","group_item_id"),"",()),
    ("public.task_groups","f",("family_id",),"public.families",("id",)),
    ("public.task_groups","f",("created_by","creator_kind"),"public.profiles",("id","kind")),
    ("public.task_group_items","f",("group_id","family_id"),"public.task_groups",("id","family_id")),
    ("public.task_group_items","f",("task_id","family_id"),"public.tasks",("id","family_id")),
    ("public.task_group_assignments","f",("created_by","creator_kind"),"public.profiles",("id","kind")),
    ("public.task_group_assignments","f",("group_id","family_id"),"public.task_groups",("id","family_id")),
    ("public.task_group_assignments","f",("child_profile_id","family_id"),"public.profiles",("id","child_family_id")),
    ("public.task_group_occurrences","f",("group_assignment_id","group_id","child_profile_id","family_id"),"public.task_group_assignments",("id","group_id","child_profile_id","family_id")),
    ("public.task_group_occurrences","f",("selected_by",),"public.profiles",("id",)),
    ("public.task_group_occurrences","f",("selected_item_id","group_id"),"public.task_group_items",("id","group_id")),
    ("public.task_occurrences","f",("group_occurrence_id","group_id","child_profile_id","scheduled_date"),"public.task_group_occurrences",("id","group_id","child_profile_id","scheduled_date")),
    ("public.task_occurrences","f",("group_item_id","group_id","task_id"),"public.task_group_items",("id","group_id","task_id")),
    ("private.task_overlap_preferences","f",("guardian_profile_id",),"public.profiles",("id",)),
    ("private.task_overlap_authorizations","f",("family_id",),"public.families",("id",)),
    ("private.task_overlap_authorizations","f",("approved_by",),"public.profiles",("id",)),
    ("private.task_overlap_authorizations","f",("group_id","family_id"),"public.task_groups",("id","family_id")),
    ("private.task_overlap_authorizations","f",("task_id","family_id"),"public.tasks",("id","family_id")),
    ("private.task_overlap_authorizations","f",("child_profile_id","family_id"),"public.profiles",("id","child_family_id")),
)
B09_INDEXES = (
    ("public.task_group_items","task_group_active_item",True,("group_id","task_id"),"archived_atisnull"),
    ("public.task_group_items","task_group_active_position",True,("group_id","position"),"archived_atisnull"),
    ("public.task_group_assignments","task_group_active_assignment",True,("group_id","child_profile_id"),"archived_atisnull"),
    ("public.task_group_occurrences","task_group_occurrences_child_date",False,("child_profile_id","scheduled_date"),""),
    ("public.task_occurrences","task_occurrence_group_active_position",True,("group_occurrence_id","position"),"group_occurrence_idisnotnullandstatus<>'cancelled'"),
    ("public.task_occurrences","task_occurrence_group_date_idx",False,("group_id","scheduled_date"),"group_idisnotnull"),
    ("public.task_occurrences","task_occurrence_individual_child_date",True,("task_id","child_profile_id","scheduled_date"),"assignment_idisnotnull"),
    ("private.task_overlap_authorizations","task_overlap_authorization_active",True,("group_id","task_id","child_profile_id"),"retired_atisnull"),
)



# B10 is an exact complete three-migration suffix. Partial and future tiers fail closed.
B10_SUFFIX = ("20261228210000", "20261228211000", "20261228212000")
B10_VERSIONS = B09_VERSIONS + B10_SUFFIX
B05_DEMO_VERSION = "20261228213000"
B05_DEMO_VERSIONS = B10_VERSIONS + (B05_DEMO_VERSION,)
CRON_VERSION = "20261228214000"
CRON_VERSIONS = B05_DEMO_VERSIONS + (CRON_VERSION,)
# Conditional local B11 tier: finalize the timestamp only after Cron integration.
B11_VERSION = "20261228215000"
B11_VERSIONS = CRON_VERSIONS + (B11_VERSION,)
# Conditional B14 tier only after exact B11; finalize ordering and pins before PR.
B14_VERSION = "20261228220000"
B14_VERSIONS = B11_VERSIONS + (B14_VERSION,)
# SHA256 of the exact reviewed PL/pgSQL source in the demo-only migration.
B05_DEMO_ISSUE_SOURCE_SHA256 = (
    "52fa0bee7c029c3ff50afed1a7d00031"
    "c9a11b8f73064f14a07b270a6bcd22ca"
)
B10_TABLES = ("public.points_wallets", "public.points_history_entries",
              "public.task_approvals", "public.task_attempt_submissions")
B10_AUTH_FUNCTIONS = (
    ("submit_my_task(uuid)", "v"),
    ("approve_task(uuid)", "v"),
    ("complete_for_child(uuid)", "v"),
    ("get_points_wallet(uuid)", "s"),
    ("get_points_history(uuid,integer,timestamptz,uuid)", "s"),
    ("submit_my_task_attempt(uuid,uuid)", "v"),
    ("approve_task_attempt(uuid,uuid)", "v"),
    ("complete_for_child_attempt(uuid,uuid)", "v"),
    ("return_task_attempt(uuid,uuid,text)", "v"),
    ("resume_my_task_attempt(uuid,uuid)", "v"),
    ("get_my_day()", "s"),
    ("create_family(text,text,text)", "v"),
    ("create_child(uuid,text)", "v"),
    ("create_child(uuid,text,text)", "v"),
    ("accept_guardian_invitation(text,text)", "v"),
)
B10_PRIVATE_FUNCTIONS = (
    ("initialize_child_wallet()", "v", "pg_catalog.trigger",True),
    ("lock_guardian_occurrence(uuid)", "v", "pg_catalog.bool",True),
    ("credit_completed_occurrence(uuid)", "v", "pg_catalog.void",True),
    ("confirmation_summary(uuid)", "s", "pg_catalog.jsonb",True),
    ("record_attempt_submission()", "v", "pg_catalog.trigger",True),
    ("latest_return_summary(uuid)", "s", "pg_catalog.jsonb",True),
    ("calendar_occurrences(uuid,date,date)", "s", "pg_catalog.jsonb",True),
    ("guided_task_snapshot(uuid)", "s", "pg_catalog.jsonb",True),
    ("past_retry_occurrences(uuid,date)", "s", "pg_catalog.jsonb",True),
    ("profile_name_trim(text)", "i", "pg_catalog.text",False),
    ("profile_name_for_display(text,text)", "i", "pg_catalog.text",False),
    ("require_profile_name()", "v", "pg_catalog.trigger",True),
)
B10_COLUMNS = (
    ("public.points_wallets", "child_profile_id", "pg_catalog.uuid", True, None),
    ("public.points_wallets", "balance", "pg_catalog.int8", True, "0"),
    ("public.points_wallets", "updated_at", "pg_catalog.timestamptz", True, "now()"),
    ("public.points_history_entries", "id", "pg_catalog.uuid", True, "gen_random_uuid()"),
    ("public.points_history_entries", "child_profile_id", "pg_catalog.uuid", True, None),
    ("public.points_history_entries", "amount", "pg_catalog.int8", True, None),
    ("public.points_history_entries", "task_occurrence_id", "pg_catalog.uuid", True, None),
    ("public.points_history_entries", "actor_profile_id", "pg_catalog.uuid", True, None),
    ("public.points_history_entries", "created_at", "pg_catalog.timestamptz", True, "now()"),
    ("public.task_approvals", "id", "pg_catalog.uuid", True, "gen_random_uuid()"),
    ("public.task_approvals", "occurrence_id", "pg_catalog.uuid", True, None),
    ("public.task_approvals", "guardian_profile_id", "pg_catalog.uuid", True, None),
    ("public.task_approvals", "decision", "pg_catalog.text", True, None),
    ("public.task_approvals", "feedback", "pg_catalog.text", False, None),
    ("public.task_approvals", "created_at", "pg_catalog.timestamptz", True, "now()"),
    ("public.task_approvals", "attempt_id", "pg_catalog.uuid", True, None),
    ("public.task_occurrences", "attempt_id", "pg_catalog.uuid", True, "gen_random_uuid()"),
    ("public.task_occurrences", "attempt_number", "pg_catalog.int4", True, "1"),
    ("public.task_attempt_submissions", "id", "pg_catalog.uuid", True, None),
    ("public.task_attempt_submissions", "occurrence_id", "pg_catalog.uuid", True, None),
    ("public.task_attempt_submissions", "attempt_number", "pg_catalog.int4", True, None),
    ("public.task_attempt_submissions", "submitted_at", "pg_catalog.timestamptz", True, None),
    ("public.task_attempt_submissions", "submitted_by", "pg_catalog.uuid", True, None),
)
B10_KEYS = (
    ("public.points_wallets","p",("child_profile_id",),"",()),
    ("public.points_history_entries","p",("id",),"",()),
    ("public.task_approvals","p",("id",),"",()),
    ("public.task_attempt_submissions","p",("id",),"",()),
    ("public.points_history_entries","u",("task_occurrence_id",),"",()),
    ("public.task_attempt_submissions","u",("occurrence_id","attempt_number"),"",()),
    ("public.task_attempt_submissions","u",("occurrence_id","id"),"",()),
    ("public.points_wallets","f",("child_profile_id",),"public.profiles",("id",)),
    ("public.points_history_entries","f",("child_profile_id",),"public.points_wallets",("child_profile_id",)),
    ("public.points_history_entries","f",("task_occurrence_id",),"public.task_occurrences",("id",)),
    ("public.points_history_entries","f",("actor_profile_id",),"public.profiles",("id",)),
    ("public.task_approvals","f",("occurrence_id",),"public.task_occurrences",("id",)),
    ("public.task_approvals","f",("guardian_profile_id",),"public.profiles",("id",)),
    ("public.task_approvals","f",("occurrence_id","attempt_id"),"public.task_attempt_submissions",("occurrence_id","id")),
    ("public.task_attempt_submissions","f",("occurrence_id",),"public.task_occurrences",("id",)),
    ("public.task_attempt_submissions","f",("submitted_by",),"public.profiles",("id",)),
)
B10_INDEXES = (
    ("public.points_history_entries","points_history_child_date",False,("child_profile_id","created_at","id"),""),
    ("public.task_approvals","task_approval_once",True,("occurrence_id",),"decision='approve'"),
    ("public.task_approvals","task_approval_occurrence_date",False,("occurrence_id","created_at","id"),""),
    ("public.task_approvals","task_return_once_per_attempt",True,("attempt_id",),"decision='return'"),
)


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



def schema_tier(versions):
    require(isinstance(versions,(list,tuple)) and tuple(versions) in (B04_VERSIONS,B09_VERSIONS,B10_VERSIONS,B05_DEMO_VERSIONS,CRON_VERSIONS,B11_VERSIONS,B14_VERSIONS),
            "Unknown or incomplete migration lineage; update reviewed schema verifier before remote apply.")
    return {B04_VERSIONS:"B04",B09_VERSIONS:"B09",B10_VERSIONS:"B10",B05_DEMO_VERSIONS:"B05_DEMO",CRON_VERSIONS:"CRON",B11_VERSIONS:"B11",B14_VERSIONS:"B14"}[tuple(versions)]


def sql_scalar(value):
    # Only compile the fixed, checked-in schema tuples; never caller-supplied SQL.
    if value is None:return "null::text"
    if type(value) is bool:return "true" if value else "false"
    if isinstance(value,tuple):return "array["+",".join(sql_scalar(v) for v in value)+"]::text[]"
    require(isinstance(value,str),"Invalid schema verifier literal.")
    return "'"+value.replace("'","''")+"'"


def sql_rows(rows):
    return ",".join("("+",".join(sql_scalar(item) for item in row)+")" for row in rows)


def b09_schema_query():
    # Exact client permissions, scoped RPC identity, physical constraints and
    # index/column shape. These are read-only catalog queries, not migrations.
    columns=sql_rows(B09_COLUMNS)
    keys=sql_rows(B09_KEYS)
    indexes=sql_rows(B09_INDEXES)
    callbacks=sql_rows(B09_AUTH_FUNCTIONS)
    return f""",
      not exists (
        select 1 from (values {values(B09_RPC_TABLES)}) expected(name)
        left join pg_catalog.pg_class c on c.oid=pg_catalog.to_regclass(expected.name)
        where c.oid is null or not c.relrowsecurity or c.relkind not in ('r','p')
          or pg_catalog.has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or pg_catalog.has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or exists(select 1 from pg_catalog.aclexplode(coalesce(c.relacl,pg_catalog.acldefault('r',c.relowner))) acl where acl.grantee=0)
      ) as b09_rpc_tables_protected,
      not exists (
        select 1 from (values {values(B09_PRIVATE_TABLES)}) expected(name)
        left join pg_catalog.pg_class c on c.oid=pg_catalog.to_regclass(expected.name)
        where c.oid is null or not c.relrowsecurity or c.relkind not in ('r','p')
          or pg_catalog.has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or pg_catalog.has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or pg_catalog.has_table_privilege('supabase_auth_admin',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or exists(select 1 from pg_catalog.aclexplode(coalesce(c.relacl,pg_catalog.acldefault('r',c.relowner))) acl where acl.grantee=0)
      ) as b09_private_tables_protected,
      not exists (
        select 1 from (values {callbacks}) expected(signature,volatility)
        left join pg_catalog.pg_proc p on p.oid=pg_catalog.to_regprocedure('public.'||expected.signature)
        where p.oid is null or not p.prosecdef or p.provolatile::text is distinct from expected.volatility
          or pg_catalog.pg_get_userbyid(p.proowner) is distinct from 'postgres'
          or p.prorettype is distinct from 'pg_catalog.jsonb'::regtype
          or ('search_path=""'=any(p.proconfig)) is not true
          or not pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE')
          or pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE')
          or exists(select 1 from pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) acl
                    where acl.grantee=0 and acl.privilege_type='EXECUTE')
      ) as b09_authenticated_rpcs_restricted,
      not exists (
        select 1 from (values {values(B09_PRIVATE_FUNCTIONS)}) expected(signature)
        left join pg_catalog.pg_proc p on p.oid=pg_catalog.to_regprocedure('private.'||expected.signature)
        where p.oid is null or pg_catalog.pg_get_userbyid(p.proowner) is distinct from 'postgres'
          or ('search_path=""'=any(p.proconfig)) is not true
          or pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE')
          or pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE')
          or pg_catalog.has_function_privilege('supabase_auth_admin',p.oid,'EXECUTE')
          or exists(select 1 from pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) acl
                    where acl.grantee=0 and acl.privilege_type='EXECUTE')
      ) as b09_private_rpcs_restricted,
      not exists (
        select 1 from (values {columns}) expected(rel,column_name,type_name,not_null,default_expr)
        left join pg_catalog.pg_attribute a on a.attrelid=pg_catalog.to_regclass(expected.rel)
          and a.attname=expected.column_name and a.attnum>0 and not a.attisdropped
        left join pg_catalog.pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
        where a.attnum is null or a.atttypid is distinct from pg_catalog.to_regtype(expected.type_name)
          or a.attnotnull is distinct from expected.not_null
          or (expected.default_expr is not null and pg_catalog.pg_get_expr(d.adbin,d.adrelid,true) is distinct from expected.default_expr)
      ) as b09_columns_present,
      not exists (
        select 1 from (values {keys}) expected(rel,kind,cols,ref,refcols)
        where not exists (
          select 1 from pg_catalog.pg_constraint c
          where c.conrelid=pg_catalog.to_regclass(expected.rel) and c.contype::text=expected.kind and c.convalidated
            and array(select a.attname::text from unnest(c.conkey) with ordinality k(n,ord)
                      join pg_catalog.pg_attribute a on a.attrelid=c.conrelid and a.attnum=k.n order by k.ord)=expected.cols
            and (expected.kind<>'f' or (
              c.confrelid=pg_catalog.to_regclass(nullif(expected.ref,''))
              and array(select a.attname::text from unnest(c.confkey) with ordinality k(n,ord)
                        join pg_catalog.pg_attribute a on a.attrelid=c.confrelid and a.attnum=k.n order by k.ord)=expected.refcols))
        )
      ) as b09_keys_present,
      exists (
        select 1 from pg_catalog.pg_constraint c
        where c.conrelid='public.task_occurrences'::regclass and c.conname='task_occurrence_origin'
          and c.contype='c' and c.convalidated
          and lower(regexp_replace(pg_catalog.pg_get_expr(c.conbin,c.conrelid,true),'[[:space:]()"]','','g'))
            ='assignment_idisnotnullandgroup_occurrence_idisnullandgroup_item_idisnullandgroup_idisnullandpositionisnullorassignment_idisnullandgroup_occurrence_idisnotnullandgroup_item_idisnotnullandgroup_idisnotnullandpositionisnotnullandposition>=1'
      ) and exists (
        select 1 from pg_catalog.pg_constraint c
        where c.conrelid='public.task_occurrences'::regclass and c.conname='task_occurrences_cancellation_reason_check'
          and c.contype='c' and c.convalidated
          and lower(regexp_replace(replace(replace(pg_catalog.pg_get_expr(c.conbin,c.conrelid,true),'::text[]',''),'::text',''),'[[:space:]()"]','','g'))
            = 'cancellation_reason=anyarray[''schedule_edit'',''task_archived'',''choice_changed'',''group_archived'',''group_schedule_edit'']'
      ) and not exists (
        select 1 from pg_catalog.pg_constraint c where c.conrelid='public.task_occurrences'::regclass
          and c.conname='task_occurrences_task_id_child_profile_id_scheduled_date_key'
      ) as b09_constraints_present,
      not exists (
        select 1 from (values {indexes}) expected(rel,index_name,is_unique,cols,predicate)
        where not exists (
          select 1 from pg_catalog.pg_index i join pg_catalog.pg_class c on c.oid=i.indexrelid
            join pg_catalog.pg_am am on am.oid=c.relam
          where i.indrelid=pg_catalog.to_regclass(expected.rel) and c.relname=expected.index_name
            and i.indisvalid and i.indisready and i.indisunique=expected.is_unique and am.amname='btree'
            and i.indnkeyatts=cardinality(expected.cols) and i.indnatts=cardinality(expected.cols)
            and array(select replace(pg_catalog.pg_get_indexdef(i.indexrelid,n,true),'"','')
                      from generate_series(1,i.indnkeyatts::int) as seq(n))=expected.cols
            and lower(regexp_replace(replace(coalesce(pg_catalog.pg_get_expr(i.indpred,i.indrelid,true),''),'::text',''),'[[:space:]()"]','','g'))=expected.predicate
        )
      ) as b09_indexes_present"""


def b10_schema_query(b11=False):
    columns=sql_rows(tuple((rel,col,typ,False if b11 and rel=="public.points_history_entries" and col=="task_occurrence_id" else nullable,default) for rel,col,typ,nullable,default in B10_COLUMNS))
    legacy_amount_check="" if b11 else "('public.points_history_entries','amount>0'),"
    keys=sql_rows(B10_KEYS)
    indexes=sql_rows(B10_INDEXES)
    callbacks=sql_rows(B10_AUTH_FUNCTIONS)
    internal=sql_rows(B10_PRIVATE_FUNCTIONS)
    return f""",
      not exists (
        select 1 from (values {values(B10_TABLES)}) expected(name)
        left join pg_catalog.pg_class c on c.oid=pg_catalog.to_regclass(expected.name)
        where c.oid is null or not c.relrowsecurity or c.relkind<>'r'
          or pg_catalog.has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or not pg_catalog.has_table_privilege('authenticated',c.oid,'SELECT')
          or pg_catalog.has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or pg_catalog.has_table_privilege('supabase_auth_admin',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or exists(select 1 from pg_catalog.aclexplode(coalesce(c.relacl,pg_catalog.acldefault('r',c.relowner))) acl where acl.grantee=0)
      ) as b10_tables_protected,
      not exists (
        select 1 from (values
          ('public.points_wallets','points_wallet_scope','private.can_access_childchild_profile_id'),
          ('public.points_history_entries','points_history_scope','private.can_access_childchild_profile_id'),
          ('public.task_approvals','task_approval_scope','existsselect1fromtask_occurrencesowhereo.id=task_approvals.occurrence_idandprivate.can_access_childo.child_profile_id'),
          ('public.task_attempt_submissions','task_attempt_submission_scope','existsselect1fromtask_occurrencesowhereo.id=task_attempt_submissions.occurrence_idandprivate.can_access_childo.child_profile_id')
        ) expected(rel,name,predicate)
        where (select count(*) from pg_catalog.pg_policy p where p.polrelid=pg_catalog.to_regclass(expected.rel))<>1
          or not exists(select 1 from pg_catalog.pg_policy p
            where p.polrelid=pg_catalog.to_regclass(expected.rel) and p.polname=expected.name
              and p.polcmd='r' and p.polpermissive and p.polroles=array['authenticated'::regrole::oid]
              and p.polwithcheck is null
              and lower(regexp_replace(replace(pg_catalog.pg_get_expr(p.polqual,p.polrelid,true),'public.task_occurrences','task_occurrences'),'[[:space:]()"]','','g'))=expected.predicate)
      ) as b10_policies_scoped,
      not exists (
        select 1 from (values {callbacks}) expected(signature,volatility)
        left join pg_catalog.pg_proc p on p.oid=pg_catalog.to_regprocedure('public.'||expected.signature)
        where p.oid is null or not p.prosecdef or p.provolatile::text is distinct from expected.volatility
          or pg_catalog.pg_get_userbyid(p.proowner) is distinct from 'postgres'
          or p.prorettype is distinct from 'pg_catalog.jsonb'::regtype
          or ('search_path=""'=any(p.proconfig)) is not true
          or not pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE')
          or pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE')
          or pg_catalog.has_function_privilege('supabase_auth_admin',p.oid,'EXECUTE')
          or exists(select 1 from pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) acl
                    where acl.grantee=0 and acl.privilege_type='EXECUTE')
      ) as b10_authenticated_rpcs_restricted,
      not exists (
        select 1 from (values {internal}) expected(signature,volatility,return_type,definer)
        left join pg_catalog.pg_proc p on p.oid=pg_catalog.to_regprocedure('private.'||expected.signature)
        where p.oid is null or p.prosecdef is distinct from expected.definer or p.provolatile::text is distinct from expected.volatility
          or pg_catalog.pg_get_userbyid(p.proowner) is distinct from 'postgres'
          or p.prorettype is distinct from pg_catalog.to_regtype(expected.return_type)
          or ('search_path=""'=any(p.proconfig)) is not true
          or pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE')
          or pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE')
          or pg_catalog.has_function_privilege('supabase_auth_admin',p.oid,'EXECUTE')
          or exists(select 1 from pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) acl
                    where acl.grantee=0 and acl.privilege_type='EXECUTE')
      ) as b10_private_rpcs_restricted,
      not exists (
        select 1 from (values {columns}) expected(rel,column_name,type_name,not_null,default_expr)
        left join pg_catalog.pg_attribute a on a.attrelid=pg_catalog.to_regclass(expected.rel)
          and a.attname=expected.column_name and a.attnum>0 and not a.attisdropped
        left join pg_catalog.pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
        where a.attnum is null or a.atttypid is distinct from pg_catalog.to_regtype(expected.type_name)
          or a.attnotnull is distinct from expected.not_null
          or (expected.default_expr is not null and pg_catalog.pg_get_expr(d.adbin,d.adrelid,true) is distinct from expected.default_expr)
      ) as b10_columns_present,
      not exists (
        select 1 from (values {keys}) expected(rel,kind,cols,ref,refcols)
        where not exists (
          select 1 from pg_catalog.pg_constraint c
          where c.conrelid=pg_catalog.to_regclass(expected.rel) and c.contype::text=expected.kind and c.convalidated
            and array(select a.attname::text from unnest(c.conkey) with ordinality k(n,ord)
                      join pg_catalog.pg_attribute a on a.attrelid=c.conrelid and a.attnum=k.n order by k.ord)=expected.cols
            and (expected.kind<>'f' or (
              c.confrelid=pg_catalog.to_regclass(nullif(expected.ref,''))
              and array(select a.attname::text from unnest(c.confkey) with ordinality k(n,ord)
                        join pg_catalog.pg_attribute a on a.attrelid=c.confrelid and a.attnum=k.n order by k.ord)=expected.refcols))
        )
      ) as b10_keys_present,
      not exists (
        select 1 from (values
          ('public.points_wallets','balance>=0'),
          {legacy_amount_check}
          ('public.task_approvals','decision=anyarray[''approve'',''return'']'),
          ('public.task_approvals','decision<>''return''orfeedbackisnotnullandfeedback=private.task_trimfeedbackandchar_lengthfeedback>=1andchar_lengthfeedback<=500'),
          ('public.task_occurrences','attempt_number>=1'),
          ('public.task_attempt_submissions','attempt_number>=1')
        ) expected(rel,predicate)
        where not exists (
          select 1 from pg_catalog.pg_constraint c where c.conrelid=pg_catalog.to_regclass(expected.rel)
            and c.contype='c' and c.convalidated
            and lower(regexp_replace(replace(replace(pg_catalog.pg_get_expr(c.conbin,c.conrelid,true),'::text[]',''),'::text',''),'[[:space:]()"]','','g'))=expected.predicate
        )
      ) as b10_constraints_present,
      not exists (
        select 1 from (values {indexes}) expected(rel,index_name,is_unique,cols,predicate)
        where not exists (
          select 1 from pg_catalog.pg_index i join pg_catalog.pg_class c on c.oid=i.indexrelid
            join pg_catalog.pg_am am on am.oid=c.relam
          where i.indrelid=pg_catalog.to_regclass(expected.rel) and c.relname=expected.index_name
            and i.indisvalid and i.indisready and i.indisunique=expected.is_unique and am.amname='btree'
            and i.indnkeyatts=cardinality(expected.cols) and i.indnatts=cardinality(expected.cols)
            and i.indoption::text=case expected.index_name when 'points_history_child_date' then '0 3 0'
              when 'task_approval_occurrence_date' then '0 0 0' else '0' end
            and array(select replace(pg_catalog.pg_get_indexdef(i.indexrelid,n,true),'"','')
                      from generate_series(1,i.indnkeyatts::int) as seq(n))=expected.cols
            and lower(regexp_replace(replace(coalesce(pg_catalog.pg_get_expr(i.indpred,i.indrelid,true),''),'::text',''),'[[:space:]()"]','','g'))=expected.predicate
        )
      ) as b10_indexes_present,
      not exists (
        select 1 from (values
          ('public.profiles','initialize_child_wallet','private.initialize_child_wallet()',5,array[]::text[]),
          ('public.task_occurrences','record_attempt_submission','private.record_attempt_submission()',17,array[]::text[]),
          ('public.profiles','profiles_visible_display_name','private.require_profile_name()',23,array['display_name']::text[])
        ) expected(rel,name,signature,kind,cols)
        where not exists(select 1 from pg_catalog.pg_trigger t
          where t.tgrelid=pg_catalog.to_regclass(expected.rel) and t.tgname=expected.name
            and t.tgfoid=pg_catalog.to_regprocedure(expected.signature)
            and t.tgtype=expected.kind and t.tgenabled='O' and not t.tgisinternal
            and t.tgqual is null and t.tgnargs=0
            and array(select a.attname::text from unnest(t.tgattr::smallint[]) with ordinality k(n,ord)
              join pg_catalog.pg_attribute a on a.attrelid=t.tgrelid and a.attnum=k.n order by k.ord)=expected.cols)
      ) as b10_triggers_present"""


def b05_demo_schema_query():
    # The issue RPC body is reviewed exactly because a same-signature function
    # could silently remove the approved caps or permit arbitrary recipients.
    return f""",
      exists (
        select 1 from pg_catalog.pg_class c where c.oid=pg_catalog.to_regclass('private.demo_invitation_accounts')
          and c.relkind='r' and c.relrowsecurity and pg_catalog.pg_get_userbyid(c.relowner)='postgres'
          and not pg_catalog.has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          and not pg_catalog.has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          and not pg_catalog.has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          and not pg_catalog.has_table_privilege('supabase_auth_admin',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          and not exists(select 1 from pg_catalog.aclexplode(coalesce(c.relacl,pg_catalog.acldefault('r',c.relowner))) acl where acl.grantee=0)
          and not exists(select 1 from pg_catalog.pg_policy p where p.polrelid=c.oid)
          and (select count(*) from pg_catalog.pg_attribute a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped)=2
          and exists(select 1 from pg_catalog.pg_attribute a where a.attrelid=c.oid and a.attname='auth_user_id'
            and a.attnum>0 and not a.attisdropped and a.atttypid='pg_catalog.uuid'::regtype and a.attnotnull)
          and exists(select 1 from pg_catalog.pg_attribute a join pg_catalog.pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
            where a.attrelid=c.oid and a.attname='enrolled_at' and a.attnum>0 and not a.attisdropped
            and a.atttypid='pg_catalog.timestamptz'::regtype and a.attnotnull
            and pg_catalog.pg_get_expr(d.adbin,d.adrelid,true)='clock_timestamp()')
          and exists(select 1 from pg_catalog.pg_constraint k where k.conrelid=c.oid and k.contype='p' and k.convalidated
            and k.conkey=array[(select a.attnum from pg_catalog.pg_attribute a where a.attrelid=c.oid and a.attname='auth_user_id')])
          and exists(select 1 from pg_catalog.pg_constraint k where k.conrelid=c.oid and k.contype='f' and k.convalidated
            and k.confrelid='auth.users'::regclass and k.confdeltype='c'
            and k.conkey=array[(select a.attnum from pg_catalog.pg_attribute a where a.attrelid=c.oid and a.attname='auth_user_id')]
            and k.confkey=array[(select a.attnum from pg_catalog.pg_attribute a where a.attrelid='auth.users'::regclass and a.attname='id')])
      ) as b05_demo_invite_accounts_protected,
      not exists (
        select 1 from private.demo_invitation_accounts a
        left join auth.users u on u.id=a.auth_user_id
        left join private.demo_auth_origins o on o.auth_user_id=a.auth_user_id
        where u.id is null or u.deleted_at is not null or u.is_anonymous or u.email is null
          or u.email_confirmed_at is null or o.origin is distinct from 'guardian'
      ) as b05_demo_invite_enrollments_valid,
      exists (
        select 1 from pg_catalog.pg_proc p
        where p.oid=pg_catalog.to_regprocedure('public.issue_guardian_invitation(uuid,uuid,text,uuid)')
          and p.prosecdef and p.provolatile='v' and p.prorettype='pg_catalog.jsonb'::regtype
          and p.pronargdefaults=1 and p.proconfig=array['search_path=""']
          and pg_catalog.pg_get_userbyid(p.proowner)='postgres'
          and pg_catalog.has_function_privilege('service_role',p.oid,'EXECUTE')
          and not pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE')
          and not pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE')
          and not pg_catalog.has_function_privilege('supabase_auth_admin',p.oid,'EXECUTE')
          and not exists(select 1 from pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) acl
            where acl.grantee=0 and acl.privilege_type='EXECUTE')
          and pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p.prosrc,'UTF8')),'hex')='{B05_DEMO_ISSUE_SOURCE_SHA256}'
      ) as b05_demo_invite_issue_contract,
      exists (
        select 1 from pg_catalog.pg_index i join pg_catalog.pg_class c on c.oid=i.indexrelid
          join pg_catalog.pg_am am on am.oid=c.relam
        where i.indrelid='private.family_invitation_audit'::regclass and c.relname='family_invitation_audit_demo_window_idx'
          and i.indisvalid and i.indisready and not i.indisunique and am.amname='btree'
          and i.indnkeyatts=2 and i.indnatts=2 and i.indoption::text='0 0'
          and pg_catalog.pg_get_indexdef(i.indexrelid,1,true)='created_at'
          and pg_catalog.pg_get_indexdef(i.indexrelid,2,true)='invitation_id'
          and lower(regexp_replace(replace(pg_catalog.pg_get_expr(i.indpred,i.indrelid,true),'::text',''),'[[:space:]()"]','','g'))
            ='action=anyarray[''issued'',''resent'']'
      ) as b05_demo_invite_audit_index"""


def cron_schema_query():
    # Activation is separate: this tier verifies the scheduler schema only,
    # never requires or activates pg_cron on a published backend.
    return """,
      exists(
        select 1 from pg_catalog.pg_class c where c.oid=pg_catalog.to_regclass('private.task_generation_schedule')
        and c.relrowsecurity and c.relkind='r' and pg_catalog.pg_get_userbyid(c.relowner)='postgres'
        and not pg_catalog.has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
        and not pg_catalog.has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
        and not pg_catalog.has_table_privilege('supabase_auth_admin',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
        and not pg_catalog.has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
        and not exists(select 1 from pg_catalog.aclexplode(coalesce(c.relacl,pg_catalog.acldefault('r',c.relowner))) a where a.grantee=0)
      ) as cron_state_protected,
      not exists(
        select 1 from (values
          ('run_task_generation_at(timestamptz,integer)','v','pg_catalog.jsonb',array['search_path=""','lock_timeout=2s']::text[]),
          ('run_task_generation()','v','pg_catalog.jsonb',array['search_path=""']::text[]),
          ('task_generation_overlap_covered(uuid,date)','s','pg_catalog.bool',array['search_path=""']::text[])
        ) expected(signature,volatility,return_type,settings)
        left join pg_catalog.pg_proc p on p.oid=pg_catalog.to_regprocedure('private.'||expected.signature)
        where p.oid is null or not p.prosecdef or p.provolatile::text is distinct from expected.volatility
          or pg_catalog.pg_get_userbyid(p.proowner) is distinct from 'postgres'
          or p.prorettype is distinct from pg_catalog.to_regtype(expected.return_type)
          or (p.proconfig @> expected.settings and cardinality(p.proconfig)=cardinality(expected.settings)) is not true
          or pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE')
          or pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE')
          or pg_catalog.has_function_privilege('supabase_auth_admin',p.oid,'EXECUTE')
          or pg_catalog.has_function_privilege('service_role',p.oid,'EXECUTE')
          or exists(select 1 from pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) a
                    where a.grantee=0 and a.privilege_type='EXECUTE')
      ) as cron_functions_restricted,
      not exists(
        select 1 from (values
          ('family_id','pg_catalog.uuid',true,null::text),
          ('last_attempt_at','pg_catalog.timestamptz',true,null),
          ('last_successful_local_date','pg_catalog.date',false,null),
          ('last_result','pg_catalog.text',true,null),
          ('last_generated','pg_catalog.int4',true,'0')
        ) expected(name,type_name,not_null,default_expr)
        left join pg_catalog.pg_attribute a on a.attrelid=pg_catalog.to_regclass('private.task_generation_schedule')
          and a.attname=expected.name and a.attnum>0 and not a.attisdropped
        left join pg_catalog.pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
        where a.attnum is null or a.atttypid is distinct from pg_catalog.to_regtype(expected.type_name)
          or a.attnotnull is distinct from expected.not_null
          or pg_catalog.pg_get_expr(d.adbin,d.adrelid,true) is distinct from expected.default_expr
      ) and exists(
        select 1 from pg_catalog.pg_constraint c
        where c.conrelid=pg_catalog.to_regclass('private.task_generation_schedule') and c.contype='p' and c.convalidated
          and array(select a.attname::text from unnest(c.conkey) with ordinality k(n,ord) join pg_catalog.pg_attribute a on a.attrelid=c.conrelid and a.attnum=k.n order by k.ord)=array['family_id']
      ) and exists(
        select 1 from pg_catalog.pg_constraint c
        where c.conrelid=pg_catalog.to_regclass('private.task_generation_schedule') and c.contype='f' and c.convalidated
          and c.confrelid=pg_catalog.to_regclass('public.families') and c.confdeltype='c'
          and array(select a.attname::text from unnest(c.conkey) with ordinality k(n,ord) join pg_catalog.pg_attribute a on a.attrelid=c.conrelid and a.attnum=k.n order by k.ord)=array['family_id']
          and array(select a.attname::text from unnest(c.confkey) with ordinality k(n,ord) join pg_catalog.pg_attribute a on a.attrelid=c.confrelid and a.attnum=k.n order by k.ord)=array['id']
      ) and not exists(
        select 1 from (values
          ('task_generation_schedule_last_result_check','last_result=anyarray[''success'',''overlap_conflict'',''busy'',''failed'']'),
          ('task_generation_schedule_last_generated_check','last_generated>=0')
        ) expected(name,predicate)
        where not exists(select 1 from pg_catalog.pg_constraint c
          where c.conrelid=pg_catalog.to_regclass('private.task_generation_schedule') and c.conname=expected.name
            and c.contype='c' and c.convalidated
            and lower(regexp_replace(replace(replace(pg_catalog.pg_get_expr(c.conbin,c.conrelid,true),'::text[]',''),'::text',''),'[[:space:]()"]','','g'))=expected.predicate)
      ) as cron_state_shape,
      (select count(*)=1 and bool_and(singleton and horizon_days=30) from private.task_generation_policy) as cron_policy_exact"""


B11_KEYS = (
    ("public.rewards","p",("id",),"",()),
    ("public.rewards","u",("id","family_id"),"",()),
    ("public.rewards","f",("family_id",),"public.families",("id",)),
    ("public.rewards","f",("created_by",),"public.profiles",("id",)),
    ("public.reward_redemptions","p",("id",),"",()),
    ("public.reward_redemptions","u",("child_profile_id","operation_key"),"",()),
    ("public.reward_redemptions","u",("id","child_profile_id"),"",()),
    ("public.reward_redemptions","f",("family_id",),"public.families",("id",)),
    ("public.reward_redemptions","f",("actor_profile_id",),"public.profiles",("id",)),
    ("public.reward_redemptions","f",("fulfilled_by",),"public.profiles",("id",)),
    ("public.reward_redemptions","f",("child_profile_id",),"public.points_wallets",("child_profile_id",)),
    ("public.reward_redemptions","f",("reward_id","family_id"),"public.rewards",("id","family_id")),
    ("public.points_history_entries","u",("reward_redemption_id",),"",()),
    ("public.points_history_entries","f",("reward_redemption_id","child_profile_id"),"public.reward_redemptions",("id","child_profile_id")),
)

B11_COLUMNS = (
    ("public.rewards","id","pg_catalog.uuid",True,"gen_random_uuid()"),
    ("public.rewards","family_id","pg_catalog.uuid",True,None),
    ("public.rewards","title","pg_catalog.text",True,None),
    ("public.rewards","description","pg_catalog.text",False,None),
    ("public.rewards","icon_key","pg_catalog.text",False,None),
    ("public.rewards","cost","pg_catalog.int8",True,None),
    ("public.rewards","version","pg_catalog.int8",True,"1"),
    ("public.rewards","created_by","pg_catalog.uuid",True,None),
    ("public.rewards","created_at","pg_catalog.timestamptz",True,"clock_timestamp()"),
    ("public.rewards","archived_at","pg_catalog.timestamptz",False,None),
    ("public.reward_redemptions","id","pg_catalog.uuid",True,"gen_random_uuid()"),
    ("public.reward_redemptions","reward_id","pg_catalog.uuid",True,None),
    ("public.reward_redemptions","family_id","pg_catalog.uuid",True,None),
    ("public.reward_redemptions","child_profile_id","pg_catalog.uuid",True,None),
    ("public.reward_redemptions","actor_profile_id","pg_catalog.uuid",True,None),
    ("public.reward_redemptions","actor_name","pg_catalog.text",True,None),
    ("public.reward_redemptions","operation_key","pg_catalog.uuid",True,None),
    ("public.reward_redemptions","offer_version","pg_catalog.int8",True,None),
    ("public.reward_redemptions","title","pg_catalog.text",True,None),
    ("public.reward_redemptions","cost","pg_catalog.int8",True,None),
    ("public.reward_redemptions","redeemed_at","pg_catalog.timestamptz",True,"clock_timestamp()"),
    ("public.reward_redemptions","status","pg_catalog.text",True,"'redeemed'::text"),
    ("public.reward_redemptions","fulfilled_at","pg_catalog.timestamptz",False,None),
    ("public.reward_redemptions","fulfilled_by","pg_catalog.uuid",False,None),
    ("public.reward_redemptions","fulfilled_by_name","pg_catalog.text",False,None),
    ("public.points_history_entries","reward_redemption_id","pg_catalog.uuid",False,None),
)

B11_CHECKS = (
    ("public.rewards","lengthprivate.profile_name_trimtitle>=1andlengthprivate.profile_name_trimtitle<=120andtitle=private.profile_name_trimtitle"),
    ("public.rewards","cost>0"),
    ("public.reward_redemptions","lengthprivate.profile_name_trimtitle>=1andlengthprivate.profile_name_trimtitle<=120andtitle=private.profile_name_trimtitle"),
    ("public.reward_redemptions","cost>0"),
    ("public.rewards","descriptionisnullorlengthdescription<=1000"),
    ("public.rewards","icon_keyisnulloricon_key=anyarray['star','book','tooth','home','sports','sleep','meal']"),
    ("public.rewards","version>0"),
    ("public.rewards","archived_atisnullorarchived_at>=created_at"),
    ("public.reward_redemptions","lengthprivate.profile_name_trimactor_name>=1andlengthprivate.profile_name_trimactor_name<=100"),
    ("public.reward_redemptions","offer_version>0"),
    ("public.reward_redemptions","fulfilled_by_nameisnullorlengthprivate.profile_name_trimfulfilled_by_name>=1andlengthprivate.profile_name_trimfulfilled_by_name<=100"),
    ("public.reward_redemptions","status='redeemed'andfulfilled_atisnullandfulfilled_byisnullandfulfilled_by_nameisnullorstatus='fulfilled'andfulfilled_atisnotnullandfulfilled_at>=redeemed_atandfulfilled_byisnotnullandfulfilled_by_nameisnotnull"),
)

B11_RPC_CONTRACT = (
    ("private.guard_reward_redemption_update()","v","pg_catalog.trigger",True,False,"f893466e659518232edbff0927b04de9ff52dfd30f0079e677c16f3daf9d1f14"),
    ("private.guard_reward_ledger_origin()","v","pg_catalog.trigger",True,False,"b1951dab0d46a400a10ac4e7e4db8c67ad588e9f0f21eee5e1d9783afb383295"),
    ("private.reward_positive_bigint(text)","i","pg_catalog.int8",False,False,"889837c98411b8c903b9059cf8d6ca971d8875684e9aceb6e1051f3b98884e0f"),
    ("private.reward_catalog_scope(uuid)","s","pg_catalog.bool",True,False,"4637bb83d29d1300f51144cb28a3259395d766e507f83bab03a37a780cecf71f"),
    ("private.reward_child_scope(uuid,uuid)","s","pg_catalog.bool",True,False,"6f86a78b35a782286190f1408fd2523f7f49d7a50007a2418362ddfdb7084825"),
    ("private.lock_reward_child(uuid,uuid)","v","pg_catalog.bool",True,False,"c1347ac63058e7d41842d14f93233b95fc138365a549191ae988dfca2a0f04b2"),
    ("private.reward_snapshot(public.rewards)","s","pg_catalog.jsonb",False,False,"f83b8f923cf623c801d27f9bb5ccb1ee360eebf6efbb4ed17fef16b608aac498"),
    ("private.redemption_snapshot(public.reward_redemptions)","s","pg_catalog.jsonb",False,False,"b1df37a34f59ac2808d9eee933a4b8d9b82698cfdf9d4751c467614028b3a53b"),
    ("public.list_rewards(uuid,integer,timestamptz,uuid)","s","pg_catalog.jsonb",True,True,"cf7b8a5522f8943df5f2f0c69035a0ab0db016e7109570509d9e13365ad8a1ae"),
    ("public.save_reward(uuid,uuid,text,text,text,text,text)","v","pg_catalog.jsonb",True,True,"c60b5be45d5116976133b3e2d1e64133976dbfc78bd516be2f08a76b760516ba"),
    ("public.archive_reward(uuid,uuid,text)","v","pg_catalog.jsonb",True,True,"8cf6230105ee0818f6314d96efb1590acc167005a2a6ab1667805e92f2625a7b"),
    ("public.list_reward_redemptions(uuid,uuid,integer,timestamptz,uuid)","s","pg_catalog.jsonb",True,True,"f8d0d56376b2210814745f7fdd403e1d707f1ac21459e6c0aa2e55955f5aa476"),
    ("public.redeem_reward(uuid,uuid,uuid,uuid,text,text)","v","pg_catalog.jsonb",True,True,"e1bc9d2d9b0d12f4e03c08ea1fd907c5f6c9600bfa88ac4fe24abfefeb166d11"),
    ("public.fulfill_reward(uuid,uuid,uuid)","v","pg_catalog.jsonb",True,True,"6185fdb31834919a1c7ff509ec46378adac7af6a80caf47bc8e082f91c6bc326"),
    ("public.get_points_movements(uuid,integer,timestamptz,uuid)","s","pg_catalog.jsonb",True,True,"70031c0f50db91a5a133c8b4f29f5508cd6c820fa7824c7519fc75035f768c2d"),
    ("public.get_points_history(uuid,integer,timestamptz,uuid)","s","pg_catalog.jsonb",True,True,"4667636fb5f5fdf6d52660dee9499787e809c72b758a3b629529bc70eb05b285"),
)

# B11 verifier is additive; its two intentional changes to the B10 ledger
# nullability/sign are handled by b10_schema_query(b11=True).
B11_SCHEMA_OK = {name: True for name in (
    "b11_reward_tables_protected", "b11_ledger_shape", "b11_reward_keys",
    "b11_reward_functions_restricted", "b11_reward_triggers", "b11_reward_indexes",
    "b11_reward_columns", "b11_reward_checks",
)}

def b11_schema_query():
    return f""",
      not exists (
        select 1 from (values ('public.rewards'),('public.reward_redemptions')) expected(rel)
        left join pg_catalog.pg_class c on c.oid=pg_catalog.to_regclass(expected.rel)
        where c.oid is null or not c.relrowsecurity or c.relkind<>'r'
          or pg_catalog.pg_get_userbyid(c.relowner)<>'postgres'
          or pg_catalog.has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or pg_catalog.has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or pg_catalog.has_table_privilege('supabase_auth_admin',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or exists(select 1 from pg_catalog.pg_policy p where p.polrelid=c.oid)
          or exists(select 1 from pg_catalog.aclexplode(coalesce(c.relacl,pg_catalog.acldefault('r',c.relowner))) acl where acl.grantee=0)
      ) as b11_reward_tables_protected,
      exists(select 1 from pg_catalog.pg_attribute a where a.attrelid='public.points_history_entries'::regclass
          and a.attname='reward_redemption_id' and a.atttypid='pg_catalog.uuid'::regtype and not a.attnotnull and not a.attisdropped)
      and exists(select 1 from pg_catalog.pg_constraint c where c.conrelid='public.points_history_entries'::regclass
          and c.contype='c' and c.conname='points_history_origin_sign_check' and c.convalidated
          and regexp_replace(pg_catalog.pg_get_expr(c.conbin,c.conrelid,false),'[[:space:]]','','g')=
          '(((amount>0)AND(task_occurrence_idISNOTNULL)AND(reward_redemption_idISNULL))OR((amount<0)AND(task_occurrence_idISNULL)AND(reward_redemption_idISNOTNULL)))')
      and not exists(select 1 from pg_catalog.pg_constraint c where c.conrelid='public.points_history_entries'::regclass
          and c.conname='points_history_entries_amount_check') as b11_ledger_shape,
      not exists (
        select 1 from (values {sql_rows(B11_KEYS)}) expected(rel,kind,cols,ref,refcols)
        where not exists (
          select 1 from pg_catalog.pg_constraint c where c.conrelid=pg_catalog.to_regclass(expected.rel)
            and c.contype::text=expected.kind and c.convalidated and not c.condeferrable
            and array(select a.attname::text from unnest(c.conkey) with ordinality k(n,ord)
                      join pg_catalog.pg_attribute a on a.attrelid=c.conrelid and a.attnum=k.n order by k.ord)=expected.cols
            and (expected.kind<>'f' or (c.confrelid=pg_catalog.to_regclass(nullif(expected.ref,''))
              and c.confdeltype='a' and c.confupdtype='a'
              and array(select a.attname::text from unnest(c.confkey) with ordinality k(n,ord)
                        join pg_catalog.pg_attribute a on a.attrelid=c.confrelid and a.attnum=k.n order by k.ord)=expected.refcols))
        )
      ) as b11_reward_keys,
      not exists (
        select 1 from (values {sql_rows(B11_RPC_CONTRACT)}) expected(signature,volatility,return_type,definer,authenticated,source_sha)
        left join pg_catalog.pg_proc p on p.oid=pg_catalog.to_regprocedure(expected.signature)
        where p.oid is null or p.prosecdef is distinct from expected.definer
          or p.provolatile::text is distinct from expected.volatility
          or pg_catalog.pg_get_userbyid(p.proowner) is distinct from 'postgres'
          or p.prorettype is distinct from pg_catalog.to_regtype(expected.return_type)
          or p.proconfig is distinct from array['search_path=""']::text[]
          or pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE') is distinct from expected.authenticated
          or pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE')
          or pg_catalog.has_function_privilege('supabase_auth_admin',p.oid,'EXECUTE')
          or exists(select 1 from pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) a
                    where a.grantee=0 and a.privilege_type='EXECUTE')
          or pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p.prosrc,'UTF8')),'hex') is distinct from expected.source_sha
      ) as b11_reward_functions_restricted,
      not exists (
        select 1 from (values ('public.reward_redemptions','guard_reward_redemption_update','private.guard_reward_redemption_update()',27),
          ('public.points_history_entries','guard_reward_ledger_origin','private.guard_reward_ledger_origin()',31)) expected(rel,name,signature,kind)
        where not exists(select 1 from pg_catalog.pg_trigger t
          where t.tgrelid=pg_catalog.to_regclass(expected.rel) and t.tgname=expected.name
            and t.tgfoid=pg_catalog.to_regprocedure(expected.signature)
            and t.tgtype=expected.kind and t.tgenabled='O' and not t.tgisinternal
            and t.tgqual is null and t.tgnargs=0 and cardinality(t.tgattr::smallint[])=0)
      ) as b11_reward_triggers,
      not exists (
        select 1 from (values ('public.rewards','rewards_family_catalog',array['family_id','created_at','id']::text[],'archived_atisnull'),
          ('public.reward_redemptions','reward_redemptions_child_date',array['child_profile_id','redeemed_at','id']::text[],'')) expected(rel,name,cols,predicate)
        where not exists(select 1 from pg_catalog.pg_index i join pg_catalog.pg_class c on c.oid=i.indexrelid
          join pg_catalog.pg_am am on am.oid=c.relam
          where i.indrelid=pg_catalog.to_regclass(expected.rel) and c.relname=expected.name
            and i.indisvalid and i.indisready and not i.indisunique and am.amname='btree'
            and i.indnkeyatts=3 and i.indnatts=3 and i.indoption::text='0 3 3'
            and array(select replace(pg_catalog.pg_get_indexdef(i.indexrelid,n,true),'"','') from generate_series(1,3) n)=expected.cols
            and lower(regexp_replace(coalesce(pg_catalog.pg_get_expr(i.indpred,i.indrelid,true),''),'[[:space:]()"]','','g'))=expected.predicate)
      ) as b11_reward_indexes,
      not exists (
        select 1 from (values {sql_rows(B11_COLUMNS)}) expected(rel,col,typ,not_null,default_expr)
        left join pg_catalog.pg_attribute a on a.attrelid=pg_catalog.to_regclass(expected.rel)
          and a.attname=expected.col and a.attnum>0 and not a.attisdropped
        left join pg_catalog.pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
        where a.attnum is null or a.atttypid is distinct from pg_catalog.to_regtype(expected.typ)
          or a.attnotnull is distinct from expected.not_null
          or pg_catalog.pg_get_expr(d.adbin,d.adrelid,true) is distinct from expected.default_expr
      ) as b11_reward_columns,
      not exists (
        select 1 from (values {sql_rows(B11_CHECKS)}) expected(rel,predicate)
        where not exists(select 1 from pg_catalog.pg_constraint c where c.conrelid=pg_catalog.to_regclass(expected.rel)
          and c.contype='c' and c.convalidated
          and lower(regexp_replace(replace(replace(pg_catalog.pg_get_expr(c.conbin,c.conrelid,true),'::text[]',''),'::text',''),'[[:space:]()"]','','g'))=expected.predicate)
      ) as b11_reward_checks"""


B14_KEYS = (('public.school_events', 'p', ('id',), '', ()), ('public.school_events', 'f', ('family_id',), 'public.families', ('id',)), ('public.school_events', 'f', ('created_by', 'creator_kind'), 'public.profiles', ('id', 'kind')), ('public.school_event_participants', 'p', ('school_event_id', 'child_profile_id'), '', ()), ('public.school_event_participants', 'f', ('school_event_id',), 'public.school_events', ('id',)), ('public.school_event_participants', 'f', ('child_profile_id', 'child_kind'), 'public.profiles', ('id', 'kind')))
B14_COLUMNS = (('public.school_events', 'id', 'pg_catalog.uuid', True, None), ('public.school_events', 'family_id', 'pg_catalog.uuid', True, None), ('public.school_events', 'created_by', 'pg_catalog.uuid', True, None), ('public.school_events', 'creator_kind', 'pg_catalog.text', True, None), ('public.school_events', 'title', 'pg_catalog.text', True, None), ('public.school_events', 'event_type', 'pg_catalog.text', True, None), ('public.school_events', 'description', 'pg_catalog.text', False, None), ('public.school_events', 'event_date', 'pg_catalog.date', True, None), ('public.school_events', 'event_time', 'pg_catalog.time', False, None), ('public.school_events', 'version', 'pg_catalog.int8', True, '1'), ('public.school_events', 'created_at', 'pg_catalog.timestamptz', True, 'clock_timestamp()'), ('public.school_events', 'updated_at', 'pg_catalog.timestamptz', True, 'clock_timestamp()'), ('public.school_events', 'cancelled_at', 'pg_catalog.timestamptz', False, None), ('public.school_event_participants', 'school_event_id', 'pg_catalog.uuid', True, None), ('public.school_event_participants', 'child_profile_id', 'pg_catalog.uuid', True, None), ('public.school_event_participants', 'child_kind', 'pg_catalog.text', False, "'child'::text"))
# Exact grouping: confirm PG17 canonical deparse before publishing.
B14_CHECKS = (('public.school_events', "(creator_kind=ANY(ARRAY['guardian'::text,'child'::text]))"), ('public.school_events', '(((length(private.profile_name_trim(title))>=1)AND(length(private.profile_name_trim(title))<=120))AND(title=private.profile_name_trim(title)))'), ('public.school_events', "(event_type=ANY(ARRAY['exam'::text,'assignment'::text,'presentation'::text,'trip'::text,'other'::text]))"), ('public.school_events', '((descriptionISNULL)OR(((length(description)>=1)AND(length(description)<=1000))AND(description=private.profile_name_trim(description))))'), ('public.school_events', "((event_date>='0001-01-01'::date)AND(event_date<='9999-12-31'::date))"), ('public.school_events', "((event_timeISNULL)OR((event_time<'24:00:00'::timewithouttimezone)AND(EXTRACT(secondFROMevent_time)=(0)::numeric)))"), ('public.school_events', '(version>0)'), ('public.school_events', '((updated_at>=created_at)AND((cancelled_atISNULL)OR(cancelled_at=updated_at)))'))
B14_RPC_CONTRACT = (('private.guard_school_event_update()', 'v', 'pg_catalog.trigger', True, False, '37c544552caf8fd82a29291704c38fa1c7ddb679ad71e2a345b667589ffbaa6b'), ('private.guard_school_event_participant_change()', 'v', 'pg_catalog.trigger', True, False, '5fa31b9b4e5de6910dfbf0c4994abcebcaa29449e3397bfa35de1869361d522d'), ('private.school_event_participants_valid(uuid)', 's', 'pg_catalog.bool', True, False, '161d3bc8e68c3f0138080d431e0c4f0f6f6a8f78034544d1c3bf15f2f3a5be9a'), ('private.check_school_event_participants()', 'v', 'pg_catalog.trigger', True, False, '530ef6894e248e1eb0dfcba11f10ff5e40d795b82f29f42bde66fc217e9696e4'), ('private.school_event_scope(uuid)', 's', 'pg_catalog.bool', True, False, 'f48faffde16aee48b9b7be7682585662658a621251f35bc382ea753fa64b6ff9'), ('private.lock_school_family(uuid)', 'v', 'pg_catalog.bool', True, False, 'ff7dfa09a2f4401230fc31fffff587e81b3c3421158d976093aed614d5276f74'), ('private.school_event_snapshot(public.school_events,uuid,boolean)', 's', 'pg_catalog.jsonb', True, False, 'a411acf3c3d11e84cb0470590fc0f234a677dc5f18890d8a35474696413e7221'), ('public.list_school_events(uuid,uuid,date,date,integer,date,uuid)', 's', 'pg_catalog.jsonb', True, True, '7fbd142381141a3d09e7049950f7f44d718db0eefff0d135268052f2a1b46e24'), ('public.save_school_event(uuid,uuid,text,text,text,text,date,time,uuid[])', 'v', 'pg_catalog.jsonb', True, True, '2483bfb4651ae1ca8a277f1deb8f175719372a9840b9d22fae3d2029f8df3e8c'), ('public.cancel_school_event(uuid,uuid,text)', 'v', 'pg_catalog.jsonb', True, True, '6f0924d4cf8945591d76d7cab369c23859b44fd0d8dec2047560439a6b6b19a2'))
B14_SCHEMA_OK = {name:True for name in ('b14_school_tables_protected', 'b14_school_keys', 'b14_school_functions_restricted', 'b14_school_triggers', 'b14_school_indexes', 'b14_school_columns', 'b14_school_checks')}

def b14_schema_query():
    return f""",
      not exists (
        select 1 from (values ('public.school_events'),('public.school_event_participants')) expected(rel)
        left join pg_catalog.pg_class c on c.oid=pg_catalog.to_regclass(expected.rel)
        where c.oid is null or not c.relrowsecurity or c.relkind<>'r'
          or pg_catalog.pg_get_userbyid(c.relowner)<>'postgres'
          or pg_catalog.has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or pg_catalog.has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or pg_catalog.has_table_privilege('supabase_auth_admin',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or exists(select 1 from pg_catalog.pg_policy p where p.polrelid=c.oid)
          or exists(select 1 from pg_catalog.pg_attribute a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped
            and (pg_catalog.has_column_privilege('anon',c.oid,a.attnum,'SELECT,INSERT,UPDATE,REFERENCES')
              or pg_catalog.has_column_privilege('authenticated',c.oid,a.attnum,'SELECT,INSERT,UPDATE,REFERENCES')
              or pg_catalog.has_column_privilege('supabase_auth_admin',c.oid,a.attnum,'SELECT,INSERT,UPDATE,REFERENCES')
              or exists(select 1 from pg_catalog.aclexplode(a.attacl) acl where acl.grantee=0)))
          or exists(select 1 from pg_catalog.aclexplode(coalesce(c.relacl,pg_catalog.acldefault('r',c.relowner))) acl where acl.grantee=0)
      ) as b14_school_tables_protected,
      not exists (
        select 1 from (values {sql_rows(B14_KEYS)}) expected(rel,kind,cols,ref,refcols)
        where not exists (
          select 1 from pg_catalog.pg_constraint c where c.conrelid=pg_catalog.to_regclass(expected.rel)
            and c.contype::text=expected.kind and c.convalidated and not c.condeferrable
            and array(select a.attname::text from unnest(c.conkey) with ordinality k(n,ord)
                      join pg_catalog.pg_attribute a on a.attrelid=c.conrelid and a.attnum=k.n order by k.ord)=expected.cols
            and (expected.kind<>'f' or (c.confrelid=pg_catalog.to_regclass(nullif(expected.ref,''))
              and c.confdeltype='a' and c.confupdtype='a'
              and array(select a.attname::text from unnest(c.confkey) with ordinality k(n,ord)
                        join pg_catalog.pg_attribute a on a.attrelid=c.confrelid and a.attnum=k.n order by k.ord)=expected.refcols))
        )
      ) as b14_school_keys,
      not exists (
        select 1 from (values {sql_rows(B14_RPC_CONTRACT)}) expected(signature,volatility,return_type,definer,authenticated,source_sha)
        left join pg_catalog.pg_proc p on p.oid=pg_catalog.to_regprocedure(expected.signature)
        where p.oid is null or p.prosecdef is distinct from expected.definer
          or p.provolatile::text is distinct from expected.volatility
          or pg_catalog.pg_get_userbyid(p.proowner) is distinct from 'postgres'
          or p.prorettype is distinct from pg_catalog.to_regtype(expected.return_type)
          or p.pronargdefaults is distinct from case when expected.signature like 'public.list_school_events(%' then 3 else 0 end
          or (expected.signature like 'public.list_school_events(%' and regexp_replace(pg_catalog.pg_get_expr(p.proargdefaults,0),'[[:space:]]','','g') is distinct from '100,NULL::date,NULL::uuid')
          or p.proconfig is distinct from array['search_path=""']::text[]
          or pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE') is distinct from expected.authenticated
          or pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE')
          or pg_catalog.has_function_privilege('supabase_auth_admin',p.oid,'EXECUTE')
          or exists(select 1 from pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) a
                    where a.grantee=0 and a.privilege_type='EXECUTE')
          or pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p.prosrc,'UTF8')),'hex') is distinct from expected.source_sha
      ) as b14_school_functions_restricted,
      not exists (
        select 1 from (values
          ('public.school_events','guard_school_event_update','private.guard_school_event_update()',27,false),
          ('public.school_event_participants','guard_school_event_participant_change','private.guard_school_event_participant_change()',31,false),
          ('public.school_events','school_event_requires_participants','private.check_school_event_participants()',21,true),
          ('public.school_event_participants','school_event_participants_consistency','private.check_school_event_participants()',29,true)
        ) expected(rel,name,signature,kind,deferred)
        where not exists(select 1 from pg_catalog.pg_trigger t
          where t.tgrelid=pg_catalog.to_regclass(expected.rel) and t.tgname=expected.name
            and t.tgfoid=pg_catalog.to_regprocedure(expected.signature)
            and t.tgtype=expected.kind and t.tgenabled='O' and not t.tgisinternal
            and t.tgdeferrable=expected.deferred and t.tginitdeferred=expected.deferred
            and (t.tgconstraint<>0)=expected.deferred
            and t.tgqual is null and t.tgnargs=0 and cardinality(t.tgattr::smallint[])=0)
      ) as b14_school_triggers,
      not exists (
        select 1 from (values
          ('public.school_events','school_events_family_date',array['family_id','event_date','id']::text[],'(cancelled_atISNULL)'),
          ('public.school_event_participants','school_event_participants_child',array['child_profile_id','school_event_id']::text[],'')
        ) expected(rel,name,cols,predicate)
        where not exists(select 1 from pg_catalog.pg_index i join pg_catalog.pg_class c on c.oid=i.indexrelid
          join pg_catalog.pg_am am on am.oid=c.relam
          where i.indrelid=pg_catalog.to_regclass(expected.rel) and c.relname=expected.name
            and i.indisvalid and i.indisready and i.indislive and not i.indisunique and am.amname='btree'
            and i.indnkeyatts=cardinality(expected.cols) and i.indnatts=cardinality(expected.cols)
            and i.indoption::text=case cardinality(expected.cols) when 3 then '0 0 0' else '0 0' end
            and array(select replace(pg_catalog.pg_get_indexdef(i.indexrelid,n,true),'"','') from generate_series(1,cardinality(expected.cols)) n)=expected.cols
            and regexp_replace(coalesce(pg_catalog.pg_get_expr(i.indpred,i.indrelid,false),''),'[[:space:]]','','g')=expected.predicate)
      ) as b14_school_indexes,
      not exists (
        select 1 from (values {sql_rows(B14_COLUMNS)}) expected(rel,col,typ,not_null,default_expr)
        left join pg_catalog.pg_attribute a on a.attrelid=pg_catalog.to_regclass(expected.rel)
          and a.attname=expected.col and a.attnum>0 and not a.attisdropped
        left join pg_catalog.pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
        where a.attnum is null or a.atttypid is distinct from pg_catalog.to_regtype(expected.typ)
          or a.attnotnull is distinct from expected.not_null
          or pg_catalog.pg_get_expr(d.adbin,d.adrelid,true) is distinct from expected.default_expr
          or a.attgenerated is distinct from case when expected.rel='public.school_event_participants' and expected.col='child_kind' then 's'::"char" else ''::"char" end
      ) and (select count(*) from pg_catalog.pg_attribute a where a.attrelid in (pg_catalog.to_regclass('public.school_events'),pg_catalog.to_regclass('public.school_event_participants')) and a.attnum>0 and not a.attisdropped)=16 as b14_school_columns,
      not exists (
        select 1 from (values {sql_rows(B14_CHECKS)}) expected(rel,predicate)
        where not exists(select 1 from pg_catalog.pg_constraint c where c.conrelid=pg_catalog.to_regclass(expected.rel)
          and c.contype='c' and c.convalidated
          and regexp_replace(pg_catalog.pg_get_expr(c.conbin,c.conrelid,false),'[[:space:]]','','g')=expected.predicate)
      ) as b14_school_checks"""


def schema_query(versions):
    tier=schema_tier(versions)
    base = f"""select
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
    return (base + (b09_schema_query() if tier in ("B09","B10","B05_DEMO","CRON","B11","B14") else "")
            + (b10_schema_query(tier in ("B11","B14")) if tier in ("B10","B05_DEMO","CRON","B11","B14") else "")
            + (b05_demo_schema_query() if tier in ("B05_DEMO","CRON","B11","B14") else "")
            + (cron_schema_query() if tier in ("CRON","B11","B14") else "")
            + (b11_schema_query() if tier in ("B11","B14") else "")
            + (b14_schema_query() if tier=="B14" else ""))


SCHEMA_OK = {"public_tables_protected": True, "private_tables_protected": True,
             "authenticated_rpcs_present": True, "service_rpcs_restricted": True, "readiness_rpc_safe": True,
             "demo_auth_hook_restricted": True, "demo_identity_kind_restricted": True,
             "demo_auth_policy_restricted": True, "demo_existing_anonymous_marked": True}
B09_SCHEMA_OK = {name: True for name in (
    "b09_rpc_tables_protected",
    "b09_private_tables_protected",
    "b09_authenticated_rpcs_restricted",
    "b09_private_rpcs_restricted",
    "b09_columns_present",
    "b09_keys_present",
    "b09_constraints_present",
    "b09_indexes_present",
)}

B10_SCHEMA_OK = {name: True for name in (
    "b10_tables_protected",
    "b10_policies_scoped",
    "b10_authenticated_rpcs_restricted",
    "b10_private_rpcs_restricted",
    "b10_columns_present",
    "b10_keys_present",
    "b10_constraints_present",
    "b10_indexes_present",
    "b10_triggers_present",
)}

B05_DEMO_SCHEMA_OK = {name: True for name in (
    "b05_demo_invite_accounts_protected",
    "b05_demo_invite_enrollments_valid",
    "b05_demo_invite_issue_contract",
    "b05_demo_invite_audit_index",
)}


CRON_SCHEMA_OK = {name: True for name in (
    "cron_state_protected",
    "cron_functions_restricted",
    "cron_state_shape",
    "cron_policy_exact",
)}

def expected_schema(versions):
    tier=schema_tier(versions)
    return {**SCHEMA_OK, **(B09_SCHEMA_OK if tier in ("B09","B10","B05_DEMO","CRON","B11","B14") else {}),
            **(B10_SCHEMA_OK if tier in ("B10","B05_DEMO","CRON","B11","B14") else {}),
            **(B05_DEMO_SCHEMA_OK if tier in ("B05_DEMO","CRON","B11","B14") else {}),
            **(CRON_SCHEMA_OK if tier in ("CRON","B11","B14") else {}),
            **(B11_SCHEMA_OK if tier in ("B11","B14") else {}),
            **(B14_SCHEMA_OK if tier=="B14" else {})}



def verify_schema(token, versions):
    expected=expected_schema(versions)
    payload = management(token, "/database/query", 201, {"query": schema_query(versions), "read_only": True})
    require(isinstance(payload, list) and len(payload) == 1 and isinstance(payload[0], dict)
            and set(payload[0]) == set(expected) and all(v is True for v in payload[0].values()),
            "Read-only remote schema/privilege validation failed; do not deploy.")
    print("Expected B04-B08 tables, RLS, grants, restricted RPCs, readiness signature and restricted demo Auth hook verified.")
    if schema_tier(versions) in ("B09","B10","B05_DEMO","CRON","B11","B14"):
        print("B09 RPC-only tables, private overlap tables, scoped RPCs, columns, keys, constraints and indexes verified.")
    if schema_tier(versions) in ("B10","B05_DEMO","CRON","B11","B14"):
        print("B10 wallet, immutable credit and attempt provenance tables, scoped policies, RPCs, physical constraints, indexes and triggers verified.")
    if schema_tier(versions) in ("B05_DEMO","CRON","B11","B14"):
        print("B05 restricted demo invitation enrollment, exact issue contract and attempt-window index verified.")
    if schema_tier(versions) in ("CRON","B11","B14"):
        print("Private prospective task-generation scheduler schema verified; Cron activation remains separate.")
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
    schema_tier(versions)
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
    verify_schema(token, versions)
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
    schema_tier(versions)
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
    versions = list(B04_VERSIONS)
    names = [versions[-1]+"_probe.sql"]
    target = {"kind":"linked", "project_ref":PROJECT, "environment":"production"}
    result = {"target": target, "dryRun":False, "upToDate":False, "migrations":names, "seeds":[], "roles":[]}
    listed = {"target":target,"migrations":[{"local":v,"remote":v} for v in versions]}
    assert expected_suffix("none", versions) == []
    assert expected_suffix(versions[-1], versions) == versions[-1:]
    for bad in ("", versions[0], versions[-1]+","+versions[0], versions[-1]+"\n"):
        rejects(expected_suffix,bad,versions)
    verify_applied(result,names)
    for k,bad in (("dryRun",True),("seeds",["seed.sql"]),("roles",["role.sql"]),("migrations",[]),("target",{"kind":"local"})):
        rejects(verify_applied,{**result,k:bad},names)
    assert default_publishable_key([{"name":"default","type":"publishable","api_key":"sb_publishable_fixture"}]) == "sb_publishable_fixture"
    rejects(default_publishable_key,[{"name":"default","type":"secret","api_key":"sb_secret_fixture"}])
    with patch.object(pre,"cli",side_effect=[result,listed]) as cli, patch(__name__+".verify_schema") as schema, patch(__name__+".verify_readiness") as ready:
        apply_after_verified("fixture",versions,versions[-1:],Path("."),{},versions[-1:],names,"fixture-key")
        assert cli.call_count == 2 and cli.call_args_list[0].args[0] == ["db","push","--remote","--skip-vault","--yes","--output-format","json"]
        schema.assert_called_once_with("fixture",versions);ready.assert_called_once_with("fixture-key")
    with patch.object(pre,"cli") as cli:
        rejects(apply_after_verified,"fixture",versions,[],Path("."),{},versions[-1:],names,"fixture-key")
        cli.assert_not_called()
    with patch.object(pre,"cli",side_effect=pre.PreflightError("fixture failure")) as cli, patch(__name__+".verify_schema") as schema:
        rejects(apply_after_verified,"fixture",versions,versions[-1:],Path("."),{},versions[-1:],names,"fixture-key")
        assert cli.call_count == 1;schema.assert_not_called()
    with patch.object(pre,"cli",return_value=listed) as cli, patch(__name__+".verify_schema"), patch(__name__+".verify_readiness"):
        apply_after_verified("fixture",versions,[],Path("."),{},[],[],"fixture-key")
        assert cli.call_count == 1 and cli.call_args.args[0][0:2] == ["migration","list"]
    inventory = {"enrolled_confirmed_adults":1,"unenrolled_confirmed_adults":0,"converted_anonymous":0}
    with patch(__name__+".management",side_effect=[[SCHEMA_OK],[inventory]]) as api:
        verify_schema("fixture",versions)
        assert api.call_count == 2 and all(c.args[3]["read_only"] is True for c in api.call_args_list)
    for malformed in ([], [{"enrolled_confirmed_adults":1}], [{**inventory,"converted_anonymous":True}],
                      [{**inventory,"converted_anonymous":-1}]):
        with patch(__name__+".management",side_effect=[[SCHEMA_OK],malformed]):
            rejects(verify_schema,"fixture",versions)
    for name in SCHEMA_OK:
        with patch(__name__+".management",return_value=[{**SCHEMA_OK,name:False}]):
            rejects(verify_schema,"fixture",versions)
    assert schema_tier(versions)=="B04" and schema_tier(list(B09_VERSIONS))=="B09" and schema_tier(B10_VERSIONS)=="B10"
    assert schema_tier(B05_DEMO_VERSIONS)=="B05_DEMO" and schema_tier(CRON_VERSIONS)=="CRON"
    assert not any(name in schema_query(B05_DEMO_VERSIONS) for name in CRON_SCHEMA_OK)
    assert all(name in schema_query(CRON_VERSIONS) for name in (*B09_SCHEMA_OK,*B10_SCHEMA_OK,*B05_DEMO_SCHEMA_OK,*CRON_SCHEMA_OK))
    assert not any(name in schema_query(B10_VERSIONS) for name in B05_DEMO_SCHEMA_OK)
    assert all(name in schema_query(B05_DEMO_VERSIONS) for name in (*B09_SCHEMA_OK,*B10_SCHEMA_OK,*B05_DEMO_SCHEMA_OK))
    assert not any(name in schema_query(B09_VERSIONS) for name in B10_SCHEMA_OK)
    assert all(name in schema_query(B10_VERSIONS) for name in (*B09_SCHEMA_OK,*B10_SCHEMA_OK))
    assert not any(name in schema_query(versions) for name in B09_SCHEMA_OK)
    assert all(name in schema_query(B09_VERSIONS) for name in B09_SCHEMA_OK)
    # Foundation runs this self-test with its pinned pglast; the separate
    # hosted apply job also runs it without needing a parser installation.
    try:
        from pglast import parse_sql
    except ModuleNotFoundError:
        pass
    else:
        assert all(len(parse_sql(schema_query(v)))==1 for v in (B04_VERSIONS,B09_VERSIONS,B10_VERSIONS,B05_DEMO_VERSIONS,CRON_VERSIONS,B11_VERSIONS,B14_VERSIONS))
        print("All seven exact generated schema verifier queries parsed.")
    for bad in ([], versions[:-1], list(reversed(versions)), versions+["20261228210000"], list(B09_VERSIONS)+["20261228210000"], list(B10_VERSIONS[:-1]), list(B10_VERSIONS)+["20261228214000"], list(B05_DEMO_VERSIONS)+["20261228215000"], list(CRON_VERSIONS)+["20261228216000"], list(B11_VERSIONS)+["20261228216000"]):
        rejects(schema_tier,bad)
        with patch(__name__+".management") as api:
            rejects(verify_schema,"fixture",bad)
            api.assert_not_called()
    with patch.object(pre,"cli") as cli:
        rejects(apply_after_verified,"fixture",versions+["20261228210000"],[],Path("."),{},[],[],"fixture-key")
        cli.assert_not_called()
    b09_expected=expected_schema(B09_VERSIONS)
    with patch(__name__+".management",side_effect=[[b09_expected],[inventory]]) as api:
        verify_schema("fixture",B09_VERSIONS)
        assert api.call_count==2 and all(c.args[3]["read_only"] is True for c in api.call_args_list)
    for name in B09_SCHEMA_OK:
        with patch(__name__+".management",return_value=[{**b09_expected,name:False}]):
            rejects(verify_schema,"fixture",B09_VERSIONS)
        with patch(__name__+".management",return_value=[{k:v for k,v in b09_expected.items() if k!=name}]):
            rejects(verify_schema,"fixture",B09_VERSIONS)
    with patch(__name__+".management",return_value=[b09_expected]):
        rejects(verify_schema,"fixture",versions)
    with patch(__name__+".management",return_value=[SCHEMA_OK]):
        rejects(verify_schema,"fixture",B09_VERSIONS)
    b10_expected=expected_schema(B10_VERSIONS)
    with patch(__name__+".management",side_effect=[[b10_expected],[inventory]]) as api:
        verify_schema("fixture",B10_VERSIONS)
        assert api.call_count==2 and all(c.args[3]["read_only"] is True for c in api.call_args_list)
    for name in B10_SCHEMA_OK:
        with patch(__name__+".management",return_value=[{**b10_expected,name:False}]):
            rejects(verify_schema,"fixture",B10_VERSIONS)
        with patch(__name__+".management",return_value=[{k:v for k,v in b10_expected.items() if k!=name}]):
            rejects(verify_schema,"fixture",B10_VERSIONS)
    with patch(__name__+".management",return_value=[b10_expected]):
        rejects(verify_schema,"fixture",B09_VERSIONS)
    with patch(__name__+".management",return_value=[b09_expected]):
        rejects(verify_schema,"fixture",B10_VERSIONS)
    b05_demo_expected=expected_schema(B05_DEMO_VERSIONS)
    with patch(__name__+".management",side_effect=[[b05_demo_expected],[inventory]]) as api:
        verify_schema("fixture",B05_DEMO_VERSIONS)
        assert api.call_count==2 and all(c.args[3]["read_only"] is True for c in api.call_args_list)
    for name in B05_DEMO_SCHEMA_OK:
        with patch(__name__+".management",return_value=[{**b05_demo_expected,name:False}]):
            rejects(verify_schema,"fixture",B05_DEMO_VERSIONS)
        with patch(__name__+".management",return_value=[{k:v for k,v in b05_demo_expected.items() if k!=name}]):
            rejects(verify_schema,"fixture",B05_DEMO_VERSIONS)
    with patch(__name__+".management",return_value=[b10_expected]):
        rejects(verify_schema,"fixture",B05_DEMO_VERSIONS)
    with patch(__name__+".management",return_value=[b05_demo_expected]):
        rejects(verify_schema,"fixture",B10_VERSIONS)
    assert expected_suffix(B05_DEMO_VERSION,list(B05_DEMO_VERSIONS))==[B05_DEMO_VERSION]
    assert expected_suffix(",".join(B10_SUFFIX),list(B10_VERSIONS))==list(B10_SUFFIX)
    cron_expected=expected_schema(CRON_VERSIONS)
    with patch(__name__+".management",side_effect=[[cron_expected],[inventory]]) as api:
        verify_schema("fixture",CRON_VERSIONS)
        assert api.call_count==2 and all(c.args[3]["read_only"] is True for c in api.call_args_list)
    for name in CRON_SCHEMA_OK:
        with patch(__name__+".management",return_value=[{**cron_expected,name:False}]):
            rejects(verify_schema,"fixture",CRON_VERSIONS)
        with patch(__name__+".management",return_value=[{k:v for k,v in cron_expected.items() if k!=name}]):
            rejects(verify_schema,"fixture",CRON_VERSIONS)
    with patch(__name__+".management",return_value=[cron_expected]):
        rejects(verify_schema,"fixture",B05_DEMO_VERSIONS)
    with patch(__name__+".management",return_value=[b05_demo_expected]):
        rejects(verify_schema,"fixture",CRON_VERSIONS)
    assert schema_tier(B11_VERSIONS)=="B11"
    assert all(name in schema_query(B11_VERSIONS) for name in (*B09_SCHEMA_OK,*B10_SCHEMA_OK,*B05_DEMO_SCHEMA_OK,*CRON_SCHEMA_OK,*B11_SCHEMA_OK))
    assert not any(name in schema_query(CRON_VERSIONS) for name in B11_SCHEMA_OK)
    b11_expected=expected_schema(B11_VERSIONS)
    with patch(__name__+".management",side_effect=[[b11_expected],[inventory]]) as api:
        verify_schema("fixture",B11_VERSIONS)
        assert api.call_count==2
    for name in B11_SCHEMA_OK:
        with patch(__name__+".management",return_value=[{**b11_expected,name:False}]):
            rejects(verify_schema,"fixture",B11_VERSIONS)
        with patch(__name__+".management",return_value=[{k:v for k,v in b11_expected.items() if k!=name}]):
            rejects(verify_schema,"fixture",B11_VERSIONS)
    assert schema_tier(B14_VERSIONS)=="B14"
    assert all(name in schema_query(B14_VERSIONS) for name in B14_SCHEMA_OK)
    assert not any(name in schema_query(B11_VERSIONS) for name in B14_SCHEMA_OK)
    b14_expected=expected_schema(B14_VERSIONS)
    with patch(__name__+".management",side_effect=[[b14_expected],[inventory]]) as api:
        verify_schema("fixture",B14_VERSIONS)
        assert api.call_count==2
    for name in B14_SCHEMA_OK:
        with patch(__name__+".management",return_value=[{**b14_expected,name:False}]):
            rejects(verify_schema,"fixture",B14_VERSIONS)
        with patch(__name__+".management",return_value=[{k:v for k,v in b14_expected.items() if k!=name}]):
            rejects(verify_schema,"fixture",B14_VERSIONS)
    assert expected_suffix(B14_VERSION,list(B14_VERSIONS))==[B14_VERSION]
    assert expected_suffix(B11_VERSION,list(B11_VERSIONS))==[B11_VERSION]
    assert expected_suffix(CRON_VERSION,list(CRON_VERSIONS))==[CRON_VERSION]
    # Exercise the actual shared dry-run routine and callback ordering offline,
    # including malformed plan refusal before any apply callback can execute.
    with TemporaryDirectory() as source_dir:
        source_files = [Path(source_dir)/(v+"_probe.sql") for v in versions]
        for file in source_files:
            file.write_text("select 1;",encoding="utf-8")
        dry_plan = {**result,"dryRun":True}
        partial = {"target":target,"migrations":[{"local":v,"remote":v if v!=versions[-1] else ""} for v in versions]}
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
                assert pending==versions[-1:] and files==names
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
