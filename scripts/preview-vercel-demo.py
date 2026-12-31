#!/usr/bin/env python3
"""Protected-main-only source Preview; no candidate execution, production writes or config changes."""
import argparse
import base64
from datetime import datetime, timezone
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tarfile
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
def load(filename):
    spec = importlib.util.spec_from_file_location(filename, Path(__file__).with_name(filename + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

release = load("release-vercel-demo")
foundation = load("verify-demo-foundation")
require = release.require
REPO = foundation.REPO
TEAM = "team_ypOD7ljOd0f1jbmBPsgfsyFW"
PROJECT = "prj_rrr4nvL5pH1pX25bZU5bo1l41gKH"
PUBLIC_KEY_DIGEST = "f8c84b514b71b3038119bee747193852efff40d423d4668b6fdb8c0ba09fc193"
SYNTHETIC = "apps/web/.env.production"
MAX_ARCHIVE = 12_000_000
MAX_FILE = 4_000_000
MAX_FILES = 800
CONFIRM = "PUBLISH_CRESCEDIA_PREVIEW"
SHA = re.compile(r"[0-9a-f]{40}")
COPILOT = "copilot-pull-request-reviewer[bot]"

def gate(env, fetch, now=None):
    require(env["GITHUB_REPOSITORY"] == REPO and env["GITHUB_EVENT_NAME"] == "workflow_dispatch"
            and env["GITHUB_REF"] == "refs/heads/main" and env["REF_PROTECTED"] == "true",
            "Preview workflow must run from protected main.")
    source = env["CREDENTIAL_SOURCE"]
    require(source in ("environment", "repository-temporary"), "Invalid credential source.")
    if source == "repository-temporary":
        require((now or datetime.now(timezone.utc)) < foundation.TEMPORARY_CUTOFF, "Temporary credential expired.")
    main, sha = env["GITHUB_SHA"], env["EXPECTED_SHA"]
    require(SHA.fullmatch(main) and SHA.fullmatch(sha) and main != sha, "Invalid preview SHA.")
    require(env["PREVIEW_CONFIRMATION"] == CONFIRM and env["BACKEND_VALIDATED_SHA"] == sha,
            "Explicit preview and backend readiness approval required.")
    branch = fetch("/branches/main")
    require(branch["protected"] is True and branch["commit"]["sha"] == main, "Protected main changed.")
    pr_id = env["PR_NUMBER"]
    require(re.fullmatch(r"[1-9][0-9]{0,8}", pr_id), "Invalid PR number.")
    pr = fetch("/pulls/" + pr_id)
    head, base = pr["head"], pr["base"]
    name = head["ref"]
    require(pr["state"] == "open" and pr.get("draft") is False and pr.get("merged") is False
            and head["sha"] == sha and head["repo"]["full_name"] == REPO
            and base["repo"]["full_name"] == REPO and base["ref"] == "main"
            and name != "main" and re.fullmatch(r"[A-Za-z0-9._/-]{1,160}", name),
            "PR must be open, reviewed exact SHA, same repository, and target main.")
    # Foundation pull_request builds GitHub's synthetic merge result, not
    # necessarily the source head that is uploaded. Require current protected
    # main to be an ancestor, and reject CI runs against an older main.
    # https://docs.github.com/en/rest/commits/commits#compare-two-commits
    comparison = fetch("/compare/" + main + "..." + sha + "?per_page=1")
    require(comparison.get("status") == "ahead" and comparison.get("behind_by") == 0
            and comparison.get("merge_base_commit", {}).get("sha") == main
            and comparison.get("base_commit", {}).get("sha") == main,
            "Candidate does not contain current protected main; rebase and rerun CI.")
    # A submitted exact-head Copilot review is stronger than a request alone.
    # Do not interpret comment bodies; an authorized maintainer separately reviews.
    reviews = fetch("/pulls/" + pr_id + "/reviews?per_page=100")
    require(isinstance(reviews, list) and len(reviews) < 100, "Review list missing or paginated.")
    require(any(r.get("user", {}).get("login", "").lower() == COPILOT and r.get("commit_id") == sha
                and r.get("state") in ("COMMENTED", "APPROVED") for r in reviews),
            "Exact-head Copilot review missing.")
    query = urllib.parse.urlencode({"head_sha": sha, "branch": name, "event": "pull_request", "per_page": 20})
    runs = fetch("/actions/workflows/foundation.yml/runs?" + query)["workflow_runs"]
    trusted = [r for r in runs if r["head_sha"] == sha and r["head_branch"] == name
               and r["event"] == "pull_request" and r["head_repository"]["full_name"] == REPO
               and any(p.get("number") == int(pr_id) and p.get("head", {}).get("sha") == sha
                       and p.get("base", {}).get("sha") == main for p in r.get("pull_requests", []))]
    require(bool(trusted), "PR-specific Foundation run missing.")
    run = max(trusted, key=lambda r: (r["run_number"], r["run_attempt"]))
    require(run["status"] == "completed" and run["conclusion"] == "success", "Foundation not green.")
    jobs = fetch("/actions/runs/" + str(int(run["id"])) + "/attempts/" + str(int(run["run_attempt"])) + "/jobs?per_page=100")["jobs"]
    require(len(jobs) == len(foundation.REQUIRED) and {j["name"] for j in jobs} == foundation.REQUIRED
            and all(j["status"] == "completed" and j["conclusion"] == "success" for j in jobs),
            "Exact seven Foundation jobs required.")
    return sha

def git(*args):
    # No provider/GitHub secrets in subprocess; never checkout, execute or source candidate.
    result = subprocess.run(["git", "-C", str(ROOT), *args], env={"PATH": os.defpath + ":/usr/local/bin",
        "HOME": "/nonexistent", "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": "/dev/null",
        "GIT_TERMINAL_PROMPT": "0", "GIT_NO_REPLACE_OBJECTS": "1"},
        stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True, timeout=90)
    return result.stdout

def path_allowed(path):
    parts = path.split("/")
    require(len(path) <= 240 and all(re.fullmatch(r"[A-Za-z0-9_.@()\[\]+ -]+", p)
            and p not in (".", "..") for p in parts), "Unsafe source path.")
    for part in parts:
        low = part.lower()
        # Protected main has no repository-specific Gitleaks policy. Do not let
        # candidate source override the pinned scanner config or ignore list.
        require(not low.startswith(".gitleaks"), "Candidate-owned secret scan policy refused.")
        require(low not in {".git", ".gitmodules", ".vercel", ".now", ".next", "node_modules", ".npmrc",
                            ".netrc", ".ssh", ".aws", ".pypirc", ".temp", ".branches"}
                and not low.endswith((".pem", ".key", ".jks", ".keystore", ".p12", ".pfx", ".mobileprovision")),
                "Credential/build path refused.")
    require(not any(p.lower().startswith(".env") for p in parts)
            or path in ("apps/web/.env.example", "apps/mobile/.env.example"), "Unexpected dotenv path.")

def read_archive(raw, tree, secrets):
    require(len(raw) <= MAX_ARCHIVE and len(tree) <= MAX_FILES, "Source archive exceeds limit.")
    files = {}
    total = 0
    with tarfile.open(fileobj=io.BytesIO(raw), mode="r:") as archive:
        for member in archive:
            path = member.name.rstrip("/") if member.isdir() else member.name
            path_allowed(path)
            if member.isdir():
                continue
            require(member.isfile() and path in tree and path not in files and member.size <= MAX_FILE,
                    "Unexpected, duplicate, nonregular or oversized source file.")
            contents = archive.extractfile(member).read(MAX_FILE + 1)
            total += len(contents)
            require(len(contents) == member.size and total <= MAX_ARCHIVE, "Source size mismatch.")
            object_id = hashlib.sha1(b"blob " + str(len(contents)).encode() + b"\0" + contents).hexdigest()
            require(tree[path] == object_id, "Archive does not match exact tracked Git blob.")
            require(all(not value or (value not in contents and value not in path.encode()) for value in secrets),
                    "Credential marker found in candidate archive.")
            files[path] = contents
    require(set(files) == set(tree), "Archive omits tracked source.")
    for path in ("apps/web/.env.example", "apps/mobile/.env.example"):
        if path in files:
            lines = [line for line in files[path].decode().splitlines() if line and not line.startswith("#")]
            prefix = "NEXT" if path.startswith("apps/web/") else "EXPO"
            url = "http://127.0.0.1:54321" if prefix == "NEXT" else "http://10.0.2.2:54321"
            require(lines == [prefix + "_PUBLIC_SUPABASE_URL=" + url, prefix + "_PUBLIC_SUPABASE_PUBLISHABLE_KEY="], "Non-template dotenv value.")
    return files

def candidate_source(sha, secrets, main):
    git("fetch", "--no-tags", "--no-write-fetch-head", "https://github.com/" + REPO + ".git", sha)
    require(git("rev-parse", sha + "^{commit}").decode().strip() == sha, "Candidate commit identity mismatch.")
    # Independent local ancestry check; no source checkout or candidate execution.
    git("merge-base", "--is-ancestor", main, sha)
    # Candidate may not substitute the required CI workflow or secret scanner.
    for path in (".github/workflows/foundation.yml", ".github/workflows/android-foundation.yml", "scripts/check-secrets.sh",
                 "scripts/check-preflight.py", "scripts/verify-vercel-demo-preview.py"):
        require(git("rev-parse", sha + ":" + path) == git("rev-parse", main + ":" + path), "Candidate changed trusted validation code.")
    raw = git("ls-tree", "-rlz", sha)
    tree = {}
    total = 0
    for entry in raw.split(b"\0"):
        if not entry:
            continue
        meta, name = entry.split(b"\t", 1)
        mode, kind, digest, size = meta.decode().split()
        path = name.decode("utf-8")
        path_allowed(path)
        require(mode in ("100644", "100755") and kind == "blob" and SHA.fullmatch(digest)
                and path not in tree and len(tree) < MAX_FILES, "Unsafe tracked Git object.")
        require(size.isdecimal() and int(size) <= MAX_FILE, "Oversized tracked file.")
        total += int(size)
        require(total <= MAX_ARCHIVE - 2_000_000, "Tracked source exceeds limit.")
        tree[path] = digest
    # Git archive does not execute candidate. Verify every file against ls-tree to
    # reject export substitutions/ignore rules and archive path/link attacks.
    return read_archive(git("archive", "--format=tar", sha), tree, secrets)

def payload(files, key, sha, pr):
    require(hashlib.sha256(key.encode()).hexdigest() == PUBLIC_KEY_DIGEST
            and release.public_key_valid(key), "Supabase public demo key mismatch.")
    require(SYNTHETIC not in files and SHA.fullmatch(sha), "Source collision or invalid SHA.")
    # https://nextjs.org/docs/app/guides/environment-variables#environment-variable-load-order
    # next build uses .env.production; NEXT_PUBLIC variables are inlined.
    # https://vercel.com/docs/builds/build-features#ignored-files-and-folders
    # Ignored files are relevant to CLI only; REST explicitly sends the public file.
    # No project env settings change and no per-deployment env/build.env undocumented fields.
    extra = ("NEXT_PUBLIC_SUPABASE_URL=" + release.DEMO_URL + "\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=" + key + "\n").encode()
    entries = {**files, SYNTHETIC: extra}
    return {"name": release.PROJECT_NAME, "project": PROJECT,
            "meta": {"previewSha": sha, "previewPr": pr, "sourceFormat": "git-archive+public-next-env-v1"},
            "files": [{"file": p, "data": base64.b64encode(data).decode(), "encoding": "base64"}
                      for p, data in sorted(entries.items())]}

def api_post(body, token):
    # https://vercel.com/docs/rest-api/deployments/create-a-new-deployment
    # POST /v13/deployments: exact existing project + inline files; omitted target
    # explicitly selects Preview. No gitSource, custom env, alias or projectSettings.
    require(set(body) == {"name", "project", "meta", "files"} and body["project"] == PROJECT
            and body["name"] == release.PROJECT_NAME, "Unexpected deployment request.")
    encoded = json.dumps(body, separators=(",", ":")).encode()
    require(len(encoded) <= 17_000_000, "Source request exceeds limit.")
    req = urllib.request.Request("https://api.vercel.com/v13/deployments?teamId=" + TEAM,
        data=encoded, headers={"Authorization": "Bearer " + token, "Content-Type": "application/json",
        "Accept": "application/json"}, method="POST")
    try:
        with urllib.request.build_opener(release.NoRedirect()).open(req, timeout=90) as response:
            require(response.status == 200, "Unexpected deployment response.")
            raw = response.read(4_000_001)
        require(len(raw) <= 4_000_000, "Oversized deployment response.")
        return json.loads(raw)
    except urllib.error.HTTPError as error:
        raise release.ReleaseError("Preview create HTTP " + str(error.code) + "; do not retry before inspection.") from None
    except OSError:
        raise release.ReleaseError("Preview create transport failed; inspect before retry.") from None

def binding(fetch):
    project = fetch("/v9/projects/" + PROJECT)
    release.check_project(project, PROJECT, TEAM)
    domains = fetch("/v9/projects/" + PROJECT + "/domains?limit=100")
    release.check_domains(domains, PROJECT)
    release.check_env_metadata(fetch("/v10/projects/" + PROJECT + "/env"))
    target = project.get("targets", {}).get("production", {})
    prod = target.get("id")
    require(isinstance(prod, str) and re.fullmatch(r"dpl_[A-Za-z0-9]+", prod), "Existing production deployment required.")
    details = fetch("/v13/deployments/" + prod)
    require(details.get("id") == prod and details.get("target") == "production"
            and details.get("readyState") == "READY" and details.get("projectId") == PROJECT
            and details.get("ownerId") == TEAM and details.get("aliasAssigned") is True,
            "Existing production identity/readiness not verified.")
    aliases = details.get("alias")
    require(isinstance(aliases, list) and "crescedia-demo.vercel.app" in aliases
            and all(re.fullmatch(r"crescedia-demo(?:-[a-z0-9-]+)?\.vercel\.app", a) for a in aliases),
            "Production alias unavailable or outside scope.")
    mapping = {}
    for alias in sorted(set(aliases) | {d["name"] for d in domains["domains"]}):
        info = fetch("/v4/aliases/" + alias)
        require(info.get("alias") == alias and info.get("deploymentId") == prod,
                "Production alias target mismatch.")
        mapping[alias] = prod
    return prod, mapping

def check_preview(data, sha, pr, prod, identifier):
    require(data.get("id") == identifier and identifier != prod and data.get("projectId") == PROJECT
            and data.get("ownerId") == TEAM and data.get("target") in (None, "preview")
            and data.get("meta", {}).get("previewSha") == sha
            and data.get("meta", {}).get("previewPr") == pr and data.get("prebuilt") is not True
            and not data.get("customEnvironment"), "Preview deployment identity/target mismatch.")
    url = data.get("url", "")
    require(re.fullmatch(r"crescedia-demo-[a-z0-9-]+\.vercel\.app", url), "Unexpected preview URL.")
    return "https://" + url

def https_status(url):
    req = urllib.request.Request(url + "/foundation", headers={"Accept": "text/html"})
    try:
        with urllib.request.build_opener(release.NoRedirect()).open(req, timeout=30) as response:
            data = response.read(4_000_001)
            require(response.status == 200 and len(data) <= 4_000_000 and b"Hackathon 2027" in data,
                    "Preview HTTPS content not verified.")
            return "HTTPS page verified"
    except urllib.error.HTTPError as error:
        require(error.code == 401, "Unexpected preview HTTPS status.")
        return "HTTPS authentication required; Vercel member must sign in"

def verify_hobby(fetch, source):
    # A project-only credential cannot prove current team billing from historic
    # project deployment metadata. Both credential modes require live Hobby
    # read permission; no fallback to another token, paid plan or prior proof.
    require(source in ("environment", "repository-temporary"), "Unknown credential source.")
    try:
        team = fetch("/v2/teams/" + TEAM)
    except release.ReleaseError:
        raise release.ReleaseError("Selected credential cannot verify live Hobby team. Use an authorized team-read-capable token; no project-only fallback.") from None
    require(team.get("id") == TEAM and team.get("slug") == release.TEAM_SLUG
            and team.get("billing", {}).get("plan") == "hobby"
            and team.get("defaultContinuousUsageKind", "unmetered") in ("unmetered", "metered"),
            "Exact Hobby team could not be verified; no paid fallback.")


def main():
    env = os.environ
    sha = gate(env, foundation.get)
    key = env["PUBLIC_SUPABASE_KEY"]
    require(hashlib.sha256(key.encode()).hexdigest() == PUBLIC_KEY_DIGEST, "Wrong public demo key.")
    release.check_public({"NEXT_PUBLIC_SUPABASE_URL": release.DEMO_URL, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY": key})
    token = env["VERCEL_TOKEN"]
    require(bool(token), "Selected provider credential missing.")
    files = candidate_source(sha, [token.encode(), env["GH_READ_TOKEN"].encode()], env["GITHUB_SHA"])
    body = payload(files, key, sha, env["PR_NUMBER"])
    def fetch(path): return release.api_get(path, token, TEAM)
    verify_hobby(lambda path: release.api_get(path, token), env["CREDENTIAL_SOURCE"])
    before = binding(fetch)
    gate(env, foundation.get)  # recheck stale branch/main immediately before mutation
    result = api_post(body, token)
    identifier = result.get("id", "")
    require(re.fullmatch(r"dpl_[A-Za-z0-9]+", identifier) and identifier != before[0],
            "Unexpected deployment ID; inspect before retry.")
    print("Created separate preview deployment; ID:", identifier, flush=True)
    deadline = time.monotonic() + 1200
    while True:
        data = fetch("/v13/deployments/" + identifier)
        url = check_preview(data, sha, env["PR_NUMBER"], before[0], identifier)
        state = data.get("readyState")
        require(state in ("QUEUED", "INITIALIZING", "BUILDING", "READY"), "Preview not successful; inspect Vercel.")
        if state == "READY": break
        require(time.monotonic() < deadline, "Preview readiness timeout; inspect before retry.")
        time.sleep(15)
    require(binding(fetch) == before, "Production alias changed; inspect immediately.")
    require(not set(data.get("alias") or []) & set(before[1]), "Preview unexpectedly holds production alias.")
    status = https_status(url)
    print("Verified preview SHA:", sha, "| Production alias unchanged |", status, "|", url)

def self_test():
    # Only synthetic data; no network.
    def reject(fn):
        try: fn()
        except (release.ReleaseError, KeyError, ValueError): return
        raise AssertionError("Expected refusal")
    sha = "a"*40
    for path in ("../a", "/a", "x/../a", ".git/config", "a/.env.production", "a/key.pem", "a/.npmrc", "a\\b", ".gitleaks.toml", ".gitleaksignore", "a/.GITLEAKS.toml"):
        reject(lambda: path_allowed(path))
    for path in ("apps/web/.env.example", "apps/web/app/page.tsx", ".github/workflows/foundation.yml"):
        path_allowed(path)
    def archive(name, content=b"hello", link=False):
        buf = io.BytesIO()
        with tarfile.open(fileobj=buf, mode="w") as t:
            m = tarfile.TarInfo(name)
            if link: m.type=tarfile.SYMTYPE; m.linkname="safe"
            else: m.size=len(content)
            t.addfile(m, None if link else io.BytesIO(content))
        return buf.getvalue()
    digest = hashlib.sha1(b"blob 5\0hello").hexdigest()
    assert read_archive(archive("safe"), {"safe": digest}, []) == {"safe": b"hello"}
    reject(lambda: read_archive(archive("safe", link=True), {"safe": digest}, []))
    reject(lambda: read_archive(archive("safe"), {"safe": digest}, [b"hello"]))
    reject(lambda: read_archive(archive("safe"), {"safe":"b"*40}, []))
    reject(lambda: read_archive(archive("safe"), {"safe":digest,"extra":digest}, []))
    reject(lambda: payload({}, "private", sha, "1"))
    preview = {"id":"dpl_preview","projectId":PROJECT,"ownerId":TEAM,"target":None,"meta":{"previewSha":sha,"previewPr":"1"},
               "url":"crescedia-demo-test.vercel.app"}
    assert check_preview(preview, sha, "1", "dpl_prod", "dpl_preview").startswith("https://")
    for k,v in (("target","production"),("projectId","other"),("ownerId","other"),("meta",{}),("url","evil.com"),("prebuilt",True)):
        reject(lambda: check_preview({**preview,k:v},sha,"1","dpl_prod","dpl_preview"))
    main_sha="b"*40
    env={"GITHUB_REPOSITORY":REPO,"GITHUB_EVENT_NAME":"workflow_dispatch","GITHUB_REF":"refs/heads/main","REF_PROTECTED":"true",
         "CREDENTIAL_SOURCE":"environment","GITHUB_SHA":main_sha,"EXPECTED_SHA":sha,"PREVIEW_CONFIRMATION":CONFIRM,
         "BACKEND_VALIDATED_SHA":sha,"PR_NUMBER":"1"}
    pr={"state":"open","draft":False,"merged":False,"head":{"sha":sha,"repo":{"full_name":REPO},"ref":"feature/ui"},
        "base":{"repo":{"full_name":REPO},"ref":"main"}}
    run={"head_sha":sha,"head_branch":"feature/ui","event":"pull_request","head_repository":{"full_name":REPO},
         "pull_requests":[{"number":1,"head":{"sha":sha},"base":{"sha":main_sha}}],"run_number":1,"run_attempt":1,"status":"completed","conclusion":"success","id":1}
    def fixture(p=pr, r=run, review_sha=sha, comparison=None):
        def fetch(path):
            if path=="/branches/main": return {"protected":True,"commit":{"sha":main_sha}}
            if path=="/pulls/1": return p
            if path.startswith("/compare/"): return comparison if comparison is not None else {"status":"ahead","behind_by":0,
                    "merge_base_commit":{"sha":main_sha},"base_commit":{"sha":main_sha}}
            if path.startswith("/pulls/1/reviews?"): return [{"user":{"login":COPILOT},"commit_id":review_sha,"state":"COMMENTED"}]
            if path.startswith("/actions/workflows/foundation.yml/runs?"): return {"workflow_runs":[r]}
            if path.startswith("/actions/runs/1/attempts/1/jobs?"): return {"jobs":[{"name":n,"status":"completed","conclusion":"success"} for n in foundation.REQUIRED]}
            raise AssertionError("Unexpected test endpoint")
        return fetch
    assert gate(env,fixture())==sha
    reject(lambda: gate({**env,"EXPECTED_SHA":main_sha},fixture()))
    reject(lambda: gate({**env,"GITHUB_REF":"refs/heads/feature/ui"},fixture()))
    reject(lambda: gate({**env,"BACKEND_VALIDATED_SHA":main_sha},fixture()))
    reject(lambda: gate(env,fixture(p={**pr,"head":{**pr["head"],"repo":{"full_name":"fork/repo"}}})))
    reject(lambda: gate(env,fixture(r={**run,"conclusion":"failure"})))
    reject(lambda: gate(env,fixture(review_sha=main_sha)))
    reject(lambda: gate(env,fixture(r={**run,"pull_requests":[{"number":1,"head":{"sha":sha},"base":{"sha":"c"*40}}]})))
    reject(lambda: gate(env,fixture(r={**run,"pull_requests":[{"number":1}]})))
    reject(lambda: gate(env,fixture(comparison={"status":"diverged","behind_by":1,"merge_base_commit":{"sha":"c"*40},"base_commit":{"sha":main_sha}})))
    reject(lambda: gate(env,fixture(comparison={"status":"ahead","behind_by":0,"merge_base_commit":{"sha":"c"*40},"base_commit":{"sha":main_sha}})))
    hobby={"id":TEAM,"slug":release.TEAM_SLUG,"billing":{"plan":"hobby"}}
    for mode in ("environment","repository-temporary"):
        verify_hobby(lambda _:hobby,mode)
        reject(lambda: verify_hobby(lambda _:{**hobby,"billing":{"plan":"pro"}},mode))
        reject(lambda: verify_hobby(lambda _:{**hobby,"id":"other"},mode))
        def denied(_): raise release.ReleaseError("HTTP 403")
        reject(lambda: verify_hobby(denied,mode))
    reject(lambda: gate({**env,"CREDENTIAL_SOURCE":"repository-temporary"},fixture(),foundation.TEMPORARY_CUTOFF))
    print("Preview offline self-tests passed.")

if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--self-test",action="store_true")
    args=parser.parse_args()
    if args.self_test: self_test()
    else:
        try: main()
        except release.ReleaseError as error:
            print(str(error), file=sys.stderr)
            sys.exit(1)
        except Exception:
            print("Preview failed closed; raw response withheld. Inspect before retry.",file=sys.stderr)
            sys.exit(1)
