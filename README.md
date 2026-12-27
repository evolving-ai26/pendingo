# Pendingo

Task manager with an AI assistant that can also read your email and manage your Google Calendar.

## Run it (3 terminals)
1. `pocketbase.exe serve`            – database + logins (http://127.0.0.1:8090)
2. `cd assistant` then `python server.py` – the AI assistant server (http://127.0.0.1:8787)
3. Open `index.html` (e.g. VS Code Live Server) and sign in.

Terminal-only assistant (no website): `cd assistant` then `python chat.py`.

## Project map
```
index.html              the page (loads the files below, in this order)
assets/logo.svg         the logo as a file (browser tab icon)
css/                    style.css (base) → motion.css → season.css → theme-light.css
js/
  motion.js             animations (loaded first)
  core/                 config, PocketBase client, helpers, app state
  features/             one file per feature: auth, task-store, task-list, dashboard,
                        calendar, assistant (chat UI), analytics, settings, notifications…
  main.js               start-up (loaded last)
pb_migrations/          database changes for PocketBase
assistant/              Python backend
  chat.py  server.py    the two entry points (terminal / website)
  app/
    config.py           every setting; loads assistant/.env
    brain.py            Gemini chat + short history
    confirm.py          the Allow / Deny safety check
    integrations/       google_auth, gmail_tools, calendar_tools, task_tools
    web/                auth (who is calling), jobs (one message at a time), handler (HTTP routes)
```

## Rules of the road
- The `js/` files share one global scope and are order-sensitive: add a new file to `index.html`
  at the right spot (after the files it uses, before `main.js`).
- Secrets never go in git: `assistant/.env`, `credentials.json`, `web_credentials.json`,
  `token.json`, `user_tokens/` are all in `.gitignore`.
- Anything that sends, deletes or schedules must call `confirm()` first.

## Deploy settings (the only things to change when you go live)
| Where | Setting | Example |
|---|---|---|
| `js/env.js` | `pbUrl` | `https://db.pendingo.example.com` |
| `js/env.js` | `assistantUrl` | `https://api.pendingo.example.com` |
| `assistant/.env` | `ASSISTANT_PUBLIC_URL` | `https://api.pendingo.example.com` |
| `assistant/.env` | `ASSISTANT_HOST` | `0.0.0.0` (so the internet can reach it, behind HTTPS) |
| `assistant/.env` | `ALLOWED_ORIGINS` | `https://pendingo.example.com` (your website) |
| `assistant/.env` | `PB_URL` | the same address as `pbUrl` |
| `assistant/.env` | `RATE_LIMIT_PER_MIN` | `12` (messages per user per minute) |
| Google Console | Authorized redirect URI | `https://api.pendingo.example.com/google/callback` |
