'use strict';
(() => {
  const $ = (s) => document.querySelector(s);
  const { t } = I18N;
  const root=document.documentElement;
  const applyMode=mode=>{root.dataset.theme=mode;document.querySelectorAll('.admin-mode').forEach(b=>b.textContent=mode==='dark'?'☀':'☾')};
  for(const host of document.querySelectorAll('[data-lang-host]')){
    const b=document.createElement('button');b.className='icon admin-mode';b.title=t('theme');b.type='button';
    b.onclick=()=>{applyMode(root.dataset.theme==='dark'?'light':'dark');localStorage.setItem('dc-theme',root.dataset.theme)};
    host.before(b);
  }
  applyMode(localStorage.getItem('dc-theme')||'dark');
  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    for (const k of kids) n.append(k);
    return n;
  };
  let tab = 'users';
  let firstLoad = true, refreshVersion = 0, liveState = 'a.live.connect', stream, refreshTimer, currentUser;
  function updateLive(key) {
    liveState = key;
    const label = $('#adminLive');
    label.textContent = t(key);
    label.classList.toggle('connected', key === 'a.live.online');
  }
  function connectLive() {
    if (stream) return;
    updateLive('a.live.connect');
    stream = new EventSource('/api/admin/events');
    stream.onopen = () => updateLive('a.live.online');
    stream.addEventListener('change', () => {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(load, 160);
    });
    stream.onerror = async () => {
      updateLive('a.live.connect');
      try {
        const me = await call('GET', '/api/me');
        if (!me.user.is_admin) show('login');
      } catch (error) {
        if (error.status === 401 || error.status === 403) show('login');
      }
    };
  }
  const restart = (e, cls) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };

  async function call(method, url, body) {
    const r = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(I18N.err(data.error || 'Request failed')); e.status = r.status; throw e; }
    return data;
  }
  const fmt = (ts) => new Date(ts).toLocaleString(I18N.locale);
  const mb = (b) => (b / 1048576).toFixed(1) + ' MB';

  function show(which) {
    $('#login').hidden = which !== 'login';
    $('#panel').hidden = which !== 'panel';
    if (which === 'panel') connectLive();
    else {
      stream?.close();
      stream = null;
      clearTimeout(refreshTimer);
      refreshVersion += 1;
    }
  }

  const change = el('button',{className:'btn',id:'changeOwnPassword',textContent:I18N.pick('Change password','Сменить пароль','Parolni almashtirish')});
  $('#stats').before(el('div',{className:'account-tools'},el('b',{id:'adminStorage'}),change));
  change.onclick=()=>{
    const tr=I18N.pick;
    const modal=el('dialog',{className:'modal desk'});
    const form=el('form',{className:'own-pass'},el('h2',{textContent:change.textContent}));
    const field=(title,current=false)=>{
      const input=el('input',{type:'password',required:true,autocomplete:current?'current-password':'new-password',minLength:current?1:12,maxLength:200});
      form.append(el('label',{},title,input));return input;
    };
    const old=field(tr('Current password','Текущий пароль','Joriy parol'),true);
    const next=field(tr('New password · 12–200 characters','Новый пароль · 12–200 символов','Yangi parol · 12–200 belgi'));
    const repeat=field(tr('Repeat password','Повторите пароль','Yangi parolni takrorlang'));
    const status=el('p',{textContent:tr('All sessions and passkeys will be revoked.','Все сеансы и ключи доступа будут удалены.','Barcha seanslar tugatiladi va Passkey kalitlari bekor qilinadi.')});
    const save=el('button',{className:'primary',type:'submit',textContent:t('save')});
    const cancel=el('button',{className:'btn',type:'button',textContent:t('cancel')});
    cancel.onclick=()=>modal.close();modal.onclose=()=>modal.remove();
    form.append(status,save,cancel);modal.append(form);document.body.append(modal);modal.showModal();
    form.onsubmit=async e=>{
      e.preventDefault();
      if(next.value!==repeat.value||next.value===old.value){status.textContent=tr('Check your new password','Проверьте новый пароль','Yangi parolni tekshiring');return}
      save.disabled=true;
      try{
        await call('POST','/api/admin/change-password',{current:old.value,next:next.value});
        location.reload();
      }catch(err){status.textContent=err.message;save.disabled=false}
    };
  };
  async function boot() {
    try {
      const me = await call('GET', '/api/me');
      if (!me.user.is_admin) { show('login'); $('#lErr').textContent = t('a.notadmin'); return; }
      currentUser = me.user.id;
      show('panel');
      load();
    } catch { show('login'); }
  }

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#lErr').textContent = '';
    try {
      const loginResult=await call('POST', '/api/login', { username: $('#lUser').value, password: $('#lPass').value,code:$('#otp').value.trim() });
      if(loginResult.recovered)alert(I18N.pick('Recovery complete. Set up 2FA again in Settings.','Настройте 2FA заново в настройках.','Hisob tiklandi. Sozlamalarda 2FA ni qayta yoqing.'));
      $('#otp').value='';$('#lPass').value = '';
      boot();
    } catch (err) { $('#lErr').textContent = err.message; }
  });
  $('#logout').addEventListener('click', async () => { await call('POST', '/api/logout'); show('login'); });

  document.querySelectorAll('.atab').forEach((b) => b.addEventListener('click', () => {
    tab = b.dataset.tab;window.scrollTo(0,0);
    document.querySelectorAll('.atab').forEach((x) => x.classList.toggle('active', x === b));
    $('#q').value = '';
    load().then(() => restart($('#view'), 'swap'));
  }));
  let timer;
  $('#q').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 250); });

  function askText(label, { value = '', secret = false } = {}) {
    return new Promise((resolve) => {
      const input = el('input', { value, type: secret ? 'password' : 'text', maxLength: secret ? 200 : 120, minLength: secret ? 8 : 0, required: secret });
      const cancel = el('button', { className: 'ghost', type: 'button', textContent: t('cancel') });
      const save = el('button', { className: 'primary', type: 'submit', textContent: t('save') });
      const form = el('form', { className: 'modal-body' }, el('label', {}, label, input), el('div', { className: 'admin-dialog-actions' }, cancel, save));
      const dialog = el('dialog', { className: 'modal' }, form);
      dialog.setAttribute('aria-label', label);
      let result = null;
      cancel.onclick = () => dialog.close();
      form.onsubmit = (event) => { event.preventDefault(); result = input.value; dialog.close(); };
      dialog.addEventListener('close', () => { dialog.remove(); resolve(result); }, { once: true });
      document.body.append(dialog);
      dialog.showModal();
      input.focus();
    });
  }

  function btn(label, fn, danger) {
    const b = el('button', { className: 'btn' + (danger ? ' danger' : ''), textContent: label, type: 'button' });
    b.addEventListener('click', async () => {
      try { await fn(); await load(); } catch (err) { if (err.status === 401 || err.status === 403) boot(); else alert(err.message); }
    });
    return b;
  }
  function table(headers, rows) {
    if (!rows.length) return el('div', { className: 'empty', textContent: t('a.empty') });
    const tbl = el('table');
    tbl.append(el('thead', {}, el('tr', {}, ...headers.map((h) => el('th', { textContent: h })))));
    const tb = el('tbody');
    for (const r of rows) tb.append(el('tr', {}, ...r.map((c,i) => {const cell=el('td',{},c);cell.dataset.label=headers[i];return cell})));
    tbl.append(tb);
    return tbl;
  }
  const badge = (text, cls) => el('span', { className: 'badge ' + (cls || ''), textContent: text });

  async function load() {
    if ($('#panel').hidden) return;
    const version = ++refreshVersion;
    const currentTab = tab;
    const stale = () => version !== refreshVersion || currentTab !== tab || $('#panel').hidden;
    const q = encodeURIComponent($('#q').value.trim());
    $('#bar').hidden = tab === 'rooms' || tab === 'log';
    try {
      const s = await call('GET', '/api/admin/stats');
      if (stale()) return;
      $('#adminStorage').textContent='Admin · '+s.adminStorage;
      const items = [[t('a.tab.users'), s.users], [t('a.s.online'), s.online], [t('a.s.banned'), s.banned], [t('channels'), s.channels], [t('a.s.dms'), s.dms], [t('a.tab.messages'), s.messages], [t('a.s.db'), mb(s.dbBytes)]];
      $('#stats').replaceChildren(...items.map(([k, v]) => el('div', { className: 'stat' }, el('b', { textContent: String(v) }), el('small', { textContent: k }))));
      if (firstLoad) { firstLoad = false; restart($('#stats'), 'swap'); restart($('#view'), 'swap'); }
      const v = $('#view');
      $('#note').textContent = '';

      if (tab === 'users') {
        const users = await call('GET', '/api/admin/users?q=' + q);
        if (stale()) return;
        v.replaceChildren(table([t('a.h.user'), t('a.h.joined'), t('a.h.msgs'), t('a.h.status'), t('a.h.actions')], users.map((u) => [
          el('span', { textContent: `${u.display} (@${u.username})` }),
          el('span', { textContent: fmt(u.created) }),
          el('span', { textContent: String(u.messages) }),
          el('span', {}, u.banned ? badge(t('a.b.banned'), 'bad') : badge(u.online ? t('online') : t('offline'), u.online ? 'ok' : ''), ...(u.is_admin ? [badge(t('a.b.admin'), 'adm-b')] : [])),
          el('span', { className: 'acts' },
            btn(u.verified?I18N.pick('Remove badge','Убрать знак','Belgini olish'):I18N.pick('Verify','Подтвердить','Tasdiqlash'),()=>call('POST','/api/admin/users/'+u.id+'/verify',{on:!u.verified})),
            ...(u.can_grant ? [btn(`${I18N.lang==='ru'?'Баллы':I18N.lang==='uz'?'Ballar':'Points'}: ${u.points} (+/−)`, async () => {
              const amount = Number(prompt(`@${u.username}: ${I18N.lang==='ru'?'Изменить баллы (+/−)':I18N.lang==='uz'?'Ballarni o‘zgartirish (+/−)':'Adjust points (+/−)'}`));
              if (amount) await call('POST', `/api/admin/users/${u.id}/points`, { amount });
            })] : []),
            ...(u.id !== currentUser && !u.banned ? [el('a', { className: 'btn contact-user', href: '/?dm=' + encodeURIComponent(u.username), textContent: t('a.contact') })] : []),
            ...(u.id === currentUser || u.ai_owner ? [] : [
            btn(u.banned ? t('a.unban') : t('a.ban'), () => call('POST', `/api/admin/users/${u.id}/ban`, { banned: !u.banned })),
            btn(u.is_admin ? t('a.rmadmin') : t('a.mkadmin'), () => call('POST', `/api/admin/users/${u.id}/admin`, { admin: !u.is_admin })),
            btn(t('a.resetpw'), async () => {
              const pw = await askText(t('a.p.newpw', { u: u.username }), { secret: true });
              if (pw) await call('POST', `/api/admin/users/${u.id}/password`, { password: pw });
            }),
            btn(t('delete'), async () => {
              if (confirm(t('a.c.deluser', { u: u.username }))) await call('DELETE', `/api/admin/users/${u.id}`);
            }, true)])),
        ])));
      } else if (tab === 'rooms') {
        const rooms = await call('GET', '/api/admin/rooms');
        if (stale()) return;
        v.replaceChildren(table([t('a.h.channel'), t('ch.topic'), t('a.h.members'), t('a.tab.messages'), t('a.h.actions')], rooms.map((r) => [
          el('span', { textContent: '#' + r.name }),
          el('span', { textContent: r.topic }),
          el('span', { textContent: String(r.members) }),
          el('span', { textContent: String(r.messages) }),
          el('span', { className: 'acts' },
            btn(t('a.edittopic'), async () => {
              const topic = await askText(t('a.p.topic'), { value: r.topic });
              if (topic !== null) await call('PATCH', `/api/admin/rooms/${r.id}`, { topic });
            }),
            r.protected ? badge(t('a.b.default')) : btn(t('delete'), async () => {
              if (confirm(t('a.c.delch', { n: r.name }))) await call('DELETE', `/api/admin/rooms/${r.id}`);
            }, true)),
        ])));
      } else if (tab === 'messages') {
        $('#note').textContent = t('a.note.msgs');
        const msgs = await call('GET', '/api/admin/messages?q=' + q);
        if (stale()) return;
        v.replaceChildren(table([t('a.h.when'), t('a.h.channel'), t('a.h.user'), t('a.h.msg'), ''], msgs.map((m) => [
          el('span', { textContent: fmt(m.created) }),
          el('span', { textContent: '#' + m.channel }),
          el('span', { textContent: '@' + m.username }),
          el('span', { className: 'msgcell', textContent: m.body.slice(0, 300) }),
          btn(t('delete'), () => call('DELETE', `/api/admin/messages/${m.id}`), true),
        ])));
      } else {
        const log = await call('GET', '/api/admin/log');
        if (stale()) return;
        v.replaceChildren(table([t('a.h.when'), t('a.h.admin'), t('a.h.action'), t('a.h.target')], log.map((l) => [
          el('span', { textContent: fmt(l.created) }),
          el('span', { textContent: '@' + l.admin }),
          el('span', { textContent: l.action }),
          el('span', { textContent: l.target }),
        ])));
      }
    } catch (err) { if (err.status === 401 || err.status === 403) show('login'); else $('#note').textContent = err.message; }
  }

  I18N.onChange(() => updateLive(liveState));
  I18N.onChange(() => { if (!$('#panel').hidden) load(); });
  boot();
})();

(() => {
 const tabs=[...document.querySelectorAll('.atab')];
 const stats=document.querySelector('#stats');
 const decorate=()=>{
   stats.querySelectorAll('.stat:not(:has(svg))').forEach((card,i)=>{
     card.insertAdjacentHTML('afterbegin',DCI.s(['users','story','lock','chat','user','send','folder'][i]));
   });
 };
 new MutationObserver(decorate).observe(stats,{childList:true});
 const update=()=>tabs.forEach((button,i)=>{
   if(!button.querySelector('svg')) button.insertAdjacentHTML('afterbegin',DCI.s(['users','chat','send','chart'][i]));
   button.setAttribute('role','tab');
   button.setAttribute('aria-selected',String(button.classList.contains('active')));
 });
 update();
 new MutationObserver(update).observe(document.querySelector('.atabs'),{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
})();
