#!/usr/bin/env python3
"""B11 draft: real disposable Auth/PostgREST reward contention. No credentials logged."""
import base64
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import uuid
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

spec=importlib.util.spec_from_file_location("guided_fixture",Path(__file__).with_name("check-guided-task.py"))
guided=importlib.util.module_from_spec(spec)
spec.loader.exec_module(guided)
f=guided.f


def main():
    f.require(not any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN","SUPABASE_DB_URL"))
              and not Path("supabase/.temp/project-ref").exists()
              and not Path("supabase/.temp/pooler-url").exists(),"Remote credentials/link forbidden")
    status=json.loads(subprocess.check_output(["supabase","status","-o","json"],text=True))
    f.require((status.get("API_URL") or status.get("api_url")) in (f.API,"http://localhost:54321"),"Unexpected API target")
    f.KEY=status.get("PUBLISHABLE_KEY") or status.get("ANON_KEY")
    f.require(isinstance(f.KEY,str) and f.KEY and not f.KEY.startswith("sb_secret_"),"Local public key unavailable")
    guardian=f.guardian()
    family,adult=f.create_family(guardian,"B11")
    child=f.create_child(guardian,family,"B11")
    sibling=f.create_child(guardian,family,"B11 sibling")
    def pair(kid):
        device=f.anonymous()
        code=f.ok(guardian,"generate_pairing_code",{"p_child_id":kid})
        f.ok(device,"pair_child_device",{"p_code":code["code"],"p_device_label":"B11 fixture"})
        return device
    device,sibling_device=pair(child),pair(sibling)
    today=f.ok(device,"get_my_day")["localDate"]
    def prepare_credit(title,points):
        draft={"title":title,"description":None,"category":"routine","iconKey":"book","durationMinutes":5,
               "points":points,"confirmationMode":"self","recurrence":"once","startsOn":today,"endsOn":None,
               "weekdays":None,"scheduledTime":None,"dayPeriod":"morning","childIds":[child],
               "steps":[{"instruction":"Preparar","durationMinutes":2}]}
        f.ok(guardian,"save_task_definition",{"p_family_id":family,"p_task_id":None,"p_input":draft})
        occurrence=next(o["id"] for o in f.ok(device,"get_my_day")["occurrences"] if o["title"]==title)
        args={"p_occurrence_id":occurrence}
        detail=f.ok(device,"start_my_task",args)
        f.ok(device,"complete_my_task_step",{**args,"p_step_id":detail["steps"][0]["id"]})
        return args
    def save_reward(title,cost):
        return f.ok(guardian,"save_reward",{"p_family_id":family,"p_reward_id":str(uuid.uuid4()),"p_expected_version":None,
            "p_title":title,"p_description":None,"p_icon_key":"star","p_cost":str(cost)})
    def intent(offer,key=None):
        return {"p_family_id":family,"p_child_id":child,"p_reward_id":offer["id"],
          "p_operation_key":str(key or uuid.uuid4()),"p_expected_version":offer["version"],"p_expected_cost":offer["cost"]}
    def wallet(token=device,kid=child):
        result=f.ok(token,"get_points_wallet",{"p_child_id":kid})
        f.require(result["childId"]==kid,"Wrong child wallet")
        return int(result["balance"])
    def reconcile(expected):
        movements=f.ok(guardian,"get_points_movements",{"p_child_id":child,"p_limit":100})
        f.require(movements["childId"]==child and sum(int(e["amount"]) for e in movements["entries"])==expected
            and wallet()==expected and wallet(guardian,child)==expected,"Signed history/wallet divergence")
        history=f.ok(guardian,"list_reward_redemptions",{"p_family_id":family,"p_child_id":child,"p_limit":100})
        debits=[e for e in movements["entries"] if e["kind"]=="debit"]
        f.require(len(debits)==len(history["redemptions"]) and {e["redemptionId"] for e in debits}=={r["id"] for r in history["redemptions"]},
                  "Debit/redemption count or origin mismatch")
        for r in history["redemptions"]:
            e=next(e for e in debits if e["redemptionId"]==r["id"])
            f.require(e["amount"]==str(-int(r["cost"])) and e["actorId"]==r["actorId"] and e["title"]==r["title"],
                      "Historical debit changed snapshot or actor")
        legacy=f.ok(guardian,"get_points_history",{"p_child_id":child,"p_limit":100})
        f.require(all(int(e["amount"])>0 and "occurrenceId" in e for e in legacy["entries"]),"Legacy credit-only endpoint broken")
        return history["redemptions"]
    first=prepare_credit("B11 initial credit",10)
    f.ok(device,"submit_my_task",first)
    reconcile(10)
    create_args={"p_family_id":family,"p_reward_id":str(uuid.uuid4()),"p_expected_version":None,
                 "p_title":"B11 repeatable reward","p_description":None,"p_icon_key":"star","p_cost":"3"}
    creates=guided.contend(family,[(guardian,"save_reward",create_args)]*2)
    f.require(all(r.get("ok") and r["data"]["id"]==create_args["p_reward_id"] and r["data"]["version"]=="1" for r in creates),
              "Concurrent same UUID creation failed")
    cheap=creates[0]["data"]
    catalog=f.ok(guardian,"list_rewards",{"p_family_id":family,"p_limit":100})
    f.require(sum(r["id"]==cheap["id"] for r in catalog["rewards"])==1,"Creation duplicated")
    f.expect_error(guardian,"save_reward",{**create_args,"p_cost":"4"},"conflict")
    f.require(f.ok(guardian,"save_reward",create_args)["id"]==cheap["id"],"Creation replay changed offer ID")
    # Different family locks guarding a common UUID must not deadlock or leak an offer.
    other_guardian=f.guardian()
    other_family,other_adult=f.create_family(other_guardian,"B11 independent")
    shared_id=str(uuid.uuid4())
    barrier=Barrier(2)
    def create_in_family(token,fam):
        barrier.wait(timeout=10)
        return f.request(f.API+"/rest/v1/rpc/save_reward",
          {**create_args,"p_family_id":fam,"p_reward_id":shared_id,"p_title":"B11 shared UUID collision"},token)
    with ThreadPoolExecutor(max_workers=2) as pool:
        first_create=pool.submit(create_in_family,guardian,family)
        second_create=pool.submit(create_in_family,other_guardian,other_family)
        collided=[first_create.result(timeout=30),second_create.result(timeout=30)]
    f.require(all(code==200 for code,_ in collided),"Cross-family UUID collision transport failed")
    replies=[data for _,data in collided]
    f.require(sum(data.get("ok") is True for data in replies)==1 and
              sum(data=={"ok":False,"error":"conflict"} for data in replies)==1,"Cross-family UUID collision was not atomic")
    catalogs=[f.ok(guardian,"list_rewards",{"p_family_id":family,"p_limit":100}),
              f.ok(other_guardian,"list_rewards",{"p_family_id":other_family,"p_limit":100})]
    f.require(sum(sum(r["id"]==shared_id for r in c["rewards"]) for c in catalogs)==1,"Cross-family collision leaked or duplicated")
    args=intent(cheap)
    f.expect_error(sibling_device,"redeem_reward",args,"forbidden")
    f.expect_error(sibling_device,"list_reward_redemptions",{"p_family_id":family,"p_child_id":child},"forbidden")
    results=guided.contend(family,[(device,"redeem_reward",args)]*2)
    f.require(all(r.get("ok") is True for r in results),"Same-key concurrent redeem failed")
    ids={r["data"]["redemption"]["id"] for r in results}
    f.require(len(ids)==1 and len(reconcile(7))==1,"Same-key requests double charged")
    first_id=next(iter(ids))
    f.expect_error(guardian,"redeem_reward",args,"conflict")
    f.expect_error(device,"redeem_reward",{**args,"p_expected_cost":"4"},"conflict")
    costly=save_reward("B11 competing debit",5)
    a,b=intent(costly),intent(costly)
    results=guided.contend(family,[(device,"redeem_reward",a),(guardian,"redeem_reward",b)])
    f.require(sum(r.get("ok") is True for r in results)==1 and
        sum(r=={"ok":False,"error":"insufficient_points"} for r in results)==1,"Different-key competing spend overdrew balance")
    f.require(len(reconcile(2))==2,"Competing debit count wrong")
    # Real credit and debit share family lock. Either serialization is legal:
    # debit before the credit is refused without writes; an explicit same-key
    # retry after the known refusal may succeed once funds exist.
    second=prepare_credit("B11 credit and debit",5)
    newer=intent(cheap)
    results=guided.contend(family,[(device,"submit_my_task",second),(guardian,"redeem_reward",newer)])
    f.require(results[0].get("ok") and results[0]["data"]["status"]=="completed","Concurrent credit failed")
    if not results[1]["ok"]:
        f.require(results[1]=={"ok":False,"error":"insufficient_points"},"Unstable competing debit denial")
        reconcile(7)
        f.ok(guardian,"redeem_reward",newer)
    f.require(len(reconcile(4))==3,"Concurrent credit/debit not reconciled")
    # A scoped, temporary, disposable-db failpoint after the wallet update and
    # redemption insert proves atomic rollback. Never apply outside local fixture.
    safe_child=str(uuid.UUID(child))
    fail_sql=(f"create function private.b11_fixture_fail_debit() returns trigger language plpgsql set search_path='' as $$ "
        f"begin if new.child_profile_id='{safe_child}'::uuid and new.amount<0 then "
        "raise exception 'synthetic debit rollback' using errcode='23514'; end if; return new; end $$; "
        "create trigger b11_fixture_fail_debit before insert on public.points_history_entries for each row execute function private.b11_fixture_fail_debit();")
    fail_args=intent(cheap)
    subprocess.check_output(guided.COMMAND+["-c",fail_sql],text=True,stderr=subprocess.DEVNULL,timeout=10)
    try:
        code,payload=f.request(f.API+"/rest/v1/rpc/redeem_reward",fail_args,device)
        f.require(code>=400 and isinstance(payload,dict) and payload.get("code")=="23514","Expected scoped SQL failpoint")
        f.require(len(reconcile(4))==3,"Failed debit left balance/redemption/history residue")
    finally:
        subprocess.check_output(guided.COMMAND+["-c","drop trigger b11_fixture_fail_debit on public.points_history_entries; drop function private.b11_fixture_fail_debit();"],
            text=True,stderr=subprocess.DEVNULL,timeout=10)
    f.ok(device,"redeem_reward",fail_args)
    f.require(len(reconcile(1))==4,"Retry after rollback did not charge exactly once")
    fulfill={"p_family_id":family,"p_child_id":child,"p_redemption_id":first_id}
    f.expect_error(device,"fulfill_reward",fulfill,"forbidden")
    done=guided.contend(family,[(guardian,"fulfill_reward",fulfill)]*2)
    f.require(all(r.get("ok") and r["data"]["status"]=="fulfilled" and r["data"]["fulfilledById"]==adult for r in done)
        and done[0]["data"]==done[1]["data"],"Concurrent delivery changed provenance")
    reconcile(1)
    # Post-lock authorization recheck after revocation commits.
    one=save_reward("B11 waiting revocation",1)
    pending=intent(one)
    access=f.ok(guardian,"list_child_devices",{"p_child_id":child})[0]["id"]
    part=guardian.split(".")[1]
    uid=str(uuid.UUID(json.loads(base64.urlsafe_b64decode(part+"="*(-len(part)%4)))["sub"]))
    safe_access=str(uuid.UUID(access))
    sql="set local role authenticated; select set_config('request.jwt.claim.sub','"+uid+"',true); select public.revoke_profile_access('"+safe_access+"'::uuid)"
    results=guided.contend(family,[(device,"redeem_reward",pending)],sql)
    f.require(results==[{"ok":False,"error":"forbidden"}],"Waiting revoked child redeemed")
    f.expect_error(device,"get_points_movements",{},"forbidden")
    f.require(wallet(guardian,child)==1 and wallet(guardian,sibling)==0,"Revocation changed projection")
    f.require(len(f.ok(guardian,"list_reward_redemptions",{"p_family_id":family,"p_child_id":child})["redemptions"])==4,
        "Revocation left a new redemption")
    # ADR-014 explicitly requires different guardians competing for the same wallet.
    # Enroll the second already-authenticated synthetic guardian in this disposable fixture;
    # no provider or invitation email is involved, and the separate-family collision proof above remains intact.
    safe_family,safe_other=str(uuid.UUID(family)),str(uuid.UUID(other_adult))
    subprocess.check_output(guided.COMMAND+["-c","insert into public.family_memberships(family_id,guardian_profile_id) values ('"+safe_family+"'::uuid,'"+safe_other+"'::uuid)"],
      text=True,stderr=subprocess.DEVNULL,timeout=10)
    f.require(wallet(other_guardian,sibling)==0,"Second authorized guardian cannot access sibling wallet")
    today_sibling=f.ok(sibling_device,"get_my_day")["localDate"]
    draft={"title":"B11 two guardians","description":None,"category":"routine","iconKey":"book","durationMinutes":5,
           "points":4,"confirmationMode":"guardian","recurrence":"once","startsOn":today_sibling,"endsOn":None,
           "weekdays":None,"scheduledTime":None,"dayPeriod":"morning","childIds":[sibling],
           "steps":[{"instruction":"Preparar","durationMinutes":2}]}
    f.ok(guardian,"save_task_definition",{"p_family_id":family,"p_task_id":None,"p_input":draft})
    occurrence=next(o["id"] for o in f.ok(sibling_device,"get_my_day")["occurrences"] if o["title"]==draft["title"])
    f.ok(guardian,"complete_for_child",{"p_occurrence_id":occurrence})
    f.require(wallet(guardian,sibling)==4,"Sibling credit missing")
    ga={**intent(cheap),"p_child_id":sibling};gb={**intent(cheap),"p_child_id":sibling}
    results=guided.contend(family,[(guardian,"redeem_reward",ga),(other_guardian,"redeem_reward",gb)])
    f.require(sum(r.get("ok") is True for r in results)==1 and
        sum(r=={"ok":False,"error":"insufficient_points"} for r in results)==1,"Two guardian spends exceeded wallet")
    for result,real_actor in zip(results,[adult,other_adult]):
        if result.get("ok"): f.require(result["data"]["redemption"]["actorId"]==real_actor,"Guardian actor misattributed")
    movements=f.ok(other_guardian,"get_points_movements",{"p_child_id":sibling,"p_limit":100})
    f.require(len(movements["entries"])==2 and sum(int(e["amount"]) for e in movements["entries"])==1 and
        wallet(guardian,sibling)==wallet(other_guardian,sibling)==1,"Concurrent guardians left inconsistent wallet/history")
    print("B11 real same-key, competing spend, two guardians, concurrent credit, rollback, fulfillment, sibling scope and revoke-while-waiting: PASS")

if __name__=="__main__":
    main()
