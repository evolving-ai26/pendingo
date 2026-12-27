"""Who is calling? Checks the website's PocketBase login token."""
import json
import time
import urllib.error
import urllib.request

from app.integrations import task_tools

_cache: dict[str, tuple[float, dict]] = {}


def check_login(token: str) -> dict | None:
    """Ask PocketBase whether the website's token is real. Cached for 5 minutes."""
    if not token:
        return None
    hit = _cache.get(token)
    if hit and hit[0] > time.time():
        return hit[1]
    req = urllib.request.Request(task_tools.PB_URL + "/api/collections/users/auth-refresh",
                                 method="POST", headers={"Authorization": token})
    try:
        with urllib.request.urlopen(req, timeout=10) as res:
            record = json.loads(res.read())["record"]
    except (urllib.error.URLError, KeyError, ValueError):
        return None
    user = {"id": record["id"], "email": (record.get("email") or "").lower()}
    _cache[token] = (time.time() + 300, user)
    return user
