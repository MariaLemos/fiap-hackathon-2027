"""Fail-closed static validator for the manual Vercel release workflow."""
import argparse
from copy import deepcopy
from pathlib import Path
import yaml

ROOT=Path(__file__).resolve().parents[1]
WORKFLOW=ROOT/".github/workflows/vercel-demo-release.yml"
GUARD="github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main' && github.ref_protected"
PUBLISH="inputs.operation == 'publish'"
GATE_ENV={"EXPECTED_SHA":"${{ inputs.expected_sha }}","REF_PROTECTED":"${{ github.ref_protected }}",
          "GH_READ_TOKEN":"${{ github.token }}","CREDENTIAL_SOURCE":"${{ inputs.credential_source }}"}


def expect(condition):
    if not condition:
        raise ValueError("Unsafe Vercel release workflow contract")


def run_step(step, command, env, condition=None):
    keys={"name","run","env"}|({"if"} if condition else set())
    expect(set(step)==keys and isinstance(step["name"],str) and step["run"].strip()==command
           and step["env"]==env and (not condition or step["if"]==condition))


def verify(workflow):
    expect(set(workflow)=={"name","on","permissions","concurrency","jobs"})
    expect(set(workflow["on"])=={"workflow_dispatch"})
    inputs=workflow["on"]["workflow_dispatch"]["inputs"]
    expect(set(inputs)=={"expected_sha","team_id","project_id","credential_source","operation","backend_validated_sha","release_confirmation"})
    expect(inputs["operation"]["default"]=="build-only" and inputs["operation"]["options"]==["build-only","publish"])
    expect(inputs["credential_source"]["default"]=="environment" and inputs["credential_source"]["options"]==["environment","repository-temporary"])
    expect(workflow["permissions"]=={"contents":"read","actions":"read"})
    expect(workflow["concurrency"]=={"group":"crescedia-vercel-demo","cancel-in-progress":"false","queue":"max"})
    jobs=workflow["jobs"]
    expect(set(jobs)=={"release-environment","release-temporary","require-release"})
    for name,source,secret,environment in (
        ("release-environment","environment","CRESCEDIA_VERCEL_TOKEN","crescedia-vercel-preflight"),
        ("release-temporary","repository-temporary","VERCEL_TOKEN","crescedia-vercel-preflight"),
    ):
        job=jobs[name]
        expect(set(job)==({"if","runs-on","timeout-minutes","steps"}|({"environment"} if environment else set())))
        expect(job["if"]=="${{ "+GUARD+" && inputs.credential_source == '"+source+"' }}")
        expect(job.get("environment")==environment and job["runs-on"]=="ubuntu-latest" and job["timeout-minutes"]=="35")
        steps=job["steps"]
        expect(len(steps)==8)
        expect(steps[0]=={"uses":"actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1",
                           "with":{"ref":"${{ github.sha }}","persist-credentials":"false"}})
        run_step(steps[1],"python3 scripts/verify-demo-foundation.py",GATE_ENV)
        run_step(steps[2],'''case "$OPERATION" in
  build-only) ;;
  publish) test "$RELEASE_CONFIRMATION" = "PUBLISH_CRESCEDIA_DEMO" && test "$BACKEND_VALIDATED_SHA" = "$EXPECTED_SHA" || exit 1 ;;
  *) exit 1 ;;
esac
python3 scripts/release-vercel-demo.py --self-test''',
            {"OPERATION":"${{ inputs.operation }}","EXPECTED_SHA":"${{ inputs.expected_sha }}",
             "BACKEND_VALIDATED_SHA":"${{ inputs.backend_validated_sha }}","RELEASE_CONFIRMATION":"${{ inputs.release_confirmation }}"})
        expect(steps[3]=={"uses":"actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1",
                           "with":{"node-version-file":".node-version"}})
        expect(set(steps[4])=={"name","run"} and steps[4]["run"].strip()=='''npm install --prefix "$RUNNER_TEMP/crescedia-vercel-tools" --no-save --no-package-lock pnpm@10.34.10 vercel@69.10.0
echo "$RUNNER_TEMP/crescedia-vercel-tools/node_modules/.bin" >> "$GITHUB_PATH"''')
        provider={"EXPECTED_SHA":"${{ inputs.expected_sha }}","REF_PROTECTED":"${{ github.ref_protected }}",
                  "VERCEL_ORG_ID":"${{ inputs.team_id }}","VERCEL_PROJECT_ID":"${{ inputs.project_id }}",
                  "CREDENTIAL_SOURCE":"${{ inputs.credential_source }}",
                  "VERCEL_TOKEN":"${{ secrets."+secret+" }}"}
        run_step(steps[5],"python3 scripts/release-vercel-demo.py --stage build",provider)
        run_step(steps[6],"python3 scripts/verify-demo-foundation.py",GATE_ENV,PUBLISH)
        run_step(steps[7],"python3 scripts/release-vercel-demo.py --stage publish",
                 {**provider,"BACKEND_VALIDATED_SHA":"${{ inputs.backend_validated_sha }}",
                  "RELEASE_CONFIRMATION":"${{ inputs.release_confirmation }}"},PUBLISH)
    aggregate=jobs["require-release"]
    expect(set(aggregate)=={"if","needs","runs-on","timeout-minutes","steps"}
           and aggregate["if"]=="always()" and aggregate["needs"]==["release-environment","release-temporary"]
           and aggregate["runs-on"]=="ubuntu-latest" and aggregate["timeout-minutes"]=="2"
           and len(aggregate["steps"])==1)
    run_step(aggregate["steps"][0],'''case "$SOURCE" in
  environment) test "$ENVIRONMENT_RESULT" = success && test "$TEMPORARY_RESULT" = skipped ;;
  repository-temporary) test "$TEMPORARY_RESULT" = success && test "$ENVIRONMENT_RESULT" = skipped ;;
  *) exit 1 ;;
esac''',
            {"SOURCE":"${{ inputs.credential_source }}",
             "ENVIRONMENT_RESULT":"${{ needs.release-environment.result }}",
             "TEMPORARY_RESULT":"${{ needs.release-temporary.result }}"})
    for secret in ("VERCEL_TOKEN","CRESCEDIA_VERCEL_TOKEN"):
        expect(str(workflow).count("${{ secrets."+secret+" }}")==2)


def self_test(workflow):
    def reject(mutator):
        changed=deepcopy(workflow);mutator(changed)
        try:
            verify(changed)
        except (ValueError,KeyError,TypeError):
            return
        raise AssertionError("Expected unsafe release denial")
    verify(workflow)
    reject(lambda w:w["concurrency"].pop("queue"))
    reject(lambda w:w["concurrency"].update({"queue":"single"}))
    reject(lambda w:w["concurrency"].update({"cancel-in-progress":"true"}))
    reject(lambda w:w["on"].update({"push":{}}))
    reject(lambda w:w["on"]["workflow_dispatch"]["inputs"]["operation"].update({"default":"publish"}))
    reject(lambda w:w["jobs"]["release-environment"].update({"if":"true"}))
    reject(lambda w:w["jobs"]["release-environment"].pop("environment"))
    reject(lambda w:w["jobs"]["release-temporary"].pop("environment"))
    reject(lambda w:w["jobs"]["release-temporary"].update({"environment":"unprotected"}))
    reject(lambda w:w["jobs"]["release-temporary"].update({"continue-on-error":"true"}))
    reject(lambda w:w["jobs"]["release-temporary"]["steps"][1].update({"if":"false"}))
    reject(lambda w:w["jobs"]["release-temporary"]["steps"][5]["env"].update({"VERCEL_TOKEN":"${{ secrets.CRESCEDIA_VERCEL_TOKEN }}"}))
    reject(lambda w:w["jobs"]["release-temporary"]["steps"][6].update({"if":"false"}))
    reject(lambda w:w["jobs"]["release-environment"]["steps"][7].pop("if"))
    reject(lambda w:w["jobs"].pop("require-release"))
    print("Manual Vercel release workflow static/negative contract passed.")


if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("--self-test",action="store_true");args=parser.parse_args()
    workflow=yaml.load(WORKFLOW.read_text(encoding="utf-8"),Loader=yaml.BaseLoader)
    if args.self_test:
        self_test(workflow)
    else:
        verify(workflow)
