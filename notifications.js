'use strict';
const { db } = require('./db');

const insert = db.prepare('INSERT INTO notifications(user_id,room_id,message_id,kind,author,created) VALUES(?,?,?,?,?,?)');
const trim = db.prepare('DELETE FROM notifications WHERE user_id=? AND id<COALESCE((SELECT id FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 1 OFFSET 199),0)');
const allowed = `FROM notifications n JOIN messages m ON m.id=n.message_id
  JOIN members mem ON mem.room_id=n.room_id AND mem.user_id=n.user_id
  WHERE n.user_id=? AND m.deleted=0`;
const list = db.prepare(`SELECT n.id,n.room_id AS room,n.message_id AS message,n.kind,n.author,n.created,n.seen ${allowed} ORDER BY n.id DESC LIMIT 50`);
const unseen = db.prepare(`SELECT COUNT(*) AS count ${allowed} AND n.seen=0`);
const seen = db.prepare('UPDATE notifications SET seen=1 WHERE user_id=? AND id=?');
const allSeen = db.prepare('UPDATE notifications SET seen=1 WHERE user_id=?');
const recipients = db.prepare(`SELECT u.id,u.username FROM members m JOIN users u ON u.id=m.user_id
  WHERE m.room_id=? AND u.id!=? AND u.banned=0`);

function recordNotifications(room, message) {
  if (room.dm_key?.startsWith('saved:')) return [];
  const direct = room.kind === 'dm';
  const mentions = new Set(direct ? [] : [...message.body.matchAll(/(?:^|[^\w@])@([A-Za-z0-9_]{3,20})(?![A-Za-z0-9_])/gu)].map((m) => m[1].toLowerCase()));
  if (!direct && !mentions.size) return [];
  return recipients.all(room.id, message.user.id).filter((r) => direct || mentions.has(r.username.toLowerCase())).map(({ id: user }) => {
    const kind = direct ? 'dm' : 'mention';
    const id = Number(insert.run(user, room.id, message.id, kind, message.user.display, message.created).lastInsertRowid);
    trim.run(user, user);
    return { user, id, room: room.id, message: message.id, kind, author: message.user.display, created: message.created };
  });
}

function createNotificationRoute({ HttpError, json, readJson, sendTo }) {
  return async (req, res, user) => {
    if (req.method === 'POST') {
      const body = await readJson(req);
      if (body.all === true) allSeen.run(user.id);
      else if (Number.isSafeInteger(body.id) && body.id > 0) seen.run(user.id, body.id);
      else throw new HttpError(400, 'Invalid notification');
      sendTo(user.id, 'notification-read', {});
    } else if (req.method !== 'GET') throw new HttpError(405, 'Method not allowed');
    return json(res, 200, { entries: list.all(user.id), unread: unseen.get(user.id).count });
  };
}
module.exports = { recordNotifications, createNotificationRoute };
