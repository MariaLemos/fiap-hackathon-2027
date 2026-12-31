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
import tempfile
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
SCANNER_URL = "https://github.com/gitleaks/gitleaks/releases/download/v8.28.0/gitleaks_8.28.0_linux_x64.tar.gz"
SCANNER_SHA256 = "a65b5253807a68ac0cafa4414031fd740aeb55f54fb7e55f386acb52e6a840eb"
MAX_SCANNER_ARCHIVE = 24_000_000
MAX_SCANNER_BINARY = 40_000_000

def gate(env, fetch, now=None, trigger=None):
    require(env["GITHUB_REPOSITORY"] == REPO and env["GITHUB_EVENT_NAME"] == ("workflow_run" if trigger else "workflow_dispatch")
            and env["GITHUB_REF"] == "refs/heads/main" and env["REF_PROTECTED"] == "true",
            "Preview workflow must run from protected main.")
    source = env["CREDENTIAL_SOURCE"]
    require(source in ("environment", "repository-temporary"), "Invalid credential source.")
    if source == "repository-temporary":
        require((now or datetime.now(timezone.utc)) < foundation.TEMPORARY_CUTOFF, "Temporary credential expired.")
    main, sha = env["GITHUB_SHA"], env["EXPECTED_SHA"]
    require(SHA.fullmatch(main) and SHA.fullmatch(sha) and main != sha, "Invalid preview SHA.")
    if trigger is None:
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
    if trigger is not None:
        require((run["id"], run["run_attempt"]) == trigger, "Stale triggering Foundation attempt.")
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
    require(not any(p.lower() in ("vercel.json", "now.json") for p in parts)
            or path == "apps/web/vercel.json", "Unexpected candidate deployment config.")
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
                 "scripts/check-preflight.py", "scripts/verify-vercel-demo-preview.py", "apps/web/vercel.json",
                 "apps/web/next.config.mjs", "scripts/verify-vercel-pr-preview.py",
                 "scripts/auto-preview-vercel-demo.py", ".github/workflows/vercel-pr-preview.yml", "scripts/preview-prebuilt.py"):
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

def install_scanner(destination, opener=urllib.request.urlopen):
    # Same pinned official free standalone scanner as check-secrets.sh.
    # No credentials in request, no execution until SHA256 and regular-member
    # validation. Never extract an archive path into the filesystem.
    request = urllib.request.Request(SCANNER_URL, headers={"Accept": "application/octet-stream"})
    try:
        with opener(request, timeout=45) as response:
            require(response.status == 200, "Pinned scanner download not successful.")
            raw = response.read(MAX_SCANNER_ARCHIVE + 1)
    except OSError:
        raise release.ReleaseError("Pinned scanner download unavailable.") from None
    require(len(raw) <= MAX_SCANNER_ARCHIVE and hashlib.sha256(raw).hexdigest() == SCANNER_SHA256,
            "Pinned scanner checksum mismatch.")
    with tarfile.open(fileobj=io.BytesIO(raw), mode="r:gz") as archive:
        members = [m for m in archive if m.name == "gitleaks"]
        require(len(members) == 1 and members[0].isfile() and 0 < members[0].size <= MAX_SCANNER_BINARY,
                "Pinned scanner binary archive invalid.")
        data = archive.extractfile(members[0]).read(MAX_SCANNER_BINARY + 1)
        require(len(data) == members[0].size, "Pinned scanner binary size mismatch.")
    destination.write_bytes(data)
    destination.chmod(0o700)


def scan_candidate(files, installer=install_scanner, runner=subprocess.run):
    # CI results alone are not proof that the exact head archive was scanned:
    # candidate CI scripts can alter their checkout. Scan verified source again
    # here from a fresh physical directory; no candidate code/config executed.
    with tempfile.TemporaryDirectory(prefix="crescedia-preview-scan-") as temporary:
        root = Path(temporary)
        source = root / "source"
        ignore = root / "ignore"
        source.mkdir()
        ignore.mkdir()
        binary = root / "gitleaks"
        require(len(files) <= MAX_FILES and sum(map(len, files.values())) <= MAX_ARCHIVE,
                "Candidate scan input too large.")
        for path, data in files.items():
            path_allowed(path)
            require(isinstance(data, bytes) and len(data) <= MAX_FILE, "Candidate scan source invalid.")
            target = source / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        installer(binary)
        # Embedded scanner default configuration; no environment-based config,
        # candidate ignore file, Git repository or provider credentials.
        command = [str(binary), "dir", "--redact=100", "--no-banner", "--exit-code=17",
                   "--log-level=error", "--ignore-gitleaks-allow", "--gitleaks-ignore-path", str(ignore), str(source)]
        try:
            result = runner(command, cwd=root, env={"PATH": os.defpath, "HOME": str(root),
                            "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": "/dev/null"},
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120, check=False)
        except (OSError, subprocess.SubprocessError):
            raise release.ReleaseError("Trusted candidate secret scanner unavailable.") from None
        require(result.returncode == 0, "Trusted candidate secret scan failed; raw findings withheld.")
    print("Verified exact candidate archive with pinned independent secret scanner; values omitted.")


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
        require(info.get("alias") == alias and info.get("deploymentId") == prod
                and info.get("projectId") == PROJECT,
                "Production alias target mismatch.")
        mapping[alias] = prod
    return prod, mapping

def check_preview(data, sha, pr, prod, identifier, prebuilt=False):
    require(data.get("id") == identifier and identifier != prod and data.get("projectId") == PROJECT
            and data.get("ownerId") == TEAM and data.get("target") in (None, "preview")
            and data.get("meta", {}).get("previewSha") == sha
            and data.get("meta", {}).get("previewPr") == pr
            and (data.get("prebuilt") is True and data.get("meta", {}).get("sourceFormat") == "boa-v3-preview-1"
                 if prebuilt else data.get("prebuilt") is not True)
            and not data.get("customEnvironment"), "Preview deployment identity/target mismatch.")
    url = data.get("url", "")
    require(re.fullmatch(r"crescedia-demo-[a-z0-9-]+\.vercel\.app", url), "Unexpected preview URL.")
    return "https://" + url

class PublicSmokeNoRedirect(urllib.request.HTTPRedirectHandler):
    """Expose public HTTP status/Location for verification, never follow."""
    def redirect_request(self, *args, **kwargs):
        return None


def exact_vercel_auth_redirect(expected, status, location):
    # Vercel Authentication on Standard Protection may return a login
    # redirect instead of 401. Accept ONLY the observed Vercel SSO shape,
    # and do not follow or expose the opaque nonce. This check is only for
    # the anonymous public HTTPS probe, never the authenticated provider API.
    require(status == 302 and isinstance(location, str) and 0 < len(location) <= 4096
            and not any(c.isspace() or ord(c) < 32 or ord(c) == 127 for c in location),
            "Unexpected preview HTTPS redirect.")
    try:
        target = urllib.parse.urlsplit(location)
        params = urllib.parse.parse_qsl(target.query, keep_blank_values=True,
                                        strict_parsing=True, max_num_fields=2)
    except (ValueError, UnicodeError):
        raise release.ReleaseError("Unexpected preview HTTPS redirect.") from None
    require(target.scheme == "https" and target.netloc == "vercel.com"
            and target.path == "/sso-api" and not target.fragment
            and len(params) == 2 and {name for name, _ in params} == {"url", "nonce"},
            "Unexpected preview HTTPS redirect.")
    values = dict(params)
    require(values["url"] == expected and re.fullmatch(r"[A-Za-z0-9_-]{64}", values["nonce"]),
            "Unexpected preview HTTPS authentication redirect target.")
    return "HTTPS Vercel authentication redirect verified; member must sign in"


def https_status(url):
    require(isinstance(url, str) and re.fullmatch(r"https://crescedia-demo-[a-z0-9-]+[.]vercel[.]app", url),
            "Unexpected preview HTTPS origin.")
    expected = url + "/foundation"
    # No cookies, Authorization header, provider token or redirect following.
    req = urllib.request.Request(expected, headers={"Accept": "text/html"})
    try:
        with urllib.request.build_opener(PublicSmokeNoRedirect()).open(req, timeout=30) as response:
            data = response.read(4_000_001)
            require(response.status == 200 and len(data) <= 4_000_000 and b"Hackathon 2027" in data,
                    "Preview HTTPS content not verified.")
            return "HTTPS page verified"
    except urllib.error.HTTPError as error:
        if error.code == 401:
            return "HTTPS authentication required; Vercel member must sign in"
        locations=error.headers.get_all("Location",[])
        require(len(locations)==1,"Unexpected preview HTTPS redirect.")
        return exact_vercel_auth_redirect(expected,error.code,locations[0])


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


def main(env=None, gate_check=gate, reuse=None):
    env = os.environ if env is None else env
    sha = gate_check(env, foundation.get)
    key = env["PUBLIC_SUPABASE_KEY"]
    require(hashlib.sha256(key.encode()).hexdigest() == PUBLIC_KEY_DIGEST, "Wrong public demo key.")
    release.check_public({"NEXT_PUBLIC_SUPABASE_URL": release.DEMO_URL, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY": key})
    token = env["VERCEL_TOKEN"]
    require(bool(token), "Selected provider credential missing.")
    files = candidate_source(sha, [token.encode(), env["GH_READ_TOKEN"].encode()], env["GITHUB_SHA"])
    scan_candidate(files)
    body = payload(files, key, sha, env["PR_NUMBER"])
    def fetch(path): return release.api_get(path, token, TEAM)
    verify_hobby(lambda path: release.api_get(path, token), env["CREDENTIAL_SOURCE"])
    before = binding(fetch)
    result = reuse(fetch, sha, env["PR_NUMBER"], before[0]) if reuse else None
    # Reuse can paginate provider history for a while. Recheck the exact PR,
    # current main, review/CI and backend gates *after* those reads, immediately
    # before the create decision. A stale head must not be published.
    gate_check(env, foundation.get)
    created = result is None
    if created:
        result = api_post(body, token)
    identifier = result.get("id", "")
    require(re.fullmatch(r"dpl_[A-Za-z0-9]+", identifier) and identifier != before[0],
            "Unexpected deployment ID; inspect before retry.")
    print(("Created" if created else "Reusing") + " separate preview deployment; ID:", identifier, flush=True)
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
    return url, status

def self_test():
    # Only synthetic data; no network.
    def reject(fn):
        try: fn()
        except (release.ReleaseError, KeyError, ValueError): return
        raise AssertionError("Expected refusal")
    # Actual public Vercel Authentication returns a 302 SSO redirect in
    # Standard Protection. Verify exact location shape without following.
    origin = "https://crescedia-demo-fixture.vercel.app"
    expected = origin + "/foundation"
    query = urllib.parse.urlencode({"nonce":"n"*64,"url":expected})
    sso = "https://vercel.com/sso-api?" + query
    assert "member must sign in" in exact_vercel_auth_redirect(expected,302,sso)
    for invalid in (
        "http://vercel.com/sso-api?" + query,
        "https://vercel.com.evil.example/sso-api?" + query,
        "https://vercel.com:443/sso-api?" + query,
        "https://other@vercel.com/sso-api?" + query,
        "//vercel.com/sso-api?" + query,
        "https://vercel.com/login?" + query,
        sso + "#fragment", sso + "&extra=1", sso + "&url=wrong",
        "https://vercel.com/sso-api?" + urllib.parse.urlencode({"nonce":"n"*63,"url":expected}),
        "https://vercel.com/sso-api?" + urllib.parse.urlencode({"nonce":"n"*64,"url":origin}),
        "https://vercel.com/sso-api?nonce=bad&url",
        "https://vercel.com/sso-api?nonce=" + "n"*64,
        sso + "\n",
    ):
        reject(lambda: exact_vercel_auth_redirect(expected,302,invalid))
    for status in (301,303,307,308,403,404):
        reject(lambda: exact_vercel_auth_redirect(expected,status,sso))
    assert PublicSmokeNoRedirect().redirect_request(None,None,None,None,None) is None
    reject(lambda: https_status("https://outside.example"))
    from email.message import Message
    from unittest.mock import patch
    headers=Message();headers.add_header("Location",sso)
    response=urllib.error.HTTPError(expected,302,"fixture",headers,None)
    with patch("urllib.request.build_opener") as opener:
        opener.return_value.open.side_effect=response
        assert "member must sign in" in https_status(origin)
        assert isinstance(opener.call_args.args[0],PublicSmokeNoRedirect)
        req=opener.return_value.open.call_args.args[0]
        assert req.full_url==expected and req.get_header("Authorization") is None and req.get_header("Cookie") is None
        assert opener.return_value.open.call_count==1
    headers.add_header("Location",sso)
    with patch("urllib.request.build_opener") as opener:
        opener.return_value.open.side_effect=urllib.error.HTTPError(expected,302,"fixture",headers,None)
        reject(lambda: https_status(origin))
    with patch("urllib.request.build_opener") as opener:
        opener.return_value.open.side_effect=urllib.error.HTTPError(expected,401,"fixture",Message(),None)
        assert "member must sign in" in https_status(origin)
    sha = "a"*40
    for path in ("../a", "/a", "x/../a", ".git/config", "a/.env.production", "a/key.pem", "a/.npmrc", "a\\b", ".gitleaks.toml", ".gitleaksignore", "a/.GITLEAKS.toml", "vercel.json", "apps/mobile/vercel.json", "apps/web/now.json"):
        reject(lambda: path_allowed(path))
    for path in ("apps/web/.env.example", "apps/web/app/page.tsx", ".github/workflows/foundation.yml", "apps/web/vercel.json"):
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
    # Exact orchestration regression: reuse may take many pages while main/PR
    # changes. Final gate must run after reuse and before any create call.
    from contextlib import ExitStack
    from unittest.mock import patch
    fixture_key="sb_publishable_fixture_only"
    fixture_env={"PUBLIC_SUPABASE_KEY":fixture_key,"VERCEL_TOKEN":"synthetic",
                 "GH_READ_TOKEN":"synthetic-gh","PR_NUMBER":"1","GITHUB_SHA":"b"*40,
                 "CREDENTIAL_SOURCE":"environment"}
    def orchestration(stale=False,reused=False):
        events=[]
        def gate_fixture(*_):
            events.append("gate")
            if stale and len([e for e in events if e=="gate"])>1:
                raise release.ReleaseError("Fixture stale PR after reuse")
            return sha
        def reuse_fixture(*_):
            events.append("reuse")
            return {"id":"dpl_preview"} if reused else None
        def create_fixture(*_):
            events.append("create")
            return {"id":"dpl_preview"}
        with ExitStack() as stack:
            for name,value in (
                ("PUBLIC_KEY_DIGEST",hashlib.sha256(fixture_key.encode()).hexdigest()),
                ("candidate_source",lambda *a:{}),("scan_candidate",lambda *a:None),
                ("verify_hobby",lambda *a:None),("binding",lambda *a:("dpl_prod",{})),
                ("api_post",create_fixture),("check_preview",lambda *a:"https://crescedia-demo-test.vercel.app"),
                ("https_status",lambda *a:"fixture HTTPS")):
                stack.enter_context(patch(__name__+"."+name,value))
            stack.enter_context(patch.object(release,"check_public",lambda *a:None))
            stack.enter_context(patch.object(release,"api_get",lambda *a:{"readyState":"READY","alias":[]}))
            if stale:
                reject(lambda: main(fixture_env,gate_fixture,reuse_fixture))
            else:
                assert main(fixture_env,gate_fixture,reuse_fixture)==("https://crescedia-demo-test.vercel.app","fixture HTTPS")
        return events
    assert orchestration(stale=True)==["gate","reuse","gate"]
    assert orchestration(stale=True,reused=True)==["gate","reuse","gate"]
    assert orchestration()==["gate","reuse","gate","create"]
    assert orchestration(reused=True)==["gate","reuse","gate"]

    # Scanner command/environment is independently exercised against materialized
    # exact source bytes. A real pinned-binary positive/negative probe is also
    # run separately during implementation validation; CI self-tests stay offline.
    from unittest.mock import patch
    def fake_installer(destination):
        assert not destination.exists()
        destination.write_bytes(b"fixture")
    def fake_runner(code):
        def run(command, cwd, env, stdout, stderr, timeout, check):
            assert command[0] == str(cwd / "gitleaks") and command[1] == "dir"
            assert "--ignore-gitleaks-allow" in command and "--redact=100" in command
            assert command[-2] == str(cwd/"ignore") and list((cwd/"ignore").iterdir()) == []
            assert command[-1] == str(cwd/"source") and (cwd/"source"/"safe").read_bytes() == b"hello"
            assert set(env) == {"PATH","HOME","GIT_CONFIG_NOSYSTEM","GIT_CONFIG_GLOBAL"}
            assert stdout == stderr == subprocess.DEVNULL and not check and timeout == 120
            return subprocess.CompletedProcess(command,code)
        return run
    with patch.dict(os.environ,{"VERCEL_TOKEN":"synthetic-secret","GH_READ_TOKEN":"synthetic-secret"}):
        scan_candidate({"safe":b"hello"},fake_installer,fake_runner(0))
        reject(lambda: scan_candidate({"safe":b"hello"},fake_installer,fake_runner(17)))
        reject(lambda: scan_candidate({"safe":b"hello"},fake_installer,fake_runner(1)))
    reject(lambda: scan_candidate({".gitleaks.toml":b"config"},fake_installer,fake_runner(0)))
    reject(lambda: scan_candidate({"vercel.json":b"config"},fake_installer,fake_runner(0)))
    # Download checksum is required before binary write (fixture never executable).
    class BadScannerResponse(io.BytesIO):
        status=200
    with tempfile.TemporaryDirectory() as td:
        destination=Path(td)/"scanner"
        reject(lambda: install_scanner(destination,lambda *a,**k:BadScannerResponse(b"wrong hash")))
        assert not destination.exists()

    # Exercise the complete mutation contract, not just a rejected key.
    # A synthetic publishable key is allowed only inside this offline fixture.
    fake_key = "sb_publishable_offline_fixture"
    with patch(__name__ + ".PUBLIC_KEY_DIGEST", hashlib.sha256(fake_key.encode()).hexdigest()):
        body = payload({"apps/web/page.tsx": b"source"}, fake_key, sha, "1")
        reject(lambda: payload({SYNTHETIC: b"collision"}, fake_key, sha, "1"))
    assert set(body) == {"name", "project", "meta", "files"}
    assert body["name"] == release.PROJECT_NAME and body["project"] == PROJECT
    assert body["meta"] == {"previewSha": sha, "previewPr": "1", "sourceFormat": "git-archive+public-next-env-v1"}
    assert len(body["files"]) == 2 and all(set(f) == {"file", "data", "encoding"} and f["encoding"] == "base64" for f in body["files"])
    assert {f["file"]: base64.b64decode(f["data"], validate=True) for f in body["files"]} == {
        "apps/web/page.tsx": b"source",
        SYNTHETIC: ("NEXT_PUBLIC_SUPABASE_URL=" + release.DEMO_URL + "\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=" + fake_key + "\n").encode()}
    class Response(io.BytesIO):
        status = 200
    class Opener:
        def __init__(self, handler, mode):
            assert type(handler) is release.NoRedirect
            self.handler, self.mode = handler, mode
            self.calls = 0
        def open(self, request, timeout):
            self.calls += 1
            assert self.calls == 1  # no provider create retry
            assert timeout == 90 and request.get_method() == "POST"
            assert request.full_url == "https://api.vercel.com/v13/deployments?teamId=" + TEAM
            assert request.get_header("Authorization") == "Bearer synthetic-provider-token"
            assert request.get_header("Content-type") == "application/json"
            assert request.get_header("Accept") == "application/json"
            assert json.loads(request.data) == body and b"synthetic-provider-token" not in request.data
            if self.mode == "redirect":
                return self.handler.redirect_request(request, None, 302, "redirect", {}, "https://untrusted.invalid/")
            if isinstance(self.mode, int):
                raise urllib.error.HTTPError(request.full_url, self.mode, "fixture", {}, io.BytesIO(b"raw-secret-marker"))
            if self.mode == "network":
                raise OSError("raw-secret-marker")
            return Response(b'{"id":"dpl_preview"}')
    def mocked_post(mode):
        with patch.object(urllib.request, "build_opener", side_effect=lambda handler: Opener(handler, mode)):
            return api_post(body, "synthetic-provider-token")
    assert mocked_post("success") == {"id": "dpl_preview"}
    for mode in ("redirect", "network", 401, 403, 402, 429, 500):
        try:
            mocked_post(mode)
        except release.ReleaseError as error:
            assert "raw-secret-marker" not in str(error)
            if isinstance(mode, int):
                assert "HTTP " + str(mode) in str(error)
        else:
            raise AssertionError("Expected provider request refusal")
    with patch.object(urllib.request, "build_opener", side_effect=AssertionError("Unexpected provider mutation")):
        for field, value in (("target", "production"), ("project", "other"), ("name", "other"),
                             ("projectSettings", {}), ("gitSource", {}), ("alias", ["example.invalid"])):
            reject(lambda: api_post({**body, field: value}, "synthetic-provider-token"))

    prod = "dpl_prod"
    domain = "crescedia-demo.vercel.app"
    project = {"id": PROJECT, "accountId": TEAM, "name": release.PROJECT_NAME,
               "framework": "nextjs", "rootDirectory": "apps/web", "nodeVersion": "22.x",
               "sourceFilesOutsideRootDirectory": True, "targets": {"production": {"id": prod}}}
    prod_data = {"id": prod, "target": "production", "readyState": "READY", "projectId": PROJECT,
                 "ownerId": TEAM, "aliasAssigned": True, "alias": [domain]}
    alias_data = {"alias": domain, "deploymentId": prod, "projectId": PROJECT}
    def binding_fixture(p=project, d=prod_data, alias=alias_data):
        def fetch(path):
            if path == "/v9/projects/" + PROJECT: return p
            if path == "/v9/projects/" + PROJECT + "/domains?limit=100":
                return {"domains": [{"name": domain, "projectId": PROJECT}], "pagination": {"next": None}}
            if path == "/v10/projects/" + PROJECT + "/env":
                return [{"key": key, "target": ["production"], "type": "plain"} for key in release.PUBLIC]
            if path == "/v13/deployments/" + prod: return d
            if path == "/v4/aliases/" + domain: return alias
            raise AssertionError("Unexpected binding endpoint")
        return fetch
    assert binding(binding_fixture()) == (prod, {domain: prod})
    for field, value in (("ownerId", "other"), ("target", "preview"), ("aliasAssigned", False), ("projectId", "other")):
        reject(lambda: binding(binding_fixture(d={**prod_data, field: value})))
    for field, value in (("deploymentId", "dpl_other"), ("projectId", "other"), ("alias", "other.vercel.app")):
        reject(lambda: binding(binding_fixture(alias={**alias_data, field: value})))
    reject(lambda: binding(binding_fixture(p={**project, "targets": {}})))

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
    automatic={k:v for k,v in env.items() if k not in ("PREVIEW_CONFIRMATION","BACKEND_VALIDATED_SHA")}
    automatic["GITHUB_EVENT_NAME"]="workflow_run"
    assert gate(automatic,fixture(),trigger=(1,1))==sha
    reject(lambda: gate(automatic,fixture(),trigger=(1,2)))
    reject(lambda: gate(automatic,fixture()))
    reject(lambda: gate(env,fixture(),trigger=(1,1)))
    reject(lambda: gate(automatic,fixture(review_sha=main_sha),trigger=(1,1)))
    reject(lambda: gate({**automatic,"CREDENTIAL_SOURCE":"repository-temporary"},fixture(),
                        foundation.TEMPORARY_CUTOFF,trigger=(1,1)))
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
