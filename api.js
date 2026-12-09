'use strict';
/** Public JSON API: accounts, rooms, messages, reactions, search, presence. */
const {
  db, q, extras, now, generalId, SELECT_MSG,
  hashPassword, verifyPassword, getDummyHash,
  hydrate, messageView, roomView, roomsOf,
} = require('./db');
const { createNotificationRoute } = require('./notifications');
const { createAi } = require('./ai');
const { createConfigRoute } = require('./ai-config');
const { createThreadRoute } = require('./ai-threads');
const { createMedia } = require('./media');
const { createMessageActions } = require('./message-actions');
const { createCalls } = require('./calls');

const REACTIONS = ['👍', '❤️', '😂', '🔥', '😮', '😢'];
const MAX_BODY = 4000;

function createApi(core) {
  const { HttpError, json, readJson, limited, clientIp, cleanLine, cleanBody, likeEscape, toAll,
    startSession, endSession, need, sendTo, toRoom, addClient, removeClient, onlineIds, isOnline, adminLive } = core;

  const ai = createAi(core);
  const notifications = createNotificationRoute(core);
  const aiConfig = createConfigRoute(core);
  const aiThreads = createThreadRoute(core);
  const media = createMedia(core);
  const actions = createMessageActions(core);
  const calls = createCalls(core);
  const meView = (uid) => ({ user: q.userById.get(uid), rooms: roomsOf(uid), online: onlineIds(), reactions: REACTIONS });

  function requireMember(uid, roomId) {
    const room = q.room.get(roomId);
    if (!room || !q.member.get(roomId, uid)) throw new HttpError(404, 'Room not found');
    return room;
  }

  return async function api(req, res, url) {
    const method = req.method;
    const p = url.pathname;
    const ip = clientIp(req);
    let m;

    if (method === 'POST' && p === '/api/register') {
      if (limited('reg:' + ip, 5, 3600_000)) throw new HttpError(429, 'Too many sign-ups, try again later');
      const b = await readJson(req);
      const username = String(b.username || '').trim();
      const password = String(b.password || '');
      if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) throw new HttpError(400, 'Username: 3-20 letters, digits or _');
      if (password.length < 8 || password.length > 200) throw new HttpError(400, 'Password must be 8-200 characters');
      const display = cleanLine(b.display || username, 30) || username;
      if (q.userByName.get(username)) throw new HttpError(409, 'Username is taken');
      const pass = await hashPassword(password);
      let uid;
      try { uid = Number(q.insUser.run(username, display, pass, now()).lastInsertRowid); }
      catch { throw new HttpError(409, 'Username is taken'); }
      q.addMember.run(generalId(), uid, q.maxId.get(generalId()).m);
      startSession(req, res, uid);
      adminLive.changed();
      return json(res, 201, meView(uid));
    }

    if (method === 'POST' && p === '/api/login') {
      const b = await readJson(req);
      const username = String(b.username || '').trim().toLowerCase();
      if (limited('login-ip:' + ip, 20, 600_000) || limited('login-user:' + username, 8, 600_000)) {
        throw new HttpError(429, 'Too many attempts, try again in a few minutes');
      }
      const row = q.userByName.get(username);
      const ok = await verifyPassword(String(b.password || ''), row ? row.pass : getDummyHash() || (await hashPassword('x')));
      if (!row || !ok) throw new HttpError(401, 'Wrong username or password');
      if (row.banned) throw new HttpError(403, 'This account has been disabled');
      startSession(req, res, row.id);
      return json(res, 200, meView(row.id));
    }

    if (method === 'POST' && p === '/api/logout') {
      endSession(req, res);
      return json(res, 200, { ok: true });
    }

    const user = need(req);

    if (p === '/api/media' || /^\/api\/media\/[a-f0-9]{32}$/.test(p)) return await media(req, res, url, user);
    if (method === 'GET' && p === '/api/calls/config') return calls.config(res);
    if (p === '/api/notifications') return await notifications(req, res, user);
    if (/^\/api\/ai\/keys(?:\/\d+)?$/.test(p)) return await core.developerApi.manage(req, res, url, user);
    if (p === '/api/ai/config') return await aiConfig(req, res, user);
    if (/^\/api\/ai\/threads(?:\/[1-9]\d*)?$/.test(p)) return await aiThreads(req, res, user, p);
    if (p === '/api/ai') return await ai(req, res, user, url);

    if (method === 'GET' && p === '/api/me') return json(res, 200, meView(user.id));

    if (method === 'PATCH' && p === '/api/me') {
      const b = await readJson(req);
      const profile = actions.profile(user, b);
      const { id, username, display, avatar, cover } = profile;
      toAll('profile', { id, username, display, avatar, cover });
      adminLive.changed();
      return json(res, 200, { user: profile });
    }

    if (method === 'GET' && p === '/api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write('retry: 2000\n\n');
      addClient(user.id, res);
      req.on('close', () => removeClient(user.id, res));
      return;
    }

    if (method === 'GET' && p === '/api/channels') {
      const rows = db
        .prepare(`SELECT r.id,r.name,r.topic,
           (SELECT COUNT(*) FROM members WHERE room_id=r.id) AS members,
           EXISTS(SELECT 1 FROM members WHERE room_id=r.id AND user_id=?) AS joined
           FROM rooms r WHERE r.kind='channel' ORDER BY members DESC, r.name LIMIT 100`)
        .all(user.id);
      return json(res, 200, rows.map((r) => ({ ...r, joined: !!r.joined })));
    }

    if (method === 'POST' && p === '/api/rooms') {
      if (limited('mkroom:' + user.id, 5, 3600_000)) throw new HttpError(429, 'Too many channels created');
      const b = await readJson(req);
      const name = String(b.name || '').trim().toLowerCase();
      if (!/^[a-z0-9-]{2,30}$/.test(name)) throw new HttpError(400, 'Channel name: 2-30 chars, a-z 0-9 -');
      let id;
      try { id = Number(q.insRoom.run('channel', name, cleanLine(b.topic, 120), null, user.id, now()).lastInsertRowid); }
      catch { throw new HttpError(409, 'A channel with this name exists'); }
      q.addMember.run(id, user.id, 0);
      adminLive.changed();
      return json(res, 201, roomView(user.id, q.room.get(id)));
    }

    if (method === 'POST' && p === '/api/dm') {
      const b = await readJson(req);
      const other = q.userByName.get(String(b.username || '').trim());
      if (!other || other.banned) throw new HttpError(404, 'No such user');
      if (other.id === user.id) throw new HttpError(400, 'You cannot message yourself');
      const key = [user.id, other.id].sort((a, c) => a - c).join(':');
      let room = q.dmByKey.get(key);
      let created = false;
      if (!room) {
        const id = Number(q.insRoom.run('dm', null, '', key, user.id, now()).lastInsertRowid);
        q.addMember.run(id, user.id, 0);
        q.addMember.run(id, other.id, 0);
        room = q.room.get(id);
        created = true;
      }
      if (created) { sendTo(other.id, 'room', roomView(other.id, room)); adminLive.changed(); }
      return json(res, 200, roomView(user.id, room));
    }

    if (method === 'GET' && p === '/api/users') {
      const term = cleanLine(url.searchParams.get('q'), 20);
      if (!term) return json(res, 200, []);
      const rows = db
        .prepare("SELECT u.id,u.username,u.display,p.avatar FROM users u LEFT JOIN profiles p ON p.user_id=u.id WHERE u.id!=? AND banned=0 AND (username LIKE ? ESCAPE '\\' OR display LIKE ? ESCAPE '\\') ORDER BY username LIMIT 10")
        .all(user.id, likeEscape(term) + '%', likeEscape(term) + '%');
      return json(res, 200, rows.map((r) => ({ ...r, online: isOnline(r.id) })));
    }

    if (method === 'GET' && p === '/api/search') {
      const term = cleanLine(url.searchParams.get('q'), 60);
      if (term.length < 2) return json(res, 200, []);
      const rawRoom = url.searchParams.get('room');
      const room = rawRoom === null ? 0 : Number(rawRoom);
      if (rawRoom !== null) {
        if (!Number.isSafeInteger(room) || room < 1) throw new HttpError(404, 'Room not found');
        requireMember(user.id, room);
      }
      const pattern = '%' + likeEscape(term) + '%';
      const rows = db.prepare(`${SELECT_MSG} JOIN members mem ON mem.room_id=m.room_id AND mem.user_id=?
        WHERE (?=0 OR m.room_id=?) AND m.deleted=0 AND (m.body LIKE ? ESCAPE '\\'
        OR EXISTS(SELECT 1 FROM message_media mm JOIN media a ON a.id=mm.media_id
          WHERE mm.message_id=m.id AND a.name LIKE ? ESCAPE '\\'))
        ORDER BY m.id DESC LIMIT 30`).all(user.id, room || 0, room || 0, pattern, pattern);
      return json(res, 200, hydrate(rows));
    }

    if ((m = p.match(/^\/api\/rooms\/(\d+)\/(join|leave|messages|read|typing|background|call)$/))) {
      const roomId = Number(m[1]);
      const action = m[2];

      if (action === 'join' && method === 'POST') {
        const room = q.room.get(roomId);
        if (!room || room.kind !== 'channel') throw new HttpError(404, 'Channel not found');
        q.addMember.run(roomId, user.id, q.maxId.get(roomId).m);
        adminLive.changed();
        return json(res, 200, roomView(user.id, room));
      }
      if (action === 'leave' && method === 'POST') {
        const room = requireMember(user.id, roomId);
        if (room.kind !== 'channel' || roomId === generalId()) throw new HttpError(400, 'You cannot leave this room');
        q.delMember.run(roomId, user.id);
        adminLive.changed();
        return json(res, 200, { ok: true });
      }

      const room = requireMember(user.id, roomId);

      if (action === 'background' && method === 'PATCH') {
        return json(res, 200, { background: actions.background(user, room, await readJson(req)) });
      }
      if (action === 'call' && method === 'POST') return await calls.route(req, res, user, room);

      if (action === 'messages' && method === 'GET') {
        const before = Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER;
        const limit = Math.min(100, Math.max(1, Math.trunc(Number(url.searchParams.get('limit'))) || 50));
        let rows = db.prepare(`${SELECT_MSG} WHERE m.room_id=? AND m.id<? ORDER BY m.id DESC LIMIT ?`).all(roomId, before, limit + 1);
        const hasMore = rows.length > limit;
        rows = rows.slice(0, limit).reverse();
        const messages = hydrate(rows);
        for (const message of messages) {
          if (message.poll) message.poll.choice = extras.voted.get(message.id, user.id)?.choice ?? null;
        }
        return json(res, 200, { messages, hasMore, room: roomView(user.id, room) });
      }

      if (action === 'messages' && method === 'POST') {
        if (limited('msg:' + user.id, 20, 10_000)) throw new HttpError(429, 'Slow down a little');
        const body = await readJson(req, 32 * 1024);
        requireMember(user.id, roomId);
        return json(res, 201, actions.create(user, room, body, MAX_BODY));
      }

      if (action === 'read' && method === 'POST') {
        const b = await readJson(req);
        const upTo = Math.min(Number(b.upTo) || 0, q.maxId.get(roomId).m);
        q.setRead.run(upTo, roomId, user.id);
        if (room.kind === 'dm') toRoom(roomId, 'read', { room: roomId, user: user.id, upTo }, user.id);
        return json(res, 200, { ok: true });
      }

      if (action === 'typing' && method === 'POST') {
        if (!limited('typing:' + user.id, 6, 10_000)) toRoom(roomId, 'typing', { room: roomId, user: user.id, name: user.display }, user.id);
        return json(res, 200, { ok: true });
      }
    }

    if ((m = p.match(/^\/api\/messages\/(\d+)(?:\/(react|vote))?$/))) {
      const msg = q.msgById.get(Number(m[1]));
      if (!msg) throw new HttpError(404, 'Message not found');
      requireMember(user.id, msg.room_id);

      if (m[2] === 'vote' && method === 'POST') {
        if (limited('vote:' + user.id, 30, 10_000)) throw new HttpError(429, 'Slow down a little');
        const { choice } = await readJson(req);
        if (q.msgById.get(msg.id)?.deleted !== 0) throw new HttpError(404, 'Poll not found');
        requireMember(user.id, msg.room_id);
        return json(res, 200, actions.vote(user, msg, choice));
      }

      if (m[2] === 'react' && method === 'POST') {
        if (limited('react:' + user.id, 30, 10_000)) throw new HttpError(429, 'Slow down a little');
        const b = await readJson(req);
        if (!REACTIONS.includes(b.emoji)) throw new HttpError(400, 'Unsupported reaction');
        if (msg.deleted) throw new HttpError(400, 'Message was deleted');
        if (q.hasReaction.get(msg.id, user.id, b.emoji)) q.delReaction.run(msg.id, user.id, b.emoji);
        else q.addReaction.run(msg.id, user.id, b.emoji);
        const view = messageView(msg.id);
        toRoom(msg.room_id, 'reaction', { id: msg.id, room: msg.room_id, reactions: view.reactions });
        return json(res, 200, { reactions: view.reactions });
      }

      if (!m[2] && (method === 'PATCH' || method === 'DELETE')) {
        if (msg.user_id !== user.id) throw new HttpError(403, 'You can only change your own messages');
        if (msg.deleted) throw new HttpError(400, 'Message was deleted');
        if (method === 'PATCH') {
          const b = await readJson(req, 32 * 1024);
          if (q.msgById.get(msg.id)?.deleted !== 0) throw new HttpError(400, 'Message was deleted');
          requireMember(user.id, msg.room_id);
          const body = typeof b.body === 'string' ? cleanBody(b.body) : '';
          if (extras.details.get(msg.id)?.poll || !body && !extras.assets.all(msg.id).length || body.length > MAX_BODY) {
            throw new HttpError(400, 'Invalid message');
          }
          extras.transaction(() => {
            q.editMsg.run(body, msg.id);
            if (typeof b.formatted === 'boolean') extras.editFormat.run(msg.id, Number(b.formatted));
          });
          const view = messageView(msg.id);
          toRoom(msg.room_id, 'edit', view);
          adminLive.changed();
          return json(res, 200, view);
        }
        extras.transaction(() => {
          q.delMsg.run(msg.id);
          q.delReactions.run(msg.id);
          extras.deleteDetails(msg.id);
        });
        adminLive.changed();
        toRoom(msg.room_id, 'delete', { id: msg.id, room: msg.room_id });
        return json(res, 200, { ok: true });
      }
    }

    throw new HttpError(404, 'Not found');
  };
}

module.exports = { createApi, REACTIONS, MAX_BODY };
