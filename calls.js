'use strict';

const { q, now } = require('./db');
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const KINDS = new Set(['voice', 'video', 'screen']);
const RING_MS = 45_000;
const IDLE_MS = 90_000;

function iceConfiguration() {
  const stun = process.env.STUN_URL || 'stun:stun.l.google.com:19302';
  const iceServers = stun !== 'none' ? [{ urls: stun }] : [];
  if (process.env.TURN_URL && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
    iceServers.push({
      urls: process.env.TURN_URL.split(',').map((url) => url.trim()).filter(Boolean),
      username: process.env.TURN_USERNAME,
      credential: process.env.TURN_CREDENTIAL,
    });
  }
  return iceServers;
}

function createCalls({ HttpError, json, readJson, limited, isOnline, sendTo }) {
  const calls = new Map();
  const active = new Map();

  function deliver(user, call, action, data = {}) {
    sendTo(user, 'call', { id: call.id, room: call.room, action, ...data });
  }

  function finish(call, reason) {
    calls.delete(call.id);
    active.delete(call.from);
    active.delete(call.to);
    for (const uid of [call.from, call.to]) deliver(uid, call, 'end', { reason });
  }

  setInterval(() => {
    const time = now();
    for (const call of calls.values()) {
      if (!call.toTab && call.expires <= time) finish(call, 'timeout');
      else if (call.toTab && [...call.last.values()].some((seen) => seen + IDLE_MS <= time)) finish(call, 'disconnected');
    }
  }, 5000).unref();

  async function route(req, res, user, room) {
    if (room.kind !== 'dm' || room.dm_key?.startsWith('saved:')) throw new HttpError(404, 'Call not found');
    const participants = q.roomMembers.all(room.id);
    const other = participants.find((entry) => entry.user_id !== user.id)?.user_id;
    if (!other || participants.length !== 2) throw new HttpError(404, 'Call not found');
    const body = await readJson(req, 64 * 1024);
    const { action, tab, id } = body;
    if (typeof id !== 'string' || !UUID.test(id) || typeof tab !== 'string' || !UUID.test(tab)) throw new HttpError(400, 'Invalid call request');

    if (action === 'invite') {
      if (!KINDS.has(body.kind)) throw new HttpError(400, 'Invalid call request');
      if (limited('call-invite:' + user.id, 6, 60_000)) throw new HttpError(429, 'Slow down a little');
      if (active.has(user.id) || active.has(other) || calls.has(id)) throw new HttpError(409, 'Someone is already in a call');
      if (!isOnline(other)) throw new HttpError(409, 'This contact is offline');
      const call = { id, room: room.id, from: user.id, fromTab: tab, to: other, toTab: null, expires: now() + RING_MS, last: new Map() };
      calls.set(id, call);
      active.set(user.id, id);
      active.set(other, id);
      deliver(other, call, 'invite', { kind: body.kind, name: user.display });
      return json(res, 201, { ok: true });
    }

    const call = calls.get(id);
    if (!call || call.room !== room.id) {
      if (action === 'end') return json(res, 200, { ok: true });
      throw new HttpError(404, 'Call not found');
    }
    const initiator = user.id === call.from;
    const ownTab = initiator ? call.fromTab : call.toTab;
    if (ownTab && ownTab !== tab) throw new HttpError(409, 'Call is open in another tab');
    if (action === 'accept' && !initiator && !call.toTab) {
      call.toTab = tab;
      call.last.set(user.id, now());
      call.last.set(other, now());
      deliver(other, call, 'accept', { target: call.fromTab });
      deliver(user.id, call, 'taken', { target: tab });
    } else if (action === 'end') {
      finish(call, call.toTab || initiator ? 'ended' : 'declined');
    } else if (call.toTab && action === 'signal') {
      if (limited('rtc:' + user.id, 180, 10_000)) throw new HttpError(429, 'Slow down a little');
      const signal = body.signal;
      const description = signal?.description;
      const ice = signal?.candidate;
      const target = initiator ? call.toTab : call.fromTab;
      if (description && description.type === (initiator ? 'offer' : 'answer')
          && typeof description.sdp === 'string' && description.sdp.length < 58_000) {
        deliver(other, call, 'signal', { target, description: { type: description.type, sdp: description.sdp } });
      } else if (typeof ice?.candidate === 'string' && ice.candidate.length < 2048
          && (ice.sdpMid === null || typeof ice.sdpMid === 'string' && ice.sdpMid.length <= 64)
          && (ice.sdpMLineIndex === null || Number.isInteger(ice.sdpMLineIndex))) {
        deliver(other, call, 'signal', { target, candidate: { candidate: ice.candidate, sdpMid: ice.sdpMid, sdpMLineIndex: ice.sdpMLineIndex } });
      } else throw new HttpError(400, 'Invalid call signal');
      call.last.set(user.id, now());
    } else if (call.toTab && action === 'ping') {
      call.last.set(user.id, now());
    } else {
      throw new HttpError(409, 'Call is no longer available');
    }
    return json(res, 200, { ok: true });
  }

  return { config: (res) => json(res, 200, { iceServers: iceConfiguration() }), route };
}
module.exports = { createCalls };
