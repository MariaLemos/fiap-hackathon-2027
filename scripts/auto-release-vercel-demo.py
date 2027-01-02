"""Protected automatic production release. No automatic backend/admin mutation."""
import argparse
import os
from pathlib import Path
import re
import sys
import json
import tempfile
import urllib.parse
from importlib.util import spec_from_file_location, module_from_spec

prebuilt_spec=spec_from_file_location("shared_prebuilt",Path(__file__).with_name("preview-prebuilt.py"))
prebuilt=module_from_spec(prebuilt_spec)
prebuilt_spec.loader.exec_module(prebuilt)
# Share the exact module instance (including ReleaseError), not a second
# independent import of the Preview provider/validation stack.
auto=prebuilt.auto
preview=auto.preview
release=preview.release
foundation=auto.foundation
require=preview.require
REPO=auto.REPO
FOUNDATION="foundation.yml"
APPLY="supabase-demo-apply.yml"
AUTO_APPLY=auto.AUTO_APPLY
PRODUCTION_ENVIRONMENT="crescedia-vercel-production"
# Exact reviewed migration lineages, not a version-count allowance.
# Ten original migrations are retained as a base manifest, never publishable alone.
# Public Git object IDs are not credentials. Represent each pair as
# (blob_sha, repository_path), with the digest on its own line; this
# prevents generic API-key heuristics from mistaking an Auth migration
# filename for a credential variable. No scanner exclusions are used.
def git_blob_manifest(entries):
    return {path:blob_sha for blob_sha,path in entries}


BASE_SCHEMA=git_blob_manifest((
    ("d14f925ef3889d8fe2e25ccde34b87cbc38c62cb",
     "20261227223500_private_backend_schema.sql"),
    ("c7effb2e6e54b6b01df00b4d66c78be505e175b7",
     "20261228011500_backend_readiness.sql"),
    ("b82a233874ceaa4710c52948c1ef8ea066bf8a93",
     "20261228031000_family_access.sql"),
    ("c49b6a9d1755102c80f6cf742e7f39db43ebc833",
     "20261228140000_family_mutation_lock.sql"),
    ("a57dce79e4af2181e838157c313ea406f0869e35",
     "20261228150000_task_definition.sql"),
    ("1157776d4a79bcaf182be8dfab31021a54f81113",
     "20261228160000_guardian_invites.sql"),
    ("850d4fbe87c97be5539a79e8842b43c215bc2c15",
     "20261228170000_my_day_week.sql"),
    ("9f8109941d847c6a1412c6c92fe997033e1050bb",
     "20261228180000_guided_task.sql"),
    ("e1ae0d13c864a7d54a1e93604b1fe14c5dddd972",
     "20261228190000_task_definition_json_contract.sql"),
    ("c6209a5bdf17b41241d7240384ce1a8cb871cda3",
     "20261228195000_child_avatar.sql"),
))
B04_SCHEMA=BASE_SCHEMA | git_blob_manifest((
    ("e9d87aef94d0d53f473cf788658b2d89ead5f0a8",
     "20261228195900_demo_auth_registration.sql"),
))
B09_SCHEMA=B04_SCHEMA | git_blob_manifest((
    ("6efde6b49ecd0a6a9b197570bd8d2c172d2f1741",
     "20261228200000_task_choices.sql"),
))
B10_SCHEMA=B09_SCHEMA | git_blob_manifest((
    ("d4e88abc7cb245a2fd46569f35e2b9df91711722",
     "20261228210000_task_completion_points.sql"),
    ("ae2f27f65544cc152e8c4a8375f8a5d1110704a5",
     "20261228211000_confirmation_provenance.sql"),
    ("75569e3a280dc45803f5cab0af579da0a4b50732",
     "20261228212000_task_attempts_returns.sql"),
))
B05_DEMO_SCHEMA=B10_SCHEMA | git_blob_manifest((
    ("6f4ced96f0100c6783709257fa146c4ebe604bee",
     "20261228213000_demo_invitation_limits.sql"),
))
CRON_SCHEMA=B05_DEMO_SCHEMA | git_blob_manifest((
    ("3410aab7622055b972d90174c6885ec49630190f",
     "20261228214000_task_generation_cron.sql"),
))
B11_SCHEMA=CRON_SCHEMA | git_blob_manifest((
    ("9ed2c588583bae373b8025d2eaa3faf6972ebbbc",
     "20261228215000_rewards_redemptions.sql"),
))
B14_SCHEMA=B11_SCHEMA | git_blob_manifest((
    ("61ef0b09583f74d02b7cbd488f6cf463d24f1ffc","20261228220000_school_events.sql"),
))
SHARED_VERIFIER=git_blob_manifest((
    ("a410c930c878be1bdbf0ac53f7ce89507bec6ddd",
     "scripts/preflight-supabase-demo.py"),
    ("76c52d9b50bcb16574669cf88adcd7710b5b700f",
     "scripts/verify-demo-foundation.py"),
    ("a822b689f6fa1961bb0e24cfd8ef5a98df353d30",
     ".github/workflows/supabase-demo-apply.yml"),
))
B04_VERIFIER=SHARED_VERIFIER | git_blob_manifest((
    ("7ea635512c915124d2b5970aa50dbe30b3c0c92b",
     "scripts/apply-supabase-demo.py"),
))
B09_VERIFIER=SHARED_VERIFIER | git_blob_manifest((
    ("e4310649e27254fef8027d4b043398d3043903cd",
     "scripts/apply-supabase-demo.py"),
))
B10_VERIFIER=SHARED_VERIFIER | git_blob_manifest((
    ("4cd9cadc03502a3aca97d45a9e05d8c4a63a241a",
     "scripts/apply-supabase-demo.py"),
))
B05_DEMO_VERIFIER=SHARED_VERIFIER | git_blob_manifest((
    ("3ecff735d4e3287ecc63dad3f00b7c2960ae650e",
     "scripts/apply-supabase-demo.py"),
))
CRON_VERIFIER=SHARED_VERIFIER | git_blob_manifest((
    ("6467e17fdae765b5882e2aa6ce3ce4902472bdd6",
     "scripts/apply-supabase-demo.py"),
))
B11_VERIFIER=SHARED_VERIFIER | git_blob_manifest((
    ("e409741c75e382ee7bb83288c8994689ddd9da37",
     "scripts/apply-supabase-demo.py"),
))
B14_VERIFIER=SHARED_VERIFIER | git_blob_manifest((
    ("84cc82958eec217b07e03fd2a444f1ecea45b718","scripts/apply-supabase-demo.py"),
))
SCHEMA_CONTRACTS=((B04_SCHEMA,B04_VERIFIER),(B09_SCHEMA,B09_VERIFIER),(B10_SCHEMA,B10_VERIFIER),
                  (B05_DEMO_SCHEMA,B05_DEMO_VERIFIER),(CRON_SCHEMA,CRON_VERIFIER),(B11_SCHEMA,B11_VERIFIER),(B14_SCHEMA,B14_VERIFIER))

def identity(run):
    require(type(run.get("id")) is int and type(run.get("run_attempt")) is int
            and run["id"]>0 and run["run_attempt"]>0,"Malformed workflow run identity.")
    return run["id"],run["run_attempt"]

def workflow_path(run):
    return run["path"].split("@")[0]

def clean(run):
    require(run["repository"]["full_name"]==REPO and run["head_repository"]["full_name"]==REPO
            and run["head_branch"]=="main" and preview.SHA.fullmatch(run["head_sha"])
            and run["status"]=="completed" and run["conclusion"]=="success",
            "Not a successful same-repository protected-main workflow.")
    identity(run)

def jobs(run,expected,fetch):
    i,a=identity(run)
    payload=fetch(f"/actions/runs/{i}/attempts/{a}/jobs?per_page=100")
    rows=payload["jobs"]
    require(payload.get("total_count")==len(rows)==len(expected)
            and {job["name"] for job in rows}==set(expected)
            and all(job["status"]=="completed" and job["conclusion"]=="success" for job in rows),
            "Exact workflow gates missing, incomplete or failed.")

def latest_foundation(sha,fetch):
    query=urllib.parse.urlencode({"head_sha":sha,"branch":"main","per_page":20})
    rows=fetch("/actions/workflows/"+FOUNDATION+"/runs?"+query)["workflow_runs"]
    candidates=[r for r in rows if r.get("head_sha")==sha and r.get("head_branch")=="main"
                and r.get("event") in ("push","workflow_dispatch")
                and r.get("head_repository",{}).get("full_name")==REPO]
    require(bool(candidates),"No current protected-main Foundation validation.")
    run=max(candidates,key=lambda r:(r["run_number"],r["run_attempt"]))
    clean(run)
    require(workflow_path(run)==".github/workflows/"+FOUNDATION,"Wrong Foundation workflow.")
    jobs(run,foundation.REQUIRED,fetch)
    return run

def current_branch(sha,fetch):
    branch=fetch("/branches/main")
    require(branch["protected"] is True and branch["commit"]["sha"]==sha,"Stale/unprotected main; await the current Foundation.")

def production_environment(env,fetch):
    # GitHub may create an environment implicitly when a job references a
    # missing name. Prove the explicitly configured environment ID and an
    # exact main branch-only policy before the protected job is even queued.
    expected=env.get("PRODUCTION_ENVIRONMENT_ID","")
    require(re.fullmatch(r"[1-9][0-9]{0,19}",expected),
            "Automatic production is not activated: approved environment ID missing.")
    endpoint="/environments/"+urllib.parse.quote(PRODUCTION_ENVIRONMENT,safe="")
    try:
        configured=fetch(endpoint)
        policies=fetch(endpoint+"/deployment-branch-policies?per_page=100")
    except (OSError,ValueError,KeyError):
        raise release.ReleaseError("Dedicated production environment or branch policy unavailable; no automatic creation.") from None
    require(type(configured.get("id")) is int and configured["id"]==int(expected)
            and configured.get("name")==PRODUCTION_ENVIRONMENT
            and configured.get("deployment_branch_policy")=={"protected_branches":False,"custom_branch_policies":True},
            "Approved production environment identity or selected-branch policy changed.")
    # No wildcard/tag/second branch, delay or review rule: the user's chosen
    # automation is after reviewed main CI, not a manual approval each time.
    protection=configured.get("protection_rules")
    require(isinstance(protection,list) and len(protection)==1
            and protection[0].get("type")=="branch_policy",
            "Unexpected production environment protection rules.")
    rows=policies.get("branch_policies")
    require(policies.get("total_count")==1 and isinstance(rows,list) and len(rows)==1
            and rows[0].get("name")=="main" and rows[0].get("type")=="branch"
            and type(rows[0].get("id")) is int and rows[0]["id"]>0,
            "Production environment must allow exactly the main branch, not tags or wildcard policies.")
    return configured["id"],rows[0]["id"]


def supported_schema(sha,backend,fetch):
    tree=auto.migration_tree(fetch,sha)
    listing=fetch("/git/trees/"+tree)
    require(listing.get("sha")==tree and listing.get("truncated") is False
            and isinstance(listing.get("tree"),list),"Incomplete remote migration tree.")
    entries=listing["tree"]
    require(all(row.get("type")=="blob" and row.get("mode")=="100644"
                    and preview.SHA.fullmatch(row.get("sha","")) for row in entries),
            "Invalid migration tree entries.")
    actual={row["path"]:row["sha"] for row in entries}
    matches=[verifier for schema,verifier in SCHEMA_CONTRACTS if len(entries)==len(schema) and actual==schema]
    require(len(matches)==1,
            "Backend migration lineage not supported by approved schema verifier. Separate verification required.")
    # Do not trust the caller for tree equality; both references must name the same immutable lineage.
    require(auto.migration_tree(fetch,backend["head_sha"])==tree,
            "Verified backend migration tree differs from current main.")
    for file,digest in matches[0].items():
        for ref in (sha,backend["head_sha"]):
            result=fetch("/contents/"+file+"?"+urllib.parse.urlencode({"ref":ref}))
            require(result.get("type")=="file" and result.get("sha")==digest,
                    "Backend verifier version differs. Update reviewed schema contract and verify remotely before publication.")

def gate(env,event,fetch,include_evidence=False):
    sha=env["EXPECTED_SHA"]
    require(env.get("GITHUB_ACTIONS")=="true" and env["GITHUB_EVENT_NAME"]=="workflow_run"
            and env["GITHUB_REPOSITORY"]==REPO and env["GITHUB_REF"]=="refs/heads/main"
            and env["REF_PROTECTED"]=="true" and env["CREDENTIAL_SOURCE"]=="environment"
            and env["GITHUB_SHA"]==sha and preview.SHA.fullmatch(sha),
            "Automatic production requires protected main, exact SHA and dedicated environment.")
    current_branch(sha,fetch)
    environment_identity=production_environment(env,fetch)
    require(event["action"]=="completed","Not a completed workflow action.")
    trigger=event["workflow_run"];clean(trigger);i,a=identity(trigger)
    authoritative=fetch(f"/actions/runs/{i}/attempts/{a}");clean(authoritative)
    require(identity(authoritative)==(i,a)
            and all(authoritative[k]==trigger[k] for k in ("head_sha","head_branch","event","workflow_id","run_number"))
            and workflow_path(authoritative)==workflow_path(trigger),"Trigger attempt identity mismatch.")
    foundation_run=latest_foundation(sha,fetch)
    backend=auto.verify_backend(env,fetch)
    clean(backend)
    backend_path=workflow_path(backend)
    allowed_backends={(".github/workflows/"+APPLY,"workflow_dispatch"),
                      (".github/workflows/"+AUTO_APPLY,"workflow_run")}
    require((backend_path,backend["event"]) in allowed_backends,"Wrong remote verification workflow.")
    bi,ba=identity(backend)
    verified_backend=fetch(f"/actions/runs/{bi}/attempts/{ba}");clean(verified_backend)
    require(identity(verified_backend)==(bi,ba)
            and all(verified_backend[k]==backend[k] for k in ("head_sha","head_branch","event","workflow_id","run_number"))
            and workflow_path(verified_backend)==backend_path,"Backend verification attempt identity mismatch.")
    expected_backend_jobs={"apply","require-preflight"}
    if backend_path==".github/workflows/"+AUTO_APPLY:
        expected_backend_jobs.add("scope")
    jobs(verified_backend,expected_backend_jobs,fetch)
    supported_schema(sha,backend,fetch)
    if workflow_path(trigger)==".github/workflows/"+FOUNDATION:
        require(trigger["event"] in ("push","workflow_dispatch") and identity(foundation_run)==(i,a)
                and trigger["head_sha"]==sha,"Stale Foundation trigger.")
    elif (workflow_path(trigger),trigger["event"]) in allowed_backends:
        require(identity(backend)==(i,a) and workflow_path(trigger)==backend_path,
                "Stale approved remote verification trigger.")
    else:raise release.ReleaseError("Wrong automatic release trigger.")
    current_branch(sha,fetch)
    require(production_environment(env,fetch)==environment_identity,
            "Production environment changed while validating exact main.")
    if include_evidence:
        fi,fa=identity(foundation_run)
        return {"sha":sha,"foundationRun":fi,"foundationAttempt":fa,
                "backendRun":bi,"backendAttempt":ba,"triggerRun":i,"triggerAttempt":a,
                "environmentId":environment_identity[0],"environmentRuleId":environment_identity[1]}
    return sha

def reuse_current(fetch,sha,before):
    params={"projectId":preview.PROJECT,"limit":100,"meta-releaseSha":sha}
    matching=set();cursors=set()
    for _ in range(100):
        data=fetch("/v7/deployments?"+urllib.parse.urlencode(params))
        rows=data.get("deployments")
        require(isinstance(rows,list) and len(rows)<=100 and isinstance(data.get("pagination"),dict),
                "Malformed release deployment page.")
        for row in rows:
            ident=row.get("uid") or row.get("id")
            require(isinstance(ident,str) and re.fullmatch(r"dpl_[A-Za-z0-9]+",ident) and ident not in matching,
                    "Malformed or repeated exact release identity.")
            details=fetch("/v13/deployments/"+ident)
            require(details.get("id")==ident and details.get("projectId")==preview.PROJECT
                    and details.get("ownerId")==preview.TEAM and details.get("meta",{}).get("releaseSha")==sha,
                    "Exact release deployment metadata mismatch.")
            matching.add(ident)
            require(len(matching)<=1,"Multiple exact releases: inspect before retry.")
        cursor=data["pagination"].get("next")
        if cursor is None:break
        require(type(cursor) is int and cursor>0 and cursor not in cursors,"Invalid release deployment cursor.")
        cursors.add(cursor);params["until"]=cursor
    else:raise release.ReleaseError("Release deployment pagination bound exceeded.")
    if not matching:return False
    prod=before[0]
    require(matching=={prod},"Existing exact release is not serving production: inspect before retry.")
    details=fetch("/v13/deployments/"+prod)
    url="https://"+details["url"]
    aliases=release.check_deployment(details,preview.PROJECT,preview.TEAM,sha,prod,url)
    require("crescedia-demo.vercel.app" in aliases and release.smoke("https://crescedia-demo.vercel.app"),
            "Existing exact production HTTPS smoke failed: inspect, no retry.")
    return True

def provenance(env,event,fetch):
    evidence=gate(env,event,fetch,include_evidence=True)
    prebuilt.exact_name(env,target="production")
    return {"format":"boa-v3-production-1",**evidence,"main":env["GITHUB_SHA"],
            "run":int(env["GITHUB_RUN_ID"]),"attempt":int(env["GITHUB_RUN_ATTEMPT"])}


def build_inputs(env,sha,transfer):
    require(not any(env.get(k) for k in ("VERCEL_TOKEN","SUPABASE_ACCESS_TOKEN",
             "CRESCEDIA_PRODUCTION_VERCEL_TOKEN","ACTIONS_ID_TOKEN_REQUEST_TOKEN")),
            "Provider or OIDC credential present in production build job.")
    key=env.get("PUBLIC_SUPABASE_KEY","");prebuilt.approved_key(key)
    # Same vetted archive and independent scanner as Preview. The candidate
    # build container receives only source/result mounts and public config.
    secrets=[env.get(k,"") for k in ("GH_READ_TOKEN","GITHUB_TOKEN","ACTIONS_RUNTIME_TOKEN")]
    files=preview.candidate_source(sha,[v.encode() for v in secrets if v],sha)
    preview.scan_candidate(files)
    with tempfile.TemporaryDirectory(prefix="crescedia-production-build-") as tmp:
        root=Path(tmp);source=root/"source";source.mkdir();home=root/"home";home.mkdir()
        prebuilt.probe(source,home,files,key,env["PATH"],secrets,transfer,production=True)


def build(env,event):
    evidence=provenance(env,event,foundation.get)
    destination=Path(env["RUNNER_TEMP"])/prebuilt.exact_name(env,target="production")
    build_inputs(env,evidence["sha"],lambda output:prebuilt.pack(output,destination,evidence))
    require(provenance(env,event,foundation.get)==evidence,
            "Protected main or verified backend evidence changed during build.")


def proof(env):
    # This entry point is for a disposable, explicitly scoped PR proof only.
    # No Provider auth, deployment, artifact upload or remote schema action.
    sha=env["EXPECTED_SHA"]
    require(env.get("GITHUB_ACTIONS")=="true" and env["GITHUB_EVENT_NAME"]=="pull_request"
            and env["GITHUB_REPOSITORY"]==REPO and env["GITHUB_HEAD_REF"]=="ci/proof-vercel-prebuilt-production"
            and env["GITHUB_BASE_REF"]=="main" and preview.SHA.fullmatch(sha)
            and preview.git("rev-parse","HEAD").decode().strip()==sha,
            "Wrong disposable production proof context.")
    build_inputs(env,sha,lambda _:None)
    print("Cold authenticated-token-free --prod standalone BOA proof complete; no deployment.")


def verify_transfer(env,event):
    provenance(env,event,foundation.get)
    prebuilt.transfer_metadata(env,foundation.get,target="production")
    print("Same-run bounded production raw artifact metadata verified.")


def publish(env,event):
    check=lambda:provenance(env,event,foundation.get)
    evidence=check();sha=evidence["sha"]
    token=env.get("VERCEL_TOKEN","")
    require(bool(token) and not any(ch.isspace() for ch in token),
            "Dedicated protected automatic production credential missing; no fallback.")
    download=Path(env["RUNNER_TEMP"])/"crescedia-production-download"
    artifact=download/prebuilt.exact_name(env,target="production")
    require(download.is_dir() and not download.is_symlink() and set(download.iterdir())=={artifact},
            "Unexpected raw production artifact download contents.")
    prebuilt.verify_artifact(env,artifact,foundation.get,target="production")
    key=env.get("PUBLIC_SUPABASE_KEY","");prebuilt.approved_key(key)
    fetch=lambda p:release.api_get(p,token,preview.TEAM)
    release.verify_scope(preview.PROJECT,preview.TEAM,token,"team-automatic")
    before=preview.binding(fetch)

    def before_publish():
        require(check()==evidence,"Exact Foundation or backend evidence changed; await current release.")
        require(preview.binding(fetch)==before,"Production changed before publication; inspect.")
        require(check()==evidence,"Exact protected main evidence changed; await current release.")

    if reuse_current(fetch,sha,before):
        before_publish()
        print("Exact current production already verified; no deployment created.")
        return
    # Fresh trusted publisher checkout, provider auth only here. Pull is a
    # read-only remote config check; never execute app/package code. Verify
    # actual production public values match those used in the isolated build.
    cache=release.ROOT/".vercel"
    require(not cache.exists() and not cache.is_symlink(),"Stale production publisher cache.")
    with tempfile.TemporaryDirectory(prefix="crescedia-production-publish-home-") as home:
        cli_env={"PATH":env["PATH"],"HOME":home,"RUNNER_TEMP":env["RUNNER_TEMP"],"CI":"1","NO_COLOR":"1",
                 "VERCEL_TELEMETRY_DISABLED":"1","VERCEL_TOKEN":token,
                 "VERCEL_PROJECT_ID":preview.PROJECT,"VERCEL_ORG_ID":preview.TEAM}
        require(prebuilt.command(["node","--version"],release.ROOT,cli_env,60)=="v22.24.0","Wrong pinned publisher Node.")
        version=prebuilt.command(["vercel","--version"],release.ROOT,cli_env,60)
        require(re.search(r"(?<![\d.])69\.10\.0(?![\d.])",version),"Wrong pinned publisher CLI.")
        release.run_cli(["pull","--yes","--environment=production","--non-interactive"],
                        "Verify existing production project configuration",cli_env)
        release.safe_project_cache(preview.PROJECT,preview.TEAM)
        file,values=release.pulled_env()
        release.check_public(values)
        require(values["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]==key,
                "Live production public key differs from the exact isolated build.")
        oidc=values.get("VERCEL_OIDC_TOKEN","")
        file.write_text("".join(k+"="+values[k]+"\n" for k in sorted(release.PUBLIC)),encoding="utf-8")
        output=cache/"output"
        require(not output.exists() and not output.is_symlink(),"Unexpected pre-existing production output.")
        output.mkdir()
        prebuilt.unpack(artifact,output,evidence)
        release.build_scan([token,oidc,env["GH_READ_TOKEN"],env.get("ACTIONS_RUNTIME_TOKEN","")],output)
        before_publish()
        identifier,url=release.deploy_identity(release.run_cli(["deploy","--prebuilt","--prod","--non-interactive",
             "--no-retry","--meta","releaseSha="+sha,"--meta","sourceFormat="+evidence["format"]],
             "Publish verified isolated prebuilt production",cli_env))
    data=fetch("/v13/deployments/"+identifier)
    aliases=release.check_deployment(data,preview.PROJECT,preview.TEAM,sha,identifier,url)
    require(preview.binding(fetch)[0]==identifier and "crescedia-demo.vercel.app" in aliases,
            "Production target does not match exact deployment.")
    require(release.smoke("https://crescedia-demo.vercel.app"),
            "Canonical production HTTPS smoke failed after publication; inspect, do not retry blindly.")
    print("Automatic production exact SHA and canonical alias verified:",sha,identifier)


def inactive_native_trigger(env,event,fetch):
    trigger=event["workflow_run"]
    if workflow_path(trigger)!=".github/workflows/"+AUTO_APPLY:
        return False
    sha=env["EXPECTED_SHA"]
    require(env.get("GITHUB_ACTIONS")=="true" and env["GITHUB_EVENT_NAME"]=="workflow_run"
            and env["GITHUB_REPOSITORY"]==REPO and env["GITHUB_REF"]=="refs/heads/main"
            and env["REF_PROTECTED"]=="true" and env["GITHUB_SHA"]==sha
            and env["CREDENTIAL_SOURCE"]=="environment"
            and event["action"]=="completed" and trigger["event"]=="workflow_run"
            and trigger["head_sha"]==sha, "Wrong native release trigger.")
    current_branch(sha,fetch)
    clean(trigger);i,a=identity(trigger)
    meta=fetch("/actions/workflows/"+AUTO_APPLY)
    require(meta["path"]==".github/workflows/"+AUTO_APPLY and meta["state"]=="active"
            and meta["id"]==trigger["workflow_id"],"Wrong native workflow identity.")
    exact=fetch(f"/actions/runs/{i}/attempts/{a}");clean(exact)
    require(identity(exact)==(i,a)
            and all(exact[k]==trigger[k] for k in ("head_sha","head_branch","event","workflow_id","run_number"))
            and workflow_path(exact)==workflow_path(trigger),"Wrong native attempt.")
    if auto.activation_commit(fetch,sha)==sha: return False
    payload=fetch(f"/actions/runs/{i}/attempts/{a}/jobs?per_page=100")
    rows=payload["jobs"]
    wanted={"scope":"success","apply":"skipped","require-preflight":"skipped"}
    require(payload["total_count"]==len(rows)==3 and {j["name"]:j["conclusion"] for j in rows}==wanted
            and len({j["id"] for j in rows})==3
            and all(j["run_id"]==i and j["run_attempt"]==a and j["head_sha"]==sha and j["status"]=="completed" for j in rows),
            "Unverified inactive native jobs.")
    current_branch(sha,fetch)
    return True


def release_ready_output(ready):
    with open(os.environ["GITHUB_OUTPUT"],"a",encoding="utf-8") as out:
        out.write("release-ready="+("true" if ready else "false")+"\n")


def run(mode):
    env=dict(os.environ)
    if mode=="proof":
        proof(env);return
    event=auto.event_data(env)
    if mode=="prepare":
        if inactive_native_trigger(env,event,foundation.get):
            release_ready_output(False)
            print("No active native migration authorization; no release triggered.")
            return
        gate(env,event,foundation.get)
        release_ready_output(True)
        print("Exact protected-main Foundation and separately validated supported backend lineage approved.")
    elif mode=="build":build(env,event)
    elif mode=="verify-transfer":verify_transfer(env,event)
    else:publish(env,event)

def self_test():
    from unittest.mock import patch
    def reject(call):
        try:call()
        except (release.ReleaseError,KeyError,ValueError):return
        raise AssertionError("Expected automatic production refusal.")
    sha="b"*40;older="a"*40;tree="c"*40
    env={"GITHUB_ACTIONS":"true","GITHUB_EVENT_NAME":"workflow_run","GITHUB_REPOSITORY":REPO,
         "GITHUB_REF":"refs/heads/main","REF_PROTECTED":"true","CREDENTIAL_SOURCE":"environment",
         "GITHUB_SHA":sha,"EXPECTED_SHA":sha,"PRODUCTION_ENVIRONMENT_ID":"91"}
    common={"status":"completed","conclusion":"success","head_branch":"main","repository":{"full_name":REPO},
            "head_repository":{"full_name":REPO}}
    f={**common,"id":101,"run_attempt":2,"run_number":10,"event":"push","head_sha":sha,
       "workflow_id":41,"path":".github/workflows/"+FOUNDATION}
    b={**common,"id":81,"run_attempt":1,"run_number":7,"event":"workflow_dispatch","head_sha":older,
       "workflow_id":42,"path":".github/workflows/"+APPLY}
    event={"action":"completed","workflow_run":f}
    def job_data(names):
        return {"total_count":len(names),"jobs":[{"name":n,"status":"completed","conclusion":"success"} for n in names]}
    schema,verifier=B04_SCHEMA,B04_VERIFIER
    endpoint="/environments/"+PRODUCTION_ENVIRONMENT
    config={"id":91,"name":PRODUCTION_ENVIRONMENT,
            "deployment_branch_policy":{"protected_branches":False,"custom_branch_policies":True},
            "protection_rules":[{"type":"branch_policy","id":98}]}
    policy={"total_count":1,"branch_policies":[{"id":99,"name":"main","type":"branch"}]}
    def fetch(path):
        if path=="/branches/main":return {"protected":True,"commit":{"sha":sha}}
        if path==endpoint:return config
        if path==endpoint+"/deployment-branch-policies?per_page=100":return policy
        if path=="/actions/runs/101/attempts/2":return f
        if path=="/actions/runs/81/attempts/1":return b
        if path.startswith("/actions/workflows/"+FOUNDATION+"/runs?"):return {"workflow_runs":[f]}
        if path.startswith("/actions/workflows/"+APPLY+"/runs?"):return {"workflow_runs":[b]}
        if path.startswith("/actions/runs/101/attempts/2/jobs?"):return job_data(foundation.REQUIRED)
        if path.startswith("/actions/runs/81/attempts/1/jobs?"):return job_data({"apply","require-preflight"})
        if path.startswith("/git/commits/"):return {"sha":path.rsplit("/",1)[1],"tree":{"sha":"d"*40}}
        if path=="/git/trees/"+"d"*40:return {"sha":"d"*40,"truncated":False,"tree":[{"path":"supabase","type":"tree","mode":"040000","sha":"e"*40}]}
        if path=="/git/trees/"+"e"*40:return {"sha":"e"*40,"truncated":False,"tree":[{"path":"migrations","type":"tree","mode":"040000","sha":tree}]}
        if path=="/git/trees/"+tree:return {"sha":tree,"truncated":False,"tree":[
            {"path":name,"type":"blob","mode":"100644","sha":digest} for name,digest in schema.items()]}
        if path.startswith("/compare/"+older+"..."+sha):return {"status":"ahead","behind_by":0,
                                                                "merge_base_commit":{"sha":older},"base_commit":{"sha":older}}
        if path.startswith("/commits?"):return []
        if path.startswith("/contents/"):return {"type":"file","sha":verifier[path.removeprefix("/contents/").split("?",1)[0]]}
        raise AssertionError(path)
    assert gate(env,event,fetch)==sha
    native_run={**common,'id':82,'run_attempt':1,'run_number':8,'event':'workflow_run','head_sha':sha,
                'workflow_id':43,'path':'.github/workflows/'+AUTO_APPLY}
    native_event={'action':'completed','workflow_run':native_run}
    native_jobs=[{'name':n,'id':i,'run_id':82,'run_attempt':1,'head_sha':sha,'status':'completed','conclusion':'success'}
                 for i,n in enumerate(('scope','apply','require-preflight'),1)]
    inactive_jobs=[{**j,'conclusion':'success' if j['name']=='scope' else 'skipped'} for j in native_jobs]
    def native_fetch(path,rows=native_jobs,record=native_run):
        if path=='/actions/workflows/'+AUTO_APPLY:return {'path':'.github/workflows/'+AUTO_APPLY,'state':'active','id':43}
        if path=='/actions/runs/82/attempts/1':return record
        if path=='/actions/runs/82/attempts/1/jobs?per_page=100':return {'total_count':len(rows),'jobs':rows}
        return fetch(path)
    assert inactive_native_trigger(env,event,fetch) is False
    with patch.object(auto,'activation_commit',return_value=sha),patch.object(auto,'verify_backend',return_value=native_run):
        assert inactive_native_trigger(env,native_event,native_fetch) is False
        assert gate(env,native_event,native_fetch)==sha
        reject(lambda:gate(env,native_event,lambda p:native_fetch(p,rows=inactive_jobs)))
    with patch.object(auto,'activation_commit',return_value=older):
        assert inactive_native_trigger(env,native_event,lambda p:native_fetch(p,rows=inactive_jobs)) is True
        reject(lambda:inactive_native_trigger(env,native_event,native_fetch))
        stale={**native_event,'workflow_run':{**native_run,'head_sha':older}}
        reject(lambda:inactive_native_trigger(env,stale,native_fetch))
        reject(lambda:inactive_native_trigger(env,native_event,lambda p:native_fetch(p,rows=inactive_jobs,record={**native_run,'workflow_id':99})))
        reject(lambda:inactive_native_trigger(env,native_event,lambda p:native_fetch(p,rows=[{**inactive_jobs[0],'run_attempt':2},*inactive_jobs[1:]])))
        reject(lambda:inactive_native_trigger(env,native_event,lambda p:native_fetch(p,rows=inactive_jobs[:2])))
    with patch.object(auto,'activation_commit',return_value=sha),patch.object(auto,'verify_backend',return_value=b):
        reject(lambda:gate(env,native_event,native_fetch))

    assert gate(env,{"action":"completed","workflow_run":b},fetch)==sha
    assert production_environment(env,fetch)==(91,99)
    for invalid in ("", "0", "abc", "92", "091"):
        reject(lambda:gate({**env,"PRODUCTION_ENVIRONMENT_ID":invalid},event,fetch))
    def forbidden_environment(path):
        if path==endpoint:raise OSError("not found")
        return fetch(path)
    reject(lambda:gate(env,event,forbidden_environment))
    for patch_config in ({"id":92},{"name":"other"},{"deployment_branch_policy":None},
                         {"deployment_branch_policy":{"protected_branches":True,"custom_branch_policies":False}},
                         {"protection_rules":[]},{"protection_rules":[{"type":"required_reviewers"}]}):
        reject(lambda:gate(env,event,lambda p:{**config,**patch_config} if p==endpoint else fetch(p)))
    for patch_policy in ({"total_count":2},{"branch_policies":[]},
                         {"branch_policies":[{"id":99,"name":"main","type":"tag"}]},
                         {"branch_policies":[{"id":99,"name":"*","type":"branch"}]},
                         {"branch_policies":[{"id":99,"name":"main"}]}):
        reject(lambda:gate(env,event,lambda p:{**policy,**patch_policy} if p.startswith(endpoint+"/") else fetch(p)))
    # B09 must have its own exact verified lineage; a B04 verifier or run is never enough.
    schema,verifier=B09_SCHEMA,B09_VERIFIER
    assert gate(env,event,fetch)==sha
    assert gate(env,{"action":"completed","workflow_run":b},fetch)==sha
    verifier=B04_VERIFIER
    reject(lambda:gate(env,event,fetch))
    verifier=B09_VERIFIER
    def stale_backend(p):
        if p=="/git/commits/"+older:return {"sha":older,"tree":{"sha":"1"*40}}
        if p=="/git/trees/"+"1"*40:return {"sha":"1"*40,"truncated":False,"tree":[{"path":"supabase","type":"tree","mode":"040000","sha":"2"*40}]}
        if p=="/git/trees/"+"2"*40:return {"sha":"2"*40,"truncated":False,"tree":[{"path":"migrations","type":"tree","mode":"040000","sha":"3"*40}]}
        return fetch(p)
    reject(lambda:gate(env,event,stale_backend))
    reject(lambda:gate(env,event,lambda p:{**b,"head_sha":"9"*40} if p=="/actions/runs/81/attempts/1" else fetch(p)))
    reject(lambda:gate(env,event,lambda p:{"type":"file","sha":B04_VERIFIER["scripts/apply-supabase-demo.py"]} if p.startswith("/contents/scripts/apply-supabase-demo.py?") and p.endswith(older) else fetch(p)))
    # B10 extends B09 with three exact migrations and its reviewed hosted verifier.
    # A partial suffix, altered object, future migration or older verifier must fail.
    schema,verifier=B10_SCHEMA,B10_VERIFIER
    assert (len(B04_SCHEMA),len(B09_SCHEMA),len(B10_SCHEMA))==(11,12,15)
    assert gate(env,event,fetch)==sha
    assert gate(env,{"action":"completed","workflow_run":b},fetch)==sha
    reject(lambda:gate(env,event,stale_backend))
    for old in (B04_VERIFIER,B09_VERIFIER):
        verifier=old
        reject(lambda:gate(env,event,fetch))
    verifier=B10_VERIFIER
    for ref in (sha,older):
        reject(lambda:gate(env,event,lambda p:{"type":"file","sha":B09_VERIFIER["scripts/apply-supabase-demo.py"]}
                if p.startswith("/contents/scripts/apply-supabase-demo.py?") and p.endswith(ref) else fetch(p)))
    for name in set(B10_SCHEMA)-set(B09_SCHEMA):
        schema={k:v for k,v in B10_SCHEMA.items() if k!=name}
        reject(lambda:gate(env,event,fetch))
        schema={**B10_SCHEMA,name:"1"*40}
        reject(lambda:gate(env,event,fetch))
    schema={**B10_SCHEMA,"20261228213000_guardian_invite_delivery.sql":"1"*40}
    reject(lambda:gate(env,event,fetch))
    # Restricted B05 demo is exactly the verified 16-migration lineage.
    # Existing B10 remains publishable only with its original reviewed verifier;
    # a B05 checkout cannot publish on an applied B10-only schema.
    schema,verifier=B05_DEMO_SCHEMA,B05_DEMO_VERIFIER
    assert len(schema)==16 and set(schema)-set(B10_SCHEMA)=={"20261228213000_demo_invitation_limits.sql"}
    assert gate(env,event,fetch)==sha
    assert gate(env,{"action":"completed","workflow_run":b},fetch)==sha
    reject(lambda:gate(env,event,stale_backend))
    for old in (B04_VERIFIER,B09_VERIFIER,B10_VERIFIER):
        verifier=old
        reject(lambda:gate(env,event,fetch))
    verifier=B05_DEMO_VERIFIER
    for ref in (sha,older):
        reject(lambda:gate(env,event,lambda p:{"type":"file","sha":B10_VERIFIER["scripts/apply-supabase-demo.py"]}
                if p.startswith("/contents/scripts/apply-supabase-demo.py?") and p.endswith(ref) else fetch(p)))
    schema=B10_SCHEMA
    reject(lambda:gate(env,event,fetch))
    schema={**B05_DEMO_SCHEMA,"20261228213000_demo_invitation_limits.sql":"1"*40}
    reject(lambda:gate(env,event,fetch))
    schema={**B05_DEMO_SCHEMA,"20261228214000_task_materialization_cron.sql":"1"*40}
    reject(lambda:gate(env,event,fetch))
    # Cron is exact B05+214000, with its own exact verified hosted schema
    # contract. An earlier backend/changed verifier cannot publish this checkout.
    schema,verifier=CRON_SCHEMA,CRON_VERIFIER
    assert len(schema)==17 and set(schema)-set(B05_DEMO_SCHEMA)=={"20261228214000_task_generation_cron.sql"}
    assert gate(env,event,fetch)==sha
    assert gate(env,{"action":"completed","workflow_run":b},fetch)==sha
    reject(lambda:gate(env,event,stale_backend))
    for old in (B04_VERIFIER,B09_VERIFIER,B10_VERIFIER,B05_DEMO_VERIFIER):
        verifier=old
        reject(lambda:gate(env,event,fetch))
    verifier=CRON_VERIFIER
    for ref in (sha,older):
        reject(lambda:gate(env,event,lambda p:{"type":"file","sha":B05_DEMO_VERIFIER["scripts/apply-supabase-demo.py"]}
                if p.startswith("/contents/scripts/apply-supabase-demo.py?") and p.endswith(ref) else fetch(p)))
    schema=B05_DEMO_SCHEMA
    reject(lambda:gate(env,event,fetch))
    schema={**B10_SCHEMA,"20261228214000_task_generation_cron.sql":CRON_SCHEMA["20261228214000_task_generation_cron.sql"]}
    reject(lambda:gate(env,event,fetch))
    schema={**CRON_SCHEMA,"20261228214000_task_generation_cron.sql":"1"*40}
    reject(lambda:gate(env,event,fetch))
    schema={**CRON_SCHEMA,"20261228215000_unreviewed.sql":"1"*40}
    reject(lambda:gate(env,event,fetch))
    # Conditional B11 candidate (only after exact Cron integration).
    schema,verifier=B11_SCHEMA,B11_VERIFIER
    assert len(schema)==18 and set(schema)-set(CRON_SCHEMA)=={"20261228215000_rewards_redemptions.sql"}
    assert gate(env,event,fetch)==sha
    assert gate(env,{"action":"completed","workflow_run":b},fetch)==sha
    reject(lambda:gate(env,event,stale_backend))
    for old in (B04_VERIFIER,B09_VERIFIER,B10_VERIFIER,B05_DEMO_VERIFIER,CRON_VERIFIER):
        verifier=old
        reject(lambda:gate(env,event,fetch))
    verifier=B11_VERIFIER
    for ref in (sha,older):
        reject(lambda:gate(env,event,lambda p:{"type":"file","sha":CRON_VERIFIER["scripts/apply-supabase-demo.py"]}
                if p.startswith("/contents/scripts/apply-supabase-demo.py?") and p.endswith(ref) else fetch(p)))
    for invalid in (CRON_SCHEMA,{**B05_DEMO_SCHEMA,"20261228215000_rewards_redemptions.sql":B11_SCHEMA["20261228215000_rewards_redemptions.sql"]},
                    {**B11_SCHEMA,"20261228215000_rewards_redemptions.sql":"1"*40},{**B11_SCHEMA,"20261228216000_unreviewed.sql":"1"*40}):
        schema=invalid
        reject(lambda:gate(env,event,fetch))
    schema,verifier=B14_SCHEMA,B14_VERIFIER
    assert len(schema)==19 and set(schema)-set(B11_SCHEMA)=={"20261228220000_school_events.sql"}
    assert gate(env,event,fetch)==sha
    assert gate(env,{"action":"completed","workflow_run":b},fetch)==sha
    reject(lambda:gate(env,event,stale_backend))
    for old in (B04_VERIFIER,B09_VERIFIER,B10_VERIFIER,B05_DEMO_VERIFIER,CRON_VERIFIER,B11_VERIFIER):
        verifier=old
        reject(lambda:gate(env,event,fetch))
    verifier=B14_VERIFIER
    for invalid in ({**B14_SCHEMA,"20261228220000_school_events.sql":"1"*40},{**B11_SCHEMA,"20261228221000_school_events.sql":"1"*40},B11_SCHEMA):
        schema=invalid
        reject(lambda:gate(env,event,fetch))
    # A known prefix, extra future suffix or same-count changed blob is not a supported schema.
    schema=BASE_SCHEMA
    reject(lambda:gate(env,event,fetch))
    schema={**B09_SCHEMA,"20261228210000_task_completion.sql":"1"*40}
    reject(lambda:gate(env,event,fetch))
    schema={**B09_SCHEMA,"20261228200000_task_choices.sql":"2"*40}
    reject(lambda:gate(env,event,fetch))
    schema,verifier=B04_SCHEMA,B04_VERIFIER
    for key,value in (("REF_PROTECTED","false"),("GITHUB_REPOSITORY","fork/repo"),("GITHUB_REF","refs/heads/feature"),
                      ("GITHUB_EVENT_NAME","pull_request"),("CREDENTIAL_SOURCE","repository-temporary"),
                      ("GITHUB_SHA","f"*40),("EXPECTED_SHA","f"*40),("GITHUB_ACTIONS","false")):
        reject(lambda:gate({**env,key:value},event,fetch))
    for key,value in (("head_branch","feature"),("head_repository",{"full_name":"fork/repo"}),("event","pull_request"),
                      ("path",".github/workflows/other.yml"),("workflow_id",99),("conclusion","failure")):
        reject(lambda:gate(env,{"action":"completed","workflow_run":{**f,key:value}},fetch))
    reject(lambda:gate(env,event,lambda p:{"protected":True,"commit":{"sha":"f"*40}} if p=="/branches/main" else fetch(p)))
    reject(lambda:gate(env,event,lambda p:{"workflow_runs":[f,{**f,"run_attempt":3,"conclusion":"failure"}]} if p.startswith("/actions/workflows/"+FOUNDATION+"/") else fetch(p)))
    reject(lambda:gate(env,event,lambda p:{"total_count":100,"jobs":fetch(p)["jobs"]} if p.startswith("/actions/runs/101/attempts/2/jobs") else fetch(p)))
    reject(lambda:gate(env,event,lambda p:{"workflow_runs":[]} if p.startswith("/actions/workflows/"+APPLY+"/") else fetch(p)))
    reject(lambda:gate(env,event,lambda p:{"workflow_runs":[{**b,"conclusion":"failure"}]} if p.startswith("/actions/workflows/"+APPLY+"/") else fetch(p)))
    reject(lambda:gate(env,event,lambda p:{"sha":tree,"truncated":True,"tree":[]} if p=="/git/trees/"+tree else fetch(p)))
    def extra(p):
        if p=="/git/trees/"+tree:
            rows=fetch(p);return {**rows,"tree":rows["tree"]+[{"path":"20261228200000_task_choices.sql","type":"blob","mode":"100644","sha":"f"*40}]}
        return fetch(p)
    reject(lambda:gate(env,event,extra))
    reject(lambda:gate(env,event,lambda p:{"type":"file","sha":"f"*40} if p.startswith("/contents/") else fetch(p)))
    before=("dpl_fixture",{"crescedia-demo.vercel.app":"dpl_fixture"})
    details={"id":"dpl_fixture","projectId":preview.PROJECT,"ownerId":preview.TEAM,"target":"production",
             "readyState":"READY","prebuilt":True,"aliasAssigned":True,"meta":{"releaseSha":sha},
             "url":"crescedia-demo-fixture.vercel.app","alias":["crescedia-demo.vercel.app"]}
    def provider(p):
        return {"deployments":[details],"pagination":{"next":None}} if p.startswith("/v7/") else details
    with patch.object(release,"smoke",return_value=True):
        assert reuse_current(provider,sha,before)
        assert not reuse_current(lambda p:{"deployments":[],"pagination":{"next":None}},sha,before)
        reject(lambda:reuse_current(provider,sha,("dpl_other",{})))
        reject(lambda:reuse_current(lambda p:{**details,"readyState":"ERROR"} if p.startswith("/v13/") else provider(p),sha,before))
        reject(lambda:reuse_current(lambda p:{"deployments":[details,details],"pagination":{"next":None}},sha,before))
    reject(lambda:reuse_current(lambda p:{"deployments":[],"pagination":{"next":12}},sha,before))
    # Exact evidence is embedded in the raw tar and checked again at publish.
    artifact_env={**env,"GITHUB_RUN_ID":"91","GITHUB_RUN_ATTEMPT":"2"}
    expected=provenance(artifact_env,event,fetch)
    assert expected["sha"]==sha and expected["foundationRun"]==101 and expected["backendRun"]==81
    assert expected["format"]=="boa-v3-production-1" and expected["run"]==91
    assert expected["environmentId"]==91 and expected["environmentRuleId"]==99
    reject(lambda:provenance({**artifact_env,"GITHUB_RUN_ATTEMPT":"0"},event,fetch))
    # A provider credential or an OIDC request token must never enter the build job.
    with patch.object(prebuilt,"approved_key"),patch.object(preview,"candidate_source") as source:
        for forbidden in ("VERCEL_TOKEN","SUPABASE_ACCESS_TOKEN","CRESCEDIA_PRODUCTION_VERCEL_TOKEN","ACTIONS_ID_TOKEN_REQUEST_TOKEN"):
            reject(lambda:build_inputs({**artifact_env,forbidden:"fixture"},sha,lambda _:None))
        source.assert_not_called()
    # Publication orchestration cannot access provider on missing dedicated token.
    with patch(__name__+".provenance",return_value=expected),patch.object(release,"verify_scope") as scope:
        reject(lambda:publish(artifact_env,event));scope.assert_not_called()
    # Build output is not transferable when exact evidence moves (e.g. fresh backend run).
    with patch(__name__+".provenance",side_effect=[expected,{**expected,"backendRun":82}]), \
            patch(__name__+".build_inputs") as inputs:
        reject(lambda:build({**artifact_env,"RUNNER_TEMP":"/fixture"},event))
        assert inputs.call_count==1
    # Protected publisher receives only a validated raw artifact. An invalid
    # transfer must fail before any provider access; stale evidence after
    # extraction must fail before CLI publish even if pull already succeeded.
    with tempfile.TemporaryDirectory() as temporary:
        root=Path(temporary);download=root/"crescedia-production-download";download.mkdir()
        token_env={**artifact_env,"RUNNER_TEMP":temporary,"VERCEL_TOKEN":"fixture-token",
                   "GH_READ_TOKEN":"fixture-github-token","PUBLIC_SUPABASE_KEY":"fixture-public-key","PATH":"/fixture"}
        artifact=download/prebuilt.exact_name(token_env,target="production")
        artifact.write_bytes(b"fixture")
        with patch(__name__+".provenance",return_value=expected), \
                patch.object(prebuilt,"verify_artifact",side_effect=release.ReleaseError("bad transfer")), \
                patch.object(release,"verify_scope") as scope:
            reject(lambda:publish(token_env,event));scope.assert_not_called()
        checkout=root/"checkout";checkout.mkdir()
        values={"NEXT_PUBLIC_SUPABASE_URL":release.DEMO_URL,
                "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY":token_env["PUBLIC_SUPABASE_KEY"],
                "VERCEL_OIDC_TOKEN":"fixture-oidc"}
        env_file=checkout/".vercel/.env.production.local"
        def simulated_cli(args,stage,child,timeout=900):
            assert args==["pull","--yes","--environment=production","--non-interactive"]
            env_file.parent.mkdir();env_file.write_text("fixture")
            return ""
        with patch(__name__+".provenance",side_effect=[expected,{**expected,"backendRun":82}]), \
                patch.object(prebuilt,"verify_artifact"),patch.object(prebuilt,"approved_key"), \
                patch.object(release,"ROOT",checkout),patch.object(release,"verify_scope"), \
                patch.object(preview,"binding",return_value=before),patch(__name__+".reuse_current",return_value=False), \
                patch.object(prebuilt,"command",side_effect=["v22.24.0","69.10.0"]), \
                patch.object(release,"run_cli",side_effect=simulated_cli) as cli, \
                patch.object(release,"safe_project_cache"),patch.object(release,"pulled_env",return_value=(env_file,values)), \
                patch.object(release,"check_public"),patch.object(prebuilt,"unpack"),patch.object(release,"build_scan") as scanned:
            reject(lambda:publish(token_env,event))
            assert cli.call_count==1 and cli.call_args.args[0][0]=="pull"
            assert scanned.call_count==1 and values["VERCEL_OIDC_TOKEN"] not in env_file.read_text()
        # Exercise the complete protected production publish path with
        # synthetic CLI/API responses. No network or provider credential is used.
        deployed_id="dpl_publishedfixture"
        deployed_url="https://crescedia-demo-published-fixture.vercel.app"
        canonical="crescedia-demo.vercel.app"
        after=(deployed_id,{canonical:deployed_id})
        exact_deployment={"id":deployed_id,"projectId":preview.PROJECT,"ownerId":preview.TEAM,
                          "target":"production","readyState":"READY","prebuilt":True,"aliasAssigned":True,
                          "meta":{"releaseSha":sha},"url":deployed_url.removeprefix("https://"),"alias":[canonical]}
        ready_envelope=json.dumps({"status":"ok","deployment":{"id":deployed_id,"url":deployed_url,
                                                               "readyState":"READY","target":"production"}})
        expected_cli=["deploy","--prebuilt","--prod","--non-interactive","--no-retry",
                      "--meta","releaseSha="+sha,"--meta","sourceFormat="+expected["format"]]
        for case in ("success","binding-before","binding-after","alias-missing","wrong-sha","smoke-failure"):
            fresh=root/case;fresh.mkdir()
            local_env=fresh/".vercel/.env.production.local"
            cli_commands=[]
            def fixture_cli(args,stage,child,timeout=900):
                cli_commands.append(args)
                assert child["VERCEL_TOKEN"]==token_env["VERCEL_TOKEN"] and child["VERCEL_ORG_ID"]==preview.TEAM
                assert child["VERCEL_PROJECT_ID"]==preview.PROJECT and "GH_READ_TOKEN" not in child
                if args[0]=="pull":
                    assert args==["pull","--yes","--environment=production","--non-interactive"]
                    local_env.parent.mkdir();local_env.write_text("fixture")
                    return ""
                assert args==expected_cli
                return ready_envelope
            bindings=[before,before,after]
            if case=="binding-before":bindings[1]=("dpl_changed",{})
            if case=="binding-after":bindings[2]=("dpl_changed",{})
            data=dict(exact_deployment)
            if case=="alias-missing":data["alias"]=[]
            if case=="wrong-sha":data["meta"]={"releaseSha":"f"*40}
            with patch(__name__+".provenance",return_value=expected), \
                    patch.object(prebuilt,"verify_artifact") as transfer,patch.object(prebuilt,"approved_key"), \
                    patch.object(release,"ROOT",fresh),patch.object(release,"verify_scope") as scoped, \
                    patch.object(preview,"binding",side_effect=bindings) as binding,patch(__name__+".reuse_current",return_value=False), \
                    patch.object(prebuilt,"command",side_effect=["v22.24.0","69.10.0"]), \
                    patch.object(release,"run_cli",side_effect=fixture_cli),patch.object(release,"api_get",return_value=data) as api, \
                    patch.object(release,"safe_project_cache"),patch.object(release,"pulled_env",return_value=(local_env,values)), \
                    patch.object(release,"check_public"),patch.object(prebuilt,"unpack") as extracted, \
                    patch.object(release,"build_scan") as rescanned,patch.object(release,"smoke",return_value=case!="smoke-failure") as smoke:
                if case=="success":publish(token_env,event)
                else:reject(lambda:publish(token_env,event))
                scoped.assert_called_once_with(preview.PROJECT,preview.TEAM,token_env["VERCEL_TOKEN"],"team-automatic")
                transfer.assert_called_once_with(token_env,artifact,foundation.get,target="production")
                extracted.assert_called_once_with(artifact,fresh/".vercel/output",expected)
                rescanned.assert_called_once()
                assert values["VERCEL_OIDC_TOKEN"] not in local_env.read_text()
                if case=="binding-before":
                    assert len(cli_commands)==1 and binding.call_count==2
                    api.assert_not_called();smoke.assert_not_called()
                else:
                    assert len(cli_commands)==2 and cli_commands[1]==expected_cli
                    api.assert_called_once_with("/v13/deployments/"+deployed_id,token_env["VERCEL_TOKEN"],preview.TEAM)
                    if case in ("success","smoke-failure"):
                        smoke.assert_called_once_with("https://"+canonical)
                    else:smoke.assert_not_called()
                    assert binding.call_count==(2 if case=="wrong-sha" else 3)
    # Manual confirmation must not be bypassed by the new internal entrypoint.
    manual={"GITHUB_ACTIONS":"true","GITHUB_EVENT_NAME":"workflow_dispatch","GITHUB_REF":"refs/heads/main",
            "REF_PROTECTED":"true","GITHUB_SHA":sha,"EXPECTED_SHA":sha,"VERCEL_PROJECT_ID":preview.PROJECT,
            "VERCEL_ORG_ID":preview.TEAM,"VERCEL_TOKEN":"fixture-token","CREDENTIAL_SOURCE":"environment",
            "BACKEND_VALIDATED_SHA":sha,"RELEASE_CONFIRMATION":release.CONFIRM}
    with patch.object(release,"_release_stage") as stages:
        for field,value in (("GITHUB_EVENT_NAME","workflow_run"),("BACKEND_VALIDATED_SHA","f"*40),("RELEASE_CONFIRMATION","")):
            with patch.dict(os.environ,{**manual,field:value},clear=True): reject(lambda:release.main("publish"))
        stages.assert_not_called()
        with patch.dict(os.environ,manual,clear=True): release.main("publish")
        assert stages.call_count==1 and stages.call_args.args[:5]==("publish",sha,preview.PROJECT,preview.TEAM,"fixture-token")
    print("Automatic production gate, supported schema/version, stale attempts, duplicate, credential refusal, successful publication and canonical smoke tests passed.")

if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("mode",choices=("prepare","build","verify-transfer","publish","proof","self-test"));args=parser.parse_args()
    try:
        self_test() if args.mode=="self-test" else run(args.mode)
    except release.ReleaseError as exc:
        raise SystemExit(str(exc)) from None
    except Exception:
        raise SystemExit("Automatic production stopped; raw response withheld. Inspect before retry.") from None
