'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { db, DB_FILE } = require('./db');

const defaults = {
  ollama: { model: 'qwen2.5:1.5b', base: 'http://127.0.0.1:11434' },
  anthropic: { model: 'claude-sonnet-5-5', base: 'https://api.anthropic.com' },
  openai: { model: 'gpt-4o-mini', base: 'https://api.openai.com/v1' },
};
const offline = { provider: 'offline', model: null, base: '', key: '' };
const stored = db.prepare('SELECT provider,model,base_url AS base,secret FROM ai_owner_config WHERE id=1');
const update = db.prepare('INSERT INTO ai_owner_config(id,provider,model,base_url,secret) VALUES(1,?,?,?,?) ON CONFLICT(id) DO UPDATE SET provider=excluded.provider,model=excluded.model,base_url=excluded.base_url,secret=excluded.secret');
const chooseOwner = db.prepare('SELECT id FROM users WHERE is_admin=1 AND banned=0 ORDER BY id LIMIT 1');
const namedOwner = db.prepare('SELECT id FROM users WHERE username=? AND is_admin=1 AND banned=0');
const ownerName = process.env.AI_OWNER_USERNAME?.trim() || '';
const assigned = db.prepare('SELECT user_id AS id FROM ai_designated_owner WHERE id=1');
const assign = db.prepare('INSERT OR IGNORE INTO ai_designated_owner(id,user_id) VALUES(1,?)');
function ownerId() {
  if (ownerName) return namedOwner.get(ownerName)?.id;
  const current = assigned.get();
  if (current) return current.id;
  const next = chooseOwner.get();
  if (next) assign.run(next.id);
  return assigned.get()?.id;
}
const isAiOwner = (user) => Boolean(user?.id && user.id === ownerId());
const staticBases = ['https://api.openai.com/v1', 'https://openrouter.ai/api/v1', 'https://api.groq.com/openai/v1'];
const normalized = (value) => String(value || '').trim().replace(/\/+$/, '');
const allowed = [...new Set([...staticBases, ...String(process.env.AI_ALLOWED_BASE_URLS || '').split(','), process.env.AI_BASE_URL]
  .map(normalized).filter((value) => {
    try {
      const url = new URL(value);
      return !url.username && !url.password && !url.search && !url.hash
        && (url.protocol === 'https:' || url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
    } catch { return false; }
  }))];

function encryptionKey() {
  if (process.env.AI_CONFIG_SECRET) return crypto.createHash('sha256').update(process.env.AI_CONFIG_SECRET).digest();
  const file = path.join(path.dirname(path.resolve(DB_FILE)), 'darkai-config.key');
  try { return fs.readFileSync(file); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const key = crypto.randomBytes(32);
    fs.writeFileSync(file, key, { mode: 0o600, flag: 'wx' });
    return key;
  }
}

function seal(text) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64');
}
function open(secret) {
  const bytes = Buffer.from(secret, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8');
}

function environment() {
  const key = process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY;
  if (!key) return offline;
  const provider = process.env.ANTHROPIC_API_KEY ? 'anthropic' : 'openai';
  return { provider, key, model: process.env.AI_MODEL || defaults[provider].model, base: normalized(process.env.AI_BASE_URL) || defaults[provider].base };
}

function getConfig(user) {
  if (!isAiOwner(user)) return offline;
  const saved = stored.get();
  if (!saved) return environment();
  if (saved.provider === 'offline') return offline;
  if (saved.provider === 'ollama') return { provider: 'ollama', model: saved.model, base: defaults.ollama.base, key: '' };
  if (saved.provider === 'openai' && !allowed.includes(saved.base)) return offline;
  return { ...saved, key: open(saved.secret) };
}

function getLocalConfig(user) {
  if (!isAiOwner(user)) return null;
  const saved = stored.get();
  return saved?.provider === 'ollama' ? { provider: 'ollama', model: saved.model, base: defaults.ollama.base, key: '' } : null;
}

function createConfigRoute({ HttpError, json, readJson }) {
  return async function configRoute(req, res, user) {
    if (!isAiOwner(user)) throw new HttpError(403, 'Only the AI owner can change this setting');
    if (req.method === 'PATCH') {
      const body = await readJson(req);
      if (!isAiOwner(user)) throw new HttpError(403, 'Only the AI owner can change this setting');
      if (body.provider === 'offline') update.run('offline', '', '', '');
      else if (body.provider === 'ollama') {
        const model = typeof body.model === 'string' ? body.model.trim() : '';
        if (!/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,149}$/.test(model)) throw new HttpError(400, 'Invalid AI provider settings');
        update.run('ollama', model, defaults.ollama.base, '');
      }
      else {
        if (!Object.hasOwn(defaults, body.provider)) throw new HttpError(400, 'Invalid AI provider settings');
        const current = stored.get();
        const env = environment();
        const base = body.provider === 'anthropic' ? defaults.anthropic.base : normalized(body.base);
        const model = String(body.model || '').trim();
        const key = typeof body.key === 'string' ? body.key.trim() : '';
        if (!/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,149}$/.test(model) || key.length > 2048 || /[\x00-\x20\x7f]/.test(key)
          || body.provider === 'openai' && !allowed.includes(base)) throw new HttpError(400, 'Invalid AI provider settings');
        const reusable = current?.provider === body.provider && current.base === base && current.secret;
        const envKey = !current && env.provider === body.provider && env.base === base && env.key;
        if (!key && !reusable && !envKey) throw new HttpError(400, 'Enter an API key for this provider');
        update.run(body.provider, model, base, key ? seal(key) : reusable || seal(envKey));
      }
    } else if (req.method !== 'GET') throw new HttpError(405, 'Method not allowed');
    const config = getConfig(user);
    return json(res, 200, { provider: config.provider, model: config.model, base: config.base, configured: config.provider !== 'offline', bases: allowed, defaults });
  };
}

module.exports = { seal, open, getConfig, getLocalConfig, createConfigRoute, isAiOwner };
