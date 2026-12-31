"""Exact static contract for isolated one-PR cold Vercel proof."""
import argparse
from copy import deepcopy
from pathlib import Path
import yaml
ROOT=Path(__file__).resolve().parents[1]
WORKFLOW=ROOT/".github/workflows/vercel-preview-build-proof.yml"
EXPECTED=yaml.load(r'''name: Vercel cold prebuilt proof
on:
  pull_request:
    types: [opened, synchronize, reopened]
    branches: [main]
    paths:
      - '.github/workflows/vercel-preview-build-proof.yml'
      - 'scripts/prove-preview-prebuilt.py'
      - 'scripts/verify-vercel-preview-build-proof.py'
permissions:
  contents: read
concurrency:
  group: crescedia-preview-proof-${{ github.event.pull_request.number }}
  cancel-in-progress: true
jobs:
  prove:
    if: ${{ github.event.pull_request.head.repo.full_name == github.repository && github.head_ref == 'ci/proof-vercel-prebuilt-preview' && github.base_ref == 'main' }}
    runs-on: ubuntu-latest
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          ref: ${{ github.event.pull_request.head.sha }}
          persist-credentials: false
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1
        with:
          node-version-file: .node-version
      - name: Install pinned tooling without provider credentials
        run: |
          npm install --prefix "$RUNNER_TEMP/crescedia-vercel-tools" --no-save --no-package-lock pnpm@10.34.10 vercel@69.10.0
          echo "$RUNNER_TEMP/crescedia-vercel-tools/node_modules/.bin" >> "$GITHUB_PATH"
      - name: Cold local BOA proof (no publication)
        env:
          EXPECTED_SHA: ${{ github.event.pull_request.head.sha }}
          PUBLIC_SUPABASE_KEY: ${{ vars.CRESCEDIA_PREVIEW_PUBLIC_SUPABASE_KEY }}
        run: |
          python3 scripts/prove-preview-prebuilt.py --self-test
          python3 scripts/prove-preview-prebuilt.py
''',Loader=yaml.BaseLoader)

def verify(workflow):
    if workflow != EXPECTED:
        raise ValueError("Unsafe or unexpected one-PR prebuilt proof workflow.")

def self_test(workflow):
    verify(workflow)
    def reject(change):
        changed=deepcopy(workflow);change(changed)
        try: verify(changed)
        except ValueError: return
        raise AssertionError("Expected proof workflow rejection")
    reject(lambda x:x["on"].update({"push":{}}))
    reject(lambda x:x["on"]["pull_request"].pop("paths"))
    reject(lambda x:x["permissions"].update({"contents":"write"}))
    reject(lambda x:x["jobs"]["prove"].update({"environment":"crescedia-vercel-preflight"}))
    reject(lambda x:x["jobs"]["prove"].update({"if":"true"}))
    reject(lambda x:x["jobs"]["prove"]["steps"][0]["with"].update({"persist-credentials":"true"}))
    reject(lambda x:x["jobs"]["prove"]["steps"][-1]["env"].update({"VERCEL_TOKEN":"${{ secrets.CRESCEDIA_VERCEL_TOKEN }}"}))
    reject(lambda x:x["jobs"]["prove"]["steps"][-1].update({"run":"vercel deploy --prod"}))
    reject(lambda x:x["jobs"]["prove"]["steps"].append({"uses":"actions/upload-artifact@main"}))
    print("Exact isolated proof workflow contract and negative tests passed.")

if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("--self-test",action="store_true");args=parser.parse_args()
    workflow=yaml.load(WORKFLOW.read_text(encoding="utf-8"),Loader=yaml.BaseLoader)
    self_test(workflow) if args.self_test else verify(workflow)
