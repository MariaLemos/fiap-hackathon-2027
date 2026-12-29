"""Manual B02 verification: exact demo only, no product writes or deployment."""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, Request, build_opener

PROJECT = "zoaxysnhxpksiwcyrpco"
ORGANIZATION = "bergtsexqwilomscouon"
REGION = "us-west-2"
CLI_VERSION = "3.8.0"
ROOT = Path(__file__).resolve().parents[1]
MIGRATION = re.compile(r"([0-9]{14})_[a-zA-Z0-9_-]+\.sql")
VERSION = re.compile(r"[0-9]{14}")


class PreflightError(Exception):
    """Only constant safe diagnostics are allowed to reach Actions logs."""


def require(condition, message):
    if not condition:
        raise PreflightError(message)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise PreflightError("Management API redirect refused.")


def project_metadata(token):
    req = Request("https://api.supabase.com/v1/projects/" + PROJECT,
                  headers={"Authorization": "Bearer " + token, "Accept": "application/json"},
                  method="GET")
    try:
        with build_opener(NoRedirect()).open(req, timeout=20) as res:
            require(res.status == 200, "Unexpected Management API status.")
            body = res.read(1_000_001)
        require(len(body) <= 1_000_000, "Unexpected metadata response size.")
        return json.loads(body)
    except HTTPError as exc:
        if exc.code in (401, 403):
            raise PreflightError("Project metadata authorization rejected (Project settings Read).") from None
        raise PreflightError("Management API project metadata request failed.") from None
    except (ValueError, OSError):
        raise PreflightError("Management API response unavailable or invalid.") from None


def check_metadata(data):
    require(isinstance(data, dict), "Invalid project metadata.")
    require(data.get("ref") == PROJECT, "Project reference mismatch.")
    require(data.get("organization_id") == ORGANIZATION, "Project organization mismatch.")
    require(data.get("region") == REGION, "Project region mismatch.")
    require(data.get("status") == "ACTIVE_HEALTHY", "Demo not active/healthy; no restore requested.")
    db = data.get("database")
    require(isinstance(db, dict) and isinstance(db.get("version"), str)
            and re.match(r"^17(?:[.]|$)", db["version"]), "Demo PostgreSQL major differs from tested local 17.")
    # Never print names, host, credentials or arbitrary metadata.
    print("Verified expected demo project, organization, region, ACTIVE_HEALTHY, PostgreSQL 17.")
    print("Free/Nano previously confirmed in dashboard; billing is not reverified with this project PAT.")


def local_migrations(root):
    directory = root / "supabase/migrations"
    require(directory.is_dir() and not directory.is_symlink(), "Missing safe migration directory.")
    files = sorted(directory.iterdir())
    require(bool(files), "No migrations found.")
    require(all(p.is_file() and not p.is_symlink() and MIGRATION.fullmatch(p.name) for p in files),
            "Unexpected migration file.")
    versions = [MIGRATION.fullmatch(p.name).group(1) for p in files]
    require(len(set(versions)) == len(versions), "Duplicate migration version.")
    return files, versions


def check_target(payload):
    require(isinstance(payload, dict), "CLI returned unexpected result.")
    target = payload.get("target")
    require(isinstance(target, dict) and target.get("kind") == "linked"
            and target.get("project_ref") == PROJECT
            and target.get("environment") in ("production", "unverified")
            and not target.get("parent_project_ref"), "CLI target not the verified demo project.")


def history_pending(payload, versions):
    check_target(payload)
    rows = payload.get("migrations")
    require(isinstance(rows, list), "CLI migration history unavailable.")
    local, remote = [], []
    for row in rows:
        require(isinstance(row, dict), "Unexpected migration history row.")
        a, b = row.get("local"), row.get("remote")
        require(isinstance(a, str) and isinstance(b, str)
                and (a or b) and (not a or VERSION.fullmatch(a)) and (not b or VERSION.fullmatch(b)),
                "Unexpected migration history version.")
        if a:
            local.append(a)
        if b:
            remote.append(b)
        require(not (a and b) or a == b, "Divergent migration history.")
    require(local == versions, "CLI local migrations differ from checkout.")
    require(remote == versions[:len(remote)], "Remote migrations are not an exact local prefix; stop.")
    return versions[len(remote):], len(remote)


def verify_plan(payload, pending_files):
    check_target(payload)
    require(payload.get("dryRun") is True, "CLI did not confirm dry-run.")
    require(payload.get("seeds") == [] and payload.get("roles") == [], "Unexpected seed/role plan.")
    require(payload.get("migrations") == pending_files, "CLI plan differs from verified migration suffix.")
    require(payload.get("upToDate") is (not pending_files), "Inconsistent CLI plan status.")


def safe_failure(step, output):
    # Categories chosen from constant strings only; never print raw CLI output.
    value = output.lower()
    if "pooler" in value and ("403" in value or "permission" in value or "forbidden" in value):
        reason = "pooling metadata permission rejected"
    elif "login role" in value and ("403" in value or "permission" in value or "forbidden" in value):
        reason = "temporary login role authorization rejected"
    elif "401" in value or "unauthorized" in value:
        reason = "authentication rejected"
    elif "403" in value or "forbidden" in value:
        reason = "permission rejected"
    elif "timeout" in value or "timed out" in value:
        reason = "connection timeout"
    elif "network ban" in value:
        reason = "network-ban restriction; no removal attempted"
    else:
        reason = "CLI operation failed; raw response withheld"
    raise PreflightError(step + ": " + reason + ".")


def cli(args, step, workdir, env, result=True):
    try:
        run = subprocess.run(["supabase", *args], cwd=workdir, env=env,
                             stdin=subprocess.DEVNULL, capture_output=True, text=True,
                             timeout=120, check=False)
    except (OSError, subprocess.TimeoutExpired):
        raise PreflightError(step + ": CLI unavailable or timed out.") from None
    if run.returncode:
        safe_failure(step, run.stderr + "\n" + run.stdout)
    if not result:
        return
    try:
        return json.loads(run.stdout)
    except ValueError:
        raise PreflightError(step + ": CLI structured response missing; raw output withheld.") from None


def dry_run(token, files, versions, on_verified=None):
    require(not any(os.environ.get(k) for k in (
        "SUPABASE_DB_PASSWORD", "SUPABASE_DB_URL", "SUPABASE_YES", "SUPABASE_WORKDIR",
        "SUPABASE_PROFILE", "PGPASSWORD", "DATABASE_URL",
    )), "Unexpected remote database configuration; refused.")
    # Fresh workdir with only verified migration bytes and seed explicitly off.
    # Never link the normal local/dev config or include fixture files.
    with tempfile.TemporaryDirectory(prefix="crescedia-demo-preflight-") as temp:
        workdir = Path(temp)
        supabase = workdir / "supabase"
        migrations = supabase / "migrations"
        migrations.mkdir(parents=True)
        for source in files:
            shutil.copyfile(source, migrations / source.name)
        (supabase / "config.toml").write_text(
            'project_id = "crescedia-demo-preflight"\n'
            '[db]\nmajor_version = 17\nport = 54322\nshadow_port = 54320\n'
            '[db.migrations]\nenabled = true\nschema_paths = []\n'
            '[db.seed]\nenabled = false\nsql_paths = []\n', encoding="utf-8")
        private_home = workdir / "private-home"
        private_home.mkdir(mode=0o700)
        # Only known minimal process environment: prevent ambient config,
        # provider secrets, passwords, or other overrides from reaching CLI.
        env = {key: os.environ[key] for key in ("PATH", "LANG", "LC_ALL", "TZ")
               if key in os.environ}
        env.update({"HOME": str(private_home), "XDG_CONFIG_HOME": str(private_home),
                    "XDG_DATA_HOME": str(private_home), "CI": "true",
                    "SUPABASE_ACCESS_TOKEN": token})
        try:
            ver = subprocess.run(["supabase", "--version"], cwd=workdir, env=env,
                                 stdin=subprocess.DEVNULL, capture_output=True, text=True,
                                 timeout=20, check=False)
        except (OSError, subprocess.TimeoutExpired):
            raise PreflightError("Pinned Supabase CLI unavailable.") from None
        require(ver.returncode == 0 and ver.stdout.strip() == CLI_VERSION, "Supabase CLI version mismatch.")
        # --output-format json disables interactive prompts; no --yes. The
        # approved PAT permits temporary provider login-role creation as part
        # of CLI DB access, not a permanent DB password or migration mutation.
        cli(["link", "--project-ref", PROJECT, "--output-format", "json"],
            "Link isolated workspace", workdir, env, result=False)
        linked = supabase / ".temp/project-ref"
        require(linked.is_file() and linked.read_text(encoding="utf-8").strip() == PROJECT,
                "CLI linked state did not confirm exact demo reference.")
        listed = cli(["migration", "list", "--remote", "--output-format", "json"],
                     "Compare remote migration history", workdir, env)
        pending, remote_count = history_pending(listed, versions)
        pending_files = [p.name for p in files if MIGRATION.fullmatch(p.name).group(1) in pending]
        plan = cli(["db", "push", "--dry-run", "--remote", "--skip-vault", "--output-format", "json"],
                   "Migration dry-run", workdir, env)
        verify_plan(plan, pending_files)
        print(f"Remote history exact local prefix: {remote_count}/{len(versions)}; pending {len(pending_files)}.")
        for name in pending_files:
            print("Would apply:", name)
        print("Dry-run confirmed: no migrations, seeds, roles, Vault, config, Edge Functions, or deployment applied.")
        print("Temporary CLI login role access is authorized; not a strict no-write metadata check.")
        if on_verified is not None:
            on_verified(workdir, env, pending, pending_files)


def self_test():
    def rejects(fn, *args):
        try:
            fn(*args)
        except PreflightError:
            return
        raise AssertionError("Expected preflight refusal")
    data = {"ref": PROJECT, "organization_id": ORGANIZATION, "region": REGION,
            "status": "ACTIVE_HEALTHY", "database": {"version": "17.6.0"}}
    check_metadata(data)
    for key, bad in (("ref", "wrong"), ("organization_id", "wrong"), ("region", "wrong"),
                     ("status", "INACTIVE"), ("database", {"version":"16.0"})):
        rejects(check_metadata, {**data, key: bad})
    target = {"kind":"linked", "project_ref":PROJECT, "environment":"production"}
    versions = ["20261227223500", "20261228011500"]
    listed = {"target":target, "migrations":[{"local":versions[0],"remote":versions[0]},
                                              {"local":versions[1],"remote":""}]}
    assert history_pending(listed, versions) == ([versions[1]], 1)
    rejects(history_pending, {**listed, "target":{**target,"project_ref":"wrong"}}, versions)
    rejects(history_pending, {**listed, "target":{"kind":"local"}}, versions)
    rejects(history_pending, {**listed, "migrations":[{"local":versions[0],"remote":""},
                                                       {"local":versions[1],"remote":versions[1]}]}, versions)
    rejects(history_pending, {**listed, "migrations":[{"local":versions[0],"remote":versions[0]},
                                                      {"local":versions[1],"remote":""},
                                                      {"local":"","remote":"20261229000000"}]}, versions)
    name = versions[1] + "_example.sql"
    plan = {"target":target,"dryRun":True,"upToDate":False,"migrations":[name],"seeds":[],"roles":[]}
    verify_plan(plan,[name])
    for key,bad in (("dryRun",False),("seeds",["seed.sql"]),("roles",["roles.sql"]),
                    ("migrations",["other.sql"]),("upToDate",True),("target",{"kind":"local"})):
        rejects(verify_plan,{**plan,key:bad},[name])
    verify_plan({**plan,"upToDate":True,"migrations":[]},[])
    print("Demo preflight self-tests passed: exact metadata/target, history prefix, dry-run/no seeds/roles.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=("metadata", "dry-run"), default="metadata")
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    try:
        if args.self_test:
            self_test()
        else:
            require(os.environ.get("GITHUB_ACTIONS") == "true"
                    and os.environ.get("GITHUB_REF") == "refs/heads/main"
                    and os.environ.get("REF_PROTECTED") == "true",
                    "Requires protected main GitHub Actions dispatch.")
            token = os.environ.get("SUPABASE_ACCESS_TOKEN", "")
            require(token.startswith("sbp_fc") and not any(ch.isspace() for ch in token),
                    "Missing project-scoped PAT; full-account tokens rejected.")
            files, versions = local_migrations(ROOT)
            check_metadata(project_metadata(token))
            print(f"Checkout contains {len(versions)} ordered migration files.")
            for name in files:
                print("Local migration:", name.name)
            if args.mode == "dry-run":
                dry_run(token, files, versions)
            else:
                print("Metadata only; migration history not inspected; no temporary login role created.")
    except PreflightError as exc:
        raise SystemExit(str(exc)) from None
    except Exception:
        raise SystemExit("Demo preflight failed; raw exception withheld.") from None
