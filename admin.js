'use strict';
/**
 * Admin: first-run admin account bootstrap + the /api/admin/* routes.
 *
 * On first start with no admin in the database an account is created and its
 * credentials are written to admin-password.txt (and printed once to the log).
 * Set ADMIN_USERNAME / ADMIN_PASSWORD to choose them yourself instead; in that
 * case nothing is written to disk. Change the password after the first login.
 *
 * Admins can manage users and channels and remove channel messages. Direct
 * messages are never exposed through the admin API.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { isAiOwner } = require('./ai-config');
const { db, q, extras, DB_FILE, now, generalId, hashPassword } = require('./db');

const OWNER = (process.env.OWNER_USERNAME || process.env.ADMIN_USERNAME || 'admin').toLowerCase();
const isOwner = (u) => !!u.is_admin && u.username.toLowerCase() === OWNER;
const PASSWORD_FILE = process.env.ADMIN_PASSWORD_FILE || path.join(__dirname, 'admin-password.txt');

/* ---------- bootstrap ---------- */
function writePasswordFile(username, password) {
  const text =
    'DarkChat admin account\n' +
    `Username: ${username}\n` +
    `Password: ${password}\n\n` +
    'Sign in at /admin and change this password. Delete this file afterwards.\n';
  fs.writeFileSync(PASSWORD_FILE, text, { mode: 0o600 });
}

function pickUsername(preferred) {
  let name = preferred;
  while (q.userByName.get(name)) name = `${preferred}_${crypto.randomBytes(2).toString('hex')}`;
  return name;
}

const store=require('./admin-store');
async function ensureAdmin() {
  if(await store.init())return null;
  if (db.prepare('SELECT 1 AS x FROM users WHERE is_admin = 1 LIMIT 1').get()) return null;
  const fromEnv = !!process.env.ADMIN_PASSWORD;
  const preferred = /^[A-Za-z0-9_]{3,20}$/.test(process.env.ADMIN_USERNAME || '') ? process.env.ADMIN_USERNAME : 'admin';
  const username = pickUsername(preferred);
  const password = fromEnv ? process.env.ADMIN_PASSWORD : crypto.randomBytes(14).toString('base64url');
  const id = Number(q.insUser.run(username, 'admin', await hashPassword(password), now()).lastInsertRowid);
  db.prepare('UPDATE users SET is_admin = 1 WHERE id = ?').run(id);
  q.addMember.run(generalId(), id, 0);
  if (fromEnv) {
    console.log(`Admin account "${username}" created from ADMIN_PASSWORD.`);
  } else {
    writePasswordFile(username, password);
    console.log(`Admin account created. Username: ${username}  Password: ${password}`);
    console.log(`(also saved to ${PASSWORD_FILE})`);
  }
  return { username, password };
}

async function resetPassword(username, password) {
  const row = q.userByName.get(username);
  if (!row) throw new Error(`No such user: ${username}`);
  await store.reset(row,password);
  return row;
}

/* ---------- routes ---------- */
function createAdmin(core) {
  const { HttpError, json, readJson, needAdmin, cleanLine, likeEscape, kick, isOnline, onlineIds, toRoom, sendTo, adminLive } = core;

  const logIns = db.prepare('INSERT INTO admin_log(admin_id,admin,action,target,created) VALUES(?,?,?,?,?)');
  const audit = (admin, action, target = '') => {
    logIns.run(admin.id, admin.username, action, String(target).slice(0, 200), now());
    adminLive.changed();
  };

  function targetUser(admin, id) {
    const row = db.prepare('SELECT id,username,display,is_admin,banned FROM users WHERE id = ?').get(id);
    if (!row) throw new HttpError(404, 'No such user');
    if (row.id === admin.id) throw new HttpError(400, 'You cannot do this to your own account');
    if (isAiOwner(row) || db.prepare('SELECT 1 FROM ai_designated_owner WHERE user_id=?').get(row.id)) {
      throw new HttpError(403, 'The AI owner account is protected');
    }
    if (isOwner(row) && row.id !== admin.id) throw new HttpError(403, 'The owner account is protected');
    return row;
  }

  return async function admin(req, res, url) {
    const me = needAdmin(req);
    const method = req.method;
    const p = url.pathname.replace(/^\/api\/admin/, '');
    let m;

    if(method==='POST'&&p==='/eco')return require('./ecosystem').route(core,req,res,me,true,isOwner(me));
    if(method==='POST'&&p==='/change-password'){
      if(core.limited('admin-password:'+me.id,6,600000))throw new HttpError(429,'Try later');
      const b=await readJson(req),row=q.userByName.get(me.username);
      if(!await store.check(row,String(b.current||''))||needAdmin(req).id!==me.id)throw new HttpError(403,'Check password or code');
      if(typeof b.next!=='string'||b.next.length<12||b.next.length>200||b.next===b.current)throw new HttpError(400,'New password must differ and have 12–200 characters');
      await store.reset(row,b.next);kick(me.id);core.endSession(req,res);audit(me,'change-password',me.username);
      return json(res,200,{ok:true});
    }
    if (method === 'GET' && p === '/events') return adminLive.attach(req, res);

    if (method === 'GET' && p === '/stats') {
      const n = (sql) => db.prepare(sql).get().n;
      let dbBytes = 0;
      try { dbBytes = fs.statSync(DB_FILE).size; } catch { /* ignore */ }
      return json(res, 200, {
        adminStorage:store.enabled?'PostgreSQL':'SQLite',
        users: n('SELECT COUNT(*) AS n FROM users'),
        banned: n('SELECT COUNT(*) AS n FROM users WHERE banned = 1'),
        admins: n('SELECT COUNT(*) AS n FROM users WHERE is_admin = 1'),
        channels: n("SELECT COUNT(*) AS n FROM rooms WHERE kind = 'channel'"),
        dms: n("SELECT COUNT(*) AS n FROM rooms WHERE kind = 'dm' AND dm_key NOT LIKE 'saved:%'"),
        messages: n('SELECT COUNT(*) AS n FROM messages WHERE deleted = 0'),
        online: onlineIds().length,
        dbBytes,
      });
    }

    if(method==='POST'&&(m=p.match(/^\/users\/(\d+)\/verify$/))){
      const id=Number(m[1]), body=await readJson(req);
      if(!q.userById.get(id)||needAdmin(req).id!==me.id)throw new HttpError(403,'Not allowed');
      db.prepare(body.on?'INSERT OR IGNORE INTO verification(uid) VALUES(?)':'DELETE FROM verification WHERE uid=?').run(id);
      audit(me,body.on?'verify':'unverify',String(id));adminLive.changed();return json(res,200,{ok:true});
    }
    if (method === 'GET' && p === '/users') {
      const term = cleanLine(url.searchParams.get('q'), 20);
      const like = likeEscape(term) + '%';
      const rows = db
        .prepare(`SELECT u.id,u.username,u.display,u.created,u.is_admin,u.banned,u.points,EXISTS(SELECT 1 FROM verification WHERE uid=u.id) verified,
                    (SELECT COUNT(*) FROM messages WHERE user_id = u.id AND deleted = 0) AS messages
                  FROM users u
                  WHERE ? = '' OR u.username LIKE ? ESCAPE '\\' OR u.display LIKE ? ESCAPE '\\'
                  ORDER BY u.id DESC LIMIT 100`)
        .all(term, like, like);
      return json(res, 200, rows.map((r) => ({ ...r, is_admin: !!r.is_admin, banned: !!r.banned, online: isOnline(r.id), ai_owner: isAiOwner(r), can_grant: isOwner(me) })));
    }

    if ((m = p.match(/^\/users\/(\d+)\/points$/)) && method === 'POST') {
      if (!isOwner(me)) throw new HttpError(403, 'Only the owner can give points');
      const amount = Number((await readJson(req)).amount);
      if (!Number.isInteger(amount) || !amount || Math.abs(amount) > 1000000) throw new HttpError(400, 'Invalid amount');
      const target = db.prepare('SELECT id,username FROM users WHERE id=?').get(Number(m[1]));
      if (!target) throw new HttpError(404, 'User not found');
      const rewards=require('./rewards');
      rewards.atomic(()=>{
        const before=db.prepare('SELECT points FROM users WHERE id=?').get(target.id).points;
        db.prepare('UPDATE users SET points=MAX(0,points+?) WHERE id=?').run(amount,target.id);
        rewards.log(target.id,'admin',Math.max(-before,amount));
      });
      audit(me, 'points', `${target.username} ${amount}`);
      return json(res, 200, { ok: true });
    }

    if ((m = p.match(/^\/users\/(\d+)\/(ban|admin|password)$/)) && method === 'POST') {
      const target = targetUser(me, Number(m[1]));
      const b = await readJson(req);
      if (m[2] === 'ban') {
        const banned = b.banned ? 1 : 0;
        if (banned && target.is_admin) throw new HttpError(400, 'Remove admin rights first');
        db.prepare('UPDATE users SET banned = ? WHERE id = ?').run(banned, target.id);
        if (banned) { db.prepare('DELETE FROM sessions WHERE user_id = ?').run(target.id); kick(target.id); }
        audit(me, banned ? 'ban' : 'unban', target.username);
        return json(res, 200, { ok: true, banned: !!banned });
      }
      if (m[2] === 'admin') {
        const isAdmin = b.admin ? 1 : 0;
        if (isAdmin && target.banned) throw new HttpError(400, 'Unban this user first');
        await store.role(target.id,isAdmin);kick(target.id);
        audit(me, isAdmin ? 'make-admin' : 'remove-admin', target.username);
        return json(res, 200, { ok: true, admin: !!isAdmin });
      }
      const password = String(b.password || '');
      if (password.length < 8 || password.length > 200) throw new HttpError(400, 'Password must be 8-200 characters');
      await resetPassword(target.username,password);
      kick(target.id);
      audit(me, 'reset-password', target.username);
      return json(res, 200, { ok: true });
    }

    if ((m = p.match(/^\/users\/(\d+)$/)) && method === 'DELETE') {
      const target = targetUser(me, Number(m[1]));
      if (target.is_admin) throw new HttpError(400, 'Remove admin rights first');
      kick(target.id);
      extras.transaction(() => {
        db.prepare('DELETE FROM rooms WHERE dm_key=?').run('saved:' + target.id);
        db.prepare('DELETE FROM users WHERE id = ?').run(target.id);
      });
      audit(me, 'delete-user', target.username);
      return json(res, 200, { ok: true });
    }

    if (method === 'GET' && p === '/rooms') {
      const rows = db
        .prepare(`SELECT r.id,r.name,r.topic,r.created,
                    (SELECT COUNT(*) FROM members WHERE room_id = r.id) AS members,
                    (SELECT COUNT(*) FROM messages WHERE room_id = r.id AND deleted = 0) AS messages
                  FROM rooms r WHERE r.kind = 'channel' ORDER BY r.name`)
        .all();
      return json(res, 200, rows.map((r) => ({ ...r, protected: r.id === generalId() })));
    }

    if ((m = p.match(/^\/rooms\/(\d+)$/))) {
      const room = q.room.get(Number(m[1]));
      if (!room || room.kind !== 'channel') throw new HttpError(404, 'Channel not found');
      if (method === 'PATCH') {
        const b = await readJson(req);
        db.prepare('UPDATE rooms SET topic = ? WHERE id = ?').run(cleanLine(b.topic, 120), room.id);
        audit(me, 'set-topic', '#' + room.name);
        return json(res, 200, { ok: true });
      }
      if (method === 'DELETE') {
        if (room.id === generalId()) throw new HttpError(400, 'The general channel cannot be deleted');
        const members = q.roomMembers.all(room.id).map((r) => r.user_id);
        db.prepare('DELETE FROM rooms WHERE id = ?').run(room.id); // cascades
        for (const uid of members) sendTo(uid, 'roomgone', { room: room.id });
        audit(me, 'delete-channel', '#' + room.name);
        return json(res, 200, { ok: true });
      }
    }

    if (method === 'GET' && p === '/messages') {
      const term = cleanLine(url.searchParams.get('q'), 60);
      const rows = db
        .prepare(`SELECT m.id,m.body,m.created,u.username,r.name AS channel
                  FROM messages m JOIN users u ON u.id = m.user_id JOIN rooms r ON r.id = m.room_id
                  WHERE r.kind = 'channel' AND m.deleted = 0 AND (? = '' OR m.body LIKE ? ESCAPE '\\')
                  ORDER BY m.id DESC LIMIT 50`)
        .all(term, '%' + likeEscape(term) + '%');
      return json(res, 200, rows);
    }

    if ((m = p.match(/^\/messages\/(\d+)$/)) && method === 'DELETE') {
      const msg = q.msgById.get(Number(m[1]));
      const room = msg && q.room.get(msg.room_id);
      if (!msg || room.kind !== 'channel') throw new HttpError(404, 'Message not found');
      extras.transaction(() => {
        db.prepare('DELETE FROM bin WHERE mid=?').run(msg.id);
        q.delMsg.run(msg.id);
        q.delReactions.run(msg.id);
        extras.deleteDetails(msg.id);
      });
      toRoom(msg.room_id, 'delete', { id: msg.id, room: msg.room_id });
      audit(me, 'delete-message', `#${room.name} message ${msg.id}`);
      return json(res, 200, { ok: true });
    }

    if (method === 'GET' && p === '/log') {
      return json(res, 200, db.prepare('SELECT id,admin,action,target,created FROM admin_log ORDER BY id DESC LIMIT 50').all());
    }

    throw new HttpError(404, 'Not found');
  };
}

module.exports = { createAdmin, ensureAdmin, resetPassword, writePasswordFile, PASSWORD_FILE };
