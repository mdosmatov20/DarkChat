'use strict';

const { db, q, extras, now, messageView } = require('./db');
const { BACKGROUNDS, MEDIA_ID } = require('./extras');
const { recordNotifications } = require('./notifications');

function createMessageActions(core) {
  const { HttpError, cleanBody, cleanLine, sendTo, toRoom, adminLive } = core;
  const setProfile = db.prepare('INSERT INTO profiles(user_id,avatar,cover) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET avatar=excluded.avatar,cover=excluded.cover');
  const setBackground = db.prepare('INSERT INTO chat_backgrounds(user_id,room_id,preset,media_id) VALUES(?,?,?,?) ON CONFLICT(user_id,room_id) DO UPDATE SET preset=excluded.preset,media_id=excluded.media_id');

  function stagedAsset(id, user, imageOnly = false) {
    const file = typeof id === 'string' && MEDIA_ID.test(id) && extras.media.get(id);
    if (!file || file.owner !== user || !file.staged
        || imageOnly && (!file.mime.startsWith('image/') || file.size > 5 * 1024 * 1024)) {
      throw new HttpError(400, 'Invalid attachment');
    }
    return file.id;
  }

  function profile(user, body) {
    const current = extras.profile.get(user.id);
    const display = Object.hasOwn(body, 'display') ? cleanLine(body.display, 30) : user.display;
    if (!display) throw new HttpError(400, 'Name cannot be empty');
    extras.transaction(() => {
      const resolve = (key) => {
        if (!Object.hasOwn(body, key)) return current?.[key] ?? null;
        if (body[key] === null) return null;
        const id = stagedAsset(body[key], user.id, true);
        extras.claim.run(id);
        return id;
      };
      const avatar = resolve('avatar');
      const cover = resolve('cover');
      q.setDisplay.run(display, user.id);
      setProfile.run(user.id, avatar, cover);
      if(avatar!==current?.avatar&&require('./suite').access('gallery',user.id)){
        for(const media of [current?.avatar,avatar])if(media)db.prepare('INSERT OR REPLACE INTO dc_avatars VALUES(?,?,?)').run(user.id,media,Date.now()+Number(media===avatar));
        db.prepare('DELETE FROM dc_avatars WHERE uid=? AND media NOT IN (SELECT media FROM dc_avatars WHERE uid=? ORDER BY stamp DESC LIMIT 20)').run(user.id,user.id);
      }
    });
    return q.userById.get(user.id);
  }

  function background(user, room, body) {

    const preset = body.preset || '';
    if (preset && !BACKGROUNDS.has(preset)) throw new HttpError(400, 'Invalid background');
    extras.transaction(() => {
      const image = body.image ? stagedAsset(body.image, user.id, true) : null;
      if (image) extras.claim.run(image);
      if (!image && !preset) db.prepare('DELETE FROM chat_backgrounds WHERE user_id=? AND room_id=?').run(user.id, room.id);
      else setBackground.run(user.id, room.id, image ? '' : preset, image);
    });
    return extras.background.get(user.id, room.id) || null;
  }

  function validatePoll(poll) {
    if (!poll || typeof poll.question !== 'string' || !Array.isArray(poll.options)
      || poll.options.length < 2 || poll.options.length > 8
      || poll.options.some((value) => typeof value !== 'string' || value.length > 80)
      || poll.question.length > 180) throw new HttpError(400, 'Invalid poll');
    const question = cleanLine(poll.question, 180);
    const options = poll.options.map((option) => cleanLine(option, 80));
    if (!question || options.some((option) => !option)
      || new Set(options.map((o) => o.toLowerCase())).size !== options.length) throw new HttpError(400, 'Invalid poll');
    return JSON.stringify({ question, options,anonymous:poll.anonymous===true });
  }

  function create(user, room, body, maxBody,jobId) {
    if(require('./ecosystem').muted(user.id)||require('./ecosystem').banned(user.id))throw new HttpError(403,'Vaqtincha cheklangan');
    if(require('./hub').locked(room,user.id))throw new HttpError(403,'Blocked');
    const { message, notifications } = extras.transaction(() => {
      if(jobId&&!require('./db').db.prepare('DELETE FROM queue_text WHERE id=? AND uid=? AND room=?').run(jobId,user.id,room.id).changes)throw new Error('Queue changed');
      let text = typeof body.body === 'string' ? cleanBody(body.body) : '';
      let formatted = body.formatted === true;
      let files = [];
      let poll = null;
      let forwarded = null;
      let reply = null;
      if (Object.hasOwn(body, 'forward')) {
        const source = q.msgById.get(Number(body.forward));
        if (!source || source.deleted || !q.member.get(source.room_id, user.id)) throw new HttpError(404, 'Message not found');
        const detail = extras.details.get(source.id);
        text = source.body;
        formatted = Boolean(detail?.formatted);
        poll = detail?.poll ?? null;
        files = extras.assets.all(source.id).map((file) => file.id);
        forwarded = detail?.forwarded || q.userById.get(source.user_id)?.display || null;
      } else {
        if (Object.hasOwn(body, 'assets')) {
          if (!Array.isArray(body.assets) || body.assets.length > 4 || new Set(body.assets).size !== body.assets.length) throw new HttpError(400, 'Invalid attachment');
          files = body.assets.map((file) => stagedAsset(file, user.id));
        }
        if (Object.hasOwn(body, 'poll')) {
          if (files.length) throw new HttpError(400, 'Invalid poll');
          poll = validatePoll(body.poll);
          text = JSON.parse(poll).question;
          formatted = false;
        }
        if (body.replyTo) {
          const original = q.msgById.get(Number(body.replyTo));
          if (original && original.room_id === room.id) reply = original.id;
        }
      }
      if (!text && !files.length) throw new HttpError(400, 'Message is empty');
      if(!jobId&&text&&!files.length&&!forwarded&&db.prepare('SELECT count(*) n FROM messages WHERE room_id=? AND user_id=? AND created>? AND body=? AND deleted=0').get(room.id,user.id,now()-30000,text).n>=2) throw new HttpError(429,'Duplicate message');
      if (text.length > maxBody) throw new HttpError(400, `Message is too long (max ${maxBody})`);
      const id = Number(q.insMsg.run(room.id, user.id, text, reply, now()).lastInsertRowid);
      if (formatted || forwarded || poll) extras.addDetails.run(id, Number(formatted), forwarded, poll);
      files.forEach((file, index) => {
        extras.attach.run(id, file, index);
        extras.claim.run(file);
      });
      q.setRead.run(id, room.id, user.id);
      const message = messageView(id);
      message.silent=body.silent===true;
      return { message, notifications: message.silent?[]:recordNotifications(room, message) };
    });
    toRoom(room.id, 'message', message);
    for (const { user, ...notification } of notifications) sendTo(user, 'notification', notification);
    adminLive.changed();
    return message;
  }

  function vote(user, message, choice) {
    const result = extras.transaction(() => {
      const detail = extras.details.get(message.id);
      if (!detail?.poll) throw new HttpError(404, 'Poll not found');
      const poll = JSON.parse(detail.poll);
      if(poll.anonymous){
        if(choice!==null&&(!Number.isInteger(choice)||choice<0||choice>=poll.options.length))throw new HttpError(400,'Invalid poll option');
        extras.anonymous(message.id,user.id,choice);
      }else if (choice === null) extras.unvote.run(message.id, user.id);
      else {
        if (!Number.isInteger(choice) || choice < 0 || choice >= poll.options.length) throw new HttpError(400, 'Invalid poll option');
        extras.cast.run(message.id, user.id, choice);
      }
      return { id: message.id, room: message.room_id, counts: extras.pollView(message.id, poll).counts };
    });
    toRoom(message.room_id, 'poll', result, user.id);
    const own = { ...result, choice };
    sendTo(user.id, 'poll', own);
    return own;
  }

  return { profile, background, create, vote };
}
module.exports = { createMessageActions };
