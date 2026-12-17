'use strict';
/**
 * Default data applied on every start. Only inserts what is missing, never
 * overwrites. Edit seed/channels.json to change the channels every new
 * install starts with. Every user is auto-joined to "general".
 */
const fs = require('node:fs');
const path = require('node:path');

function applyDefaults(db) {
  const channels = JSON.parse(fs.readFileSync(path.join(__dirname, 'channels.json'), 'utf8'));
  const find = db.prepare("SELECT id FROM rooms WHERE kind='channel' AND name = ?");
  const insert = db.prepare("INSERT INTO rooms(kind,name,topic,created,created_by) VALUES('channel',?,?,?,NULL)");
  for (const c of channels) {
    if (!find.get(c.name)) insert.run(c.name, String(c.topic || ''), Date.now());
  }
}

module.exports = { applyDefaults };
