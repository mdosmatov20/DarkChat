'use strict';
/**
 * Database layer: opens SQLite, applies sql/schema.sql, runs migrations,
 * seeds defaults, and exposes prepared statements plus the "view" builders
 * that turn rows into the JSON the client consumes.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { DatabaseSync } = require('node:sqlite');
const { setupExtras } = require('./extras');
const { applyDefaults } = require('./seed');

const scrypt = promisify(crypto.scrypt);
const DB_FILE = process.env.DB_FILE || path.join(__dirname, 'data', 'darkchat.db');

fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
const db = new DatabaseSync(DB_FILE);
db.exec(fs.readFileSync(path.join(__dirname, 'sql', 'schema.sql'), 'utf8'));

/* ---------- migrations for databases created by older versions ---------- */
function migrate() {
  const cols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
  for (const c of ['points', 'premium_until', 'ultra_until']) {
    if (!cols.includes(c)) db.exec(`ALTER TABLE users ADD COLUMN ${c} INTEGER NOT NULL DEFAULT 0`);
  }
  if (!cols.includes('is_admin')) db.exec('ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0');
  for(const key of ['frame','skin']) if(!cols.includes(key)) db.exec(`ALTER TABLE users ADD COLUMN ${key} TEXT NOT NULL DEFAULT ''`);
  const aiCols = db.prepare('PRAGMA table_info(ai_messages)').all().map((c) => c.name);
  if (!aiCols.includes('thread_id')) db.exec('ALTER TABLE ai_messages ADD COLUMN thread_id INTEGER REFERENCES ai_threads(id) ON DELETE CASCADE');
  db.exec('CREATE INDEX IF NOT EXISTS ix_ai_thread_messages ON ai_messages(thread_id,id)');
  const mediaCols = db.prepare('PRAGMA table_info(media)').all().map((c) => c.name);
  if (!mediaCols.includes('disk')) db.exec('ALTER TABLE media ADD COLUMN disk INTEGER NOT NULL DEFAULT 0');
  if (!cols.includes('banned')) db.exec('ALTER TABLE users ADD COLUMN banned INTEGER NOT NULL DEFAULT 0');
}
migrate();
applyDefaults(db);

const now = () => Date.now();
const extras = setupExtras(db);

const generalId = () => db.prepare("SELECT id FROM rooms WHERE kind='channel' AND name='general'").get().id;

/* ---------- prepared statements ---------- */
const q = {
  userByName: db.prepare('SELECT * FROM users WHERE username = ?'),
  userById: db.prepare('SELECT u.id,u.username,u.display,u.is_admin,EXISTS(SELECT 1 FROM verification WHERE uid=u.id) verified,u.frame,u.skin,u.premium_until,p.avatar,p.cover FROM users u LEFT JOIN profiles p ON p.user_id=u.id WHERE u.id=?'),
  insUser: db.prepare('INSERT INTO users(username,display,pass,created) VALUES(?,?,?,?)'),
  setDisplay: db.prepare('UPDATE users SET display = ? WHERE id = ?'),
  session: db.prepare('SELECT u.id,u.username,u.display,u.is_admin,u.banned FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?'),
  insSession: db.prepare('INSERT INTO sessions(token,user_id,expires) VALUES(?,?,?)'),
  delSession: db.prepare('DELETE FROM sessions WHERE token = ?'),
  purgeSessions: db.prepare('DELETE FROM sessions WHERE expires < ?'),
  room: db.prepare('SELECT * FROM rooms WHERE id = ?'),
  member: db.prepare('SELECT last_read FROM members WHERE room_id=? AND user_id=?'),
  addMember: db.prepare('INSERT OR IGNORE INTO members(room_id,user_id,last_read) VALUES(?,?,?)'),
  delMember: db.prepare('DELETE FROM members WHERE room_id=? AND user_id=?'),
  roomMembers: db.prepare('SELECT user_id FROM members WHERE room_id = ?'),
  maxId: db.prepare('SELECT COALESCE(MAX(id),0) AS m FROM messages WHERE room_id = ?'),
  setRead: db.prepare('UPDATE members SET last_read = MAX(last_read, ?) WHERE room_id=? AND user_id=?'),
  insMsg: db.prepare('INSERT INTO messages(room_id,user_id,body,reply_to,created) VALUES(?,?,?,?,?)'),
  msgById: db.prepare('SELECT * FROM messages WHERE id = ?'),
  editMsg: db.prepare('UPDATE messages SET body=?, edited=1 WHERE id=?'),
  delMsg: db.prepare("UPDATE messages SET body='', deleted=1 WHERE id=?"),
  delReactions: db.prepare('DELETE FROM reactions WHERE message_id = ?'),
  hasReaction: db.prepare('SELECT 1 AS x FROM reactions WHERE message_id=? AND user_id=? AND emoji=?'),
  addReaction: db.prepare('INSERT INTO reactions(message_id,user_id,emoji) VALUES(?,?,?)'),
  delReaction: db.prepare('DELETE FROM reactions WHERE message_id=? AND user_id=? AND emoji=?'),
  insRoom: db.prepare('INSERT INTO rooms(kind,name,topic,dm_key,created_by,created) VALUES(?,?,?,?,?,?)'),
  dmByKey: db.prepare('SELECT * FROM rooms WHERE dm_key = ?'),
};

const SELECT_MSG =
  'SELECT m.id,m.room_id,m.user_id,m.body,m.reply_to,m.created,m.edited,m.deleted,u.username,u.display,u.premium_until,u.frame,p.avatar ' +
  'FROM messages m JOIN users u ON u.id = m.user_id LEFT JOIN profiles p ON p.user_id=u.id';

/* ---------- passwords (scrypt) ---------- */
async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw, salt, 64);
  return salt.toString('hex') + ':' + key.toString('hex');
}
async function verifyPassword(pw, stored) {
  const [saltHex, keyHex] = String(stored).split(':');
  const key = await scrypt(pw, Buffer.from(saltHex, 'hex'), 64);
  const expected = Buffer.from(keyHex, 'hex');
  return expected.length === key.length && crypto.timingSafeEqual(expected, key);
}
let dummyHash = null; // unknown usernames cost the same time as real ones
hashPassword('dummy-password').then((h) => { dummyHash = h; });
const getDummyHash = () => dummyHash;

/* ---------- views ---------- */
const publicUser = (r) => ({ decoration:require('./hub').style(r.user_id??r.id),verified:!!db.prepare('SELECT uid FROM verification WHERE uid=?').get(r.user_id??r.id), id: r.user_id ?? r.id, username: r.username, display: r.display, avatar: r.avatar || null, frame:r.frame, premium: r.premium_until > Date.now() });

function hydrate(rows) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const reactRows = db
    .prepare(`SELECT message_id,user_id,emoji FROM reactions WHERE message_id IN (${ids.map(() => '?').join()})`)
    .all(...ids);
  const reacts = new Map();
  for (const r of reactRows) {
    if (!reacts.has(r.message_id)) reacts.set(r.message_id, {});
    (reacts.get(r.message_id)[r.emoji] ||= []).push(r.user_id);
  }
  const replyIds = [...new Set(rows.map((r) => r.reply_to).filter(Boolean))];
  const replies = new Map();
  if (replyIds.length) {
    const rr = db.prepare(`${SELECT_MSG} WHERE m.id IN (${replyIds.map(() => '?').join()})`).all(...replyIds);
    for (const r of rr) {
      const file = !r.deleted && !r.body ? extras.assets.all(r.id)[0] : null;
      replies.set(r.id, { id: r.id, user: r.display, body: r.deleted ? '' : r.body.slice(0, 140),
        formatted: Boolean(!r.deleted && extras.details.get(r.id)?.formatted), attachment: file?.name, deleted: !!r.deleted });
    }
  }
  const extrasById = extras.hydrateExtras(ids);
  return rows.map((r) => ({
    id: r.id,
    room: r.room_id,
    user: publicUser(r),
    body: r.deleted ? '' : r.body,
    deleted: !!r.deleted,
    edited: !!r.edited,
    created: r.created,
    reply: r.reply_to && !replies.get(r.reply_to)?.deleted ? replies.get(r.reply_to) || null : null,
    reactions: reacts.get(r.id) || {},
    ...(r.deleted ? {} : extrasById.get(r.id)),
  }));
}
const messageView = (id) => hydrate([db.prepare(`${SELECT_MSG} WHERE m.id = ?`).get(id)])[0];

function roomView(uid, room) {
  const mem = q.member.get(room.id, uid);
  const saved = room.dm_key?.startsWith('saved:');
  const view = {
    id: room.id, kind: saved ? 'saved' : room.kind, name: room.name, topic: room.topic,
    lastRead: mem ? mem.last_read : 0, unread: 0, lastId: 0, preview: null, other: null, otherRead: 0,
  };
  view.staffRole=room.kind==='channel'&&room.created_by===uid?'owner':'';
  view.background = extras.background.get(uid,room.id)||null;
  view.unread = db
    .prepare('SELECT COUNT(*) AS n FROM messages WHERE room_id=? AND id>? AND user_id!=? AND deleted=0')
    .get(room.id, view.lastRead, uid).n;
  const last = db.prepare(`${SELECT_MSG} WHERE m.room_id=? AND m.deleted=0 ORDER BY m.id DESC LIMIT 1`).get(room.id);
  if (last) {
    view.lastId = last.id;
    const attachment = !last.deleted && !last.body ? extras.assets.all(last.id)[0] : null;
    view.preview = { formatted: Boolean(!last.deleted && extras.details.get(last.id)?.formatted), attachment: attachment?.name, body: last.deleted ? '' : last.body.slice(0, 80), user: last.display, mine: last.user_id === uid, created: last.created };
  }
  if (room.kind === 'dm' && !saved) {
    const o = db
      .prepare('SELECT u.id,u.username,u.display,u.frame,u.premium_until,m.last_read,p.avatar,p.cover FROM members m JOIN users u ON u.id=m.user_id LEFT JOIN profiles p ON p.user_id=u.id WHERE m.room_id=? AND m.user_id!=?')
      .get(room.id, uid);

    if (o) { view.other = { ...publicUser(o), cover: o.cover }; view.otherRead = o.last_read; view.name = o.display; }
  }
  return view;
}
function savedRoom(uid) {
  const key = 'saved:' + uid;
  if (q.dmByKey.get(key)) return;
  extras.transaction(() => {
    const id = Number(q.insRoom.run('dm', null, '', key, uid, now()).lastInsertRowid);
    q.addMember.run(id, uid, 0);
  });
}
function roomsOf(uid) {
  savedRoom(uid);
  const rooms = db
    .prepare('SELECT r.* FROM rooms r JOIN members m ON m.room_id=r.id WHERE m.user_id=?')
    .all(uid)
    .map((r) => roomView(uid, r));
  return rooms.sort((a, b) => (b.lastId || 0) - (a.lastId || 0) || a.id - b.id);
}

db.exec('CREATE TABLE IF NOT EXISTS dc_avatars(uid INTEGER REFERENCES users ON DELETE CASCADE,media TEXT REFERENCES media ON DELETE CASCADE,stamp INTEGER,PRIMARY KEY(uid,media))');
module.exports = {
  db, q, extras, DB_FILE, now, generalId, SELECT_MSG,
  hashPassword, verifyPassword, getDummyHash,
  hydrate, messageView, roomView, roomsOf,
};
