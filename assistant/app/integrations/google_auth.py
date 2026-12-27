"""Google login shared by Gmail and Calendar.

Terminal (chat.py):  uses token.json (your own Google account, "Desktop app" client).
Website (server.py): each Pendingo user has their own token in user_tokens/<id>.json,
                     made by the "Connect Google" button ("Web application" client).
Delete the token file(s) if you change SCOPES.
"""
import json
import os
import re
import threading

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import Flow, InstalledAppFlow
from googleapiclient.discovery import build

from app.config import CREDS_FILE as CREDS, TOKEN_FILE as TOKEN, USER_TOKENS_DIR as USER_TOKENS, WEB_CREDS_FILE as WEB_CREDS

from app.confirm import confirm  # re-exported for gmail_tools / calendar_tools

SCOPES = [
    "https://www.googleapis.com/auth/gmail.modify",   # read + move to trash (not permanent delete)
    "https://www.googleapis.com/auth/gmail.send",     # send email
    "https://www.googleapis.com/auth/calendar",       # create/read/delete events
]


class NotConnected(Exception):
    """The signed-in website user has not connected a Google account yet (or it expired)."""


# Which website user is the assistant working for? Set by server.py before each request.
_who = threading.local()


def set_user(user_id: str | None) -> None:
    _who.id = user_id


def _safe_id(user_id: str) -> str:
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", user_id or ""):
        raise NotConnected("Invalid user.")
    return user_id


def _token_path(user_id: str) -> str:
    return os.path.join(USER_TOKENS, _safe_id(user_id) + ".json")


def _save_user_token(user_id: str, creds: Credentials, email: str = "") -> None:
    os.makedirs(USER_TOKENS, exist_ok=True)
    data = json.loads(creds.to_json())
    data["_email"] = email
    with open(_token_path(user_id), "w") as f:
        json.dump(data, f)


def _load_user_creds(user_id: str) -> Credentials:
    path = _token_path(user_id)
    if not os.path.exists(path):
        raise NotConnected("Google isn't connected yet. Click “Connect Google” on the AI Assistant page.")
    with open(path) as f:
        data = json.load(f)
    email = data.pop("_email", "")
    creds = Credentials.from_authorized_user_info(data, SCOPES)
    if not creds.valid:
        if creds.expired and creds.refresh_token:
            try:
                creds.refresh(Request())
            except Exception:    # revoked, or the 7-day Testing-mode limit ended
                os.remove(path)
                raise NotConnected("Your Google connection expired. Click “Connect Google” again.") from None
            _save_user_token(user_id, creds, email)
        else:
            os.remove(path)
            raise NotConnected("Your Google connection expired. Click “Connect Google” again.")
    return creds


def get_service(name: str, version: str):
    user_id = getattr(_who, "id", None)
    if user_id:                                   # website: this user's own Google account
        return build(name, version, credentials=_load_user_creds(user_id))
    creds = Credentials.from_authorized_user_file(TOKEN, SCOPES) if os.path.exists(TOKEN) else None
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        else:
            creds = InstalledAppFlow.from_client_secrets_file(CREDS, SCOPES).run_local_server(port=0)
        with open(TOKEN, "w") as f:
            f.write(creds.to_json())
    return build(name, version, credentials=creds)


# ---------- "Connect Google" for the website ----------

def web_client_ready() -> bool:
    return os.path.exists(WEB_CREDS)


def google_status(user_id: str) -> dict:
    """Is this user connected? (reads only the saved file: no Google call)"""
    try:
        with open(_token_path(user_id)) as f:
            return {"connected": True, "email": json.load(f).get("_email", "")}
    except (OSError, ValueError, NotConnected):
        return {"connected": False}


def disconnect(user_id: str) -> None:
    try:
        os.remove(_token_path(user_id))
    except OSError:
        pass


_pending: dict[str, tuple[str, Flow]] = {}   # "state" -> (user id, flow). Kept in memory only.


def start_connect(user_id: str, redirect_uri: str) -> str:
    """Return the Google sign-in URL for this user."""
    if not web_client_ready():
        raise RuntimeError("Missing assistant/web_credentials.json (create a “Web application” OAuth client).")
    flow = Flow.from_client_secrets_file(WEB_CREDS, SCOPES, redirect_uri=redirect_uri)
    url, state = flow.authorization_url(access_type="offline", prompt="consent", include_granted_scopes="true")
    _pending[state] = (_safe_id(user_id), flow)
    if len(_pending) > 50:                       # don't grow forever
        _pending.pop(next(iter(_pending)))
    return url


def finish_connect(state: str, code: str) -> None:
    """Google sent the user back with a code: swap it for a token and save it."""
    item = _pending.pop(state, None)
    if not item:
        raise RuntimeError("This sign-in link expired. Go back and click Connect Google again.")
    user_id, flow = item
    flow.fetch_token(code=code)
    creds = flow.credentials
    if not creds.refresh_token:
        raise RuntimeError("Google did not give long-term access. Remove the app at myaccount.google.com/permissions and retry.")
    email = ""
    try:
        email = build("gmail", "v1", credentials=creds).users().getProfile(userId="me").execute().get("emailAddress", "")
    except Exception:
        pass
    _save_user_token(user_id, creds, email)
