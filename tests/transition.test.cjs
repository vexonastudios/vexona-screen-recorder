const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const code = fs.readFileSync(path.resolve('migration/main.cjs'),'utf8');
const helpers = require('../src/main/desktop-updates.cjs');

test('public Windows transition contains no recorder and needs approval, matching account, and install consent', async () => {
  const cfg = require('../migration/builder.cjs');
  assert.deepEqual(cfg.files, ['migration/main.cjs','migration/update.yml','src/main/desktop-updates.cjs','LICENSE','package.json']);
  for(const step of ['decline','offline','cancel','install']) {
    let run, browser, consentCount = 0, installs = 0, writes = 0, downloads = 0;
    const app = {whenReady:()=>({then(fn){run=fn;return {catch(){}};}}),requestSingleInstanceLock:()=>true,
      getVersion:()=>cfg.extraMetadata.version,getPath:()=>'.',quit(){}};
    const electron = {app, dialog:{showMessageBox:async()=>({response:(++consentCount===1?step==='decline':step==='cancel')?1:0})},
      BrowserWindow:class {constructor(){this.webContents={on(){},setWindowOpenHandler(){}}} on(){} removeMenu(){} loadURL(){} isDestroyed(){return false}},
      safeStorage:{isAsyncEncryptionAvailable:async()=>true,encryptStringAsync:async()=>Buffer.from('protected')},
      shell:{openExternal:async url=>{browser=new URL(url)}}};
    const autoUpdater={on(){},quitAndInstall(){installs++}};
    vm.runInNewContext(code,{__dirname:path.resolve('migration'),AbortSignal,
      require:id=>({
        electron, 'electron-updater':{autoUpdater}, 'node:timers/promises':{setTimeout:async()=>{}},
        'node:fs/promises':{writeFile:async(_p,bytes)=>{assert.equal(bytes.toString(),'protected');writes++}},
        '../src/main/desktop-updates.cjs':{...helpers, installRelease:async()=>{downloads++}}
      })[id] || require(id),
      fetch:async (url,options)=>{
        assert.equal(url,'https://www.vexona.com/api/commerce/desktop-update');
        const {key,packageId,current}=JSON.parse(options.body);
        assert.equal(current,'1.0.8');
        assert.equal(browser.searchParams.get('pair'),helpers.fingerprint(key));
        assert.equal(browser.origin,'https://www.vexona.com');
        if(step==='offline')return new Response(null,{status:503});
        return Response.json({packageId,version:'1.0.9',size:1337,sha512:crypto.randomBytes(64).toString('base64'),
          url:'https://example.r2.cloudflarestorage.com/free-downloads/Vexona-Screen-Recorder-Setup-1.0.9.exe'});
      }});
    if(step==='offline') await assert.rejects(run(),/Unavailable/);
    else await run();
    assert.equal(!!browser,step!=='decline');
    assert.equal(downloads,['cancel','install'].includes(step)?1:0);
    assert.equal(installs,step==='install'?1:0);
    assert.equal(writes,installs);
    assert.equal(autoUpdater.autoInstallOnAppQuit,false);
  }
});
