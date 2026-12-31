#!/usr/bin/env python3
"""Real local B09 PostgREST choice and guardian preference lock regressions."""
import base64
import concurrent.futures
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import time
import uuid
from datetime import date,timedelta

spec=importlib.util.spec_from_file_location("guided_fixture",Path(__file__).with_name("check-guided-task.py"))
guided=importlib.util.module_from_spec(spec)
spec.loader.exec_module(guided)
f=guided.f
COMMAND=guided.COMMAND

def preference_race(guardian, task_args):
    part=guardian.split(".")[1]
    uid=str(uuid.UUID(json.loads(base64.urlsafe_b64decode(part+"="*(-len(part)%4)))["sub"]))
    holder=subprocess.Popen(COMMAND,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True,bufsize=1)
    def send(sql):
        holder.stdin.write(sql+"\n");holder.stdin.flush()
    def receive():
        line=holder.stdout.readline().strip()
        f.require(bool(line),"B09 preference lock holder exited")
        return line
    executor=concurrent.futures.ThreadPoolExecutor(max_workers=1)
    try:
        send("begin; set local statement_timeout='15s'; select pg_backend_pid(); set local role authenticated; select set_config('request.jwt.claim.sub','"+uid+"',true); select public.set_my_task_overlap_preference(false);")
        pid=int(receive());receive()
        f.require(json.loads(receive())=={"ok":True,"data":{"allowOverlap":False}},"Actual opt-out RPC failed")
        pending=executor.submit(f.rpc,guardian,"save_task_definition",task_args)
        deadline=time.monotonic()+8
        while time.monotonic()<deadline:
            f.require(not pending.done(),"Schedule mutation did not wait for preference")
            waiting=subprocess.check_output(COMMAND+["-c","select count(*) from pg_stat_activity where "+str(pid)+"=any(pg_blocking_pids(pid));"],text=True,stderr=subprocess.DEVNULL,timeout=5).strip()
            if int(waiting)>0:break
            time.sleep(.1)
        else:raise RuntimeError("Schedule request never reached preference lock")
        send("commit; select 'committed';");f.require(receive()=="committed","Opt-out commit failed")
        f.require(pending.result(timeout=20)=={"ok":False,"error":"conflict"},"Schedule ignored committed opt-out")
    finally:
        holder.stdin.close();holder.terminate()
        try:holder.wait(timeout=5)
        except subprocess.TimeoutExpired:holder.kill();holder.wait(timeout=5)
        executor.shutdown(wait=True)

def main():
    f.require(not any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN","SUPABASE_DB_URL")) and not Path("supabase/.temp/project-ref").exists() and not Path("supabase/.temp/pooler-url").exists(),"Remote credentials/link forbidden")
    status=json.loads(subprocess.check_output(["supabase","status","-o","json"],text=True))
    f.require((status.get("API_URL") or status.get("api_url")) in (f.API,"http://localhost:54321"),"Unexpected API target")
    f.KEY=status.get("PUBLISHABLE_KEY") or status.get("ANON_KEY")
    f.require(isinstance(f.KEY,str) and f.KEY and not f.KEY.startswith("sb_secret_"),"Local public key unavailable")
    guardian=f.guardian()
    family,_=f.create_family(guardian,"B09")
    child=f.create_child(guardian,family,"B09")
    device=f.anonymous()
    code=f.ok(guardian,"generate_pairing_code",{"p_child_id":child})
    f.ok(device,"pair_child_device",{"p_code":code["code"],"p_device_label":"B09 fixture"})
    today=date.fromisoformat(f.ok(device,"get_my_day")["localDate"])
    content={"title":"Fixture","description":None,"category":"routine","iconKey":"book","durationMinutes":5,"points":3,"confirmationMode":"self","steps":[{"instruction":"Primeiro","durationMinutes":2}]}
    ids=[]
    for n in range(3):
        result=f.ok(guardian,"save_group_task_template",{"p_family_id":family,"p_task_id":None,"p_input":{**content,"title":"B09 option "+str(n)}})
        ids.append(result["id"])
    draft={"title":"B09 escolha","mode":"choose_one","recurrence":"once","startsOn":str(today),"endsOn":None,"weekdays":None,
           "scheduledTime":None,"dayPeriod":"morning","childIds":[child],"itemTaskIds":ids}
    f.ok(guardian,"save_task_group",{"p_family_id":family,"p_group_id":None,"p_input":draft})
    group=next(g for g in f.ok(device,"get_my_choices")["groups"] if g["title"]=="B09 escolha")
    f.require(all(i["occurrenceId"] is None for i in group["items"]),"Unchosen option materialized")
    calls=[(device,"choose_my_group_item",{"p_group_occurrence_id":group["id"],"p_item_id":i["id"],"p_expected_selected_item_id":None}) for i in group["items"][:2]]
    results=guided.contend(family,calls)
    f.require(sum(x.get("ok") is True for x in results)==1 and sum(x=={"ok":False,"error":"conflict"} for x in results)==1,"Concurrent first choices did not preserve one winner")
    rows=f.read(guardian,"task_occurrences","select=id,status,points,confirmed_at&group_occurrence_id=eq."+group["id"])
    f.require(len(rows)==1 and rows[0]["status"]=="pending" and rows[0]["points"]==3 and rows[0]["confirmed_at"] is None,"Choice created duplicate or completed obligation")
    # A future standalone task reused by a group overlaps only beyond horizon.
    task_input={**content,"title":"B09 shared","childIds":[child],"recurrence":"daily","startsOn":str(today+timedelta(days=40)),
                "endsOn":None,"weekdays":None,"scheduledTime":None,"dayPeriod":"morning"}
    task=f.ok(guardian,"save_task_definition",{"p_family_id":family,"p_task_id":None,"p_input":task_input})
    future={**draft,"title":"B09 future group","recurrence":"daily","startsOn":str(today+timedelta(days=39)),"itemTaskIds":[task["id"],*ids[:2]]}
    f.ok(guardian,"save_task_group",{"p_family_id":family,"p_group_id":None,"p_input":future})
    f.require(f.ok(guardian,"get_my_task_overlap_preference")=={"allowOverlap":True},"Default allow missing")
    preference_race(guardian,{"p_family_id":family,"p_task_id":task["id"],"p_input":{**task_input,"startsOn":str(today+timedelta(days=39))}})
    verified=next(t for t in f.ok(guardian,"list_task_definitions",{"p_family_id":family}) if t["id"]==task["id"])
    f.require(verified["startsOn"]==str(today+timedelta(days=40)),"Denied schedule change persisted")
    print("B09 real concurrent choice and committed opt-out vs schedule expansion: PASS")

if __name__=="__main__":
    main()
