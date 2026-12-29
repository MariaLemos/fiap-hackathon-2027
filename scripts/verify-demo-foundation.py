#!/usr/bin/env python3
"""Validate protected main and exact-SHA Foundation without deploy credentials."""
import argparse
import json
import os
import re
import sys
import urllib.request
import urllib.parse

REPO = "MariaLemos/fiap-hackathon-2027"
REQUIRED = {"preflight-security-and-syntax", "documentation", "local-pgtap",
            "workspace-install", "native-unit", "android / android-maestro", "ci-required"}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def require(condition):
    if not condition:
        raise ValueError("gate")


def get(path):
    req = urllib.request.Request("https://api.github.com/repos/" + REPO + path,
        headers={"Authorization": "Bearer " + os.environ["GH_READ_TOKEN"],
                 "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}, method="GET")
    with urllib.request.build_opener(NoRedirect).open(req, timeout=20) as response:
        require(response.status == 200)
        raw = response.read(4_000_001)
        require(len(raw) <= 4_000_000)
        return json.loads(raw)


def verify(env, fetch):
    sha = env["EXPECTED_SHA"]
    require(re.fullmatch("[0-9a-f]{40}", sha) is not None)
    require(env["GITHUB_EVENT_NAME"] == "workflow_dispatch")
    require(env["GITHUB_REPOSITORY"] == REPO)
    require(env["GITHUB_REF"] == "refs/heads/main" and env["REF_PROTECTED"] == "true")
    require(env["GITHUB_SHA"] == sha)
    branch = fetch("/branches/main")
    require(branch["protected"] is True and branch["commit"]["sha"] == sha)
    query = urllib.parse.urlencode({"head_sha": sha, "branch": "main", "per_page": 20})
    runs = fetch("/actions/workflows/foundation.yml/runs?" + query)["workflow_runs"]
    trusted = [run for run in runs if run["head_sha"] == sha and run["head_branch"] == "main"
               and run["event"] in ("push", "workflow_dispatch")
               and run["head_repository"]["full_name"] == REPO]
    require(bool(trusted))
    run = max(trusted, key=lambda r: (r["run_number"], r["run_attempt"]))
    require(run["status"] == "completed" and run["conclusion"] == "success")
    jobs = fetch("/actions/runs/" + str(int(run["id"])) + "/attempts/" + str(int(run["run_attempt"])) + "/jobs?per_page=100")["jobs"]
    for name in REQUIRED:
        matches = [job for job in jobs if job["name"] == name]
        require(len(matches) == 1 and matches[0]["status"] == "completed" and matches[0]["conclusion"] == "success")


def self_test():
    sha = "a" * 40
    env = {"EXPECTED_SHA": sha, "GITHUB_SHA": sha, "GITHUB_EVENT_NAME": "workflow_dispatch",
           "GITHUB_REPOSITORY": REPO, "GITHUB_REF": "refs/heads/main", "REF_PROTECTED": "true"}
    branch = {"protected": True, "commit": {"sha": sha}}
    run = {"id": 1, "run_number": 1, "run_attempt": 2, "head_sha": sha, "head_branch": "main",
           "event": "push", "head_repository": {"full_name": REPO}, "status": "completed", "conclusion": "success"}
    jobs = [{"name": n, "status": "completed", "conclusion": "success"} for n in REQUIRED]
    def fixture(b=branch, runs=None, js=None):
        def fetch(path):
            if path == "/branches/main": return b
            if path.startswith("/actions/workflows/foundation.yml/runs?"): return {"workflow_runs": runs if runs is not None else [run]}
            if path == "/actions/runs/1/attempts/2/jobs?per_page=100": return {"jobs": js if js is not None else jobs}
            raise AssertionError("Unexpected endpoint")
        return fetch
    def reject(e, f):
        try:
            verify(e, f)
        except (ValueError, KeyError):
            return
        raise AssertionError("Expected protected-main preflight denial")
    verify(env, fixture())
    for k, v in (("EXPECTED_SHA", "bad"), ("GITHUB_SHA", "b"*40), ("GITHUB_EVENT_NAME", "pull_request"),
                 ("GITHUB_REPOSITORY", "other/repo"), ("GITHUB_REF", "refs/heads/dev"), ("REF_PROTECTED", "false")):
        reject({**env, k:v}, fixture())
    reject(env, fixture(b={**branch, "protected": False}))
    reject(env, fixture(b={**branch, "commit": {"sha": "b"*40}}))
    reject(env, fixture(runs=[{**run, "event": "pull_request"}]))
    reject(env, fixture(runs=[{**run, "head_sha": "b"*40}]))
    reject(env, fixture(runs=[run, {**run, "run_number": 2, "conclusion": "failure"}]))
    reject(env, fixture(js=[j for j in jobs if j["name"] != "android / android-maestro"]))
    reject(env, fixture(js=[{**j, "conclusion": "skipped"} if j["name"] == "android / android-maestro" else j for j in jobs]))
    reject(env, fixture(js=jobs+[jobs[0]]))
    print("Demo Foundation gate self-tests passed (protected exact SHA, trusted run, required job refusals).")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        self_test()
    else:
        try:
            verify(os.environ, get)
            print("Protected main SHA and all seven Foundation jobs verified.")
        except Exception:
            print("Ref/SHA/Foundation gate failed; provider credential not used.", file=sys.stderr)
            sys.exit(1)
