"""Provider-free exact container and real BOA transfer proof for the dedicated draft PR."""
import argparse
import os
from pathlib import Path
import tempfile
import sys
from importlib.util import spec_from_file_location, module_from_spec

spec=spec_from_file_location("prebuilt",Path(__file__).with_name("preview-prebuilt.py"))
prebuilt=module_from_spec(spec);sys.modules[spec.name]=prebuilt;spec.loader.exec_module(prebuilt)
preview=prebuilt.preview
release=prebuilt.release
require=prebuilt.require
REQUIRED=prebuilt.REQUIRED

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


def identity(env):
    require(env.get("GITHUB_ACTIONS")=="true" and env.get("GITHUB_EVENT_NAME")=="pull_request"
            and env.get("GITHUB_REPOSITORY")==preview.REPO
            and env.get("GITHUB_HEAD_REF")=="ci/proof-vercel-prebuilt-preview"
            and env.get("GITHUB_BASE_REF")=="main","Proof restricted to dedicated same-repository PR.")
    require(not env.get("VERCEL_TOKEN") and not env.get("SUPABASE_ACCESS_TOKEN") and not env.get("GH_READ_TOKEN"),
            "Credential present in candidate build proof.")
    target=env["PROOF_TARGET"];require(target in ("preview","production"),"Unexpected proof target.")
    prebuilt.exact_name(env,target)
    require(preview.SHA.fullmatch(env["EXPECTED_SHA"]) and preview.SHA.fullmatch(env["GITHUB_SHA"]),"Proof SHA missing.")
    return {"format":"isolated-boa-real-proof-v1","target":target,"prHead":env["EXPECTED_SHA"],"workflowSha":env["GITHUB_SHA"],
            "run":int(env["GITHUB_RUN_ID"]),"attempt":int(env["GITHUB_RUN_ATTEMPT"])}

def artifact_manifest(identity):
    common={"sha":identity["prHead"],"main":identity["workflowSha"],"run":identity["run"],"attempt":identity["attempt"],
            "foundationRun":1,"foundationAttempt":1}
    # Proof only: actual transfer context is verified independently. These
    # placeholder identifiers intentionally do NOT certify a remote schema or Foundation.
    if identity["target"]=="preview":
        return {"format":prebuilt.FORMAT,"pr":"29",**common}
    require(identity["target"]=="production","Unexpected artifact proof target.")
    return {"format":"boa-v3-production-1",**common,"backendRun":1,"backendAttempt":1,
            "triggerRun":1,"triggerAttempt":1}

def run():
    env=dict(os.environ);expected=identity(env);key=env.get("PUBLIC_SUPABASE_KEY","")
    prebuilt.approved_key(key)
    require(preview.git("rev-parse","HEAD").decode().strip()==expected["prHead"],"Expected exact proof checkout.")
    destination=Path(env["RUNNER_TEMP"])/prebuilt.exact_name(env,expected["target"])
    evidence=artifact_manifest(expected)
    if expected["target"]=="production":
        prod_spec=spec_from_file_location("proof_production",Path(__file__).with_name("auto-release-vercel-demo.py"))
        prod=module_from_spec(prod_spec);sys.modules[prod_spec.name]=prod;prod_spec.loader.exec_module(prod)
        # This is the exact real production build entry point, not the deployment gate.
        try:
            prod.build_inputs(env,expected["prHead"],lambda output:prod.prebuilt.pack(output,destination,evidence))
        except prod.release.ReleaseError as exc:
            raise release.ReleaseError(str(exc)) from None
    else:
        files=source_bytes(expected["prHead"])
        preview.scan_candidate(files)
        with tempfile.TemporaryDirectory(prefix="crescedia-proof-") as tmp:
            source=Path(tmp)/"source";source.mkdir()
            home=Path(tmp)/"home";home.mkdir()
            prebuilt.probe(source,home,files,key,env["PATH"],[],lambda output:prebuilt.pack(output,destination,evidence))
    print("Proof-only synthetic Foundation/backend IDs; no remote schema or provider assertion.")
    print("REAL ISOLATED BOA PROOF PASS: "+expected["target"]+", host/network isolation, pinned tools, frozen lock, actual build and bounded archive.")

if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("--self-test",action="store_true");args=parser.parse_args()
    try:
        prebuilt.self_test() if args.self_test else run()
    except release.ReleaseError as exc:
        raise SystemExit(str(exc)) from None
    except Exception:
        raise SystemExit("Cold proof stopped; raw exception withheld.") from None
