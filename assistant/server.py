"""
Start the web server so the Pendingo website can chat with the assistant.

Run (from the assistant folder):   python server.py
It listens on http://127.0.0.1:8787 (only this computer can reach it).
Optional in .env:  OWNER_EMAIL=you@example.com   (only this Pendingo user may use the assistant)
"""
from http.server import ThreadingHTTPServer

from app.config import HOST, MODEL, OWNER_EMAIL, PORT
from app.web.handler import Handler

if __name__ == "__main__":
    if not OWNER_EMAIL:
        print("Tip: set OWNER_EMAIL=you@example.com in .env so only you can use your Gmail/Calendar.")
    print(f"Assistant server ready on http://{HOST}:{PORT}  (model: {MODEL}). Press Ctrl+C to stop.")
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
