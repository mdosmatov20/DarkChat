'use strict';
/** Print all users:  node scripts/list-users.js */
const { db } = require('../db');
const rows = db.prepare('SELECT id,username,display,is_admin,banned,created FROM users ORDER BY id').all();
for (const r of rows) {
  const flags = [r.is_admin ? 'admin' : '', r.banned ? 'banned' : ''].filter(Boolean).join(',');
  console.log(`${String(r.id).padStart(4)}  ${r.username.padEnd(20)} ${new Date(r.created).toISOString().slice(0, 10)}  ${flags}`);
}
console.log(`${rows.length} user(s)`);
