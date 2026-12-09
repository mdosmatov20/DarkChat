'use strict';
/**
 * Reset (or create) the admin login:
 *   node scripts/reset-admin-password.js [username] [new-password]
 * Without a password a random one is generated and written to admin-password.txt.
 * Existing sessions of that user are signed out.
 */
const crypto = require('node:crypto');
const { db, q, now, generalId, hashPassword } = require('../db');
const { resetPassword, writePasswordFile, PASSWORD_FILE } = require('../admin');

(async () => {
  const username = process.argv[2] || 'admin';
  const given = process.argv[3];
  const password = given || crypto.randomBytes(14).toString('base64url');
  if (password.length < 8) { console.error('Password must be at least 8 characters.'); process.exit(1); }

  if (!q.userByName.get(username)) {
    const id = Number(q.insUser.run(username, 'Admin', await hashPassword(password), now()).lastInsertRowid);
    q.addMember.run(generalId(), id, 0);
    console.log(`Created user "${username}".`);
  } else {
    await resetPassword(username, password);
  }
  db.prepare('UPDATE users SET is_admin = 1, banned = 0 WHERE username = ?').run(username);

  if (given) console.log(`Password for "${username}" updated.`);
  else { writePasswordFile(username, password); console.log(`New password for "${username}": ${password}\n(saved to ${PASSWORD_FILE})`); }
})();
