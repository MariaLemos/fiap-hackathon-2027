#!/usr/bin/env python3
"""B10 real disposable Auth/PostgREST completion contention; no credentials logged."""
import base64
from datetime import date,timedelta
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import uuid

spec=importlib.util.spec_from_file_location("guided_fixture",Path(__file__).with_name("check-guided-task.py"))
guided=importlib.util.module_from_spec(spec)
spec.loader.exec_module(guided)
f=guided.f

def main():
    f.require(not any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN","SUPABASE_DB_URL")) and not Path("supabase/.temp/project-ref").exists() and not Path("supabase/.temp/pooler-url").exists(),"Remote credentials/link forbidden")
    status=json.loads(subprocess.check_output(["supabase","status","-o","json"],text=True))
    f.require((status.get("API_URL") or status.get("api_url")) in (f.API,"http://localhost:54321"),"Unexpected API target")
    f.KEY=status.get("PUBLISHABLE_KEY") or status.get("ANON_KEY")
    f.require(isinstance(f.KEY,str) and f.KEY and not f.KEY.startswith("sb_secret_"),"Local public key unavailable")
    guardian=f.guardian()
    family,adult=f.create_family(guardian,"B10")
    child=f.create_child(guardian,family,"B10")
    sibling=f.create_child(guardian,family,"B10 sibling")
    def pair(kid):
        device=f.anonymous()
        code=f.ok(guardian,"generate_pairing_code",{"p_child_id":kid})
        f.ok(device,"pair_child_device",{"p_code":code["code"],"p_device_label":"B10 fixture"})
        return device
    device=pair(child)
    sibling_device=pair(sibling)
    today=f.ok(device,"get_my_day")["localDate"]
    def prepare(title,points,mode):
        draft={"title":title,"description":None,"category":"routine","iconKey":"book","durationMinutes":5,"points":points,
               "confirmationMode":mode,"recurrence":"once","startsOn":today,"endsOn":None,"weekdays":None,"scheduledTime":None,
               "dayPeriod":"morning","childIds":[child],"steps":[{"instruction":"Preparar","durationMinutes":2}]}
        f.ok(guardian,"save_task_definition",{"p_family_id":family,"p_task_id":None,"p_input":draft})
        occurrence=next(o["id"] for o in f.ok(device,"get_my_day")["occurrences"] if o["title"]==title)
        args={"p_occurrence_id":occurrence}
        detail=f.ok(device,"start_my_task",args)
        f.ok(device,"complete_my_task_step",{**args,"p_step_id":detail["steps"][0]["id"]})
        return args
    def wallet(token,kid=None):
        args={"p_child_id":kid} if kid is not None else {}
        result=f.ok(token,"get_points_wallet",args)
        f.require(result["childId"]==(kid if kid is not None else child),"Wallet returned wrong child")
        return result["balance"]
    def verify_credit(occurrence,amount,expected_actor=None):
        rows=f.read(guardian,"task_occurrences","select=id,status,points,confirmed_by,started_by,submitted_by&id=eq."+occurrence)
        f.require(len(rows)==1 and rows[0]["status"]=="completed" and rows[0]["points"]==amount,"Completion did not preserve snapshot")
        actor=rows[0]["confirmed_by"]
        f.require(actor in (child,adult) and (expected_actor is None or actor==expected_actor),"Invalid completion actor")
        history=f.read(guardian,"points_history_entries","select=task_occurrence_id,child_profile_id,amount,actor_profile_id&task_occurrence_id=eq."+occurrence)
        f.require(history==[{"task_occurrence_id":occurrence,"child_profile_id":child,"amount":amount,"actor_profile_id":actor}],"Credit duplicate, wrong amount or actor")
        return actor
    f.require(wallet(device)=="0" and wallet(guardian,child)=="0" and wallet(guardian,sibling)=="0","New wallet not zero")
    args=prepare("B10 concurrent child and adult",7,"self")
    f.expect_error(sibling_device,"submit_my_task",args,"forbidden")
    f.expect_error(sibling_device,"get_points_wallet",{"p_child_id":child},"forbidden")
    f.expect_error(sibling_device,"get_points_history",{"p_child_id":child},"forbidden")
    f.require(f.read(sibling_device,"points_history_entries")==[],"Sibling sees private history")
    # Both actual HTTP mutations reached the family lock before release.
    results=guided.contend(family,[(device,"submit_my_task",args),(guardian,"complete_for_child",args)])
    f.require(results[0].get("ok") is True and results[0]["data"]["status"]=="completed","Child completion failed")
    actor=verify_credit(args["p_occurrence_id"],7)
    if actor==adult:
        f.require(results[1].get("ok") is True and results[1]["data"]["status"]=="completed","Adult winning completion must succeed")
    else:
        f.require(results[1]=={"ok":False,"error":"invalid_state"},"Child-winning completion must not record a second adult approval")
    approvals=f.read(guardian,"task_approvals","select=guardian_profile_id,decision&occurrence_id=eq."+args["p_occurrence_id"])
    f.require(approvals==([{"guardian_profile_id":adult,"decision":"approve"}] if actor==adult else []),"Fictitious or duplicate approval")
    f.require(wallet(device)=="7","Race double-credited wallet")
    # Guardian-confirmation path: submission alone does not credit; two
    # independent HTTP approval requests contend and return the same completion.
    required=prepare("B10 concurrent approval",5,"guardian")
    f.require(f.ok(device,"submit_my_task",required)["status"]=="awaiting_approval","Guardian mode failed to await approval")
    f.require(wallet(device)=="7","Unapproved submission credited")
    results=guided.contend(family,[(guardian,"approve_task",required)]*2)
    f.require(all(r.get("ok") and r["data"]["status"]=="completed" for r in results),"Concurrent approval retry failed")
    verify_credit(required["p_occurrence_id"],5,adult)
    approvals=f.read(guardian,"task_approvals","select=guardian_profile_id,decision&occurrence_id=eq."+required["p_occurrence_id"])
    f.require(approvals==[{"guardian_profile_id":adult,"decision":"approve"}],"Duplicate guardian approval")
    f.require(wallet(device)=="12" and wallet(guardian,child)=="12","Credit projection diverged")
    history=f.ok(device,"get_points_history")
    f.require(history["childId"]==child and len(history["entries"])==2 and sum(int(e["amount"]) for e in history["entries"])==12,"History and wallet diverged")
    f.require({e["occurrenceId"] for e in history["entries"]}=={args["p_occurrence_id"],required["p_occurrence_id"]},"Wrong occurrence in wallet history")
    f.require(f.read(sibling_device,"points_history_entries")==[],"Sibling sees another child's committed credits")
    f.expect_error(sibling_device,"get_points_history",{"p_child_id":child},"forbidden")
    # B10.2: transport calls are distinct transactions. A stale/failed item
    # cannot roll back an accepted item. A resumed attempt changes its token,
    # while prior step and submission provenance remain immutable.
    retry=prepare("B10 guarded retry",4,"guardian")
    first=f.ok(device,"submit_my_task",retry)
    first_args={**retry,"p_attempt_id":first["attemptId"]}
    # Test-only rollover: emulate an original prior-day occurrence on the
    # disposable DB, then all return/resume/read actions use real HTTP RPCs.
    past_date=(date.fromisoformat(today)-timedelta(days=1)).isoformat()
    safe_retry=str(uuid.UUID(retry["p_occurrence_id"]))
    subprocess.check_output(guided.COMMAND+["-c","update public.task_occurrences set scheduled_date='"+past_date+"'::date where id='"+safe_retry+"'::uuid"],text=True,stderr=subprocess.DEVNULL,timeout=10)
    def retry_projection(expected_status=None,attempt=None,feedback=None):
        view=f.ok(device,"get_my_day")
        past=[item for item in view["pastRetries"] if item["id"]==safe_retry]
        f.require(not any(item["id"]==safe_retry for item in view["occurrences"]),"Prior-date task duplicated in current day")
        if expected_status is None:
            f.require(past==[],"Non-actionable prior-date task was carried over")
            return
        f.require(len(past)==1 and past[0]["scheduledDate"]==past_date
            and past[0]["status"]==expected_status and past[0]["attemptId"]==attempt
            and past[0]["latestReturn"]["feedback"]==feedback,"Past retry snapshot lost original date, attempt or feedback")
    retry_projection()

    step_before=f.read(guardian,"task_occurrence_steps","select=id,done_at,done_by&occurrence_id=eq."+retry["p_occurrence_id"])
    f.require(f.ok(guardian,"return_task_attempt",{**first_args,"p_feedback":"Revise com calma"})["status"]=="returned","Return failed")
    f.require(wallet(device)=="12","Return credited wallet")
    retry_projection("returned",first["attemptId"],"Revise com calma")
    f.require(f.ok(sibling_device,"get_my_day")["pastRetries"]==[],"Sibling saw another child's prior retry")
    f.expect_error(sibling_device,"resume_my_task_attempt",first_args,"forbidden")
    resumed=f.ok(device,"resume_my_task_attempt",first_args)
    f.require(resumed["attemptNumber"]==2 and resumed["attemptId"]!=first["attemptId"] and resumed["latestReturn"]["feedback"]=="Revise com calma","Resume lost attempt identity or feedback")
    f.require(f.read(guardian,"task_occurrence_steps","select=id,done_at,done_by&occurrence_id=eq."+retry["p_occurrence_id"])==step_before,"Resume overwrote completed step provenance")
    next_args={**retry,"p_attempt_id":resumed["attemptId"]}
    retry_projection("in_progress",resumed["attemptId"],"Revise com calma")
    retry_projection("in_progress",resumed["attemptId"],"Revise com calma") # independent reload
    f.expect_error(device,"submit_my_task",retry,"conflict")
    f.ok(device,"submit_my_task_attempt",next_args)
    retry_projection()
    # Second explicit return, a fresh immutable submission identity and feedback.
    f.require(f.ok(guardian,"return_task_attempt",{**next_args,"p_feedback":"Ajuste mais um detalhe"})["status"]=="returned","Second return failed")
    retry_projection("returned",resumed["attemptId"],"Ajuste mais um detalhe")
    third=f.ok(device,"resume_my_task_attempt",next_args)
    third_args={**retry,"p_attempt_id":third["attemptId"]}
    f.require(third["attemptNumber"]==3 and third["attemptId"] not in (first["attemptId"],resumed["attemptId"])
        and third["latestReturn"]["feedback"]=="Ajuste mais um detalhe","Third attempt/feedback identity lost")
    f.require(f.read(guardian,"task_occurrence_steps","select=id,done_at,done_by&occurrence_id=eq."+retry["p_occurrence_id"])==step_before,"Second resume overwrote step provenance")
    retry_projection("in_progress",third["attemptId"],"Ajuste mais um detalhe")
    f.ok(device,"submit_my_task_attempt",third_args)
    retry_projection()
    f.require(wallet(device)=="12","Return/resume prematurely credited")
    # A batch is independent HTTP transactions: first stale occurrence fails,
    # another valid occurrence succeeds, and retrying stale occurrence at its
    # correct current attempt succeeds independently. Zero points must not
    # produce a movement, but approval provenance still exists.
    other=prepare("B10 independent batch item",0,"guardian")
    other_snapshot=f.ok(device,"submit_my_task",other)
    other_args={**other,"p_attempt_id":other_snapshot["attemptId"]}
    f.expect_error(guardian,"approve_task_attempt",first_args,"conflict")
    f.require(f.ok(guardian,"approve_task_attempt",other_args)["status"]=="completed","Failed item blocked distinct valid occurrence")
    f.require(f.ok(guardian,"approve_task_attempt",other_args)["status"]=="completed","Distinct successful item not idempotent")
    f.require(f.read(guardian,"points_history_entries","select=id&task_occurrence_id=eq."+other["p_occurrence_id"])==[],"Zero-point batch item created credit")
    results=guided.contend(family,[(guardian,"approve_task_attempt",next_args),(guardian,"approve_task_attempt",third_args),(guardian,"approve_task_attempt",third_args)])
    f.require(results[0]=={"ok":False,"error":"conflict"} and all(r.get("ok") and r["data"]["status"]=="completed" for r in results[1:]),"Stale approval interfered with current item or duplicate retry")
    verify_credit(retry["p_occurrence_id"],4,adult)
    retry_projection()
    f.require(f.read(guardian,"task_occurrences","select=scheduled_date&id=eq."+safe_retry)==[{"scheduled_date":past_date}],"Retry changed original historical date")
    submissions=f.read(guardian,"task_attempt_submissions","select=id,attempt_number,submitted_at,submitted_by&occurrence_id=eq."+retry["p_occurrence_id"]+"&order=attempt_number.asc")
    f.require(len(submissions)==3 and [v["id"] for v in submissions]==[first["attemptId"],resumed["attemptId"],third["attemptId"]] and all(v["submitted_by"]==child for v in submissions),"Historical submission identity lost")
    decisions=f.read(guardian,"task_approvals","select=attempt_id,guardian_profile_id,decision,feedback&occurrence_id=eq."+retry["p_occurrence_id"])
    by_attempt={row["attempt_id"]:row for row in decisions}
    f.require(len(decisions)==3 and by_attempt=={
        first["attemptId"]:{"attempt_id":first["attemptId"],"guardian_profile_id":adult,"decision":"return","feedback":"Revise com calma"},
        resumed["attemptId"]:{"attempt_id":resumed["attemptId"],"guardian_profile_id":adult,"decision":"return","feedback":"Ajuste mais um detalhe"},
        third["attemptId"]:{"attempt_id":third["attemptId"],"guardian_profile_id":adult,"decision":"approve","feedback":None}
    },"Return history overwritten or approval provenance lost")
    f.require(f.read(sibling_device,"task_attempt_submissions")==[],"Sibling sees private submission history")
    f.require(wallet(device)=="16","Mixed approval double-credited or failed valid item")
    # Real return/approve contention for the same current submission. Both
    # branches are acceptable; exactly one decision and no fake points.
    race=prepare("B10 return versus approve race",0,"guardian")
    race_snapshot=f.ok(device,"submit_my_task",race)
    race_args={**race,"p_attempt_id":race_snapshot["attemptId"]}
    decisions=guided.contend(family,[(guardian,"approve_task_attempt",race_args),
        (guardian,"return_task_attempt",{**race_args,"p_feedback":"Tente novamente"})])
    f.require(sum(result.get("ok") is True for result in decisions)==1
        and sum(result=={"ok":False,"error":"invalid_state"} for result in decisions)==1,"Approve/return race produced conflicting decisions")
    winner="approve" if decisions[0].get("ok") else "return"
    status="completed" if winner=="approve" else "returned"
    f.require(f.ok(device,"get_my_task",race)["status"]==status,"Winner did not determine authoritative status")
    approvals=f.read(guardian,"task_approvals","select=attempt_id,decision&occurrence_id=eq."+race["p_occurrence_id"])
    f.require(approvals==[{"attempt_id":race_snapshot["attemptId"],"decision":winner}],"Approve/return race recorded duplicate or wrong attempt")
    f.require(wallet(device)=="16" and f.read(guardian,"points_history_entries","select=id&task_occurrence_id=eq."+race["p_occurrence_id"])==[],"Zero-point approval/return race altered wallet")
    # Revocation commits while child submission waits on the same family lock.
    revoked=prepare("B10 waiting revocation",9,"self")
    access=f.ok(guardian,"list_child_devices",{"p_child_id":child})[0]["id"]
    part=guardian.split(".")[1]
    uid=str(uuid.UUID(json.loads(base64.urlsafe_b64decode(part+"="*(-len(part)%4)))["sub"]))
    safe_access=str(uuid.UUID(access))
    sql="set local role authenticated; select set_config('request.jwt.claim.sub','"+uid+"',true); select public.revoke_profile_access('"+safe_access+"'::uuid)"
    results=guided.contend(family,[(device,"submit_my_task",revoked)],sql)
    f.require(results==[{"ok":False,"error":"forbidden"}],"Waiting revoked child completed task")
    f.expect_error(device,"get_points_wallet",{},"forbidden")
    f.expect_error(device,"get_my_day",{},"forbidden")
    f.require(f.read(device,"points_history_entries")==[],"Revoked device sees private history")
    f.require(wallet(guardian,child)=="16" and wallet(guardian,sibling)=="0","Revocation changed balance")
    rows=f.read(guardian,"task_occurrences","select=status,confirmed_at&id=eq."+revoked["p_occurrence_id"])
    f.require(rows==[{"status":"in_progress","confirmed_at":None}],"Revoked submission altered occurrence")
    f.require(f.read(guardian,"points_history_entries","select=id&task_occurrence_id=eq."+revoked["p_occurrence_id"])==[],"Revoked child generated credit")
    print("B10 real child/adult completion, concurrent approval, one credit, wallet/history, sibling isolation, guarded prior-day retry, independent mixed approvals, approve/return race and revoke-while-waiting: PASS")

if __name__=="__main__":
    main()
