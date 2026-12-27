"""Pendingo assistant backend.

  config.py        settings + .env loading (imported first, on purpose)
  confirm.py       the Allow / Deny safety check
  brain.py         Gemini chat + history trimming
  integrations/    what the assistant can use: Google login, Gmail, Calendar, Pendingo tasks
  web/             the HTTP server used by the website
"""
from . import config  # noqa: F401  (loads assistant/.env before anything else reads settings)
