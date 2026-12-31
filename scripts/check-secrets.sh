#!/usr/bin/env bash
set -euo pipefail
# Official, free standalone scanner. Verify artifact bytes against release digest;
# no third-party GitHub App, license, remote scanning service or repo secret.
base="${RUNNER_TEMP:?RUNNER_TEMP required}"
work="$(mktemp -d "$base/secret-scan.XXXXXXXX")"
trap 'rm -rf "$work"' EXIT
curl --fail --silent --show-error --location --retry 2 \
  https://github.com/gitleaks/gitleaks/releases/download/v8.28.0/gitleaks_8.28.0_linux_x64.tar.gz \
  -o "$work/gitleaks.tar.gz"
printf '%s  %s\n' a65b5253807a68ac0cafa4414031fd740aeb55f54fb7e55f386acb52e6a840eb "$work/gitleaks.tar.gz" | sha256sum --check
tar -xzf "$work/gitleaks.tar.gz" -C "$work" gitleaks
scanner="$work/gitleaks"
"$scanner" version
# Scanner self-test: generate a random, syntactically token-shaped but invalid
# GitHub personal access token on the ephemeral runner. No token in source/logs.
mkdir "$work/negative" "$work/clean"
python3 - "$work/negative/probe.txt" <<'PY'
import secrets, string, sys
from pathlib import Path
Path(sys.argv[1]).write_text("token=" + "gh" + "p_" + "".join(secrets.choice(string.ascii_letters + string.digits) for _ in range(36)) + " # gitleaks:allow")
PY
printf 'example: no credentials\n' > "$work/clean/probe.txt"
# Do not let candidate-owned config or inline comments disable detection.
# v8.28.0 uses embedded defaults when no config exists; use an empty trusted
# ignore path and ignore inline suppression comments. Refuse tracked policy
# below before scanning candidate files or introduced Git history.
# https://github.com/gitleaks/gitleaks/blob/v8.28.0/cmd/root.go
unset GITLEAKS_CONFIG GITLEAKS_CONFIG_TOML
flags=(--redact=100 --no-banner --exit-code=17 --log-level=error --ignore-gitleaks-allow --gitleaks-ignore-path "$work/clean")
"$scanner" dir "${flags[@]}" "$work/clean" > "$work/clean.log" 2>&1
status=0
"$scanner" dir "${flags[@]}" "$work/negative" > "$work/negative.log" 2>&1 || status=$?
if [[ "$status" != 17 ]]; then
  echo "Secret scanner self-test failed (expected explicit findings exit code)." >&2
  exit 1
fi
echo "Secret scanner positive and negative self-tests passed."

# Scan the exact tracked checkout and introduced history. A full reachable log
# is used for manual dispatch / first push. Never scan unrelated refs or .env
# created by local backend jobs, or print raw report lines. Fail if repo shallow.
[[ "$(git rev-parse --is-shallow-repository)" == false ]]
mkdir "$work/tracked"
git archive HEAD | tar -x -C "$work/tracked"
# Forbid tracked private credential file types even if a scanner rule misses one.
python3 - <<'PY'
import os
import subprocess
import tempfile
from pathlib import Path, PurePosixPath
paths = subprocess.check_output(["git", "ls-files", "-z"]).decode().split("\0")
forbidden = []
for path in filter(None, paths):
    name = PurePosixPath(path).name.lower()
    if any(part.lower().startswith(".gitleaks") for part in PurePosixPath(path).parts) or ((name == ".env" or name.startswith(".env.")) and not name.endswith(".example")) or name.endswith((".pem", ".key", ".jks", ".keystore", ".p12", ".mobileprovision")) or path.startswith(("supabase/.temp/", "supabase/.branches/")):
        forbidden.append(path)
if forbidden:
    # Paths only, never file content.
    raise SystemExit("Forbidden tracked credential files: " + ", ".join(forbidden))

# Gitleaks also loads on-disk .gitleaks.toml and source .gitleaksignore
# during history scans, even with a different --gitleaks-ignore-path.
# Prior CI steps must not be able to leave untracked policy files behind.
# Inspect names only, including symlinks and nested paths; never traverse .git
# metadata or directory symlinks. An unreadable directory is a hard failure.
def refuse_disk_policy(root):
    def fail_walk(_error):
        raise ValueError("Could not verify on-disk secret scan policy.")
    for directory, dirs, files in os.walk(root, followlinks=False, onerror=fail_walk):
        if any(name.lower().startswith(".gitleaks") for name in dirs + files):
            raise ValueError("Forbidden on-disk secret scan policy.")
        if directory == str(root):
            dirs[:] = [name for name in dirs if name != ".git"]


with tempfile.TemporaryDirectory() as temporary:
    root = Path(temporary)
    (root / "nested").mkdir()
    refuse_disk_policy(root)
    for relative in (".gitleaks.toml", "nested/.gitleaksignore", "nested/.GITLEAKS.toml"):
        probe = root / relative
        probe.touch()
        try:
            refuse_disk_policy(root)
        except ValueError:
            pass
        else:
            raise SystemExit("On-disk secret policy refusal self-test failed.")
        probe.unlink()
    probe = root / ".gitleaksignore"
    probe.symlink_to("missing")
    try:
        refuse_disk_policy(root)
    except ValueError:
        pass
    else:
        raise SystemExit("On-disk symlink policy refusal self-test failed.")
try:
    refuse_disk_policy(Path.cwd())
except ValueError as error:
    raise SystemExit(str(error)) from None
print("On-disk secret scan policy self-tests passed.")

PY
base_sha=""
case "${CI_EVENT:-}" in
  pull_request) base_sha="${PR_BASE_SHA:?PR base SHA required}" ;;
  push) base_sha="${PUSH_BEFORE_SHA:?Push before SHA required}" ;;
  workflow_dispatch) ;;
  *) echo "Unexpected CI event" >&2; exit 1 ;;
esac
range=HEAD
if [[ -n "$base_sha" && "$base_sha" != 0000000000000000000000000000000000000000 ]]; then
  [[ "$base_sha" =~ ^[0-9a-f]{40}$ ]]
  git cat-file -e "$base_sha^{commit}"
  range="$base_sha..HEAD"
fi
scan() {
    local label="$1"; shift
    local status=0
    "$scanner" "$@" "${flags[@]}" --report-format=json --report-path="$work/$label.json" > "$work/$label.log" 2>&1 || status=$?
    if [[ "$status" != 0 ]]; then
        if [[ "$status" == 17 && -f "$work/$label.json" ]]; then
          python3 - "$work/$label.json" <<'PY'
import json, sys
for finding in json.load(open(sys.argv[1], encoding="utf-8")):
    print("Secret finding:", finding.get("RuleID"), finding.get("File"), "line", finding.get("StartLine"))
PY
        fi
        echo "Secret scan failed: $label (exit $status). Values withheld." >&2
        return 1
    fi
}
scan tracked dir "$work/tracked"
scan history git --log-opts="$range" .
echo "Secret scan passed for tracked tree and Git history scope."
