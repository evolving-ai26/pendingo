#!/bin/sh
# Starts the 3 programs inside one container: database, assistant, receptionist (Caddy).
/app/pocketbase serve --http=127.0.0.1:8090 --dir=/app/pb_data --migrationsDir=/app/pb_migrations &
ASSISTANT_HOST=127.0.0.1 ASSISTANT_PORT=8787 PB_URL=http://127.0.0.1:8090 python /app/assistant/server.py &
exec caddy run --config /app/Caddyfile --adapter caddyfile
