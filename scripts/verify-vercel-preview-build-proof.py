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
      - 'scripts/prove-raw-preview-transfer.py'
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
  raw-upload:
    if: ${{ github.event.pull_request.head.repo.full_name == github.repository && github.head_ref == 'ci/proof-vercel-prebuilt-preview' && github.base_ref == 'main' }}
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      contents: read
    outputs:
      artifact-id: ${{ steps.artifact.outputs.artifact-id }}
      artifact-digest: ${{ steps.artifact.outputs.artifact-digest }}
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          ref: ${{ github.event.pull_request.head.sha }}
          persist-credentials: false
      - name: Create tiny synthetic tar only
        env:
          EXPECTED_SHA: ${{ github.event.pull_request.head.sha }}
        run: |
          python3 scripts/prove-raw-preview-transfer.py --self-test
          python3 scripts/prove-raw-preview-transfer.py create
      - name: Upload synthetic raw tar
        id: artifact
        uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9
        with:
          path: ${{ runner.temp }}/crescedia-preview-${{ github.run_id }}-${{ github.run_attempt }}.tar
          archive: false
          retention-days: 1
          if-no-files-found: error
  raw-download:
    needs: [raw-upload]
    if: ${{ github.event.pull_request.head.repo.full_name == github.repository && github.head_ref == 'ci/proof-vercel-prebuilt-preview' && github.base_ref == 'main' && needs.raw-upload.result == 'success' }}
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      contents: read
      actions: read
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          ref: ${{ github.event.pull_request.head.sha }}
          persist-credentials: false
      - name: Download exact same-run raw artifact without extraction
        uses: actions/download-artifact@3e5f45b2cfb9172054b4087a40e8e0b5a5461e7c
        with:
          artifact-ids: ${{ needs.raw-upload.outputs.artifact-id }}
          path: ${{ runner.temp }}/crescedia-preview-download
          skip-decompress: true
          digest-mismatch: error
      - name: Verify actual artifact API provenance and bytes
        env:
          GH_READ_TOKEN: ${{ github.token }}
          EXPECTED_SHA: ${{ github.event.pull_request.head.sha }}
          ARTIFACT_ID: ${{ needs.raw-upload.outputs.artifact-id }}
          ARTIFACT_DIGEST: ${{ needs.raw-upload.outputs.artifact-digest }}
        run: python3 scripts/prove-raw-preview-transfer.py verify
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
    reject(lambda x:x["jobs"]["raw-upload"]["steps"][-1]["with"].update({"archive":"true"}))
    reject(lambda x:x["jobs"]["raw-upload"]["steps"][-1]["with"].update({"path":"."}))
    reject(lambda x:x["jobs"]["raw-upload"]["steps"][1]["env"].update({"VERCEL_TOKEN":"${{ secrets.CRESCEDIA_VERCEL_TOKEN }}"}))
    reject(lambda x:x["jobs"]["raw-download"]["steps"][1]["with"].update({"skip-decompress":"false"}))
    reject(lambda x:x["jobs"]["raw-download"]["steps"][1]["with"].update({"digest-mismatch":"warn"}))
    reject(lambda x:x["jobs"]["raw-download"]["steps"][1]["with"].update({"run-id":"${{ github.event.pull_request.number }}"}))
    reject(lambda x:x["jobs"]["raw-download"].update({"environment":"crescedia-vercel-preflight"}))
    reject(lambda x:x["jobs"]["raw-download"]["permissions"].update({"actions":"write"}))
    reject(lambda x:x["jobs"]["raw-download"]["steps"][-1]["env"].update({"VERCEL_TOKEN":"${{ secrets.CRESCEDIA_VERCEL_TOKEN }}"}))
    print("Exact isolated proof workflow contract and 18 negative tests passed.")

if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("--self-test",action="store_true");args=parser.parse_args()
    workflow=yaml.load(WORKFLOW.read_text(encoding="utf-8"),Loader=yaml.BaseLoader)
    self_test(workflow) if args.self_test else verify(workflow)
