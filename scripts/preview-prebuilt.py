"""Token-free exact PR build and protected preview-only prebuilt publication."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import io
import posixpath
import stat
import tarfile
import subprocess
import tempfile
from importlib.util import spec_from_file_location, module_from_spec

spec = spec_from_file_location("auto_preview", Path(__file__).with_name("auto-preview-vercel-demo.py"))
auto = module_from_spec(spec)
spec.loader.exec_module(auto)
preview = auto.preview
foundation = auto.foundation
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

# Only reviewed code executes on the runner. Candidate scripts run in a
# separate PID/filesystem/network namespace with no credential or runner mounts.
IMAGE = "node:22.24.0-bookworm-slim@sha256:3f85f6ebae3420802287ac84c5d8f12390b5b594d1348c23940151ea59a2e3e6"
PRIVATE_NETS = ("0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8",
                "168.63.129.16/32", "169.254.0.0/16", "172.16.0.0/12", "192.168.0.0/16")
ISOLATED_COMMAND = r"""
set -eu
test "$(id -u)" -ne 0
test ! -e /var/run/docker.sock
test ! -e /run/docker.sock
test ! -e "$1"
test -z "${GH_READ_TOKEN+x}${GITHUB_TOKEN+x}${ACTIONS_RUNTIME_TOKEN+x}${ACTIONS_ID_TOKEN_REQUEST_TOKEN+x}${VERCEL_TOKEN+x}${SUPABASE_ACCESS_TOKEN+x}${GITHUB_ENV+x}${GITHUB_OUTPUT+x}${GITHUB_PATH+x}${GITHUB_WORKSPACE+x}"
if touch /input/.isolation-write-test 2>/dev/null; then exit 91; fi
# A live host TCP listener exists at $2:$3. Access must fail from this namespace.
node -e 'const net=require("node:net"); const s=net.connect(+process.argv[2],process.argv[1]); const t=setTimeout(()=>{s.destroy();process.exit(0)},1500); s.on("connect",()=>{clearTimeout(t);s.destroy();process.exit(92)}); s.on("error",()=>{clearTimeout(t);process.exit(0)})' "$2" "$3"
mkdir -p /work/home /work/source /work/tools
test "$(node --version)" = v22.24.0
npm install --prefix /work/tools --no-save --no-package-lock pnpm@10.34.10 vercel@69.10.0 || exit 93
export PATH=/work/tools/node_modules/.bin:/usr/local/bin:/usr/bin:/bin
test "$(pnpm --version)" = 10.34.10
vercel --version 2>&1 | grep -Eq '(^|[^0-9.])69[.]10[.]0([^0-9.]|$)'
cp -a /input/. /work/source
cd /work/source
if [ "$4" = production ]; then vercel build --standalone --non-interactive --prod || exit 94
else test "$4" = preview; vercel build --standalone --non-interactive || exit 94; fi
test "$(sha256sum pnpm-lock.yaml | cut -d ' ' -f 1)" = "$(sha256sum /input/pnpm-lock.yaml | cut -d ' ' -f 1)"
test -d .vercel/output
test ! -L .vercel/output
cp -a .vercel/output /result/output
"""

def docker_args(network, source, scratch, result, cidfile, uid, gid, key, host_probe, gateway, port, production=False, passwd=None, group=None):
    approved_key(key)
    require(type(uid) is int and uid > 0 and type(gid) is int and gid > 0, "Container must not run as root.")
    for p in (source, scratch, result):
        require(p.is_dir() and not p.is_symlink() and "," not in str(p), "Unsafe isolated bind path.")
    passwd=passwd or cidfile.parent/"passwd";group=group or cidfile.parent/"group"
    for p in (passwd,group):
        require(p.is_file() and not p.is_symlink() and "," not in str(p), "Unsafe synthetic user map.")
    return ["/usr/bin/docker", "run", "--rm", "--pull=missing", "--platform=linux/amd64",
            "--name", network+"-build", "--network", network, "--dns=1.1.1.1", "--dns=8.8.8.8", "--read-only", "--cap-drop=ALL", "--security-opt=no-new-privileges",
            "--user", f"{uid}:{gid}", "--pids-limit=512", "--memory=5g", "--memory-swap=5g", "--cpus=2",
            "--log-driver=none", "--init", "--cidfile", str(cidfile),
            "--sysctl", "net.ipv6.conf.all.disable_ipv6=1", "--sysctl", "net.ipv6.conf.default.disable_ipv6=1",
            "--tmpfs", "/tmp:rw,nosuid,nodev,size=512m",
            "--mount", f"type=bind,src={source},dst=/input,readonly",
            "--mount", f"type=bind,src={scratch},dst=/work",
            "--mount", f"type=bind,src={result},dst=/result",
            "--mount", f"type=bind,src={passwd},dst=/etc/passwd,readonly",
            "--mount", f"type=bind,src={group},dst=/etc/group,readonly",
            "--env", "HOME=/work/home", "--env", "XDG_CONFIG_HOME=/work/home/config",
            "--env", "CI=1", "--env", "NO_COLOR=1", "--env", "NEXT_TELEMETRY_DISABLED=1",
            "--env", "CYPRESS_INSTALL_BINARY=0", "--env", "VERCEL_TELEMETRY_DISABLED=1",
            "--env", "NEXT_PUBLIC_SUPABASE_URL=" + release.DEMO_URL,
            "--env", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=" + key,
            "--entrypoint", "/bin/sh", IMAGE, "-eu", "-c", ISOLATED_COMMAND, "isolated-build",
            str(host_probe), gateway, str(port), "production" if production else "preview"]

def isolated_build(root, source, result, key, production=False):
    import ipaddress
    import socket
    import uuid
    uid, gid = os.getuid(), os.getgid()
    require(uid > 0 and gid > 0, "Expected non-root hosted runner.")
    scratch=root/"scratch";scratch.mkdir()
    auth=root/"docker-client";auth.mkdir()
    cidfile=root/"container-id"
    passwd=root/"passwd";group=root/"group"
    passwd.write_text(f"root:x:0:0:root:/root:/bin/sh\nbuild:x:{uid}:{gid}:build:/work/home:/bin/sh\n",encoding="ascii")
    group.write_text(f"root:x:0:\nbuild:x:{gid}:\n",encoding="ascii")
    host_probe=root/"host-only-sentinel";host_probe.write_text("isolation",encoding="ascii")
    docker_env={"PATH":"/usr/sbin:/usr/bin:/bin", "HOME":str(auth),
                "DOCKER_CONFIG":str(auth), "DOCKER_HOST":"unix:///var/run/docker.sock"}
    ident=uuid.uuid4().hex[:10];network="crescedia-preview-"+ident;bridge="cdp"+ident
    rules=[];net_created=False;listener=None;failure=None
    def run(args,timeout=30):
        p=subprocess.run(args,env=docker_env,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,
                         stderr=subprocess.DEVNULL,text=True,timeout=timeout,check=False)
        require(p.returncode==0,"Isolated build infrastructure command failed.")
        return p.stdout
    def iptables(table,action,chain,args):
        run(["/usr/bin/sudo","-n",table,"-w","5",action,chain]+args,15)
    def add(table,chain,args):
        iptables(table,"-I",chain,["1"]+args);rules.append((table,chain,args))
        iptables(table,"-C",chain,args)
    try:
        run(["/usr/bin/docker","network","create","--driver","bridge","--ipv6=false",
             "--opt","com.docker.network.bridge.name="+bridge,network]);net_created=True
        data=json.loads(run(["/usr/bin/docker","network","inspect",network]))
        require(len(data)==1 and data[0].get("Name")==network and data[0].get("Driver")=="bridge"
                and data[0].get("EnableIPv6") is False and data[0].get("Options",{}).get("com.docker.network.bridge.name")==bridge,
                "Unexpected candidate network.")
        gateway=str(ipaddress.IPv4Address(data[0]["IPAM"]["Config"][0]["Gateway"]))
        # INPUT blocks all host services. DOCKER-USER blocks link-local metadata
        # and private destinations; IPv6 blocked as well. No weaker fallback.
        add("/usr/sbin/iptables","INPUT",["-i",bridge,"-j","DROP"])
        for subnet in PRIVATE_NETS:
            add("/usr/sbin/iptables","DOCKER-USER",["-i",bridge,"-d",subnet,"-j","DROP"])
        for chain in ("INPUT","FORWARD"):
            add("/usr/sbin/ip6tables",chain,["-i",bridge,"-j","DROP"])
        listener=socket.socket(socket.AF_INET,socket.SOCK_STREAM);listener.bind((gateway,0));listener.listen(1)
        port=listener.getsockname()[1]
        args=docker_args(network,source,scratch,result,cidfile,uid,gid,key,host_probe,gateway,port,production)
        # Candidate output is untrusted: do not print it or hold arbitrary-size
        # output in memory. No Docker logging storage, either.
        p=subprocess.run(args,env=docker_env,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,
                         stderr=subprocess.DEVNULL,timeout=1050,check=False)
        category={91:"source-readonly",92:"host-network",93:"tool-install",94:"vercel-standalone-build"}.get(p.returncode,"other")
        require(p.returncode==0, "Isolated candidate build failed: "+category+"; exit="+str(p.returncode)+".")
    except BaseException as exc:
        failure=exc
    finally:
        if listener is not None: listener.close()
        # Clean by unique trusted name even if the CLI died before writing cidfile.
        # Stop candidate processes before scanning any result or removing firewall.
        stopped=not net_created
        if net_created:
            try:
                ids=run(["/usr/bin/docker","ps","-aq","--filter","name=^/"+network+"-build$"]).splitlines()
                require(len(ids)<=1 and all(re.fullmatch(r"[0-9a-f]{12,64}",x) for x in ids),
                        "Unexpected candidate container identity.")
                if ids: run(["/usr/bin/docker","rm","-f",network+"-build"])
                require(not run(["/usr/bin/docker","ps","-aq","--filter","name=^/"+network+"-build$"]).strip(),
                        "Candidate container still running.")
                stopped=True
            except Exception as e:
                if failure is None: failure=e
        # Preserve firewall on an unconfirmed stop; never weaken an active
        # untrusted container during cleanup. The ephemeral runner is discarded.
        if stopped:
            for table,chain,args in reversed(rules):
                try:iptables(table,"-D",chain,args)
                except Exception as e:
                    if failure is None: failure=e
            if net_created:
                try:run(["/usr/bin/docker","network","rm",network])
                except Exception as e:
                    if failure is None: failure=e
    if failure is not None: raise failure
    output=result/"output"
    require(set(result.iterdir())=={output} and output.is_dir() and not output.is_symlink(),
            "Unexpected candidate output directory.")
    print("Isolated candidate live namespace, host-sentinel, frozen lock and tool checks passed.", flush=True)
    return output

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

def probe(source, home, files, key, path, secrets, transfer, production=False):
    require(REQUIRED <= set(files), "Monorepo root files omitted.")
    require(source.is_dir() and not source.is_symlink() and not any(source.iterdir()), "Expected fresh source directory.")
    require(home.is_dir() and not home.is_symlink() and not any(home.iterdir()), "Expected fresh trusted staging directory.")
    approved_key(key)
    for name, data in files.items():
        preview.path_allowed(name)
        dest = source / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
    cache = source / ".vercel"
    cache.mkdir()
    (cache / "project.json").write_text(json.dumps(cache_project()), encoding="utf-8")
    (cache / (".env.production.local" if production else ".env.preview.local")).write_text("NEXT_PUBLIC_SUPABASE_URL=" + release.DEMO_URL +
        "\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=" + key + "\n", encoding="utf-8")
    root=source.parent
    result=root/"result"; result.mkdir()
    output=isolated_build(root,source,result,key,production)
    release.build_scan(secrets,output)
    transfer(output)
    print("Container-isolated local BOA build and archive succeeded; no deployment or provider credential.", flush=True)


FORMAT = "boa-v3-preview-1"
MAX_ARCHIVE = 512 * 1024**2
MAX_ENTRY = 128 * 1024**2
MAX_COUNT = 50000
DENIED = {".git", ".vercel", ".npmrc", ".netrc", ".ssh", ".aws", ".pypirc"}

def exact_name(env, target="preview"):
    run, attempt = env["GITHUB_RUN_ID"], env["GITHUB_RUN_ATTEMPT"]
    require(re.fullmatch(r"[1-9][0-9]{0,19}", run) and re.fullmatch(r"[1-9][0-9]{0,9}", attempt),
            "Malformed automatic preview run identity.")
    require(target in ("preview","production"), "Unexpected artifact target.")
    return f"crescedia-{target}-{run}-{attempt}.tar"

def provenance(env, event, fetch):
    pr, sha, trigger = auto.context(env,event,fetch)
    require(env["PR_NUMBER"] == pr and env["EXPECTED_SHA"] == sha, "Prepared preview context changed.")
    exact_name(env)
    return {"format": FORMAT, "pr": pr, "sha": sha, "main": env["GITHUB_SHA"],
            "run": int(env["GITHUB_RUN_ID"]), "attempt": int(env["GITHUB_RUN_ATTEMPT"]),
            "foundationRun": trigger[0], "foundationAttempt": trigger[1]}

# These are the exact two tracked, public-only local template files. Vercel's
# real standalone BOA duplicates .env.example in function traces. No arbitrary
# dotenv contents, links, directories, case variants, or other names allowed.
APPROVED_EXAMPLES=(
    (176,"ea9f638e904ddf38c5fa00ceee5ba406d1ad46984667c4d5fe122cffd8635c5c","web-local-template"),
    (223,"d9cd49daea16c13cdb9f57a92d0445db81b29c09d361b79e748197a6d6a56dd6","mobile-local-template"),
)

def example_path(name):
    parts=name.split("/")
    return len(parts)>=4 and parts[:2]==["output","functions"] and parts[-1]==".env.example"

def example_size(size):
    return any(size==n for n,_,_ in APPROVED_EXAMPLES)

def check_example(name,size,source):
    if not example_path(name):return None
    require(example_size(size),"Unexpected tracked dotenv template size in BOA.")
    data=source.read(size+1)
    digest=hashlib.sha256(data).hexdigest()
    labels=[label for n,h,label in APPROVED_EXAMPLES if len(data)==size==n and digest==h]
    require(len(labels)==1,"Unexpected tracked dotenv template bytes in BOA.")
    return labels[0]

def verify_archive_examples(archive,members):
    counts={}
    for name,m in members.items():
        if not example_path(name):continue
        with archive.extractfile(m) as stream:
            label=check_example(name,m.size,stream)
        counts[label]=counts.get(label,0)+1
    print("Verified exact public-only BOA dotenv templates:",json.dumps(counts,sort_keys=True))

def safe_member(name):
    require(isinstance(name,str) and 0 < len(name) <= 1024 and not name.startswith("/")
            and "\\" not in name and all(ord(c)>=32 and ord(c)!=127 for c in name),
            "Unsafe build archive path.")
    parts=name.split("/")
    require(all(p not in ("",".","..") and p.lower() not in DENIED
                and (not p.lower().startswith(".env") or example_path(name) and i==len(parts)-1)
                for i,p in enumerate(parts)),
            "Unsafe or credential-bearing build archive path.")
    require(name=="manifest.json" or parts[0]=="output","Unexpected build archive root.")

def safe_link(member):
    target=member.linkname
    require(target and not target.startswith("/") and "\\" not in target
            and all(ord(c)>=32 and ord(c)!=127 for c in target),"Unsafe build archive symlink.")
    normalized=posixpath.normpath(posixpath.join(posixpath.dirname(member.name),target))
    require(normalized.startswith("output/") and normalized!=member.name, "Build archive symlink escapes output.")

def member_map(archive):
    result={}; total=0
    for m in archive:
        safe_member(m.name)
        require(m.name not in result and len(result)<MAX_COUNT
                and (m.isfile() or m.isdir() or m.issym()) and not m.islnk()
                and not getattr(m,"sparse",None), "Duplicate or unsupported build archive member.")
        require(type(m.size) is int and 0<=m.size<=MAX_ENTRY
                and (m.isfile() or m.size==0), "Invalid or oversized build archive member.")
        total+=m.size
        require(total<=MAX_ARCHIVE,"Build archive expansion exceeds limit.")
        if example_path(m.name):
            require(m.isfile() and example_size(m.size),"Dotenv template must be an exact-sized physical BOA file.")
        if m.issym(): safe_link(m)
        result[m.name]=m
    manifest=result.get("manifest.json")
    require(manifest is not None and manifest.isfile() and 0<manifest.size<=4096
            and result.get("output") is not None and result["output"].isdir(),"Build archive manifest/output missing.")
    for name in result:
        if name=="manifest.json" or name=="output":continue
        parent=posixpath.dirname(name)
        require(parent in result and result[parent].isdir(),"Build archive ancestor missing or not a directory.")
    return result

def pack(output, destination, expected):
    require(not destination.exists() and not destination.is_symlink(),"Build archive destination already exists.")
    with destination.open("xb") as stream, tarfile.open(fileobj=stream,mode="w:",format=tarfile.PAX_FORMAT) as archive:
        data=json.dumps(expected,sort_keys=True,separators=(",",":")).encode()
        manifest=tarfile.TarInfo("manifest.json");manifest.size=len(data);manifest.mode=0o644
        archive.addfile(manifest,io.BytesIO(data))
        count=1;total=len(data)
        def emit(path,name):
            nonlocal count,total
            safe_member(name); count+=1
            require(count<=MAX_COUNT,"Build archive member limit exceeded.")
            mode=path.lstat().st_mode
            if example_path(name):
                require(stat.S_ISREG(mode),"Dotenv template must be a physical BOA file.")
            info=tarfile.TarInfo(name)
            if stat.S_ISDIR(mode):
                info.type=tarfile.DIRTYPE;info.mode=0o755;archive.addfile(info)
            elif stat.S_ISLNK(mode):
                info.type=tarfile.SYMTYPE;info.mode=0o777;info.linkname=os.readlink(path)
                safe_link(info);archive.addfile(info)
            else:
                require(stat.S_ISREG(mode),"Unsupported prebuilt output object.")
                info.size=path.stat().st_size;total+=info.size
                require(info.size<=MAX_ENTRY and total<=MAX_ARCHIVE,"Build archive size limit exceeded.")
                info.mode=0o755 if mode & 0o111 else 0o644
                with path.open("rb") as source:
                    if example_path(name):
                        check_example(name,info.size,source);source.seek(0)
                    archive.addfile(info,source)
        emit(output,"output")
        def walk_error(_): raise release.ReleaseError("Unable to enumerate complete build output.")
        for folder,dirs,files in os.walk(output,followlinks=False,onerror=walk_error):
            for name in sorted(dirs+files):
                path=Path(folder)/name
                emit(path,"output/"+path.relative_to(output).as_posix())
    require(destination.stat().st_size<=MAX_ARCHIVE,"Build archive exceeds transfer cap.")
    # Validate our own packed bytes before upload, including link ancestor policy.
    with tarfile.open(destination,mode="r:") as archive:
        members=member_map(archive)
        require(json.load(archive.extractfile(members["manifest.json"]))==expected,"Build archive manifest mismatch.")
        verify_archive_examples(archive,members)
    print("Verified bounded raw prebuilt archive; files:",count,"bytes:",destination.stat().st_size)

def file_digest(path):
    with path.open("rb") as stream: return hashlib.file_digest(stream,"sha256").hexdigest()

def transfer_metadata(env, fetch, target="preview"):
    ident=env["ARTIFACT_ID"]; digest=env["ARTIFACT_DIGEST"]
    require(re.fullmatch(r"[1-9][0-9]{0,19}",ident) and re.fullmatch("[0-9a-f]{64}",digest),
            "Malformed artifact identity/digest.")
    artifact=fetch("/actions/artifacts/"+ident)
    require(artifact["id"]==int(ident) and artifact["name"]==exact_name(env,target)
            and artifact["expired"] is False and artifact["workflow_run"]["id"]==int(env["GITHUB_RUN_ID"])
            and artifact["workflow_run"]["head_sha"]==env["GITHUB_SHA"]
            and type(artifact["size_in_bytes"]) is int and 0<artifact["size_in_bytes"]<=MAX_ARCHIVE
            and artifact["digest"]=="sha256:"+digest,"Artifact provenance or transfer digest mismatch.")
    return artifact["size_in_bytes"]

def verify_transfer(env,event):
    auto.automatic_gate(env,event,foundation.get)
    provenance(env,event,foundation.get)
    transfer_metadata(env,foundation.get)
    print("Same-run bounded raw artifact pre-download metadata verified.")

def verify_artifact(env, path, fetch, target="preview"):
    size=transfer_metadata(env,fetch,target)
    require(path.is_file() and not path.is_symlink() and path.stat().st_size==size
            and file_digest(path)==env["ARTIFACT_DIGEST"], "Raw transfer size or digest mismatch.")
    print("Same-run raw artifact, exact bytes and digest verified.")

def unpack(path, destination, expected):
    require(destination.is_dir() and not destination.is_symlink() and not any(destination.iterdir()),
            "Expected empty protected output destination.")
    require(path.is_file() and not path.is_symlink() and 0<path.stat().st_size<=MAX_ARCHIVE,
            "Unsafe or oversized raw artifact.")
    with tarfile.open(path,mode="r:") as archive:
        members=member_map(archive)
        require(json.load(archive.extractfile(members["manifest.json"]))==expected,"Build artifact context mismatch.")
        verify_archive_examples(archive,members)
        items=[(name,m) for name,m in members.items() if name.startswith("output/")]
        for name,m in sorted(items,key=lambda item:item[0].count("/")):
            if m.isdir(): (destination / name.removeprefix("output/")).mkdir()
        for name,m in items:
            if not m.isfile(): continue
            target=destination/name.removeprefix("output/")
            with archive.extractfile(m) as source,target.open("xb") as dest:
                remaining=m.size
                while remaining:
                    chunk=source.read(min(remaining,1024*1024))
                    require(bool(chunk),"Truncated build archive member.");dest.write(chunk);remaining-=len(chunk)
                require(not source.read(1),"Oversized build archive member.")
            target.chmod(0o755 if m.mode & 0o111 else 0o644)
        # No links exist while any directory or file is created.
        for name,m in items:
            if m.issym(): (destination/name.removeprefix("output/")).symlink_to(m.linkname)
    print("Protected publisher extracted only validated Build Output API files.")

def publish_identity(stdout):
    data=json.loads(stdout); deployment=data.get("deployment",{})
    identifier,url=deployment.get("id"),deployment.get("url")
    require(data.get("status")=="ok" and isinstance(identifier,str) and re.fullmatch(r"dpl_[A-Za-z0-9]+",identifier)
            and isinstance(url,str) and re.fullmatch(r"https://crescedia-demo-[a-z0-9-]+\.vercel\.app",url)
            and deployment.get("readyState")=="READY" and deployment.get("target") in (None,"preview"),
            "Unexpected prebuilt preview deployment envelope; inspect before retry.")
    return identifier,url

def build(env,event):
    check=lambda: auto.automatic_gate(env,event,foundation.get)
    sha=check(); expected=provenance(env,event,foundation.get)
    require(not env.get("VERCEL_TOKEN") and not env.get("SUPABASE_ACCESS_TOKEN"),
            "Provider credential present in candidate build.")
    key=env.get("PUBLIC_SUPABASE_KEY","");approved_key(key)
    secrets=[env.get(k,"") for k in ("GH_READ_TOKEN","GITHUB_TOKEN","ACTIONS_RUNTIME_TOKEN","ACTIONS_ID_TOKEN_REQUEST_TOKEN")]
    files=preview.candidate_source(sha,[s.encode() for s in secrets if s],env["GITHUB_SHA"])
    preview.scan_candidate(files)
    destination=Path(env["RUNNER_TEMP"])/exact_name(env)
    with tempfile.TemporaryDirectory(prefix="crescedia-preview-build-") as tmp:
        root=Path(tmp);source=root/"source";source.mkdir();home=root/"home";home.mkdir()
        probe(source,home,files,key,env["PATH"],secrets,lambda out:pack(out,destination,expected))
    # Guard stale PR before making the artifact available for transfer.
    check()

def candidate_git_metadata(env, event, fetch, sha, pr):
    # The publisher checkout is protected main, not the PR. Vercel CLI
    # reads Git metadata from that checkout by default. Bind explicit
    # descriptive metadata to GitHub's exact reviewed PR head, not HEAD.
    # docs: https://vercel.com/docs/cli/deploy#meta and /cli/list#meta
    require(re.fullmatch(r"[0-9a-f]{40}",sha) and re.fullmatch(r"[1-9][0-9]{0,8}",pr),
            "Invalid reviewed preview Git identity.")
    live=fetch("/pulls/"+pr)
    head=live["head"]; repository=head["repo"]
    branch=head["ref"]
    require(live["state"]=="open" and live.get("draft") is False and live.get("merged") is False
            and head["sha"]==sha and env["EXPECTED_SHA"]==sha and env["PR_NUMBER"]==pr
            and event["workflow_run"]["head_sha"]==sha and event["workflow_run"]["head_branch"]==branch
            and repository["full_name"]==auto.REPO
            and type(repository.get("id")) is int and repository["id"]>0
            and isinstance(branch,str) and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._/-]{0,199}",branch)
            and not any(part in ("",".","..") or part.endswith(".lock") for part in branch.split("/"))
            and ".." not in branch and not branch.endswith("."),
            "Exact reviewed PR Git metadata unavailable; no publication.")
    commit=fetch("/commits/"+sha)
    require(commit.get("sha")==sha and isinstance(commit.get("commit"),dict)
            and isinstance(commit["commit"].get("message"),str),
            "Exact reviewed Git commit metadata unavailable.")
    lines=commit["commit"]["message"].splitlines()
    title=lines[0] if lines else ""
    require(0<len(title)<=256 and all(c.isprintable() for c in title),
            "Unexpected reviewed Git commit title; no publication.")
    return {"githubCommitSha":sha,"githubCommitRef":branch,"githubCommitMessage":title},repository["id"]


def git_meta_flags(expected):
    metadata,_=expected
    require(set(metadata)=={"githubCommitSha","githubCommitRef","githubCommitMessage"},
            "Unexpected preview Git metadata keys.")
    # Do not use githubDeployment=1, Git linking, branch domains or
    # provider configuration changes: this is descriptive metadata only.
    return [arg for k in sorted(metadata) for arg in ("--meta",k+"="+metadata[k])]


def check_git_metadata(data, expected):
    metadata,repo_id=expected
    actual=data.get("meta")
    require(isinstance(actual,dict) and all(actual.get(k)==v for k,v in metadata.items()),
            "Provider preview Git metadata differs from exact reviewed candidate; inspect existing deployment, no retry.")
    source=data.get("gitSource")
    if source is not None and source!={}:
        require(isinstance(source,dict) and source.get("type")=="github"
                and source.get("sha")==metadata["githubCommitSha"]
                and source.get("ref") in (metadata["githubCommitRef"],"refs/heads/"+metadata["githubCommitRef"])
                and (source.get("repoId") is None or str(source["repoId"])==str(repo_id)),
                "Provider preview Git source conflicts with exact reviewed candidate; inspect, no retry.")


def publish(env,event):
    check=lambda: auto.automatic_gate(env,event,foundation.get)
    sha=check(); expected=provenance(env,event,foundation.get);pr=env["PR_NUMBER"]
    git_expected=candidate_git_metadata(env,event,foundation.get,sha,pr)
    auto.publish_inputs(env)
    token=env["VERCEL_TOKEN"];require(not any(c.isspace() for c in token),"Invalid environment credential.")
    download=Path(env["RUNNER_TEMP"])/"crescedia-preview-download"
    path=download/exact_name(env)
    require(download.is_dir() and not download.is_symlink() and set(download.iterdir())=={path},
            "Unexpected raw artifact download contents.")
    verify_artifact(env,path,foundation.get)
    # Trusted checkout only. Candidate-supplied files are confined to prebuilt output.
    cache=release.ROOT/".vercel"; require(not cache.exists() and not cache.is_symlink(),"Stale publisher project cache.")
    cache.mkdir();output=cache/"output";output.mkdir()
    unpack(path,output,expected)
    release.build_scan([token,env["GH_READ_TOKEN"],env.get("ACTIONS_RUNTIME_TOKEN","")],output)
    (cache/"project.json").write_text(json.dumps(cache_project()),encoding="utf-8")
    release.safe_project_cache(preview.PROJECT,preview.TEAM)
    key=env["PUBLIC_SUPABASE_KEY"]
    release.check_public({"NEXT_PUBLIC_SUPABASE_URL":release.DEMO_URL,"NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY":key})
    fetch=lambda p:release.api_get(p,token,preview.TEAM)
    preview.verify_hobby(lambda p:release.api_get(p,token),env["CREDENTIAL_SOURCE"])
    print("Live Hobby team verified; checking production binding and exact deduplication.",flush=True)
    before=preview.binding(fetch)
    reused=auto.existing_preview(fetch,sha,pr,before[0],prebuilt=True)
    # Keep current PR, main, reviewed exact CI, backend and live Git
    # identity bound to the provider write. Ref/title are never from BOA.
    def check_git():
        check()
        require(candidate_git_metadata(env,event,foundation.get,sha,pr)==git_expected,
                "Reviewed PR Git metadata changed; no publication.")
    check_git()
    if reused is None:
        with tempfile.TemporaryDirectory(prefix="crescedia-preview-publish-home-") as home:
            cli_env={"PATH":env["PATH"],"HOME":home,"RUNNER_TEMP":env["RUNNER_TEMP"],"CI":"1","NO_COLOR":"1",
                     "VERCEL_TELEMETRY_DISABLED":"1","VERCEL_TOKEN":token,
                     "VERCEL_PROJECT_ID":preview.PROJECT,"VERCEL_ORG_ID":preview.TEAM}
            require(command(["node","--version"],release.ROOT,cli_env,60)=="v22.24.0","Wrong pinned publisher Node.")
            version=command(["vercel","--version"],release.ROOT,cli_env,60)
            require(re.search(r"(?<![\d.])69\.10\.0(?![\d.])",version),"Wrong pinned publisher CLI.")
            check_git()
            identifier,url=publish_identity(release.run_cli(["deploy","--prebuilt","--non-interactive","--no-retry",
                "--meta","previewSha="+sha,"--meta","previewPr="+pr,"--meta","sourceFormat="+FORMAT]
                +git_meta_flags(git_expected),"Publish verified isolated prebuilt Preview",cli_env))
            print("Vercel CLI returned READY Preview identity; checking authenticated provider readback.",flush=True)
    else:
        identifier=reused["id"];url=None
    data=fetch("/v13/deployments/"+identifier)
    verified=preview.check_preview(data,sha,pr,before[0],identifier,prebuilt=True)
    require(url in (None,verified) and data.get("readyState")=="READY","Prebuilt preview is not READY.")
    check_git_metadata(data,git_expected)
    print("Provider READY Preview, exact custom metadata and candidate Git identity verified:",identifier,flush=True)
    require(preview.binding(fetch)==before,"Production alias changed; inspect immediately.")
    require(not set(data.get("alias") or []) & set(before[1]),"Preview unexpectedly holds production alias.")
    print("Production binding unchanged; verifying anonymous public HTTPS reachability.",flush=True)
    status=preview.https_status(verified)
    print("Verified prebuilt preview SHA:",sha,"| Production alias unchanged |",status,"|",verified)
    auto.output("url",verified)

def self_test():
    from unittest.mock import patch
    def rejects(fn,*args):
        try:fn(*args)
        except (release.ReleaseError,KeyError,ValueError,tarfile.TarError):return
        raise AssertionError("Expected prebuilt preview refusal.")
    # Exact live GitHub metadata, with all fields coming from the verified
    # PR/commit rather than the trusted publisher checkout or build archive.
    git_sha="a"*40;git_pr="7";git_branch="docs/verified-preview";git_title="docs: verify Preview"
    git_env={"EXPECTED_SHA":git_sha,"PR_NUMBER":git_pr}
    git_event={"workflow_run":{"head_sha":git_sha,"head_branch":git_branch}}
    git_live={"state":"open","draft":False,"merged":False,
              "head":{"sha":git_sha,"ref":git_branch,"repo":{"full_name":auto.REPO,"id":13}}}
    git_commit={"sha":git_sha,"commit":{"message":git_title+"\n\nDetails"}}
    def git_fetch(path):
        if path=="/pulls/"+git_pr:return git_live
        if path=="/commits/"+git_sha:return git_commit
        raise AssertionError("Unexpected fixture request.")
    git_expected=candidate_git_metadata(git_env,git_event,git_fetch,git_sha,git_pr)
    assert git_expected==({"githubCommitSha":git_sha,"githubCommitRef":git_branch,"githubCommitMessage":git_title},13)
    flags=git_meta_flags(git_expected)
    assert flags==["--meta","githubCommitMessage="+git_title,"--meta","githubCommitRef="+git_branch,
                   "--meta","githubCommitSha="+git_sha]
    for change in ({"state":"closed"},{"draft":True},{"merged":True},
                   {"head":{**git_live["head"],"sha":"b"*40}},
                   {"head":{**git_live["head"],"ref":"main"}},
                   {"head":{**git_live["head"],"repo":{"full_name":"fork/repo","id":13}}}):
        rejects(candidate_git_metadata,git_env,git_event,
                lambda path:{**git_live,**change} if path.startswith("/pulls/") else git_fetch(path),git_sha,git_pr)
    for branch in ("bad branch","../escape","docs//bad","docs/x.lock","docs/unsafe."):
        rejects(candidate_git_metadata,git_env,{"workflow_run":{"head_sha":git_sha,"head_branch":branch}},
                lambda path:{**git_live,"head":{**git_live["head"],"ref":branch}} if path.startswith("/pulls/") else git_fetch(path),
                git_sha,git_pr)
    for bad_commit in ({"sha":"b"*40,"commit":{"message":git_title}},
                       {"sha":git_sha,"commit":{"message":""}},
                       {"sha":git_sha,"commit":{"message":"x"*257}},
                       {"sha":git_sha,"commit":{"message":"bad\x00title"}}):
        rejects(candidate_git_metadata,git_env,git_event,
                lambda path:bad_commit if path.startswith("/commits/") else git_fetch(path),git_sha,git_pr)
    provider_git={"meta":{**git_expected[0],"previewSha":git_sha,"previewPr":git_pr}}
    check_git_metadata(provider_git,git_expected)
    check_git_metadata({**provider_git,"gitSource":{"type":"github","sha":git_sha,"ref":git_branch,"repoId":13}},git_expected)
    for key in git_expected[0]:
        rejects(check_git_metadata,{**provider_git,"meta":{**provider_git["meta"],key:"wrong"}},git_expected)
    for source in ({"type":"github","sha":"b"*40,"ref":git_branch},
                   {"type":"github","sha":git_sha,"ref":"main"},
                   {"type":"github","sha":git_sha,"ref":git_branch,"repoId":14},
                   {"type":"gitlab","sha":git_sha,"ref":git_branch},
                   "unexpected"):
        rejects(check_git_metadata,{**provider_git,"gitSource":source},git_expected)
    key="sb_publishable_fixture"
    manifest={"format":FORMAT,"pr":"7","sha":"a"*40,"main":"b"*40,"run":91,"attempt":2,
              "foundationRun":81,"foundationAttempt":3}
    env={"GITHUB_RUN_ID":"91","GITHUB_RUN_ATTEMPT":"2","GITHUB_SHA":"b"*40,
         "ARTIFACT_ID":"19","ARTIFACT_DIGEST":""}
    assert exact_name(env)== "crescedia-preview-91-2.tar" and exact_name(env,"production")=="crescedia-production-91-2.tar"
    with tempfile.TemporaryDirectory() as tmp,patch.object(preview,"PUBLIC_KEY_DIGEST",hashlib.sha256(key.encode()).hexdigest()):
        root=Path(tmp);source=root/"source";source.mkdir();home=root/"home";home.mkdir()
        rejects(approved_key,"sb_secret_fixture")
        scratch=root/"fixture-scratch";scratch.mkdir();result=root/"fixture-result";result.mkdir()
        (root/"passwd").write_text("fixture");(root/"group").write_text("fixture")
        args=docker_args("fixture-network",source,scratch,result,root/"cid",1001,1001,key,root/"sentinel","172.18.0.1",12345)
        assert args[:5]==["/usr/bin/docker","run","--rm","--pull=missing","--platform=linux/amd64"]
        for flag in ("--read-only","--cap-drop=ALL","--security-opt=no-new-privileges","--log-driver=none","--init"):
            assert flag in args
        mounts=[args[i+1] for i,s in enumerate(args) if s=="--mount"]
        assert mounts==[f"type=bind,src={source},dst=/input,readonly",
                        f"type=bind,src={scratch},dst=/work",f"type=bind,src={result},dst=/result",
                        f"type=bind,src={root}/passwd,dst=/etc/passwd,readonly",f"type=bind,src={root}/group,dst=/etc/group,readonly"]
        envs=[args[i+1] for i,s in enumerate(args) if s=="--env"]
        assert len(envs)==9 and all(not e.startswith(("GH_","GITHUB_","ACTIONS_","VERCEL_TOKEN","SUPABASE_ACCESS_TOKEN")) for e in envs)
        assert "--privileged" not in args and "--pid" not in args and "--ipc" not in args and "--env-file" not in args
        assert IMAGE.endswith("sha256:3f85f6ebae3420802287ac84c5d8f12390b5b594d1348c23940151ea59a2e3e6")
        assert args[-1]=="preview" and docker_args("fixture-network",source,scratch,result,root/"cid",1001,1001,key,root/"sentinel","172.18.0.1",12345,True)[-1]=="production"
        rejects(docker_args,"fixture-network",source,scratch,result,root/"cid",0,1001,key,root/"sentinel","172.18.0.1",12345)
        assert "169.254.0.0/16" in PRIVATE_NETS and "touch /input/.isolation-write-test" in ISOLATED_COMMAND
        seen=[]
        def simulate(workspace,src,res,public,production=False):
            assert workspace==root and src==source and public==key and not production
            seen.append((src,res))
            out=res/"output";out.mkdir();return out
        transferred=[]
        with patch(__name__+".isolated_build",side_effect=simulate),patch.object(release,"build_scan") as scan:
            probe(source,home,{f:b"fixture" for f in REQUIRED},key,"/fixture",[],transferred.append)
            scan.assert_called_once_with([],root/"result/output")
        assert seen==[(source,root/"result")] and transferred==[root/"result/output"]
        output=root/"output";output.mkdir()
        (output/"config.json").write_text('{"version":3}')
        (output/"static").mkdir();(output/"static/index.html").write_text("test")
        function=output/"functions"/"physical.func";function.mkdir(parents=True)
        (function/".vc-config.json").write_text("{}");(function/"index.js").write_text("test")
        public_template=(release.ROOT/"apps/web/.env.example").read_bytes()
        template=function/".env.example";template.write_bytes(public_template)
        (function/"node_modules").mkdir();(function/"node_modules"/"dependency").symlink_to("../index.js")
        (output/"functions"/"alias.func").symlink_to("physical.func")
        release.build_scan([],output)
        archive=root/exact_name(env);pack(output,archive,manifest)
        destination=root/"unpacked";destination.mkdir();unpack(archive,destination,manifest)
        assert (destination/"config.json").read_bytes()==(output/"config.json").read_bytes()
        assert (destination/"static/index.html").read_bytes()==b"test"
        assert (destination/"functions"/"alias.func").is_symlink()
        assert (destination/"functions"/"physical.func"/"node_modules"/"dependency").is_symlink()
        assert (destination/"functions"/"physical.func"/".env.example").read_bytes()==public_template
        # Exact same-sized malicious bytes fail at sender and independently at receiver.
        template.write_bytes(b"x"*len(public_template));rejects(pack,output,root/"bad-sender.tar",manifest)
        template.write_bytes(public_template)
        forged=root/"forged-template.tar"
        with tarfile.open(archive,"r:") as src,tarfile.open(forged,"w:",format=tarfile.PAX_FORMAT) as dest:
            for member in src:
                if member.isfile():
                    data=src.extractfile(member).read()
                    if example_path(member.name):data=b"x"*member.size
                    dest.addfile(member,io.BytesIO(data))
                else:dest.addfile(member)
        empty=root/"empty-template";empty.mkdir();rejects(unpack,forged,empty,manifest);assert not any(empty.iterdir())
        release.build_scan([],destination)
        wrong=root/"wrong";wrong.mkdir();rejects(unpack,archive,wrong,{**manifest,"sha":"c"*40})
        assert not any(wrong.iterdir())
        digest=file_digest(archive);env["ARTIFACT_DIGEST"]=digest
        fixture={"id":19,"name":exact_name(env),"expired":False,"workflow_run":{"id":91,"head_sha":env["GITHUB_SHA"]},
                 "size_in_bytes":archive.stat().st_size,"digest":"sha256:"+digest}
        verify_artifact(env,archive,lambda _:fixture)
        for field,v in (("expired",True),("name","other.tar"),("size_in_bytes",0),("size_in_bytes",MAX_ARCHIVE+1),("digest","sha256:"+"0"*64),
                        ("workflow_run",{"id":90,"head_sha":env["GITHUB_SHA"]}),
                        ("workflow_run",{"id":91,"head_sha":"a"*40})):
            rejects(verify_artifact,env,archive,lambda _:{**fixture,field:v})
        rejects(verify_artifact,{**env,"ARTIFACT_DIGEST":"0"*64},archive,lambda _:fixture)
        for name in ("../escape","/escape","output/../escape","output/./escape","output/.env.local",
                     "output/a\\b","other/file","output/","output/.git/config","output/static/.env.example",
                     "output/functions/x/.ENV.EXAMPLE","output/functions/x/.env.example/child","output/functions/x/.env.production.local"):
            rejects(safe_member,name)
        def info(name,kind=tarfile.REGTYPE,link=""):
            item=tarfile.TarInfo(name);item.type=kind;item.linkname=link;return item
        meta=info("manifest.json");meta.size=10
        out=info("output",tarfile.DIRTYPE)
        for items in ([meta,out,info("output/file"),info("output/file")],
                      [meta,out,info("output/file",tarfile.LNKTYPE,"output/other")],
                      [meta,out,info("output/link",tarfile.SYMTYPE,"../../escape")],
                      [meta,out,info("output/link",tarfile.SYMTYPE,"a"),info("output/link/file")],
                      [meta,out,info("output/fifo",tarfile.FIFOTYPE)],
                      [meta,out,info("output/missing/file")]):
            rejects(member_map,items)
        huge=info("output/huge");huge.size=MAX_ENTRY+1;rejects(member_map,[meta,out,huge])
        funcs=info("output/functions",tarfile.DIRTYPE);fdir=info("output/functions/x",tarfile.DIRTYPE)
        for bad in (info("output/functions/x/.env.example",tarfile.DIRTYPE),
                    info("output/functions/x/.env.example",tarfile.SYMTYPE,"index.js"),
                    info("output/functions/x/.env.example")):
            rejects(member_map,[meta,out,funcs,fdir,bad])
    deployment={"id":"dpl_fixture","url":"https://crescedia-demo-preview.vercel.app","readyState":"READY","target":None}
    assert publish_identity(json.dumps({"status":"ok","deployment":deployment}))==("dpl_fixture",deployment["url"])
    for field,value in (("target","production"),("readyState","ERROR"),("url","https://wrong.example"),("id","bad")):
        rejects(publish_identity,json.dumps({"status":"ok","deployment":{**deployment,field:value}}))
    exact={"id":"dpl_fixture","projectId":preview.PROJECT,"ownerId":preview.TEAM,"target":None,
           "meta":{"previewSha":"a"*40,"previewPr":"7","sourceFormat":FORMAT},"prebuilt":True,
           "url":"crescedia-demo-preview.vercel.app"}
    args=("a"*40,"7","dpl_prod","dpl_fixture")
    assert preview.check_preview(exact,*args,prebuilt=True)=="https://"+exact["url"]
    rejects(preview.check_preview,exact,*args) # manual source cannot reuse a prebuilt preview
    for bad in ({**exact,"target":"production"},{**exact,"prebuilt":False},{**exact,"meta":{**exact["meta"],"sourceFormat":"legacy"}}):
        try: preview.check_preview(bad,*args,prebuilt=True)
        except release.ReleaseError: pass
        else: raise AssertionError("Unsafe prebuilt identity accepted.")
    ready={**exact,"readyState":"READY"}
    def deployment_fetch(path):
        return {"deployments":[ready],"pagination":{"next":None}} if path.startswith("/v7/") else ready
    assert auto.existing_preview(deployment_fetch,args[0],args[1],args[2],prebuilt=True)=={"id":"dpl_fixture"}
    rejects(auto.existing_preview,deployment_fetch,args[0],args[1],args[2])
    print("Prebuilt preview self-tests passed: cold build contract, bounded archive, exact provenance and preview-only identity.")

if __name__ == "__main__":
    parser=argparse.ArgumentParser();parser.add_argument("mode",choices=("build","publish","verify-transfer","self-test"));args=parser.parse_args()
    try:
        if args.mode=="self-test": self_test()
        else:
            env=dict(os.environ);event=auto.event_data(env)
            if args.mode=="build": build(env,event)
            elif args.mode=="verify-transfer": verify_transfer(env,event)
            else: publish(env,event)
    except release.ReleaseError as exc:
        raise SystemExit(str(exc)) from None
    except Exception:
        raise SystemExit("Prebuilt preview stopped; raw exception withheld; inspect before retry.") from None
