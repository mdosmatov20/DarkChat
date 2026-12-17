Run `npm ci` first. See ULTRA-UZ.md.

Local preview: run `npm run preview` and open http://127.0.0.1:3000/admin (admin / admin). This uses a separate preview.db. Use npm start for a normal install. Existing JSON and PostgreSQL data are not imported.

# DarkChat

A realtime messenger written from scratch: Node.js + SQLite, SimpleWebAuthn.

## Run

Requires Node 22.13 or newer (uses the built-in `node:sqlite`).

```bash
npm start            # http://localhost:3000
npm run seed:demo    # optional: demo users alice/bob/carol (password: demo-password)
```

On the very first start an **admin account** is created. Its username and a random
password are printed to the log and saved to `admin-password.txt`. Sign in at
`/admin`, change the password, then delete the file.

| Variable              | Default                  | Purpose                                                          |
| --------------------- | ------------------------ | ---------------------------------------------------------------- |
| `PORT`                | `3000`                   | HTTP port                                                        |
| `DB_FILE`             | `./data/darkchat.db`     | SQLite file. Put it on a persistent volume in production.        |
| `TRUST_PROXY`         | unset                    | Set to `1` behind a reverse proxy so rate limits use the real IP |
| `COOKIE_SECURE`       | auto                     | Set to `1` to force the `Secure` cookie flag                     |
| `ADMIN_USERNAME`      | `admin`                  | Username for the first-run admin                                 |
| `ADMIN_PASSWORD`      | generated                | Set it to choose the first admin password (no file is written)   |
| `ADMIN_PASSWORD_FILE` | `./admin-password.txt`   | Where the generated credentials are saved                        |
| `ANTHROPIC_API_KEY`   | unset                    | Turns on full **DarkAI** answers (Anthropic Messages API)        |
| `OPENAI_API_KEY`      | unset                    | Alternative: any OpenAI-compatible API (OpenAI, OpenRouter, Groq, local Ollama) |
| `AI_MODEL`            | `claude-sonnet-5-5`      | Model name (`gpt-4o-mini` by default when using `OPENAI_API_KEY`) |
| `AI_BASE_URL`         | provider default         | Custom API base, e.g. `http://localhost:11434/v1` for Ollama     |

Deployment guides: [DEPLOY.md](DEPLOY.md) (Docker, systemd, nginx) and [RAILWAY.md](RAILWAY.md).

## Features

- Accounts (scrypt-hashed passwords), 30-day sessions
- Public channels (create, browse, join, leave) and 1-to-1 direct messages
- Realtime delivery over Server-Sent Events, with automatic reconnect and resync
- Unread badges, read receipts ("Seen") in DMs, typing indicators, online presence
- Reply with quote, forward to another chat or to your private **Saved Messages**, edit with an
  edited indicator, delete, and react with emoji. Search from the sidebar or from a chat header.
- Create single-choice polls with 2–8 options. Votes and percentages update live and can be
  changed or removed. Forwarding a poll starts a new poll with the same choices.
- Use the formatting toolbar for bold, italic, strikethrough, monospace, and tap-to-reveal spoilers.
- Attach up to four files per message. Images and compatible videos open in a preview with a
  download control. Uploads stream to disk and support files up to 1 GB (1 GiB / 1,073,741,824 bytes) each.
- Set an avatar and cover from Profile. Set a preset or custom image per direct chat with
  **Chat background**. Wallpapers are private to the account. Profile and wallpaper uploads
  accept PNG, JPEG, WebP, and GIF up to 5 MiB.
- Start person-to-person WebRTC voice calls, video calls, or screen sharing from a direct chat.
  If the microphone or camera cannot start, the call continues with remote media and any
  available local source. Screen sharing is controlled from the call window.
- Light and dark themes, fully responsive, keyboard friendly
  (Enter sends, Shift+Enter newline, Up arrow edits your last message, Esc cancels)
- **Languages**: Uzbek (Latin), Russian and English. Uzbek by default,
  switchable any time from the globe button (chat and admin panel), remembered per browser
- **DarkAI assistant**: a private AI chat that slides in from the right (sparkle button, or
  `Ctrl/Cmd + J`). Ask questions, summarize the open chat, get reply ideas, translate recent
  messages. Each user can create and switch between independent AI chats and select a messenger room for context. Works with no setup in a small offline mode
  (calculator, time, summaries, jokes); add an API key for full AI (see table above)
- **Design & motion**: animated aurora + particle sign-in screen, glass cards, sliding tabs,
  cursor spotlight, button ripples, emoji reaction bursts, confetti on sign-up, skeleton
  loading, "jump to latest" pill, sun/moon theme morph, SVG icon set. Everything respects
  `prefers-reduced-motion`
- **Notifications** for new direct messages and channel mentions. Incoming calls also trigger a
  desktop alert when system notifications are enabled and DarkChat is open in the background.
- **Live admin panel** (`/admin`) with streaming updates for user presence, stats, and moderation.
  Use **Message** on a user row to open a normal direct conversation with that account.

## Calls and hosting

Start with `npm start` and open `http://localhost:3000`. To try a call, sign into two accounts
in separate browser profiles, open a direct chat, and accept the call in the other browser.
Use HTTPS for a hosted site. Browsers offer screen capture on supported devices, and the
person sharing must select a screen, window, or tab in the browser's picker.

DarkChat uses the existing SSE connection to signal WebRTC calls. Audio, video, and the
shared screen are sent peer to peer or relayed by TURN. For calls across networks, set
`TURN_URL`, `TURN_USERNAME`, and `TURN_CREDENTIAL` to a TURN service that the browsers can reach.
You can supply comma-separated TURN URLs. Set `STUN_URL` to override the default
`stun:stun.l.google.com:19302`, or use `STUN_URL=none` for local testing. TURN credentials are provided to signed-in call clients, so use
credentials intended for distribution to those clients.

Keep the SQLite file on a persistent volume. The updated schema adds tables on startup.
Use the same `DB_FILE` to preserve existing accounts and chat history during an upgrade.
Backups include a companion directory with uploaded files. Configure any upload limit on your reverse proxy
to accept 1 GB bodies (1 GiB). The nginx example already includes that limit.

## Uploads, backups and restore

New media can live on a separate persistent volume using `MEDIA_DIR`. The default directory is
`media` beside the SQLite file. Older media stored as SQLite blobs remains readable. Per-account
storage defaults to 5 GiB (`MEDIA_USER_QUOTA_BYTES` can raise it or set a lower minimum of 1 GiB).
Each upload can take up to 30 minutes at the Node server. Set compatible reverse-proxy and hosting limits.

To restore an `npm run backup` snapshot, restore the `.db` file, copy the companion directory's
`media` files into the configured media directory, and restore `darkai-config.key` beside the DB
if it was used. If you used `AI_CONFIG_SECRET`, preserve the same secret in the server environment.

## Windows

The separate Windows x64 package opens your running DarkChat server in a desktop window.
Extract the entire ZIP, start `DarkChat.exe`, and enter the HTTPS address of your DarkChat server.
For a server running on the same Windows computer, `http://localhost:3000` is supported.
The client uses the server's accounts, notifications, media, and admin panel.

## Admin tools

```bash
npm run admin:reset              # new random password for "admin" (saved to admin-password.txt)
npm run admin:reset -- bob s3cret-pass   # make "bob" an admin with this password
npm run users                    # list users
npm run backup                   # consistent copy of the database into data/backups/
```

Admins can see and moderate **channel** messages only. Direct messages are never
exposed through the admin API.

## DarkAI

### Ollama without an API key

Install Ollama on the same computer as the DarkChat server, then run
`ollama pull qwen2.5:1.5b` in a terminal. Keep Ollama running. In DarkAI, open
**AI provider settings** as the designated AI owner, choose **Ollama (local)**,
and save. The server connects to `127.0.0.1:11434`. If DarkChat runs in a container,
its loopback is the container itself, so this option expects Ollama on the same
network namespace. If the selected model is unavailable, download it with
`ollama pull <model>` or select one already installed.

### Other provider configurations

```bash
ANTHROPIC_API_KEY=sk-ant-... npm start                                   # Anthropic
OPENAI_API_KEY=sk-... AI_MODEL=gpt-4o-mini npm start                     # OpenAI
OPENAI_API_KEY=ollama AI_BASE_URL=http://localhost:11434/v1 AI_MODEL=llama3.1 npm start   # local Ollama
```

- Messages from a chat are sent to the AI provider **only** when the user turns on the chat-context
  button (or taps "Summarize this chat" / "Suggest a reply" / "Translate"), and only for rooms they belong to.
- Chat text is passed as untrusted data (wrapped in `<chat_context>`), AI output is rendered with DOM
  nodes (never `innerHTML`), and each user is limited to 12 AI requests per minute.
- Each AI chat keeps the last 200 turns and has its own history. Existing AI history moves into the
  main chat on first access. The context selector lists rooms the account belongs to.
- Only a single designated admin can configure and use a live AI API. Other users retain offline
  DarkAI. Set `AI_OWNER_USERNAME` to an existing admin username or let DarkChat bind to the first
  admin by account ID. The owner opens **DarkAI → AI provider settings**. OpenAI-compatible
  endpoints can be selected from the approved list. Add trusted endpoints with the server
  variable `AI_ALLOWED_BASE_URLS` (comma separated).
- The API key is encrypted and never sent back to the browser. Set `AI_CONFIG_SECRET` to a strong
  server secret or keep the generated `darkai-config.key` beside the database.
- Select **Humanize**, paste up to 2,000 characters, and send to get a more natural version in the
  original language. This action needs a configured provider. DarkChat sends only the pasted text
  with rewriting instructions for this request. You can copy the result from the open drawer.
  DarkChat keeps Humanize requests and results out of saved assistant history.

## Adding another language

Open `public/i18n.js`, add a code to `LANGS` and `IDX`, then add a fourth value to every row of `K`
and `E` (the order is English, Russian, Uzbek, then yours). For the offline assistant, add a block to
`L` in `ai.js`.

## Security notes

- Message formatting builds text and DOM nodes. Uploaded file types are checked before inline preview. Other files are served as downloads.
- Strict Content-Security-Policy (no inline scripts or styles), `X-Frame-Options: DENY`, `nosniff`.
- Session cookie is `HttpOnly` + `SameSite=Strict` (+ `Secure` over HTTPS); tokens are stored hashed.
- Cross-origin state-changing requests are rejected (Origin check).
- Rate limits on sign-up, login (per IP and per username), messages, reactions, channel creation.
- Room membership is checked on every read and write; search only covers rooms you belong to.
- Banned users are signed out immediately and cannot log in again.

## Layout

```
server.js        entry point (starts the server)
app.js           HTTP server, security headers, static files, sessions, rate limits, SSE hub
api.js           public JSON API (accounts, rooms, messages, reactions, search)
admin.js         first-run admin bootstrap + /api/admin/* routes
ai.js            DarkAI: provider calls (Anthropic / OpenAI-compatible), offline assistant, /api/ai
media.js         binary uploads, authorized downloads, byte ranges
message-actions.js  message creation, forwarding, polls and profile settings
calls.js         directed WebRTC signaling for direct chats
extras.js        SQLite queries for message extensions and media metadata
db.js            SQLite connection, prepared statements, row -> JSON views, password hashing
sql/             schema.sql (applied on every start; older databases are migrated in db.js)
seed/            default channels (channels.json) and optional demo data (demo.js)
scripts/         reset-admin-password.js, backup.js, list-users.js
deploy/          Dockerfile, docker-compose.yml, systemd unit, nginx config
public/          index.html, app.js, style.css, fx.css (design layer), fx.js (effects), i18n.js,
                 ai.js (DarkAI drawer), icons.svg (icon sprite), favicon.svg, admin.html, admin.js
data/            created at runtime (SQLite database); not committed
admin-password.txt   created on first start; not committed
```

## Developer API for other apps

Select Ollama in DarkAI as the designated owner. Open **AI provider settings → Developer API keys**,
name the consuming app, and copy the generated key. The full value is shown once. Issue a separate
key per app and revoke keys from the same settings panel. A DarkChat key is created by DarkChat.

Use the DarkChat server origin followed by `/v1` as the app's Base URL. On the same computer the
default is `http://localhost:3000/v1`. For connections from another machine use the HTTPS origin
of your deployed DarkChat server. Keep the key on the calling app's backend.

- `GET /v1/models` lists the model selected by the DarkChat owner.
- `POST /v1/chat/completions` accepts JSON with `model`, `messages`, and `stream: false`. It accepts
  up to 24 text messages and 12,000 characters, and one response with up to 1,024 output tokens.
- Both routes require `Authorization: Bearer YOUR_DARKCHAT_KEY`. Keys cannot access saved chat
  history, user profiles, or administration. Client requests supply their own conversation history.
- The API implements the two routes for text requests. It supports one non-streaming response,
  and has no tool calling or image input. External requests use the configured Ollama model.

Example using the OpenAI Python client as a protocol client:

```python
import os
from openai import OpenAI

client = OpenAI(
    base_url="http://localhost:3000/v1",
    api_key=os.environ["DARKCHAT_API_KEY"],
)
model = client.models.list().data[0].id
response = client.chat.completions.create(
    model=model,
    messages=[{"role": "user", "content": "Salom!"}],
    stream=False,
)
print(response.choices[0].message.content)
```

## Premium Plus
Open Settings → Premium in the conversation sidebar. Premium costs 100, 180 or 900 points for 1, 2 or 12 calendar months. No automatic renewal. Gifts extend the recipient's term immediately. The wallet shows the latest 50 new transactions. Administrators with owner access can adjust balances.

Tasks use UTC+5. Three undeleted messages earn one daily claim of 5 points. Levels and trophies track undeleted messages. Frames are permanent, themes require active Premium. GIF profile images are supported. DarkAI allows 24 requests per minute for Premium, with up to 24 prior messages when using an external model. Provider limits still apply.

Enable 2FA in Settings with your password and a TOTP authenticator (SHA1, 6 digits, 30 seconds). Save the one-time recovery code offline. A factor change ends other sessions. Using the recovery code with the password removes the lost factor and revokes old sessions. Set up 2FA again immediately. Keep the database and darkai-config.key (or AI_CONFIG_SECRET) backed up securely. Test updates on a copy before upgrading.

## QR sign-in
Serve both devices on the same HTTPS origin. Open QR sign-in on the new device. On an already signed-in device, open the conversation sidebar and use QR next to the profile. Allow the camera or scan using the system camera and open in the signed-in browser. Check that you control the new screen before entering its six-digit number. If 2FA is enabled, also enter a fresh authenticator code. Codes are single use and expire after 120 seconds. Pending requests live in memory. Use a single server instance for pairing. QR images in screenshots cannot sign you in.

Local QR libraries: qrcode-generator 1.4.4 (MIT) and jsQR 1.4.0 (Apache-2.0).
