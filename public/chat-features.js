'use strict';
(() => {
  const { $, h, ico, api, toast, state, t, cur, linkify, openDialog, openRoom, jumpTo, addMessage, avatar, roomTitle } = window.DC;
  const path = (id, download = false) => '/api/media/' + encodeURIComponent(id) + (download ? '?download=1' : '');
  const formats = [['bold', '**'], ['italic', '*'], ['strike', '~~'], ['code', '`'], ['spoiler', '||']];

  function action(icon, key, handler, text = false) {
    return h('button', { class: 'icon', type: 'button', title: t(key), 'aria-label': t(key), onclick: handler }, ico(icon), text ? t(key) : null);
  }

  function formatText(body, formatted, depth = 0) {
    if (!formatted || depth >= 5) return linkify(body);
    const tokens = /(\*\*\*[^*\n]+\*\*\*|\*\*[^*\n]+\*\*|\*[^*\n]+\*|~~[^\n]+?~~|`[^`\n]+`|\|\|[^\n]+?\|\|)/g;
    const parts = [];
    let previous = 0;
    for (const match of body.matchAll(tokens)) {
      const token = match[0];
      const key = token.startsWith('***') ? '***' : token.startsWith('**') ? '**' : token.startsWith('~~') ? '~~' : token.startsWith('||') ? '||' : token[0];
      parts.push(...linkify(body.slice(previous, match.index)));
      const value = token.slice(key.length, -key.length);
      if (key === '||') {
        const label = h('span', { 'aria-hidden': 'true' }, value);
        const button = h('button', {
          class: 'spoiler', type: 'button', 'aria-label': t('spoiler'), 'aria-expanded': 'false',
          onclick: () => {
            const revealed = button.classList.toggle('revealed');
            button.setAttribute('aria-expanded', String(revealed));
            button.setAttribute('aria-label', revealed ? value : t('spoiler'));
            label.setAttribute('aria-hidden', String(!revealed));
          },
        }, label);
        parts.push(button);
      } else if (key === '***') {
        parts.push(h('strong', {}, h('em', {}, formatText(value, true, depth + 1))));
      } else {
        const tag = { '**': 'strong', '*': 'em', '~~': 's', '`': 'code' }[key];
        parts.push(h(tag, {}, tag === 'code' ? value : formatText(value, true, depth + 1)));
      }
      previous = match.index + token.length;
    }
    parts.push(...linkify(body.slice(previous)));
    return parts;
  }

  function snippet(body, formatted) {
    return formatted ? body.replace(/\|\|[^\n]*?(?:\|\||$)/g, t('spoiler')) : body;
  }

  function searchSnippet(message, term) {
    const name = message.assets?.find((file) => file.name.toLowerCase().includes(term.toLowerCase()))?.name;
    return name || snippet(message.body, message.formatted) || message.assets?.[0]?.name || '';
  }

  function toolbar(input, onFormat) {
    return h('div', { class: 'format-tools', role: 'group', 'aria-label': t('format') },
      formats.map(([icon, marker]) => action(icon, icon, () => {
        const start = input.selectionStart;
        const end = input.selectionEnd;
        const selected = input.value.slice(start, end);
        const opening = input.value.slice(start - marker.length, start);
        const closing = input.value.slice(end, end + marker.length);
        if (start >= marker.length && opening === marker && closing === marker) {
          input.setRangeText(selected, start - marker.length, end + marker.length, 'select');
        } else if (input.value.length + marker.length * 2 <= input.maxLength) {
          input.setRangeText(marker + selected + marker, start, end, 'end');
          input.setSelectionRange(start + marker.length, end + marker.length);
        } else return;
        onFormat?.();
        input.focus();
        input.dispatchEvent(new Event('input', { bubbles: true }));
      })));
  }

  function readableSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return Math.ceil(bytes / 1024) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  const fileLimit = 1024 ** 3;
  async function upload(file, image = false, onProgress) {
    if (file.size > (image ? 5 * 1024 * 1024 : fileLimit)) throw new Error(I18N.err('File is too large'));
    const query = new URLSearchParams({ name: file.name, kind: image ? 'image' : 'file' });
    return new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open('POST', '/api/media?' + query);
      request.setRequestHeader('Content-Type', 'application/octet-stream');
      request.responseType = 'json';
      request.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress?.(event.loaded, event.total);
      };
      request.onload = () => {
        if (request.status === 201 && request.response?.id) resolve(request.response.id);
        else reject(new Error(I18N.err(request.response?.error || (request.status === 413 ? 'File is too large' : 'Request failed'))));
      };
      request.onerror = request.onabort = () => reject(new Error(I18N.err('Upload interrupted')));
      request.send(file);
    });
  }

  async function withUploads(files, image, run, onProgress) {
    const staged = [];
    try {
      const size = files.reduce((sum, file) => sum + file.size, 0);
      let offset = 0;
      for (const file of files) {
        staged.push(await upload(file, image, (loaded) => onProgress?.((offset + loaded) / size)));
        offset += file.size;
      }
      return await run(staged);
    } catch (error) {
      await Promise.allSettled(staged.map((id) => api('DELETE', path(id))));
      throw error;
    }
  }

  function download(file, iconOnly = true) {
    return h('a', {
      class: iconOnly ? 'icon file-download' : 'ghost file-download',
      href: path(file.id, true), download: file.name, title: t('download'), 'aria-label': t('download') + ' ' + file.name,
    }, ico('download'), iconOnly ? null : t('download'));
  }

  function preview(file, video) {
    const media = video
      ? h('video', { src: path(file.id), controls: true, playsinline: true, preload: 'metadata' })
      : h('img', { src: path(file.id), alt: file.name });
    const dialog = openDialog(file.name, h('div', { class: 'lightbox-stage' }, media), download(file, false));
    dialog.classList.add('lightbox');
    dialog.addEventListener('close', () => { if (video) media.pause(); });
  }

  function filesView(files) {
    return h('div', { class: 'message-files' }, files.map((file) => {
      const image = file.mime.startsWith('image/');
      const video = file.mime.startsWith('video/');
      const name = h('span', { class: 'file-name' }, h('b', {}, file.name), h('small', {}, readableSize(file.size)));
      const fileCard = h('div', { class: 'file-meta' }, ico(image ? 'image' : video ? 'video' : 'file'), name, download(file));
      if(video&&file.name.startsWith('round-'))return h('video',{src:path(file.id),controls:true,playsinline:true,preload:'metadata',class:'round-video'});
      if(file.mime.startsWith('audio/'))return h('div',{class:'audio-card'},fileCard,h('audio',{controls:true,preload:'none',src:path(file.id)}),h('button',{type:'button',onclick:()=>window.Studio.voice(file.id)},I18N.pick('Transcribe','Расшифровать','Matnga aylantirish')));
      if (!image && !video) return fileCard;
      const content = image
        ? h('img', { src: path(file.id), alt: '', loading: 'lazy', decoding: 'async' })
        : h('video', { src: path(file.id), muted: true, playsinline: true, preload: 'metadata', tabindex: '-1', 'aria-hidden': 'true' });
      if (video) content.muted = true;
      if(image&&file.name.startsWith('spoiler-')){
       content.classList.add('eco-blur');
       const cover=h('button',{type:'button',class:'media-preview','aria-label':'Spoylerni ochish',onclick:()=>{if(content.classList.contains('eco-blur'))content.classList.remove('eco-blur');else preview(file,false)}},content);
       return h('div',{class:'file-card'},cover,fileCard);
      }
      return h('div', { class: 'file-card' },
        h('button', { type: 'button', class: 'media-preview', 'aria-label': t('preview') + ' ' + file.name, onclick: () => preview(file, video) }, content,
          h('span', { class: 'media-open' }, ico(video ? 'play' : 'expand'))),
        fileCard);
    }));
  }

  const fileChooser = h('input', { type: 'file', multiple: true, hidden: true });
  const drafts = new Map();
  const busyRooms = new Set();
  const uploads = new Map();
  const queued = h('div', { class: 'upload-queue', hidden: true });
  const input = $('#input');
  const formatHost = $('#formatHost');
  const sendBtn = $('#sendBtn');
  const toggleFormat = $('#formatBtn');
  const progress = h('progress', { class: 'chat-upload-progress', max: '100', hidden: true });
  const progressText = h('small', { class: 'chat-upload-caption', hidden: true, role: 'status' });
  $('#composerExtras').after(queued, progress, progressText);
  function renderProgress() {
    const percent = uploads.get(state.cur);
    progress.hidden = progressText.hidden = percent === undefined;
    if (percent !== undefined) {
      progress.value = percent;
      progress.setAttribute('aria-label', t('upload.progress', { n: percent }));
      progressText.textContent = t('upload.progress', { n: percent });
    }
  }
  document.body.append(fileChooser);

  function renderQueue() {
    const room = state.cur;
    const files = drafts.get(room) || [];
    const busy = busyRooms.has(room);
    queued.hidden = !files.length;
    renderProgress();
    $('#attachBtn').disabled = sendBtn.disabled = busy;
    queued.replaceChildren(...files.map((file, index) => h('span', { class: 'upload-chip' },
      ico('file'), h('span', {}, file.name), action('x', 'remove.file', () => {
        if (busyRooms.has(room)) return;
        files.splice(index, 1);
        renderQueue();
      }))));
  }

  $('#attachBtn').addEventListener('click', () => {
    if (state.cur && !busyRooms.has(state.cur)) fileChooser.click();
  });
  fileChooser.addEventListener('change', () => {
    if (!state.cur) return;
    const files = drafts.get(state.cur) || [];
    for (const file of fileChooser.files) {
      if (files.length === 4) { toast(t('files.max')); break; }
      if (!file.size || file.size > fileLimit) {
        toast(I18N.err(file.size ? 'File is too large' : 'File is empty'));
        continue;
      }
      files.push(file);
    }
    fileChooser.value = '';
    drafts.set(state.cur, files);
    renderQueue();
  });

  async function send(room, payload) {
    const files = drafts.get(room) || [];
    if (busyRooms.has(room) || !payload.body && !files.length) return;
    const owner = state.me?.id;
    busyRooms.add(room);
    if (files.length) uploads.set(room, 0);
    renderQueue();
    try {
      const msg = await withUploads(files, false, (ids) => api('POST', `/api/rooms/${room}/messages`, { ...payload, ...(ids.length ? { assets: ids } : {}) }), (fraction) => {
        if (state.me?.id !== owner) return;
        const percent = Math.floor(fraction * 100);
        if (uploads.get(room) !== percent) { uploads.set(room, percent); renderProgress(); }
      });
      if (state.me?.id === owner) {
        drafts.delete(room);
        return msg;
      }
    } finally {
      busyRooms.delete(room);
      uploads.delete(room);
      renderQueue();
    }
  }

  toggleFormat.addEventListener('click', () => {
    formatHost.hidden = !formatHost.hidden;
    toggleFormat.setAttribute('aria-expanded', String(!formatHost.hidden));
  });
  function updateLanguage() {
    formatHost.replaceChildren(toolbar(input));
    renderQueue();
  }
  updateLanguage();
  I18N.onChange(updateLanguage);

  function pollButton(message, option, index, total) {
    const poll = message.poll;
    const percent = total ? Math.round(poll.counts[index] / total * 100) : 0;
    const bar = h('span', { class: 'poll-fill', 'aria-hidden': 'true' });
    bar.style.setProperty('--poll-width', percent + '%');
    const label = new Intl.NumberFormat(I18N.lang, { style: 'percent' }).format(percent / 100);
    return h('button', {
      class: 'poll-option', type: 'button', 'aria-pressed': poll.choice === index ? 'true' : 'false',
      'data-poll-option': index,
      onclick: async () => {
        if (votePending.has(message.id)) return;
        votePending.add(message.id);
        try { await api('POST', `/api/messages/${message.id}/vote`, { choice: message.poll.choice === index ? null : index }); }
        catch (error) { toast(error.message); }
        finally { votePending.delete(message.id); }
      },
    }, bar, h('span', {}, option), h('b', {}, label));
  }
  const votePending = new Set();
  function pollView(message) {
    const poll = message.poll;
    const total = poll.counts.reduce((a, b) => a + b, 0);
    return h('section', { class: 'poll-card', 'data-poll': message.id },
      h('span', { class: 'poll-type' }, ico('poll'), poll.anonymous?I18N.pick('Anonymous poll','Анонимный опрос','Anonim so‘rovnoma'):t('poll')),
      h('b', { class: 'poll-question' }, poll.question),
      h('div', { class: 'poll-options' }, poll.options.map((name, index) => pollButton(message, name, index, total))),
      h('small', { class: 'poll-total' }, t('poll.votes', { n: total })));
  }
  function applyPoll(data) {
    const message = state.msgs.get(data.room)?.find((message) => message.id === data.id);
    if (!message?.poll) return;
    message.poll.counts = data.counts;
    if (Object.hasOwn(data, 'choice')) message.poll.choice = data.choice;
    if (data.room !== state.cur) return;
    const card = $(`[data-poll="${data.id}"]`, $('#list'));
    const option = document.activeElement?.dataset.pollOption;
    if (!card) return;
    const focused = card.contains(document.activeElement);
    const update = pollView(message);
    card.replaceWith(update);
    if (focused && option !== undefined) $(`[data-poll-option="${option}"]`, update)?.focus({ preventScroll: true });
  }

  $('#pollBtn').addEventListener('click', () => {
    const room = state.cur;
    if (!room) return;
    const question = h('input', { required: true, maxlength: '180' });
    const anon=h('input',{type:'checkbox',checked:true});
    const options = h('div', { class: 'poll-fields' });
    const add = action('plus', 'poll.add', () => appendOption(), true);
    add.className = 'ghost inline-action';
    const error = h('p', { class: 'err', role: 'alert' });
    const submit = h('button', { type: 'submit', class: 'primary' }, t('poll.create'));
    const form = h('form', { class: 'modal-body' }, h('label', {}, t('poll.question'), question), options, add, h('label',{},anon,I18N.pick('Anonymous poll','Анонимный опрос','Anonim so‘rovnoma')), error, submit);
    const dialog = openDialog(t('poll.create'));
    dialog.querySelector('.modal-body').replaceWith(form);

    function reindex() {
      [...options.children].forEach((row, index) => {
        row.querySelector('label span').textContent = t('poll.option', { n: index + 1 });
        row.querySelector('button').hidden = options.children.length <= 2;
      });
      add.disabled = options.children.length >= 8;
    }
    function appendOption(focus = true) {
      const field = h('input', { maxlength: '80', required: true });
      const row = h('div', { class: 'poll-field' }, h('label', {}, h('span'), field),
        action('x', 'poll.remove', () => { row.remove(); reindex(); }));
      options.append(row);
      reindex();
      if (focus) field.focus();
    }
    appendOption(false);
    appendOption(false);
    question.focus();
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true;
      try {
        const poll = { anonymous:anon.checked,question: question.value, options: [...options.querySelectorAll('input')].map((field) => field.value) };
        addMessage(await api('POST', `/api/rooms/${room}/messages`, { poll }));
        dialog.close();
      } catch (e) { error.textContent = e.message; }
      finally { submit.disabled = false; }
    });
  });

  async function forwardTo(message, destination, dialog) {
    try {
      addMessage(await api('POST', `/api/rooms/${destination.id}/messages`, { forward: message.id }));
      dialog?.close();
      toast(t(destination.kind === 'saved' ? 'saved.confirm' : 'forward.confirm'));
    } catch (e) {
      toast(e.message);
      throw e;
    }
  }
  function forward(message) {
    const rows = h('div', { class: 'destination-list' });
    const rooms = [...state.rooms.values()].filter((room) => room.kind !== 'dm' || room.other)
      .sort((a, b) => Number(b.kind === 'saved') - Number(a.kind === 'saved'));
    const dialog = openDialog(t('forward'), rows);
    for (const room of rooms) {
      const destination = h('button', {
        type: 'button', class: 'pick',
        onclick: async () => {
          if (rows.querySelector(':disabled')) return;
          destination.disabled = true;
          try { await forwardTo(message, room, dialog); } catch { destination.disabled = false; }
        },
      }, room.other ? avatar(room.other, true) : h('span', { class: 'room-ico' }, ico(room.kind === 'saved' ? 'bookmark' : 'hash')),
      h('b', {}, roomTitle(room)));
      rows.append(destination);
    }
  }

  function profilePhoto(person) {
    return h('div', { class: 'profile-photo' },
      person.cover ? h('img', { class: 'profile-cover', src: path(person.cover), alt: '' }) : null,
      avatar(person, false));
  }
  function editProfile(person, onUpdate, onLogout) {
    const display = h('input', { maxlength: '30', required: true, value: person.display });
    const fields = ['avatar', 'cover'].map((key) => ({
      key, file: h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif' }),
      remove: h('input', { type: 'checkbox' }),
    }));
    const error = h('p', { role: 'alert', class: 'err' });
    const submit = h('button', { type: 'submit', class: 'primary' }, t('save'));
    const form = h('form', { class: 'modal-body profile-form' }, profilePhoto(person),
      h('label', {}, t('f.display'), display),
      fields.map(({ key, file, remove }) => h('div', { class: 'profile-image-field' }, h('label', {}, t('profile.' + key), file),
        person[key] ? h('label', { class: 'check-label' }, remove, t('remove.file')) : null)),
      error, submit, h('button', { class: 'ghost', type: 'button', id: 'logoutBtn', onclick: onLogout }, ico('logout'), t('signout')));
    const photoField = fields[0];
    let revision = 0;
    function previewAvatar() {
      const version = ++revision;
      const file = photoField.file.files[0];
      const slot = form.querySelector('.profile-photo .avatar');
      if (!file || photoField.remove.checked) {
        slot.replaceWith(avatar(photoField.remove.checked ? {...person,avatar:null} : person,false));
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        error.textContent = I18N.err('File is too large');
        return;
      }
      error.textContent = '';
      const reader = new FileReader();
      reader.onload = () => {
        if (version === revision && form.isConnected) slot.replaceWith(avatar(person,false,reader.result));
      };
      reader.readAsDataURL(file);
    }
    photoField.file.onchange = () => {photoField.remove.checked=false;previewAvatar()};
    photoField.remove.onchange = () => {if(photoField.remove.checked)photoField.file.value='';previewAvatar()};
    const dialog = openDialog(t('profile'));
    dialog.querySelector('.modal-body').replaceWith(form);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true;
      error.textContent = '';
      const present = fields.filter(({ file }) => file.files.length);
      try {
        await withUploads(present.map(({ file }) => file.files[0]), true, async (ids) => {
          const body = { display: display.value };
          for (const field of fields) if (field.remove.checked) body[field.key] = null;
          for (const [index, { key }] of present.entries()) body[key] = ids[index];
          const { user } = await api('PATCH', '/api/me', body);
          onUpdate(user);
        });
        dialog.close();
      } catch (e) { error.textContent = e.message; }
      finally { submit.disabled = false; }
    });
    return dialog;
  }

  $('#peerProfile').addEventListener('click', () => {
    const person = cur()?.other;
    if (person) openDialog(person.display, profilePhoto(person), h('p', {}, '@' + person.username));
  });
  function paintBackground(room) {
    const wall = $('#chatWall');
    const key = room?.background?.image || room?.background?.preset || '';
    if (wall.dataset.value === key) return;
    wall.dataset.value = key;
    wall.dataset.wall = room?.background?.preset || '';
    wall.replaceChildren(room?.background?.image ? h('img', { alt: '', src: path(key), decoding: 'async' }) : '');
  }
  $('#wallBtn').addEventListener('click', () => {
    const room = cur();
    if (!room) return;
    const choices = ['', 'aurora', 'dusk', 'ocean', 'sand'];
    const radio = choices.map((preset) => h('input', {
      type: 'radio', name: 'wall', value: preset, checked: (room.background?.preset || '') === preset,
    }));
    const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif' });
    const submit = h('button', { type: 'submit', class: 'primary' }, t('save'));
    const error = h('p', { role: 'alert', class: 'err' });
    const form = h('form', { class: 'modal-body' },
      h('div', { class: 'wall-options' }, choices.map((preset, i) => h('label', { class: 'wall-option' },
        radio[i], h('span', { class: 'wall-sample', 'data-wall': preset }), t('wall.' + (preset || 'default'))))),
      h('label', {}, t('wall.image'), file), error, submit);
    const dialog = openDialog(t('wall'));
    dialog.querySelector('.modal-body').replaceWith(form);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true;
      try {
        await withUploads([...file.files], true, async (ids) => {
          const preset = radio.find((entry) => entry.checked)?.value || '';
          const { background } = await api('PATCH', `/api/rooms/${room.id}/background`, { preset, image: ids[0] });
          const stored = state.rooms.get(room.id);
          if (stored) stored.background = background;
          paintBackground(cur());
        });
        dialog.close();
      } catch (e) { error.textContent = e.message; }
      finally { submit.disabled = false; }
    });
  });

  $('#roomSearch').addEventListener('click', () => {
    const room = cur();
    if (!room) return;
    const search = h('input', { type: 'search', placeholder: t('search.ph'), 'aria-label': t('search.ph'), maxlength: '60' });
    const results = h('div', { class: 'destination-list' });
    const dialog = openDialog(t('search.room'), search, results);
    let timeout;
    search.addEventListener('input', () => {
      clearTimeout(timeout);
      const term = search.value.trim();
      results.replaceChildren();
      if (term.length < 2) return;
      timeout = setTimeout(async () => {
        try {
          const rows = await api('GET', `/api/search?room=${room.id}&q=${encodeURIComponent(term)}`);
          if (!dialog.open || term !== search.value.trim()) return;
          results.replaceChildren(...(rows.length ? rows.map((row) => h('button', {
            class: 'result', type: 'button', onclick: async () => {
              dialog.close();
              if (state.cur !== room.id) await openRoom(room.id);
              await jumpTo(row.id);
            },
          }, h('small', {}, row.user.display), h('span', { class: 'snip' }, searchSnippet(row, term))))
            : [h('p', { class: 'empty-note' }, t('search.none'))]));
        } catch (e) { if (dialog.open) toast(e.message); }
      }, 220);
    });
    dialog.addEventListener('close', () => clearTimeout(timeout));
    search.focus();
  });

  window.ChatFeatures = {
    withUploads,path, formatText, snippet, searchSnippet, toolbar, filesView, pollView, applyPoll, forward, editProfile, paintBackground,
    send, hasDraft: (room) => Boolean(drafts.get(room)?.length), renderQueue,
    reset() { drafts.clear(); uploads.clear(); formatHost.hidden = true; toggleFormat.setAttribute('aria-expanded', 'false'); renderQueue(); },
  };
})();
