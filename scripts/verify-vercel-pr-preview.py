"""Exact static trust contract for automatic PR previews."""
import argparse
from copy import deepcopy
from pathlib import Path
import yaml

ROOT=Path(__file__).resolve().parents[1]
WORKFLOW=ROOT/".github/workflows/vercel-pr-preview.yml"
MAIN="github.ref == 'refs/heads/main' && github.ref_protected"
TRIGGER="github.event.workflow_run.event == 'pull_request' && github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.head_repository.full_name == github.repository && "+MAIN
SCRIPT="python3 scripts/auto-preview-vercel-demo.py "
CHECKOUT={"uses":"actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1",
          "with":{"ref":"${{ github.sha }}","persist-credentials":"false"}}
READ={"contents":"read","actions":"read","pull-requests":"read"}
GH={"REF_PROTECTED":"${{ github.ref_protected }}","GH_READ_TOKEN":"${{ github.token }}"}
PR={"PR_NUMBER":"${{ needs.prepare.outputs.pr }}","EXPECTED_SHA":"${{ needs.prepare.outputs.sha }}"}
SOURCE="environment"
URL="${{ steps.environment.outputs.url }}"

def expect(ok):
    if not ok:raise ValueError("Unsafe automatic PR Preview workflow contract")

def step(s,mode,env,condition=None,ident=None):
    expect(set(s)=={"name","env","run"}|({"if"} if condition else set())|({"id"} if ident else set())
           and s["env"]==env and s["run"].strip()==SCRIPT+mode
           and (not condition or s["if"]==condition) and (not ident or s["id"]==ident))

def verify(w):
    expect(set(w)=={"name","on","permissions","jobs"} and w["permissions"]=={}
           and w["on"]=={"workflow_run":{"workflows":["Foundation validation"],"types":["completed"]}})
    jobs=w["jobs"]
    expect(set(jobs)=={"prepare","publish","report"})
    p=jobs["prepare"]
    expect(set(p)=={"if","runs-on","timeout-minutes","permissions","outputs","steps"}
           and p["if"]=="${{ "+TRIGGER+" }}" and p["runs-on"]=="ubuntu-latest"
           and p["timeout-minutes"]=="5" and p["permissions"]==READ
           and p["outputs"]=={"pr":"${{ steps.gate.outputs.pr }}","sha":"${{ steps.gate.outputs.sha }}"}
           and len(p["steps"])==2 and p["steps"][0]==CHECKOUT)
    step(p["steps"][1],"prepare",{**GH,"CREDENTIAL_SOURCE":SOURCE},ident="gate")
    p=jobs["publish"]
    expect(set(p)=={"needs","if","runs-on","environment","timeout-minutes","concurrency","permissions","outputs","steps"}
           and p["needs"]==["prepare"] and p["if"]=="${{ "+MAIN+" && needs.prepare.result == 'success' }}"
           and p["runs-on"]=="ubuntu-latest" and p["environment"]=="crescedia-vercel-preflight"
           and p["timeout-minutes"]=="25" and p["concurrency"]=={"group":"crescedia-vercel-demo","cancel-in-progress":"false","queue":"max"}
           and p["permissions"]==READ and p["outputs"]=={"url":URL} and len(p["steps"])==3 and p["steps"][0]==CHECKOUT)
    step(p["steps"][1],"publish",{**GH,**PR,"PUBLIC_SUPABASE_KEY":"${{ vars.CRESCEDIA_PREVIEW_PUBLIC_SUPABASE_KEY }}",
         "CREDENTIAL_SOURCE":"environment","VERCEL_TOKEN":"${{ secrets.CRESCEDIA_VERCEL_TOKEN }}"},ident="environment")
    expect(str(w).count("${{ secrets.CRESCEDIA_VERCEL_TOKEN }}")==1
           and "secrets.VERCEL_TOKEN" not in str(w) and "vars.CRESCEDIA_PREVIEW_CREDENTIAL_SOURCE" not in str(w))
    barrier=p["steps"][2]
    expect(set(barrier)=={"name","env","run"} and barrier["env"]=={"URL":URL} and barrier["run"].strip()=='test -n "$URL"')
    p=jobs["report"]
    expect(set(p)=={"needs","if","runs-on","timeout-minutes","concurrency","permissions","steps"}
           and p["needs"]==["prepare","publish"] and p["if"]=="${{ always() && "+MAIN+" && needs.prepare.outputs.pr != '' && needs.prepare.outputs.sha != '' }}"
           and p["runs-on"]=="ubuntu-latest" and p["timeout-minutes"]=="5"
           and p["concurrency"]=={"group":"crescedia-preview-report-${{ needs.prepare.outputs.pr }}","cancel-in-progress":"false","queue":"max"}
           and p["permissions"]=={"contents":"read","actions":"read","pull-requests":"write"} and len(p["steps"])==2 and p["steps"][0]==CHECKOUT)
    step(p["steps"][1],"report",{**GH,**PR,"PUBLISH_RESULT":"${{ needs.publish.result }}","PREVIEW_URL":"${{ needs.publish.outputs.url }}"})

def self_test(w):
    verify(w)
    def reject(change):
        candidate=deepcopy(w);change(candidate)
        try:verify(candidate)
        except (KeyError,TypeError,ValueError):return
        raise AssertionError("Expected automatic workflow denial")
    reject(lambda c:c["on"].update({"pull_request_target":{}}))
    reject(lambda c:c["permissions"].update({"contents":"write"}))
    reject(lambda c:c["jobs"]["prepare"].update({"if":"true"}))
    reject(lambda c:c["jobs"]["prepare"]["steps"][0]["with"].update({"ref":"${{ github.event.workflow_run.head_sha }}"}))
    reject(lambda c:c["jobs"]["prepare"]["steps"][1]["env"].update({"VERCEL_TOKEN":"${{ secrets.VERCEL_TOKEN }}"}))
    reject(lambda c:c["jobs"]["publish"].pop("environment"))
    reject(lambda c:c["jobs"]["publish"].update({"if":"true"}))
    reject(lambda c:c["jobs"]["publish"]["concurrency"].update({"group":"different"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][1].update({"run":"vercel deploy --prod"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][1]["env"].update({"CREDENTIAL_SOURCE":"repository-temporary"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][2].update({"if":"false"}))
    reject(lambda c:c["jobs"]["report"]["steps"][1]["env"].update({"VERCEL_TOKEN":"${{ secrets.VERCEL_TOKEN }}"}))
    reject(lambda c:c["jobs"]["report"]["permissions"].update({"contents":"write"}))
    reject(lambda c:c["jobs"].pop("report"))
    reject(lambda c:c["jobs"]["publish"]["concurrency"].pop("queue"))
    reject(lambda c:c["jobs"]["report"].pop("concurrency"))
    reject(lambda c:c["jobs"]["report"]["concurrency"].update({"group":"unrelated"}))
    reject(lambda c:c["jobs"]["report"]["concurrency"].update({"queue":"single"}))
    reject(lambda c:c["jobs"]["report"]["permissions"].pop("actions"))
    reject(lambda c:c["jobs"]["publish"]["steps"][1]["env"].update({"VERCEL_TOKEN":"${{ secrets.VERCEL_TOKEN }}"}))
    reject(lambda c:c["jobs"]["prepare"]["steps"][1]["env"].update({"CREDENTIAL_SOURCE":"${{ vars.CRESCEDIA_PREVIEW_CREDENTIAL_SOURCE }}"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][1]["env"].update({"PUBLIC_SUPABASE_KEY":"${{ secrets.SUPABASE_ACCESS_TOKEN }}"}))
    print("Automatic PR Preview workflow static contract and 22 negative tests passed.")

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--self-test",action="store_true");a=p.parse_args()
    w=yaml.load(WORKFLOW.read_text(),Loader=yaml.BaseLoader)
    if a.self_test:self_test(w)
    else:verify(w)
