'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DB_FILE, db } = require('./db');
const { MEDIA_ID } = require('./extras');

const directory = process.env.MEDIA_DIR || path.join(path.dirname(path.resolve(DB_FILE)), 'media');
const finalPath = (id) => path.join(directory, id);
const tempPath = (id) => path.join(directory, id + '.part');
fs.mkdirSync(directory, { recursive: true, mode: 0o700 });

const dropOrphans = db.prepare(`DELETE FROM media WHERE created<?
  AND NOT EXISTS(SELECT 1 FROM message_media WHERE media_id=media.id)
  AND NOT EXISTS(SELECT 1 FROM bin_files WHERE bin_files.media=media.id)
  AND NOT EXISTS(SELECT 1 FROM story_files WHERE story_files.media=media.id)
  AND NOT EXISTS(SELECT 1 FROM dc_avatars WHERE dc_avatars.media=media.id)
  AND NOT EXISTS(SELECT 1 FROM profiles WHERE avatar=media.id OR cover=media.id)
  AND NOT EXISTS(SELECT 1 FROM chat_backgrounds WHERE media_id=media.id)
  RETURNING id,disk`);
const hasRecord = db.prepare('SELECT 1 FROM media WHERE id=? AND disk=1');
const day = 86_400_000;

async function sweep() {
  const cutoff = Date.now() - day;
  for (const { id, disk } of dropOrphans.all(cutoff)) {
    if (disk) {
      const stamp = new Date();
      await fs.promises.utimes(finalPath(id), stamp, stamp).catch(() => {});
    }
  }
  const entries = await fs.promises.readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const name = entry.name;
    const partial = name.endsWith('.part');
    const id = partial ? name.slice(0, -5) : name;
    if (!MEDIA_ID.test(id) || !partial && hasRecord.get(id)) continue;
    const full = partial ? tempPath(id) : finalPath(id);
    const info = await fs.promises.stat(full).catch(() => null);
    if (info?.mtimeMs < cutoff && (partial || !hasRecord.get(id))) await fs.promises.unlink(full).catch(() => {});
  }
}

function startCleanup() {
  const run = () => sweep().catch((error) => console.error('Media cleanup:', error.code || error.name));
  run();
  setInterval(run, 3600_000).unref();
}
module.exports = { directory, finalPath, tempPath, startCleanup };
