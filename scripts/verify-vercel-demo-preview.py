"""Static, fail-closed contract for the isolated manual Vercel Preview workflow."""
import argparse
from copy import deepcopy
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = ROOT / ".github/workflows/vercel-demo-preview.yml"
GUARD = "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main' && github.ref_protected"
SCRIPT = "python3 scripts/preview-vercel-demo.py"
INPUTS = {"expected_sha", "pr_number", "backend_validated_sha", "preview_confirmation", "public_supabase_key"}
PROVIDER_ENV = {key.upper(): "${{ inputs." + key + " }}" for key in INPUTS | {"credential_source"}}
PROVIDER_ENV.update({"REF_PROTECTED": "${{ github.ref_protected }}", "GH_READ_TOKEN": "${{ github.token }}"})


def expect(condition):
    if not condition:
        raise ValueError("Unsafe manual Vercel Preview workflow contract")


def run_step(step, command, env, condition=None):
    keys = {"name", "run", "env"} | ({"if"} if condition else set())
    expect(set(step) == keys and isinstance(step["name"], str)
           and step["run"].strip() == command and step["env"] == env
           and (not condition or step["if"] == condition))


def verify(workflow):
    expect(set(workflow) == {"name", "on", "permissions", "concurrency", "jobs"})
    expect(set(workflow["on"]) == {"workflow_dispatch"})
    dispatch = workflow["on"]["workflow_dispatch"]
    expect(set(dispatch) == {"inputs"})
    inputs = dispatch["inputs"]
    expect(set(inputs) == INPUTS | {"credential_source"})
    for name in INPUTS:
        value = inputs[name]
        expect(set(value) == {"description", "required", "type"} and isinstance(value["description"], str)
               and value["required"] == "true" and value["type"] == "string")
    source = inputs["credential_source"]
    expect(set(source) == {"description", "required", "type", "default", "options"}
           and isinstance(source["description"], str) and source["required"] == "true"
           and source["type"] == "choice" and source["default"] == "environment"
           and source["options"] == ["environment", "repository-temporary"])
    expect(workflow["permissions"] == {"contents": "read", "actions": "read", "pull-requests": "read"})
    expect(workflow["concurrency"] == {"group": "crescedia-vercel-demo", "cancel-in-progress": "false", "queue": "max"})
    jobs = workflow["jobs"]
    expect(set(jobs) == {"preview", "require-preview"})
    job = jobs["preview"]
    expect(set(job) == {"if", "environment", "runs-on", "timeout-minutes", "steps"}
           and job["if"] == "${{ " + GUARD + " }}"
           and job["environment"] == "crescedia-vercel-preflight"
           and job["runs-on"] == "ubuntu-latest" and job["timeout-minutes"] == "25")
    steps = job["steps"]
    expect(len(steps) == 4)
    expect(steps[0] == {"uses": "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1",
                       "with": {"ref": "${{ github.sha }}", "persist-credentials": "false"}})
    expect(set(steps[1]) == {"name", "run"} and steps[1]["run"].strip() == SCRIPT + " --self-test")
    for i, source, secret in ((2, "environment", "CRESCEDIA_VERCEL_TOKEN"),
                              (3, "repository-temporary", "VERCEL_TOKEN")):
        run_step(steps[i], SCRIPT, {**PROVIDER_ENV, "VERCEL_TOKEN": "${{ secrets." + secret + " }}"},
                 "success() && inputs.credential_source == '" + source + "'")
        expect(str(workflow).count("${{ secrets." + secret + " }}") == 1)
    aggregate = jobs["require-preview"]
    expect(set(aggregate) == {"if", "needs", "runs-on", "timeout-minutes", "steps"}
           and aggregate["if"] == "always()" and aggregate["needs"] == ["preview"]
           and aggregate["runs-on"] == "ubuntu-latest" and aggregate["timeout-minutes"] == "2"
           and len(aggregate["steps"]) == 1)
    run_step(aggregate["steps"][0], '''case "$SOURCE" in
  environment|repository-temporary) test "$RESULT" = success ;;
  *) exit 1 ;;
esac''', {"RESULT": "${{ needs.preview.result }}", "SOURCE": "${{ inputs.credential_source }}"})


def self_test(workflow):
    verify(workflow)
    def reject(mutate):
        changed = deepcopy(workflow)
        mutate(changed)
        try:
            verify(changed)
        except (ValueError, KeyError, TypeError):
            return
        raise AssertionError("Expected unsafe preview workflow denial")
    reject(lambda w: w["on"].update({"pull_request_target": {}}))
    reject(lambda w: w["permissions"].update({"contents": "write"}))
    reject(lambda w: w["concurrency"].update({"group": "different"}))
    reject(lambda w: w["concurrency"].update({"cancel-in-progress": "true"}))
    reject(lambda w: w["concurrency"].pop("queue"))
    reject(lambda w: w["concurrency"].update({"queue": "single"}))
    reject(lambda w: w["on"]["workflow_dispatch"]["inputs"]["credential_source"].update({"default": "repository-temporary"}))
    reject(lambda w: w["jobs"]["preview"].update({"if": "true"}))
    reject(lambda w: w["jobs"]["preview"].pop("environment"))
    reject(lambda w: w["jobs"]["preview"].update({"environment": "unprotected"}))
    reject(lambda w: w["jobs"]["preview"].update({"continue-on-error": "true"}))
    reject(lambda w: w["jobs"]["preview"]["steps"][0]["with"].update({"ref": "${{ inputs.expected_sha }}"}))
    reject(lambda w: w["jobs"]["preview"]["steps"][0]["with"].update({"persist-credentials": "true"}))
    reject(lambda w: w["jobs"]["preview"]["steps"][1].update({"env": {"VERCEL_TOKEN": "${{ secrets.VERCEL_TOKEN }}"}}))
    reject(lambda w: w["jobs"]["preview"]["steps"][1].update({"if": "false"}))
    reject(lambda w: w["jobs"]["preview"]["steps"][2].update({"run": "git checkout $EXPECTED_SHA; " + SCRIPT}))
    reject(lambda w: w["jobs"]["preview"]["steps"][2].update({"run": SCRIPT + " || true"}))
    reject(lambda w: w["jobs"]["preview"]["steps"][3]["env"].update({"VERCEL_TOKEN": "${{ secrets.CRESCEDIA_VERCEL_TOKEN }}"}))
    reject(lambda w: w["jobs"]["preview"]["steps"][3]["env"].update({"REF_PROTECTED": "true"}))
    reject(lambda w: w["jobs"]["preview"]["steps"][3].pop("if"))
    reject(lambda w: w["jobs"]["preview"]["steps"][3].update({"continue-on-error": "true"}))
    reject(lambda w: w["jobs"]["preview"]["steps"].append({"run": "vercel deploy --prod"}))
    reject(lambda w: w["jobs"].pop("require-preview"))
    reject(lambda w: w["jobs"]["require-preview"]["steps"][0]["env"].update({"RESULT": "success"}))
    reject(lambda w: w["jobs"]["require-preview"]["steps"][0].update({"if": "false"}))
    print("Manual Vercel Preview workflow static/negative contract passed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    workflow = yaml.load(WORKFLOW.read_text(encoding="utf-8"), Loader=yaml.BaseLoader)
    if args.self_test:
        self_test(workflow)
    else:
        verify(workflow)
