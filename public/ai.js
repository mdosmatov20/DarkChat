'use strict';
/**
 * DarkAI drawer: private assistant conversation that slides in from the right.
 * Talks to /api/ai (see ai.js on the server). Everything is rendered with DOM
 * nodes / textContent, never innerHTML, so model output cannot inject markup.
 * Shortcut: Ctrl/Cmd + J toggles the drawer.
 */
(() => {
  const { $, h, ico, api, toast, state, t, reduceMotion, linkify, openDialog, roomTitle } = window.DC;

  let fast,stop,time,connection,current;
  const tr=I18N.pick;
  function statusGemini(enabled){
    connection.textContent=enabled?tr('● Gemini saved','● Ключ сохранён','● Gemini saqlandi'):tr('No Gemini key','Нет ключа','Gemini ulanmagan');
    connection.dataset.on=String(enabled);
    const keyButton=el.querySelector('.ai-key');
    if(keyButton)keyButton.textContent=enabled?tr('API key','Ключ API','API kaliti'):tr('Connect Gemini','Подключить Gemini','Gemini ulash');
    fast.disabled=!enabled||busy||humanizeOn;
  }
  window.addEventListener('gemini-change',()=>{loaded=false;if(open&&!busy)load()});
  document.addEventListener('dc:signout',()=>current?.abort());
  let el, listEl, input, form, sub, ctxBtn, ctxTag, chipsEl, scrim, humanizeBtn, humanizeNote, sendBtn, threadSelect, threadBar, contextSelect, settingsBtn;
  let open = false, loaded = false, busy = false, ctxOn = false, mode = 'offline', model = null, hideTimer, humanizeOn = false;

  let threads = [], activeThread = null, loading = false, canConfigure = false, loadSequence = 0, contextRoom = null;

  /* ---------- tiny, safe markdown: **bold**, `code`, - lists, ``` fences, links ---------- */
  function inline(text) {
    const out = [];
    const re = /(`[^`\n]+`|\*\*[^*\n]+\*\*)/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push(...linkify(text.slice(last, m.index)));
      const tok = m[0];
      out.push(tok[0] === '`' ? h('code', {}, tok.slice(1, -1)) : h('strong', {}, tok.slice(2, -2)));
      last = m.index + tok.length;
    }
    if (last < text.length) out.push(...linkify(text.slice(last)));
    return out;
  }
  function markdown(src) {
    const frag = document.createDocumentFragment();
    const parts = String(src).split(/```[^\n]*\n?/);
    parts.forEach((part, i) => {
      if (i % 2 === 1) { // fenced code
        if (part.trim()) frag.append(h('pre', {}, h('code', {}, part.replace(/\n$/, ''))));
        return;
      }
      let list = null, para = [];
      const flush = () => { if (para.length) { frag.append(h('p', {}, para.flatMap((l, k) => (k ? [h('br'), ...inline(l)] : inline(l))))); para = []; } };
      for (const line of part.split('\n')) {
        const b = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
        if (b) {
          flush();
          const ordered = /^\s*\d/.test(line);
          if (!list || list.ordered !== ordered) { list = { ordered, el: h(ordered ? 'ol' : 'ul') }; frag.append(list.el); }
          list.el.append(h('li', {}, inline(b[1])));
        } else if (!line.trim()) { flush(); list = null; }
        else { list = null; para.push(line); }
      }
      flush();
    });
    return frag;
  }

  /* ---------- typewriter reveal over the rendered text nodes ---------- */
  function typewrite(root, done) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) nodes.push([n, n.data]);
    const total = nodes.reduce((a, [, s]) => a + s.length, 0);
    if (reduceMotion() || total < 2) { done(); return; }
    for (const [node] of nodes) node.data = '';
    root.classList.add('typing-caret');
    const dur = Math.min(2600, 250 + total * 13);
    const t0 = performance.now();
    (function step(now) {
      const k = Math.min(1, (now - t0) / dur);
      let left = Math.floor(total * k);
      for (const [node, s] of nodes) {
        const take = Math.min(s.length, left);
        node.data = s.slice(0, take);
        left -= take;
        if (left <= 0) break;
      }
      stick();
      if (k < 1 && open) requestAnimationFrame(step);
      else { for (const [node, s] of nodes) node.data = s; root.classList.remove('typing-caret'); stick(); done(); }
    })(t0);
  }

  const lab = (node, text) => { node.title = text; node.setAttribute('aria-label', text); };
  const stick = () => { listEl.scrollTop = listEl.scrollHeight; };

  function copyText(text) {
    const ok = () => toast(t('copied'));
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, () => {});
    else {
      const ta = h('textarea', {}); ta.value = text; document.body.append(ta); ta.select();
      try { document.execCommand('copy'); ok(); } catch { /* ignore */ }
      ta.remove();
    }
  }

  function bubble(m, fresh) {
    if (m.role === 'user') return h('div', { class: 'ai-msg me' + (fresh ? ' enter' : '') }, h('div', { class: 'ai-bubble' }, linkify(m.body)));
    const body = h('div', { class: 'ai-bubble md' });
    body.append(markdown(m.body));
    const row = h('div', { class: 'ai-msg bot' + (fresh ? ' enter' : '') },
      h('span', { class: 'ai-av' }, ico('sparkles')),
      h('div', { class: 'ai-col' }, body,
        h('button', { class: 'ai-copy', title: t('copy'), 'aria-label': t('copy'), onclick: () => copyText(m.body) }, ico('copy'))));
    return { row, body };
  }
  function addMsg(m, animate) {
    const empty = listEl.querySelector('.ai-empty');
    if (empty) empty.remove();
    if (m.role === 'user') { const r = bubble(m, animate); listEl.append(r); stick(); return r; }
    const { row, body } = bubble(m, animate);
    listEl.append(row);
    if (animate) typewrite(body, () => {}); else stick();
    stick();
    return row;
  }
  const thinkingEl = () => h('div', { class: 'ai-msg bot enter thinking' },
    h('span', { class: 'ai-av' }, ico('sparkles')),
    h('div', { class: 'ai-bubble' }, h('span', { class: 'ai-think' }, t('ai.thinking')), h('span', { class: 'dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'))));

  function emptyState() {
    return h('div', { class: 'ai-empty' },
      h('div', { class: 'ai-hero' }, h('span', { class: 'ai-orb big' }, ico('sparkles'))),
      h('p', {}, t('ai.hello')));
  }

  /* ---------- static parts (rebuilt on language change) ---------- */
  const CHIPS = [
    ['sum', 'text', true], ['reply', 'pen', true], ['tr', 'lang', true], ['help', 'info', false], ['joke', 'laugh', false],
  ];
  function renderStatic() {
    if (!el) return;
    sub.textContent = mode === 'offline' ? t('ai.offline') : t('ai.online', { model: model || 'AI' });
    el.classList.toggle('offline', mode === 'offline');
    renderHumanize();
    lab($('#aiClose'), t('close'));
    lab($('#aiClear'), t('ai.clear'));
    lab($('#aiNew'), t('ai.thread.new'));
    lab($('#aiRename'), t('ai.thread.rename'));
    lab($('#aiDelete'), t('ai.thread.delete'));
    lab(settingsBtn, t('ai.config'));
    settingsBtn.hidden = !canConfigure;
    renderThreads();
    lab(ctxBtn, ctxOn ? t('ai.ctx.on') : t('ai.ctx'));
    const e = listEl.querySelector('.ai-empty');
    if (e) e.replaceWith(emptyState());
    chipsEl.replaceChildren(humanizeBtn, ...CHIPS.map(([k, icon, needsCtx]) =>
      h('button', { class: 'ai-chip', type: 'button', onclick: () => {
        if (busy) return;
        setHumanize(false);
        send(t('ai.p.' + k), needsCtx);
      } }, ico(icon), t('ai.chip.' + k))));
    updateCtxTag();
  }
  function renderHumanize() {
    const placeholder = t(humanizeOn ? 'ai.humanize.ph' : 'ai.ph');
    input.placeholder = placeholder;
    input.setAttribute('aria-label', placeholder);
    humanizeBtn.setAttribute('aria-pressed', String(humanizeOn));
    humanizeBtn.lastChild.textContent = t('ai.chip.humanize');
    humanizeNote.hidden = !humanizeOn || !loaded || mode !== 'offline';
    humanizeNote.textContent = humanizeNote.hidden ? '' : t('ai.humanize.offline');
    ctxBtn.hidden = humanizeOn;
    if(fast)fast.disabled=connection.dataset.on!=='true'||busy||humanizeOn;
    sendBtn.disabled = busy || loading || !loaded || (humanizeOn && mode === 'offline');
    threadSelect.disabled = busy || loading;
    for (const id of ['aiNew', 'aiRename', 'aiDelete', 'aiClear']) $(`#${id}`).disabled = busy || loading || !loaded;
  }
  function setHumanize(on) {
    humanizeOn = on;
    renderHumanize();
    updateCtxTag();
  }
  function renderThreads() {
    threadBar.hidden = !loaded && !threads.length;
    threadSelect.setAttribute('aria-label', t('ai.thread.select'));
    threadSelect.replaceChildren(...threads.map((thread) => new Option(thread.title || t('ai.thread.default'), String(thread.id))));
    if (activeThread) threadSelect.value = String(activeThread);
  }
  function updateCtxTag() {
    if (!ctxTag) return;
    const rooms = [...state.rooms.values()];
    ctxTag.hidden = humanizeOn || !ctxOn;
    const chosen = contextRoom ?? state.cur;
    const available = rooms.some((room) => room.id === chosen);
    contextSelect.setAttribute('aria-label', t('ai.context.choose'));
    contextSelect.replaceChildren(new Option(t('ai.context.none'), ''), ...rooms.map((room) => new Option(roomTitle(room), String(room.id))));
    contextSelect.value = available ? String(chosen) : '';
  }
  function setCtx(on) {
    ctxOn = on;
    ctxBtn.setAttribute('aria-pressed', String(on));
    ctxBtn.classList.toggle('on', on);
    ctxBtn.replaceChildren(ico(on ? 'chat-on' : 'chat'));
    lab(ctxBtn, on ? t('ai.ctx.on') : t('ai.ctx'));
    updateCtxTag();
  }

  /* ---------- build ---------- */
  function build() {
    scrim = h('div', { class: 'ai-scrim', hidden: true, onclick: () => close() });
    sub = h('small', {});
    listEl = h('div', { class: 'ai-list', 'aria-live': 'polite' });
    chipsEl = h('div', { class: 'ai-chips' });
    input = h('textarea', { rows: '1', maxlength: '2000', class: 'ai-input' });
    ctxBtn = h('button', { type: 'button', class: 'icon ai-ctx', onclick: () => setCtx(!ctxOn) }, ico('chat'));
    contextSelect = h('select', { class: 'ai-select', onchange: () => {
      contextRoom = contextSelect.value ? Number(contextSelect.value) : 0;
    } });
    ctxTag = h('label', { class: 'ai-ctxtag', hidden: true }, contextSelect);
    threadSelect = h('select', { class: 'ai-select', onchange: () => load(Number(threadSelect.value)) });
    threadBar = h('div', { class: 'ai-threadbar', hidden: true }, threadSelect,
      h('button', { id: 'aiNew', type: 'button', class: 'icon', onclick: () => editThread(true) }, ico('plus')),
      h('button', { id: 'aiRename', type: 'button', class: 'icon', onclick: () => editThread(false) }, ico('pen')),
      h('button', { id: 'aiDelete', type: 'button', class: 'icon', onclick: deleteThread }, ico('trash')));
    settingsBtn = h('button', { id: 'aiSettings', class: 'icon', type: 'button', onclick: settings, hidden: true }, ico('settings'));
    humanizeBtn = h('button', {
      class: 'ai-chip ai-humanize', type: 'button', onclick: () => {
        if (busy) return;
        setHumanize(!humanizeOn);
        if (matchMedia('(pointer:fine)').matches) input.focus();
      },
    }, ico('pen'), h('span'));
    humanizeNote = h('p', { class: 'ai-humanize-note', role: 'status', hidden: true });
    sendBtn = h('button', { type: 'submit', class: 'ai-send', 'aria-label': t('send'), title: t('send') }, ico('send'));
    form = h('form', { class: 'ai-form' }, ctxTag, humanizeNote, h('div', { class: 'ai-row' }, ctxBtn, input, sendBtn));
    fast=h('button',{type:'button','aria-pressed':'false',onclick:()=>fast.setAttribute('aria-pressed',String(fast.getAttribute('aria-pressed')!=='true'))},tr('⚡ Fast','⚡ Быстро','⚡ Tezkor'));
    fast.title=tr('Last 4 messages, shorter answers','4 сообщения, краткий ответ','Oxirgi 4 ta xabar va qisqa javob');
    time=h('span',{class:'ai-clock'});
    connection=h('span',{class:'ai-connection'});
    stop=h('button',{type:'button',hidden:true,onclick:()=>current?.abort()},tr('Stop','Стоп','To‘xtatish'));
    el = h('aside', { class: 'ai', hidden: true, role: 'dialog', 'aria-label': 'DarkAI' },
      h('header', { class: 'ai-head' },
        h('span', { class: 'ai-orb' }, ico('sparkles')),
        h('div', { class: 'ai-titles' }, h('b', {}, 'DarkAI'), sub),
        settingsBtn, h('button', { id: 'aiClear', class: 'icon', type: 'button', onclick: clearChat }, ico('trash')),
        h('button', { id: 'aiClose', class: 'icon', type: 'button', onclick: () => close() }, ico('x'))),
      threadBar,h('div',{class:'ai-live'},connection,fast,time,stop), listEl, chipsEl, form);
    document.body.append(scrim, el);

    const autosize = () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 120) + 'px'; };
    input.addEventListener('input', autosize);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (sendBtn.disabled || !input.value.trim()) return;
      const text = input.value;
      input.value = '';
      autosize();
      send(text, false, humanizeOn);
    });
    renderStatic();
  }

  /* ---------- actions ---------- */
  async function load(thread = activeThread) {
    const sequence = ++loadSequence;
    const owner = state.me?.id;
    loading = true;
    renderHumanize();
    try {
      const collection = await api('GET', '/api/ai/threads');
      const id = collection.threads.some((entry) => entry.id === thread) ? thread : collection.threads[0]?.id;
      const data = await api('GET', '/api/ai' + (id ? '?thread=' + id : ''));
      if (sequence !== loadSequence || state.me?.id !== owner) return;
      activeThread = data.thread;
      threads = collection.threads;
      mode = data.mode;
      statusGemini(data.gemini);
      model = data.model;
      canConfigure = data.owner;
      loaded = true;
      listEl.replaceChildren();
      if (!data.messages.length) listEl.append(emptyState());
      for (const message of data.messages) addMsg(message, false);
      renderStatic();
      stick();
    } catch (error) {
      if (sequence === loadSequence) { toast(error.message); renderThreads(); }
    } finally {
      if (sequence === loadSequence) { loading = false; renderHumanize(); }
    }
  }

  function editThread(create) {
    if (busy || loading) return;
    const title = h('input', { maxlength: '60', required: true, value: create ? '' : threads.find((thread) => thread.id === activeThread)?.title || '' });
    const button = h('button', { type: 'submit', class: 'primary' }, t('save'));
    const error = h('p', { class: 'err', role: 'alert' });
    const form = h('form', { class: 'modal-body' }, h('label', {}, t('ai.thread.name'), title), button, error);
    const dialog = openDialog(t(create ? 'ai.thread.new' : 'ai.thread.rename'));
    dialog.querySelector('.modal-body').replaceWith(form);
    title.focus();
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!title.value.trim() || button.disabled) return;
      button.disabled = true;
      try {
        const { thread } = await api(create ? 'POST' : 'PATCH', '/api/ai/threads' + (create ? '' : '/' + activeThread), { title: title.value });
        dialog.close();
        await load(thread.id);
      } catch (e) { error.textContent = e.message; }
      finally { button.disabled = false; }
    });
  }

  async function deleteThread() {
    if (busy || loading || !activeThread || !confirm(t('ai.thread.delete.confirm'))) return;
    try {
      await api('DELETE', '/api/ai/threads/' + activeThread);
      await load(null);
    } catch (error) { toast(error.message); }
  }

  async function developerKeys() {
    try {
      const list = h('div', { class: 'developer-key-list' });
      const endpoint = h('input', { readonly: true, value: location.origin + '/v1', onclick: (event) => event.currentTarget.select() });
      const secret = h('input', { readonly: true, autocomplete: 'off', onclick: (event) => event.currentTarget.select() });
      const secretBox = h('label', { hidden: true }, t('ai.dev.onetime'), secret);
      const name = h('input', { required: true, maxlength: '50', autocomplete: 'off' });
      const create = h('button', { type: 'submit', class: 'primary' }, t('ai.dev.create'));
      const status = h('p', { class: 'err', role: 'status' });
      const available = h('p', { class: 'empty-note' });
      const form = h('form', { class: 'developer-key-form' }, h('label', {}, t('ai.dev.label'), name), create);
      const dialog = openDialog(t('ai.dev.title'), h('label', {}, t('ai.dev.endpoint'), endpoint), available, form, secretBox, status, list);
      dialog.addEventListener('close', () => { secret.value = ''; });

      async function refresh() {
        const data = await api('GET', '/api/ai/keys');
        if (!dialog.open) return;
        available.textContent = t(data.enabled ? 'ai.dev.active' : 'ai.dev.enable');
        list.replaceChildren(...(data.keys.length ? data.keys.map((entry) => {
          const revoke = h('button', { type: 'button', class: 'ghost', onclick: async () => {
            if (!confirm(t('ai.dev.confirm'))) return;
            revoke.disabled = true;
            try {
              await api('DELETE', '/api/ai/keys/' + entry.id);
              if (secret.dataset.id === String(entry.id)) { secret.value = ''; secretBox.hidden = true; }
              await refresh();
            } catch (error) { status.textContent = error.message; }
            finally { revoke.disabled = false; }
          } }, t('ai.dev.revoke'));
          return h('div', { class: 'developer-key-item' }, h('span', {}, h('b', {}, entry.label), h('small', {}, entry.prefix + '…')), revoke);
        }) : [h('p', { class: 'empty-note' }, t('ai.dev.empty'))]));
      }
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (create.disabled || !name.value.trim()) return;
        create.disabled = true;
        status.textContent = '';
        try {
          const data = await api('POST', '/api/ai/keys', { label: name.value });
          if (!dialog.open) return;
          name.value = '';
          secret.value = data.key;
          secret.dataset.id = data.entry.id;
          secretBox.hidden = false;
          secret.focus();
          secret.select();
          await refresh();
        } catch (error) { status.textContent = error.message; }
        finally { create.disabled = false; }
      });
      await refresh();
    } catch (error) { toast(error.message); }
  }

  async function settings() {
    if (!canConfigure) return;
    try {
      const config = await api('GET', '/api/ai/config');
      const provider = h('select', { 'aria-label': t('ai.config.provider') });
      for (const [key, label] of [['offline', t('ai.config.offline')], ['ollama', t('ai.config.ollama')], ['openai', 'OpenAI-compatible'], ['anthropic', 'Anthropic']]) {
        provider.append(new Option(label, key));
      }
      provider.value = config.provider;
      const host = h('select', { 'aria-label': t('ai.config.base') }, config.bases.map((url) => h('option', { value: url }, url)));
      host.value = config.bases.includes(config.base) ? config.base : config.defaults.openai.base;
      const model = h('input', { maxlength: '150', value: config.model || '', autocomplete: 'off' });
      const secret = h('input', {
        type: 'password', maxlength: '2048', autocomplete: 'new-password',
        placeholder: ['openai', 'anthropic'].includes(config.provider) ? t('ai.config.keep') : '',
      });
      const hostLabel = h('label', {}, t('ai.config.base'), host);
      const modelLabel = h('label', {}, t('ai.config.model'), model);
      const secretLabel = h('label', {}, t('ai.config.key'), secret);
      const localNote = h('p', { class: 'empty-note' }, t('ai.config.ollama.help'));
      const error = h('p', { class: 'err', role: 'alert' });
      const save = h('button', { class: 'primary', type: 'submit' }, t('save'));
      const keys = h('button', { type: 'button', class: 'ghost', onclick: developerKeys }, ico('settings'), ' ', t('ai.dev.title'));
      const form = h('form', { class: 'modal-body ai-config-form' }, h('label', {}, t('ai.config.provider'), provider), hostLabel, modelLabel, secretLabel, localNote, save, keys, error);
      const dialog = openDialog(t('ai.config'));
      dialog.querySelector('.modal-body').replaceWith(form);

      function toggle() {
        hostLabel.hidden = provider.value !== 'openai';
        modelLabel.hidden = provider.value === 'offline';
        secretLabel.hidden = !['openai', 'anthropic'].includes(provider.value);
        localNote.hidden = provider.value !== 'ollama';
        model.required = provider.value !== 'offline';
      }
      provider.addEventListener('change', () => {
        model.value = provider.value === config.provider ? config.model || '' : config.defaults[provider.value]?.model || '';
        secret.value = '';
        toggle();
      });
      toggle();
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (save.disabled) return;
        save.disabled = true;
        try {
          await api('PATCH', '/api/ai/config', { provider: provider.value, base: host.value, model: model.value, key: secret.value });
          secret.value = '';
          dialog.close();
          await load();
        } catch (e) { error.textContent = e.message; }
        finally { save.disabled = false; }
      });
    } catch (error) { toast(error.message); }
  }
  async function send(text, forceCtx, rewrite = false, retryRoom = undefined) {
    text = String(text || '').trim();
    if (!text || busy || loading || !activeThread || !state.me) return;
    const userId = state.me.id;
    busy = true;
    renderHumanize();
    form.classList.add('busy');
    const useCtx = retryRoom!==undefined?retryRoom:!rewrite && (forceCtx || ctxOn) ? contextRoom ?? state.cur : null;
    if (forceCtx && !ctxOn) setCtx(true);
    const mine = addMsg({ role: 'user', body: text }, true);
    const thinking = thinkingEl();
    listEl.append(thinking); stick();
    const ctrl=current=new AbortController(),start=performance.now();
    const quick=fast.getAttribute('aria-pressed')==='true'&&!rewrite;
    const tick=()=>time.textContent=((performance.now()-start)/1000).toFixed(1)+' s';
    tick();const timer=setInterval(tick,200);stop.hidden=false;
    let partial='',short=false;
    const preview=h('div',{class:'ai-bubble ai-delta'});
    const errorText={
      timeout:tr('Timeout','Время истекло','Kutish vaqti tugadi'),
      quota:tr('Limit reached. Try later','Лимит исчерпан','Limit tugadi. Keyinroq urining'),
      key:tr('Check API key','Проверьте ключ','Kalitni tekshiring'),
      model:tr('Check the model','Проверьте модель','Modelni tekshiring'),
      incomplete:tr('Incomplete response','Неполный ответ','Javob to‘liq kelmadi')
    };
    try {
      const payload = rewrite
        ? { text, thread: activeThread, action: 'humanize', lang: I18N.lang }
        : { text, thread: activeThread, context: useCtx || null, lang: I18N.lang, tz: Intl.DateTimeFormat().resolvedOptions().timeZone };
      const response=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,stream:true,quick}),signal:ctrl.signal});
      let d;
      if(response.headers.get('content-type')?.includes('ndjson')){
        let rest='';
        for await(const chunk of response.body.pipeThrough(new TextDecoderStream())){
          rest+=chunk;
          const lines=rest.split('\n');rest=lines.pop();
          for(const line of lines){
            if(!line)continue;
            const event=JSON.parse(line);
            if(event.error){connection.textContent=tr('Check Gemini','Проверить Gemini','Gemini xatosi');throw Error(errorText[event.error])}
            if(event.retry)connection.textContent=tr('Retrying…','Повтор…','Qayta urinish…');
            if(event.text){
              if(!partial){thinking.lastChild.replaceWith(preview);thinking.classList.remove('thinking');connection.textContent=tr('● Connected','● На связи','● Ulangan')}
              partial+=event.text;preview.append(document.createTextNode(event.text));stick()
            }
            if(event.short)short=true;
            if(event.done)d=event.done;
          }
        }
        if(!d)throw Error(errorText.incomplete);
      }else{
        d=await response.json();
        if(!response.ok)throw Error(I18N.err(d.error||'Request failed'))
      }
      thinking.remove();
      if (state.me?.id === userId && mine.isConnected) {addMsg(d.reply,false);if(short)toast(tr('Length limit','Лимит длины','Javob uzunligi chegarasiga yetdi'))}
    } catch (e) {
      thinking.remove();
      if (state.me?.id === userId && mine.isConnected) {
        mine.remove();
        if (!input.value) input.value = text;
        const note=ctrl.signal.aborted?tr('Stopped','Остановлено','To‘xtatildi'):e.message;
        const retry=h('button',{type:'button',class:'ai-retry',onclick:()=>{
          if(busy||loading||!mineRetry.isConnected)return;
          if(input.value===text)input.value='';
          mineRetry.remove();send(text,forceCtx,rewrite,useCtx)
        }},tr('Retry','Повторить','Qayta urinish'));
        const mineRetry=h('div',{class:'ai-failed'},h('span',{},text.slice(0,42)+(text.length>42?'…':'')+' · '+note),retry);
        listEl.append(mineRetry);stick();
        if (!listEl.children.length) listEl.append(emptyState());
      }
    } finally {
      clearInterval(timer);tick();stop.hidden=true;current=null;
      busy = false;
      if(!loaded&&open&&state.me?.id===userId)load();
      renderHumanize();
      form.classList.remove('busy');
      if (open && matchMedia('(pointer:fine)').matches) input.focus();
    }
  }
  async function clearChat() {
    if (!activeThread || busy || loading || !confirm(t('ai.clear.confirm'))) return;
    try { await api('DELETE', '/api/ai?thread=' + activeThread); listEl.replaceChildren(emptyState()); } catch (e) { toast(e.message); }
  }

  function openAI() {
    if (!state.me) return;
    if (!el) build();
    if (open) return;
    open = true;
    clearTimeout(hideTimer);
    el.hidden = false; scrim.hidden = false;
    void el.offsetWidth;
    el.classList.add('show'); scrim.classList.add('show');
    document.body.classList.add('ai-open');
    $('#aiBtn').classList.add('active');
    updateCtxTag();
    if (!loaded) { listEl.replaceChildren(emptyState()); load(); } else stick();
    if (matchMedia('(pointer:fine)').matches) setTimeout(() => input.focus(), 260);
  }
  function close() {
    if (!open) return;
    open = false;
    el.classList.remove('show'); scrim.classList.remove('show');
    document.body.classList.remove('ai-open');
    $('#aiBtn').classList.remove('active');
    hideTimer = setTimeout(() => { el.hidden = true; scrim.hidden = true; }, reduceMotion() ? 0 : 340);
  }
  const toggle = () => (open ? close() : openAI());

  window.DC.openAI = openAI;
  $('#aiBtn').addEventListener('click', toggle);
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); toggle(); }
    else if (e.key === 'Escape' && open && !document.querySelector('dialog[open]')) close();
  });
  I18N.onChange(() => renderStatic());

  // switching rooms updates the "Reading: #room" tag
  new MutationObserver(() => updateCtxTag()).observe($('#roomTitle'), { childList: true, characterData: true, subtree: true });
  // signing out resets the drawer so the next account never sees stale history
  new MutationObserver(() => {
    if (!$('#auth').hidden) {
      current?.abort();if(time)time.textContent='';if(fast)fast.setAttribute('aria-pressed','false');close();
      loaded = false;
      loading = false;
      loadSequence += 1;
      canConfigure = false;
      activeThread = contextRoom = null;
      threads = [];
      ctxOn = false;
      if (el) {
        setCtx(false);
        setHumanize(false);
        input.value = '';
        input.dispatchEvent(new Event('input'));
        listEl.replaceChildren();
      }
    }
  }).observe($('#auth'), { attributes: true, attributeFilter: ['hidden'] });
})();
