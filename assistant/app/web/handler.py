"""The HTTP routes. Endpoints (all JSON, all need the website's PocketBase token in "Authorization"):
  POST /chat     {"message": "..."}            -> next event
  POST /confirm  {"id": "...", "allow": true}  -> next event
  POST /next     {}                            -> next event (if the last answer was "pending")
  POST /reset    {}                            -> forget this chat
  POST /google/status | /google/start | /google/disconnect   -> "Connect Google" button
  GET  /google/callback                        -> where Google sends the user back
  GET  /health                                 -> {"ok": true}   (no login needed)
An "event" is one of:
  {"type": "reply",   "text": "..."}
  {"type": "confirm", "id": "...", "action": "SEND email to ..."}   -> show Allow / Deny
  {"type": "needs_google", "text": "..."}                           -> show "Connect Google"
  {"type": "pending"}                                               -> still working, call /next
  {"type": "error",   "text": "..."}
"""
import html
import json
import threading
import urllib.parse
from http.server import BaseHTTPRequestHandler

from app.brain import Assistant
from app.config import ALLOWED_ORIGINS, LOCAL_ORIGIN, MODEL, OWNER_EMAIL, RATE_LIMIT, REDIRECT_URI
from app.integrations import google_auth
from app.web import ratelimit
from app.web.auth import check_login
from app.web.jobs import Job, assistants, jobs, run_job, user_lock


class Handler(BaseHTTPRequestHandler):
    def _cors(self):
        origin = self.headers.get("Origin", "")
        if origin == "null" or LOCAL_ORIGIN.match(origin) or origin in ALLOWED_ORIGINS:    # "null" = page opened as a file
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")

    def _send(self, status: int, data: dict):
        body = json.dumps(data).encode()
        self.send_response(status)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def _page(self, ok: bool, text: str):
        body = (f"<!doctype html><meta charset=utf-8><title>Pendingo</title>"
                f"<body style='font-family:system-ui;text-align:center;padding:60px'>"
                f"<h2>{'✅ Google connected' if ok else '⚠️ Could not connect'}</h2><p>{html.escape(text)}</p>"
                f"<p>You can close this tab and go back to Pendingo.</p></body>").encode()
        self.send_response(200 if ok else 400)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.startswith("/google/callback"):
            q = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
            if q.get("error"):
                return self._page(False, "Google said: " + q["error"][0])
            try:
                google_auth.finish_connect(q.get("state", [""])[0], q.get("code", [""])[0])
            except Exception as e:
                return self._page(False, str(e)[:200])
            return self._page(True, "Your Gmail and Calendar are now linked to your Pendingo account.")
        if self.path == "/health":
            return self._send(200, {"ok": True, "model": MODEL, "google_ready": google_auth.web_client_ready()})
        self._send(404, {"type": "error", "text": "Not found"})

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length") or 0)
            data = json.loads(self.rfile.read(length) or b"{}") if length < 100_000 else {}
        except ValueError:
            return self._send(400, {"type": "error", "text": "Bad JSON"})

        token = self.headers.get("Authorization", "")
        user = check_login(token)
        if not user:
            return self._send(401, {"type": "error", "text": "Please sign in to Pendingo again."})
        if OWNER_EMAIL and user["email"] != OWNER_EMAIL:
            return self._send(403, {"type": "error", "text": "This assistant is linked to another account."})

        job = jobs.get(user["id"])      # this user's own latest message (never someone else's)
        mine = job is not None

        if self.path == "/chat":
            message = str(data.get("message", "")).strip()[:2000]
            if not message:
                return self._send(400, {"type": "error", "text": "Empty message"})
            if not ratelimit.allow(user["id"], RATE_LIMIT):
                return self._send(429, {"type": "error", "text": "You're sending messages too fast. Wait a moment and try again."})
            assistant = assistants.get(user["id"]) or assistants.setdefault(user["id"], Assistant())
            if not user_lock(user["id"]).acquire(blocking=False):
                return self._send(409, {"type": "error", "text": "Still working on your last message…"})
            job = jobs[user["id"]] = Job(user["id"])
            threading.Thread(target=run_job, args=(job, assistant, message, token), daemon=True).start()
            return self._send(200, job.next_event())

        if self.path == "/confirm":
            slot = mine and job.waiting.get(str(data.get("id", "")))
            if not slot:
                return self._send(404, {"type": "error", "text": "That request expired. Ask again."})
            slot[1] = data.get("allow") is True
            slot[0].set()
            return self._send(200, job.next_event())

        if self.path == "/next":
            if not mine or (job.done and job.events.empty()):
                return self._send(404, {"type": "error", "text": "Nothing in progress."})
            return self._send(200, job.next_event())

        if self.path == "/google/status":
            return self._send(200, {**google_auth.google_status(user["id"]), "ready": google_auth.web_client_ready()})

        if self.path == "/google/start":
            try:
                return self._send(200, {"url": google_auth.start_connect(user["id"], REDIRECT_URI)})
            except Exception as e:
                return self._send(500, {"type": "error", "text": str(e)[:200]})

        if self.path == "/google/disconnect":
            google_auth.disconnect(user["id"])
            return self._send(200, {"ok": True})

        if self.path == "/reset":
            assistants.pop(user["id"], None)
            return self._send(200, {"ok": True})

        self._send(404, {"type": "error", "text": "Not found"})

    def log_message(self, fmt, *args):   # quieter console: one short line per request
        print(f"  {self.command} {self.path} -> {args[1] if len(args) > 1 else ''}")
