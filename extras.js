'use strict';

const BACKGROUNDS = new Set(['aurora', 'dusk', 'ocean', 'sand']);
const MEDIA_ID = /^[a-f0-9]{32}$/;

function setupExtras(db) {
  const details = db.prepare('SELECT * FROM message_details WHERE message_id=?');
  const addDetails = db.prepare('INSERT INTO message_details(message_id,formatted,forwarded,poll) VALUES(?,?,?,?)');
  const editFormat = db.prepare('INSERT INTO message_details(message_id,formatted) VALUES(?,?) ON CONFLICT(message_id) DO UPDATE SET formatted=excluded.formatted');
  const media = db.prepare('SELECT id,owner,name,mime,size,staged,disk FROM media WHERE id=?');
  const assets = db.prepare('SELECT a.id,a.name,a.mime,a.size FROM message_media mm JOIN media a ON a.id=mm.media_id WHERE mm.message_id=? ORDER BY mm.position');
  const attach = db.prepare('INSERT INTO message_media(message_id,media_id,position) VALUES(?,?,?)');
  const claim = db.prepare('UPDATE media SET staged=0 WHERE id=?');
  const profile = db.prepare('SELECT avatar,cover FROM profiles WHERE user_id=?');
  const background = db.prepare('SELECT preset,media_id AS image FROM chat_backgrounds WHERE user_id=? AND room_id=?');
  const votes = db.prepare('SELECT choice,COUNT(*) AS count FROM poll_votes WHERE message_id=? GROUP BY choice');
  const voted = db.prepare('SELECT choice FROM poll_votes WHERE message_id=? AND user_id=?');
  const cast = db.prepare('INSERT INTO poll_votes(message_id,user_id,choice) VALUES(?,?,?) ON CONFLICT(message_id,user_id) DO UPDATE SET choice=excluded.choice');
  const unvote = db.prepare('DELETE FROM poll_votes WHERE message_id=? AND user_id=?');
  const clearMedia = db.prepare('DELETE FROM message_media WHERE message_id=?');
  const clearDetails = db.prepare('DELETE FROM message_details WHERE message_id=?');

  function transaction(run) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const value = run();
      db.exec('COMMIT');
      return value;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  const salt=db.prepare('SELECT k FROM poll_salt').get().k;
  const voter=(mid,uid)=>require('node:crypto').createHmac('sha256',salt).update(mid+':'+uid).digest('hex');
  function choice(mid,uid,anon){return anon?db.prepare('SELECT choice FROM anonymous_votes WHERE mid=? AND voter=?').get(mid,voter(mid,uid))?.choice:voted.get(mid,uid)?.choice}
  function anonymous(mid,uid,c){
    if(c===null)db.prepare('DELETE FROM anonymous_votes WHERE mid=? AND voter=?').run(mid,voter(mid,uid));
    else db.prepare('INSERT OR REPLACE INTO anonymous_votes VALUES(?,?,?)').run(mid,voter(mid,uid),c);
  }
  function pollView(id, poll) {
    const counts = poll.options.map(() => 0);
    for (const { choice, count } of (poll.anonymous?db.prepare('SELECT choice,count(*) count FROM anonymous_votes WHERE mid=? GROUP BY choice').all(id):votes.all(id))) counts[choice] = count;
    return { ...poll, counts };
  }

  function hydrateExtras(ids) {
    const out = new Map();
    const keys = ids.map(() => '?').join(',');
    for (const row of db.prepare(`SELECT * FROM message_details WHERE message_id IN (${keys})`).all(...ids)) {
      out.set(row.message_id, {
        formatted: Boolean(row.formatted), forwarded: row.forwarded,
        ...(row.poll ? { poll: { ...JSON.parse(row.poll), counts: [] } } : {}),
      });
    }
    const tallies = db.prepare(`SELECT message_id,choice,COUNT(*) AS count FROM poll_votes WHERE message_id IN (${keys}) GROUP BY message_id,choice`).all(...ids);
    tallies.push(...db.prepare(`SELECT mid message_id,choice,COUNT(*) count FROM anonymous_votes WHERE mid IN (${keys}) GROUP BY mid,choice`).all(...ids));
    for (const value of out.values()) {
      if (value.poll) value.poll.counts = value.poll.options.map(() => 0);
    }
    for (const { message_id, choice, count } of tallies) {
      const poll = out.get(message_id)?.poll;
      if (poll) poll.counts[choice] = count;
    }
    const files = db.prepare(`SELECT mm.message_id,a.id,a.name,a.mime,a.size FROM message_media mm JOIN media a ON a.id=mm.media_id WHERE mm.message_id IN (${keys}) ORDER BY mm.position`).all(...ids);
    for (const { message_id, ...file } of files) {
      if (!out.has(message_id)) out.set(message_id, {});
      (out.get(message_id).assets ||= []).push(file);
    }
    return out;
  }

  return {
    details, addDetails, editFormat, media, assets, attach, claim, profile, background,
    anonymous,choice,voted, cast, unvote, pollView, hydrateExtras, transaction,
    deleteDetails(id) { clearMedia.run(id); clearDetails.run(id); },
  };
}

module.exports = { setupExtras, BACKGROUNDS, MEDIA_ID };
