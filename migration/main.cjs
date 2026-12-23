// Only this migration assistant goes on the old Windows GitHub feed.
// No capture code, private URLs, account tokens or installer are bundled.
const { app, BrowserWindow, dialog, shell, safeStorage } = require('electron');
const { autoUpdater } = require('electron-updater');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { fingerprint, validateRelease, installRelease } = require('../src/main/desktop-updates.cjs');
const packageId = 'screen-recorder-windows';
const origin = 'https://www.vexona.com';
autoUpdater.updateConfigPath = path.join(__dirname,'update.yml');
autoUpdater.autoInstallOnAppQuit = false;
autoUpdater.on('error', () => {});
let win;
function display(title, detail) {
  if (win.isDestroyed()) return;
  const html = '<!doctype html><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><style>body{background:#0e1814;color:#f5f8f4;font:16px/1.6 system-ui;margin:32px}b{color:#b7f488}h2{font-size:23px;margin:12px 0 6px}</style><b>Vexona · Screen Recorder</b><h2>' + title + '</h2>' + detail;
  return win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
}
async function run() {
  if (!app.requestSingleInstanceLock()) return app.quit();
  win = new BrowserWindow({ width: 560, height: 304, resizable: false, autoHideMenuBar: true,
    backgroundColor: '#0e1814', title: 'Screen Recorder update', webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
  win.removeMenu();
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.on('closed', () => app.quit());
  await display('Updates are moving to Vexona', 'Connect once to keep getting free Windows updates. Your recordings stay on this computer. You can close this window at any time.');
  const {response} = await dialog.showMessageBox(win, {title:'Screen Recorder update',
    message:'Connect to Vexona and download the update?', detail:'Sign in or create a free account in your browser. No subscription or marketing consent is required.',
    buttons:['Open Vexona','Later'], cancelId:1});
  if (response !== 0) return app.quit();
  if (!await safeStorage.isAsyncEncryptionAvailable()) throw Error('Storage unavailable');
  const key = randomBytes(32).toString('hex'), id = fingerprint(key);
  await display('Match code ' + id.slice(0,8).toUpperCase(), 'Approve the matching code in your browser within five minutes. Leave this window open to download the update.');
  await shell.openExternal(origin + '/account?download=' + packageId + '&pair=' + id);
  const current = app.getVersion();
  const deadline = Date.now() + 300000;
  while (Date.now() < deadline) {
    await delay(5000);
    const res = await fetch(origin + '/api/commerce/desktop-update', {
      method: 'POST', redirect:'error', signal:AbortSignal.timeout(15000),
      headers:{'Content-Type':'application/json'}, body:JSON.stringify({key, packageId, current}),
    });
    if (res.status === 401) continue;
    if (!res.ok) throw Error('Unavailable');
    const release = validateRelease(await res.json(),packageId,current);
    if (!release) throw Error('No update');
    await display('Downloading Screen Recorder ' + release.version,'Keep this window open. We’ll check the download before asking you to install it.');
    await installRelease(autoUpdater,release);
    const answer = await dialog.showMessageBox(win,{message:'Ready to install Screen Recorder ' + release.version + '?',detail:'Save your work and close Screen Recorder before continuing.',buttons:['Install update','Later'],cancelId:1});
    if (answer.response !== 0) return app.quit();
    await fs.writeFile(path.join(app.getPath('userData'),'vexona-updates-' + packageId + '.bin'),await safeStorage.encryptStringAsync(key),{mode:0o600});
    autoUpdater.quitAndInstall(false,true);
    return;
  }
  await display('Connection timed out','Close this window and try again later. Your installed copy is unchanged.');
}
app.whenReady().then(run).catch(() => {
  if (win && !win.isDestroyed()) display('Update could not finish','Your existing app is unchanged. Get the Windows installer at www.vexona.com/vexona-screen-recorder.');
  else app.quit();
});
