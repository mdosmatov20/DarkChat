'use strict';
(() => {
  const { $, h, ico, api, toast, t, cur, openDialog, state } = window.DC;
  const modes = { voice: 'phone', video: 'video', screen: 'screen' };
  let tab;
  let current = null;

  function signal(call, action, data = {}) {
    return api('POST', `/api/rooms/${call.room}/call`, { id: call.id, tab, action, ...data });
  }

  function labeled(icon, key, onclick, cls = 'ghost inline-action') {
    return h('button', { type: 'button', class: cls, onclick }, ico(icon), h('span', {}, t(key)));
  }

  function setStatus(call, status) {
    call.status.textContent = t(status);
  }
  function hardwareNotice(call, key) {
    call.notice.textContent = t(key);
    call.notice.hidden = false;
  }
  function controls(call) {
    for (const [kind, button] of Object.entries(call.buttons)) {
      const active = Boolean(call.local[kind]);
      button.setAttribute('aria-pressed', String(active));
      button.disabled = call.pending.has(kind);
      button.querySelector('span').textContent = t(active ? 'call.stop.' + kind : 'call.start.' + kind);
    }
  }

  function createSession(data) {
    window.Eco?.call(data);
    const localVideo = h('video', { autoplay: true, playsinline: true, muted: true, hidden: true });
    localVideo.muted = true;
    const remoteVideo = h('video', { autoplay: true, playsinline: true });
    const call = {
      ...data, local: {}, pending: new Set(), senders: {}, ice: [], queue: Promise.resolve(),
      localVideo, remoteVideo, remote: new MediaStream(), pc: null, phase: data.incoming ? 'incoming' : 'ringing',
      status: h('p', { class: 'call-status', role: 'status' }),
      notice: h('p', { class: 'call-notice', role: 'status', hidden: true }),
      buttons: {},
    };
    current = call;
    remoteVideo.srcObject = call.remote;
    const play = labeled('play', 'call.play', () => remoteVideo.play().then(() => { play.hidden = true; }).catch(() => {}));
    play.hidden = true;
    call.play = play;
    call.stage = h('div', { class: 'call-stage' },
      h('div', { class: 'call-person' }, ico(modes[call.kind]), h('b', {}, call.name)),
      remoteVideo, localVideo);
    call.buttons.audio = labeled('mic', 'call.start.audio', () => toggleDevice(call, 'audio'));
    call.buttons.video = labeled('video', 'call.start.video', () => toggleDevice(call, 'video'));
    call.buttons.screen = labeled('screen', 'call.start.screen', () => toggleDevice(call, 'screen'));
    const end = labeled('phone-end', data.incoming ? 'call.decline' : 'call.end', () => finish(call, true), 'call-danger inline-action');
    call.endLabel = end.querySelector('span');
    call.accept = labeled('phone', 'call.accept', () => accept(call), 'primary inline-action');
    call.accept.hidden = !data.incoming;
    call.toolbar = h('div', { class: 'call-controls', hidden: data.incoming }, Object.values(call.buttons));
    const body = h('div', { class: 'call-body' }, call.stage, call.status, call.notice, play,
      call.toolbar, h('div', { class: 'call-controls' }, call.accept, end));
    call.dialog = openDialog(t('call.' + data.kind), body);
    call.dialog.classList.add('call-dialog');
    call.dialog.addEventListener('close', () => finish(call, true));
    setStatus(call, data.incoming ? 'call.incoming' : 'call.ringing');
    controls(call);
    return call;
  }

  async function replaceSources(call) {
    if (current !== call) return;
    const audio = call.local.audio || null;
    const video = call.local.screen || call.local.video || null;
    call.localVideo.hidden = !video;
    if (call.preview !== video) {
      call.preview = video;
      call.localVideo.srcObject = video ? new MediaStream([video]) : null;
    }
    await Promise.all([
      call.senders.audio && call.senders.audio.replaceTrack(audio),
      call.senders.video && call.senders.video.replaceTrack(video),
    ]);
  }

  async function capture(call, kind) {
    if (current !== call || call.pending.has(kind) || call.local[kind]) return;
    call.pending.add(kind);
    controls(call);
    let track;
    try {
      const devices = navigator.mediaDevices;
      const stream = kind === 'screen'
        ? await devices.getDisplayMedia({ video: true, audio: false })
        : await devices.getUserMedia({ audio: kind === 'audio', video: kind === 'video' });
      track = stream.getTracks().find((item) => item.kind === (kind === 'audio' ? 'audio' : 'video'));
      for (const item of stream.getTracks()) if (item !== track) item.stop();
      if (!track) throw new Error('Missing track');
      if (current !== call) { track.stop(); return; }
      call.local[kind] = track;
      track.addEventListener('ended', () => {
        if (call.local[kind] === track) stopTrack(call, kind);
      });
      await replaceSources(call);
    } catch {
      if (track) track.stop();
      if (call.local[kind] === track) delete call.local[kind];
      if (current === call) {
        hardwareNotice(call, 'call.unavailable.' + kind);
        await replaceSources(call).catch(() => {});
      }
    } finally {
      call.pending.delete(kind);
      if (current === call) controls(call);
    }
  }

  function stopTrack(call, kind) {
    const track = call.local[kind];
    delete call.local[kind];
    track?.stop();
    replaceSources(call).catch(() => hardwareNotice(call, 'call.unavailable.' + kind));
    controls(call);
  }
  function toggleDevice(call, kind) {
    if (call.local[kind]) stopTrack(call, kind);
    else capture(call, kind);
  }
  function defaultDevices(call, incoming = false) {
    if (call.kind === 'screen') {
      if (!incoming) capture(call, 'screen');
      return;
    }
    capture(call, 'audio');
    if (call.kind === 'video') capture(call, 'video');
  }

  async function start(room, kind) {
    if (current) return;
    if (typeof RTCPeerConnection !== 'function' || !crypto.randomUUID || !window.isSecureContext) {
      toast(t('call.secure'));
      return;
    }
    tab ||= crypto.randomUUID();
    const call = createSession({ id: crypto.randomUUID(), room: room.id, name: room.name, kind, incoming: false });
    defaultDevices(call);
    try {
      await signal(call, 'invite', { kind });
      if (current !== call) signal(call, 'end').catch(() => {});
    } catch (error) {
      if (current === call) { toast(error.message); finish(call, false); }
    }
  }

  async function accept(call) {
    if (current !== call || call.phase !== 'incoming') return;
    call.phase = 'connecting';
    call.accept.hidden = true;
    call.toolbar.hidden = false;
    call.endLabel.textContent = t('call.end');
    setStatus(call, 'call.connecting');
    defaultDevices(call, true);
    try {
      await signal(call, 'accept');
      if (current === call) startHeartbeat(call);
    } catch (error) {
      if (current === call) { toast(error.message); finish(call, false); }
    }
  }

  function startHeartbeat(call) {
    call.connectTimer ||= setTimeout(() => {
      if (current === call && call.phase !== 'connected') {
        toast(t('call.failed'));
        finish(call, true);
      }
    }, 25_000);
    call.heartbeat ||= setInterval(() => {
      signal(call, 'ping').catch(() => hardwareNotice(call, 'call.reconnect'));
    }, 20_000);
  }

  async function connection(call) {
    if (call.pc) return call.pc;
    const config = await api('GET', '/api/calls/config');
    if (current !== call) return null;
    const pc = call.pc = new RTCPeerConnection(config);
    pc.onicecandidate = ({ candidate }) => {
      if (candidate && current === call) signal(call, 'signal', { signal: { candidate: candidate.toJSON() } }).catch(() => {});
    };
    pc.ontrack = ({ track }) => {
      call.remote.addTrack(track);
      const show = () => {
        const visible = call.remote.getVideoTracks().some((item) => !item.muted && item.readyState === 'live');
        call.stage.classList.toggle('has-remote-video', visible);
      };
      track.addEventListener('unmute', () => {
        show();
        call.remoteVideo.play().then(() => { call.play.hidden = true; }).catch(() => { call.play.hidden = false; });
      });
      track.addEventListener('mute', show);
      track.addEventListener('ended', show);
      show();
    };
    pc.onconnectionstatechange = () => {
      if (current !== call) return;
      clearTimeout(call.reconnectTimer);
      if (pc.connectionState === 'connected') {
        clearTimeout(call.connectTimer);
        call.phase = 'connected';
        setStatus(call, 'call.connected');
      } else if (pc.connectionState === 'disconnected') {
        setStatus(call, 'call.reconnect');
        call.reconnectTimer = setTimeout(() => {
          if (current === call) { toast(t('call.failed')); finish(call, true); }
        }, 15_000);
      } else if (pc.connectionState === 'failed') {
        toast(t('call.failed'));
        finish(call, true);
      }
    };
    return pc;
  }

  async function negotiation(call, data) {
    const pc = await connection(call);
    if (!pc) return;
    if (data.action === 'accept') {
      call.phase = 'connecting';
      setStatus(call, 'call.connecting');
      startHeartbeat(call);
      for (const kind of ['audio', 'video']) call.senders[kind] = pc.addTransceiver(kind, { direction: 'sendrecv' }).sender;
      await replaceSources(call);
      await pc.setLocalDescription(await pc.createOffer());
      await signal(call, 'signal', { signal: { description: pc.localDescription.toJSON() } });
    } else if (data.description) {
      await pc.setRemoteDescription(data.description);
      if (data.description.type === 'offer') {
        for (const transceiver of pc.getTransceivers()) {
          transceiver.direction = 'sendrecv';
          call.senders[transceiver.receiver.track.kind] = transceiver.sender;
        }
        await replaceSources(call);
        await pc.setLocalDescription(await pc.createAnswer());
        await signal(call, 'signal', { signal: { description: pc.localDescription.toJSON() } });
      }
      for (const candidate of call.ice.splice(0)) await pc.addIceCandidate(candidate).catch(() => {});
    } else if (data.candidate) {
      if (pc.remoteDescription) await pc.addIceCandidate(data.candidate).catch(() => {});
      else call.ice.push(data.candidate);
    }
  }

  function receive(data) {
    if (!state.me) return;
    if (data.action === 'invite') {
      if (current || !Object.hasOwn(modes, data.kind) || !crypto.randomUUID || typeof RTCPeerConnection !== 'function') return;
      tab ||= crypto.randomUUID();
      createSession({ id: data.id, room: data.room, name: data.name, kind: data.kind, incoming: true });
      return;
    }
    const call = current;
    if (call?.id !== data.id) return;
    if (data.action === 'end') {
      finish(call, false);
      if (data.reason !== 'ended') toast(t('call.reason.' + data.reason));
    } else if (data.action === 'taken') {
      if (data.target !== tab) finish(call, false);
    } else if (data.target === tab) {
      call.queue = call.queue.then(() => {
        if (current === call) return negotiation(call, data);
      }).catch(() => {
        if (current === call) { toast(t('call.failed')); finish(call, true); }
      });
    }
  }

  function finish(call, notify) {
    if (current !== call) return;
    current = null;
    clearInterval(call.heartbeat);
    clearTimeout(call.connectTimer);
    clearTimeout(call.reconnectTimer);
    call.pc?.close();
    for (const track of Object.values(call.local)) track.stop();
    call.localVideo.srcObject = null;
    call.remoteVideo.srcObject = null;
    if (call.dialog.open) call.dialog.close();
    if (notify) signal(call, 'end').catch(() => {});
  }

  $('#callBtn').addEventListener('click', () => {
    const room = cur();
    if (!room?.other || current) return;
    const choices = h('div', { class: 'call-mode-list' });
    const dialog = openDialog(t('call.actions'), choices);
    for (const [kind, icon] of Object.entries(modes)) {
      choices.append(labeled(icon, 'call.' + kind, () => { dialog.close(); start(room, kind); }));
    }
  });
  window.DarkCalls = { start,receive, hangup() { if (current) finish(current, true); } };
  document.addEventListener('dc:signout', () => { if (current) finish(current, false); });
  window.addEventListener('pagehide', () => {
    if (!current) return;
    const call = current;
    const payload = new Blob([JSON.stringify({ id: call.id, tab, action: 'end' })], { type: 'application/json' });
    navigator.sendBeacon?.(`/api/rooms/${call.room}/call`, payload);
    finish(call, false);
  });
})();
