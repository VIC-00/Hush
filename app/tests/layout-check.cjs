const fs=require('fs');
const {execFileSync}=require('node:child_process');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const dir=fs.mkdtempSync(join(require('node:os').tmpdir(),'hush-layout-'));
const page=fs.readFileSync('.test-build/hush.html','utf8');
fs.writeFileSync(join(dir,'check15.html'),page.replace('<script>',`<script>window.onerror=(e,u,l)=>document.title='ERROR '+l+e;`)+`<script>
const pipe=new MessageChannel();
const commands=[];
const sample=Array.from({length:719},(_,i)=>({uri:'content://test/'+i,artist:'A long artist name with even more featured artists '+i,title:'Long track title used for checking overflow '+i,album:'Album '+i,filename:'track.mp3',folder:'Music',size:1234,added:i,modified:2,durationMs:210000}));
pipe.port1.onmessage=e=>{
 const m=JSON.parse(e.data);
 if(m.action==='toggle'||m.action==='queue')commands.push([m.action,m.run]);
 if(m.action==='ready')pipe.port1.postMessage(JSON.stringify({type:'catalog',tracks:sample,queue:sample.map(t=>t.uri),uri:sample[2].uri,position:4000,playing:false,repeat:0,lists:[],plays:{},access:'granted',appearance:{edition:'Print',adaptive:true,mode:'Light'}}));
 if(m.action==='loaded')setTimeout(testUI,100);
};
window.postMessage('hush','*',[pipe.port2]);
function testUI(){
const report=[innerWidth,innerHeight];
try{
 $('.toggle').click();$('.toggle').click();
 if(!playing||$('.orbit').ariaLabel.indexOf('Pause')!==0)report.push('play feedback failed');
 show(1);report.push(['library',shown.length,shelf.querySelectorAll('.libtrack').length]);
 show(0);openDeck();report.push(['queue',upcoming.length,deck.querySelectorAll('.entry').length]);
 $('#qterm').value='718';showRows();report.push(['filtered',$('#qrows .entry')?.dataset.k]);deck.close();
 for(const edition of ['Original','Print','Hybrid']){
  Editions.pick(edition);full();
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
  lyricsSize(null);playerPrefs();const d=sheet.getBoundingClientRect();
  chooseHushOption($('#sheetBody select'));const c=hushChoice.getBoundingClientRect();
  if(d.width!==c.width||d.height!==c.height)report.push('mismatch');
  hushChoice.close();sheet.close();sources();const b=$('#work form button');
  if(!b||b.offsetWidth!==$('#titleLookup').offsetWidth)report.push('form mismatch');
  studio.close();np.close();
 }
 setTimeout(()=>{
  if(JSON.stringify(commands)!==JSON.stringify([['toggle',true]]))report.push(['unexpected playback commands',commands]);
  document.title=JSON.stringify(report);parent.postMessage({report},"*")
 },50)
}catch(e){document.title='FAIL '+e.stack.slice(0,200)}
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
