"""Manual B02 Vercel verification/bootstrap; no deployment."""
import json, os, re, sys, urllib.request, urllib.parse, urllib.error
TEAM_SLUG = "teste-8d60"
PROJECT_NAME = "crescedia-demo"
PROJECT_BODY = {"name": PROJECT_NAME, "framework": "nextjs",
                "rootDirectory": "apps/web", "skipGitConnectDuringLink": True}
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None
class RequestFailure(Exception):
    def __init__(self, status=None):
        self.status = status
class ScopeFailure(ValueError):
    pass
def require(condition, code="scope"):
    if not condition:
        raise ScopeFailure(code)
def verify_project(project, team_id, identifier=None):
    require(isinstance(project, dict), "project-response-shape")
    require(project.get("accountId") == team_id, "project-owner-mismatch")
    require(project.get("name") == PROJECT_NAME, "project-name-mismatch")
    actual = project.get("id")
    require(isinstance(actual, str) and re.fullmatch(r"prj_[A-Za-z0-9]+", actual) is not None, "project-id-invalid")
    require(identifier is None or actual == identifier, "project-id-mismatch")
    return actual
def execute(operation, team_id, source, request):
    require(operation in ("verify", "bootstrap"), "operation-invalid")
    require(re.fullmatch(r"team_[A-Za-z0-9]+", team_id) is not None, "team-id-invalid")
    require(source in ("environment", "repository-temporary"), "credential-source-invalid")
    if source == "environment":
        # Project-scoped credentials can read that exact project but may not
        # read the owning team. Do not broaden scope or fall back to bootstrap.
        require(operation == "verify", "project-token-verification-only")
        scope = urllib.parse.urlencode({"teamId": team_id})
        project = request("GET", "/v9/projects/" + PROJECT_NAME + "?" + scope)
        return ("project-existing", verify_project(project, team_id))
    team = request("GET", "/v2/teams/" + team_id)
    require(isinstance(team, dict), "team-response-shape")
    require(team.get("id") == team_id, "team-id-mismatch")
    require(team.get("slug") == TEAM_SLUG, "team-slug-mismatch")
    require(isinstance(team.get("billing"), dict), "team-billing-unavailable")
    require(team["billing"].get("plan") == "hobby", "team-not-hobby")
    # REST Get Team documents metered/unmetered (absent defaults to unmetered).
    # Hobby hosting is capped, not billed for overages: https://vercel.com/pricing
    # The plan guard above is mandatory; never infer plan from this enum.
    usage = team.get("defaultContinuousUsageKind", "unmetered")
    require(usage is not None, "team-default-usage-null")
    require(usage in ("unmetered", "metered"), "team-default-usage-unknown")
    if usage == "metered":
        print("Hobby team: metered usage category; free hosting limits apply.")
    scope = urllib.parse.urlencode({"teamId": team_id})
    listing = request("GET", "/v10/projects?" + scope + "&limit=100")
    # The official v10 endpoint documents array and paginated variants.
    # Never infer absence from a full page or a continuation cursor.
    if isinstance(listing, list):
        projects = listing
        require(len(projects) < 100, "project-list-full")
    else:
        require(isinstance(listing, dict) and isinstance(listing.get("projects"), list), "project-list-shape")
        projects = listing["projects"]
        require(isinstance(listing.get("pagination"), dict), "project-list-pagination-shape")
        require(listing["pagination"].get("next") is None, "project-list-continuation")
    require(all(isinstance(project,dict) and project.get("accountId") == team_id for project in projects), "project-list-owner-mismatch")
    matches = [project for project in projects if project.get("name") == PROJECT_NAME]
    require(len(matches) <= 1, "project-name-ambiguous")
    if matches:
        project_id = verify_project(matches[0],team_id)
        verified = request("GET", "/v9/projects/" + project_id + "?" + scope)
        verify_project(verified, team_id, project_id)
        return ("existing", project_id)
    if operation == "verify":
        return ("absent", None)
    require(not projects, "team-not-empty")  # Dedicated team must be empty before first bootstrap.
    # Confirm exact-name absence before the single, explicit bootstrap POST.
    try:
        existing = request("GET", "/v9/projects/" + PROJECT_NAME + "?" + scope)
    except RequestFailure as failure:
        if failure.status != 404:
            raise
    else:
        project_id = verify_project(existing, team_id)
        return ("existing", project_id)
    created = request("POST", "/v11/projects?" + scope, PROJECT_BODY)
    project_id = verify_project(created, team_id)
    verified = request("GET", "/v9/projects/" + project_id + "?" + scope)
    verify_project(verified, team_id, project_id)
    require(verified.get("framework") == "nextjs" and verified.get("rootDirectory") == "apps/web"
            and not verified.get("link") and not verified.get("gitRepository"), "created-project-settings-mismatch")
    return ("created", project_id)
def self_test():
    team_id = "team_Test123"
    team = {"id":team_id,"slug":TEAM_SLUG,"billing":{"plan":"hobby"}}
    project = {"id":"prj_Test123","name":PROJECT_NAME,"accountId":team_id,
               "framework":"nextjs","rootDirectory":"apps/web"}
    def mock(responses):
        calls = []
        def request(method, path, body=None):
            calls.append((method,path,body))
            require(bool(responses))
            value = responses.pop(0)
            if isinstance(value,Exception):
                raise value
            return value
        return request,calls
    def run(mode, responses, expected, methods, source="repository-temporary"):
        request,calls = mock(responses)
        require(execute(mode,team_id,source,request)==expected)
        require([call[0] for call in calls]==methods and not responses)
        return calls
    def denied(mode, responses, methods, source="repository-temporary", target=team_id, code=None):
        request,calls = mock(responses)
        try: execute(mode,target,source,request)
        except (ValueError,RequestFailure,KeyError) as failure:
            if code is not None:
                require(isinstance(failure, ScopeFailure) and str(failure) == code)
        else: raise AssertionError("expected denial")
        require([call[0] for call in calls]==methods)
    run("verify",[team,[]],("absent",None),["GET","GET"])
    run("verify",[team,{"projects":[],"pagination":{"next":None}}],("absent",None),["GET","GET"])
    run("verify",[team,[project],project],("existing",project["id"]),["GET","GET","GET"])
    run("bootstrap",[team,[project],project],("existing",project["id"]),["GET","GET","GET"])
    run("bootstrap",[team,[],project],("existing",project["id"]),["GET","GET","GET"])
    calls=run("bootstrap",[team,[],RequestFailure(404),project,project],("created",project["id"]),["GET","GET","GET","POST","GET"])
    require(calls[3][1]=="/v11/projects?teamId="+team_id and calls[3][2]==PROJECT_BODY)
    denied("invalid",[],[])
    denied("bootstrap",[{**team,"slug":"other"}],["GET"])
    denied("bootstrap",[{**team,"id":"team_Other"}],["GET"])
    denied("bootstrap",[{**team,"billing":{"plan":"pro"}}],["GET"],code="team-not-hobby")
    run("verify",[{**team,"defaultContinuousUsageKind":"unmetered"},[]],("absent",None),["GET","GET"])
    run("verify",[{**team,"defaultContinuousUsageKind":"metered"},[]],("absent",None),["GET","GET"])
    calls=run("bootstrap",[{**team,"defaultContinuousUsageKind":"metered"},[],RequestFailure(404),project,project],
              ("created",project["id"]),["GET","GET","GET","POST","GET"])
    require(calls[3][1]=="/v11/projects?teamId="+team_id and calls[3][2]==PROJECT_BODY)
    for plan in ("pro","enterprise",None):
        denied("bootstrap",[{**team,"billing":{"plan":plan},"defaultContinuousUsageKind":"metered"}],
               ["GET"],code="team-not-hobby")
    denied("bootstrap",[{**team,"defaultContinuousUsageKind":None}],["GET"],code="team-default-usage-null")
    for invalid in ("unknown","",True,[],{}):
        denied("bootstrap",[{**team,"defaultContinuousUsageKind":invalid}],["GET"],code="team-default-usage-unknown")
    denied("bootstrap",[{**team,"billing":None}],["GET"],code="team-billing-unavailable")
    denied("bootstrap",[team,{"projects":[]}],["GET","GET"],code="project-list-pagination-shape")
    denied("bootstrap",[team,{"projects":[],"pagination":{"next":123}}],["GET","GET"],code="project-list-continuation")
    denied("bootstrap",[team,{"projects":[],"pagination":{"next":123}}],["GET","GET"])
    denied("bootstrap",[team,[{**project,"name":"unrelated"}]],["GET","GET"])
    denied("bootstrap",[team,[{**project,"accountId":"team_Other"}]],["GET","GET"])
    denied("bootstrap",[team,[],RequestFailure(403)],["GET","GET","GET"])
    denied("bootstrap",[team,[],RequestFailure(404),RequestFailure(500)],["GET","GET","GET","POST"])
    denied("bootstrap",[team,[],RequestFailure(404),project,{**project,"link":{"type":"github"}}],["GET","GET","GET","POST","GET"])
    calls=run("verify",[project],("project-existing",project["id"]),["GET"],source="environment")
    require(calls[0][1]=="/v9/projects/"+PROJECT_NAME+"?teamId="+team_id)
    denied("bootstrap",[],[],source="environment")
    denied("verify",[],[],source="unknown")
    denied("verify",[],[],source="environment",target="invalid-team")
    denied("verify",[{**project,"accountId":"team_Other"}],["GET"],source="environment")
    denied("verify",[{**project,"name":"unrelated"}],["GET"],source="environment")
    denied("verify",[RequestFailure(403)],["GET"],source="environment")
    denied("verify",[RequestFailure(404)],["GET"],source="environment")
    print("Mocked Vercel scope, verify-only, single bootstrap and failure-stop tests passed.")
def transport(token):
    opener = urllib.request.build_opener(NoRedirect)
    def request(method, path, body=None):
        headers = {"Authorization":"Bearer " + token,"Accept":"application/json"}
        raw = None
        if body is not None:
            headers["Content-Type"] = "application/json"
            raw = json.dumps(body).encode()
        req = urllib.request.Request("https://api.vercel.com" + path, headers=headers,
                                     data=raw, method=method)
        try:
            with opener.open(req, timeout=20) as response:
                require(response.status in (200,201))
                result = response.read(4_000_001)
                require(len(result) <= 4_000_000)
                return json.loads(result)
        except urllib.error.HTTPError as err:
            raise RequestFailure(err.code) from None
        except Exception:
            raise RequestFailure() from None
    return request
if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        self_test()
        sys.exit(0)
    try:
        require(os.environ.get("GITHUB_ACTIONS") == "true" and os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch" and os.environ.get("GITHUB_REF") == "refs/heads/main" and os.environ.get("REF_PROTECTED") == "true", "protected-manual-main-required")
        token = os.environ.get("VERCEL_TOKEN", "")
        require(bool(token), "token-missing")
        result, identifier = execute(os.environ["OPERATION"], os.environ["VERCEL_TEAM_ID"],
                                     os.environ["CREDENTIAL_SOURCE"], transport(token))
        if result == "project-existing":
            print("Exact project and owning team ID verified; team billing not queried with project-scoped credential.")
        else:
            print("Exact Hobby team and intended project scope verified.")
        if result == "absent":
            print("Intended demo absent from returned scope. Verify mode made no changes.")
        elif result in ("existing", "project-existing"):
            print("Intended demo exists; left unchanged:", PROJECT_NAME, identifier)
        else:
            print("Empty demo created and verified:", PROJECT_NAME, identifier)
        print("No Git connection, deployment, storage, paid feature or domain requested.")
    except ScopeFailure as failure:
        # Only hard-coded categorical labels, never a response value or token.
        print("Vercel verification stopped at:", str(failure), file=sys.stderr)
        sys.exit(1)
    except RequestFailure as failure:
        status = failure.status
        print("Vercel request stopped; inspect project before retry. HTTP status:",
              status if isinstance(status,int) and 100<=status<=599 else "unavailable",file=sys.stderr)
        sys.exit(1)
    except Exception:
        print("Vercel verification stopped; inspect project before retry. No raw response or credential logged.",file=sys.stderr)
        sys.exit(1)
