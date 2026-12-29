#!/usr/bin/env python3
"""B08 real local Auth/PostgREST lock regression; never log credentials."""
import concurrent.futures
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import time
import uuid

spec=importlib.util.spec_from_file_location("family_access_fixture",Path(__file__).with_name("check-family-access.py"))
f=importlib.util.module_from_spec(spec)
spec.loader.exec_module(f)
COMMAND=["docker","exec","-i","supabase_db_crescedia-local","psql","-X","-qAt","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1"]

def contend(family, calls, while_locked=None):
    holder=subprocess.Popen(COMMAND,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True,bufsize=1)
    def send(s):
        holder.stdin.write(s+"\n");holder.stdin.flush()
    def receive():
        line=holder.stdout.readline().strip()
        f.require(bool(line),"B08 lock holder exited")
        return line
    executor=concurrent.futures.ThreadPoolExecutor(max_workers=len(calls))
    try:
        safe=str(uuid.UUID(family))
        send("begin; set local statement_timeout='15s'; select pg_backend_pid(); select id from public.families where id='"+safe+"'::uuid for no key update;")
        pid=int(receive()); f.require(receive()==safe,"B08 family lock missing")
        jobs=[executor.submit(f.rpc,*call) for call in calls]
        deadline=time.monotonic()+8
        while time.monotonic()<deadline:
            f.require(not any(j.done() for j in jobs),"B08 mutation bypassed family lock")
            count=subprocess.check_output(COMMAND+["-c","with recursive waiters(pid) as (select "+str(pid)+" union select a.pid from pg_stat_activity a join waiters w on w.pid=any(pg_blocking_pids(a.pid))) select count(*)-1 from waiters;"],text=True,stderr=subprocess.DEVNULL,timeout=5).strip()
            if int(count)>=len(jobs): break
            time.sleep(.1)
        else: raise RuntimeError("B08 actual requests never reached lock wait")
        if while_locked is not None:
            send(while_locked+";")
            receive() # synthetic actor, never logged
            f.require(json.loads(receive()).get("ok"),"Actual child device revocation failed")
        send("commit; select 'committed';")
        f.require(receive()=="committed","B08 lock transaction failed")
        return [job.result(timeout=20) for job in jobs]
    finally:
        holder.stdin.close();holder.terminate()
        try: holder.wait(timeout=5)
        except subprocess.TimeoutExpired: holder.kill();holder.wait(timeout=5)
        executor.shutdown(wait=True)

def main():
    f.require(not any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN","SUPABASE_DB_URL")) and not Path("supabase/.temp/project-ref").exists() and not Path("supabase/.temp/pooler-url").exists(),"Remote credentials/link forbidden")
    status=json.loads(subprocess.check_output(["supabase","status","-o","json"],text=True))
    f.require((status.get("API_URL") or status.get("api_url")) in (f.API,"http://localhost:54321"),"Unexpected API target")
    f.KEY=status.get("PUBLISHABLE_KEY") or status.get("ANON_KEY")
    f.require(isinstance(f.KEY,str) and f.KEY and not f.KEY.startswith("sb_secret_"),"Local public key unavailable")
    a=f.guardian()
    fam,_=f.create_family(a,"B08")
    child=f.create_child(a,fam,"B08")
    c=f.anonymous()
    code=f.ok(a,"generate_pairing_code",{"p_child_id":child})
    f.ok(c,"pair_child_device",{"p_code":code["code"],"p_device_label":"B08 fixture"})
    today=f.ok(c,"get_my_day")["localDate"]
    draft={"title":"Guided B08","description":None,"category":"routine","iconKey":"star","durationMinutes":5,"points":7,"confirmationMode":"self","recurrence":"once","startsOn":today,"endsOn":None,"weekdays":None,"scheduledTime":None,"dayPeriod":"morning","childIds":[child],"steps":[{"instruction":"Primeiro","durationMinutes":2},{"instruction":"Segundo","durationMinutes":None}]}
    task=f.ok(a,"save_task_definition",{"p_family_id":fam,"p_task_id":None,"p_input":draft})
    occurrence=next(o["id"] for o in f.ok(c,"get_my_day")["occurrences"] if o["title"]=="Guided B08")
    p={"p_occurrence_id":occurrence}
    results=contend(fam,[(c,"start_my_task",p)]*2)
    f.require(all(r.get("ok") and r["data"]["status"]=="in_progress" for r in results),"Start contention failed")
    detail=f.ok(c,"get_my_task",p)
    first,second=[s["id"] for s in detail["steps"]]
    f.expect_error(c,"complete_my_task_step",{**p,"p_step_id":second},"invalid_state")
    results=contend(fam,[(c,"complete_my_task_step",{**p,"p_step_id":first})]*2)
    f.require(all(r.get("ok") and r["data"]["steps"][0]["done"] and not r["data"]["steps"][1]["done"] for r in results),"Concurrent step retry failed")
    rows=f.read(a,"task_occurrence_steps","select=id,done_at,done_by&occurrence_id=eq."+occurrence)
    before=next(r for r in rows if r["id"]==first)
    f.ok(c,"complete_my_task_step",{**p,"p_step_id":first})
    f.require(next(r for r in f.read(a,"task_occurrence_steps","select=id,done_at,done_by&occurrence_id=eq."+occurrence) if r["id"]==first)==before and before["done_by"]==child,"Repeated step changed author/timestamp")
    access=f.ok(a,"list_child_devices",{"p_child_id":child})[0]["id"]
    # Real revocation under same family lock. The owner must be the only
    # holder of the synthetic session; derive sub from verified local JWT.
    import base64
    part=a.split(".")[1]
    actor=str(uuid.UUID(json.loads(base64.urlsafe_b64decode(part+"="*(-len(part)%4)))["sub"]))
    safe_access=str(uuid.UUID(access))
    sql="set local role authenticated; select set_config('request.jwt.claim.sub','"+actor+"',true); select public.revoke_profile_access('"+safe_access+"'::uuid)"
    results=contend(fam,[(c,"complete_my_task_step",{**p,"p_step_id":second})],sql)
    f.require(results==[{"ok":False,"error":"forbidden"}],"Waiting child escaped real revocation")
    rows=f.read(a,"task_occurrences","select=status,started_by,submitted_at,confirmed_at,points&id=eq."+occurrence)
    f.require(rows==[{"status":"in_progress","started_by":child,"submitted_at":None,"confirmed_at":None,"points":7}],"Execution incorrectly completed or awarded points")
    f.require(next(r for r in f.read(a,"task_occurrence_steps","select=id,done_at,done_by&occurrence_id=eq."+occurrence) if r["id"]==second)["done_at"] is None,"Revoked child wrote step")
    print("B08 real start/step concurrency, immutable actor, order and revoke-while-waiting: PASS")

if __name__=="__main__":
    main()
