#!/usr/bin/env python3
"""Smoke real local Auth and Mailpit without printing any auth keys, tokens or passwords."""
import json
import os
import re
import secrets
import subprocess
import time
from html import unescape
from urllib.parse import urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler, urlopen
from urllib.error import HTTPError

API = "http://127.0.0.1:54321"
MAIL = "http://127.0.0.1:54324"
EMAIL = "b02-" + secrets.token_hex(6) + "@example.com"
PASSWORD = secrets.token_urlsafe(24) + "aA1!"
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *_args, **_kwargs):
        return None

def request(url, body=None, headers=None, redirect=True):
    req = Request(url, data=json.dumps(body).encode() if body is not None else None,
                  headers={"Content-Type": "application/json", **(headers or {})})
    try:
        response = urlopen(req, timeout=10) if redirect else build_opener(NoRedirect).open(req, timeout=10)
        with response:
            raw = response.read()
            return response.status, json.loads(raw) if "application/json" in response.headers.get("Content-Type", "") else {}
    except HTTPError as exc:
        return exc.code, {}

def require(condition, message):
    if not condition:
        raise RuntimeError(message)

def main():
    require(not any(os.environ.get(key) for key in ("SUPABASE_ACCESS_TOKEN", "SUPABASE_DB_URL")),
            "Remote credentials forbidden during local smoke")
    status = json.loads(subprocess.check_output(["supabase", "status", "-o", "json"], text=True))
    url = status.get("API_URL") or status.get("api_url")
    require(url in (API, "http://localhost:54321"), "Unexpected Supabase API target")
    key = status.get("PUBLISHABLE_KEY") or status.get("ANON_KEY")
    require(isinstance(key, str) and bool(key), "Local public key unavailable")
    headers = {"apikey": key}
    status_code, signup = request(API + "/auth/v1/signup", {"email": EMAIL, "password": PASSWORD}, headers)
    require(status_code == 200 and not signup.get("access_token"), "Signup must require confirmation")
    status_code, _ = request(API + "/auth/v1/token?grant_type=password", {"email": EMAIL, "password": PASSWORD}, headers)
    require(status_code == 400, "Unconfirmed signup unexpectedly authenticated")
    for _ in range(20):
        code, messages = request(MAIL + "/api/v1/messages")
        require(code == 200, "Local Mailpit unavailable")
        match = next((m for m in messages.get("messages", []) if any(
            a.get("Address", "").lower() == EMAIL for a in m.get("To", []))), None)
        if match:
            break
        time.sleep(0.5)
    else:
        raise RuntimeError("Confirmation mail not captured locally")
    code, message = request(MAIL + "/api/v1/message/" + match["ID"])
    require(code == 200, "Cannot read local confirmation")
    raw = unescape(message.get("HTML", "") + " " + message.get("Text", ""))
    links = re.findall(r'https?://[^\s"<>]+', raw)
    link = next((v for v in links if urlsplit(v).path == "/auth/v1/verify"), "")
    parsed = urlsplit(link)
    require(parsed.scheme == "http" and parsed.netloc in ("127.0.0.1:54321", "localhost:54321"),
            "Confirmation link must target local Auth only")
    code, _ = request(link, redirect=False)
    require(code in (302, 303), "Confirmation did not redirect")
    code, login = request(API + "/auth/v1/token?grant_type=password", {"email": EMAIL, "password": PASSWORD}, headers)
    require(code == 200 and bool(login.get("access_token")), "Confirmed local login failed")
    print("Local Auth signup, pre-confirmation denial, Mailpit capture, confirmation and login: PASS")

if __name__ == "__main__":
    main()
