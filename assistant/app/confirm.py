"""Human-in-the-loop check shared by all tools (no third-party imports).

Terminal (chat.py): you type y/n.
Web (server.py): the server swaps in a handler that shows Allow / Deny buttons in the browser.
Either way the check is in code, not in the prompt, so the model cannot skip it.
"""
import threading


def _ask_in_terminal(action: str) -> bool:
    return input(f"\n  ⚠ Assistant wants to: {action}\n  Allow? (y/n): ").strip().lower() == "y"


_local = threading.local()   # the web server sets a handler per worker thread, so users never answer each other's questions


def set_handler(fn) -> None:
    """Replace how confirmation is asked, for the CURRENT thread only (used by the web server)."""
    _local.handler = fn


def confirm(action: str) -> bool:
    """The model cannot act until the user allows it. Any error counts as 'no'."""
    try:
        return bool(getattr(_local, "handler", _ask_in_terminal)(action))
    except Exception:
        return False
