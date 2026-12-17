-- DarkChat schema. Safe to run on every start (everything is IF NOT EXISTS).
-- Columns added after v1.0 (users.is_admin, users.banned) are applied to older
-- databases by migrate() in db.js.
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id       INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display  TEXT NOT NULL,
  pass     TEXT NOT NULL,
  created  INTEGER NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0,
  banned   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sessions (
  token   TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rooms (
  id         INTEGER PRIMARY KEY,
  kind       TEXT NOT NULL CHECK (kind IN ('channel','dm')),
  name       TEXT,
  topic      TEXT NOT NULL DEFAULT '',
  dm_key     TEXT UNIQUE,
  created_by INTEGER,
  created    INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_channel_name ON rooms(name COLLATE NOCASE) WHERE kind = 'channel';

CREATE TABLE IF NOT EXISTS members (
  room_id   INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (room_id, user_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id       INTEGER PRIMARY KEY,
  room_id  INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body     TEXT NOT NULL,
  reply_to INTEGER,
  created  INTEGER NOT NULL,
  edited   INTEGER NOT NULL DEFAULT 0,
  deleted  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_messages_room ON messages(room_id, id);

CREATE TABLE IF NOT EXISTS reactions (
  message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji      TEXT NOT NULL,
  PRIMARY KEY (message_id, user_id, emoji)
);

-- Everything an admin does is recorded here.
CREATE TABLE IF NOT EXISTS admin_log (
  id       INTEGER PRIMARY KEY,
  admin_id INTEGER,
  admin    TEXT NOT NULL,
  action   TEXT NOT NULL,
  target   TEXT NOT NULL DEFAULT '',
  created  INTEGER NOT NULL
);

-- Conversation history with the built-in DarkAI assistant (private per user).
CREATE TABLE IF NOT EXISTS ai_messages (
  id      INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role    TEXT NOT NULL CHECK (role IN ('user','assistant')),
  body    TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_ai_user ON ai_messages(user_id, id);

-- Each stored object is served through a membership-checked route.
CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  owner INTEGER REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  created INTEGER NOT NULL,
  staged INTEGER NOT NULL DEFAULT 1,
  data BLOB NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_media_owner ON media(owner, staged, created);

CREATE TABLE IF NOT EXISTS profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  avatar TEXT REFERENCES media(id),
  cover TEXT REFERENCES media(id)
);
CREATE TABLE IF NOT EXISTS chat_backgrounds (
  user_id INTEGER NOT NULL,
  room_id INTEGER NOT NULL,
  preset TEXT NOT NULL DEFAULT '',
  media_id TEXT REFERENCES media(id),
  PRIMARY KEY (user_id, room_id),
  FOREIGN KEY (room_id, user_id) REFERENCES members(room_id, user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS message_details (
  message_id INTEGER PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
  formatted INTEGER NOT NULL DEFAULT 0,
  forwarded TEXT,
  poll TEXT
);
CREATE TABLE IF NOT EXISTS message_media (
  message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES media(id),
  position INTEGER NOT NULL,
  PRIMARY KEY (message_id, media_id)
);
CREATE INDEX IF NOT EXISTS ix_message_media_id ON message_media(media_id);
CREATE TABLE IF NOT EXISTS poll_votes (
  message_id INTEGER NOT NULL REFERENCES message_details(message_id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  choice INTEGER NOT NULL,
  PRIMARY KEY (message_id, user_id)
);

CREATE TABLE IF NOT EXISTS ai_threads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_ai_threads_user ON ai_threads(user_id, updated);
CREATE TABLE IF NOT EXISTS ai_owner_config (
  id INTEGER PRIMARY KEY CHECK (id=1),
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  base_url TEXT NOT NULL,
  secret TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('dm','mention')),
  author TEXT NOT NULL,
  created INTEGER NOT NULL,
  seen INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_notifications_user ON notifications(user_id,id);
CREATE TABLE IF NOT EXISTS ai_designated_owner (
  id INTEGER PRIMARY KEY CHECK (id=1),
  user_id INTEGER NOT NULL REFERENCES users(id)
);

-- Separate, revocable credentials for the external text API.
CREATE TABLE IF NOT EXISTS developer_api_keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  secret_hash TEXT NOT NULL UNIQUE,
  prefix TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_developer_api_keys_user ON developer_api_keys(user_id);

CREATE TABLE IF NOT EXISTS verification(uid INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS webkeys(id TEXT PRIMARY KEY, uid INTEGER REFERENCES users ON DELETE CASCADE, pub BLOB, counter INTEGER, created INTEGER, rp TEXT);
CREATE TRIGGER IF NOT EXISTS reset_passkeys AFTER UPDATE OF pass ON users BEGIN DELETE FROM webkeys WHERE uid=NEW.id; END;
CREATE TABLE IF NOT EXISTS story_files(sid INTEGER PRIMARY KEY,media TEXT REFERENCES media(id));
CREATE TABLE IF NOT EXISTS pins(uid INTEGER REFERENCES users ON DELETE CASCADE, mid INTEGER REFERENCES messages ON DELETE CASCADE, PRIMARY KEY(uid,mid));
CREATE TRIGGER IF NOT EXISTS unpin_deleted AFTER UPDATE OF deleted ON messages WHEN NEW.deleted=1 BEGIN DELETE FROM pins WHERE mid=NEW.id; END;
CREATE TABLE IF NOT EXISTS bin(mid INTEGER PRIMARY KEY REFERENCES messages ON DELETE CASCADE,uid INTEGER REFERENCES users ON DELETE CASCADE,body TEXT,expires INTEGER);
CREATE INDEX IF NOT EXISTS bin_expiry ON bin(expires);
CREATE TABLE IF NOT EXISTS invites(token TEXT PRIMARY KEY, room INTEGER REFERENCES rooms ON DELETE CASCADE,uid INTEGER REFERENCES users ON DELETE CASCADE,expires INTEGER);
CREATE TABLE IF NOT EXISTS anonymous_votes(mid INTEGER REFERENCES message_details ON DELETE CASCADE,voter TEXT,choice INTEGER,PRIMARY KEY(mid,voter));
CREATE TABLE IF NOT EXISTS poll_salt(k TEXT PRIMARY KEY);
INSERT INTO poll_salt SELECT hex(randomblob(32)) WHERE NOT EXISTS(SELECT 1 FROM poll_salt);
CREATE TABLE IF NOT EXISTS bin_files(mid INTEGER REFERENCES bin(mid) ON DELETE CASCADE,media TEXT REFERENCES media(id) ON DELETE CASCADE,position INTEGER, PRIMARY KEY(mid,position));

CREATE TABLE IF NOT EXISTS blocks(uid INTEGER REFERENCES users ON DELETE CASCADE,peer INTEGER REFERENCES users ON DELETE CASCADE,PRIMARY KEY(uid,peer));
CREATE TABLE IF NOT EXISTS edits(id INTEGER PRIMARY KEY,mid INTEGER REFERENCES messages ON DELETE CASCADE,body TEXT,stamp INTEGER);
CREATE TRIGGER IF NOT EXISTS save_edit BEFORE UPDATE OF body ON messages WHEN OLD.deleted=0 AND NEW.deleted=0 AND OLD.body<>NEW.body BEGIN INSERT INTO edits(mid,body,stamp) VALUES(OLD.id,OLD.body,unixepoch('subsec')*1000); END;
CREATE TRIGGER IF NOT EXISTS clean_edit AFTER UPDATE OF deleted ON messages WHEN NEW.deleted=1 BEGIN DELETE FROM edits WHERE mid=NEW.id; END;
CREATE TABLE IF NOT EXISTS requests(id INTEGER PRIMARY KEY AUTOINCREMENT,uid INTEGER REFERENCES users ON DELETE CASCADE,kind TEXT,body TEXT,reply TEXT DEFAULT '',stamp INTEGER);
CREATE TABLE IF NOT EXISTS todo(id INTEGER PRIMARY KEY AUTOINCREMENT,room INTEGER REFERENCES rooms ON DELETE CASCADE,uid INTEGER REFERENCES users ON DELETE CASCADE,body TEXT,done INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY AUTOINCREMENT,uid INTEGER REFERENCES users ON DELETE CASCADE,body TEXT,due INTEGER,seen INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS notes_due ON notes(seen,due);
CREATE TABLE IF NOT EXISTS login_events(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users ON DELETE CASCADE,agent TEXT,stamp INTEGER);
CREATE TABLE IF NOT EXISTS cosmetics(uid INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE,gradient TEXT DEFAULT '',status TEXT DEFAULT '',title TEXT DEFAULT '',theme TEXT DEFAULT '',font TEXT DEFAULT '',bubble TEXT DEFAULT '',motion TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS switches(name TEXT PRIMARY KEY,value TEXT);
CREATE INDEX IF NOT EXISTS by_reply ON messages(reply_to);
