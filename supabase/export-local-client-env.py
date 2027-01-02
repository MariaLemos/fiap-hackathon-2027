#!/usr/bin/env python3
"""Export only runtime-local public configuration to an explicit CI env file."""
import argparse
import json
import os
from pathlib import Path
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument("--platform", choices=("web", "android"), required=True)
parser.add_argument("--mask-public", action="store_true")
args = parser.parse_args()
if not os.environ.get("GITHUB_ACTIONS") == "true":
    raise SystemExit("Environment export requires an isolated GitHub Actions runner")
if any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN", "SUPABASE_DB_URL")):
    raise SystemExit("Remote credentials forbidden")
if Path("supabase/.temp/project-ref").exists() or Path("supabase/.temp/pooler-url").exists():
    raise SystemExit("Linked remote forbidden")
status = json.loads(subprocess.check_output(["supabase", "status", "-o", "json"], text=True))
if (status.get("API_URL") or status.get("api_url")) not in ("http://127.0.0.1:54321", "http://localhost:54321"):
    raise SystemExit("Unexpected local endpoint")
key = status.get("PUBLISHABLE_KEY") or status.get("ANON_KEY")
if not isinstance(key, str) or not key or "\n" in key or "\r" in key or key.startswith("sb_secret_"):
    raise SystemExit("Local public key missing or invalid")
prefix, endpoint = ("NEXT_PUBLIC", "http://127.0.0.1:54321") if args.platform == "web" else ("EXPO_PUBLIC", "http://10.0.2.2:54321")
if args.mask_public:
    # Register masks in this step before GITHUB_ENV is used by later steps.
    for value in (endpoint, key):
        print("::add-mask::" + value.replace("%", "%25"), flush=True)
with open(os.environ["GITHUB_ENV"], "a", encoding="utf-8") as env:
    env.write(f"{prefix}_SUPABASE_URL={endpoint}\n{prefix}_SUPABASE_PUBLISHABLE_KEY={key}\n")
    if args.platform == "android":
        env.write("CRESCEDIA_LOCAL_BACKEND_SMOKE=1\n")
print("Exported local-only client config (values omitted)")
