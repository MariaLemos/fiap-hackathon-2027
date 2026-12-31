"""One-purpose, unprivileged local Vercel Build Output API proof. No deployment."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
from importlib.util import spec_from_file_location, module_from_spec

spec = spec_from_file_location("preview", Path(__file__).with_name("preview-vercel-demo.py"))
preview = module_from_spec(spec)
spec.loader.exec_module(preview)
release = preview.release
require = preview.require

REQUIRED = {"pnpm-lock.yaml", "pnpm-workspace.yaml", "package.json", "apps/web/package.json", "apps/web/vercel.json"}
SETTINGS = {"framework": "nextjs", "rootDirectory": "apps/web", "nodeVersion": "22.x",
            "sourceFilesOutsideRootDirectory": True,
            "installCommand": "pnpm install --frozen-lockfile --filter @hackathon/web...",
            "buildCommand": "pnpm --filter @hackathon/web build", "outputDirectory": None}

def cache_project():
    return {"orgId": preview.TEAM, "projectId": preview.PROJECT, "projectName": release.PROJECT_NAME,
            "settings": dict(SETTINGS)}

def approved_key(key):
    require(hashlib.sha256(key.encode()).hexdigest() == preview.PUBLIC_KEY_DIGEST
            and release.public_key_valid(key), "Approved public client configuration absent.")

def clean_environment(path, home, key):
    approved_key(key)
    require(home.is_dir() and not home.is_symlink() and not any(home.iterdir()), "Expected empty isolated HOME.")
    return {"PATH": path, "HOME": str(home), "XDG_CONFIG_HOME": str(home / "config"),
            "CI": "1", "NO_COLOR": "1", "NEXT_TELEMETRY_DISABLED": "1",
            "CYPRESS_INSTALL_BINARY": "0", "VERCEL_TELEMETRY_DISABLED": "1",
            "NEXT_PUBLIC_SUPABASE_URL": release.DEMO_URL, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY": key}

def source_bytes(sha):
    require(preview.SHA.fullmatch(sha) and preview.git("rev-parse", "HEAD").decode().strip() == sha,
            "Expected exact PR commit checkout.")
    raw = preview.git("ls-tree", "-rlz", sha)
    tree = {}
    total = 0
    for entry in raw.split(b"\0"):
        if not entry:
            continue
        meta, name = entry.split(b"\t", 1)
        mode, kind, digest, size = meta.decode().split()
        path = name.decode("utf-8")
        preview.path_allowed(path)
        require(mode in ("100644", "100755") and kind == "blob" and preview.SHA.fullmatch(digest)
                and path not in tree and len(tree) < preview.MAX_FILES,
                "Unsafe tracked object.")
        require(size.isdecimal() and int(size) <= preview.MAX_FILE, "Oversized tracked object.")
        total += int(size)
        require(total <= preview.MAX_ARCHIVE - 2_000_000, "Tracked source exceeds limit.")
        tree[path] = digest
    require(REQUIRED <= set(tree), "Monorepo root files omitted.")
    return preview.read_archive(preview.git("archive", "--format=tar", sha), tree, [])

def command(args, source, env, timeout=900):
    result = subprocess.run(args, cwd=source, env=env, stdin=subprocess.DEVNULL,
                            capture_output=True, text=True, timeout=timeout, check=False)
    if result.returncode:
        # Category only: never forward raw dependency/build output.
        raw = (result.stdout + "\n" + result.stderr).lower()
        category = ("authentication-required" if re.search(r"not (logged|authenticated)|log in|login required|no existing credentials|no credentials|invalid token|must (log|sign) in|authentication required", raw)
                    else "lockfile-missing" if "headless installation requires a pnpm-lock.yaml" in raw
                    else "frozen-lockfile" if "frozen-lockfile" in raw else "other")
        raise release.ReleaseError("Cold " + args[0] + " command failed: " + category + "; exit=" + str(result.returncode))
    return (result.stdout + "\n" + result.stderr).strip() if args[0] == "vercel" and args[1] == "--version" else result.stdout.strip()

def probe(source, home, files, key, path):
    require(REQUIRED <= set(files), "Monorepo root files omitted.")
    require(source.is_dir() and not source.is_symlink() and not any(source.iterdir()), "Expected fresh source directory.")
    for name, data in files.items():
        preview.path_allowed(name)
        dest = source / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
    cache = source / ".vercel"
    cache.mkdir()
    (cache / "project.json").write_text(json.dumps(cache_project()), encoding="utf-8")
    (cache / ".env.preview.local").write_text("NEXT_PUBLIC_SUPABASE_URL=" + release.DEMO_URL +
        "\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=" + key + "\n", encoding="utf-8")
    env = clean_environment(path, home, key)
    require(command(["node","--version"], source, env, 60) == "v22.24.0", "Wrong pinned Node version.")
    require(command(["pnpm","--version"], source, env, 60) == "10.34.10", "Wrong pinned pnpm version.")
    version = command(["vercel","--version"], source, env, 60).splitlines()
    require(any(re.fullmatch(r"(?:Vercel CLI )?69\.10\.0", v.strip()) for v in version), "Wrong pinned Vercel CLI version.")
    print("Monorepo root, pinned tooling and fresh public-only local project cache verified.", flush=True)
    lock_hash = hashlib.sha256(files["pnpm-lock.yaml"]).hexdigest()
    command(["vercel","build","--standalone","--non-interactive"], source, env)
    require(hashlib.sha256((source / "pnpm-lock.yaml").read_bytes()).hexdigest() == lock_hash,
            "Frozen workspace lock changed.")
    release.build_scan([], cache / "output")
    print("Token-free local preview BOA build succeeded; no deployment or provider credential.", flush=True)

def self_test():
    from unittest.mock import patch
    key = "sb_publishable_fixture"
    with tempfile.TemporaryDirectory() as tmp, patch.object(preview, "PUBLIC_KEY_DIGEST", hashlib.sha256(key.encode()).hexdigest()):
        root = Path(tmp)
        source = root / "source"; source.mkdir()
        home = root / "home"; home.mkdir()
        env = clean_environment("/fake",home,key)
        require(set(env) == {"PATH","HOME","XDG_CONFIG_HOME","CI","NO_COLOR","NEXT_TELEMETRY_DISABLED",
                            "CYPRESS_INSTALL_BINARY","VERCEL_TELEMETRY_DISABLED",
                            "NEXT_PUBLIC_SUPABASE_URL","NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"}, "Environment allowlist changed.")
        require(cache_project()["settings"] == SETTINGS and cache_project()["orgId"] == preview.TEAM, "Unsafe cache.")
        def rejects(fn, *args):
            try: fn(*args)
            except release.ReleaseError: return
            raise AssertionError("Expected proof rejection")
        rejects(approved_key, "sb_secret_fixture")
        rejects(probe,source,home,{},key,"/fake")
        files = {v:b"fixture" for v in REQUIRED}
        seen=[]
        def simulated(args, src, clean, timeout=900):
            seen.append(args)
            require(src==source and clean==env, "Wrong proof cwd/environment.")
            if args[0]=="node": return "v22.24.0"
            if args[0]=="pnpm": return "10.34.10"
            if args[1]=="--version": return "69.10.0"
            require(args==["vercel","build","--standalone","--non-interactive"], "Unexpected CLI action.")
            (source/".vercel/output").mkdir()
            return ""
        with patch(__name__+".command",side_effect=simulated),patch.object(release,"build_scan") as scan:
            probe(source,home,files,key,"/fake")
            scan.assert_called_once_with([],source/".vercel/output")
        require(len(seen)==4,"Wrong command sequence.")
    print("Proof helper self-tests passed; provider never accessed.")

def run():
    require(os.environ.get("GITHUB_ACTIONS") == "true" and os.environ.get("GITHUB_EVENT_NAME") == "pull_request"
            and os.environ.get("GITHUB_REPOSITORY") == preview.REPO
            and os.environ.get("GITHUB_HEAD_REF") == "ci/proof-vercel-prebuilt-preview"
            and os.environ.get("GITHUB_BASE_REF") == "main", "Proof restricted to dedicated same-repository PR.")
    require(not os.environ.get("VERCEL_TOKEN") and not os.environ.get("SUPABASE_ACCESS_TOKEN"),
            "Provider credential present in proof.")
    sha = os.environ["EXPECTED_SHA"]; key = os.environ.get("PUBLIC_SUPABASE_KEY","")
    approved_key(key)
    files = source_bytes(sha)
    preview.scan_candidate(files)
    with tempfile.TemporaryDirectory(prefix="crescedia-proof-") as tmp:
        source = Path(tmp)/"source"; source.mkdir()
        home = Path(tmp)/"home"; home.mkdir()
        probe(source,home,files,key,os.environ["PATH"])

if __name__ == "__main__":
    parser=argparse.ArgumentParser();parser.add_argument("--self-test",action="store_true");args=parser.parse_args()
    try:
        self_test() if args.self_test else run()
    except release.ReleaseError as exc:
        raise SystemExit(str(exc)) from None
    except Exception:
        raise SystemExit("Cold proof stopped; raw exception withheld.") from None
