# Step 1: fetch the Linux version of PocketBase (your pocketbase.exe only runs on Windows).
FROM alpine:3.20 AS pb
ARG PB_VERSION=0.40.6
RUN wget -q https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_amd64.zip -O /pb.zip && unzip /pb.zip pocketbase -d /out

# Step 2: the real image: Python + Caddy + PocketBase + our code.
FROM python:3.12-slim
WORKDIR /app
COPY --from=caddy:2 /usr/bin/caddy /usr/bin/caddy
COPY --from=pb /out/pocketbase /app/pocketbase
COPY assistant/requirements.txt assistant/requirements.txt
RUN pip install --no-cache-dir -r assistant/requirements.txt
COPY assistant/ assistant/
COPY pb_migrations/ pb_migrations/
COPY index.html site/index.html
COPY css/ site/css/
COPY js/ site/js/
COPY assets/ site/assets/
COPY Caddyfile start.sh ./
RUN chmod +x /app/pocketbase start.sh
CMD ["sh", "/app/start.sh"]
