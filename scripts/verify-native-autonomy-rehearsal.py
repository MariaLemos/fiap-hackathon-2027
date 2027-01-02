#!/usr/bin/env python3
"""Read-only native workflow_run proof. Not an authorization or schema verdict."""
import argparse
from copy import deepcopy
import hashlib
import json
import os
from pathlib import Path
import re
import sys
from urllib.parse import urlencode
from urllib.request import Request, build_opener, HTTPRedirectHandler

REPO = "MariaLemos/fiap-hackathon-2027"
SOURCE = ".github/workflows/foundation.yml"
REQUIRED = {"preflight-security-and-syntax", "documentation", "workspace-install",
            "native-unit", "local-pgtap", "android / android-maestro", "ci-required"}
WORKFLOW = Path(__file__).resolve().parents[1] / ".github/workflows/supabase-autonomy-rehearsal.yml"
WORKFLOW_SHA256 = "bef6dea5d574f991af6f4bc27eded104c95b2fbcc5ad18423c3c0b00644a5d13"


def require(condition):
    if not condition:
        raise ValueError("native provenance not verified")


def natural(value):
    require(type(value) is int and value > 0)
    return value


def sha(value):
    require(isinstance(value, str) and re.fullmatch("[0-9a-f]{40}", value) is not None)
    return value


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def get(path):
    req = Request("https://api.github.com/repos/" + REPO + path,
                  headers={"Authorization": "Bearer " + os.environ["GH_READ_TOKEN"],
                           "Accept": "application/vnd.github+json",
                           "X-GitHub-Api-Version": "2022-11-28"}, method="GET")
    with build_opener(NoRedirect).open(req, timeout=15) as response:
        require(response.status == 200)
        raw = response.read(4_000_001)
        require(len(raw) <= 4_000_000)
        return json.loads(raw)


def protected_main(fetch, commit):
    branch = fetch("/branches/main")
    require(branch["protected"] is True and branch["commit"]["sha"] == commit)


def same_run(run, event, workflow, commit):
    for k in ("id", "run_attempt", "run_number", "workflow_id"):
        require(natural(run[k]) == natural(event[k]))
    require(run["workflow_id"] == workflow)
    require(run["path"] == SOURCE and event["path"] == SOURCE)
    for candidate in (run, event):
        require(candidate["event"] == "push" and candidate["head_branch"] == "main")
        require(candidate["head_repository"]["full_name"] == REPO)
        require(candidate["head_sha"] == commit)
        require(candidate["status"] == "completed" and candidate["conclusion"] == "success")


def latest_source(fetch, history_path, event, workflow_id, commit):
    history = fetch(history_path)
    all_runs = history["workflow_runs"]
    require(history["total_count"] == len(all_runs) and 0 < len(all_runs) <= 100)
    eligible = [r for r in all_runs if r["event"] in ("push", "workflow_dispatch")
                and r["head_sha"] == commit and r["head_branch"] == "main"
                and r["head_repository"]["full_name"] == REPO]
    require(bool(eligible))
    require(len({natural(r["id"]) for r in eligible}) == len(eligible))
    latest = max(eligible, key=lambda r: (natural(r["run_number"]), natural(r["run_attempt"])))
    same_run(latest, event, workflow_id, commit)


def verify(env, payload, fetch):
    require(env["GITHUB_EVENT_NAME"] == "workflow_run" and payload["action"] == "completed")
    require(env["GITHUB_REPOSITORY"] == REPO and payload["repository"]["full_name"] == REPO)
    require(env["GITHUB_REF"] == "refs/heads/main" and env["REF_PROTECTED"] == "true")
    commit = sha(env["GITHUB_SHA"])
    protected_main(fetch, commit)
    event = payload["workflow_run"]
    run_id = natural(event["id"])
    attempt = natural(event["run_attempt"])
    workflow = fetch("/actions/workflows/foundation.yml")
    require(workflow["path"] == SOURCE and workflow["state"] == "active")
    workflow_id = natural(workflow["id"])
    run = fetch(f"/actions/runs/{run_id}")
    same_run(run, event, workflow_id, commit)
    query = urlencode({"head_sha": commit, "branch": "main", "per_page": 100})
    history_path = "/actions/workflows/foundation.yml/runs?" + query
    latest_source(fetch, history_path, event, workflow_id, commit)
    result = fetch(f"/actions/runs/{run_id}/attempts/{attempt}/jobs?per_page=100")
    jobs = result["jobs"]
    require(result["total_count"] == len(jobs) == len(REQUIRED))
    require({job["name"] for job in jobs} == REQUIRED)
    require(len({natural(job["id"]) for job in jobs}) == len(jobs))
    for job in jobs:
        require(job["run_id"] == run_id and job["run_attempt"] == attempt)
        require(job["head_sha"] == commit and job["status"] == "completed"
                and job["conclusion"] == "success")
    record = fetch("/git/commits/" + commit)
    require(record["sha"] == commit)
    tree = sha(record["tree"]["sha"])
    # Catch a rerun or protected-main change while inspecting jobs.
    same_run(fetch(f"/actions/runs/{run_id}"), event, workflow_id, commit)
    latest_source(fetch, history_path, event, workflow_id, commit)
    protected_main(fetch, commit)
    return {"kind": "native-origin-only-no-provider-no-effect", "sha": commit,
            "tree": tree, "source_run_id": run_id, "source_attempt": attempt,
            "required_jobs": len(REQUIRED)}


def check_contract():
    require(hashlib.sha256(WORKFLOW.read_bytes()).hexdigest() == WORKFLOW_SHA256)


def self_test():
    check_contract()
    commit, tree = "a" * 40, "b" * 40
    env = {"GITHUB_EVENT_NAME": "workflow_run", "GITHUB_REPOSITORY": REPO,
           "GITHUB_REF": "refs/heads/main", "REF_PROTECTED": "true", "GITHUB_SHA": commit}
    event = {"id": 42, "run_number": 7, "run_attempt": 2, "workflow_id": 5,
             "path": SOURCE, "event": "push", "head_branch": "main",
             "head_repository": {"full_name": REPO}, "head_sha": commit,
             "status": "completed", "conclusion": "success"}
    payload = {"action": "completed", "repository": {"full_name": REPO}, "workflow_run": event}
    history = "/actions/workflows/foundation.yml/runs?" + urlencode(
        {"head_sha": commit, "branch": "main", "per_page": 100})
    jobs_path = "/actions/runs/42/attempts/2/jobs?per_page=100"
    fixture = {"/branches/main": {"protected": True, "commit": {"sha": commit}},
               "/actions/workflows/foundation.yml": {"id": 5, "path": SOURCE, "state": "active"},
               "/actions/runs/42": deepcopy(event),
               history: {"total_count": 1, "workflow_runs": [deepcopy(event)]},
               jobs_path: {"total_count": len(REQUIRED), "jobs": [
                   {"id": i, "run_id": 42, "run_attempt": 2, "head_sha": commit,
                    "name": n, "status": "completed", "conclusion": "success"}
                   for i, n in enumerate(sorted(REQUIRED), 1)]},
               "/git/commits/" + commit: {"sha": commit, "tree": {"sha": tree}}}
    def run(e=env, p=payload, f=fixture):
        return verify(e, p, lambda path: deepcopy(f[path]))
    assert run()["tree"] == tree
    count = 0
    def reject(e=env, p=payload, f=fixture):
        nonlocal count
        try:
            run(e, p, f)
        except (ValueError, KeyError, TypeError):
            count += 1
            return
        raise AssertionError("unsafe source accepted")
    for key, val in [("GITHUB_EVENT_NAME", "workflow_dispatch"), ("GITHUB_REF", "refs/heads/feature"),
                     ("GITHUB_SHA", tree), ("REF_PROTECTED", "false"), ("GITHUB_REPOSITORY", "fork/repo")]:
        reject(e={**env, key: val})
    for key, val in [("event", "pull_request"), ("head_branch", "feature"), ("head_sha", tree),
                     ("head_repository", {"full_name": "fork/repo"}), ("path", ".github/workflows/fake.yml"),
                     ("workflow_id", 6), ("run_attempt", 1), ("id", True), ("conclusion", "failure")]:
        reject(p={**payload, "workflow_run": {**event, key: val}})
    for key, val in [("protected", False), ("commit", {"sha": tree})]:
        f = deepcopy(fixture); f["/branches/main"][key] = val; reject(f=f)
    for key, val in [("run_attempt", 3), ("status", "in_progress"), ("conclusion", "failure")]:
        f = deepcopy(fixture); f["/actions/runs/42"][key] = val; reject(f=f)
    for key, val in [("run_attempt", 1), ("head_sha", tree), ("conclusion", "skipped"),
                     ("run_id", 43), ("status", "in_progress")]:
        f = deepcopy(fixture); f[jobs_path]["jobs"][0][key] = val; reject(f=f)
    for change in ("duplicate", "missing", "pagination", "newer"):
        f = deepcopy(fixture)
        if change == "duplicate": f[jobs_path]["jobs"][0]["name"] = f[jobs_path]["jobs"][1]["name"]
        if change == "missing": f[jobs_path]["jobs"].pop(); f[jobs_path]["total_count"] -= 1
        if change == "pagination": f[history]["total_count"] = 101
        if change == "newer":
            f[history]["workflow_runs"].append({**event, "id": 43, "run_number": 8,
                                                 "event": "workflow_dispatch", "conclusion": "failure"})
            f[history]["total_count"] += 1
        reject(f=f)
    # Each scenario begins with the entire valid fixture. Change precisely
    # one response on its second read; the final guard, not the initial gate,
    # must be responsible for rejecting it.
    def reject_on_second_read(path, updated):
        nonlocal count
        reads = {}
        def fetch(read_path):
            reads[read_path] = reads.get(read_path, 0) + 1
            if read_path == path and reads[read_path] == 2:
                return deepcopy(updated)
            return deepcopy(fixture[read_path])
        try:
            verify(env, payload, fetch)
        except ValueError:
            assert reads.get(path) == 2, "failed before the final revalidation"
            assert reads.get(jobs_path) == 1, "failed before inspecting source jobs"
            count += 1
            return
        raise AssertionError("missing final revalidation: " + path)

    reject_on_second_read("/branches/main", {"protected": True, "commit": {"sha": tree}})
    reject_on_second_read("/actions/runs/42", {**event, "run_attempt": 3})
    newer_history = deepcopy(fixture[history])
    newer_history["workflow_runs"].append({**event, "id": 43, "run_number": 8,
                                            "event": "workflow_dispatch", "status": "in_progress",
                                            "conclusion": None})
    newer_history["total_count"] += 1
    reject_on_second_read(history, newer_history)
    print(f"Native rehearsal contract: positive + {count} negative cases passed; fixture only.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        self_test()
    else:
        try:
            check_contract()
            with open(os.environ["GITHUB_EVENT_PATH"], "rb") as f:
                raw = f.read(4_000_001)
                require(len(raw) <= 4_000_000)
                payload = json.loads(raw)
            print(json.dumps(verify(os.environ, payload, get), sort_keys=True))
        except Exception:
            print("Native read-only proof failed; no provider was accessed or mutation attempted.", file=sys.stderr)
            sys.exit(1)
