#!/usr/bin/env python3
"""Real cross-session demo invitation reservation races, disposable local CI only."""
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
import json
import os
from pathlib import Path
import subprocess
import uuid

COMMAND = ["docker", "exec", "-i", "supabase_db_crescedia-local", "psql", "-X",
           "-qAt", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1"]


def require(condition, reason):
    if not condition:
        raise RuntimeError(reason)


def sql(statement):
    result = subprocess.run(COMMAND, input=statement, text=True, capture_output=True, timeout=20)
    require(result.returncode == 0, "Disposable invitation SQL failed (details withheld)")
    return result.stdout.strip()


def checked_uuid(value):
    return str(uuid.UUID(str(value)))


def fixture_address(suffix, kind, number):
    require(kind in ("actor", "recipient") and isinstance(number, int) and 0 <= number <= 20,
            "Invalid synthetic account label")
    return f"b05-demo-race-{suffix}-{kind}-{number}@example.com"


def issue(actor, family, recipient):
    actor, family = checked_uuid(actor), checked_uuid(family)
    require(recipient.startswith("b05-demo-race-") and recipient.endswith("@example.com")
            and all(ch.isalnum() or ch in "-@." for ch in recipient), "Unexpected fixture recipient")
    # Only the synthetic success/error envelope escapes psql, never the token
    # or delivery-attempt UUID returned inside a successful service RPC.
    query = f"""begin; set local role service_role;
    with outcome as materialized (
      select public.issue_guardian_invitation('{actor}'::uuid,'{family}'::uuid,'{recipient}',null) as body
    )
    select jsonb_build_object('ok', body->>'ok', 'error', body->>'error')::text from outcome;
    commit;"""
    outcome = json.loads(sql(query))
    require(set(outcome) == {"ok", "error"}, "Unexpected invitation result shape")
    return outcome


def main():
    require(os.environ.get("CI") == "1" or os.environ.get("CRESCEDIA_B05_LOCAL_FIXTURE") == "1",
            "CI or explicit local fixture mode required")
    require(not any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN", "SUPABASE_DB_URL"))
            and not Path("supabase/.temp/project-ref").exists()
            and not Path("supabase/.temp/pooler-url").exists(), "Remote credentials/link forbidden")
    status = json.loads(subprocess.check_output(["supabase", "status", "-o", "json"],
                                                text=True, stderr=subprocess.DEVNULL, timeout=20))
    require((status.get("API_URL") or status.get("api_url")) in
            ("http://127.0.0.1:54321", "http://localhost:54321"), "Unexpected local project")
    require(sql("select not restricted from private.demo_auth_policy where singleton;") == "t",
            "Disposable seed policy mismatch")
    require(sql("select count(*) from private.family_invitation_audit where action in ('issued','resent');") == "0",
            "Invitation race requires fresh local integration stack before other invitation cases")
    suffix = uuid.uuid4().hex
    actors = [checked_uuid(uuid.uuid4()) for _ in range(4)]
    recipient_ids = [checked_uuid(uuid.uuid4()) for _ in range(14)]
    recipients = [fixture_address(suffix, "recipient", n) for n in range(14)]
    records = list(zip(actors, [fixture_address(suffix, "actor", n) for n in range(4)])) + list(zip(recipient_ids, recipients))
    account_rows = ",".join(f"('{uid}'::uuid,'{email}',now(),false,'authenticated','authenticated',now(),now())"
                            for uid, email in records)
    origin_rows = ",".join(f"('{uid}'::uuid,'guardian')" for uid, _ in records)
    enrolled_rows = ",".join(f"('{uid}'::uuid)" for uid, _ in records)
    setup = f"""begin;
    insert into auth.users(id,email,email_confirmed_at,is_anonymous,aud,role,created_at,updated_at) values {account_rows};
    insert into private.demo_auth_origins(auth_user_id,origin) values {origin_rows};
    insert into private.demo_invitation_accounts(auth_user_id) values {enrolled_rows};
    """
    for n, actor in enumerate(actors):
        label = f"B05 demo race {suffix} {n}"
        setup += f"""do $fixture$ begin
          perform set_config('request.jwt.claim.sub','{actor}',true);
          if public.create_family('{label}','Synthetic guardian','UTC')->>'ok' is distinct from 'true'
          then raise exception 'Synthetic family setup failed'; end if;
          end $fixture$;
        """
    setup += f"""select json_agg(id::text order by name)::text from public.families
      where name like 'B05 demo race {suffix} %'; commit;"""
    family_ids = [checked_uuid(value) for value in json.loads(sql(setup))]
    require(len(family_ids) == len(actors) and len(set(family_ids)) == len(actors), "Synthetic family inventory mismatch")

    def expect_success(actor_number, recipient_number):
        require(issue(actors[actor_number], family_ids[actor_number], recipients[recipient_number])
                == {"ok": "true", "error": None}, "Expected local attempt reservation")

    def race(pairs):
        barrier = Barrier(2)
        def contend(pair):
            actor_number, recipient_number = pair
            barrier.wait(timeout=5)
            return actor_number, issue(actors[actor_number], family_ids[actor_number], recipients[recipient_number])
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(contend, pairs))
        require(sum(value == {"ok": "true", "error": None} for _, value in results) == 1
                and sum(value == {"ok": "false", "error": "rate_limited"} for _, value in results) == 1,
                "Concurrent last-slot reservation not atomic")
        return next(actor for actor, value in results if value["error"] == "rate_limited")

    count_sql = """select count(*) from private.family_invitation_audit
      where action in ('issued','resent') and created_at>clock_timestamp()-interval '24 hours';"""
    try:
        sql("update private.demo_auth_policy set restricted=true where singleton;")
        expect_success(0, 0)
        loser = race([(1, 0), (2, 0)])
        require(sql(count_sql) == "2", "Recipient race reserved an extra attempt")
        print("B05 real cross-family recipient last-slot race: PASS")
        # Both possible race winners leave a third family slot available for
        # these exact distinct-recipient reservations.
        for pair in [(0, 1), (0, 2), (1, 3), (1, 4), (2, 5), (2, 6), (3, 7)]:
            expect_success(*pair)
        require(sql(count_sql) == "9", "Global race fixture did not reach one remaining slot")
        race([(3, 8), (loser, 9)])
        require(sql(count_sql) == "10", "Global race reserved an extra attempt")
        print("B05 real cross-family global last-slot race: PASS")
        # Move only our disposable audit reservations outside the rolling
        # window. The general one-hour rule is then also expired.
        safe_families = ",".join(f"'{family}'::uuid" for family in family_ids)
        sql(f"""update private.family_invitation_audit set created_at=clock_timestamp()-interval '25 hours'
            where action in ('issued','resent') and family_id in ({safe_families});""")
        require(sql(count_sql) == "0", "Rolling-day expiry did not restore capacity")
        expect_success(0, 10)
        expect_success(0, 11)
        race([(0, 12), (0, 13)])
        require(sql(count_sql) == "3", "Family race reserved an extra attempt")
        print("B05 real same-family last-slot race and rolling-day recovery: PASS")
    finally:
        sql("update private.demo_auth_policy set restricted=false where singleton;")


if __name__ == "__main__":
    main()
