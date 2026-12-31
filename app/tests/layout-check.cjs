const fs=require('fs');
const {execFileSync}=require('node:child_process');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const dir=fs.mkdtempSync(join(require('node:os').tmpdir(),'hush-layout-'));
const page=fs.readFileSync('.test-build/hush.html','utf8');
fs.writeFileSync(join(dir,'check15.html'),page.replace('<script>',`<script>window.onerror=(e,u,l)=>parent.postMessage({report:[innerWidth,innerHeight,'ERROR '+l+e]},'*');`)+`<script>
const pipe=new MessageChannel();
const commands=[];
const sample=Array.from({length:719},(_,i)=>({uri:'content://test/'+i,artist:'A long artist name with even more featured artists '+i,title:'Long track title used for checking overflow '+i,album:'Album '+i,filename:'track.mp3',folder:'Music',size:1234,added:i,modified:2,durationMs:210000}));
pipe.port1.onmessage=e=>{
 const m=JSON.parse(e.data);
 if(m.action==='toggle'||m.action==='queue')commands.push([m.action,m.run]);
 if(m.action==='ready')pipe.port1.postMessage(JSON.stringify({type:'catalog',top:36,tracks:sample,queue:sample.map(t=>t.uri),uri:sample[2].uri,position:4000,playing:false,repeat:0,lists:[],plays:{},access:'granted',appearance:{edition:'Print',adaptive:true,mode:'Light'}}));
 if(m.action==='loaded')setTimeout(testUI,100);
};
window.postMessage('hush','*',[pipe.port2]);
function testUI(){
const report=[innerWidth,innerHeight];
try{
 $('.toggle').click();$('.toggle').click();
 if(!playing||$('.orbit').ariaLabel.indexOf('Pause')!==0)report.push('play feedback failed');
 show(1);report.push(['library',shown.length,shelf.querySelectorAll('.libtrack').length]);
 const row=shelf.querySelector('.libtrack');show(0);show(1);
 if(row!==shelf.querySelector('.libtrack'))report.push('unchanged shelf rebuilt');
 show(0);saveLP();show(1);if(row===shelf.querySelector('.libtrack'))report.push('stale shelf');
 show(0);openDeck();report.push(['queue',upcoming.length,deck.querySelectorAll('.entry').length]);
 checkFrame("#deck","#qrows",true);
 const entry=deck.querySelector('.entry');deck.close();openDeck();
 if(entry!==deck.querySelector('.entry'))report.push('unchanged queue rebuilt');
 $('#qterm').value='718';showRows();report.push(['filtered',$('#qrows .entry')?.dataset.k]);deck.close();
 function checkFrame(id,pane,required=false){
   const frame=$(id),list=$(pane);
   const saved=list.scrollTop;
   frame.scrollTop=250;document.scrollingElement.scrollTop=250;
   if(frame.scrollTop||window.scrollY)report.push([id,'outer scroll']);
   list.scrollTop=120;
   if(required&&list.scrollTop===0)report.push([pane,'cannot scroll',list.clientHeight,list.scrollHeight]);
   if(list.clientHeight<30||list.getBoundingClientRect().bottom>innerHeight+1)report.push([pane,'outside screen']);
   list.scrollTop=saved;
 }
 checkFrame('main','#homeScroll');
 show(1);checkFrame('main','#shelf',true);show(0);
 settingsPage();checkFrame('#settings','#prefBody',true);$('#settings').close();
 // Same synthetic timeline in standard, cinematic and karaoke modes.
 const originalDoc=doc().raw;
 doc().raw=Array.from({length:120},(_,i)=>'['+Math.floor(i/60)+':'+String(i%60).padStart(2,'0')+'.00]Line '+i).join(String.fromCharCode(10));
 doc().offset=100;lastKey='';full();
 for(const name of ['','cinema','karaoke']){
   if(name)theater(name);else lyricsSize('half');
   for(const t of [0.99,1.12,2.12,3.12,49.15,7.15]){
     device.anchorLyrics(t,false);lyricClock();
     const active=$('#lines .current');
     if(active?.textContent!=='Line '+Math.floor(t-.1))report.push(['lyric drift',name,t,active?.textContent]);
   }
 }
 endScene();lyricsSize(null);np.close();doc().raw=originalDoc;doc().offset=0;lastKey='';
 for(const edition of ['Original','Print','Hybrid']){
  Editions.pick(edition);
  const headers=[];
  for(const [index,selector] of [[1,'#collection .libtop h2'],[2,'#collection .libtop h2'],[3,'#al .atop strong'],[4,'#finder .sxtop h2']]){
    show(index);
    const title=$(selector),bar=title.parentElement;
    for(const a of bar.closest('main,dialog').getAnimations())a.finish();
    const b=title.getBoundingClientRect(),css=getComputedStyle(title);
    headers.push([title.textContent,Math.round(b.left),Math.round(b.top),css.fontSize,Math.round(bar.getBoundingClientRect().top),bar.scrollWidth-bar.clientWidth]);
    title.closest('dialog')?.close();
  }
  if(headers.some(h=>h[1]!==49||h[4]!==36||h[5]>1||h[2]!==headers[0][2]||h[3]!==headers[0][3]))report.push([edition,headers]);
  show(0);full();
  np.close();settingsPage();checkFrame("#settings","#prefBody",true);$("#settings").close();
  show(3);checkFrame("#al","#albody");$("#al").close();
  show(4);checkFrame("#finder","#sxout");$("#finder").close();
  Sound.open();checkFrame("#soundStudio","#soundBody");$("#soundStudio").close();full();
  for(const bg of ['Solid','Blurred','Moving']){
   prefs.bg=bg;syncNP();
   for(const mode of [null,'half','large']){
   lyricsSize(mode);
   // Inspect resting bounds after any entrance animation has completed.
   for(const animation of np.getAnimations({subtree:true}))if(Number.isFinite(animation.effect.getComputedTiming().endTime))animation.finish();
   for(const strip of document.querySelectorAll('#face .npbar')){
     const css=getComputedStyle(strip);
     if(css.backgroundColor!=='rgba(0, 0, 0, 0)'||css.backgroundImage!=='none')report.push([edition,bg,mode,'visible bar']);
   }
   for(const el of document.querySelectorAll('#face button,#songline,#seekShape')){
    const b=el.getBoundingClientRect();
    if(b.width&&(b.right>innerWidth+.5||b.left<-.5))report.push([edition,mode,el.id||el.ariaLabel,b.right]);
   }
  }
  }
  lyricsSize(null);
  const original=[prefs.layout,prefs.art,prefs.bg];
  for(const [layout,art] of [['Immersive','Full bleed'],['Classic','Full bleed'],['Classic','Square'],['Vinyl','Vinyl'],['Cassette','Square'],['Minimal','Square']]){
    prefs.layout=layout;prefs.art=art;prefs.bg='Moving';syncNP();
    for(const a of np.getAnimations({subtree:true}))if(Number.isFinite(a.effect.getComputedTiming().endTime))a.finish();
    const controls=$('#transport2'),top=controls.getBoundingClientRect().top;
    np.scrollTop=500;document.scrollingElement.scrollTop=500;
    if(np.scrollTop||window.scrollY||controls.getBoundingClientRect().top!==top)
      report.push([edition,layout,'scroll',np.scrollTop,window.scrollY]);
    np.scrollTop=0;document.scrollingElement.scrollTop=0;
    for(const el of document.querySelectorAll('#face .extras button,#face .npbar button,#transport2 button,#songline,#seekShape')){
      const b=el.getBoundingClientRect();
      if(b.width&&(b.bottom>innerHeight+1||b.top<35||b.right>innerWidth+1||b.left< -1))
        report.push([edition,layout,el.id||el.ariaLabel,'bounds',Math.round(b.bottom)]);
    }
  }
  [prefs.layout,prefs.art,prefs.bg]=original;syncNP();
  lyricsSize(null);playerPrefs();const d=sheet.getBoundingClientRect();
  chooseHushOption($('#sheetBody select'));const c=hushChoice.getBoundingClientRect();
  if(d.width!==c.width||d.height!==c.height)report.push('mismatch');
  hushChoice.close();sheet.close();sources();const b=$('#work form button');
  if(!b||b.offsetWidth!==$('#titleLookup').offsetWidth)report.push('form mismatch');
  studio.close();np.close();
 }
 setTimeout(()=>{
  if(JSON.stringify(commands)!==JSON.stringify([['toggle',true]]))report.push(['unexpected playback commands',commands]);
  full();const before=track;advance(false);
  if(track===before||$("#song").textContent!==songs[track])report.push("next track stale");
  previous();if(track!==before||$("#song").textContent!==songs[before])report.push("previous track stale");
  document.title=JSON.stringify(report);parent.postMessage({report},"*")
 },50)
}catch(e){parent.postMessage({report:[innerWidth,innerHeight,'FAIL '+e.stack.slice(0,200)]},'*')}
}
</script>`)

const view=join(dir,'view.html');
fs.writeFileSync(view,`<title>Loading</title>
<script>
const reports=[];
onmessage=e=>{if(e.data?.report){reports.push(e.data.report);document.title=JSON.stringify(reports)}}
</script>
<iframe src="check15.html" width="320" height="640"></iframe>
<iframe src="check15.html" width="360" height="784"></iframe>
<iframe src="check15.html" width="412" height="850"></iframe>
`);
try{
 const output=execFileSync(process.env.CHROME_BIN||'google-chrome',[
  '--headless','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND',
  '--user-data-dir='+join(dir,'profile'),'--window-size=1400,1100','--virtual-time-budget=6500',
  '--dump-dom',pathToFileURL(view).href
 ],{encoding:'utf8',timeout:60000,maxBuffer:4096*1024});
 const runs=JSON.parse(output.match(/<title>([^<]*)/)[1]);
 if(runs.some(r=>typeof r[2]==='string'))throw Error(JSON.stringify(runs[0]));
 assert.deepEqual(runs.map(r=>r[0]).sort(),[320,360,412]);
 for(const [w,h,library,queue,filtered,...errors] of runs){
  assert.deepEqual(errors,[],JSON.stringify(errors));
  assert.ok(library[1]===719&&library[2]>0&&library[2]<=48);
  assert.ok(queue[1]===716&&queue[2]>0&&queue[2]<=48);
  assert.equal(filtered[1],'715');
  console.log(w,h,'All three themes passed');
 }
}finally{
 fs.rmSync(dir,{recursive:true,force:true});
}
