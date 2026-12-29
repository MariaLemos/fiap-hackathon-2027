#!/usr/bin/env python3
"""Create only B08 UI fixtures via authorized local guardian RPCs. No token output."""
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import uuid
spec=importlib.util.spec_from_file_location("b08_local_fixture",Path(__file__).resolve().with_name("check-family-access.py"))
fixture=importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)

def main():
    fixture.require(os.environ.get("GITHUB_ACTIONS")=="true" or os.environ.get("CRESCEDIA_B04_LOCAL_FIXTURE")=="1","local fixture only")
    fixture.require(not any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN","SUPABASE_DB_URL")) and
        not Path("supabase/.temp/project-ref").exists() and not Path("supabase/.temp/pooler-url").exists(),"remote prohibited")
    status=json.loads(subprocess.check_output(["supabase","status","-o","json"],text=True,stderr=subprocess.DEVNULL))
    fixture.require((status.get("API_URL") or status.get("api_url")) in (fixture.API,"http://localhost:54321"),"local URL required")
    fixture.KEY=status.get("PUBLISHABLE_KEY") or status.get("ANON_KEY")
    fixture.require(isinstance(fixture.KEY,str) and fixture.KEY and not fixture.KEY.startswith("sb_secret_"),"public local key required")
    raw=sys.stdin.read(4097)
    fixture.require(len(raw)<=4096,"fixture input too large")
    payload=json.loads(raw)
    fixture.require(isinstance(payload,dict) and set(payload)=={"email","password","childA","childB"},"fixture keys")
    fixture.require(isinstance(payload["email"],str) and re.fullmatch(r"b04-ui-[a-z0-9-]+@example\.com",payload["email"]), "synthetic guardian email")
    fixture.require(isinstance(payload["password"],str) and 8<=len(payload["password"])<=128,"synthetic password")
    fixture.require(all(isinstance(payload[key],str) and 1<=len(payload[key])<=100 for key in ("childA","childB")) and payload["childA"]!=payload["childB"],"child labels")
    code,login=fixture.request(fixture.API+"/auth/v1/token?grant_type=password",{"email":payload["email"],"password":payload["password"]})
    fixture.require(code==200 and login.get("access_token"),"fixture guardian login")
    token=login["access_token"]
    ctx=fixture.ok(token,"access_context")
    fixture.require(ctx["kind"]=="guardian" and len(ctx["families"])==1,"one synthetic family required")
    family=ctx["families"][0]
    def child(name):
        matches=[c["id"] for c in family["children"] if c["displayName"]==name]
        fixture.require(len(matches)==1,"fixture child selection failed")
        return matches[0]
    a,b=child(payload["childA"]),child(payload["childB"])
    today=fixture.ok(token,"get_child_week",{"p_family_id":family["id"],"p_child_id":a})["localDate"]
    fixture.require(isinstance(today,str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}",today),"server local date")
    definitions=fixture.ok(token,"list_task_definitions",{"p_family_id":family["id"]})
    steps=[{"instruction":"Preparar o espaço","durationMinutes":1},{"instruction":"Ler o capítulo","durationMinutes":2},{"instruction":"Guardar o livro","durationMinutes":3}]
    wanted=[("Leitura guiada",a,"morning","book",steps),("Rotina do irmão",b,"evening","home",[])]
    fixture.require(not any(t["title"] in {x[0] for x in wanted} for t in definitions),"fixture already exists")
    for title,child_id,period,icon,task_steps in wanted:
        draft={"title":title,"description":None,"category":"routine","iconKey":icon,"durationMinutes":6,"points":0,
            "confirmationMode":"self","recurrence":"once","startsOn":today,"endsOn":None,"weekdays":None,
            "scheduledTime":None,"dayPeriod":period,"childIds":[child_id],"steps":task_steps}
        result=fixture.ok(token,"save_task_definition",{"p_family_id":family["id"],"p_task_id":None,"p_input":draft})
        fixture.require(result["title"]==title and result["steps"]==task_steps,"actual saved fixture required")
    def occurrence(child_id,title,excluded):
        week=fixture.ok(token,"get_child_week",{"p_family_id":family["id"],"p_child_id":child_id})
        matches=[o for o in week["occurrences"] if o["scheduledDate"]==today and o["title"]==title and o["status"]=="pending"]
        fixture.require(len(matches)==1 and not any(o["title"]==excluded for o in week["occurrences"]),"actual snapshot fixture not isolated")
        return str(uuid.UUID(matches[0]["id"]))
    first=occurrence(a,"Leitura guiada","Rotina do irmão")
    other=occurrence(b,"Rotina do irmão","Leitura guiada")
    fixture.require(first!=other,"distinct child occurrences required")
    fixture.expect_error(token,"get_my_task",{"p_occurrence_id":first},"forbidden")
    return {"ok":True,"occurrenceId":first,"otherOccurrenceId":other}
if __name__=="__main__":
    try: print(json.dumps(main()))
    except Exception:
        print(json.dumps({"ok":False,"error":"local_fixture_failed"}))
        sys.exit(1)
