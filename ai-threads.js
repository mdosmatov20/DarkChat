'use strict';
const { db, extras, now } = require('./db');
const own = db.prepare('SELECT id,title,created,updated FROM ai_threads WHERE user_id=? AND id=?');
const list = db.prepare('SELECT id,title,created,updated FROM ai_threads WHERE user_id=? ORDER BY updated DESC,id DESC');
const first = db.prepare('SELECT id,title FROM ai_threads WHERE user_id=? ORDER BY id LIMIT 1');
const create = db.prepare('INSERT INTO ai_threads(user_id,title,created,updated) VALUES(?,?,?,?)');
const rename = db.prepare('UPDATE ai_threads SET title=? WHERE id=? AND user_id=?');
const remove = db.prepare('DELETE FROM ai_threads WHERE id=? AND user_id=?');
const migrate = db.prepare('UPDATE ai_messages SET thread_id=? WHERE user_id=? AND thread_id IS NULL');
const touch = db.prepare('UPDATE ai_threads SET updated=? WHERE id=?');

function defaultThread(userId) {
  const entry = first.get(userId);
  if (entry) return entry;
  return extras.transaction(() => {
    const time = now();
    const id = Number(create.run(userId, '', time, time).lastInsertRowid);
    migrate.run(id, userId);
    return { id, title: '' };
  });
}

function createThreadRoute({ HttpError, json, readJson, cleanLine }) {
  return async (req, res, user, path) => {
    const id = Number(path.split('/').at(-1));
    const userId = user.id;
    defaultThread(userId);
    if (req.method === 'GET' && !id) return json(res, 200, { threads: list.all(userId) });
    if (req.method === 'POST' && !id) {
      const body = await readJson(req);
      if (list.all(userId).length >= 50) throw new HttpError(429, 'Too many AI chats');
      const time = now();
      const id = Number(create.run(userId, cleanLine(body.title, 60), time, time).lastInsertRowid);
      return json(res, 201, { thread: own.get(userId, id) });
    }
    if (!own.get(userId, id)) throw new HttpError(404, 'AI chat not found');
    if (req.method === 'PATCH') {
      const body = await readJson(req);
      rename.run(cleanLine(body.title, 60), id, userId);
      return json(res, 200, { thread: own.get(userId, id) });
    }
    if (req.method === 'DELETE') {
      remove.run(id, userId);
      defaultThread(userId);
      return json(res, 200, { threads: list.all(userId) });
    }
    throw new HttpError(405, 'Method not allowed');
  };
}

module.exports = { defaultThread, own, touch, createThreadRoute };
