"""Automatic, protected-main PR Preview. No candidate execution or schema writes."""
import argparse
import hashlib
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

from importlib.util import spec_from_file_location, module_from_spec

def load(name):
    spec = spec_from_file_location(name, Path(__file__).with_name(name+".py"))
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

preview=load("preview-vercel-demo")
require=preview.require
foundation=preview.foundation
REPO=preview.REPO
MARKER="<!-- crescedia-preview-v1 -->"
URL=re.compile(r"https://crescedia-demo-[a-z0-9-]+\.vercel\.app")

def context(env, event, fetch):
    require(env["GITHUB_REPOSITORY"] == REPO and env["GITHUB_EVENT_NAME"] == "workflow_run"
            and env["GITHUB_REF"] == "refs/heads/main" and env["REF_PROTECTED"] == "true",
            "Automatic preview requires trusted protected-main workflow_run.")
    run=event["workflow_run"]
    require(event["action"]=="completed" and run["event"]=="pull_request" and run["conclusion"]=="success"
            and run["status"]=="completed" and run["repository"]["full_name"]==REPO
            and run["head_repository"]["full_name"]==REPO and run["path"].split("@")[0]==".github/workflows/foundation.yml",
            "Not a successful same-repository Foundation PR event.")
    require(type(run["id"]) is int and type(run["run_attempt"]) is int and run["id"]>0 and run["run_attempt"]>0
            and preview.SHA.fullmatch(run["head_sha"]), "Malformed workflow_run identity.")
    prs=run["pull_requests"]
    require(isinstance(prs,list) and len(prs)==1, "Exactly one associated same-repository PR required.")
    pr=prs[0]
    require(type(pr["number"]) is int and 0<pr["number"]<1_000_000_000
            and pr["head"]["sha"]==run["head_sha"] and pr["base"]["sha"]==env["GITHUB_SHA"]
            and pr["base"]["ref"]=="main", "Trigger PR base/head mismatch; rebase and rerun.")
    pr_id=str(pr["number"]);sha=run["head_sha"]
    live=fetch("/pulls/"+pr_id)
    require(live["state"]=="open" and live.get("draft") is False and live.get("merged") is False
            and live["head"]["sha"]==sha and live["head"]["repo"]["full_name"]==REPO
            and live["base"]["repo"]["full_name"]==REPO and live["base"]["ref"]=="main",
            "Trigger is not the current open same-repository PR head.")
    return pr_id,sha,(run["id"],run["run_attempt"])

def migration_tree(fetch, sha):
    require(preview.SHA.fullmatch(sha), "Invalid migration lineage SHA.")
    commit=fetch("/git/commits/"+sha)
    require(commit["sha"]==sha and preview.SHA.fullmatch(commit["tree"]["sha"]), "Malformed commit tree.")
    tree=commit["tree"]["sha"]
    for name in ("supabase","migrations"):
        data=fetch("/git/trees/"+tree)
        require(data["sha"]==tree and data.get("truncated") is False, "Migration tree response incomplete.")
        nodes=[n for n in data["tree"] if n["path"]==name and n["type"]=="tree" and n["mode"]=="040000"]
        require(len(nodes)==1 and preview.SHA.fullmatch(nodes[0]["sha"]), "Migration tree unavailable.")
        tree=nodes[0]["sha"]
    return tree

AUTO_APPLY='supabase-demo-auto-apply.yml'
MANUAL_APPLY='supabase-demo-apply.yml'
AUTO_VERIFIER_FILES = {
    'scripts/verify-migration-authorization-manifest.py':'50e3fd850d3b3fe49a9e450a0ea405267405b0fb',
    'scripts/auto-apply-supabase-demo.py':'9b4b8ff78dd49098dbb6c578760433703203b476',
    'scripts/verify-supabase-auto-apply.py':'e5b6ed63c9e8413872ecdc857f955947866ffe6f',
    '.github/workflows/supabase-demo-auto-apply.yml':'a56c121ed6eaf535a0abf0493eaaef45df5769af',
    'scripts/verify-native-autonomy-rehearsal.py':'f5f7dddb8fbb54e736699e3e1a00d531dd1f8cdf',
    'scripts/apply-supabase-demo.py':'84cc82958eec217b07e03fd2a444f1ecea45b718',
    'scripts/preflight-supabase-demo.py':'a410c930c878be1bdbf0ac53f7ce89507bec6ddd',
}

def manifest_blob(fetch, commit):
    require(preview.SHA.fullmatch(commit),'Malformed manifest commit.')
    obj=fetch('/git/commits/'+commit)
    require(obj['sha']==commit and preview.SHA.fullmatch(obj['tree']['sha']),'Malformed authorization tree.')
    root=fetch('/git/trees/'+obj['tree']['sha'])
    require(root['sha']==obj['tree']['sha'] and root['truncated'] is False,'Incomplete authorization tree.')
    nodes=[n for n in root['tree'] if n['path']=='.github']
    require(len(nodes)==1 and nodes[0]['type']=='tree' and nodes[0]['mode']=='040000','Missing authorization directory.')
    folder=fetch('/git/trees/'+nodes[0]['sha'])
    require(folder['sha']==nodes[0]['sha'] and folder['truncated'] is False,'Incomplete authorization directory.')
    rows=[r for r in folder['tree'] if r['path']=='migration-authorization.json']
    require(len(rows)<=1,'Duplicate authorization manifest.')
    if not rows: return None,obj
    row=rows[0]
    require(row['type']=='blob' and row['mode']=='100644' and preview.SHA.fullmatch(row['sha']),'Invalid authorization manifest.')
    return row['sha'],obj

def active_manifest(fetch, sha):
    blob,obj=manifest_blob(fetch,sha)
    parents=obj['parents']
    require(type(parents) is list and len(parents)==1,'Authorization activation must be a single-parent commit.')
    old,_=manifest_blob(fetch,parents[0]['sha'])
    return blob is not None and blob!=old

def activation_commit(fetch,main):
    q=urllib.parse.urlencode({'sha':main,'path':'.github/migration-authorization.json','per_page':1})
    rows=fetch('/commits?'+q)
    require(type(rows) is list and len(rows)<=1,'Invalid authorization history.')
    if not rows: return None
    sha=rows[0]['sha']
    require(preview.SHA.fullmatch(sha),'Invalid authorization commit.')
    blob,_=manifest_blob(fetch,main)
    if blob is None: return None
    activation,_=manifest_blob(fetch,sha)
    require(blob==activation and active_manifest(fetch,sha),'Authorization manifest not tied to activation commit.')
    if sha!=main:
        c=fetch('/compare/'+sha+'...'+main+'?per_page=1')
        require(c.get('status')=='ahead' and c.get('behind_by')==0 and c.get('merge_base_commit',{}).get('sha')==sha
                and c.get('base_commit',{}).get('sha')==sha,'Authorization activation is not in current main lineage.')
    return sha

def latest_native_backend(fetch,main):
    sha=activation_commit(fetch,main)
    if sha is None: return None
    meta=fetch('/actions/workflows/'+AUTO_APPLY)
    require(meta['path']=='.github/workflows/'+AUTO_APPLY and meta['state']=='active','Native backend workflow identity mismatch.')
    q=urllib.parse.urlencode({'head_sha':sha,'branch':'main','event':'workflow_run','per_page':100})
    payload=fetch('/actions/workflows/'+AUTO_APPLY+'/runs?'+q)
    rows=payload['workflow_runs']
    require(type(rows) is list and payload['total_count']==len(rows)<=100,'Incomplete native backend history.')
    for run in rows:
        require(run['workflow_id']==meta['id'] and run['event']=='workflow_run' and run['head_branch']=='main'
                and run['head_repository']['full_name']==REPO and run['head_sha']==sha
                and type(run['id']) is int and run['id']>0 and type(run['run_attempt']) is int and run['run_attempt']>0,
                'Native backend provenance mismatch.')
    require(len({(r['id'],r['run_attempt']) for r in rows})==len(rows),'Duplicate native backend attempt.')
    if not rows: return {'pending_activation':sha}
    return max(rows,key=lambda r:(r['run_number'],r['run_attempt']))

def choose_backend(manual,native,fetch):
    require(manual is not None or native is not None,'Pending backend validation: no authorized main migration verification.')
    if native is not None and 'pending_activation' in native:
        activation=native['pending_activation']
        require(manual is not None and manual['head_sha']==activation,
                'Pending backend validation: active authorization has not executed.')
        meta=fetch('/actions/workflows/'+MANUAL_APPLY)
        require(meta['state']=='active' and meta['path']=='.github/workflows/'+MANUAL_APPLY
                and meta['id']==manual['workflow_id'],'Manual recovery workflow identity mismatch.')
        exact=fetch(f"/actions/runs/{manual['id']}/attempts/{manual['run_attempt']}")
        require(all(exact[k]==manual[k] for k in ('id','run_attempt','workflow_id','head_sha','head_branch','event','run_number','status','conclusion'))
                and exact['head_repository']['full_name']==REPO
                and exact.get('path','').split('@')[0]=='.github/workflows/'+MANUAL_APPLY
                and exact['status']=='completed' and exact['conclusion']=='success',
                'Pending backend validation: manual recovery identity mismatch.')
        payload=fetch(f"/actions/runs/{manual['id']}/attempts/{manual['run_attempt']}/jobs?per_page=100")
        jobs=payload['jobs']
        require(payload['total_count']==len(jobs)==2 and {j['name'] for j in jobs}=={'apply','require-preflight'}
                and len({j['id'] for j in jobs})==2
                and all(j['run_id']==manual['id'] and j['run_attempt']==manual['run_attempt']
                        and j['head_sha']==activation and j['status']=='completed' and j['conclusion']=='success' for j in jobs),
                'Manual recovery apply/readback gates missing.')
        for path,digest in AUTO_VERIFIER_FILES.items():
            if path in ('scripts/apply-supabase-demo.py','scripts/preflight-supabase-demo.py'):
                item=fetch('/contents/'+path+'?'+urllib.parse.urlencode({'ref':activation}))
                require(item['type']=='file' and item['sha']==digest,'Manual recovery shared verifier differs.')
        return MANUAL_APPLY,manual
    if manual is None: return AUTO_APPLY,native
    if native is None: return MANUAL_APPLY,manual
    def order(run):
        require(type(run['id']) is int and type(run['run_attempt']) is int,'Missing backend attempt identity.')
        exact=fetch(f"/actions/runs/{run['id']}/attempts/{run['run_attempt']}")
        require(all(exact[k]==run[k] for k in ('id','run_attempt','workflow_id','head_sha','head_branch','event','run_number','status','conclusion'))
                and exact['head_repository']['full_name']==REPO
                and exact.get('path','').split('@')[0]=='.github/workflows/'+(AUTO_APPLY if run['event']=='workflow_run' else MANUAL_APPLY),
                'Backend attempt identity changed.')
        stamp=exact.get('run_started_at','')
        require(re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ',stamp) is not None
                and stamp==run.get('run_started_at',''),'Missing or ambiguous backend attempt order.')
        require(exact['status']=='completed','Pending backend verification attempt has not settled.')
        return stamp
    manual_start,native_start=order(manual),order(native)
    require(manual_start!=native_start,'Backend attempts have ambiguous start order.')
    return (AUTO_APPLY,native) if native_start>manual_start else (MANUAL_APPLY,manual)

def verify_native_backend_jobs(fetch,run,main):
    i,a=run['id'],run['run_attempt']; applied=run['head_sha']
    exact=fetch(f'/actions/runs/{i}/attempts/{a}')
    require(all(exact[k]==run[k] for k in ('id','run_attempt','workflow_id','head_sha','head_branch','event','run_number'))
            and exact['head_repository']['full_name']==REPO and exact['path']=='.github/workflows/'+AUTO_APPLY
            and exact['status']=='completed' and exact['conclusion']=='success','Native backend verification attempt mismatch.')
    payload=fetch(f'/actions/runs/{i}/attempts/{a}/jobs?per_page=100');jobs=payload['jobs']
    require(payload['total_count']==len(jobs)==3 and {j['name'] for j in jobs}=={'scope','apply','require-preflight'}
            and len({j['id'] for j in jobs})==3 and all(j['run_id']==i and j['run_attempt']==a and j['head_sha']==applied
                and j['status']=='completed' and j['conclusion']=='success' for j in jobs),
            'Incomplete native backend apply/readback gates.')
    require(bool(AUTO_VERIFIER_FILES),'Native backend verifier not explicitly pinned.')
    for path,digest in AUTO_VERIFIER_FILES.items():
        for ref in (applied,main):
            item=fetch('/contents/'+path+'?'+urllib.parse.urlencode({'ref':ref}))
            require(item['type']=='file' and item['sha']==digest,'Native backend verifier version differs.')
    return exact

def verify_backend(env,fetch):
    main,sha=env["GITHUB_SHA"],env["EXPECTED_SHA"]
    tree=migration_tree(fetch,main)
    require(migration_tree(fetch,sha)==tree,
            "Pending backend validation: PR changes migration lineage; no automatic migration application.")
    # The protected main apply job validates exact migration history and schema/RLS
    # after the explicitly approved operation. No provider mutation in Preview.
    query=urllib.parse.urlencode({"branch":"main","event":"workflow_dispatch","per_page":20})
    runs=fetch("/actions/workflows/supabase-demo-apply.yml/runs?"+query)["workflow_runs"]
    trusted=[r for r in runs if r["head_branch"]=="main" and r["event"]=="workflow_dispatch"
             and r["head_repository"]["full_name"]==REPO]
    manual=max(trusted,key=lambda r:(r["run_number"],r["run_attempt"])) if trusted else None
    workflow,run=choose_backend(manual,latest_native_backend(fetch,main),fetch)
    require(run["status"]=="completed" and run["conclusion"]=="success",
            "Pending backend validation: latest main migration verification not successful.")
    applied=run["head_sha"]
    require(migration_tree(fetch,applied)==tree,"Pending backend validation: current schema lineage not verified remotely.")
    if applied!=main:
        comparison=fetch("/compare/"+applied+"..."+main+"?per_page=1")
        require(comparison.get("status")=="ahead" and comparison.get("behind_by")==0
                and comparison.get("merge_base_commit",{}).get("sha")==applied
                and comparison.get("base_commit",{}).get("sha")==applied,
                "Pending backend validation: verified migration run is not in current main lineage.")
    if workflow==AUTO_APPLY:
        return verify_native_backend_jobs(fetch,run,main)
    jobs=fetch("/actions/runs/"+str(int(run["id"]))+"/attempts/"+str(int(run["run_attempt"]))+"/jobs?per_page=100")["jobs"]
    require(len(jobs)==2 and {j["name"] for j in jobs}=={"apply","require-preflight"}
            and all(j["status"]=="completed" and j["conclusion"]=="success" for j in jobs),
            "Pending backend validation: exact remote apply/verification gates missing.")
    return run

def automatic_gate(env,event,fetch):
    require(env.get("CREDENTIAL_SOURCE")=="environment","Automatic Preview requires protected environment credential; temporary repository token not authorized for automation.")
    pr,sha,trigger=context(env,event,fetch)
    require(env["PR_NUMBER"]==pr and env["EXPECTED_SHA"]==sha,"Automatic preview context changed.")
    preview.gate(env,fetch,trigger=trigger)
    verify_backend(env,fetch)
    return sha

def existing_preview(fetch,sha,pr,prod,prebuilt=False):
    # Official Vercel list endpoint supports exact custom metadata filters and
    # timestamp cursor "until"; inspect exact deployment ID before reuse.
    # https://vercel.com/docs/rest-api/sdk/deployments/list-deployments
    params={"projectId":preview.PROJECT,"limit":100,"meta-previewSha":sha,"meta-previewPr":pr}
    matching={}
    cursors=set()
    for _ in range(100):
        data=fetch("/v7/deployments?"+urllib.parse.urlencode(params))
        require(isinstance(data.get("deployments"),list) and isinstance(data.get("pagination"),dict),
                "Could not verify previous deployment list.")
        require(len(data["deployments"])<=100,"Unexpected deployment page size.")
        for d in data["deployments"]:
            ident=d.get("uid") or d.get("id")
            require(isinstance(ident,str) and re.fullmatch(r"dpl_[A-Za-z0-9]+",ident),"Malformed previous preview identity.")
            metadata=d.get("meta") or {}
            if "previewSha" not in metadata or "previewPr" not in metadata:
                d=fetch("/v13/deployments/"+ident)
                metadata=d.get("meta") or {}
            require(metadata.get("previewSha")==sha and metadata.get("previewPr")==pr,
                    "Deployment metadata filter mismatch; inspect before create.")
            require(ident not in matching,"Repeated deployment page identity; inspect before reuse.")
            matching[ident]=d
            require(len(matching)<=1,"Multiple exact preview deployments; inspect before reuse.")
        cursor=data["pagination"].get("next")
        if cursor is None:
            break
        require(type(cursor) is int and cursor>0 and cursor not in cursors,
                "Invalid deployment pagination cursor.")
        cursors.add(cursor)
        params["until"]=cursor
    else:
        raise preview.release.ReleaseError("Deployment pagination bound exceeded; inspect before create.")
    if not matching:
        return None
    ident=next(iter(matching))
    exact=fetch("/v13/deployments/"+ident)
    preview.check_preview(exact,sha,pr,prod,ident,prebuilt=prebuilt)
    require(exact.get("readyState")=="READY","Prior preview is not READY; inspect before retry.")
    return {"id":ident}

def output(key,value):
    require(re.fullmatch(r"[A-Za-z_]+",key) and isinstance(value,str) and "\n" not in value and "\r" not in value,
            "Unsafe workflow output.")
    with open(os.environ["GITHUB_OUTPUT"],"a",encoding="utf-8") as file:
        file.write(key+"="+value+"\n")

def event_data(env):
    path=Path(env["GITHUB_EVENT_PATH"])
    raw=path.read_bytes()
    require(len(raw)<=4_000_000,"Oversized event payload.")
    return json.loads(raw)

def github_mutation(path,method,body,token):
    # https://docs.github.com/en/rest/issues/comments
    require(method in ("POST","PATCH") and re.fullmatch(r"/issues/(?:[1-9][0-9]{0,8}/comments|comments/[1-9][0-9]{0,19})",path),
            "Unexpected GitHub reporting endpoint.")
    request=urllib.request.Request("https://api.github.com/repos/"+REPO+path,
        data=json.dumps(body).encode(),headers={"Authorization":"Bearer "+token,"Accept":"application/vnd.github+json",
        "Content-Type":"application/json","X-GitHub-Api-Version":"2022-11-28"},method=method)
    try:
        with urllib.request.build_opener(preview.release.NoRedirect()).open(request,timeout=20) as response:
            require(response.status==(201 if method=="POST" else 200),"GitHub reporting response mismatch.")
            return json.loads(response.read(4_000_001))
    except (OSError,ValueError):
        raise preview.release.ReleaseError("GitHub reporting failed; raw response withheld.") from None

def latest_attempt(env,event,fetch,pr,sha,trigger):
    branch=event["workflow_run"]["head_branch"]
    query=urllib.parse.urlencode({"head_sha":sha,"branch":branch,"event":"pull_request","per_page":20})
    runs=fetch("/actions/workflows/foundation.yml/runs?"+query)["workflow_runs"]
    # Reporting staleness is scoped to exact PR/head, not its earlier base.
    # A newer Foundation run after main advances can supersede this report
    # without changing the PR head. Publication still requires current main/base
    # through context() and the shared protected-main gate.
    trusted=[r for r in runs if r["head_sha"]==sha and r["head_branch"]==branch
             and r["event"]=="pull_request" and r["head_repository"]["full_name"]==REPO
             and any(p.get("number")==int(pr) and p.get("head",{}).get("sha")==sha
                     for p in r.get("pull_requests",[]))]
    require(bool(trusted),"No current Foundation attempt for preview reporting.")
    latest=max(trusted,key=lambda r:(r["run_number"],r["run_attempt"]))
    return (latest["id"],latest["run_attempt"])==trigger


def owned_comments(fetch,pr):
    found=[]
    seen=set()
    # GitHub REST returns up to 100 per page. Page until complete, fail closed
    # at the explicit bound, and never create when duplicate marker exists.
    for page in range(1,101):
        comments=fetch("/issues/"+pr+"/comments?"+urllib.parse.urlencode({"per_page":100,"page":page}))
        require(isinstance(comments,list) and len(comments)<=100,"Malformed comment page.")
        for c in comments:
            cid=c.get("id")
            require(type(cid) is int and cid>0 and cid not in seen,"Duplicate or malformed comment page identity.")
            seen.add(cid)
            if (c.get("user",{}).get("login")=="github-actions[bot]"
                and isinstance(c.get("body"),str) and c["body"].startswith(MARKER)):
                found.append(c)
                require(len(found)<=1,"Duplicate preview comments; inspect before reporting.")
        if len(comments)<100:return found
    raise preview.release.ReleaseError("Comment pagination bound exceeded; inspect before reporting.")


def report(env,event,fetch,mutate):
    pr,sha,trigger=context(env,event,fetch)
    require(env["PR_NUMBER"]==pr and env["EXPECTED_SHA"]==sha,"Reporter PR context changed.")
    if not latest_attempt(env,event,fetch,pr,sha,trigger):
        print("Obsolete Foundation attempt; no preview comment mutation.")
        return
    result=env["PUBLISH_RESULT"]
    require(result in ("success","failure","skipped","cancelled"),"Unexpected Preview result.")
    run_id=env["GITHUB_RUN_ID"]
    require(re.fullmatch(r"[1-9][0-9]{0,19}",run_id),"Malformed reporting run.")
    link="https://github.com/"+REPO+"/actions/runs/"+run_id
    if result=="success":
        url=env["PREVIEW_URL"]
        require(URL.fullmatch(url),"Verified preview URL missing.")
        body=MARKER+"\n### Preview CresceDia\nSHA: `"+sha+"`\n\n"+url+"\n\nBackend de demonstração compartilhado; schema compatível verificado. O preview pode exigir login Vercel. Produção não promovida. [Execução]("+link+")."
    else:
        body=MARKER+"\n### Preview CresceDia pendente\nSHA: `"+sha+"`\n\nNenhuma nova URL foi validada. Verificar gate de revisão/CI/backend ou falha de publicação antes de repetir. [Execução]("+link+")."
    owned=owned_comments(fetch,pr)
    # Per-PR workflow concurrency protects list->PATCH/POST. Recheck the
    # current PR/attempt immediately before mutation in case Foundation reran
    # while we were reading paginated comments.
    context(env,event,fetch)
    if not latest_attempt(env,event,fetch,pr,sha,trigger):
        print("Foundation attempt became obsolete; no preview comment mutation.")
        return
    if owned:
        cid=owned[0]["id"]
        require(type(cid) is int and cid>0,"Malformed preview comment ID.")
        mutate("/issues/comments/"+str(cid),"PATCH",{"body":body})
    else:
        mutate("/issues/"+pr+"/comments","POST",{"body":body})

def publish_inputs(env):
    # Automatic mode does not have a repository-token branch or selector.
    # Missing future environment credential is a visible blocker, not fallback.
    require(env.get("CREDENTIAL_SOURCE")=="environment" and bool(env.get("VERCEL_TOKEN")),
            "Automatic Preview protected environment credential missing; no fallback.")
    key=env.get("PUBLIC_SUPABASE_KEY","")
    require(hashlib.sha256(key.encode()).hexdigest()==preview.PUBLIC_KEY_DIGEST and preview.release.public_key_valid(key),
            "Automatic Preview approved public configuration missing or invalid.")


def main(mode):
    env=dict(os.environ)
    event=event_data(env)
    if mode=="report":
        report(env,event,foundation.get,lambda path,method,body: github_mutation(path,method,body,env["GH_READ_TOKEN"]))
        return
    pr,sha,_=context(env,event,foundation.get)
    if mode=="prepare":
        output("pr",pr);output("sha",sha)
        env.update(PR_NUMBER=pr,EXPECTED_SHA=sha)
        automatic_gate(env,event,foundation.get)
        print("Automatic preview reviewed exact SHA and backend migration lineage verified.")
    else:
        raise preview.release.ReleaseError("Automatic source publication removed; use protected prebuilt workflow.")

def native_backend_self_test():
    from copy import deepcopy
    parent,active,main='a'*40,'b'*40,'c'*40
    tree_ids={parent:'1'*40,active:'2'*40,main:'3'*40}
    folder_ids={parent:'4'*40,active:'5'*40,main:'6'*40}
    blob='7'*40
    run={'id':60,'run_attempt':1,'run_number':2,'workflow_id':9,'event':'workflow_run',
         'head_branch':'main','head_repository':{'full_name':REPO},'head_sha':active,
         'run_started_at':'2027-01-02T20:00:00Z','status':'completed','conclusion':'success'}
    exact={**run,'path':'.github/workflows/'+AUTO_APPLY}
    old={**run,'id':59,'workflow_id':8,'event':'workflow_dispatch','run_started_at':'2027-01-02T19:59:00Z'}
    jobs=[{'name':n,'id':i,'run_id':60,'run_attempt':1,'head_sha':active,'status':'completed','conclusion':'success'}
          for i,n in enumerate(('scope','apply','require-preflight'),1)]
    src={}
    for sha in (parent,active,main):
        src['/git/commits/'+sha]={'sha':sha,'tree':{'sha':tree_ids[sha]},'parents':[{'sha':parent if sha==active else active}]}
        src['/git/trees/'+tree_ids[sha]]={'sha':tree_ids[sha],'truncated':False,'tree':[{'path':'.github','type':'tree','mode':'040000','sha':folder_ids[sha]}]}
        src['/git/trees/'+folder_ids[sha]]={'sha':folder_ids[sha],'truncated':False,'tree':[] if sha==parent else [{'path':'migration-authorization.json','type':'blob','mode':'100644','sha':blob}]}
    src['/compare/'+active+'...'+main+'?per_page=1']={'status':'ahead','behind_by':0,'merge_base_commit':{'sha':active},'base_commit':{'sha':active}}
    src['/actions/workflows/'+AUTO_APPLY]={'path':'.github/workflows/'+AUTO_APPLY,'state':'active','id':9}
    src['/actions/runs/60/attempts/1']=exact
    src['/actions/runs/59/attempts/1']={**old,'path':'.github/workflows/'+MANUAL_APPLY}
    src['/actions/workflows/'+MANUAL_APPLY]={'path':'.github/workflows/'+MANUAL_APPLY,'state':'active','id':8}
    src['/actions/runs/59/attempts/1/jobs?per_page=100']={'total_count':2,'jobs':[
        {**j,'run_id':59} for j in jobs if j['name']!='scope']}
    src['/actions/runs/60/attempts/1/jobs?per_page=100']={'total_count':3,'jobs':jobs}
    for path,digest in AUTO_VERIFIER_FILES.items():
        for sha in (active,main):
            src['/contents/'+path+'?'+urllib.parse.urlencode({'ref':sha})]={'type':'file','sha':digest}
    def fetch(path):
        if path.startswith('/commits?'): return [{'sha':active}]
        if path.startswith('/actions/workflows/'+AUTO_APPLY+'/runs?'):
            assert ('head_sha='+active) in path
            return {'total_count':1,'workflow_runs':[deepcopy(run)]}
        return deepcopy(src[path])
    assert activation_commit(fetch,main)==active
    assert latest_native_backend(fetch,main)==run
    assert latest_native_backend(lambda p: [] if p.startswith('/commits?') else fetch(p),main) is None
    assert choose_backend(old,None,fetch)==(MANUAL_APPLY,old)
    assert choose_backend(old,run,fetch)==(AUTO_APPLY,run)
    failed={**run,'conclusion':'failure'}
    assert choose_backend(old,failed,lambda p:{**exact,"conclusion":"failure"} if p.endswith("/60/attempts/1") else fetch(p))==(AUTO_APPLY,failed)
    assert verify_native_backend_jobs(fetch,run,main)==exact
    def reject(operation):
        try: operation()
        except (preview.release.ReleaseError, ValueError, KeyError, TypeError): return
        raise AssertionError('unsafe native backend proof accepted')
    reject(lambda: choose_backend({**old,'run_started_at':''},run,fetch))
    reject(lambda: latest_native_backend(lambda p:{'total_count':2,'workflow_runs':[run]} if '/runs?' in p else fetch(p),main))
    reject(lambda: latest_native_backend(lambda p:{'total_count':1,'workflow_runs':[{**run,'head_sha':main}]} if '/runs?' in p else fetch(p),main))
    reject(lambda: verify_native_backend_jobs(lambda p:{**exact,'path':'.github/workflows/other.yml'} if p.endswith('/attempts/1') else fetch(p),run,main))
    reject(lambda: verify_native_backend_jobs(lambda p:{'total_count':3,'jobs':[{**jobs[0],'conclusion':'skipped'},*jobs[1:]]} if '/jobs?' in p else fetch(p),run,main))
    reject(lambda: verify_native_backend_jobs(lambda p:{'total_count':3,'jobs':[{**jobs[0],'run_attempt':2},*jobs[1:]]} if '/jobs?' in p else fetch(p),run,main))
    first=next(iter(AUTO_VERIFIER_FILES))
    reject(lambda: verify_native_backend_jobs(lambda p:{'type':'file','sha':'f'*40} if p.startswith('/contents/'+first+'?') else fetch(p),run,main))
    absent=latest_native_backend(lambda p:{'total_count':0,'workflow_runs':[]} if '/runs?' in p else fetch(p),main)
    assert absent=={'pending_activation':active}
    assert choose_backend(old,absent,fetch)==(MANUAL_APPLY,old)
    reject(lambda: choose_backend(None,absent,fetch))
    reject(lambda: choose_backend({**old,'head_sha':parent},absent,fetch))
    reject(lambda: choose_backend(old,absent,lambda p:{**src[p],'conclusion':'failure'} if p.endswith('/59/attempts/1') else fetch(p)))
    reject(lambda: choose_backend(old,absent,lambda p:{'total_count':1,'jobs':[]} if '/jobs?' in p else fetch(p)))
    equal={**old,'run_started_at':run['run_started_at']}
    reject(lambda: choose_backend(equal,run,lambda p:{**src[p],'run_started_at':equal['run_started_at']} if p.endswith('/59/attempts/1') else fetch(p)))
    print('Native backend source fixture: exact activation, descendant, no-op exclusion, exact manual recovery and twelve denial cases.')


def self_test():
    native_backend_self_test()
    def reject(call):
        try: call()
        except (preview.release.ReleaseError,KeyError,ValueError): return
        raise AssertionError("Expected automatic preview refusal")
    main="a"*40;sha="b"*40;tree="c"*40
    env={"GITHUB_REPOSITORY":REPO,"GITHUB_EVENT_NAME":"workflow_run","GITHUB_REF":"refs/heads/main","REF_PROTECTED":"true",
         "GITHUB_SHA":main,"EXPECTED_SHA":sha,"PR_NUMBER":"7","CREDENTIAL_SOURCE":"environment",
         "GITHUB_RUN_ID":"5","PUBLISH_RESULT":"success","PREVIEW_URL":"https://crescedia-demo-test.vercel.app"}
    pr={"number":7,"head":{"sha":sha},"base":{"sha":main,"ref":"main"}}
    run={"id":1,"run_attempt":1,"event":"pull_request","status":"completed","conclusion":"success","path":".github/workflows/foundation.yml",
         "repository":{"full_name":REPO},"head_repository":{"full_name":REPO},"head_sha":sha,"head_branch":"feature/ui","pull_requests":[pr],
         "run_number":1}
    event={"action":"completed","workflow_run":run}
    live={"state":"open","draft":False,"merged":False,"head":{"sha":sha,"repo":{"full_name":REPO}},
          "base":{"ref":"main","repo":{"full_name":REPO}}}
    def fixture(path):
        if path=="/pulls/7":return live
        if path.startswith("/git/commits/"):
            return {"sha":path.rsplit("/",1)[1],"tree":{"sha":"d"*40}}
        if path=="/git/trees/"+"d"*40:return {"sha":"d"*40,"truncated":False,"tree":[{"path":"supabase","type":"tree","mode":"040000","sha":"e"*40}]}
        if path=="/git/trees/"+"e"*40:return {"sha":"e"*40,"truncated":False,"tree":[{"path":"migrations","type":"tree","mode":"040000","sha":tree}]}
        if path.startswith('/commits?'): return []
        if path.startswith("/actions/workflows/supabase-demo-apply.yml/runs?"):
            return {"workflow_runs":[{"head_branch":"main","event":"workflow_dispatch","head_repository":{"full_name":REPO},
                "run_number":1,"run_attempt":1,"status":"completed","conclusion":"success","head_sha":main,"id":2}]}
        if path=="/actions/runs/2/attempts/1/jobs?per_page=100":return {"jobs":[{"name":n,"status":"completed","conclusion":"success"} for n in ("apply","require-preflight")]}
        if path.startswith("/actions/workflows/foundation.yml/runs?"):return {"workflow_runs":[run]}
        if path=="/issues/7/comments?per_page=100&page=1":return []
        raise AssertionError(path)
    assert context(env,event,fixture)==("7",sha,(1,1))
    reject(lambda: automatic_gate({**env,"CREDENTIAL_SOURCE":"repository-temporary"},event,fixture))
    reject(lambda: publish_inputs(env))
    reject(lambda: publish_inputs({**env,"VERCEL_TOKEN":"synthetic","PUBLIC_SUPABASE_KEY":""}))
    reject(lambda: publish_inputs({**env,"VERCEL_TOKEN":"synthetic","PUBLIC_SUPABASE_KEY":"invalid"}))
    from unittest.mock import patch
    fake_key="sb_publishable_test_fixture"
    with patch.object(preview,"PUBLIC_KEY_DIGEST",hashlib.sha256(fake_key.encode()).hexdigest()):
        publish_inputs({**env,"VERCEL_TOKEN":"synthetic","PUBLIC_SUPABASE_KEY":fake_key})
        reject(lambda: publish_inputs({**env,"VERCEL_TOKEN":"","PUBLIC_SUPABASE_KEY":fake_key}))
        reject(lambda: publish_inputs({**env,"CREDENTIAL_SOURCE":"repository-temporary","VERCEL_TOKEN":"synthetic","PUBLIC_SUPABASE_KEY":fake_key}))

    verify_backend(env,fixture)
    # Distinct migration tree, missing/paginated tree, failed or missing
    # remote apply gate each block automatic publication.
    from unittest.mock import patch
    with patch.object(sys.modules[__name__],"migration_tree",side_effect=lambda f,s:tree if s==main else "f"*40):
        reject(lambda: verify_backend(env,fixture))
    reject(lambda: verify_backend(env,lambda p: {"sha":"d"*40,"tree":[],"truncated":True} if p=="/git/trees/"+"d"*40 else fixture(p)))
    reject(lambda: verify_backend(env,lambda p: {"jobs":[]} if p.startswith("/actions/runs/2/") else fixture(p)))
    with patch.object(preview,"gate",return_value=sha) as shared_gate:
        assert automatic_gate(env,event,fixture)==sha
        shared_gate.assert_called_once_with(env,fixture,trigger=(1,1))

    reject(lambda: context({**env,"REF_PROTECTED":"false"},event,fixture))
    reject(lambda: context(env,{"action":"completed","workflow_run":{**run,"head_repository":{"full_name":"fork/repo"}}},fixture))
    reject(lambda: context(env,{"action":"completed","workflow_run":{**run,"pull_requests":[{**pr,"base":{"sha":"f"*40,"ref":"main"}}]}},fixture))
    reject(lambda: context(env,{"action":"completed","workflow_run":{**run,"conclusion":"failure"}},fixture))
    reject(lambda: verify_backend(env,lambda p: {"workflow_runs":[]} if p.startswith("/actions/workflows/") else fixture(p)))
    report_calls=[]
    report(env,event,fixture,lambda *args:report_calls.append(args))
    assert len(report_calls)==1 and report_calls[0][:2]==("/issues/7/comments","POST") and env["PREVIEW_URL"] in report_calls[0][2]["body"]
    report_calls.clear()
    report({**env,"PUBLISH_RESULT":"skipped","PREVIEW_URL":""},event,
           lambda p:[{"user":{"login":"github-actions[bot]"},"body":MARKER,"id":42}] if p.startswith("/issues/") else fixture(p),
           lambda *args:report_calls.append(args))
    assert len(report_calls)==1 and report_calls[0][:2]==("/issues/comments/42","PATCH") and "pendente" in report_calls[0][2]["body"]
    reject(lambda: report({**env,"PREVIEW_URL":"https://bad.invalid"},event,fixture,lambda *a:None))
    report_calls.clear()
    def stale(path):
        if path.startswith("/actions/workflows/foundation.yml/runs?"):
            return {"workflow_runs":[run,{**run,"run_attempt":2}]}
        return fixture(path)
    report({**env,"PUBLISH_RESULT":"skipped"},event,stale,lambda *args:report_calls.append(args))
    assert not report_calls
    # Main may advance with the PR head unchanged. A newer run on the new
    # base (even if not yet green) supersedes the earlier successful report.
    new_base_run={**run,"id":9,"run_number":2,"run_attempt":1,"status":"in_progress","conclusion":None,
                  "pull_requests":[{**pr,"base":{"sha":"f"*40,"ref":"main"}}]}
    def newer_base(path):
        if path.startswith("/actions/workflows/foundation.yml/runs?"):
            return {"workflow_runs":[run,new_base_run]}
        return fixture(path)
    report(env,event,newer_base,lambda *args:report_calls.append(args))
    assert not report_calls
    # Scope must not broaden to a different PR sharing the same head, or a
    # fork run. A valid current report still updates when such runs exist.
    def unrelated(path):
        if path.startswith("/actions/workflows/foundation.yml/runs?"):
            return {"workflow_runs":[run,{**new_base_run,"pull_requests":[{**pr,"number":8}]},
                {**new_base_run,"head_repository":{"full_name":"fork/repo"}}]}
        return fixture(path)
    report(env,event,unrelated,lambda *args:report_calls.append(args))
    assert len(report_calls)==1 and report_calls[0][:2]==("/issues/7/comments","POST")
    report_calls.clear()

    comments=[{"id":i,"user":{"login":"other"},"body":"comment"} for i in range(1,101)]
    bot={"id":101,"user":{"login":"github-actions[bot]"},"body":MARKER}
    def paginated(path):
        if path=="/issues/7/comments?per_page=100&page=1":return comments
        if path=="/issues/7/comments?per_page=100&page=2":return [bot]
        return fixture(path)
    report(env,event,paginated,lambda *args:report_calls.append(args))
    assert len(report_calls)==1 and report_calls[0][:2]==("/issues/comments/101","PATCH")
    reject(lambda: owned_comments(lambda p:comments if p.endswith("page=1") else [comments[0]],"7"))
    reject(lambda: owned_comments(lambda p:[bot,{**bot,"id":102}],"7"))
    report_calls.clear()
    count=0
    def race(path):
        nonlocal count
        if path.startswith("/actions/workflows/foundation.yml/runs?"):
            count+=1
            return {"workflow_runs":[run] if count==1 else [run,{**run,"run_attempt":2}]}
        return fixture(path)
    report(env,event,race,lambda *args:report_calls.append(args))
    assert count==2 and not report_calls
    count=0
    def base_race(path):
        nonlocal count
        if path.startswith("/actions/workflows/foundation.yml/runs?"):
            count+=1
            return {"workflow_runs":[run] if count==1 else [run,new_base_run]}
        return fixture(path)
    report(env,event,base_race,lambda *args:report_calls.append(args))
    assert count==2 and not report_calls


    assert existing_preview(lambda _:{"deployments":[],"pagination":{"next":None}},sha,"7","dpl_prod") is None
    reject(lambda: existing_preview(lambda _:{"deployments":[],"pagination":{"next":12}},sha,"7","dpl_prod"))
    previous={"id":"dpl_preview","ownerId":preview.TEAM,"projectId":preview.PROJECT,"target":None,"readyState":"READY",
              "meta":{"previewSha":sha,"previewPr":"7"},"url":"crescedia-demo-test.vercel.app"}
    def existing(path):
        if path.startswith("/v7/deployments?"):return {"deployments":[previous],"pagination":{"next":None}}
        if path=="/v13/deployments/dpl_preview":return previous
        raise AssertionError(path)
    assert existing_preview(existing,sha,"7","dpl_prod")=={"id":"dpl_preview"}
    def second_page(path):
        if path.startswith("/v7/deployments?"):
            params=urllib.parse.parse_qs(path.split("?",1)[1])
            assert params["meta-previewSha"]==[sha] and params["meta-previewPr"]==["7"] and params["projectId"]==[preview.PROJECT]
            if "until" not in params:return {"deployments":[],"pagination":{"next":123}}
            assert params["until"]==["123"]
            return {"deployments":[previous],"pagination":{"next":None}}
        return existing(path)
    assert existing_preview(second_page,sha,"7","dpl_prod")=={"id":"dpl_preview"}
    reject(lambda: existing_preview(lambda p:{"deployments":[previous],"pagination":{"next":123}} if p.startswith("/v7/") else existing(p),sha,"7","dpl_prod"))
    reject(lambda: existing_preview(lambda p:{"deployments":[{**previous,"meta":{"previewSha":"other","previewPr":"7"}}],"pagination":{"next":None}},sha,"7","dpl_prod"))

    reject(lambda: existing_preview(lambda p:{**previous,"target":"production"} if p.startswith("/v13/") else existing(p),sha,"7","dpl_prod"))
    reject(lambda: existing_preview(lambda p:{**previous,"readyState":"ERROR"} if p.startswith("/v13/") else existing(p),sha,"7","dpl_prod"))

    print("Automatic Preview workflow context, backend lineage, deduplication and reporting self-tests passed.")

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("mode",choices=("prepare","report","self-test"))
    args=parser.parse_args()
    if args.mode=="self-test":self_test()
    else:
        try:main(args.mode)
        except preview.release.ReleaseError as error:
            print(str(error),file=sys.stderr);sys.exit(1)
        except Exception:
            print("Automatic Preview failed closed; raw response withheld.",file=sys.stderr);sys.exit(1)
