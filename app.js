'use strict';
/**
 * Application core: HTTP server, security headers, static files, cookies and
 * sessions, rate limiting, and the realtime (Server-Sent Events) hub.
 * Routes live in api.js (everyone) and admin.js (admins only).
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { q, db, now } = require('./db');
const { createDeveloperApi } = require('./developer-api');
const { createApi } = require('./api');
const { createAdmin } = require('./admin');
const { createAdminLive } = require('./admin-live');

const plus=require('./plus');
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const PUBLIC_DIR = path.join(__dirname, 'public');
const SESSION_MS = 30 * 24 * 3600 * 1000;

/* ---------- small helpers ---------- */
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const cleanLine = (s, max) => String(s ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const cleanBody = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
const likeEscape = (s) => s.replace(/[\\%_]/g, '\\$&');

/* ---------- rate limiting ---------- */
const buckets = new Map();
function limited(key, max, windowMs) {
  const t = now();
  let b = buckets.get(key);
  if (!b || b.reset < t) { b = { n: 0, reset: t + windowMs }; buckets.set(key, b); }
  b.n += 1;
  return b.n > max;
}
setInterval(() => {
  const t = now();
  for (const [k, b] of buckets) if (b.reset < t) buckets.delete(k);
  q.purgeSessions.run(t);
}, 60_000).unref();

function clientIp(req) {
  if (TRUST_PROXY) {
    const xf = req.headers['x-forwarded-for'];
    if (xf) return String(xf).split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

/* ---------- cookies & sessions ---------- */
function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
const isSecure = (req) => process.env.COOKIE_SECURE === '1' || req.headers['x-forwarded-proto'] === 'https';
function cookieHeader(req, value, maxAgeSec) {
  return `sid=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAgeSec}` + (isSecure(req) ? '; Secure' : '');
}
function startSession(req, res, uid) {
  const token = crypto.randomBytes(32).toString('base64url');
  if(require('./hub').maintenance()&&!q.userById.get(uid)?.is_admin)throw new HttpError(503,'Maintenance');
  q.insSession.run(sha(token), uid, now() + SESSION_MS);
  const agent=String(req.headers['user-agent']||'').slice(0,260);
  db.prepare('INSERT INTO login_events(uid,agent,stamp) VALUES(?,?,?)').run(uid,agent,now());
  db.prepare('DELETE FROM login_events WHERE uid=? AND id NOT IN (SELECT id FROM login_events WHERE uid=? ORDER BY id DESC LIMIT 25)').run(uid,uid);
  sendTo(uid,'loginAlert',{stamp:now()});
  db.prepare('INSERT INTO agents(token,agent,created) VALUES(?,?,?)').run(sha(token),String(req.headers['user-agent']||'').slice(0,260),now());
  res.setHeader('Set-Cookie', cookieHeader(req, token, SESSION_MS / 1000));
}
function endSession(req, res) {
  const t = parseCookies(req.headers.cookie).sid;
  if (t) q.delSession.run(sha(t));
  res.setHeader('Set-Cookie', cookieHeader(req, '', 0));
}
function currentUser(req) {
  const t = parseCookies(req.headers.cookie).sid;
  return t ? q.session.get(sha(t), now()) || null : null;
}
function need(req) {
  const u = currentUser(req);
  if (!u) throw new HttpError(401, 'Please sign in');
  if(!u.is_admin&&require('./hub').maintenance())throw new HttpError(503,'Maintenance');
  if (u.banned||require('./ecosystem').banned(u.id)) throw new HttpError(403, 'This account has been disabled');
  return u;
}
function needAdmin(req) {
  const u = need(req);
  if (!u.is_admin) throw new HttpError(403, 'Admins only');
  return u;
}

const adminLive = createAdminLive(needAdmin);

/* ---------- realtime (SSE) ---------- */
const clients = new Map(); // userId -> Set<res>
function sendTo(uid, event, data) {
  const set = clients.get(uid);
  if (!set) return;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const r of set) r.write(payload);
}
function toRoom(roomId, event, data, except) {
  for (const { user_id } of q.roomMembers.all(roomId)) if (user_id !== except) sendTo(user_id, event, data);
}
function toAll(event, data) {
  for (const uid of clients.keys()) sendTo(uid, event, data);
}
function addClient(uid, res) {
  let set = clients.get(uid);
  if (!set) { set = new Set(); clients.set(uid, set); toAll('presence', { user: uid, online: !plus.hidden(uid) }); adminLive.changed(); }
  if (set.size >= 8) { const oldest = set.values().next().value; oldest.end(); set.delete(oldest); }
  set.add(res);
}
function removeClient(uid, res) {
  const set = clients.get(uid);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) { clients.delete(uid); toAll('presence', { user: uid, online: false }); adminLive.changed(); }
}
function kick(uid) { // close every open stream of a user (ban / delete)
  const set = clients.get(uid);
  if (!set) return;
  for (const r of set) r.end();
  clients.delete(uid);
  toAll('presence', { user: uid, online: false }); adminLive.changed();
}
const onlineIds = () => [...clients.keys()].filter(isOnline);
const isOnline = (uid) => clients.has(uid)&&!plus.hidden(uid);
setInterval(() => { for (const set of clients.values()) for (const r of set) r.write(': ping\n\n'); }, 25_000).unref();

/* ---------- http plumbing ---------- */
function json(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}
function readJson(req, limit = 16 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, 'Request too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        const v = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(v && typeof v === 'object' ? v : {});
      } catch { reject(new HttpError(400, 'Invalid JSON')); }
    });
    req.on('error', reject);
  });
}
function securityHeaders(res) {
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; media-src 'self' blob:; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), display-capture=(self), geolocation=()');
}
function checkOrigin(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return;
  const origin = req.headers.origin;
  if (!origin) return;
  let host;
  try { host = new URL(origin).host; } catch { host = ''; }
  if (host !== req.headers.host) throw new HttpError(403, 'Bad origin');
}

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Method not allowed');
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  if (rel === '/admin') rel = '/admin.html';
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) throw new HttpError(403, 'Forbidden');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': /\.(html|js|css)$/.test(file) ? 'no-cache' : 'public, max-age=300',
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

/* ---------- wiring ---------- */
const core = {
  HttpError, json, readJson, limited, clientIp,
  sha, cleanLine, cleanBody, likeEscape,
  startSession, endSession, parseCookies, cookieHeader,
  need, needAdmin, SESSION_MS, connected:id=>clients.has(id),
  dropDevice(uid,token){for(const res of clients.get(uid)||[])if(res.sessionKey===token){res.write('event: revoked\ndata: {}\n\n');res.end()}}, 
  sendTo, toRoom, toAll, addClient, removeClient, kick, onlineIds, isOnline, adminLive,
};
const developerApi = createDeveloperApi(core);
const api = createApi({ ...core, developerApi });
const admin = createAdmin(core);

function createServer() {
  const server = http.createServer(async (req, res) => {
    securityHeaders(res);
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/healthz') { db.prepare('SELECT 1').get(); return json(res, 200, { ok: true }); }
      if (url.pathname.startsWith('/v1/')) return await developerApi.external(req, res, url);
      if (url.pathname.startsWith('/api/')) {
        checkOrigin(req);
        if (url.pathname.startsWith('/api/admin/')) return await admin(req, res, url);
        return await api(req, res, url);
      }
      return serveStatic(req, res, url);
    } catch (e) {
      if (res.headersSent) return res.end();
      if (e instanceof HttpError) return json(res, e.status, { error: e.message });
      console.error(e);
      try{const eco=require('./ecosystem');eco.put('errors',[Date.now(),...eco.val('errors',[])].slice(0,30))}catch{}
      return json(res, 500, { error: 'Server error' });
    }
  });
  server.requestTimeout = 30 * 60_000;
  server.keepAliveTimeout = 65_000;
  return server;
}

module.exports = { createServer, core };
