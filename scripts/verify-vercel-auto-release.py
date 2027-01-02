"""Exact static contract for protected automatic production release."""
import argparse
from copy import deepcopy
from pathlib import Path
import yaml
ROOT=Path(__file__).resolve().parents[1]
WORKFLOW=ROOT/".github/workflows/vercel-demo-auto-release.yml"
EXPECTED=yaml.load(r'''name: Vercel automatic main release
on:
  workflow_run:
    workflows: ["Foundation validation", "Supabase demo migration apply (manual)", "Supabase demo migration apply (protected native)"]
    types: [completed]
permissions: {}
jobs:
  prepare:
    if: ${{ github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.head_branch == 'main' && github.event.workflow_run.head_repository.full_name == github.repository && github.ref == 'refs/heads/main' && github.ref_protected && (github.event.workflow_run.event == 'push' || github.event.workflow_run.event == 'workflow_dispatch' || (github.event.workflow_run.event == 'workflow_run' && github.event.workflow_run.name == 'Supabase demo migration apply (protected native)')) }}
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      contents: read
      actions: read
    outputs:
      release-ready: ${{ steps.gate.outputs.release-ready }}
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          ref: ${{ github.sha }}
          persist-credentials: false
      - name: Verify exact current main Foundation and separately validated backend
        id: gate
        env:
          REF_PROTECTED: ${{ github.ref_protected }}
          GH_READ_TOKEN: ${{ github.token }}
          EXPECTED_SHA: ${{ github.sha }}
          CREDENTIAL_SOURCE: environment
          PRODUCTION_ENVIRONMENT_ID: ${{ vars.CRESCEDIA_PRODUCTION_ENVIRONMENT_ID }}
        run: python3 scripts/auto-release-vercel-demo.py prepare
  build:
    needs: [prepare]
    if: ${{ github.ref == 'refs/heads/main' && github.ref_protected && needs.prepare.result == 'success' && needs.prepare.outputs.release-ready == 'true' }}
    runs-on: ubuntu-latest
    timeout-minutes: 30
    permissions:
      contents: read
      actions: read
    outputs:
      artifact-id: ${{ steps.artifact.outputs.artifact-id }}
      artifact-digest: ${{ steps.artifact.outputs.artifact-digest }}
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          ref: ${{ github.sha }}
          persist-credentials: false
      - name: Build production standalone in isolated container without provider credentials
        env:
          REF_PROTECTED: ${{ github.ref_protected }}
          GH_READ_TOKEN: ${{ github.token }}
          EXPECTED_SHA: ${{ github.sha }}
          PUBLIC_SUPABASE_KEY: ${{ vars.CRESCEDIA_PREVIEW_PUBLIC_SUPABASE_KEY }}
          CREDENTIAL_SOURCE: environment
          PRODUCTION_ENVIRONMENT_ID: ${{ vars.CRESCEDIA_PRODUCTION_ENVIRONMENT_ID }}
        run: python3 scripts/auto-release-vercel-demo.py build
      - name: Transfer only verified raw production build archive
        id: artifact
        uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9
        with:
          path: ${{ runner.temp }}/crescedia-production-${{ github.run_id }}-${{ github.run_attempt }}.tar
          archive: false
          retention-days: 1
          if-no-files-found: error
  publish:
    needs: [prepare, build]
    if: ${{ github.ref == 'refs/heads/main' && github.ref_protected && needs.prepare.result == 'success' && needs.prepare.outputs.release-ready == 'true' && needs.build.result == 'success' }}
    environment: crescedia-vercel-production
    runs-on: ubuntu-latest
    timeout-minutes: 25
    permissions:
      contents: read
      actions: read
    concurrency:
      group: crescedia-vercel-demo
      cancel-in-progress: false
      queue: max
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          ref: ${{ github.sha }}
          persist-credentials: false
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1
        with:
          node-version-file: .node-version
      - name: Install pinned trusted publisher without provider credentials
        run: |
          npm install --prefix "$RUNNER_TEMP/crescedia-vercel-tools" --no-save --no-package-lock vercel@69.10.0
          echo "$RUNNER_TEMP/crescedia-vercel-tools/node_modules/.bin" >> "$GITHUB_PATH"
      - name: Verify exact bounded artifact before transfer
        env:
          REF_PROTECTED: ${{ github.ref_protected }}
          GH_READ_TOKEN: ${{ github.token }}
          EXPECTED_SHA: ${{ github.sha }}
          CREDENTIAL_SOURCE: environment
          PRODUCTION_ENVIRONMENT_ID: ${{ vars.CRESCEDIA_PRODUCTION_ENVIRONMENT_ID }}
          ARTIFACT_ID: ${{ needs.build.outputs.artifact-id }}
          ARTIFACT_DIGEST: ${{ needs.build.outputs.artifact-digest }}
        run: python3 scripts/auto-release-vercel-demo.py verify-transfer
      - name: Download exact same-run raw artifact without extraction
        uses: actions/download-artifact@3e5f45b2cfb9172054b4087a40e8e0b5a5461e7c
        with:
          artifact-ids: ${{ needs.build.outputs.artifact-id }}
          path: ${{ runner.temp }}/crescedia-production-download
          skip-decompress: true
          digest-mismatch: error
      - name: Verify approved protected automatic credential and publish exact main
        env:
          REF_PROTECTED: ${{ github.ref_protected }}
          GH_READ_TOKEN: ${{ github.token }}
          EXPECTED_SHA: ${{ github.sha }}
          PUBLIC_SUPABASE_KEY: ${{ vars.CRESCEDIA_PREVIEW_PUBLIC_SUPABASE_KEY }}
          CREDENTIAL_SOURCE: environment
          PRODUCTION_ENVIRONMENT_ID: ${{ vars.CRESCEDIA_PRODUCTION_ENVIRONMENT_ID }}
          VERCEL_TOKEN: ${{ secrets.CRESCEDIA_PRODUCTION_VERCEL_TOKEN }}
          ARTIFACT_ID: ${{ needs.build.outputs.artifact-id }}
          ARTIFACT_DIGEST: ${{ needs.build.outputs.artifact-digest }}
        run: python3 scripts/auto-release-vercel-demo.py publish
''',Loader=yaml.BaseLoader)

def verify(workflow):
    if workflow != EXPECTED:
        raise ValueError("Unsafe or unexpected automatic production workflow.")
    if str(workflow).count("${{ secrets.CRESCEDIA_PRODUCTION_VERCEL_TOKEN }}")!=1 or "secrets.VERCEL_TOKEN" in str(workflow) or "secrets.CRESCEDIA_VERCEL_TOKEN" in str(workflow):
        raise ValueError("Unexpected production credential reference.")

def self_test(workflow):
    verify(workflow)
    def reject(change):
        candidate=deepcopy(workflow);change(candidate)
        try:verify(candidate)
        except ValueError:return
        raise AssertionError("Expected automatic production workflow refusal.")
    reject(lambda c:c["on"].update({"pull_request_target":{}}))
    reject(lambda c:c["on"].update({"push":{}}))
    reject(lambda c:c["on"]["workflow_run"]["workflows"].append("Untrusted"))
    reject(lambda c:c["permissions"].update({"contents":"write"}))
    reject(lambda c:c["jobs"]["prepare"].update({"if":"true"}))
    reject(lambda c:c["jobs"]["prepare"]["steps"][0]["with"].update({"ref":"${{ github.event.workflow_run.head_sha }}"}))
    reject(lambda c:c["jobs"]["prepare"]["steps"][0]["with"].update({"persist-credentials":"true"}))
    reject(lambda c:c["jobs"]["prepare"]["steps"][1]["env"].update({"VERCEL_TOKEN":"${{ secrets.CRESCEDIA_PRODUCTION_VERCEL_TOKEN }}"}))
    reject(lambda c:c["jobs"]["publish"].pop("environment"))
    reject(lambda c:c["jobs"]["publish"].update({"environment":"crescedia-vercel-preflight"}))
    reject(lambda c:c["jobs"]["publish"].update({"if":"true"}))
    reject(lambda c:c["jobs"]["publish"]["concurrency"].update({"group":"other"}))
    reject(lambda c:c["jobs"]["publish"]["concurrency"].update({"cancel-in-progress":"true"}))
    reject(lambda c:c["jobs"]["publish"]["concurrency"].pop("queue"))
    reject(lambda c:c["jobs"]["publish"]["permissions"].update({"actions":"write"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][3].update({"run":"true"}))
    reject(lambda c:c["jobs"]["build"].update({"environment":"crescedia-vercel-production"}))
    reject(lambda c:c["jobs"]["build"]["permissions"].update({"id-token":"write"}))
    reject(lambda c:c["jobs"]["build"]["steps"][1]["env"].update({"VERCEL_TOKEN":"${{ secrets.CRESCEDIA_PRODUCTION_VERCEL_TOKEN }}"}))
    reject(lambda c:c["jobs"]["build"]["steps"][1].update({"run":"vercel build --prod"}))
    reject(lambda c:c["jobs"]["build"]["steps"][2]["with"].update({"archive":"true"}))
    reject(lambda c:c["jobs"]["build"]["steps"][2]["with"].update({"retention-days":"90"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][4]["with"].update({"skip-decompress":"false"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][4]["with"].update({"digest-mismatch":"warn"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][4]["with"].update({"artifact-ids":"1234"}))
    reject(lambda c:c["jobs"]["publish"].update({"needs":["prepare"]}))
    reject(lambda c:c["jobs"]["publish"]["steps"][-1]["env"].update({"VERCEL_TOKEN":"${{ secrets.VERCEL_TOKEN }}"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][-1]["env"].update({"VERCEL_TOKEN":"${{ secrets.CRESCEDIA_VERCEL_TOKEN }}"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][-1]["env"].update({"CREDENTIAL_SOURCE":"repository-temporary"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][-1]["env"].update({"SUPABASE_ACCESS_TOKEN":"${{ secrets.SUPABASE_ACCESS_TOKEN }}"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][-1].update({"run":"vercel deploy --prod"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][-1].update({"continue-on-error":"true"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][-1]["env"].update({"EXPECTED_SHA":"${{ github.event.workflow_run.head_sha }}"}))
    reject(lambda c:c["jobs"]["prepare"]["steps"][1]["env"].pop("PRODUCTION_ENVIRONMENT_ID"))
    reject(lambda c:c["jobs"]["build"]["steps"][1]["env"].update({"PRODUCTION_ENVIRONMENT_ID":"1"}))
    reject(lambda c:c["jobs"]["publish"]["steps"][3]["env"].pop("PRODUCTION_ENVIRONMENT_ID"))
    reject(lambda c:c["jobs"]["publish"]["steps"][-1]["env"].update({"PRODUCTION_ENVIRONMENT_ID":"1"}))
    reject(lambda c:c["on"]["workflow_run"]["workflows"].remove("Supabase demo migration apply (protected native)"))
    reject(lambda c:c["jobs"]["prepare"].update({"if":"${{ github.event.workflow_run.conclusion == 'success' }}"}))
    reject(lambda c:c["jobs"]["prepare"].pop("outputs"))
    reject(lambda c:c["jobs"]["prepare"]["steps"][1].pop("id"))
    reject(lambda c:c["jobs"]["build"].update({"if":"${{ needs.prepare.result == 'success' }}"}))
    reject(lambda c:c["jobs"]["publish"].update({"if":"${{ needs.build.result == 'success' }}"}))
    print("Automatic production exact workflow contract and 43 negative tests passed.")

if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("--self-test",action="store_true");args=parser.parse_args()
    workflow=yaml.load(WORKFLOW.read_text(encoding="utf-8"),Loader=yaml.BaseLoader)
    self_test(workflow) if args.self_test else verify(workflow)
