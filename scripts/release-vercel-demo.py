"""B02 manual prebuilt Web demo. No bootstrap, Git linking, billing or domain writes."""
import argparse
import base64
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
PROJECT_NAME = "crescedia-demo"
DEMO_REF = "zoaxysnhxpksiwcyrpco"
DEMO_URL = "https://" + DEMO_REF + ".supabase.co"
PUBLIC = {"NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"}
CLI_VERSION = "69.10.0"
TEAM_SLUG = "teste-8d60"
CONFIRM = "PUBLISH_CRESCEDIA_DEMO"


class ReleaseError(Exception):
    pass


def require(condition, message):
    if not condition:
        raise ReleaseError(message)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise ReleaseError("Redirect refused during demo verification.")


def read_url(url, headers, limit=4_000_000):
    req = urllib.request.Request(url, headers=headers, method="GET")
    try:
        with urllib.request.build_opener(NoRedirect()).open(req, timeout=30) as response:
            require(response.status == 200, "Unexpected provider/HTTPS response.")
            raw = response.read(limit + 1)
        require(len(raw) <= limit, "Unexpected provider response size.")
        return raw
    except urllib.error.HTTPError as err:
        code = err.code
        raise ReleaseError("Provider/HTTPS request stopped: HTTP " + str(code) + ". Raw response withheld.") from None
    except OSError:
        raise ReleaseError("Provider/HTTPS request unavailable.") from None


def api_get(path, token, team_id=None):
    # Team-scoped temporary credentials target only the verified team; a
    # project-scoped token does not require team selection in the API.
    if team_id:
        path += ("&" if "?" in path else "?") + "teamId=" + team_id
    raw = read_url("https://api.vercel.com" + path,
                   {"Authorization": "Bearer " + token, "Accept": "application/json"})
    try:
        return json.loads(raw)
    except ValueError:
        raise ReleaseError("Unexpected Vercel JSON; raw response withheld.") from None


def check_project(project, project_id, team_id):
    require(isinstance(project, dict) and project.get("id") == project_id
            and project.get("accountId") == team_id and project.get("name") == PROJECT_NAME,
            "Vercel project or team identity mismatch.")
    require(project.get("framework") == "nextjs" and project.get("rootDirectory") == "apps/web",
            "Vercel Next.js/rootDirectory settings differ.")
    require(project.get("nodeVersion") == "22.x" and project.get("sourceFilesOutsideRootDirectory") is True,
            "Project must explicitly use Node 22.x and shared workspace sources.")
    require(not project.get("link") and not project.get("gitRepository"),
            "Git integration present; refuse to publish or change project.")
    # Do not update settings automatically. The checked-in vercel.json fixes
    # install/build commands; reject custom remote output directory.
    require(project.get("outputDirectory") in (None, ""), "Unexpected custom output directory.")


def check_domains(data, project_id):
    require(isinstance(data, dict) and isinstance(data.get("domains"), list)
            and isinstance(data.get("pagination"), dict) and data["pagination"].get("next") is None,
            "Could not verify complete domain scope.")
    for domain in data["domains"]:
        require(isinstance(domain, dict) and domain.get("projectId") == project_id
                and re.fullmatch(r"crescedia-demo(?:-[a-z0-9-]+)?\.vercel\.app", domain.get("name", ""))
                and not domain.get("redirect"), "Non-demo/custom/redirect domain present; refused.")


def check_env_metadata(data):
    # The API documents array and wrapped list variants. No decrypt=true:
    # inspect names/targets only, not values. No arbitrary extra custom env.
    if isinstance(data, dict):
        require(isinstance(data.get("envs"), list) and not data.get("pagination", {}).get("next"),
                "Unexpected or paginated environment response.")
        data = data["envs"]
    require(isinstance(data, list), "Unexpected environment metadata.")
    keys = []
    for item in data:
        require(isinstance(item, dict), "Malformed environment metadata.")
        require(item.get("key") in PUBLIC and item.get("target") == ["production"]
                and not item.get("gitBranch") and not item.get("customEnvironmentIds")
                and item.get("type") in ("plain", "encrypted"),
                "Only the two public, Production-only Supabase variables are allowed.")
        keys.append(item["key"])
    require(len(keys) == 2 and set(keys) == PUBLIC, "Required unique public project variables missing.")


def parse_dotenv(raw):
    """Parse only simple literal dotenv assignments; never source or expand."""
    values = {}
    for line in raw.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        m = re.fullmatch(r"([A-Z][A-Z0-9_]*)=(.*)", line)
        require(m is not None, "Unexpected dotenv syntax.")
        key, value = m.groups()
        require(key in PUBLIC | {"VERCEL_OIDC_TOKEN"} and key not in values,
                "Unexpected or duplicate pulled variable.")
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        require(re.fullmatch(r"[A-Za-z0-9_./:-]+", value) is not None,
                "Pulled value is not a simple literal.")
        values[key] = value
    require(PUBLIC <= set(values), "Missing pulled public configuration.")
    return values


def public_key_valid(key):
    if re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", key):
        return True
    if not re.fullmatch(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+", key):
        return False
    try:
        middle = key.split(".")[1]
        claims = json.loads(base64.urlsafe_b64decode(middle + "=" * (-len(middle) % 4)))
    except (ValueError, TypeError):
        return False
    return isinstance(claims, dict) and claims.get("role") == "anon" and claims.get("ref") == DEMO_REF


def check_public(values, read=read_url):
    require(values.get("NEXT_PUBLIC_SUPABASE_URL") == DEMO_URL, "Supabase HTTPS demo reference mismatch.")
    key = values.get("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "")
    require(public_key_valid(key), "Supabase client key rejected (not publishable/anon for this demo).")
    headers = {"apikey": key, "Accept": "application/json"}
    if not key.startswith("sb_publishable_"):
        headers["Authorization"] = "Bearer " + key
    raw = read(DEMO_URL + "/rest/v1/rpc/backend_readiness", headers)
    require(json.loads(raw) == "crescedia-ready-v1", "Remote read-only readiness RPC failed.")
    print("Verified exact HTTPS Supabase demo and read-only readiness RPC; values omitted.")


def verify_scope(project_id, team_id, token, scope):
    require(scope in ("team-temporary", "team-automatic", "project"), "Unknown credential scope.")
    api_team = team_id if scope in ("team-temporary", "team-automatic") else None
    if api_team:
        team = api_get("/v2/teams/" + team_id, token)
        require(isinstance(team,dict) and team.get("id")==team_id and team.get("slug")==TEAM_SLUG
                and isinstance(team.get("billing"),dict) and team["billing"].get("plan")=="hobby",
                "Scoped Vercel token team is not the approved Hobby scope.")
        # Same enum and plan policy as preflight: no paid overages on Hobby.
        # https://vercel.com/pricing
        usage = team.get("defaultContinuousUsageKind", "unmetered")
        require(usage is not None, "Hobby default continuous usage category is null.")
        require(usage in ("unmetered", "metered"), "Hobby default continuous usage category is unknown.")
        if usage == "metered":
            print("Hobby team: metered usage category; free hosting limits apply.")
        print("Verified expected Hobby team with team-scoped token.")
    else:
        print("Project scope: Hobby plan previously verified; billing requires dashboard recheck.")
    check_project(api_get("/v9/projects/" + project_id, token, api_team), project_id, team_id)
    check_domains(api_get("/v9/projects/" + project_id + "/domains?limit=100", token, api_team), project_id)
    check_env_metadata(api_get("/v10/projects/" + project_id + "/env", token, api_team))
    print("Exact dedicated Vercel project, monorepo settings, domain scope and public env metadata verified.")


def run_cli(args, stage, env, timeout=900):
    # CLI stdout/stderr can contain decrypted envs, token or config. Never
    # forward or upload. Keep only a safe phase/exit status and verified URL.
    try:
        result = subprocess.run(["vercel", *args], cwd=ROOT, env=env,
                                stdin=subprocess.DEVNULL, capture_output=True, text=True,
                                timeout=timeout, check=False)
    except (OSError, subprocess.TimeoutExpired):
        raise ReleaseError(stage + ": CLI unavailable or timed out.") from None
    require(result.returncode == 0, stage + f": CLI exited {result.returncode}; raw output withheld; inspect provider before retry.")
    return result.stdout.strip()


def version(cmd, expected):
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=20, check=False)
    # Vercel CLI version may be written to stderr, unlike node/pnpm.
    combined = result.stdout + "\n" + result.stderr
    require(result.returncode == 0 and re.search(r"(?<![\d.])" + re.escape(expected) + r"(?![\d.])", combined),
            "Pinned toolchain version mismatch.")


def safe_project_cache(project_id, team_id):
    cache = ROOT / ".vercel/project.json"
    require(cache.is_file() and not cache.is_symlink(), "Vercel project cache absent/unsafe.")
    data = json.loads(cache.read_text(encoding="utf-8"))
    require(data.get("projectId") == project_id and data.get("orgId") == team_id,
            "Vercel cache linked to unexpected target.")


def pulled_env():
    path = ROOT / ".vercel/.env.production.local"
    require(path.is_file() and not path.is_symlink(), "Pulled production env missing/unsafe.")
    return path, parse_dotenv(path.read_text(encoding="utf-8"))


def check_prebuilt_link(output, path):
    # The pinned Vercel CLI preserves FileFsRef symlinks when assembling a
    # standalone Lambda. The uploader transmits link text + mode (not the
    # dereferenced file), so keep supported relative links but confine each
    # dependency link to its own physical function. BOA separately permits
    # a route .func alias pointing straight to another physical .func.
    functions = output / "functions"
    parts = path.relative_to(output).parts
    ancestors = [i for i, part in enumerate(parts[1:-1], 1) if part.endswith(".func")]
    location = ("inside-func" if parts[0] == "functions" and ancestors else
                "route-alias" if parts[0] == "functions" and path.name.endswith(".func") else
                "function-tree" if parts[0] == "functions" else
                "static" if parts[0] == "static" else "other-output")

    def deny(reason):
        # Fixed categories only: never disclose a generated name, target or value.
        raise ReleaseError(f"Unsafe prebuilt symlink; location={location}; reason={reason}.")

    if location not in ("inside-func", "route-alias"):
        deny("unsupported-location")
    internal = location == "inside-func"
    boundary = output.joinpath(*parts[:ancestors[0]+1]) if internal else functions
    if not stat.S_ISDIR(boundary.lstat().st_mode):
        deny("nonphysical-root")
    if internal:
        if path.name == ".vc-config.json":
            deny("function-config-link")
        try:
            if not stat.S_ISREG((boundary / ".vc-config.json").lstat().st_mode):
                deny("nonphysical-function-config")
        except OSError:
            deny("missing-function-config")

    count = 0

    def resolve(link_path, active):
        nonlocal count
        count += 1
        if link_path in active:
            deny("link-cycle")
        if count > 40:
            deny("link-resolution-limit")
        active = active | {link_path}
        try:
            raw_target = os.readlink(link_path)
        except OSError:
            deny("link-unreadable")
        if raw_target.startswith("/"):
            deny("absolute-target")
        if not raw_target:
            deny("empty-target")
        current = link_path.parent
        try:
            # Preserve POSIX separators and dot components: e.g. `file/`
            # and `file/.` require a directory and must not resolve as `file`.
            for component in raw_target.split("/"):
                # Use a physical current path: '..' is evaluated *after*
                # expanding any preceding nested symlink, just as the OS does.
                if not stat.S_ISDIR(current.lstat().st_mode):
                    deny("non-directory-component")
                if component in ("", "."):
                    continue
                current = current.parent if component == ".." else current / component
                if current != boundary and boundary not in current.parents:
                    deny("escaping-target")
                mode = current.lstat().st_mode
                if stat.S_ISLNK(mode):
                    if not internal:
                        deny("alias-chain")
                    current = resolve(current, active)
                elif not (stat.S_ISREG(mode) or stat.S_ISDIR(mode)):
                    deny("special-target")
            mode = current.lstat().st_mode
            if not (stat.S_ISREG(mode) or stat.S_ISDIR(mode)):
                deny("special-target")
            if stat.S_ISDIR(mode) and (current == link_path.parent or current in link_path.parents):
                deny("directory-ancestor-cycle")
            return current
        except OSError:
            deny("missing-or-unreadable-target")

    destination = resolve(path, set())
    if not internal:
        relative = destination.relative_to(functions).parts
        if (not relative or not destination.name.endswith(".func") or
                any(part.endswith(".func") for part in relative[:-1]) or not destination.is_dir()):
            deny("unrecognized-route-target")
        try:
            if not stat.S_ISREG((destination / ".vc-config.json").lstat().st_mode):
                deny("nonphysical-function-config")
        except OSError:
            deny("missing-function-config")
    return location


BOA_CONFIG_LIMIT = 4_000_000


def parse_boa_config(raw):
    # The pinned CLI uses JSON.parse; avoid ambiguous duplicate keys and
    # non-JSON constants. Never include generated content in errors.
    def unique_keys(items):
        result = {}
        for key, value in items:
            require(key not in result, "Duplicate key in prebuilt output config.")
            result[key] = value
        return result

    def invalid_constant(_):
        raise ReleaseError("Invalid prebuilt output JSON constant.")

    require(len(raw) <= BOA_CONFIG_LIMIT, "Oversized prebuilt output config.")
    try:
        data = json.loads(raw.decode("utf-8"), object_pairs_hook=unique_keys,
                          parse_constant=invalid_constant)
    except (UnicodeError, ValueError, RecursionError):
        raise ReleaseError("Invalid prebuilt output config JSON.") from None
    require(isinstance(data, dict), "Invalid prebuilt output config object.")
    # CLI @vercel/cli-support 69.10.0 filesWithoutFsRefs2 only emits
    # filePathMap for non-standalone builds. During deployment, the uploader
    # reads map values relative to the deployment root, not the BOA output
    # directory. No map is legitimate for our pinned standalone contract,
    # including an empty/null map. Existing contained symlinks remain valid.
    require("filePathMap" not in data, "External file map forbidden in standalone prebuilt output.")
    return data


def read_boa_config(path):
    require(stat.S_ISREG(path.lstat().st_mode), "Nonphysical prebuilt output config.")
    with path.open("rb") as stream:
        return parse_boa_config(stream.read(BOA_CONFIG_LIMIT + 1))


def build_scan(values, output=None):
    if output is None:
        output = ROOT / ".vercel/output"
    require(output.is_dir() and not output.is_symlink()
            and output.resolve(strict=True) == output.absolute(), "Missing or unsafe prebuilt output.")
    config = output / "config.json"
    require(config.is_file() and not config.is_symlink(), "Missing Vercel Build Output API config.")
    data = read_boa_config(config)
    require(data.get("version") == 3, "Unexpected Build Output API version.")
    require(not data.get("crons") and not data.get("schedules"), "Unexpected scheduled work in build output.")
    raw = [v.encode() for v in values if v]
    def walk_error(_):
        raise ReleaseError("Unable to inspect all prebuilt output files.")

    def entries():
        # os.walk without followlinks visits every physical directory; unlike
        # glob, an inaccessible directory is explicitly a fatal scan error.
        for directory, dirs, files in os.walk(output, onerror=walk_error, followlinks=False):
            for name in dirs + files:
                yield Path(directory) / name

    processed = aliases = internal_links = 0
    for path in entries():
        mode = path.lstat().st_mode
        # The uploader discovers every basename .vc-config.json, including
        # nested physical files. Reject config aliases/directories and any
        # decoded map before either build auto-publish or prebuilt upload.
        if path.name == ".vc-config.json":
            require(stat.S_ISREG(mode), "Nonphysical function config in prebuilt output.")
            read_boa_config(path)
        # The same physical destination is visited by this non-link-following
        # traversal; neither alias content nor a path can hide a credential.
        name = os.fsencode(path.relative_to(output))
        require(not any(v in name for v in raw), "Public build output contains a provider credential.")
        if stat.S_ISLNK(mode):
            require(not any(v in os.fsencode(os.readlink(path)) for v in raw),
                    "Public build output contains a provider credential.")
            if check_prebuilt_link(output, path) == "route-alias":
                aliases += 1
            else:
                internal_links += 1
            continue
        if stat.S_ISDIR(mode):
            continue
        require(stat.S_ISREG(mode), "Unexpected special file in prebuilt output.")
        # Check exact provider token/OIDC value; not a proof against encoded or
        # transformed secrets. Source secret scan already required by Foundation.
        with path.open("rb") as stream:
            tail = b""
            overlap = max((len(v) for v in raw), default=1) - 1
            while chunk := stream.read(1024 * 1024):
                part = tail + chunk
                require(not any(v in part for v in raw), "Public build output contains a provider credential.")
                tail = part[-overlap:] if overlap else b""
        processed += 1
    require(processed > 1, "Empty prebuilt output.")
    print(f"Prebuilt output checked: {processed} files, {aliases} contained function aliases, {internal_links} contained internal links, Build Output API v3, no external file map, raw provider token/OIDC or schedule.")


def deploy_identity(stdout):
    # CLI 69.10.0 non-interactive success envelope contains deployment
    # with id, HTTPS url, readyState and target. Never print raw JSON.
    try:
        payload = json.loads(stdout)
    except ValueError:
        raise ReleaseError("Deployment JSON not returned; inspect before retry.") from None
    require(isinstance(payload, dict) and payload.get("status") == "ok"
            and isinstance(payload.get("deployment"), dict),
            "Unexpected CLI deployment envelope; inspect before retry.")
    deployment = payload["deployment"]
    identifier, url = deployment.get("id"), deployment.get("url")
    require(isinstance(identifier, str) and re.fullmatch(r"dpl_[A-Za-z0-9]+", identifier)
            and isinstance(url, str) and re.fullmatch(r"https://crescedia-demo-[a-z0-9-]+\.vercel\.app", url)
            and deployment.get("readyState") == "READY" and deployment.get("target") == "production",
            "Unexpected CLI deployment identity or state; inspect before retry.")
    return identifier, url


def check_deployment(data, project_id, team_id, sha, identifier, url):
    # GET /v13/deployments/{idOrUrl}: authenticated owner response
    # (not the reduced public view or /v7 list result).
    require(isinstance(data, dict) and data.get("id") == identifier
            and data.get("projectId") == project_id and data.get("ownerId") == team_id
            and data.get("target") == "production" and data.get("readyState") == "READY"
            and data.get("prebuilt") is True
            and isinstance(data.get("meta"), dict) and data["meta"].get("releaseSha") == sha
            and data.get("url") == url.removeprefix("https://")
            and data.get("aliasAssigned") is True and not data.get("aliasError")
            and data.get("readySubstate", "PROMOTED") == "PROMOTED",
            "Deployment ID/project/owner/SHA/prebuilt/production readiness mismatch; inspect before retry.")
    aliases = data.get("alias", [])
    require(isinstance(aliases, list) and all(isinstance(item, str) for item in aliases),
            "Malformed deployment alias response.")
    return set(aliases)


def smoke(url):
    try:
        raw = read_url(url + "/foundation", {"Accept":"text/html"})
    except ReleaseError:
        return False
    return b"Hackathon 2027" in raw and "Aguardando interação.".encode() in raw


def self_test():
    def rejects(fn,*args):
        try:
            fn(*args)
        except ReleaseError:
            return
        raise AssertionError("Expected denial")
    project, team = "prj_Test123", "team_Test123"
    obj = {"id":project,"accountId":team,"name":PROJECT_NAME,"framework":"nextjs",
           "rootDirectory":"apps/web","nodeVersion":"22.x","sourceFilesOutsideRootDirectory":True}
    check_project(obj,project,team)
    for k,v in (("id","prj_Wrong"),("accountId","team_Wrong"),("nodeVersion","24.x"),
                ("rootDirectory","."),("sourceFilesOutsideRootDirectory",False),("link",{"type":"github"})):
        rejects(check_project,{**obj,k:v},project,team)
    check_domains({"domains":[],"pagination":{"next":None}},project)
    rejects(check_domains,{"domains":[{"name":"example.com","projectId":project}],"pagination":{"next":None}},project)
    rejects(check_domains,{"domains":[],"pagination":{"next":123}},project)
    variables = [{"key":k,"target":["production"],"type":"plain"} for k in PUBLIC]
    check_env_metadata(variables)
    # Verify the actual team-scoped release path with mocked read-only provider responses.
    from unittest.mock import patch
    team_obj = {"id":team,"slug":TEAM_SLUG,"billing":{"plan":"hobby"}}
    domains = {"domains":[],"pagination":{"next":None}}
    for category in ({},{"defaultContinuousUsageKind":"unmetered"},{"defaultContinuousUsageKind":"metered"}):
        with patch(__name__+".api_get",side_effect=[{**team_obj,**category},obj,domains,variables]) as get:
            verify_scope(project,team,"fixture","team-temporary")
            assert get.call_count == 4
    for plan in ("pro","enterprise",None):
        with patch(__name__+".api_get",return_value={**team_obj,"billing":{"plan":plan},"defaultContinuousUsageKind":"metered"}) as get:
            rejects(verify_scope,project,team,"fixture","team-temporary")
            assert get.call_count == 1
    for invalid in (None,"unknown","",True,[],{}):
        with patch(__name__+".api_get",return_value={**team_obj,"defaultContinuousUsageKind":invalid}) as get:
            try:
                verify_scope(project,team,"fixture","team-temporary")
            except ReleaseError as failure:
                assert str(failure) == ("Hobby default continuous usage category is null." if invalid is None
                                        else "Hobby default continuous usage category is unknown.")
            else:
                raise AssertionError("Expected denial")
            assert get.call_count == 1
    for key,value in (("id","team_Wrong"),("slug","other"),("billing",None)):
        with patch(__name__+".api_get",return_value={**team_obj,key:value,"defaultContinuousUsageKind":"metered"}) as get:
            rejects(verify_scope,project,team,"fixture","team-temporary")
            assert get.call_count == 1
    rejects(check_env_metadata,variables+[{"key":"PRIVATE_TOKEN","target":["production"],"type":"plain"}])
    rejects(check_env_metadata,[{**variables[0],"target":["preview"]},variables[1]])
    raw = "# Vercel\nNEXT_PUBLIC_SUPABASE_URL=" + DEMO_URL + "\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_" + "fixture\nVERCEL_OIDC_TOKEN=fixture.token\n"
    parsed=parse_dotenv(raw)
    check_public(parsed,lambda url,headers:b'"crescedia-ready-v1"')
    rejects(check_public,{**parsed,"NEXT_PUBLIC_SUPABASE_URL":"http://10.0.2.2:54321"})
    rejects(check_public,{**parsed,"NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY":"sb_"+"secret_fixture"})
    rejects(parse_dotenv,raw+"PRIVATE_TOKEN=wrong")
    rejects(parse_dotenv,raw+"NEXT_PUBLIC_SUPABASE_URL="+DEMO_URL)
    rejects(parse_dotenv,raw.replace(DEMO_URL,"$(whoami)"))
    sha = "a"*40
    identifier, url = "dpl_Test123", "https://crescedia-demo-test123.vercel.app"
    envelope={"status":"ok","deployment":{"id":identifier,"url":url,
               "readyState":"READY","target":"production","productionUrl":"https://crescedia-demo.vercel.app"},
              "message":"Deployment ready."}
    assert deploy_identity(json.dumps(envelope))==(identifier,url)
    rejects(deploy_identity,url)
    rejects(deploy_identity,json.dumps({**envelope,"status":"error"}))
    for key, value in (("id","other"),("url","https://example.com"),("readyState","ERROR"),("target",None)):
        rejects(deploy_identity,json.dumps({**envelope,"deployment":{**envelope["deployment"],key:value}}))
    deployment={"id":identifier,"projectId":project,"ownerId":team,"target":"production",
                "readyState":"READY","readySubstate":"PROMOTED","meta":{"releaseSha":sha},
                "url":url.removeprefix("https://"),"prebuilt":True,"aliasAssigned":True,
                "alias":["crescedia-demo.vercel.app"]}
    args=(project,team,sha,identifier,url)
    assert check_deployment(deployment,*args)=={"crescedia-demo.vercel.app"}
    for key,value in (("id","dpl_Other"),("projectId","prj_Other"),("ownerId","team_Other"),
                      ("target",None),("readyState","ERROR"),("readySubstate","STAGED"),
                      ("meta",{"releaseSha":"b"*40}),("prebuilt",False),("url","other.vercel.app"),
                      ("aliasAssigned",False),("aliasError",{"code":"error"})):
        rejects(check_deployment,{**deployment,key:value},*args)
    # The older /v7 list shape is not proof of the exact deployed object.
    rejects(check_deployment,{"uid":identifier,"state":"READY","url":deployment["url"]},*args)
    # Strict decoded JSON checks, including escaped keys and duplicate fields.
    assert parse_boa_config(b'{"handler":"index.js","runtime":"nodejs22.x"}')["handler"] == "index.js"
    for invalid_config in (b'{"filePathMap":{"index.js":".env"}}',
                           b'{"filePathMap":{"index.js":"../outside"}}',
                           b'{"filePathMap":{"index.js":"/etc/fixture"}}',
                           b'{"filePathMap":{}}', b'{"filePathMap":null}',
                           b'{"filePathMap":false}', b'{"filePathMap":[]}',
                           b'{"filePathMap":{"index.js":"functions/real.func/index.js"}}',
                           b'{"filePath\\u004dap":{"index.js":"fixture"}}',
                           b'{"filePathMap":{"index.js":"fixture"},"filePathMap":{}}',
                           b'{"handler":"different","handler":"index.js"}',
                           b'{"handler":NaN}', b'{"handler":', b'[]',
                           b'null', b'\xff'):
        rejects(parse_boa_config, invalid_config)
    rejects(parse_boa_config, b" " * (BOA_CONFIG_LIMIT + 1))
    # Offline BOA fixtures exercising the exact scan, not a looser helper.
    from tempfile import TemporaryDirectory
    with TemporaryDirectory() as tmp:
        output = Path(tmp) / "output"
        functions = output / "functions"
        real = functions / "real.func"
        route = functions / "nested"
        real.mkdir(parents=True)
        route.mkdir()
        (output / "config.json").write_text('{"version":3}')
        (real / ".vc-config.json").write_text('{"handler":"index.js"}')
        code = real / "index.js"
        code.write_text("fixture")
        token = "fixture-provider-credential"
        good = route / "index.rsc.func"
        good.symlink_to("../real.func")
        build_scan([token], output)
        # Synthetic references to files outside BOA must never pass, even if
        # no provider token is present in the JSON or the scanned output.
        (Path(tmp) / "external.txt").write_text(token)
        function_config = real / ".vc-config.json"
        function_config.write_text('{"handler":"index.js","filePathMap":{"index.js":"external.txt"}}')
        rejects(build_scan, [token], output)
        function_config.write_text('{"handler":"index.js"}')
        nested_config = real / "nested" / ".vc-config.json"
        nested_config.parent.mkdir()
        nested_config.write_text('{"filePathMap":{}}')
        rejects(build_scan, [], output)
        nested_config.unlink()
        nested_config.mkdir()
        rejects(build_scan, [], output)
        nested_config.rmdir()
        nested_config.parent.rmdir()
        build_scan([token], output)
        # The target is scanned despite the alias, including secret bytes in
        # file content and names. It remains rejected if the alias is absent.
        code.write_text(token)
        rejects(build_scan, [token], output)
        code.write_text("fixture")
        named = real / token
        named.write_text("fixture")
        rejects(build_scan, [token], output)
        named.unlink()
        outer = Path(tmp) / "outside.func"
        outer.mkdir()
        (outer / ".vc-config.json").write_text("{}")
        static = output / "static"
        static.mkdir()
        bad = route / "bad.func"
        for target in (str(real), "../../../outside.func", "../missing.func",
                       "../real.func/index.js", "../nested/index.rsc.func",
                       "bad.func", "../../functions/real.func",
                       "../nested/index.rsc.func/../real.func"):
            bad.symlink_to(target)
            rejects(build_scan, [], output)
            bad.unlink()
        # Special files, non-function route aliases, links in static,
        # and transitive/cyclic route aliases are forbidden.
        other = functions / "other.func"
        other.symlink_to("nested/bad.func")
        bad.symlink_to("../other.func")
        rejects(build_scan, [], output)
        other.unlink()
        bad.unlink()
        for path, target in ((static / "bad.func", "../functions/real.func"),
                             (real / "nested.func", ".."),
                             (functions / "not-a-function", "real.func")):
            path.symlink_to(target)
            rejects(build_scan, [], output)
            path.unlink()
        if hasattr(os, "mkfifo"):
            special = real / "fifo"
            os.mkfifo(special)
            rejects(build_scan, [], output)
            special.unlink()
        (real / ".vc-config.json").unlink()
        (real / ".vc-config.json").symlink_to("index.js")
        rejects(build_scan, [], output)
        (real / ".vc-config.json").unlink()
        (real / ".vc-config.json").write_text('{}')
        # Representative pnpm standalone layout, real package and bin plus
        # relative dir/file links and nested link components.
        modules = real / "node_modules"
        package = modules / ".pnpm/pkg@1.0.0/node_modules/pkg"
        package.mkdir(parents=True)
        executable = package / "cli.js"
        executable.write_text("fixture")
        (modules / "pkg").symlink_to(".pnpm/pkg@1.0.0/node_modules/pkg")
        (modules / ".bin").mkdir()
        (modules / ".bin/pkg").symlink_to("../pkg/cli.js")
        (modules / "pkg-next").symlink_to("pkg")
        # POSIX preserves directory requirements on trailing separators and
        # dot components, including after resolving a transitive file alias.
        (modules / "pkg-slash").symlink_to("pkg/")
        (modules / "pkg-dot").symlink_to("pkg/.")
        (modules / "pkg-repeated").symlink_to("pkg//./")
        (modules / ".bin/repeated").symlink_to("../pkg//./cli.js")
        build_scan([token], output)
        bad_posix = modules / ".bin/bad-posix"
        from errno import ENOTDIR
        for target in ("../pkg/cli.js/", "../pkg/cli.js/.", "../pkg/cli.js//.",
                       "pkg/", "pkg/."):
            bad_posix.symlink_to(target)
            try:
                bad_posix.stat()
            except OSError as exc:
                assert exc.errno == ENOTDIR
            else:
                raise AssertionError("Expected POSIX directory error")
            try:
                build_scan([], output)
            except ReleaseError as exc:
                assert "reason=non-directory-component" in str(exc)
            else:
                raise AssertionError("Expected directory-component denial")
            bad_posix.unlink()
        executable.write_text(token)
        rejects(build_scan, [token], output)
        executable.write_text("fixture")
        internal_bad = modules / "bad"
        for target in (str(executable), "../../../outside.func", "../missing", "bad",
                       "pkg/../../../../../../outside.func", "..", "../.vc-config.json/nope",
                       "../../nested/index.rsc.func/index.js"):
            internal_bad.symlink_to(target)
            rejects(build_scan, [], output)
            internal_bad.unlink()
        second = modules / "second"
        second.symlink_to("bad")
        internal_bad.symlink_to("second")
        rejects(build_scan, [], output)
        internal_bad.unlink(); second.unlink()
        # Transitive escape that returns into the function is still unsafe.
        second.symlink_to("../../real.func")
        internal_bad.symlink_to("second/index.js")
        rejects(build_scan, [], output)
        internal_bad.unlink(); second.unlink()
        if hasattr(os, "mkfifo"):
            special = modules / "pipe"
            os.mkfifo(special)
            internal_bad.symlink_to("pipe")
            rejects(build_scan, [], output)
            internal_bad.unlink(); special.unlink()
        build_scan([token], output)
    print("Vercel release negative tests passed: project/domain/env/public-key/target/SHA/BOA aliases.")


def main(stage):
    require(os.environ.get("GITHUB_ACTIONS")=="true" and os.environ.get("GITHUB_EVENT_NAME")=="workflow_dispatch"
            and os.environ.get("GITHUB_REF")=="refs/heads/main" and os.environ.get("REF_PROTECTED")=="true",
            "Requires protected main manual workflow.")
    sha = os.environ.get("EXPECTED_SHA","")
    require(re.fullmatch(r"[a-f0-9]{40}",sha) and os.environ.get("GITHUB_SHA")==sha,
            "Expected SHA mismatch.")
    project_id, team_id = os.environ.get("VERCEL_PROJECT_ID",""),os.environ.get("VERCEL_ORG_ID","")
    require(re.fullmatch(r"prj_[A-Za-z0-9]+",project_id) and re.fullmatch(r"team_[A-Za-z0-9]+",team_id),
            "Exact bootstrapped project/team IDs required.")
    token=os.environ.get("VERCEL_TOKEN","")
    require(bool(token) and not any(ch.isspace() for ch in token),"Missing project-scoped Vercel token.")
    source=os.environ.get("CREDENTIAL_SOURCE","")
    require(source in ("repository-temporary","environment"),"Explicit supported credential source required.")
    scope="team-temporary" if source=="repository-temporary" else "project"
    if stage=="publish":
        require(os.environ.get("BACKEND_VALIDATED_SHA")==sha,
                "Coordinator must attest isolated remote migration/schema/RLS readiness and SMTP configuration for this exact SHA.")
    if stage=="publish":
        require(os.environ.get("RELEASE_CONFIRMATION")==CONFIRM, "Explicit demo publication confirmation required.")
    return _release_stage(stage,sha,project_id,team_id,token,scope,before_publish=lambda:None)


def _release_stage(stage,sha,project_id,team_id,token,scope,before_publish):
    # Only trusted manual or automatic entry gates may call the internal stage.
    version(["node","--version"],"22.24.0")
    version(["pnpm","--version"],"10.34.10")
    version(["vercel","--version"],CLI_VERSION)
    verify_scope(project_id,team_id,token,scope)
    env = {k:os.environ[k] for k in ("PATH","HOME","USER","LANG","LC_ALL","TZ","RUNNER_TEMP",
                 "GITHUB_WORKSPACE","GITHUB_ACTIONS","CI","VERCEL_TOKEN","VERCEL_PROJECT_ID","VERCEL_ORG_ID")
           if k in os.environ}
    env.update({"VERCEL_TOKEN":token,"VERCEL_PROJECT_ID":project_id,"VERCEL_ORG_ID":team_id,
                "CI":"1","NO_COLOR":"1","NEXT_TELEMETRY_DISABLED":"1","CYPRESS_INSTALL_BINARY":"0",
                "VERCEL_TELEMETRY_DISABLED":"1"})
    if stage=="build":
        require(not (ROOT/".vercel").exists(),"Stale Vercel cache; use fresh isolated checkout.")
        run_cli(["pull","--yes","--environment=production","--non-interactive"],"Pull existing project",env)
        safe_project_cache(project_id,team_id)
        path,values=pulled_env()
        check_public(values)
        oidc=values.get("VERCEL_OIDC_TOKEN","")
        # Keep only public literals in build cache; no Vercel OIDC token.
        path.write_text("".join(key+"="+values[key]+"\n" for key in sorted(PUBLIC)),encoding="utf-8")
        env.update({k:values[k] for k in PUBLIC})
        # CLI auth may be needed by the pinned version even after pull. The
        # only provider token is project-scoped, never NEXT_PUBLIC; checkout
        # is exact protected SHA and source dependency gates already passed.
        run_cli(["build","--prod","--standalone","--non-interactive"],"Build production output",env)
        require(subprocess.run(["git","diff","--exit-code","--","pnpm-lock.yaml"],cwd=ROOT,
                               capture_output=True,check=False).returncode==0,"Frozen lockfile changed.")
        build_scan([token,oidc])
        print("Build-only finished; no deployment in this stage.")
    else:
        safe_project_cache(project_id,team_id)
        _,values=pulled_env()
        check_public(values)
        build_scan([token,values.get("VERCEL_OIDC_TOKEN","")])
        before_publish()
        stdout=run_cli(["deploy","--prebuilt","--prod","--non-interactive","--no-retry",
                        "--meta","releaseSha="+sha],"Deploy verified prebuilt demo",env)
        identifier,url=deploy_identity(stdout)
        api_team=team_id if scope in ("team-temporary", "team-automatic") else None
        deployment=api_get("/v13/deployments/"+identifier,token,api_team)
        assigned_aliases=check_deployment(deployment,project_id,team_id,sha,identifier,url)
        domains=api_get("/v9/projects/"+project_id+"/domains?limit=100",token,api_team)
        check_domains(domains,project_id)
        aliases=["https://"+item["name"] for item in domains["domains"] if item.get("verified") is True
                 and not item.get("gitBranch") and not item.get("customEnvironmentId")
                 and item["name"] in assigned_aliases]
        print("Verified deployment:",identifier,"SHA:",sha,"URL:",url)
        public_url=next((candidate for candidate in aliases+[url] if smoke(candidate)),None)
        require(public_url is not None,"Deployment exists but unauthenticated HTTPS smoke failed; do not retry blindly.")
        print("Public HTTPS foundation smoke:",public_url)
        print("B02 Web demo deployed; actual SMTP delivery, browser auth/role isolation and physical Android still need evidence.")
        return identifier,url


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--self-test",action="store_true")
    parser.add_argument("--stage",choices=("build","publish"))
    args=parser.parse_args()
    try:
        if args.self_test:
            self_test()
        else:
            require(args.stage is not None,"Explicit stage required.")
            main(args.stage)
    except ReleaseError as exc:
        raise SystemExit(str(exc)) from None
    except Exception:
        raise SystemExit("Vercel release stopped; raw exception withheld.") from None
