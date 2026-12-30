import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';

test('offline Android renderer uses approved styles and Home controls', () => {
  const design=readFileSync('../UIs/Hush-Final.html','utf8');
  const packaged=readFileSync('.test-build/hush.html','utf8');
  const styles=html=>html.slice(html.indexOf('<style>'),html.indexOf('</style>'));
  assert.ok(styles(packaged)===styles(design).replace(/env\(safe-area-inset-(top|bottom|left|right)\)/g,'0px'));
  for (const id of ['editions','homeScroll','recent','fair','tabs','pins','rail','deck','np','finder','al','soundStudio']) {
    assert.ok(packaged.includes('id="'+id+'"'),id);
  }
  assert.ok(!packaged.includes('const demoArt='));
  assert.ok(!packaged.includes('function soundTick()'));
  assert.ok(packaged.includes('window.device ='));
  new Script(packaged.slice(packaged.indexOf('<script>')+8,packaged.lastIndexOf('</script>')));
});

test('startup stays covered until native data arrives and uses one launch animation', () => {
  const packaged=readFileSync('.test-build/hush.html','utf8');
  assert.ok(!packaged.includes('launchHush('));
  assert.ok(packaged.includes('html:not(.native-ready) body{visibility:hidden'));
  assert.ok(packaged.includes("document.documentElement.classList.add('native-ready')"));
  assert.ok(packaged.includes('device.loadCover(i,true)'));
  assert.ok(!packaged.includes('await embedded(i,await audioFile(i))'));
});

test('Android choices, selection and artwork lookup', () => {
  const page=readFileSync('.test-build/hush.html','utf8');
  for(const marker of ["$('#editions').hidden=true",'hushChoice.showModal()', 'user-select:none', 'user-select:text', 'Search artwork online', 'Use this cover']) assert.ok(page.includes(marker),marker);
  assert.ok(!page.includes('Show switcher on Home'));
});

test('lyrics use the local gateway, opt-in playback and track checks', () => {
  const page=readFileSync('.test-build/hush.html','utf8');
  assert.ok(page.includes("fetch('/lyrics-search?'+new URLSearchParams(params)"));
  assert.ok(!page.includes("fetch('https://lrclib.net"));
  for(const marker of ['!playing || !config.online','exact(x)&&close(x)','id()!==lrKey','if(doc().raw)return','searchOnPlayback();'])assert.ok(page.includes(marker),marker);
});

test('large Library and Queue lists use bounded blocks and one tab refresh',()=>{
 const page=readFileSync('.test-build/hush.html','utf8');
 for(const token of ['mountRows(shelf,','mountRows(host,keys.length','enterLib(true)','shelf._jumpRow(j)','host._releaseRows?.()','coverIds.get(src)'])assert.ok(page.includes(token),token);
 assert.ok(!page.includes("$('#qrows').innerHTML=ids.map"));
});

test('action sheets share a header, form sizing and motion-aware backgrounds',()=>{
 const page=readFileSync('.test-build/hush.html','utf8');
 for(const marker of ['#sheet,#panel,#libraryBox,#studio,#qbox,#hushChoice','height:min(82dvh,720px)','form:has(#titleLookup)','@keyframes hushFloat','prefers-reduced-motion:reduce','sheetBar'])assert.ok(page.includes(marker),marker);
});
