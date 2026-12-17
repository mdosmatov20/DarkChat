'use strict';
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const { t, tp } = I18N;
  const state = {
    me: null,
    rooms: new Map(),
    cur: null,
    msgs: new Map(),
    more: new Map(),
    online: new Set(),
    emojis: [],
    typing: new Map(),
    reply: null,
    editing: null,
    editDraft: null,
    drafts: new Map(),
    picker: null,
    actionMessage: null,
    es: null,
    loadingOlder: false,
    newBelow: 0,
  };

  /* ---------- helpers ---------- */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else if (v !== false && v != null) el.setAttribute(k, v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }
  const SVGNS = 'http://www.w3.org/2000/svg';
  function ico(name, cls) {
    const s = document.createElementNS(SVGNS, 'svg');
    s.setAttribute('class', 'ico' + (cls ? ' ' + cls : ''));
    s.setAttribute('aria-hidden', 'true');
    const u = document.createElementNS(SVGNS, 'use');
    u.setAttribute('href', '/icons.svg#i-' + name);
    s.append(u);
    return s;
  }
  async function api(method, url, body) {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
    let data = null;
    try { data = await res.json(); } catch { /* empty body */ }
    if (!res.ok) {
      if (res.status === 401 && state.me) signedOut();
      throw new Error(I18N.err((data && data.error) || 'Request failed'));
    }
    return data;
  }
  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function restart(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  function toast(msg) {
    const t = h('div', { class: 'toast' }, msg);
    $('#toasts').append(t);
    setTimeout(() => {
      t.classList.add('out');
      t.addEventListener('animationend', () => t.remove(), { once: true });
      setTimeout(() => t.remove(), 600); // fallback when animations are off
    }, 3500);
  }
  let tf, df;
  function mkFmt() {
    tf = new Intl.DateTimeFormat(I18N.locale, { hour: '2-digit', minute: '2-digit' });
    df = new Intl.DateTimeFormat(I18N.locale, { weekday: 'long', month: 'short', day: 'numeric' });
  }
  mkFmt();
  function dayLabel(ts) {
    const d = new Date(ts), today = new Date(), y = new Date();
    y.setDate(today.getDate() - 1);
    if (d.toDateString() === today.toDateString()) return t('today');
    if (d.toDateString() === y.toDateString()) return t('yesterday');
    return df.format(d);
  }
  const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
  let skinTimer;
  function applyStyle(u){
    clearTimeout(skinTimer);
    const remaining=(u.premiumUntil??u.premium_until)-Date.now();
    document.documentElement.dataset.skin=remaining>0?u.skin||'':'';
    if(remaining>0&&u.skin)skinTimer=setTimeout(()=>applyStyle(u),Math.min(remaining+50,2e9));
  }
  window.addEventListener('perks',({detail})=>{
    if(!state.me)return;
    Object.assign(state.me,{skin:detail.skin,frame:detail.frame,premium_until:detail.premiumUntil});
    applyStyle(state.me);
    $('#meAvatarSlot').replaceChildren(avatar(state.me,true));
  });
  function avatar(u, small, previewURL) {
    let n = 7;
    for (const c of String(u.username)) n = (n * 31 + c.charCodeAt(0)) >>> 0;
    const el = h('span', { class: 'avatar' + (small ? ' sm' : '') }, (u.display || u.username).slice(0, 1).toUpperCase());
    el.style.setProperty('--hue', String(n % 360));
    const effect=state.studio?.people.find(x=>x.id===u.id)?.effect;
    if(effect)el.dataset.effect=effect;
    if(u.decoration?.motion)el.dataset.motion=u.decoration.motion;
    if(u.verified)el.append(h('span',{class:'blue-tick',title:'Verified'},'✓'));
    if(u.frame) el.dataset.frame=u.frame;
    if (u.avatar || previewURL) {
      const initial = el.firstChild;
      const photo = new Image();
      photo.alt = '';
      photo.decoding = 'async';
      photo.hidden = true;
      photo.onload = () => {
        initial?.remove();
        el.classList.add('photo-loaded');
        photo.hidden = false;
      };
      photo.onerror = () => {
        photo.remove();
        el.classList.remove('photo-loaded');
        if (initial && !initial.parentNode) el.prepend(initial);
      };
      el.prepend(photo);
      photo.src = previewURL || '/api/media/' + encodeURIComponent(u.avatar);
    }
    return el;
  }
  function linkify(text) {
    const out = [];
    const re = /https?:\/\/[^\s<>"']+/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      let url = m[0];
      const trail = url.match(/[.,;:!?)\]]+$/);
      if (trail) url = url.slice(0, -trail[0].length);
      out.push(text.slice(last, m.index));
      out.push(h('a', { href: url, target: '_blank', rel: 'noopener noreferrer nofollow' }, url));
      last = m.index + url.length;
      re.lastIndex = last;
    }
    out.push(text.slice(last));
    return out;
  }
  const visible = () => !document.hidden && document.hasFocus();
  const cur = () => state.rooms.get(state.cur);
  const roomTitle = (r) => r.kind === 'saved' ? t('saved') : r.kind === 'dm' ? r.name : '# ' + r.name;
  const features = () => window.ChatFeatures;
  function debounce(fn, ms) {
    let timer;
    return (...a) => { clearTimeout(timer); timer = setTimeout(() => fn(...a), ms); };
  }
  // shared with ai.js
  window.DC = { renderSidebar,startReply,$, h, ico, api, toast, state, cur, t, restart, reduceMotion, linkify, openDialog, openRoom, jumpTo, addMessage, avatar, roomTitle };

  /* ---------- theme ---------- */
  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('dc-theme', t); } catch { /* private mode */ }
  }
  (function initTheme() {
    let t = null;
    try { t = localStorage.getItem('dc-theme'); } catch { /* ignore */ }
    if (!t) t = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    applyTheme(t);
  })();

  /* ---------- auth ---------- */
  let mode = 'login';
  function setMode(m) {
    mode = m; $('#qrStart').hidden=m!=='login'; $('#factorRow').hidden=m!=='login';
    $('#tabLogin').classList.toggle('active', m === 'login');
    $('#tabRegister').classList.toggle('active', m === 'register');
    $('#rowDisplay').hidden = m !== 'register';
    $('#authBtn').textContent = m === 'login' ? t('tab.login') : t('tab.register');
    $('#authSub').textContent = m === 'login' ? t('sub.login') : t('sub.register');
    document.querySelector('.tabs').dataset.mode = m;
    $('#fPass').minLength = m==='login'?1:8; $('#fPass').autocomplete = m === 'login' ? 'current-password' : 'new-password';
    $('#authErr').textContent = '';
  }
  function showAuth() {
    $('#app').hidden = true;
    $('#auth').hidden = false;
    $('#fPass').value = '';
    $('#fUser').focus();
  }
  $('#tabLogin').addEventListener('click', () => setMode('login'));
  $('#tabRegister').addEventListener('click', () => setMode('register'));
  $('#authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#authBtn');
    btn.disabled = true;
    $('#authErr').textContent = '';
    try {
      const body = { username: $('#fUser').value.trim(), password: $('#fPass').value,code:$('#otp').value.trim() };
      if (mode === 'register') body.display = $('#fDisplay').value;
      const data = await api('POST', mode === 'login' ? '/api/login' : '/api/register', body);
      $('#otp').value='';enterApp(data);if(data.recovered)alert(I18N.pick('Recovery complete. Set up 2FA again in Settings.','Настройте 2FA заново в настройках.','Hisob tiklandi. Sozlamalarda 2FA ni qayta yoqing.'));
      if (mode === 'register') { window.Fx && Fx.confetti(); toast(t('welcome')); }
    } catch (err) {
      $('#authErr').textContent = err.message;
    } finally { btn.disabled = false; }
  });
  function signedOut() {
    if (!state.me) return;
    document.dispatchEvent(new Event('dc:signout'));
    if (state.es) state.es.close();
    state.es = null;
    filter='all'; state.me = null;delete document.documentElement.dataset.skin;document.querySelector('.wallet')?.close();
    state.rooms.clear(); state.msgs.clear(); state.more.clear(); state.cur = null;
    delete $('#list').dataset.room;
    $('#list').replaceChildren();
    state.typing.clear();
    state.drafts.clear();
    state.editDraft = null;
    input.value = '';
    autosize();
    searchBox.value = '';
    $('#results').hidden = true;
    $('#rooms').hidden = false;
    features()?.reset();
    document.title = 'DarkChat';
    state.newBelow = 0;
    showAuth();
  }

  /* ---------- app entry ---------- */
  function setData(data) {
    state.me = data.user;window.Eco?.init();window.Suite?.init(true);state.me.decoration=data.decoration;window.Hub?.apply(data.decoration);
    state.locks=new Set(data.locks||[]);
    state.habits=data.habits;state.studio=data.studio;
    for(const p of data.studio.prefs)if(p.draft)state.drafts.set(p.room,p.draft);
    window.applyCustomTheme?.();

    applyStyle(state.me);
    state.rooms = new Map(data.rooms.map((r) => [r.id, r]));
    state.online = new Set(data.online);
    state.emojis = data.reactions || [];
  }
  function enterApp(data) {
    setData(data);
    window.Studio?.remind();window.Ultra?.entry();
    $('#auth').hidden = true;
    $('#app').hidden = false;
    $('#adminLink').hidden = !state.me.is_admin;
    $('#meName').textContent = state.me.display+(data.habits?.best>=7?' 🔥':'');
    $('#meUser').textContent = '@' + state.me.username;
    $('#meAvatarSlot').replaceChildren(avatar(state.me, true));
    renderSidebar();
    connect();
    window.NotificationCenter?.sync();
    const first = [...state.rooms.values()].sort((a, b) => a.id - b.id).find((r) => r.name === 'general') || [...state.rooms.values()][0];
    const initial=first&&!state.locks.has(first.id)?first:[...state.rooms.values()].find(r=>!state.locks.has(r.id));
    const invited=Number(sessionStorage.getItem('dc-invite'));sessionStorage.removeItem('dc-invite');if(state.rooms.has(invited))openRoom(invited);else if(initial)openRoom(initial.id);else document.querySelector('.wallet-btn').click();
    const url = new URL(location.href);
    const entry = url.searchParams.get('dm');
    if (entry && state.me.is_admin) {
      url.searchParams.delete('dm');
      history.replaceState(null, '', url);
      api('POST', '/api/dm', { username: entry }).then((room) => {if(room.pending)return toast('So‘rov yuborildi');
        state.rooms.set(room.id, room);
        openRoom(room.id);
      }).catch((error) => toast(error.message));
    }
    updateTitle();
  }
  async function resync() {
    try {
      const data = await api('GET', '/api/me');
      const keep = state.cur;
      setData(data);
      state.msgs.clear();
      renderSidebar();
      if (keep && state.rooms.has(keep)) await openRoom(keep, true);
    } catch { /* offline */ }
  }

  /* ---------- realtime ---------- */
  function connect() {
    if (state.es) state.es.close();
    const es = new EventSource('/api/events');
    state.es = es;window.Hub?.listen(es);
    es.addEventListener('studio',e=>{window.Studio.sync(JSON.parse(e.data));renderSidebar()});
    es.addEventListener('revoked',()=>{es.close();signedOut()});
    es.addEventListener('locks',e=>{
      const locks=new Set(JSON.parse(e.data).locks);
      if(locks.has(state.cur)&&!state.locks.has(state.cur))return location.reload();
      state.locks=locks;renderSidebar();
    });
    let first = true;
    es.onopen = () => {
      if (!first) resync();
      first = false;
      window.NotificationCenter?.sync();
    };
    es.onerror = () => { setTimeout(() => { if (state.me) api('GET', '/api/me').catch(() => {}); }, 3000); };
    es.addEventListener('call', (e) => {
      const call = JSON.parse(e.data);
      if (call.action === 'invite') window.NotificationCenter?.incoming(call);
      window.DarkCalls?.receive(call);
    });
    es.addEventListener('dc-request',()=>toast('Yangi xabar so‘rovi'));es.addEventListener('dc-news',e=>toast(JSON.parse(e.data).text));
    es.addEventListener('notification', (event) => window.NotificationCenter?.receive(JSON.parse(event.data)));
    es.addEventListener('notification-read', () => window.NotificationCenter?.sync());
    es.addEventListener('poll', (e) => features()?.applyPoll(JSON.parse(e.data)));
    es.addEventListener('profile', (e) => {
      const user = JSON.parse(e.data);
      if (user.id === state.me?.id) {
        state.me = { ...state.me, ...user };
        $('#meName').textContent = user.display+(state.habits?.best>=7?' 🔥':'');
        $('#meAvatarSlot').replaceChildren(avatar(state.me, true));
      }
      for (const room of state.rooms.values()) {
        if (room.other?.id === user.id) { room.other = user; room.name = user.display; }
      }
      for (const messages of state.msgs.values()) {
        for (const msg of messages) if (msg.user.id === user.id) msg.user = user;
      }
      renderHeader();
      renderSidebar();
      renderMessages();
    });
    es.addEventListener('message', (e) => addMessage(JSON.parse(e.data)));
    es.addEventListener('edit', (e) => replaceMsg(JSON.parse(e.data)));
    es.addEventListener('delete', (e) => {
      window.NotificationCenter?.sync();
      const { id, room } = JSON.parse(e.data);
      const list = state.msgs.get(room);
      if (list) {
        const left = list.filter((x) => x.id !== id);
        for (const x of left) if (x.reply?.id === id) x.reply = null;
        state.msgs.set(room, left);
        if (room === state.cur) renderMessages();
      }
      const r = state.rooms.get(room);
      if(room===state.cur)window.Ultra?.pins(room);
      if (r && r.lastId === id) { r.preview = null; renderSidebar(); }
    });
    es.addEventListener('reaction', (e) => {
      const { id, room, reactions } = JSON.parse(e.data);
      const list = state.msgs.get(room);
      const m = list && list.find((x) => x.id === id);
      if (m) { m.reactions = reactions; if (room === state.cur) renderMessages(); }
    });
    es.addEventListener('typing', (e) => {
      const d = JSON.parse(e.data);
      if (!state.typing.has(d.room)) state.typing.set(d.room, new Map());
      state.typing.get(d.room).set(d.user, { name: d.name, t: Date.now() });
      renderTyping();
    });
    es.addEventListener('presence', (e) => {
      const d = JSON.parse(e.data);
      if (d.online) state.online.add(d.user); else state.online.delete(d.user);
      renderSidebar(); renderHeader();
    });
    es.addEventListener('room', (e) => {
      const r = JSON.parse(e.data);
      state.rooms.set(r.id, r);
      renderSidebar();
    });
    es.addEventListener('roomgone', (e) => {
      const { room } = JSON.parse(e.data);
      state.rooms.delete(room); state.msgs.delete(room);
      if (state.cur === room) {
        const next = [...state.rooms.values()].sort((a, b) => a.id - b.id)[0];
        state.cur = null;
        if (next) openRoom(next.id);
      }
      renderSidebar();
    });
    es.addEventListener('read', (e) => {
      const d = JSON.parse(e.data);
      const r = state.rooms.get(d.room);
      if (r) { r.otherRead = Math.max(r.otherRead || 0, d.upTo); if (d.room === state.cur) renderMessages(); }
    });
  }
  setInterval(() => {
    const now = Date.now();
    let changed = false;
    for (const m of state.typing.values()) for (const [u, v] of m) if (now - v.t > 4000) { m.delete(u); changed = true; }
    if (changed) renderTyping();
  }, 1000);

  /* ---------- sidebar ---------- */
  let unreadPrev = new Map();
  function roomItem(r) {
    const icon = r.kind === 'dm' && r.other
      ? (() => { const a = avatar(r.other); a.append(h('span', { class: 'dot' + (state.online.has(r.other.id) ? ' on' : '') })); return a; })()
      : h('span', { class: 'room-ico' }, ico(r.kind === 'saved' ? 'bookmark' : 'hash'));
    const prev = state.locks.has(r.id)?'🔒 PIN':r.preview ? (r.preview.mine ? t('you') + ': ' : r.kind === 'channel' ? r.preview.user + ': ' : '') + (features().snippet(r.preview.body, r.preview.formatted) || r.preview.attachment || t('msg.deleted')) : (r.kind === 'saved' ? t('saved.sub') : r.topic || t('msg.none'));
    return h('button', { class: 'room-item' + (r.id === state.cur ? ' active' : ''), 'data-id': String(r.id), onclick: () => openRoom(r.id) },
      icon,
      h('span', { class: 'room-main' }, h('div', { class: 'room-name' }, r.kind === 'saved' ? t('saved') : r.name), h('div', { class: 'room-prev' }, prev)),
      r.unread ? h('span', { class: 'badge' + (r.unread > (unreadPrev.get(r.id) || 0) ? ' pop' : '') }, r.unread > 99 ? '99+' : r.unread) : null);
  }
  let aiItemEl = null;
  function aiItem() {
    if (!aiItemEl) {
      aiItemEl = h('button', { class: 'room-item ai-item', onclick: () => window.DC.openAI && window.DC.openAI() },
        h('span', { class: 'room-ico ai-ico' }, ico('sparkles')),
        h('span', { class: 'room-main' }, h('div', { class: 'room-name' }, h('span', { class: 'ai-name' }, 'DarkAI'), h('span', { class: 'ai-tag' }, 'AI')), h('div', { class: 'room-prev' })));
    }
    aiItemEl.querySelector('.room-prev').textContent = t('ai.item.sub');
    return aiItemEl;
  }
  let filter='all';
  function drawFilters(){
    const ru=I18N.lang==='ru';
    const names={all:ru?'Все':I18N.lang==='uz'?'Hammasi':'All',unread:ru?'Новые':I18N.lang==='uz'?'O‘qilmagan':'Unread',dm:ru?'Личные':I18N.lang==='uz'?'Shaxsiy':'People',channel:ru?'Каналы':I18N.lang==='uz'?'Kanallar':'Channels'};
    for(const p of state.studio.prefs)if(p.folder)names['folder:'+p.folder]='▰ '+p.folder;
    if(!names[filter])filter='all';
    $('#filters').replaceChildren(...Object.entries(names).map(([key,label])=>{
      const b=h('button',{type:'button',onclick:()=>{filter=key;renderSidebar()}},label);
      b.setAttribute('aria-pressed',String(filter===key));return b;
    }));
  }
  function renderSidebar() {
    drawFilters();
    const nav = $('#rooms');
    const rooms = [...state.rooms.values()].filter(r=>!window.Eco?.archived(r.id)).sort((a, b) => (window.Eco?.pin(b.id)||0)-(window.Eco?.pin(a.id)||0)||(b.lastId || 0) - (a.lastId || 0) || a.id - b.id);
    const chans = rooms.filter((r) => r.kind === 'channel');
    const dms = rooms.filter((r) => r.kind === 'dm');
    window.Layout?.contacts(dms,newDm);
    const before = new Map();
    for (const b of nav.querySelectorAll('.room-item[data-id]')) before.set(b.dataset.id, b.getBoundingClientRect().top);
    nav.replaceChildren(
      aiItem(),
      ...rooms.filter((r) => r.kind === 'saved').map(roomItem),
      h('div', { class: 'sec-head' }, t('channels'), h('span', {},
        h('button', { class: 'mini', onclick: browseChannels }, t('browse')),
        h('button', { class: 'mini', onclick: newChannel, 'aria-label': t('new.channel') }, t('new')))),
      ...chans.map(roomItem),
      h('div', { class: 'sec-head' }, t('dms'), h('button', { class: 'mini', onclick: newDm }, t('new'))),
      ...(dms.length ? dms.map(roomItem) : [h('div', { class: 'empty-note' }, t('dms.empty'))]));
    if(filter!=='all'){
      const match=rooms.filter(r=>filter.startsWith('folder:')?state.studio.prefs.some(p=>p.room===r.id&&p.folder===filter.slice(7)):filter==='unread'?r.unread>0:r.kind===filter);
      const ru=I18N.lang==='ru';
      const add=filter==='dm'?newDm:filter==='channel'?browseChannels:null;
      nav.replaceChildren(...match.map(roomItem));
      if(!match.length)nav.append(h('p',{class:'empty-note'},filter==='unread'?(ru?'Нет непрочитанных сообщений':I18N.lang==='uz'?'O‘qilmagan xabarlar yo‘q':'You’re all caught up'):(ru?'Нет чатов':I18N.lang==='uz'?'Hozircha chatlar yo‘q':'No chats yet')));
      if(add)nav.append(h('button',{class:'mini filter-add',onclick:add},filter==='dm'?t('new'):t('browse')));
    }
    unreadPrev = new Map(rooms.map((r) => [r.id, r.unread || 0]));
    if (before.size && !reduceMotion()) {
      for (const b of nav.querySelectorAll('.room-item[data-id]')) {
        const old = before.get(b.dataset.id);
        if (old == null) {
          b.animate([{ opacity: 0, transform: 'translateX(-12px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
        } else {
          const dy = old - b.getBoundingClientRect().top;
          if (Math.abs(dy) > 1) b.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' });
        }
      }
    }
    updateTitle();
  }
  function updateTitle() {
    let n = 0;
    for (const r of state.rooms.values()) n += r.unread || 0;
    document.title = (n ? `(${n}) ` : '') + 'DarkChat';
  }

  /* ---------- rooms & messages ---------- */
  async function loadMessages(id, before) {
    const qs = before ? `?before=${before}&limit=40` : '?limit=50';
    const data = await api('GET', `/api/rooms/${id}/messages${qs}`);
    const old = state.msgs.get(id) || [];
    const messages = new Map((before ? [...data.messages, ...old] : data.messages).map((message) => [message.id, message]));
    if (!before) {
      const last = data.messages.at(-1)?.id ?? 0;
      for (const message of old) if (message.id > last) messages.set(message.id, message);
    }
    state.msgs.set(id, [...messages.values()].sort((a, b) => a.id - b.id));
    state.more.set(id, data.hasMore);
    if (data.room) state.rooms.set(id, { ...state.rooms.get(id), ...data.room, unread: state.rooms.get(id)?.unread ?? data.room.unread });
    return data;
  }
  function skeleton() {
    return h('div', { class: 'skel-wrap', 'aria-label': t('loading') }, [0, 1, 2, 3, 4, 5].map((i) => h('div', { class: 'skel' + (i % 3 === 1 ? ' mine' : '') })));
  }
  async function openRoom(id, force) {
    if(state.cur!==id&&state.locks.has(id)&&!await window.checkRoomPin(id))return false;
    if (state.cur !== id) {
      if (state.cur !== null) state.drafts.set(state.cur, input.value);
      input.value = state.drafts.get(id) || '';
      autosize();
    }
    state.cur = id;window.Eco?.paint();window.Ultra?.pins(id);
    features().renderQueue();
    state.reply = null; state.editing = null; state.editDraft = null; state.picker = null; state.actionMessage = null; state.newBelow = 0;
    closeSide();
    renderSidebar(); renderHeader(); renderReplyBar(); renderTyping();
    if (force || !state.msgs.has(id)) {
      $('#list').replaceChildren(skeleton());
      delete $('#list').dataset.room;
      try { await loadMessages(id); } catch (e) { toast(e.message); return; }
      if (state.cur !== id) return;
    }
    renderMessages(true);
    markRead();
    if (matchMedia('(pointer:fine)').matches) $('#input').focus();
  }
  function renderHeader() {
    const r = cur();
    if (!r) return;
    $('#roomTitle').textContent = r.kind==='channel'?r.name:roomTitle(r);
    $('#roomMark').hidden=r.kind==='dm';
    $('#roomMark').replaceChildren(ico(r.kind==='saved'?'bookmark':'hash'));
    const direct = r.kind === 'dm' && r.other;
    $('#wallBtn').hidden = false;
    $('#callBtn').hidden = !direct;
    const peer = $('#peerProfile');
    peer.hidden = !direct;
    if (direct) peer.replaceChildren(avatar(r.other, true));
    features().paintBackground(r);window.Layout?.details(r);
    $('#roomSub').textContent = r.kind === 'saved' ? t('saved.sub') : r.kind === 'dm'
      ? (r.other && state.online.has(r.other.id) ? t('online') : t('offline'))
      : (r.topic || t('chan.sub'));
    $('#leaveBtn').hidden = !(r.kind === 'channel' && r.name !== 'general');
  }
  function renderTyping() {
    const m = state.typing.get(state.cur);
    const names = m ? [...m.values()].map((v) => v.name) : [];
    const text = !names.length ? '' : names.length === 1 ? t('typing.1', { a: names[0] }) : names.length === 2 ? t('typing.2', { a: names[0], b: names[1] }) : t('typing.n');
    const bar = $('#typing');
    if (bar.dataset.t === text) return;
    bar.dataset.t = text;
    bar.replaceChildren(...(text ? [text, h('span', { class: 'dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'))] : []));
  }
  function renderReplyBar() {
    const bar = $('#replyBar');
    if (!state.reply) { bar.hidden = true; return; }
    bar.hidden = false;
    bar.replaceChildren(ico('reply'), h('span', {}, t('replying') + ' ', h('b', {}, state.reply.user.display), ': ', features().snippet(state.reply.body, state.reply.formatted).slice(0, 80) || state.reply.assets?.[0]?.name || ''),
      h('button', { class: 'icon', 'aria-label': t('reply.cancel'), title: t('reply.cancel'), onclick: () => { state.reply = null; renderReplyBar(); } }, ico('x')));
  }

  let shown = new Set(); // message ids already on screen in the open room
  function renderMessages(stick, keepOffset) {
    const list = $('#list');
    const r = cur();
    const msgs = state.msgs.get(state.cur)?.filter((m) => !m.deleted);
    if (!r || !msgs) return;
    const atBottom = stick || list.scrollHeight - list.scrollTop - list.clientHeight < 90;
    const prevH = list.scrollHeight, prevTop = list.scrollTop;
    const fresh = list.dataset.room !== String(r.id); // just switched rooms
    if (fresh) { list.dataset.room = String(r.id); shown = new Set(); }
    const previousEditor = list.querySelector('.editor textarea');
    const editorSelection = previousEditor && document.activeElement === previousEditor
      ? [previousEditor.selectionStart, previousEditor.selectionEnd] : null;
    const nodes = [];
    if (state.more.get(r.id)) nodes.push(h('div', { class: 'hint' }, t('scroll.up')));
    if (!msgs.length) nodes.push(h('div', { class: 'hint' }, r.kind === 'saved' ? t('saved.sub') : r.kind === 'dm' ? t('hello') : t('first')));
    let lastMineId = 0;
    if (r.kind === 'dm') for (const m of msgs) if (m.user.id === state.me.id && !m.deleted) lastMineId = m.id;
    msgs.forEach((m, i) => {
      const prev = msgs[i - 1];
      if (!prev || !sameDay(prev.created, m.created)) nodes.push(h('div', { class: 'day' }, dayLabel(m.created)));
      const grouped = !!prev && sameDay(prev.created, m.created) && prev.user.id === m.user.id && m.created - prev.created < 300000 && !m.reply;
      const el = msgEl(m, grouped, m.id === lastMineId && r.otherRead >= m.id);
      if (!fresh && !keepOffset && !shown.has(m.id)) el.classList.add('enter');
      shown.add(m.id);
      nodes.push(el);
    });
    list.replaceChildren(...nodes);
    if (fresh) restart(list, 'swap');
    if (keepOffset) list.scrollTop = prevTop + (list.scrollHeight - prevH);
    else if (atBottom) {
      if (fresh || reduceMotion()) list.scrollTop = list.scrollHeight;
      else list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' });
    }
    else list.scrollTop = prevTop;
    const ta = list.querySelector('.editor textarea');
    if (ta && (editorSelection || !previousEditor)) {
      ta.focus();
      ta.setSelectionRange(...(editorSelection || [ta.value.length, ta.value.length]));
    }
    requestAnimationFrame(updateFab);
  }

  function msgEl(m, grouped, seen) {
    const mine = m.user.id === state.me.id;
    const row = h('article', { class: 'msg' + (mine ? ' mine' : '') + (grouped ? ' grouped' : '') + (m.user.premium ? ' vip' : ''), 'data-id': String(m.id) });
    window.Eco?.swipe(row,m);
    const author = cur().other?.id === m.user.id ? cur().other : m.user;
    if (!mine) row.append(grouped ? h('span', { class: 'avatar-gap' }) : avatar(author, true));
    const col = h('div', { class: 'col' });
    if (!grouped && !mine && cur().kind === 'channel') col.append(h('div', { class: 'who' }, m.user.display + (m.user.premium ? ' ★' : '')));
    window.Hub?.name(col.querySelector('.who'),m.user);
    const bubble = h('div', { class: 'bubble' });
    const colors=m.user.decoration?.bubbleColors;
    if(colors&&!m.deleted){bubble.style.background='linear-gradient(125deg,'+colors.join(',')+')';bubble.style.color='white';bubble.style.textShadow='0 1px 3px #111'}
    if (!m.deleted && m.reply) bubble.append(h('button', { class: 'quote', type: 'button', onclick: () => jumpTo(m.reply.id) },
      h('b', {}, m.reply.user), m.reply.deleted ? t('msg.deleted.q') : features().snippet(m.reply.body, m.reply.formatted) || m.reply.attachment || ''));
    if (m.deleted) bubble.append(h('i', {}, t('msg.deleted')));
    else if (state.editing === m.id) bubble.append(editor(m));
    else {
      if (m.forwarded) bubble.append(h('div', { class: 'forward-label' }, ico('forward'), t('forward.from', { name: m.forwarded })));
      if (m.poll) bubble.append(features().pollView(m));
      if (m.assets?.length) bubble.append(features().filesView(m.assets));
      if (!m.poll && m.body){
       if(['(づ｡◕‿‿◕｡)づ 🌷','ʕ•ᴥ•ʔ ✨','( •̀ᴗ•́ )و ⚡','ᓚᘏᗢ 🐾'].includes(m.body))bubble.append(h('span',{class:'sticker-art'},m.body));
       else if(m.user.premium&&['🪐','💎','⚡','🌌','🔥','🦋'].includes(m.body))bubble.append(h('span',{class:'vip-emoji'},m.body));
       else bubble.append(...features().formatText(m.body,m.formatted));
       if(!mine&&!m.silent)window.Studio?.translate(m,bubble);
      }
      bubble.append(h('span', { class: 'meta' }, (m.edited ? t('edited') + ' · ' : '') + tf.format(m.created)));
    }
    col.append(bubble);
    const entries = Object.entries(m.reactions || {}).filter(([, u]) => u.length);
    if (entries.length) {
      col.append(h('div', { class: 'reacts' }, entries.map(([emoji, users]) =>
        h('button', { class: 'chip' + (users.includes(state.me.id) ? ' me' : ''), onclick: () => react(m.id, emoji) }, `${emoji} ${users.length}`))));
    }
    if (seen) col.append(h('div', { class: 'seen' }, ico('checks'), t('seen')));
    row.append(col);
    if (!m.deleted && state.editing !== m.id) {
      const expanded = state.actionMessage === m.id || state.picker === m.id;
      const toggle = () => {
        state.actionMessage = expanded ? null : m.id;
        state.picker = null;
        renderMessages();
        document.querySelector(`.msg[data-id="${m.id}"] .message-menu-toggle`)?.focus({preventScroll:true});
      };
      const action = (icon, key, handler) => h('button', {
        type: 'button', class: 'message-action' + (key === 'delete' ? ' danger' : ''),
        'aria-label': t(key), onclick: (e) => { e.stopPropagation(); handler(); }
      }, ico(icon), h('span', {}, t(key)));
      row.append(h('button', {type:'button', class:'message-menu-toggle', 'aria-label':t('message.actions'), 'aria-expanded':String(expanded), onclick:(e)=>{e.stopPropagation();toggle();}}, h('span', {'aria-hidden':'true'}, '•••')));
      if (expanded) {
        row.classList.add('active');
        row.append(h('div', {class:'tools message-action-panel', role:'group', 'aria-label':t('message.actions')},
          h('button',{class:'message-action',onclick:()=>window.Hub.more(m)},'••• ',I18N.pick('More','Ещё','Yana')),
          mine?h('button',{class:'message-action',onclick:()=>window.Eco.reads(m)},'✓✓ O‘qildi'):null,
          h('button',{class:'message-action',onclick:()=>window.Suite?.message(m)},'Teg · Til · Eslatma'),action('smile','react', () => togglePicker(row,m)),
          action('reply','reply', () => { state.actionMessage=null; state.picker=null; startReply(m); renderMessages(); }),
          h('button',{class:'message-action',onclick:()=>window.Ultra.pin(m)},'📌 ',I18N.pick('Pin / unpin','Закрепить / снять','Mahkamlash / olish')),
          action('forward','forward', () => features().forward(m)),
          cur().kind!=='saved'?action('bookmark','saved',async()=>{
            const dest=[...state.rooms.values()].find(r=>r.kind==='saved');
            try{await api('POST','/api/rooms/'+dest.id+'/messages',{forward:m.id});toast(t('saved.confirm'));state.actionMessage=null;renderMessages()}
            catch(e){toast(e.message)}
          }):null,
          mine && !m.poll ? action('edit','edit', () => { state.actionMessage=null; state.picker=null; startEditing(m); }) : null,
          (mine||cur().kind==='channel'&&(cur().staffRole||state.studio.prefs.some(p=>p.room===state.cur&&p.role))) ? action('trash','delete', () => removeMsg(m)) : null));
        if (state.picker === m.id) row.append(pickerEl(m));
      }
    }
    return row;
  }
  function pickerEl(m) {
    return h('div', { class: 'picker' }, state.emojis.map((em) => h('button', { onclick: (e) => { e.stopPropagation(); state.picker = null; react(m.id, em); } }, em)));
  }
  function togglePicker(_row, m) {
    state.picker = state.picker === m.id ? null : m.id;
    renderMessages();
  }
  document.addEventListener('click', (e) => {
    if ((state.picker || state.actionMessage) && !e.target.closest('.msg,.dialog,dialog')) { state.picker = null; state.actionMessage = null; renderMessages(); }
  });
  function startEditing(message) {
    state.editing = message.id;
    state.editDraft = { id: message.id, body: message.body, formatted: Boolean(message.formatted), saving: false };
    renderMessages();
  }
  function closeEditor() {
    state.editing = null;
    state.editDraft = null;
    renderMessages();
  }
  function editor(m) {
    const draft = state.editDraft;
    const ta = h('textarea', { maxlength: '4000', 'aria-label': t('edit.aria') });
    ta.value = draft.body;
    const saveButton = h('button', { type: 'button', disabled: draft.saving }, t('save'));
    ta.addEventListener('input', () => { draft.body = ta.value; });
    async function save() {
      const body = draft.body.trim();
      if (draft.saving || !body && !m.assets?.length) return;
      if (body === m.body && draft.formatted === Boolean(m.formatted)) { closeEditor(); return; }
      draft.saving = true;
      saveButton.disabled = true;
      try {
        const message = await api('PATCH', `/api/messages/${m.id}`, { body, formatted: draft.formatted });
        if (state.editDraft === draft) closeEditor();
        replaceMsg(message);
      } catch (error) {
        toast(error.message);
      } finally {
        draft.saving = false;
        if (state.editDraft === draft) renderMessages();
      }
    }
    saveButton.addEventListener('click', save);
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); save(); }
      if (e.key === 'Escape') closeEditor();
    });
    return h('div', { class: 'editor' }, features().toolbar(ta, () => { draft.formatted = true; }), ta, h('div', { class: 'btns' },
      h('button', { type: 'button', onclick: closeEditor }, t('cancel')), saveButton));
  }
  async function jumpTo(id) {
    const room = state.cur;
    let el = $(`#list [data-id="${id}"]`);
    let previous = state.msgs.get(room)?.[0]?.id;
    try {
      while (!el && previous && previous > id && state.more.get(room)) {
        await loadMessages(room, previous);
        if (state.cur !== room) return;
        const first = state.msgs.get(room)?.[0]?.id;
        if (!first || first >= previous) break;
        previous = first;
        renderMessages(false, true);
        el = $(`#list [data-id="${id}"]`);
      }
    } catch (error) { return toast(error.message); }
    if (!el) return toast(t('msg.notloaded'));
    el.scrollIntoView({ block: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' });
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 1300);
  }
  function startReply(m) {
    state.reply = m;
    renderReplyBar();
    $('#input').focus();
  }
  async function removeMsg(m) {
    if (!confirm(t('confirm.delete'))) return;
    try { await api('DELETE', `/api/messages/${m.id}`); } catch (e) { toast(e.message); }
  }
  async function react(id, emoji) {
    let had = false;
    for (const list of state.msgs.values()) { const m = list.find((x) => x.id === id); if (m) had = (m.reactions[emoji] || []).includes(state.me.id); }
    try {
      const { reactions } = await api('POST', `/api/messages/${id}/react`, { emoji });
      for (const list of state.msgs.values()) { const m = list.find((x) => x.id === id); if (m) m.reactions = reactions; }
      renderMessages();
      if (!had && window.Fx) Fx.burst(emoji);
    } catch (e) { toast(e.message); }
  }
  function replaceMsg(m) {
    const list = state.msgs.get(m.room);
    if (!list) return;
    const i = list.findIndex((x) => x.id === m.id);
    if (i >= 0) list[i] = m;
    const r = state.rooms.get(m.room);
    if (r && r.lastId === m.id) { r.preview = { ...(r.preview || {}), body: m.body.slice(0, 80), formatted: m.formatted, attachment: m.assets?.[0]?.name }; renderSidebar(); }
    if (m.room === state.cur) renderMessages();
  }
  function addMessage(m) {
    const list = state.msgs.get(m.room);
    if (list && list.some((x) => x.id === m.id)) return;
    if (list) {
      if (list.at(-1)?.id > m.id) list.splice(list.findIndex((item) => item.id > m.id), 0, m);
      else list.push(m);
    }
    else if (m.room === state.cur) state.msgs.set(m.room, [m]);
    const mine = m.user.id === state.me.id;
    const r = state.rooms.get(m.room);
    if (!r) { resync(); return; }
    if (!r.lastId || m.id >= r.lastId) {
      r.lastId = m.id;
      r.preview = { body: m.body.slice(0, 80), formatted: m.formatted, attachment: m.assets?.[0]?.name, user: m.user.display, mine, created: m.created };
    }
    if(!mine&&!m.silent&&!window.Suite?.quiet()){window.Suite?.keywords(m);window.Studio?.ring(m.room);window.Eco?.suggest(m)}
    if (!mine && !(m.room === state.cur && visible())) r.unread = (r.unread || 0) + 1;
    const typ = state.typing.get(m.room);
    if (typ) typ.delete(m.user.id);
    renderSidebar();
    if (m.room === state.cur) {
      if (!mine && !nearBottom()) state.newBelow += 1;
      renderMessages(mine); renderTyping(); markRead();
    }
  }
  let readTimer;
  function markRead() {
    clearTimeout(readTimer);
    readTimer = setTimeout(async () => {
      const r = cur();
      if (!r || !visible()) return;
      const list = state.msgs.get(r.id) || [];
      const last = list.length ? list[list.length - 1].id : 0;
      if (r.unread || last > r.lastRead) {
        r.lastRead = Math.max(r.lastRead || 0, last);
        r.unread = 0;
        renderSidebar();
        try { await api('POST', `/api/rooms/${r.id}/read`, { upTo: last }); } catch { /* ignore */ }
      }
    }, 250);
  }
  window.addEventListener('focus', markRead);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) markRead(); });

  const fab = $('#toBottom');
  function nearBottom() {
    const l = $('#list');
    return l.scrollHeight - l.scrollTop - l.clientHeight < 120;
  }
  function updateFab() {
    const away = !!state.cur && !nearBottom();
    if (!away) state.newBelow = 0;
    fab.hidden = !away;
    const n = $('#toBottomN');
    n.hidden = !state.newBelow;
    n.textContent = state.newBelow > 99 ? '99+' : String(state.newBelow);
  }
  fab.addEventListener('click', () => {
    const l = $('#list');
    l.scrollTo({ top: l.scrollHeight, behavior: reduceMotion() ? 'auto' : 'smooth' });
  });
  $('#list').addEventListener('scroll', updateFab, { passive: true });
  $('#list').addEventListener('scroll', async (e) => {
    const list = e.currentTarget;
    const id = state.cur;
    if (list.scrollTop > 60 || !state.more.get(id) || state.loadingOlder) return;
    const msgs = state.msgs.get(id);
    if (!msgs || !msgs.length) return;
    state.loadingOlder = true;
    try { await loadMessages(id, msgs[0].id); if (state.cur === id) renderMessages(false, true); }
    catch (err) { toast(err.message); }
    finally { state.loadingOlder = false; }
  });

  /* ---------- composer ---------- */
  const input = $('#input');
  function autosize() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 160) + 'px';
  }
  let lastTyping = 0;
  input.addEventListener('input', () => {
    autosize();
    if (input.value && Date.now() - lastTyping > 2500 && state.cur) {
      lastTyping = Date.now();
      api('POST', `/api/rooms/${state.cur}/typing`).catch(() => {});
    }
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    else if (e.key === 'Escape') { state.reply = null; renderReplyBar(); }
    else if (e.key === 'ArrowUp' && !input.value) {
      const list = state.msgs.get(state.cur) || [];
      const mine = [...list].reverse().find((m) => m.user.id === state.me.id && !m.deleted && !m.poll);
      if (mine) { e.preventDefault(); startEditing(mine); }
    }
  });
  $('#sendBtn').addEventListener('click', send);
  async function send() {
    const body = input.value.trim();
    if (!state.cur || $('#sendBtn').disabled || (!body && !features().hasDraft(state.cur))) return;
    const room = state.cur;
    const replyTo = state.reply?.id ?? null;
    if(!navigator.onLine&&body&&!features().hasDraft(room)){
      if(window.Eco?.queue(room,body,replyTo)){input.value='';autosize();state.reply=null;renderReplyBar()}
      return;
    }
    input.value = '';
    autosize();
    state.reply = null;
    renderReplyBar();
    if (window.Fx) Fx.flyOut($('#sendBtn'));
    try {
      const message = await features().send(room, { body, replyTo, formatted: true });
      if (message && state.me){addMessage(message);if(state.cur!==room||!input.value)window.Studio.draft(room,'')}
    } catch (e) {
      if (state.cur === room && !input.value) { input.value = body; autosize(); }
      else if (state.me && !state.drafts.get(room)) state.drafts.set(room, body);
      toast(e.message);
    }
  }

  /* ---------- sidebar actions ---------- */
  function openSide() { $('#side').classList.add('open'); $('#scrim').hidden = false; }
  function closeSide() { $('#side').classList.remove('open'); $('#scrim').hidden = true; }
  matchMedia('(max-width: 800px)').addEventListener('change',closeSide);
  $('#menuBtn').addEventListener('click', openSide);
  $('#scrim').addEventListener('click', closeSide);
  $('#themeBtn').addEventListener('click', () => {
    const root = document.documentElement;
    root.classList.add('theming');
    setTimeout(() => root.classList.remove('theming'), 400);
    applyTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
  });
  $('#profileBtn').addEventListener('click', profile);
  $('#leaveBtn').addEventListener('click', async () => {
    const r = cur();
    if (!r || !confirm(t('confirm.leave', { name: r.name }))) return;
    try {
      await api('POST', `/api/rooms/${r.id}/leave`);
      state.rooms.delete(r.id); state.msgs.delete(r.id);
      const next = [...state.rooms.values()][0];
      if (next) openRoom(next.id);
    } catch (e) { toast(e.message); }
  });

  function openDialog(title, ...content) {
    const d = h('dialog', { class: 'modal', 'aria-label': title },
      h('form', { method: 'dialog', class: 'modal-head' }, h('h3', {}, title), h('button', { class: 'icon', 'aria-label': t('close'), title: t('close') }, ico('x'))),
      h('div', { class: 'modal-body' }, content));
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => d.remove());
    document.body.append(d);
    d.showModal();
    return d;
  }
  function newChannel() {
    const name = h('input', { maxlength: '30', placeholder: t('ch.name.ph'), required: true, pattern: '[a-z0-9\\-]{2,30}' });
    const topic = h('input', { maxlength: '120', placeholder: t('ch.topic.ph') });
    const err = h('p', { class: 'err' });
    const form = h('form', { class: 'modal-body' },
      h('label', {}, t('ch.name'), name), h('label', {}, t('ch.topic'), topic), err,
      h('button', { class: 'primary', type: 'submit' }, t('ch.create')));
    const d = openDialog(t('new.channel'));
    d.querySelector('.modal-body').replaceWith(form);
    name.addEventListener('input', () => { name.value = name.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const r = await api('POST', '/api/rooms', { name: name.value, topic: topic.value });
        state.rooms.set(r.id, r);
        d.close();
        openRoom(r.id);
      } catch (er) { err.textContent = er.message; }
    });
    name.focus();
  }
  async function browseChannels() {
    const box = h('div', {}, h('p', { class: 'empty-note' }, t('loading')));
    const d = openDialog(t('ch.browse'), box);
    try {
      const rows = await api('GET', '/api/channels');
      box.replaceChildren(...rows.map((c) => h('button', {
        class: 'pick',
        onclick: async () => {
          try {
            if (!c.joined) state.rooms.set(c.id, await api('POST', `/api/rooms/${c.id}/join`));
            d.close(); openRoom(c.id);
          } catch (e) { toast(e.message); }
        },
      }, h('span', { class: 'room-ico' }, '#'),
      h('span', { class: 'grow' }, h('b', {}, c.name), h('small', {}, tp('members', c.members) + (c.topic ? ' · ' + c.topic : ''))),
      h('span', { class: 'pill' }, c.joined ? t('open') : t('join')))));
    } catch (e) { box.textContent = e.message; }
  }
  function newDm() {
    const inp = h('input', { placeholder: t('dm.search.ph'), autocomplete: 'off' });
    const results = h('div', {});
    const d = openDialog(t('dm.new'), inp, results);
    const run = debounce(async () => {
      const term = inp.value.trim();
      if (!term) return results.replaceChildren();
      try {
        const users = await api('GET', '/api/users?q=' + encodeURIComponent(term));
        results.replaceChildren(...(users.length ? users.map((u) => h('button', {
          class: 'pick',
          onclick: async () => {
            try {
              const r = await api('POST', '/api/dm', { username: u.username });if(r.pending){d.close();return toast('So‘rov yuborildi')}
              state.rooms.set(r.id, state.rooms.get(r.id) ? { ...state.rooms.get(r.id), ...r } : r);
              d.close(); openRoom(r.id);
            } catch (e) { toast(e.message); }
          },
        }, avatar(u, true), h('span', { class: 'grow' }, h('b', {}, u.display), h('small', {}, '@' + u.username)), h('span', { class: 'pill' }, u.online ? t('online') : t('offline'))))
          : [h('p', { class: 'empty-note' }, t('users.none'))]));
      } catch (e) { results.textContent = e.message; }
    }, 250);
    inp.addEventListener('input', run);
    inp.focus();
  }
  function profile() {
    const dialog = features().editProfile(state.me, (user) => {
      state.me = user;
      $('#meName').textContent = user.display+(state.habits?.best>=7?' 🔥':'');
      $('#meAvatarSlot').replaceChildren(avatar(user, true));
    }, async () => {
      window.DarkCalls?.hangup();
      try { await api('POST', '/api/logout'); } catch { /* ignore */ }
      dialog.close();
      signedOut();
    });
  }

  /* ---------- search ---------- */
  const searchBox = $('#search');
  const runSearch = debounce(async () => {
    const term = searchBox.value.trim();
    const box = $('#results');
    if (term.length < 2) { box.hidden = true; $('#rooms').hidden = false; return; }
    try {
      const found = (await api('GET', '/api/search?q=' + encodeURIComponent(term))).filter(m=>!state.locks.has(m.room));
      if (searchBox.value.trim() !== term || !state.me) return;
      $('#rooms').hidden = true;
      box.hidden = false;
      box.replaceChildren(...(found.length ? found.map((m) => {
        const r = state.rooms.get(m.room);
        return h('button', {
          class: 'result',
          onclick: async () => {
            searchBox.value = ''; runSearch();
            await openRoom(m.room);
            jumpTo(m.id);
          },
        }, h('small', {}, `${r ? roomTitle(r) : t('room')} · ${m.user.display} · ${dayLabel(m.created)}`), h('span', { class: 'snip' }, features().searchSnippet(m, term)));
      }) : [h('div', { class: 'empty-note' }, t('search.none'))]));
    } catch (e) { toast(e.message); }
  }, 300);
  searchBox.addEventListener('input', runSearch);

  /* ---------- language ---------- */
  I18N.onChange(() => {
    mkFmt();
    setMode(mode);
    if (!state.me) return;
    renderSidebar(); renderHeader(); renderReplyBar(); renderTyping();
    if (state.msgs.has(state.cur)) renderMessages();
    const list = $('#list');
    restart(list, 'swap');
  });

  /* ---------- boot ---------- */
  (async () => {
    try { enterApp(await api('GET', '/api/me')); }
    catch { showAuth(); }
  })();
})();
