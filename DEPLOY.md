# Deploying DarkChat

DarkChat is one Node process plus one SQLite file. Whatever you pick, keep the
database on **persistent storage** and run **one instance** (SQLite and the
in-memory realtime hub do not scale across several processes).

Always set `TRUST_PROXY=1` when running behind a reverse proxy or platform
router, otherwise every visitor shares one rate-limit bucket.

## Docker

```bash
docker compose -f deploy/docker-compose.yml up -d --build
docker compose -f deploy/docker-compose.yml logs darkchat   # first-run admin password
```

The compose file publishes port 3000 on `127.0.0.1` only (put nginx or Caddy in
front) and stores everything in the `darkchat-data` volume (`/data`). To choose
the admin password up front, uncomment `ADMIN_PASSWORD` in the compose file.

Plain Docker:

```bash
docker build -f deploy/Dockerfile -t darkchat .
docker run -d --name darkchat -p 127.0.0.1:3000:3000 -e TRUST_PROXY=1 -v darkchat-data:/data darkchat
```

## systemd (VM / bare metal)

```bash
sudo useradd --system --home /opt/darkchat darkchat
sudo mkdir -p /opt/darkchat && sudo cp -r . /opt/darkchat && sudo chown -R darkchat: /opt/darkchat
sudo cp deploy/darkchat.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now darkchat
sudo journalctl -u darkchat | grep -i "admin account"       # or: sudo cat /var/lib/darkchat/admin-password.txt
```

Node 22.13+ must be installed at `/usr/bin/node` (edit `ExecStart` otherwise).
Data lives in `/var/lib/darkchat`.

## nginx + HTTPS

`deploy/nginx.conf` proxies to port 3000 and disables buffering for the
`/api/events` stream. Add TLS with certbot:

```bash
sudo certbot --nginx -d chat.example.com
```

Behind HTTPS the session cookie automatically gets the `Secure` flag
(via `X-Forwarded-Proto`); set `COOKIE_SECURE=1` to force it.

## Backups

```bash
npm run backup        # writes data/backups/darkchat-<timestamp>.db, safe while running
```

Run it from cron and copy the file off the machine. Restore by stopping the
server and replacing the file at `DB_FILE`.

## Upgrading

Stop, replace the code, start. `sql/schema.sql` is applied on every start and
`db.js` migrates databases from older versions (adds `is_admin` / `banned`).
If the database has no admin yet, one is created on start.

## Health check

`GET /healthz` returns `{"ok":true}` when the process and database respond.
