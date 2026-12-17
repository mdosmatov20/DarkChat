# Deploying on Railway

`railway.json` already sets the start command (`npm start`), a health check on
`/healthz`, and a restart policy.

1. **Create the service** from this repo (or `railway up` from the project folder).
2. **Add a volume** to the service and mount it at `/data`.
   Without it the database is wiped on every deploy.
3. **Set variables** on the service:

   | Variable              | Value                          |
   | --------------------- | ------------------------------ |
   | `DB_FILE`             | `/data/darkchat.db`            |
   | `ADMIN_PASSWORD_FILE` | `/data/admin-password.txt`     |
   | `TRUST_PROXY`         | `1`                            |
   | `ADMIN_PASSWORD`      | (optional) your chosen admin password |

4. **Generate a domain** under Settings > Networking. Railway terminates HTTPS
   and sends `X-Forwarded-Proto`, so cookies get the `Secure` flag automatically.
5. **First login:** open the deploy logs. Unless you set `ADMIN_PASSWORD`, the
   generated admin username and password are printed there once. Sign in at
   `https://<your-domain>/admin` and change the password.

Keep the service at **one replica**: SQLite is a single-writer file and the
realtime hub is in memory.

Lost the admin password? Open a Railway shell (or `railway ssh`) and run
`npm run admin:reset`; it prints a new password and signs the old sessions out.

Backups: `npm run backup` inside the service writes into `/data/backups/`.
