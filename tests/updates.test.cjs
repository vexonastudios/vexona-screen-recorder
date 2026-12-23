const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateRelease, fingerprint, desktopUpdates } = require('../src/main/desktop-updates.cjs');
const id = 'screen-recorder-windows';
const filename = 'Vexona-Screen-Recorder-Setup-2.0.0.exe';
const release = { version: '2.0.0', packageId: id, size: 100, sha512: Buffer.alloc(64).toString('base64'),
  url: 'https://bucket.example.r2.cloudflarestorage.com/free-downloads/' + filename + '?signed' };

test('only install a newer, matching app from private storage with a checksum', () => {
  assert.equal(validateRelease(release,id,'1.9.9').files[0].url, release.url);
  for (const current of ['2.0.0','2.0.1','3.0.0']) assert.equal(validateRelease(release,id,current), null);
  for (const patch of [{version:'2.0.1-beta'}, {packageId:'something'}, {sha512:'bad'}, {size:0},
    {url:release.url.replace('https:', 'http:')}, {url:release.url.replace('.com/', '.com.example/')},
    {url:release.url.replace(filename, 'other.exe')}]) {
    assert.throws(() => validateRelease({...release,...patch},id,'1.0.0'));
  }
});
test('pairing discloses only a fingerprint and requires explicit consent', async t => {
  let sent, callback, saved;
  const fs = require('node:fs');
  const path = require('node:path');
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'vexona-pair-'));
  const file = path.join(tmp,'vexona-updates-'+id+'.bin');
  let agree = false;
  t.mock.method(global, 'setTimeout', fn => { callback = fn; return true; });
  const updater = desktopUpdates({
    packageId:id, platform:'win32', app:{isPackaged:true,getVersion:()=> '2.0.0',getPath:()=>tmp},
    safeStorage:{isAsyncEncryptionAvailable:async()=>true,encryptStringAsync:async key=>Buffer.from('protected:'+key),
      decryptStringAsync:async data=>({result:data.toString().slice(10)})},
    dialog:{showMessageBox:async()=>({response:agree?0:1})},
    shell:{openExternal:async url=>{ sent=new URL(url); }},
    request:async (url,opts)=>{
      assert.equal(url,'https://www.vexona.com/api/commerce/desktop-update');
      const {key} = JSON.parse(opts.body);
      assert.equal(sent.searchParams.get('pair'),fingerprint(key));
      assert.ok(!sent.href.includes(key));
      saved=key;
      return Response.json({packageId:id,version:'2.0.0'});
    },
  });
  await updater.check(true);
  assert.equal(sent,undefined);
  agree=true;
  await updater.check(true);
  assert.equal(sent.origin,'https://www.vexona.com');
  assert.equal(sent.searchParams.get('download'),id);
  assert.ok(!fs.existsSync(file));
  await callback();
  assert.equal(fs.readFileSync(file,'utf8'),'protected:'+saved);
  assert.match(await updater.check(),/up to date/);
  fs.unlinkSync(file);
  fs.rmdirSync(tmp);
});
