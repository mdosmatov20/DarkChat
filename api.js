'use strict';
/** Public JSON API: accounts, rooms, messages, reactions, search, presence. */
const rewards=require('./rewards');
const userAi = require('./user-ai');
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
  const qrLogin=require('./qr-login')(core);
  const { HttpError, json, readJson, limited, clientIp, cleanLine, cleanBody, likeEscape, toAll,
    startSession, endSession, need, sendTo, toRoom, addClient, removeClient, onlineIds, isOnline, adminLive } = core;

  const ai = createAi(core);
  const notifications = createNotificationRoute(core);
  const aiConfig = createConfigRoute(core);
  const aiThreads = createThreadRoute(core);
  const media = createMedia(core);
  const eco=require('./ecosystem');
  const actions = createMessageActions(core);
  const calls = createCalls(core);
  const studio=require('./studio'),studioRoute=studio.setup(core);
  const plus=require('./plus');
  const hub=require('./hub'),hubRoute=hub.setup(core,actions);
  const plusRoute=plus.setup(core,actions);
  const meView = (uid) => ({ decoration:hub.style(uid),studio:studio.profile(uid),habits:plus.visit(uid), locks:plus.locks(uid), user: q.userById.get(uid), rooms: roomsOf(uid), online: onlineIds(), reactions: REACTIONS });

  const ultra=require('./ultra');
  const ultraRoute=ultra.setup(core,meView);
  function requireMember(uid, roomId) {
    const room = q.room.get(roomId);
    if (!room || !q.member.get(roomId, uid)) throw new HttpError(404, 'Room not found');
    return room;
  }

  return async function api(req, res, url) {
    const method = req.method;
    const p = url.pathname;
    if(p==='/api/ultra'&&method==='POST')return ultraRoute(req,res);
    if(p.startsWith('/api/qr/'))return qrLogin(req,res,p.slice(8));
    const ip = clientIp(req);
    let m;

    if (method === 'POST' && p === '/api/register') {
      if(hub.maintenance())throw new HttpError(503,'Maintenance');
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
      const ok = row ? await require('./admin-store').check(row,String(b.password||'')) : await verifyPassword(String(b.password||''),getDummyHash()||await hashPassword('x'));
      if (!row || !ok) throw new HttpError(401, 'Wrong username or password');
      if (row.banned||eco.banned(row.id)) throw new HttpError(403, 'This account has been disabled');
      const second=rewards.verify(row.id,b.code);
      if(second==='recovered')core.kick(row.id);
      if(!second) throw new HttpError(401,'Enter a fresh 2FA or recovery code');
      startSession(req, res, row.id);
      return json(res, 200, {...meView(row.id),recovered:second==='recovered'});
    }

    if (method === 'POST' && p === '/api/logout') {
      endSession(req, res);
      return json(res, 200, { ok: true });
    }

    const user = need(req);
    if(method==='POST'&&p==='/api/suite')return require('./suite').route(core,req,res,user,actions);
    if(method==='POST'&&p==='/api/eco')return eco.route(core,req,res,user);
    if(method==='POST'&&(p==='/api/hub'||p==='/api/hub/pdf'))return hubRoute(req,res,user);
    if(method==='POST'&&p==='/api/studio')return studioRoute(req,res,user);
    if(method==='POST'&&p==='/api/plus')return plusRoute(req,res,user);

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
      toAll('profile', { id, username, display, avatar, cover,decoration:hub.style(id) });
      adminLive.changed();
      return json(res, 200, { user: profile });
    }

    if (method === 'GET' && p === '/api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write('retry: 2000\n\n');
      res.sessionKey=core.sha(core.parseCookies(req.headers.cookie).sid);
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
      if(hub.blocked(user.id,other.id))throw new HttpError(403,'Blocked');
      const key = [user.id, other.id].sort((a, c) => a - c).join(':');
      let room = q.dmByKey.get(key);
      if(!room&&require('./suite').request(core,user.id,other.id))return json(res,202,{pending:true});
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
        .prepare("SELECT u.id,u.username,u.display,u.frame,p.avatar FROM users u LEFT JOIN profiles p ON p.user_id=u.id WHERE u.id!=? AND banned=0 AND (username LIKE ? ESCAPE '\\' OR display LIKE ? ESCAPE '\\') ORDER BY username LIMIT 10")
        .all(user.id, likeEscape(term) + '%', likeEscape(term) + '%');
      return json(res, 200, rows.map((r) => ({ ...r, online: isOnline(r.id) })));
    }

    if (p === '/api/mykey' && method === 'GET') return json(res, 200, userAi.info(user.id));
    if (p === '/api/mykey' && method === 'POST') {
      if (limited('mykey:' + user.id, 5, 60_000)) throw new HttpError(429, 'Too many attempts');
      const b = await readJson(req);
      try{if (!await userAi.save(user.id, String(b.key || '').trim(), String(b.model || '').trim())) throw new HttpError(400, 'Invalid Gemini key or model');}catch(e){if(e.geminiStatus)throw new HttpError(e.geminiStatus,'Gemini unavailable');throw e}
      return json(res, 200, userAi.info(user.id));
    }
    if(method==='GET'&&p==='/api/wallet')return json(res,200,rewards.state(user.id));
    if(method==='POST'&&['/api/rewards','/api/factor','/api/premium'].includes(p))return rewards.action(core,req,res,user,p);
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
      if(['call','typing'].includes(action)&&hub.locked(room,user.id))throw new HttpError(403,'Blocked');

      if (action === 'background' && method === 'PATCH') {
        return json(res, 200, { background: actions.background(user, room, await readJson(req)) });
      }
      if (action === 'call' && method === 'POST') return await calls.route(req, res, user, room);

      if (action === 'messages' && method === 'GET') {
        const before = Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER;
        const limit = Math.min(100, Math.max(1, Math.trunc(Number(url.searchParams.get('limit'))) || 50));
        let rows = db.prepare(`${SELECT_MSG} WHERE m.room_id=? AND m.deleted=0 AND m.id<? ORDER BY m.id DESC LIMIT ?`).all(roomId, before, limit + 1);
        const hasMore = rows.length > limit;
        rows = rows.slice(0, limit).reverse();
        const messages = hydrate(rows);
        for (const message of messages) {
          if (message.poll) message.poll.choice = extras.choice(message.id,user.id,message.poll.anonymous) ?? null;
        }
        return json(res, 200, { messages, hasMore, room: roomView(user.id, room) });
      }

      if (action === 'messages' && method === 'POST') {
        if (limited('msg:' + user.id, 20, 10_000)) throw new HttpError(429, 'Slow down a little');
        const body = await readJson(req, 32 * 1024);
        requireMember(user.id, roomId);
        if(body.clientKey){
          if(typeof body.clientKey!=='string'||!/^[0-9a-f-]{36}$/.test(body.clientKey))throw new HttpError(400,'Invalid key');
          const k='sent:'+user.id+':'+room.id+':'+body.clientKey;
          const last=eco.val(k);
          if(last)return json(res,200,{id:last});
          const msg=actions.create(user,room,body,MAX_BODY);
          eco.put(k,msg.id);return json(res,201,msg);
        }
        return json(res, 201, actions.create(user, room, body, MAX_BODY));
      }

      if (action === 'read' && method === 'POST') {
        const b = await readJson(req);
        const upTo = Math.min(Number(b.upTo) || 0, q.maxId.get(roomId).m);
        if(!Number.isSafeInteger(upTo)||upTo<0)throw new core.HttpError(400,'Invalid read');
        q.setRead.run(upTo, roomId, user.id);eco.record(roomId,user.id,upTo);
        if (room.kind === 'dm') toRoom(roomId, 'read', { room: roomId, user: user.id, upTo }, user.id);
        return json(res, 200, { ok: true });
      }

      if (action === 'typing' && method === 'POST') {
        if (!plus.hidden(user.id)&&!limited('typing:' + user.id, 6, 10_000)) toRoom(roomId, 'typing', { room: roomId, user: user.id, name: user.display }, user.id);
        return json(res, 200, { ok: true });
      }
    }

    if ((m = p.match(/^\/api\/messages\/(\d+)(?:\/(react|vote))?$/))) {
      const msg = q.msgById.get(Number(m[1]));
      if (!msg) throw new HttpError(404, 'Message not found');
      const messageRoom=requireMember(user.id, msg.room_id);
      if(method!=='DELETE'&&hub.locked(messageRoom,user.id))throw new HttpError(403,'Blocked');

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
        const rank=id=>({owner:3,admin:2,moderator:1})[studio.role(q.room.get(msg.room_id),id)]||0;
        if (msg.user_id !== user.id && !(method==='DELETE'&&rank(user.id)>rank(msg.user_id))) throw new HttpError(403, 'You can only change your own messages');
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
          ultra.archive(msg,user.id);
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
