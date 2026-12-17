'use strict';
(() => {
  const { $, h, ico, api, toast, state, t, openDialog, openRoom, jumpTo } = window.DC;
  const bell = $('#notifyBtn');
  const badge = $('#notifyCount');
  let view = null;
  let timer;
  let sequence = 0;
  let entries = [], unread = 0;

  function preferences() {
    const key = 'dc-desktop-notifications-' + state.me?.id;
    return {
      get() { try { return localStorage.getItem(key) === '1'; } catch { return false; } },
      set(enabled) { try { localStorage.setItem(key, enabled ? '1' : '0'); } catch { /* optional */ } },
    };
  }

  function desktop(message, tag) {
    if(window.Ultra?.focused()||window.Suite?.quiet())return;
    if (!document.hidden && document.hasFocus() || !preferences().get() || window.Notification?.permission !== 'granted') return;
    try {
      const item = new Notification('DarkChat', { body: message, tag, icon: '/DarkChat-Ice-Icon.png' });
      item.onclick = () => { window.focus(); item.close(); };
    } catch { /* in-app inbox remains available */ }
  }

  function describe(entry) {
    return t(entry.kind === 'dm' ? 'notify.dm' : 'notify.mention', { name: entry.author });
  }
  function display(data) {
    entries = data.entries;
    unread = data.unread;
    badge.textContent = data.unread > 99 ? '99+' : String(data.unread);
    badge.hidden = !data.unread;
    render();
  }
  async function pull() {
    if (!state.me) return;
    const current = ++sequence;
    const user = state.me.id;
    try {
      const data = await api('GET', '/api/notifications');
      if (sequence === current && state.me?.id === user) display(data);
    } catch { /* reconnect refreshes the inbox */ }
  }
  function queue() {
    clearTimeout(timer);
    timer = setTimeout(pull, 100);
  }

  async function mark(body) {
    const current = ++sequence;
    const data = await api('POST', '/api/notifications', body);
    if (current === sequence && state.me) display(data);
  }
  function render() {
    if (!view) return;
    const { list, permission, read } = view;
    permission.textContent = t(preferences().get() ? 'notify.desktop.off' : 'notify.desktop.on');
    read.textContent = t('notify.readall');
    read.disabled = !unread;
    list.replaceChildren(...(entries.length ? entries.map((entry) => h('button', {
      class: 'notice-item' + (entry.seen ? '' : ' unread'), type: 'button',
      onclick: async () => {
        try {
          await mark({ id: entry.id });
          view?.dialog.close();
          await openRoom(entry.room);
          await jumpTo(entry.message);
        } catch (error) { toast(error.message); }
      },
    }, ico(entry.kind === 'dm' ? 'chat' : 'bell'), h('span', {},
      h('b', {}, describe(entry)),
      h('small', {}, new Date(entry.created).toLocaleString(I18N.locale)))))
      : [h('p', { class: 'empty-note' }, t('notify.empty'))]));
  }

  bell.addEventListener('click', () => {
    const list = h('div', { class: 'notice-list' });
    const permission = h('button', { class: 'ghost', type: 'button', onclick: async () => {
      const pref = preferences();
      if (pref.get()) pref.set(false);
      else {
        try {
          if (!window.Notification || !window.isSecureContext || await Notification.requestPermission() !== 'granted') {
            toast(t('notify.denied'));
            return;
          }
          pref.set(true);
        } catch { toast(t('notify.denied')); }
      }
      render();
    } });
    const read = h('button', { class: 'ghost', type: 'button', onclick: () => mark({ all: true }).catch((error) => toast(error.message)) });
    const dialog = openDialog(t('notify'), h('div', { class: 'notice-controls' }, read, permission), list);
    view = { dialog, list, permission, read };
    dialog.addEventListener('close', () => { if (view?.dialog === dialog) view = null; });
    render();
    pull();
  });

  I18N.onChange(render);
  document.addEventListener('dc:signout', () => {
    clearTimeout(timer);
    sequence += 1;
    view?.dialog.close();
    entries = [];
    unread = 0;
    badge.hidden = true;
  });
  window.NotificationCenter = {
    sync: queue,
    receive(entry) { desktop(describe(entry), 'darkchat-room-' + entry.room); queue(); },
    incoming(call) { desktop(t('notify.call'), 'darkchat-call-' + call.id); },
  };
})();
