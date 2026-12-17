'use strict';
/** Har bir foydalanuvchining shaxsiy Gemini kaliti (bazada shifrlangan holda). */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { db, DB_FILE } = require('./db');

const BASE = 'https://generativelanguage.googleapis.com/v1beta/openai';
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const secretFile = path.join(path.dirname(DB_FILE), 'ai-secret');
if (!fs.existsSync(secretFile)) fs.writeFileSync(secretFile, crypto.randomBytes(32), { mode: 0o600 });
const secret = fs.readFileSync(secretFile);
db.exec('CREATE TABLE IF NOT EXISTS user_ai(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, key BLOB NOT NULL, model TEXT NOT NULL)');

function seal(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', secret, iv);
  const data = Buffer.concat([c.update(text), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]);
}
function unseal(blob) {
  const b = Buffer.from(blob);
  const d = crypto.createDecipheriv('aes-256-gcm', secret, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString();
}
const row = (id) => db.prepare('SELECT key,model FROM user_ai WHERE user_id=?').get(id);

module.exports = {
  info: (id) => ({ connected: !!row(id), model: row(id)?.model || MODEL }),
  config(id) {
    const r = row(id);
    return r ? { provider: 'openai', base: BASE, model: r.model, key: unseal(r.key) } : null;
  },
  async save(id, key, model) {
    if (!key) { db.prepare('DELETE FROM user_ai WHERE user_id=?').run(id); return true; }
    if (!/^[\w.-]{20,200}$/.test(key) || !/^gemini-[\w.-]{1,60}$/.test(model || MODEL)) return false;
    const r = await fetch(`${BASE}/models`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15000), redirect: 'error' }).catch(() => null);
    if(!r||r.status>=500||r.status===429){
      const e=new Error('Gemini unavailable');e.geminiStatus=r?.status===429?429:503;throw e;
    }
    if(!r.ok)return false;
    await r.body?.cancel();
    db.prepare('INSERT OR REPLACE INTO user_ai(user_id,key,model) VALUES(?,?,?)').run(id, seal(key), model || MODEL);
    return true;
  },
};
