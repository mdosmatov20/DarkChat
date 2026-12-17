'use strict';

const fs = require('node:fs');
const { pipeline } = require('node:stream/promises');
const { finalPath, tempPath, startCleanup } = require('./media-files');
const { randomBytes } = require('node:crypto');
const { db, extras, now } = require('./db');
const { MEDIA_ID } = require('./extras');

const MAX_FILE = 1024 ** 3;
const MAX_IMAGE = 5 * 1024 * 1024;
const configuredQuota = Number(process.env.MEDIA_USER_QUOTA_BYTES);
const quota = Number.isSafeInteger(configuredQuota) && configuredQuota >= MAX_FILE ? configuredQuota : 5 * MAX_FILE;
const insert = db.prepare('INSERT INTO media(id,owner,name,mime,size,created,data,disk) VALUES(?,?,?,?,?,?,?,1)');
const usage = db.prepare('SELECT COALESCE(SUM(size),0) AS bytes FROM media WHERE owner=?');
const staged = db.prepare('SELECT COUNT(*) AS total FROM media WHERE owner=? AND staged=1 AND created>?');
const read = db.prepare('SELECT substr(data,?,?) AS bytes FROM media WHERE id=?');
const remove = db.prepare('DELETE FROM media WHERE id=? AND owner=? AND staged=1 RETURNING disk');
const access = db.prepare(`SELECT 1 FROM profiles WHERE avatar=? OR cover=?
  UNION ALL SELECT 1 FROM chat_backgrounds WHERE media_id=? AND user_id=?
  UNION ALL SELECT 1 FROM message_media mm JOIN messages m ON m.id=mm.message_id
  JOIN members mem ON mem.room_id=m.room_id
  WHERE mm.media_id=? AND mem.user_id=? AND m.deleted=0 LIMIT 1`);

function sniff(bytes) {
  if(bytes.toString('ascii',0,3)==='ID3'||bytes[0]===255&&(bytes[1]&254)===250)return 'audio/mpeg';
  if(bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WAVE')return 'audio/wav';
  if(bytes.toString('ascii',0,4)==='OggS'&&!bytes.includes('theora'))return 'audio/ogg';
  if(bytes.toString('ascii',8,12)==='M4A ')return 'audio/mp4';
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
  if (bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'image/jpeg';
  if (/^GIF8[79]a$/.test(bytes.toString('ascii', 0, 6))) return 'image/gif';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (bytes.length >= 16 && bytes.toString('ascii', 4, 8) === 'ftyp') {
    const brands = bytes.toString('ascii', 8, Math.min(bytes.readUInt32BE(0), 64));
    if (!/avif|heic|heix|mif1/.test(brands) && /isom|iso[2-9]|mp4[12]|avc1|M4V |qt  /.test(brands)) {
      return brands.startsWith('qt  ') ? 'video/quicktime' : 'video/mp4';
    }
  }
  if (bytes.subarray(0, 4).equals(Buffer.from('1a45dfa3', 'hex')) && bytes.subarray(4, 100).includes('webm')) return 'video/webm';
  if (bytes.toString('ascii', 0, 4) === 'OggS' && bytes.subarray(0, 256).includes('theora')) return 'video/ogg';
  return 'application/octet-stream';
}

async function saveBody(req, filename, limit, HttpError) {
  if (Number(req.headers['content-length']) > limit) {
    req.resume();
    throw new HttpError(413, 'File is too large');
  }
  const file = await fs.promises.open(filename, 'wx', 0o600);
  const header = Buffer.alloc(256);
  let size = 0;
  try {
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      if (size + chunk.length > limit) throw new HttpError(413, 'File is too large');
      if (size < header.length) chunk.copy(header, size, 0, Math.min(chunk.length, header.length - size));
      size += chunk.length;
      await file.writeFile(chunk);
    }
  } catch (error) {
    if (req.aborted || error.code === 'ECONNRESET') throw new HttpError(400, 'Upload interrupted');
    req.resume();
    throw error;
  } finally { await file.close(); }
  return { size, header: header.subarray(0, Math.min(size, header.length)) };
}

function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return Number.isSafeInteger(start) && start >= 0 && start <= end && start < size ? { start, end } : null;
}

function createMedia(core) {
  const { HttpError, json, limited, cleanLine, need } = core;
  const uploading = new Set();
  startCleanup();

  return async function route(req, res, url, user) {
    const id = url.pathname.split('/')[3];
    if (!id && req.method === 'POST') {
      if (uploading.size >= 8 || uploading.has(user.id) || limited('upload:' + user.id, 20, 60_000)
          || staged.get(user.id, now() - 3600_000).total >= 12) throw new HttpError(429, 'Too many uploads');
      uploading.add(user.id);
      const key = randomBytes(16).toString('hex');
      let committed = false;
      try {
        const imageOnly = url.searchParams.get('kind') === 'image';
        const available = quota - usage.get(user.id).bytes;
        if (available <= 0 || Number(req.headers['content-length']) > available) {
          req.resume();
          throw new HttpError(413, 'Storage limit reached');
        }
        const { size, header } = await saveBody(req, tempPath(key), Math.min(available, imageOnly ? MAX_IMAGE : MAX_FILE), HttpError);
        if (!size) throw new HttpError(400, 'File is empty');
        const mime = sniff(header);
        if (imageOnly && !mime.startsWith('image/')) throw new HttpError(415, 'Unsupported image format');
        const name = cleanLine(url.searchParams.get('name'), 160).replace(/[\\/]/g, '_').toWellFormed() || 'file';
        if (need(req).id !== user.id) throw new HttpError(403, 'Forbidden');
        await fs.promises.rename(tempPath(key), finalPath(key));
        const type=name.startsWith('voice-')&&mime==='video/webm'?'audio/webm':name.startsWith('voice-')&&mime==='video/mp4'?'audio/mp4':mime;
        insert.run(key, user.id, name, type, size, now(), Buffer.alloc(0));
        committed = true;
        return json(res, 201, { id: key, name, mime, size });
      } finally {
        uploading.delete(user.id);
        if (!committed) await Promise.allSettled([fs.promises.unlink(tempPath(key)), fs.promises.unlink(finalPath(key))]);
      }
    }
    if (!MEDIA_ID.test(id || '')) throw new HttpError(404, 'File not found');
    if (req.method === 'DELETE') {
      const removed = remove.get(id, user.id);
      if (removed?.disk) await fs.promises.unlink(finalPath(id)).catch(() => {});
      return json(res, 200, { ok: true });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Method not allowed');
    const file = extras.media.get(id);
    const story=db.prepare(`SELECT 1 FROM story_files f JOIN stories s ON f.sid=s.id WHERE f.media=? AND s.created>? AND (s.uid=? OR EXISTS(SELECT 1 FROM members a JOIN members b ON a.room_id=b.room_id JOIN rooms r ON a.room_id=r.id WHERE r.kind='dm' AND a.user_id=? AND b.user_id=s.uid))`).get(id,Date.now()-86400000,user.id,user.id);
    if (!file || !(file.staged && file.owner === user.id) && !story && !db.prepare('SELECT 1 FROM dc_avatars WHERE media=? AND uid=?').get(id,user.id) && !access.get(id, id, id, user.id, id, user.id)) {
      throw new HttpError(404, 'File not found');
    }
    const download = url.searchParams.has('download') || file.mime === 'application/octet-stream';
    const headers = {
      'Content-Type': download ? 'application/octet-stream' : file.mime,
      'Content-Disposition': (download ? 'attachment' : 'inline') + "; filename*=UTF-8''" + encodeURIComponent(file.name).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16)),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, no-store',
      'Cross-Origin-Resource-Policy': 'same-origin',
    };
    const range = req.headers.range ? byteRange(req.headers.range, file.size) : { start: 0, end: file.size - 1 };
    if (!range) {
      res.writeHead(416, { ...headers, 'Content-Range': `bytes */${file.size}` });
      return res.end();
    }
    const length = range.end - range.start + 1;
    if (req.headers.range) headers['Content-Range'] = `bytes ${range.start}-${range.end}/${file.size}`;
    let fileHandle;
    if (file.disk) {
      try { fileHandle = await fs.promises.open(finalPath(id), 'r'); }
      catch (error) {
        if (error.code === 'ENOENT') throw new HttpError(404, 'File not found');
        throw error;
      }
    }
    res.writeHead(req.headers.range ? 206 : 200, { ...headers, 'Content-Length': length });
    if (req.method === 'HEAD') {
      if (fileHandle) await fileHandle.close();
      return res.end();
    }
    if (!fileHandle) return res.end(read.get(range.start + 1, length, id).bytes);
    await pipeline(fileHandle.createReadStream(range), res).catch((error) => {
      if (error.code !== 'ERR_STREAM_PREMATURE_CLOSE') throw error;
    });
  };
}

module.exports = { createMedia };
