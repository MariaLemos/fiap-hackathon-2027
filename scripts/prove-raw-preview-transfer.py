"""Real isolated BOA raw transfer proof. No provider credential or deployment."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import re
import tarfile
import urllib.request
import tempfile
import sys
from importlib.util import spec_from_file_location, module_from_spec

spec=spec_from_file_location("prebuilt",Path(__file__).with_name("preview-prebuilt.py"))
prebuilt=module_from_spec(spec);sys.modules[spec.name]=prebuilt;spec.loader.exec_module(prebuilt)

REPO="MariaLemos/fiap-hackathon-2027"
LIMIT=1024*1024
SHA=re.compile(r"[a-f0-9]{40}")
DIGEST=re.compile(r"[a-f0-9]{64}")

def require(ok,message):
    if not ok: raise ValueError(message)

def decimal(value):
    require(isinstance(value,str) and re.fullmatch(r"[1-9][0-9]{0,19}",value), "Malformed numeric identity.")
    return int(value)

def context(env):
    require(env.get("GITHUB_ACTIONS")=="true" and env.get("GITHUB_EVENT_NAME")=="pull_request"
            and env.get("GITHUB_REPOSITORY")==REPO and env.get("GITHUB_HEAD_REF")=="ci/proof-vercel-prebuilt-preview"
            and env.get("GITHUB_BASE_REF")=="main", "Proof is restricted to dedicated PR.")
    require(not env.get("VERCEL_TOKEN") and not env.get("SUPABASE_ACCESS_TOKEN"),"Provider credential present.")
    require(SHA.fullmatch(env["EXPECTED_SHA"]) and SHA.fullmatch(env["GITHUB_SHA"]), "Missing expected SHA.")
    target=env["PROOF_TARGET"];require(target in ("preview","production"),"Unexpected proof target.")
    return {"format":"isolated-boa-real-proof-v1","target":target,"run":decimal(env["GITHUB_RUN_ID"]),
            "attempt":decimal(env["GITHUB_RUN_ATTEMPT"]),"prHead":env["EXPECTED_SHA"],"workflowSha":env["GITHUB_SHA"]}

def artifact_manifest(identity):
    common={"sha":identity["prHead"],"main":identity["workflowSha"],"run":identity["run"],"attempt":identity["attempt"],
            "foundationRun":1,"foundationAttempt":1}
    # Proof only: actual transfer context is verified independently. These
    # placeholder identifiers intentionally do NOT certify a remote schema or Foundation.
    if identity["target"]=="preview":
        return {"format":prebuilt.FORMAT,"pr":"29",**common}
    require(identity["target"]=="production","Unexpected artifact proof target.")
    return {"format":"boa-v3-production-1",**common,"backendRun":1,"backendAttempt":1,
            "triggerRun":1,"triggerAttempt":1}

def artifact_name(identity):
    return f"crescedia-{identity['target']}-{identity['run']}-{identity['attempt']}.tar"

def fixture(identity):
    data=json.dumps(identity,sort_keys=True,separators=(",",":")).encode()
    buf=io.BytesIO()
    with tarfile.open(fileobj=buf,mode="w:",format=tarfile.PAX_FORMAT) as archive:
        for name,content in (("manifest.json",data),("synthetic.txt",b"Synthetic fixture only; no application or secret.\n")):
            member=tarfile.TarInfo(name);member.mode=0o644;member.size=len(content)
            archive.addfile(member,io.BytesIO(content))
    value=buf.getvalue();require(0<len(value)<LIMIT,"Unexpected fixture size.")
    return value

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None

def get(path,token):
    require(re.fullmatch(r"/actions/(?:artifacts/[1-9][0-9]{0,19}|runs/[1-9][0-9]{0,19}/attempts/[1-9][0-9]{0,19})",path),
            "Unexpected API endpoint.")
    request=urllib.request.Request("https://api.github.com/repos/"+REPO+path,
        headers={"Authorization":"Bearer "+token,"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"},method="GET")
    with urllib.request.build_opener(NoRedirect).open(request,timeout=20) as response:
        require(response.status==200,"Unexpected GitHub API status.")
        raw=response.read(LIMIT+1)
        require(len(raw)<=LIMIT,"Oversized GitHub API metadata.")
        return json.loads(raw)

def digest_shape(value):
    return ("sha256:64-hex" if isinstance(value,str) and re.fullmatch(r"sha256:[a-f0-9]{64}",value)
            else "64-hex" if isinstance(value,str) and DIGEST.fullmatch(value) else "missing-or-other")

def verify_metadata(identity,ident,digest,run,artifact,size):
    require(run["id"]==identity["run"] and run["run_attempt"]==identity["attempt"]
            and run["event"]=="pull_request" and run["head_repository"]["full_name"]==REPO
            and run["head_sha"] in (identity["prHead"],identity["workflowSha"]), "Workflow run identity mismatch.")
    actual=artifact.get("workflow_run") or {}
    require(artifact["id"]==ident and artifact["name"]==artifact_name(identity) and artifact["expired"] is False
            and artifact["size_in_bytes"]==size and 0<size<=prebuilt.MAX_ARCHIVE
            and artifact["digest"]=="sha256:"+digest and actual["id"]==identity["run"]
            and actual["head_sha"]==run["head_sha"],"Raw artifact API metadata differs from expected shape.")

def run(mode,env):
    identity=context(env)
    name=artifact_name(identity)
    temp=Path(env["RUNNER_TEMP"])
    require(mode=="verify","Only transfer verification is supported; archive is produced by actual build.")
    ident=decimal(env["ARTIFACT_ID"]);digest=env["ARTIFACT_DIGEST"]
    token=env.get("GH_READ_TOKEN","");require(bool(token),"Read-only GitHub token unavailable.")
    run_data=get(f"/actions/runs/{identity['run']}/attempts/{identity['attempt']}",token)
    artifact=get(f"/actions/artifacts/{ident}",token)
    actual_name=artifact.get("name")
    safe_name=actual_name if isinstance(actual_name,str) and re.fullmatch(r"[A-Za-z0-9_.-]{1,200}",actual_name) else "<unexpected>"
    actual_run=artifact.get("workflow_run") or {}
    run_head=run_data.get("head_sha")
    relation=("PR head" if run_head==identity["prHead"] else "workflow checkout" if run_head==identity["workflowSha"] else "other")
    print("Actual sanitized API metadata:",json.dumps({"artifactId":artifact.get("id") if type(artifact.get("id")) is int else None,
        "name":safe_name,"size_in_bytes":artifact.get("size_in_bytes") if type(artifact.get("size_in_bytes")) is int else None,
        "actionDigestShape":digest_shape(digest),"apiDigestShape":digest_shape(artifact.get("digest")),
        "sameRun":actual_run.get("id")==identity["run"],"artifactHeadMatchesRun":actual_run.get("head_sha")==run_head,
        "runHeadRelation":relation,"expired":artifact.get("expired") if type(artifact.get("expired")) is bool else None}),flush=True)
    require(DIGEST.fullmatch(digest),"Unexpected upload action digest shape.")
    folder=temp/"crescedia-preview-download";path=folder/name
    require(folder.is_dir() and not folder.is_symlink() and set(folder.iterdir())=={path}
            and path.is_file() and not path.is_symlink(),"Unexpected raw artifact file.")
    verify_metadata(identity,ident,digest,run_data,artifact,path.stat().st_size)
    require(prebuilt.file_digest(path)==digest,"Raw transfer bytes/digest differ.")
    with tempfile.TemporaryDirectory(prefix="crescedia-proof-unpack-") as tmp:
        output=Path(tmp)/"output";output.mkdir()
        prebuilt.unpack(path,output,artifact_manifest(identity))
        prebuilt.release.build_scan([token],output)
        config=json.loads((output/"config.json").read_text(encoding="utf-8"))
        require(config.get("version")==3,"Actual BOA v3 config missing.")
    print("REAL RAW TRANSFER PROOF PASS: exact name, same run, authoritative head, API digest, size, bytes, manifest, safe BOA extraction and rescan.")

def self_test():
    identity={"format":"isolated-boa-real-proof-v1","target":"preview","run":91,"attempt":2,"prHead":"a"*40,"workflowSha":"b"*40}
    raw=fixture(identity);assert raw==fixture(identity);digest=hashlib.sha256(raw).hexdigest()
    assert artifact_manifest(identity)["format"]==prebuilt.FORMAT
    other={**identity,"target":"production"}
    assert artifact_manifest(other)["format"]=="boa-v3-production-1" and artifact_manifest(other)["backendRun"]==1
    assert artifact_name(other)=="crescedia-production-91-2.tar"
    run={"id":91,"run_attempt":2,"event":"pull_request","head_repository":{"full_name":REPO},"head_sha":identity["prHead"]}
    artifact={"id":19,"name":artifact_name(identity),"expired":False,"workflow_run":{"id":91,"head_sha":run["head_sha"]},
              "size_in_bytes":len(raw),"digest":"sha256:"+digest}
    verify_metadata(identity,19,digest,run,artifact,len(raw))
    def reject(r,a):
        try:verify_metadata(identity,19,digest,r,a,len(raw))
        except (ValueError,KeyError):return
        raise AssertionError("Expected proof refusal.")
    for k,v in (("id",18),("name","bad.tar"),("expired",True),("size_in_bytes",len(raw)+1),("digest","0"*64),
                ("workflow_run",{"id":90,"head_sha":run["head_sha"]}),
                ("workflow_run",{"id":91,"head_sha":"c"*40})):reject(run,{**artifact,k:v})
    for k,v in (("run_attempt",1),("event","push"),("head_sha","c"*40),("head_repository",{"full_name":"fork/repo"})):
        reject({**run,k:v},artifact)
    assert digest_shape(digest)=="64-hex" and digest_shape("sha256:"+digest)=="sha256:64-hex"
    print("Transfer metadata self-tests passed: deterministic tar, exact metadata and 11 negative cases.")

if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("mode",nargs="?",choices=("verify",))
    parser.add_argument("--self-test",action="store_true");args=parser.parse_args()
    try:
        if args.self_test:self_test()
        elif args.mode:run(args.mode,os.environ)
        else:raise ValueError("Explicit proof mode required.")
    except ValueError as error:raise SystemExit(str(error)) from None
    except Exception:raise SystemExit("Raw transfer proof stopped; raw response withheld.") from None
