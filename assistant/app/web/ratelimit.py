"""Stops one user from using up the shared Gemini quota (a "sliding window" counter)."""
import threading
import time
from collections import defaultdict, deque

_hits: dict[str, deque] = defaultdict(deque)   # user id -> times of their recent messages
_lock = threading.Lock()


def allow(user_id: str, limit: int, per_seconds: int = 60) -> bool:
    """True if this user may send another message now; counts it if so."""
    now = time.monotonic()
    with _lock:
        q = _hits[user_id]
        while q and now - q[0] > per_seconds:   # forget messages older than the window
            q.popleft()
        if len(q) >= limit:
            return False
        q.append(now)
        return True
