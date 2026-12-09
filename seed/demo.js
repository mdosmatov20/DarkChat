'use strict';
/**
 * Optional demo content for local testing:  npm run seed:demo
 * Creates users alice / bob / carol (password "demo-password") and a few
 * messages. Safe to run twice. Never run this against production.
 */
const { db, q, now, hashPassword, generalId } = require('../db');

(async () => {
  const pass = await hashPassword('demo-password');
  const users = [['alice', 'Alice'], ['bob', 'Bob'], ['carol', 'Carol']];
  const ids = [];
  for (const [username, display] of users) {
    let row = q.userByName.get(username);
    if (!row) {
      const id = Number(q.insUser.run(username, display, pass, now()).lastInsertRowid);
      q.addMember.run(generalId(), id, 0);
      row = { id };
    }
    ids.push(row.id);
  }
  const lines = [
    [0, 'Hey everyone, welcome to DarkChat!'],
    [1, 'Looks great. Dark mode by default, nice.'],
    [2, 'Can confirm: reactions and replies work too.'],
  ];
  const have = db.prepare('SELECT COUNT(*) AS n FROM messages WHERE room_id = ?').get(generalId()).n;
  if (have === 0) for (const [i, body] of lines) q.insMsg.run(generalId(), ids[i], body, null, now());
  console.log('Demo users: alice, bob, carol  (password: demo-password)');
})();
