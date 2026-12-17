'use strict';
const { app, BrowserWindow, Menu, ipcMain, dialog, desktopCapturer, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const privatePartition = 'persist:darkchat';
const localPage = (name) => pathToFileURL(path.join(__dirname, name + '.html')).href;
const localIcon = path.join(__dirname, 'icon.png');
const allowedOrigin = (value) => {
  try {
    const url = new URL(String(value).trim());
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    return !url.username && !url.password && (url.protocol === 'https:' || loopback && url.protocol === 'http:') ? url.origin : null;
  } catch { return null; }
};

let origin = 'https://darkchat.buzz';
let window;
let picker;
let sources = [];
let resetAfterError = false;
const grants = new Set();

const configPath = () => path.join(app.getPath('userData'), 'server.json');

function focusApp() {
  if (!window) return;
  if (window.isMinimized()) window.restore();
  window.focus();
}

function localWindow(opts) {
  const result = new BrowserWindow({
    icon: localIcon, autoHideMenuBar: true, backgroundColor: '#10111b',
    ...opts,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  result.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  result.webContents.on('will-navigate', (event) => event.preventDefault());
  return result;
}

function closeMain() {
  if (window && !window.isDestroyed()) window.destroy();
}

function showSetup() {
  const previous = window;
  const setup = localWindow({ width: 560, height: 450, minWidth: 420, minHeight: 400, title: 'DarkChat • Server' });
  window = setup;
  if (previous && !previous.isDestroyed()) previous.destroy();
  setup.loadFile(path.join(__dirname, 'setup.html'));
  installMenu();
}

function showChat() {
  if (!origin) return showSetup();
  const previous = window;
  const target = new BrowserWindow({
    width: 1220, height: 810, minWidth: 410, minHeight: 520,
    title: 'DarkChat', icon: localIcon, backgroundColor: '#10111b',
    webPreferences: { partition: privatePartition, nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true },
  });
  window = target;
  if (previous && !previous.isDestroyed()) previous.destroy();
  target.webContents.on('will-navigate', (event) => {
    if (allowedOrigin(typeof event === 'string' ? event : event.url) !== origin) {
      event.preventDefault();
      openExternal(typeof event === 'string' ? event : event.url);
    }
  });
  target.webContents.on('will-redirect', (event) => {
    if (allowedOrigin(typeof event === 'string' ? event : event.url) !== origin) event.preventDefault();
  });
  target.webContents.setWindowOpenHandler(({ url }) => {
    if (allowedOrigin(url) === origin) target.loadURL(url).catch(() => {});
    else openExternal(url);
    return { action: 'deny' };
  });
  target.webContents.on('did-fail-load', (_event, code, _description, _url, mainFrame) => {
    if (!mainFrame || code === -3 || resetAfterError || window !== target) return;
    resetAfterError = true;
    dialog.showMessageBox(target, {
      type: 'warning', title: 'DarkChat', buttons: ['Change server address', 'Try again'],
      message: 'Serverga ulanib bo‘lmadi / Could not connect to the server.',
    }).then(({ response }) => {
      if (window !== target || target.isDestroyed()) return;
      if (response === 1) target.loadURL(origin).catch(() => {});
      else showSetup();
    }).finally(() => { resetAfterError = false; });
  });
  target.loadURL(origin).catch(() => {});
  installMenu();
}

function openExternal(value) {
  try {
    const url = new URL(value);
    if (['https:', 'http:'].includes(url.protocol)) shell.openExternal(url.href).catch(() => {});
  } catch { /* unsupported link */ }
}

function installMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'DarkChat', submenu: [
      { label: 'Server address…', click: showSetup },
      { label: 'Chat', enabled: Boolean(origin), click: showChat },
      { label: 'Admin panel', enabled: Boolean(origin), click: () => {
        if (window && allowedOrigin(window.webContents.getURL()) === origin) window.loadURL(origin + '/admin').catch(() => {});
        else { showChat(); window?.loadURL(origin + '/admin').catch(() => {}); }
      } },
      { type: 'separator' }, { role: 'quit' },
    ] },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' }] },
  ]));
}

function trustedPage(event, name, owner = window) {
  return owner && event.sender === owner.webContents && event.senderFrame?.url === localPage(name);
}

function setPermissions() {
  const chatSession = session.fromPartition(privatePartition);
  chatSession.setPermissionCheckHandler((contents, permission, requestingOrigin, details) =>
    contents === window?.webContents && details.isMainFrame && allowedOrigin(requestingOrigin) === origin
    && (permission === 'clipboard-sanitized-write' || grants.has(origin + '|' + permission)));
  chatSession.setPermissionRequestHandler((contents, permission, reply, details) => {
    const requesting = allowedOrigin(details.requestingUrl);
    if (!origin || contents !== window?.webContents || requesting !== origin || !details.isMainFrame) { reply(false); return; }
    if (permission === 'clipboard-sanitized-write') { reply(true); return; }
    if (!['media', 'notifications'].includes(permission)) { reply(false); return; }
    const key = origin + '|' + permission;
    if (grants.has(key)) { reply(true); return; }
    const target = window;
    dialog.showMessageBox(target, {
      type: 'question', title: 'DarkChat', buttons: ['Ruxsat berish / Allow', 'Bekor qilish / Cancel'],
      defaultId: 1, cancelId: 1, message: permission === 'media' ? 'Mikrofon yoki kameraga ruxsat berilsinmi?' : 'Bildirishnomalarga ruxsat berilsinmi?',
    }).then(({ response }) => {
      const accepted = response === 0 && target === window && requesting === origin;
      if (accepted) grants.add(key);
      reply(accepted);
    }).catch(() => reply(false));
  });
  chatSession.setDisplayMediaRequestHandler(async (request, reply) => {
    if (!origin || picker || !request.videoRequested || !request.userGesture || allowedOrigin(request.securityOrigin) !== origin
        || request.frame !== window?.webContents.mainFrame) { reply({}); return; }
    let selected;
    let finished = false;
    function complete(value) {
      if (finished) return;
      finished = true;
      sources = [];
      picker = null;
      reply(value ? { video: value } : {});
    }
    const owner = window;
    try {
      const chooser = localWindow({ parent: owner, modal: true, width: 660, height: 520, minWidth: 440, minHeight: 350, title: 'DarkChat • Ekran ulashish' });
      picker = chooser;
      chooser.on('closed', () => complete(window === owner ? selected : undefined));
      sources = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 200, height: 112 } });
      if (chooser.isDestroyed()) return;
      chooser.webContents.ipc.handle('selected-source', (event, id) => {
        if (!trustedPage(event, 'picker', chooser)) return;
        selected = sources.find((source) => source.id === id);
        chooser.close();
      });
      await chooser.loadFile(path.join(__dirname, 'picker.html'));
    } catch {
      if (picker && !picker.isDestroyed()) picker.close();
      complete();
    }
  });
}

ipcMain.handle('configured-url', (event) => trustedPage(event, 'setup') ? origin || '' : '');
ipcMain.handle('connect-server', (event, value) => {
  if (!trustedPage(event, 'setup')) return false;
  const validated = allowedOrigin(value);
  if (!validated) return false;
  fs.writeFileSync(configPath(), JSON.stringify({ origin: validated }), { mode: 0o600 });
  origin = validated;
  setTimeout(showChat, 0);
  return true;
});
ipcMain.handle('screen-sources', (event) => trustedPage(event, 'picker', picker) ? sources.map((source) => ({
  id: source.id, name: source.name, image: source.thumbnail.toDataURL(),
})) : []);

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', focusApp);
  app.whenReady().then(() => {
    app.setAppUserModelId('com.darkchat.desktop');
    try { origin = allowedOrigin(JSON.parse(fs.readFileSync(configPath(), 'utf8')).origin); } catch { /* initial setup */ }
    setPermissions();
    if (origin) showChat(); else showSetup();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', closeMain);
}
