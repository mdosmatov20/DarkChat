'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { db, DB_FILE } = require('../db');
const { finalPath } = require('../media-files');

const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
const out = path.resolve(process.argv[2] || path.join(path.dirname(DB_FILE), 'backups', `darkchat-${stamp}.db`));
const companion = out + '.files';
fs.mkdirSync(path.dirname(out), { recursive: true, mode: 0o700 });
if (fs.existsSync(out) || fs.existsSync(companion)) {
  console.error('Choose a new backup filename.');
  process.exit(1);
}
fs.mkdirSync(companion, { mode: 0o700 });
try {
  db.exec(`VACUUM INTO '${out.replace(/'/g, "''")}'`);
  const snapshot = new DatabaseSync(out);
  try {
    snapshot.exec('DELETE FROM media WHERE staged=1');
    const folder = path.join(companion, 'media');
    fs.mkdirSync(folder, { mode: 0o700 });
    for (const { id } of snapshot.prepare('SELECT id FROM media WHERE disk=1').iterate()) {
      fs.copyFileSync(finalPath(id), path.join(folder, id), fs.constants.COPYFILE_EXCL);
    }
  } finally { snapshot.close(); }
  const aiKey=path.join(path.dirname(path.resolve(DB_FILE)),'ai-secret');
  if(fs.existsSync(aiKey))fs.copyFileSync(aiKey,path.join(companion,'ai-secret'),fs.constants.COPYFILE_EXCL);
  const secret = path.join(path.dirname(path.resolve(DB_FILE)), 'darkai-config.key');
  if (!process.env.AI_CONFIG_SECRET && fs.existsSync(secret)) {
    fs.copyFileSync(secret, path.join(companion, 'darkai-config.key'), fs.constants.COPYFILE_EXCL);
  }
  console.log(`Backup written to ${out} and ${companion}`);
} catch (error) {
  console.error('Backup incomplete:', error.message);
  process.exitCode = 1;
}
