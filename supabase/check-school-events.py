#!/usr/bin/env python3
"""B14 actual local Auth/PostgREST event scope, idempotency and lock regression."""
import base64
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import uuid
from datetime import date,timedelta

spec=importlib.util.spec_from_file_location("guided_fixture",Path(__file__).with_name("check-guided-task.py"))
guided=importlib.util.module_from_spec(spec)
spec.loader.exec_module(guided)
f=guided.f

def pair(guardian,child,label):
    device=f.anonymous()
    code=f.ok(guardian,"generate_pairing_code",{"p_child_id":child})
    result=f.ok(device,"pair_child_device",{"p_code":code["code"],"p_device_label":label})
    f.require(result["profile"]["id"]==child,"B14 pairing returned wrong child")
    return device

def list_args(family,child,today,**kwargs):
    return {"p_family_id":family,"p_child_id":child,"p_from":today,"p_to":today,**kwargs}

def events(token,args):
    result=f.ok(token,"list_school_events",args)
    f.require(result["familyId"]==args["p_family_id"] and result["childId"]==args["p_child_id"]
              and result["from"]==args["p_from"] and result["to"]==args["p_to"],"B14 list scope mismatch")
    return result["events"]

def draft(family,children,today,title,**kwargs):
    return {"p_family_id":family,"p_event_id":str(uuid.uuid4()),"p_expected_version":None,
            "p_title":title,"p_event_type":"exam","p_description":None,"p_date":today,
            "p_time":None,"p_participant_ids":children,**kwargs}

def main():
    f.require(not any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN","SUPABASE_DB_URL")) and not Path("supabase/.temp/project-ref").exists() and not Path("supabase/.temp/pooler-url").exists(),"Remote credentials/link forbidden")
    status=json.loads(subprocess.check_output(["supabase","status","-o","json"],text=True))
    f.require((status.get("API_URL") or status.get("api_url")) in (f.API,"http://localhost:54321"),"Unexpected API target")
    f.KEY=status.get("PUBLISHABLE_KEY") or status.get("ANON_KEY")
    f.require(isinstance(f.KEY,str) and f.KEY and not f.KEY.startswith("sb_secret_"),"Local public key unavailable")
    guardian=f.guardian()
    family,guardian_id=f.create_family(guardian,"B14")
    a=f.create_child(guardian,family,"B14 A")
    b=f.create_child(guardian,family,"B14 B")
    ca=pair(guardian,a,"B14 fixture A")
    cb=pair(guardian,b,"B14 fixture B")
    outsider=f.guardian()
    other,_=f.create_family(outsider,"B14 unrelated")
    oc=f.create_child(outsider,other,"B14 unrelated")
    today=f.ok(ca,"get_my_day")["localDate"]
    family_args=list_args(family,None,today)
    a_args=list_args(family,a,today)
    b_args=list_args(family,b,today)
    future=(date.fromisoformat(today)+timedelta(days=31)).isoformat()
    f.expect_error(guardian,"list_school_events",{**family_args,"p_to":future},"validation_error")
    f.expect_error(ca,"list_school_events",b_args,"forbidden")
    f.expect_error(outsider,"list_school_events",family_args,"forbidden")
    f.expect_error(guardian,"list_school_events",{**family_args,"p_child_id":oc},"forbidden")
    f.expect_error(guardian,"save_school_event",draft(family,[a,oc],today,"Cross family"),"forbidden")
    f.expect_error(ca,"save_school_event",draft(family,[a,b],today,"Sibling denied"),"forbidden")
    # Actual independent concurrent HTTP calls wait on the held family lock.
    shared=draft(family,[b,a,a],today,"B14 shared",p_time="09:30")
    results=guided.contend(family,[(guardian,"save_school_event",shared)]*2)
    f.require(all(r.get("ok") for r in results) and results[0]==results[1],"Concurrent create replay changed event")
    common=results[0]["data"]
    f.require(common["id"]==shared["p_event_id"] and common["creatorId"]==guardian_id
              and common["creatorKind"]=="guardian" and common["version"]=="1" and common["time"]=="09:30"
              and common["participantIds"]==sorted([a,b]),"Shared event contract")
    own=draft(family,[a],today,"B14 own",p_event_type="assignment")
    child=f.ok(ca,"save_school_event",own)
    f.require(child["creatorId"]==a and child["creatorKind"]=="child" and child["time"] is None,"Child event provenance/time")
    f.require({e["id"] for e in events(guardian,family_args)}=={common["id"],child["id"]},"Family shared event duplicate or hidden")
    f.require({e["id"] for e in events(guardian,b_args)}=={common["id"]},"Guardian sibling filter")
    f.require(all(e["participantIds"]==[a] for e in events(ca,a_args)),"Child leaked sibling participant")
    sibling=events(cb,b_args)
    f.require(len(sibling)==1 and sibling[0]["id"]==common["id"] and sibling[0]["participantIds"]==[b],"Sibling saw private event")
    for table in ("school_events","school_event_participants"):
        code,_=f.request(f.API+"/rest/v1/"+table+"?select=*",token=ca)
        f.require(code in (401,403,404),"Direct table read not forbidden")
    f.expect_error(ca,"save_school_event",{**shared,"p_expected_version":"1","p_participant_ids":[a]},"forbidden")
    f.expect_error(guardian,"save_school_event",{**own,"p_expected_version":"1","p_participant_ids":[b]},"forbidden")
    # Cursor ordering must not depend on presentation time; all rows seen once.
    first=events(guardian,{**family_args,"p_limit":1})
    f.require(len(first)==1,"Expected first page")
    second=events(guardian,{**family_args,"p_limit":1,"p_after_date":first[0]["date"],"p_after_id":first[0]["id"]})
    f.require(len(second)==1 and first[0]["id"]!=second[0]["id"],"Keyset duplicated/skipped event")
    f.require(events(guardian,{**family_args,"p_limit":1,"p_after_date":second[0]["date"],"p_after_id":second[0]["id"]})==[],"Keyset end incorrect")
    # Guardian edits child's record without changing author/participants; one expected-version winner.
    edit={**own,"p_expected_version":"1","p_title":"B14 edited"}
    edits=guided.contend(family,[(guardian,"save_school_event",edit),
                                 (ca,"save_school_event",{**edit,"p_title":"B14 child change"})])
    wins=[r["data"] for r in edits if r.get("ok")]
    f.require(len(wins)==1 and sum(r=={"ok":False,"error":"conflict"} for r in edits)==1,"Version race did not produce exactly one winner")
    f.require(wins[0]["creatorId"]==a and wins[0]["version"]=="2" and wins[0]["participantIds"]==[a],"Child provenance changed after edit")
    f.expect_error(ca,"save_school_event",own,"conflict")
    cancel={"p_family_id":family,"p_event_id":child["id"],"p_expected_version":"2"}
    results=guided.contend(family,[(ca,"cancel_school_event",cancel)]*2)
    f.require(all(r.get("ok") for r in results) and results[0]==results[1]
              and results[0]["data"]["cancelledAt"] is not None and results[0]["data"]["version"]=="3","Cancellation retry changed history")
    f.require({e["id"] for e in events(guardian,family_args)}=={common["id"]},"Cancelled event remained active")
    f.expect_error(ca,"save_school_event",own,"conflict")
    # Same UUID in a separate family cannot disclose or replace the first row.
    f.expect_error(outsider,"save_school_event",{**shared,"p_family_id":other,"p_participant_ids":[oc]},"conflict")
    # Real revocation while blocked on family lock: must recheck authorization.
    access=f.ok(guardian,"list_child_devices",{"p_child_id":a})[0]["id"]
    part=guardian.split(".")[1]
    uid=str(uuid.UUID(json.loads(base64.urlsafe_b64decode(part+"="*(-len(part)%4)))["sub"]))
    aid=str(uuid.UUID(access))
    pending=draft(family,[a],today,"B14 revoked")
    sql="set local role authenticated; select set_config('request.jwt.claim.sub','"+uid+"',true); select public.revoke_profile_access('"+aid+"'::uuid)"
    results=guided.contend(family,[(ca,"save_school_event",pending)],sql)
    f.require(results==[{"ok":False,"error":"forbidden"}],"Revoked child wrote event")
    f.require({e["id"] for e in events(guardian,family_args)}=={common["id"]},"Revoked event persisted")
    f.expect_error(ca,"list_school_events",a_args,"forbidden")
    # The second authorization branch is a guardian membership, not a child device.
    # Reuse the unrelated verified guardian as a synthetic member, without new
    # invitations/email: the B05 suite already proves real admission separately.
    outsider_id=str(uuid.UUID(f.ok(outsider,"access_context")["profile"]["id"]))
    safe_family=str(uuid.UUID(family))
    subprocess.run(guided.COMMAND+["-c",
        "insert into public.family_memberships(family_id,guardian_profile_id) values('"+safe_family+"'::uuid,'"+outsider_id+"'::uuid)"],
        check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=10)
    members=f.ok(guardian,"list_guardian_invites",{"p_family_id":family})["members"]
    membership=str(uuid.UUID(next(m["id"] for m in members if m["profileId"]==outsider_id)))
    before=events(guardian,family_args)
    f.require(before==[common] and events(outsider,family_args)==before,"B14 guardian fixture must be authorized before race")
    # The retained owner revokes the waiting guardian within the very same lock.
    sql="set local role authenticated; select set_config('request.jwt.claim.sub','"+uid+"',true); select public.revoke_guardian_membership('"+safe_family+"'::uuid,'"+membership+"'::uuid)"
    attempted={**shared,"p_expected_version":"1","p_title":"B14 denied guardian edit"}
    results=guided.contend(family,[(outsider,"save_school_event",attempted)],sql)
    f.require(results==[{"ok":False,"error":"forbidden"}],"Revoked guardian wrote event")
    f.require(events(guardian,family_args)==before,"Revoked guardian changed event")
    f.expect_error(outsider,"list_school_events",family_args,"forbidden")
    f.require(events(outsider,list_args(other,None,today))==[],"Revocation incorrectly affected independent family")
    # Agenda events must not become task occurrences or points.
    f.require(f.read(guardian,"task_occurrences","select=id&child_profile_id=in.("+a+","+b+")")==[],"Agenda generated tasks")
    f.require(f.read(guardian,"points_history_entries","select=id&child_profile_id=in.("+a+","+b+")")==[],"Agenda awarded points")
    print("B14 real HTTP scope, immutable author, keyset, concurrent replay/edit/cancel, child and guardian revocation, no points/tasks: PASS")

if __name__=="__main__":
    main()
