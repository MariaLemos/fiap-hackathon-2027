"""Exact static trust contract for token-free build and protected prebuilt preview."""
import argparse
from copy import deepcopy
from pathlib import Path
import yaml
ROOT=Path(__file__).resolve().parents[1]
WORKFLOW=ROOT/".github/workflows/vercel-pr-preview.yml"
EXPECTED=yaml.load(r'''name: Vercel per-PR preview
on:
  workflow_run:
    workflows: ["Foundation validation"]
    types: [completed]
permissions: {}
jobs:
  prepare:
    if: ${{ github.event.workflow_run.event == 'pull_request' && github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.head_repository.full_name == github.repository && github.ref == 'refs/heads/main' && github.ref_protected }}
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      contents: read
      actions: read
      pull-requests: read
    outputs:
      pr: ${{ steps.gate.outputs.pr }}
      sha: ${{ steps.gate.outputs.sha }}
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          ref: ${{ github.sha }}
          persist-credentials: false
      - name: Validate actual triggering Foundation and backend lineage without provider token
        id: gate
        env:
          REF_PROTECTED: ${{ github.ref_protected }}
          GH_READ_TOKEN: ${{ github.token }}
          CREDENTIAL_SOURCE: environment
        run: python3 scripts/auto-preview-vercel-demo.py prepare
  build:
    needs: [prepare]
    if: ${{ github.ref == 'refs/heads/main' && github.ref_protected && needs.prepare.result == 'success' }}
    runs-on: ubuntu-latest
    timeout-minutes: 25
    permissions:
      contents: read
      actions: read
      pull-requests: read
    outputs:
      artifact-id: ${{ steps.artifact.outputs.artifact-id }}
      artifact-digest: ${{ steps.artifact.outputs.artifact-digest }}
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          ref: ${{ github.sha }}
          persist-credentials: false
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1
        with:
          node-version-file: .node-version
      - name: Install pinned tooling without provider credentials
        run: |
          npm install --prefix "$RUNNER_TEMP/crescedia-vercel-tools" --no-save --no-package-lock pnpm@10.34.10 vercel@69.10.0
          echo "$RUNNER_TEMP/crescedia-vercel-tools/node_modules/.bin" >> "$GITHUB_PATH"
      - name: Build and scan exact candidate without provider credentials
        env:
          REF_PROTECTED: ${{ github.ref_protected }}
          GH_READ_TOKEN: ${{ github.token }}
          PR_NUMBER: ${{ needs.prepare.outputs.pr }}
          EXPECTED_SHA: ${{ needs.prepare.outputs.sha }}
          PUBLIC_SUPABASE_KEY: ${{ vars.CRESCEDIA_PREVIEW_PUBLIC_SUPABASE_KEY }}
          CREDENTIAL_SOURCE: environment
        run: python3 scripts/preview-prebuilt.py build
      - name: Transfer only verified raw build archive
        id: artifact
        uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9
        with:
          path: ${{ runner.temp }}/crescedia-preview-${{ github.run_id }}-${{ github.run_attempt }}.tar
          archive: false
          retention-days: 1
          if-no-files-found: error
  publish:
    needs: [prepare, build]
    if: ${{ github.ref == 'refs/heads/main' && github.ref_protected && needs.prepare.result == 'success' && needs.build.result == 'success' }}
    runs-on: ubuntu-latest
    environment: crescedia-vercel-preflight
    timeout-minutes: 25
    concurrency:
      group: crescedia-vercel-demo
      cancel-in-progress: false
      queue: max
    permissions:
      contents: read
      actions: read
      pull-requests: read
    outputs:
      url: ${{ steps.environment.outputs.url }}
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          ref: ${{ github.sha }}
          persist-credentials: false
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1
        with:
          node-version-file: .node-version
      - name: Install pinned publisher without provider credentials
        run: |
          npm install --prefix "$RUNNER_TEMP/crescedia-vercel-tools" --no-save --no-package-lock vercel@69.10.0
          echo "$RUNNER_TEMP/crescedia-vercel-tools/node_modules/.bin" >> "$GITHUB_PATH"
      - name: Verify exact bounded artifact before transfer
        env:
          REF_PROTECTED: ${{ github.ref_protected }}
          GH_READ_TOKEN: ${{ github.token }}
          PR_NUMBER: ${{ needs.prepare.outputs.pr }}
          EXPECTED_SHA: ${{ needs.prepare.outputs.sha }}
          CREDENTIAL_SOURCE: environment
          ARTIFACT_ID: ${{ needs.build.outputs.artifact-id }}
          ARTIFACT_DIGEST: ${{ needs.build.outputs.artifact-digest }}
        run: python3 scripts/preview-prebuilt.py verify-transfer
      - name: Download exact same-run raw artifact without extraction
        uses: actions/download-artifact@3e5f45b2cfb9172054b4087a40e8e0b5a5461e7c
        with:
          artifact-ids: ${{ needs.build.outputs.artifact-id }}
          path: ${{ runner.temp }}/crescedia-preview-download
          skip-decompress: true
          digest-mismatch: error
      - name: Publish with designated team-read-capable environment credential
        id: environment
        env:
          REF_PROTECTED: ${{ github.ref_protected }}
          GH_READ_TOKEN: ${{ github.token }}
          PR_NUMBER: ${{ needs.prepare.outputs.pr }}
          EXPECTED_SHA: ${{ needs.prepare.outputs.sha }}
          PUBLIC_SUPABASE_KEY: ${{ vars.CRESCEDIA_PREVIEW_PUBLIC_SUPABASE_KEY }}
          CREDENTIAL_SOURCE: environment
          VERCEL_TOKEN: ${{ secrets.CRESCEDIA_VERCEL_TOKEN }}
          ARTIFACT_ID: ${{ needs.build.outputs.artifact-id }}
          ARTIFACT_DIGEST: ${{ needs.build.outputs.artifact-digest }}
        run: python3 scripts/preview-prebuilt.py publish
      - name: Require one successful publication with verified URL
        env:
          URL: ${{ steps.environment.outputs.url }}
        run: test -n "$URL"
  report:
    needs: [prepare, build, publish]
    if: ${{ always() && github.ref == 'refs/heads/main' && github.ref_protected && needs.prepare.outputs.pr != '' && needs.prepare.outputs.sha != '' }}
    runs-on: ubuntu-latest
    timeout-minutes: 5
    concurrency:
      group: crescedia-preview-report-${{ needs.prepare.outputs.pr }}
      cancel-in-progress: false
      queue: max
    permissions:
      contents: read
      actions: read
      pull-requests: write
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          ref: ${{ github.sha }}
          persist-credentials: false
      - name: Create or update one PR preview status comment
        env:
          REF_PROTECTED: ${{ github.ref_protected }}
          GH_READ_TOKEN: ${{ github.token }}
          PR_NUMBER: ${{ needs.prepare.outputs.pr }}
          EXPECTED_SHA: ${{ needs.prepare.outputs.sha }}
          PUBLISH_RESULT: ${{ needs.publish.result }}
          PREVIEW_URL: ${{ needs.publish.outputs.url }}
        run: python3 scripts/auto-preview-vercel-demo.py report
''',Loader=yaml.BaseLoader)

def verify(workflow):
    if workflow != EXPECTED:
        raise ValueError("Unsafe or unexpected automatic prebuilt preview workflow.")
    if str(workflow).count("${{ secrets.CRESCEDIA_VERCEL_TOKEN }}") != 1 or "secrets.VERCEL_TOKEN" in str(workflow):
        raise ValueError("Unexpected provider credential reference.")

def self_test(workflow):
    verify(workflow)
    def reject(change):
        candidate=deepcopy(workflow);change(candidate)
        try: verify(candidate)
        except ValueError: return
        raise AssertionError("Expected automatic prebuilt workflow refusal.")
    reject(lambda c:c["on"].update({"pull_request_target":{}}))
    reject(lambda c:c["permissions"].update({"contents":"write"}))
    reject(lambda c:c["jobs"]["prepare"].update({"if":"true"}))
    reject(lambda c:c["jobs"]["prepare"]["steps"][0]["with"].update({"ref":"${{ github.event.workflow_run.head_sha }}"}))
    reject(lambda c:c["jobs"]["prepare"]["steps"][1]["env"].update({"VERCEL_TOKEN":"${{ secrets.VERCEL_TOKEN }}"}))
    reject(lambda c:c["jobs"]["build"].update({"environment":"crescedia-vercel-preflight"}))
    reject(lambda c:c["jobs"]["build"]["permissions"].update({"contents":"write"}))
    reject(lambda c:c["jobs"]["build"]["steps"][3]["env"].update({"VERCEL_TOKEN":"${{ secrets.CRESCEDIA_VERCEL_TOKEN }}"}))
    reject(lambda c:c["jobs"]["build"]["steps"][-1]["with"].update({"archive":"true"}))
    reject(lambda c:c["jobs"]["build"]["steps"][-1]["with"].update({"path":"."}))
    reject(lambda c:c["jobs"]["build"]["steps"][-1]["with"].update({"retention-days":"7"}))
    reject(lambda c:c["jobs"]["publish"].pop("environment"))
    reject(lambda c:c["jobs"]["publish"].update({"needs":["prepare"]}))
    reject(lambda c:c["jobs"]["publish"].update({"if":"true"}))
    reject(lambda c:c["jobs"]["publish"]["concurrency"].update({"group":"different"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][0]["with"].update({"ref":"${{ github.event.workflow_run.head_sha }}"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][3].update({"run":"true"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][4]["with"].update({"skip-decompress":"false"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][4]["with"].update({"digest-mismatch":"warn"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][4]["with"].update({"run-id":"${{ github.event.workflow_run.id }}"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][5].update({"run":"vercel deploy --prod"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][5]["env"].update({"CREDENTIAL_SOURCE":"repository-temporary"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][6].update({"if":"false"}))
    reject(lambda c:c["jobs"]["report"]["steps"][1]["env"].update({"VERCEL_TOKEN":"${{ secrets.VERCEL_TOKEN }}"}))
    reject(lambda c:c["jobs"]["report"]["permissions"].update({"contents":"write"}))
    reject(lambda c:c["jobs"].pop("report"))
    reject(lambda c:c["jobs"]["publish"]["concurrency"].pop("queue"))
    reject(lambda c:c["jobs"]["report"].pop("concurrency"))
    reject(lambda c:c["jobs"]["report"]["concurrency"].update({"group":"unrelated"}))
    reject(lambda c:c["jobs"]["report"]["concurrency"].update({"queue":"single"}))
    reject(lambda c:c["jobs"]["report"]["permissions"].pop("actions"))
    reject(lambda c:c["jobs"]["publish"]["steps"][5]["env"].update({"VERCEL_TOKEN":"${{ secrets.VERCEL_TOKEN }}"}))
    reject(lambda c:c["jobs"]["prepare"]["steps"][1]["env"].update({"CREDENTIAL_SOURCE":"${{ vars.CRESCEDIA_PREVIEW_CREDENTIAL_SOURCE }}"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][5]["env"].update({"PUBLIC_SUPABASE_KEY":"${{ secrets.SUPABASE_ACCESS_TOKEN }}"}))
    print("Automatic prebuilt PR Preview exact workflow contract and 34 negative tests passed.")

if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("--self-test",action="store_true");args=parser.parse_args()
    workflow=yaml.load(WORKFLOW.read_text(encoding="utf-8"),Loader=yaml.BaseLoader)
    self_test(workflow) if args.self_test else verify(workflow)
