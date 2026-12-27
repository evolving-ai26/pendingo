"""
Terminal version of the assistant (Gemini + Gmail + Calendar + Pendingo tasks).
Setup:
  pip install -r requirements.txt
  Put GEMINI_API_KEY=your_key in assistant/.env   (free key: aistudio.google.com)
  Put the Google OAuth file here as credentials.json.
  Optional, for tasks: PB_EMAIL / PB_PASSWORD in .env (else you're asked once)
  Start PocketBase (pocketbase.exe serve), then:  python chat.py
For the website version run:  python server.py
"""
from app.brain import Assistant

bot = Assistant()
print("Ready. Try: 'Add a task to renew my passport tomorrow, high priority' or "
      "'Schedule a meeting with a@x.com tomorrow 4pm'. Type 'quit' to exit.")
while True:
    try:
        user = input("\nYou: ")
    except (EOFError, KeyboardInterrupt):
        break
    if user.strip().lower() == "quit":
        break
    try:
        print("Assistant:", bot.ask(user))
    except Exception as e:  # e.g. 503 "model overloaded": show a short message instead of crashing
        print(f"Assistant: (error, please try again) {str(e)[:150]}")
