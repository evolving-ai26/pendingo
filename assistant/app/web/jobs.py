"""One chat message = one Job, answered in a background thread.
The Job can stop and ask the browser "Allow?" before sending, deleting or scheduling."""
import queue
import threading
import uuid

from app import confirm as confirm_module
from app.brain import Assistant
from app.config import CONFIRM_TIMEOUT, EVENT_WAIT
from app.integrations import google_auth, task_tools

assistants: dict[str, Assistant] = {}      # one conversation per signed-in user
jobs: dict[str, "Job"] = {}                # each user's latest message
_locks: dict[str, threading.Lock] = {}     # one message at a time PER USER (different users run together)


def user_lock(user_id: str) -> threading.Lock:
    return _locks.setdefault(user_id, threading.Lock())


class Job:
    """One message being answered in a background thread."""

    def __init__(self, user_id: str):
        self.user_id = user_id
        self.events: queue.Queue = queue.Queue()
        self.waiting: dict[str, list] = {}     # confirm id -> [threading.Event, allowed?]
        self.done = False

    def ask_browser(self, action: str) -> bool:
        cid = uuid.uuid4().hex
        ev = threading.Event()
        self.waiting[cid] = [ev, False]
        self.events.put({"type": "confirm", "id": cid, "action": action})
        answered = ev.wait(CONFIRM_TIMEOUT)
        allowed = self.waiting.pop(cid, [None, False])[1]
        return answered and allowed

    def next_event(self) -> dict:
        try:
            return self.events.get(timeout=EVENT_WAIT)
        except queue.Empty:
            return {"type": "pending"}


def run_job(job: Job, assistant: Assistant, message: str, token: str) -> None:
    try:
        confirm_module.set_handler(job.ask_browser)
        task_tools.use_token(token, job.user_id)
        google_auth.set_user(job.user_id)          # Gmail/Calendar use THIS user's Google account
        job.events.put({"type": "reply", "text": assistant.ask(message)})
    except google_auth.NotConnected as e:
        job.events.put({"type": "needs_google", "text": str(e)})
    except Exception as e:   # e.g. 503 "model overloaded"
        job.events.put({"type": "error", "text": f"Something went wrong, please try again. ({str(e)[:150]})"})
    finally:
        google_auth.set_user(None)
        job.done = True
        user_lock(job.user_id).release()
