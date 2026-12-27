"""Pendingo (PocketBase) tools: the assistant can list, add, update, complete and delete
your tasks. Changes show up instantly in the web app (it listens for real-time updates).

Sign-in uses the same email/password as the web app:
  PowerShell:  $env:PB_EMAIL="you@example.com"; $env:PB_PASSWORD="..."
  (or leave them unset and you'll be asked once when the first task tool runs)
Optional:     $env:PB_URL="http://127.0.0.1:8090"
"""
import functools
import getpass
import json
import os
import threading
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta

from app.confirm import confirm

PB_URL = os.environ.get("PB_URL", "http://127.0.0.1:8090").rstrip("/")
PRIORITIES = {"high": "High", "medium": "Medium", "low": "Low"}
CATEGORIES = {"work": "Work", "personal": "Personal", "study": "Study", "health": "Health", "other": "Other"}

_local = threading.local()   # each worker thread (= each chat message) gets its OWN login, so users never mix


def _s() -> dict:
    if not hasattr(_local, "s"):
        _local.s = {"token": "", "user_id": ""}
    return _local.s


class TaskError(Exception):
    pass


def _request(method: str, path: str, body: dict | None = None, auth: bool = True) -> dict:
    headers = {"Content-Type": "application/json"}
    if auth:
        _login()
        headers["Authorization"] = _s()["token"]
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(PB_URL + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=10) as res:
            raw = res.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        try:
            msg = json.loads(e.read()).get("message", "")
        except Exception:
            msg = ""
        if e.code == 401 and auth:
            _s()["token"] = ""          # expired: sign in again next call
        raise TaskError(f"PocketBase error {e.code}: {msg or e.reason}") from None
    except urllib.error.URLError as e:
        raise TaskError(f"Can't reach PocketBase at {PB_URL} ({e.reason}). Is pocketbase.exe running?") from None


def use_token(token: str, user_id: str) -> None:
    """Web mode: act as the user who is signed in to the website (no password prompt)."""
    _s().update(token=token, user_id=user_id, web=True)


def _login() -> None:
    if _s()["token"]:
        return
    if _s().get("web"):
        raise TaskError("Your Pendingo session expired. Sign in again on the website.")
    email = os.environ.get("PB_EMAIL") or input("\n  Pendingo email: ").strip()
    password = os.environ.get("PB_PASSWORD") or getpass.getpass("  Pendingo password: ")
    data = _request("POST", "/api/collections/users/auth-with-password",
                    {"identity": email, "password": password}, auth=False)
    _s()["token"], _s()["user_id"] = data["token"], data["record"]["id"]


def _due(value: str) -> str:
    v = (value or "").strip().lower()
    if v in ("", "none"):
        return ""
    if v == "today":
        return date.today().isoformat()
    if v == "tomorrow":
        return (date.today() + timedelta(days=1)).isoformat()
    try:
        return date.fromisoformat(v).isoformat()
    except ValueError:
        raise TaskError(f"Due date must be YYYY-MM-DD, 'today' or 'tomorrow' (got {value!r}).") from None


def _time(value: str) -> str:
    v = (value or "").strip().lower()
    if v in ("", "none"):
        return ""
    try:
        return datetime.strptime(v, "%H:%M").strftime("%H:%M")
    except ValueError:
        raise TaskError(f"Time must be HH:MM in 24-hour format (got {value!r}).") from None


def _fmt(t: dict) -> str:
    status = "done" if t.get("completed") else "pending"
    due = " ".join(filter(None, [t.get("due"), t.get("due_time")])) or "no due date"
    return f"id={t['id']} | {t['title']} | {t.get('priority') or 'Medium'} | {t.get('category') or 'Work'} | due {due} | {status}"


def _get(task_id: str) -> dict:
    return _request("GET", f"/api/collections/tasks/records/{urllib.parse.quote(task_id)}")


def _safe(fn):
    """Return errors as text so the model can tell the user instead of crashing the chat."""
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        try:
            return fn(*args, **kwargs)
        except TaskError as e:
            return f"Failed: {e}"
    return wrapper


@_safe
def list_tasks(status: str = "pending", search: str = "") -> str:
    """List the user's tasks from the Pendingo app with their ids.
    status: 'pending', 'completed' or 'all'. search: optional text to match in the title."""
    query = {"perPage": "200", "sort": "due,-created"}
    filters = []
    if status == "pending":
        filters.append("completed=false")
    elif status == "completed":
        filters.append("completed=true")
    if search:
        filters.append('title~"' + search.replace("\\", "").replace('"', "") + '"')
    if filters:
        query["filter"] = " && ".join(filters)
    items = _request("GET", "/api/collections/tasks/records?" + urllib.parse.urlencode(query)).get("items", [])
    return "\n".join(_fmt(t) for t in items) or f"No {status} tasks found."


@_safe
def add_task(title: str, due: str = "today", priority: str = "Medium", category: str = "Work",
             time: str = "") -> str:
    """Add a task to the Pendingo app. due: YYYY-MM-DD, 'today', 'tomorrow' or 'none'.
    priority: High, Medium or Low. category: Work, Personal, Study, Health or Other.
    time: optional, HH:MM in 24-hour format; needs a due date."""
    title = title.strip()
    if len(title) < 2:
        return "Failed: the task title is too short."
    due_date, due_time = _due(due), _time(time)
    if due_time and not due_date:
        return "Failed: a time needs a due date."
    _login()
    rec = _request("POST", "/api/collections/tasks/records", {
        "title": title,
        "due": due_date,
        "due_time": due_time,
        "priority": PRIORITIES.get(priority.strip().lower(), "Medium"),
        "category": CATEGORIES.get(category.strip().lower(), "Work"),
        "completed": False,
        "completed_At": "",
        "owner": _s()["user_id"],
    })
    return "Added. " + _fmt(rec)


@_safe
def complete_task(task_id: str, completed: bool = True) -> str:
    """Mark a task as done (completed=True) or reopen it (completed=False). Get ids from list_tasks."""
    rec = _request("PATCH", f"/api/collections/tasks/records/{urllib.parse.quote(task_id)}", {
        "completed": completed,
        "completed_At": date.today().isoformat() if completed else "",
    })
    return ("Completed. " if completed else "Reopened. ") + _fmt(rec)


@_safe
def update_task(task_id: str, title: str = "", due: str = "", priority: str = "", category: str = "",
                time: str = "") -> str:
    """Change a task's title, due date (YYYY-MM-DD/'today'/'tomorrow'/'none'), priority, category or time (HH:MM 24h, or 'none').
    Leave a field empty to keep it unchanged. Get ids from list_tasks."""
    changes = {}
    if title.strip():
        changes["title"] = title.strip()
    if due.strip():
        changes["due"] = _due(due)
    if time.strip():
        changes["due_time"] = _time(time)
    if priority.strip():
        changes["priority"] = PRIORITIES.get(priority.strip().lower(), "Medium")
    if category.strip():
        changes["category"] = CATEGORIES.get(category.strip().lower(), "Work")
    if not changes:
        return "Nothing to change."
    rec = _request("PATCH", f"/api/collections/tasks/records/{urllib.parse.quote(task_id)}", changes)
    return "Updated. " + _fmt(rec)


@_safe
def delete_task(task_id: str) -> str:
    """Permanently delete a task by id. The user is asked to confirm first."""
    task = _get(task_id)
    if not confirm(f"DELETE task '{task['title']}' (id={task_id}). This cannot be undone"):
        return "User declined. Task NOT deleted."
    _request("DELETE", f"/api/collections/tasks/records/{urllib.parse.quote(task_id)}")
    return f"Deleted task '{task['title']}'."


TASK_TOOLS = [list_tasks, add_task, complete_task, update_task, delete_task]
