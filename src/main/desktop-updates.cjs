// Main process only. The browser receives a fingerprint, never the credential.
// The server checks account approval and issues a short-lived URL for one build.
const { createHash, randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const origin = 'https://www.vexona.com';
const fingerprint = key => createHash('sha256').update(key).digest('hex');
const versionPattern = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;

function validateRelease(info, packageId, current) {
  if (info.packageId !== packageId || !versionPattern.test(info.version) || !versionPattern.test(current)) throw Error('Invalid release');
  const parts = current.split('.').map(Number);
  const change = info.version.split('.').map((n, i) => Number(n) - parts[i]).find(Boolean);
  if (!change || change < 0) return null;
  const url = new URL(info.url);
  const expected = {
    'paperdesk-setup': 'Paperdesk-PDF-Setup-' + info.version + '.exe',
    'screen-recorder-windows': 'Vexona-Screen-Recorder-Setup-' + info.version + '.exe',
    'screen-recorder-macos': 'Vexona-Screen-Recorder-' + info.version + '-arm64.zip',
  }[packageId];
  if (!expected || url.protocol !== 'https:' || !url.hostname.endsWith('.r2.cloudflarestorage.com') ||
      url.username || url.password || url.port || !url.pathname.endsWith('/free-downloads/' + expected) ||
      !/^[\w+/]{86}==$/.test(info.sha512) || !Number.isSafeInteger(info.size) || info.size <= 0) throw Error('Unexpected package');
  return { version: info.version, files: [{ url: url.href, sha512: info.sha512, size: info.size }] };
}

function desktopUpdates({ app, dialog, shell, safeStorage, autoUpdater, packageId, idle = () => true, platform = process.platform, request = fetch }) {
  const keyFile = () => path.join(app.getPath('userData'), 'vexona-updates-' + packageId + '.bin');
  const current = () => app.getVersion();
  const productUrl = origin + '/account?download=' + packageId;
  let active, polling, timer;
  async function savedKey() {
    try {
      const { result: value } = await safeStorage.decryptStringAsync(fs.readFileSync(keyFile()));
      if (/^[a-f0-9]{64}$/.test(value)) return value;
    } catch { /* A new installation or Windows profile needs its own link. */ }
  }
  async function query(key) {
    const res = await request(origin + '/api/commerce/desktop-update', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ packageId, current: current(), key }),
    });
    if (res.status === 401) return null;
    if (!res.ok) throw Error('Cannot reach Vexona');
    return validateRelease(await res.json(), packageId, current()) || false;
  }
  const message = text => dialog.showMessageBox({ type: 'info', title: 'Vexona updates', message: text });
  async function connect() {
    if (polling) return 'Approve the connection in your browser.';
    if (!(await safeStorage.isAsyncEncryptionAvailable())) return 'Secure storage is unavailable. Download updates from your Vexona account.';
    const key = randomBytes(32).toString('hex');
    const id = fingerprint(key);
    const { response } = await dialog.showMessageBox({
      type: 'info', title: 'Connect to Vexona', buttons: ['Open Vexona', 'Later'], cancelId: 1,
      message: 'Connect this computer for free updates?',
      detail: 'Match code ' + id.slice(0, 8).toUpperCase() + ' on Vexona and approve. The app will check for new versions automatically. You can disconnect in My account.',
    });
    if (response !== 0) return 'Updates are not connected.';
    await shell.openExternal(productUrl + '&pair=' + id);
    const end = Date.now() + 5 * 60000;
    const poll = async () => {
      try {
        const release = await query(key);
        if (release !== null) {
          fs.writeFileSync(keyFile(), await safeStorage.encryptStringAsync(key), { mode: 0o600 });
          polling = null;
          if (release) await installRelease(autoUpdater, release);
          else if (idle()) await message('Connected. Automatic updates are on.');
          return;
        }
      } catch {
        if (!polling) {
          if (idle()) await message('Update download failed. Choose Check for updates to retry.');
          return;
        }
      }
      if (Date.now() < end) polling = setTimeout(poll, 5000);
      else {
        polling = null;
        if (idle()) await message('Connection timed out. Choose Check for updates to try again.');
      }
    };
    polling = setTimeout(poll, 5000);
    return 'Approve code ' + id.slice(0, 8).toUpperCase() + ' in your browser within five minutes.';
  }
  async function run(manual) {
    if (platform === 'darwin' && packageId === 'screen-recorder-macos') {
      if (manual) await shell.openExternal(origin + '/vexona-screen-recorder');
      return 'Download the Mac release from Vexona. Automatic installation requires a signed Mac build.';
    }
    if (!app.isPackaged) return 'Updates are available in the installed app.';
    if (process.env.PORTABLE_EXECUTABLE_FILE) {
      if (manual) await shell.openExternal(productUrl);
      return 'Use the Windows installer to enable automatic updates. Your portable copy will stay unchanged.';
    }
    if (!manual && !idle()) return;
    const key = await savedKey();
    const release = key ? await query(key) : null;
    if (release === null) {
      if (manual) return connect();
      return;
    }
    if (!release) return 'You are up to date (version ' + current() + ').';
    await installRelease(autoUpdater, release);
    return 'Update downloaded. Close the app when you finish your work to install it.';
  }
  function check(manual = false) {
    if (!active) active = run(manual).catch(() => 'Could not check or download updates. Try again later.').finally(() => { active = null; });
    return active;
  }
  function start() {
    if (platform === 'darwin' || !app.isPackaged || timer || process.env.PORTABLE_EXECUTABLE_FILE) return;
    timer = setInterval(() => void check(), 6 * 3600000);
    timer.unref();
    if (fs.existsSync(keyFile())) void check();
    else if (!fs.existsSync(keyFile() + '.asked')) {
      setTimeout(async () => {
        if (!idle() || active || polling || await savedKey()) return;
        try {
          fs.writeFileSync(keyFile() + '.asked', '1', { flag: 'wx' });
          await check(true);
        } catch { /* Never block startup if a profile is read-only. */ }
      }, 2500).unref();
    }
  }
  return { start, check };
}
async function installRelease(autoUpdater, release) {
  // Never forward device credentials to storage or to the renderer.
  const { Provider, resolveFiles } = require('electron-updater/out/providers/Provider');
  class PrivateFeed extends Provider {
    constructor(_options, _updater, runtime) { super(runtime); }
    async getLatestVersion() { return release; }
    resolveFiles(info) { return resolveFiles(info, new URL(origin)); }
  }
  autoUpdater.logger = null;
  autoUpdater.disableDifferentialDownload = true;
  autoUpdater.allowDowngrade = false;
  autoUpdater.setFeedURL({ provider: 'custom', updateProvider: PrivateFeed });
  const result = await autoUpdater.checkForUpdates();
  if (!result?.downloadPromise) throw Error('Update unavailable');
  await result.downloadPromise;
}

module.exports = { installRelease, desktopUpdates, validateRelease, fingerprint };
