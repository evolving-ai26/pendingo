"""All settings in one place. Importing this file also loads assistant/.env."""
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # the assistant/ folder


def _load_env() -> None:
    """Read KEY=value lines from assistant/.env (git-ignored) into environment variables."""
    path = os.path.join(ROOT, ".env")
    if os.path.exists(path):
        for line in open(path, encoding="utf-8"):
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


_load_env()

# --- secret files (all git-ignored) ---
TOKEN_FILE = os.path.join(ROOT, "token.json")                 # terminal: your own Google login
CREDS_FILE = os.path.join(ROOT, "credentials.json")           # "Desktop app" OAuth client
WEB_CREDS_FILE = os.path.join(ROOT, "web_credentials.json")   # "Web application" OAuth client
if os.path.exists("/etc/secrets/web_credentials.json"):         # hosting: secret files live in /etc/secrets
    WEB_CREDS_FILE = "/etc/secrets/web_credentials.json"
USER_TOKENS_DIR = os.path.join(ROOT, "user_tokens")           # website: one Google token per user

# --- Gemini ---
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")   # 2.5 models are closed to new users

# --- web server ---
# On your PC the defaults are fine. When you deploy, set these in .env (see README "Deploy settings").
HOST = os.environ.get("ASSISTANT_HOST", "127.0.0.1")        # "0.0.0.0" = reachable from the internet (put HTTPS in front)
PORT = int(os.environ.get("ASSISTANT_PORT", "8787"))
PUBLIC_URL = os.environ.get("ASSISTANT_PUBLIC_URL", f"http://127.0.0.1:{PORT}").strip().rstrip("/")   # e.g. https://api.pendingo.example.com
REDIRECT_URI = PUBLIC_URL + "/google/callback"              # must match the Google Console exactly
OWNER_EMAIL = os.environ.get("OWNER_EMAIL", "").strip().lower()    # optional: only this user may chat
CONFIRM_TIMEOUT = 120   # seconds to wait for Allow / Deny before treating it as Deny
EVENT_WAIT = 50         # seconds one HTTP request waits before answering "pending"
RATE_LIMIT = int(os.environ.get("RATE_LIMIT_PER_MIN", "12"))       # chat messages per user per minute
# Which websites may call this server. Local pages are always allowed; add your real site for deployment.
LOCAL_ORIGIN = re.compile(r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$")
ALLOWED_ORIGINS = {o.strip().rstrip("/") for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()}
