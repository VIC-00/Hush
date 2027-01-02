const fs = require('node:fs');
const path = require('node:path');
const dir = process.argv[2];
let html = fs.readFileSync(path.resolve(__dirname,'../UIs/Hush-Final.html'),'utf8');
function replace(from,to) {
  const start=html.indexOf(from);
  if (start<0) throw new Error('Missing design anchor '+from);
  html=html.slice(0,start)+to+html.slice(start+from.length);
}
function between(from,until,to) {
  const a=html.indexOf(from), b=html.indexOf(until,a+1);
  if (a<0 || b<0) throw new Error('Changed design block '+from);
  html=html.slice(0,a)+to+'\n'+html.slice(b);
}
between('const demoArt=', 'function openReview()', fs.readFileSync(path.join(__dirname,'native-ui.js'),'utf8'));
// Keep the design document intact in UIs. Replace browser-only audio and startup.
replace('<title>Hush · Integrated Android prototype</title>',
  '<title>Hush</title><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src \'self\' data: blob:; font-src data: blob:; media-src blob:; connect-src \'self\' blob:; base-uri \'none\'; form-action \'none\'">');
// The React Native host already consumes the Android system insets.
html = html.replace(/env\(safe-area-inset-(top|bottom|left|right)\)/g,'0px');
replace('id="reviewOpen"', 'id="reviewOpen" hidden disabled');
replace('removed:[],demo:true', 'removed:[],demo:false');
replace('if(playing){soundTick();', 'if(playing){');
replace('setInterval(()=>{Almanac.tick();','setInterval(()=>{if(!loaded)return;Almanac.tick();');
replace('if(playing)remember();if(deck.open', 'if(deck.open');
replace('if(deadline&&Date.now()>=deadline){deadline=0;if(playing)toggle()}', 'if(deadline&&Date.now()>=deadline)deadline=0');
replace('if(i===2)deadline=j?', 'if(i===2)device.send({action:"timer",minutes:[0,5,15,30,60][j]});if(i===2)deadline=j?');
replace('if(i===3)speed=[.5,.75,1,1.25,1.5,2][j]', 'if(i===3){speed=[.5,.75,1,1.25,1.5,2][j];device.send({action:"speed",rate:speed})}');
replace('if(local===track)audio.currentTime=Sound.position(time);','device.seek(time);');
replace('if(Sound.toggleFade())return;', '');
between('function syncSound(){','let selected=[],design=', 'function syncSound(){device.sync(true)}');
between('function connectAudio(){','function soundTick(){','function connectAudio(){local=-1; songID=fileData[track]?.key||""}');
between('function soundTick(){','async function openAudio(f)', '');
replace('snapshot();rotation()', 'snapshot();rotation();device.sync(false)');
replace(' Look.themeOverride()', ' Look.themeOverride();if(window.device)device.color()');
replace("btn(step===4?'Done':step===0&&!ids.length?'Silent demo':'Skip'", "btn(step===4?'Done':'Skip'");
// Android starts Sound Check before React or the media scanner. No second splash.
between('function launchHush(){','</script>', '');
replace('</style>', `</style><style>
html:not(.native-ready),html:not(.native-ready) body{background:#141414!important}
html:not(.native-ready) body{visibility:hidden!important}
body>main:has(#homeScroll),body #np,body #settings,body #finder,body #deck,body #al,body #intro,body #soundStudio,body #droid{width:100%;max-width:none}
body>main:has(#homeScroll){height:100vh;height:100dvh}
@media(max-width:340px){#editions button{padding-inline:4px}#pins{padding-inline:3px}#pins button{min-width:38px}}
</style>`);
replace('if(fileData[i].url)await embedded(i,await audioFile(i))', 'if(fileData[i].url)await device.loadCover(i,true)');
replace('embedded covers loaded.', 'local covers loaded.');
replace("let f=await fileDB('cover:'+j);if(!f)continue", "let f=await fileDB('cover:'+j);if(!f&&covers[j]?.startsWith('blob:'))f=await fetch(covers[j]).then(r=>r.blob());if(!f)continue");
replace("Only the files you choose are added. Add more anytime from Library.","Hush reads audio indexed by Android. Your files stay on your phone.");
between('function musicActions(setup=false){','function initQueues(){',`function musicActions(){
 return '<button class="musicPick" onclick="device.access()">'
   +icon('M2 6H10L13 9H22V20H2Z')+'<span>'+(device.granted?'Rescan library':'Allow music access')+'<small>Music, downloads and folders on this device</small></span><b>＋</b></button>'
}`);
between('function initQueues(){','function restore(index,start)', '');
replace("return {reviewStep,simulate,recovery,recover,busy:", "return {nativeScan(found){ids=found;demo=false;msg=ids.length+' tracks available on this device.';render()},reviewStep,simulate,recovery,recover,busy:");
replace("a.filter(usable).map(i=>qb(songs[i]+' · '+artists[i],'unhide('+i+','+removed+')')).join('')",
  "a.filter(usable).map(i=>qb(songs[i]+' · '+artists[i],'unhide('+i+','+removed+')')).join('')+(removed?'':device.legacyHidden())");
// Unknown durations must not inflate queue time or yield invalid progress styles.
html=html.replaceAll('time/lengths[track]', 'time/Math.max(1,lengths[track])');
replace('function clock(t){return Math.floor', "function clock(t){if(!Number.isFinite(t))return '–:––';return Math.floor");
replace("$('#editions').hidden=!pinned","$('#editions').hidden=true");
html=html.replace(/<label>Show switcher on Home.*?<\/label>/,"");
replace("libModal('Artwork','<p>Choose", "libModal('Artwork',(libTarget.length===1?qb('Search artwork online','onlineArtwork()'):'')+'<p>Choose");
replace('</style>', `</style><style>
*{-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
input:not([type=range]),textarea,[contenteditable=true],[contenteditable=true] *{-webkit-user-select:text;user-select:text}
body #hushChoice{width:100%;max-width:520px;padding:0 20px 18px;overscroll-behavior:contain}
#hushChoice>div,#hushChoice>button,#artMatches button{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;min-height:54px;border-bottom:1px solid var(--line);text-align:left}
#hushChoice>div{position:sticky;top:0;background:var(--paper);font-size:21px}
#hushChoice>div button{font:600 15px Lato,sans-serif;color:var(--accent);min-height:48px}
#hushChoice>button{font-size:17px;scroll-margin-top:56px}
#hushChoice [aria-pressed=true]{font-weight:800}
#hushChoice [aria-pressed=true]::after{content:'✓';background:var(--ink);color:var(--paper);width:25px;line-height:25px;text-align:center;border-radius:50%;flex:none}
html[data-ed=print] #hushChoice [aria-pressed=true]::after{border-radius:0}
#hushChoice button:active{opacity:.6}
#artMatches button{justify-content:start;padding:8px 0}
#artMatches img{width:58px;height:58px;object-fit:cover}
#artMatches>img{display:block;width:min(100%,260px);height:auto;margin:12px auto}
</style>`);
replace('https://lrclib.net/api/search?', '/lyrics-search?');
replace("artists[track]==='Local audio'?'':artists[track]", String.raw`/^(Local audio|Unknown artist|<unknown>)$/i.test(artists[track])?'':artists[track].replace(/ - Topic$/i,'')`);
replace('if(config.online)queueMicrotask(()=>lookup(true))','');
replace("if(!r.ok)return show(", "if(!r.ok)return show(r.status===502?'Lyrics search unavailable. Check your connection and try again.':");
replace('if(!title)return show(', "if(!title)status?.setAttribute('aria-busy','false');if(!title)return show(");
replace('Choose a picture for \'+libTarget.length+\' tracks.', "Choose a picture for '+libTarget.length+(libTarget.length===1?' track':' tracks')+'.");
replace('function batch(mode){',fs.readFileSync(path.join(__dirname,'bulk-art.js'),'utf8')+'\nfunction batch(mode){');
replace('init,home,art,clean,','init,home,art,bulkArtwork,downloadArtwork,trackCoverTerms,clean,');
replace("button('Find local artwork'", "button('Download missing covers','bulkArtwork()',no.length+' missing · Search online automatically')+button('Find local artwork'");
replace("todo.map(i=>tile(i,artists[i]+' · '+(meta(i).album||meta(i).name)))","todo.map(i=>tile(i,mode?artists[i]+' · '+(meta(i).album||meta(i).name):missingDetail(i)))");
replace('function enterLib(){','function enterLib(defer=false){');
replace(' refreshLib(true)\n}\nfunction leaveLib()', ' if(!defer)refreshLib(true)\n}\nfunction leaveLib()');
replace('enterLib()\n if(tabs.has(i))','enterLib(true)\n if(tabs.has(i))');
between(" move(i?$('#collection')"," sync()\n}",'');
replace("move($('#qrows'),[{opacity:.65,translate:'0 13px'},{opacity:1,translate:'0 0'}],330)",'');
replace("function jumpLetter(j){","function jumpLetter(j){if(shelf._jumpRow)return shelf._jumpRow(j);");
replace("let [y,x]=scrolled[cat+'|'+group]||[oldY,oldX];shelf.scrollTop=keep?y:0;", '');
replace(' shelf.innerHTML=libraryLead(grouped)+(grouped?groups.map(([k,arr],j)=>',
 " let [y,x]=scrolled[cat+'|'+group]||[oldY,oldX]\n const groupRow=([k,arr],j)=>");
replace(").join(''):shown.map(libRow).join(''))||libraryBlank()",
 `
 const rows=grouped?groups:shown
 const height=grouped?64:[64,42,0,76,0,0][lp.layout]
 mountRows(shelf,rows.length,height,j=>grouped?groupRow(rows[j],j):libRow(rows[j]),libraryLead(grouped),libraryBlank,keep?y:0)`);
replace(" $('#qrows').innerHTML=ids.map((i,k)=>{",` const host=$('#qrows')
 const keys=ids.map((_,k)=>k).filter(k=>!term||(songs[ids[k]]+' '+artists[ids[k]]).toLowerCase().includes(term))
 mountRows(host,keys.length,62,j=>{
 const k=keys[j],i=ids[k]`);
replace(" if(!(songs[i]+' '+artists[i]).toLowerCase().includes(term))return ''",'');
replace(" }).join('')||qBlank(term)", " },'',()=>qBlank(term),term?0:host.scrollTop)");
replace("let m=meta(i);return [songs[i],m.added", "let m=meta(i);if(sort===0)return songs[i];if(sort===1)return m.added||0;return [songs[i],m.added");
replace("seen.filter(i=>current().ids.includes(i)).length","seen.filter(Set.prototype.has,new Set(current().ids)).length");
replace("if(!loaded)return;Almanac.tick();","if(!loaded||!playing||document.hidden)return;Almanac.tick();");
replace('}tick()},100)','}tick()},500)');
replace('<main>', '<style>'+fs.readFileSync(path.join(__dirname,'android-ui.css'),'utf8')+'</style><main>');
// Avoid serializing the entire metadata collection on a tab change.
replace("if(libActive)markNav(i===6?2:1);cat=i;", "if(libActive)markNav(i===6?2:1);const changed=cat!==i;cat=i;");
replace(" saveLP();refreshLib()\n}\nfunction enterLib", " if(changed)saveLP();refreshLib()\n}\nfunction enterLib");
replace("randomLib=f.random.slice();checked.clear();selectLib=false;saveLP();refreshLib();", "randomLib=f.random.slice();checked.clear();selectLib=false;if(lp.cat!==cat)saveLP();refreshLib();");
replace("if(b&&!b.disabled)move(b,", "if(b&&!b.disabled&&!b.closest('nav,#openQueue'))move(b,");
replace('stopFade();playing=!playing;syncSound();draw();pulse()', 'device.transport()');
replace("if(b&&!b.disabled&&!b.closest('nav,#openQueue'))move(b,", "if(b&&!b.disabled&&!b.closest('nav,#openQueue,.toggle,.orbit,#switch,#qplay,#sPlay'))move(b,");
between('function remember(){','function musicActions(',`function remember(){
 if(!loaded)return
 snapshot();rotation();device.sync(false)
 clearTimeout(remember.pending)
 remember.pending=setTimeout(flushSessions,150)
}
function flushSessions(){
 clearTimeout(remember.pending)
 try{localStorage.setItem('hush.final.hush.deck.v1',JSON.stringify({queues,activeQ,usage,recentAll}));storageOK=true}catch{storageOK=false}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&loaded)flushSessions()})
`);
for(const name of ['saveLP','save','persist']){
 const start='function '+name+'(){';
 replace(start,start+'refreshLib.key=null;');
}
replace('function refreshLib(keep=false){\n if(!libActive)return',`function refreshLib(keep=false,warming=false){
 if(!libActive&&!warming)return
 refreshLib.key=null
 const panel=$('#collection')
 if(warming)panel.style.setProperty('--shelf-height',$('#homeScroll').offsetHeight+'px')
 panel.classList.add('prepared')`);
replace(' coverFocus()\n}\nfunction openGroup',' coverFocus()\n refreshLib.key=shelfKey()\n}\nfunction openGroup');
replace("markNav(0);scrolled[", "const panel=$('#collection');panel.style.setProperty('--shelf-height',panel.offsetHeight+'px');markNav(0);scrolled[");
replace('if(i===0){leaveLib();markNav(0)}','if(i===0){leaveLib()}');
replace(' enterLib(true)\n if(tabs.has(i))',` const cached=i===1&&reuseShelf(tabs.get(i))
 enterLib(true)
 if(cached){anchor=tabs.get(i)?.parent||null}
 else if(tabs.has(i))`);
replace('else setLibCategory(i===2?6:0)\n markNav(i)','else setLibCategory(i===2?6:0)');
// Keep normal Up next rows between opens. Search, selection and edits invalidate them.
replace(" const keys=ids.map((_,k)=>k).filter(k=>!term||",` const reusable=!term&&!historyView&&!multi&&!picked.size&&ids.length>0
 const previous=host._queue
 if(reusable&&previous&&previous.lock===current().lock&&previous.ids.length===ids.length&&previous.ids.every((id,j)=>id===ids[j])){
   foot();return
 }
 host._queue=reusable?{ids:ids.slice(),lock:current().lock}:null
 const keys=ids.map((_,k)=>k).filter(k=>!term||`);
replace("function saveLP(){refreshLib.key=null;", "function saveLP(){refreshLib.key=null;$('#qrows')._queue=null;");
replace("deck.showModal();deckLevel(", "deckLevel(");
replace("prefs.queueLevel:1)}\n renderDeck()", "prefs.queueLevel:1);deck.showModal()}\n renderDeck()");
replace("s==='#songline'?540:420","s==='#songline'?130:110");
// choose() has already synced playback. Paint the visible player before Home work.
replace("function remember(){\n if(!loaded)return\n snapshot();rotation();device.sync(false)",`function remember(synced=false){
 if(!loaded)return
 snapshot();if(synced!==true){rotation();device.sync(false)}`);
replace("connectAudio();syncSound();remember();draw()",`connectAudio();syncSound();remember(true)
 if(np.open||deck.open){
   const selected=track
   $('.toggle').innerHTML=icon('M7 6q1-2 3 0v12q-2 2-3 0zM15 6q1-2 3 0v12q-2 2-3 0z',true)
   if(np.open)syncNP()
   device.loadCover(selected)
   requestAnimationFrame(()=>requestAnimationFrame(()=>{
     if(track===selected)draw()
   }))
 }else draw()`);
// Placeholder SVGs only differ by hue. Reuse their encoded strings during a scan.
replace(" const svg='<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"300\" height=\"300\"", " const hues=defaultCover.hues??=[];if(hues[h])return hues[h]\n const svg='<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"300\" height=\"300\"");
replace("return 'data:image/svg+xml;base64,'+btoa(svg)", "return hues[h]='data:image/svg+xml;base64,'+btoa(svg)");
// Preserve the settings list position on subpage and preview returns.
html=html.replaceAll("$('#settings').scrollTop","$('#prefBody').scrollTop")
         .replaceAll("dlg.scrollTop","el.scrollTop");
// Look.appearance() is private to the theme engine. Route both lyric entries explicitly.
replace('function appearance(){\n page(\'Lyrics settings\'', 'function lyricAppearance(){\n page(\'Lyrics settings\'');
replace('onclick="appearance()">Lyrics settings','onclick="lyricAppearance()">Lyrics settings');
replace('()=>{loadRows();appearance()},libSettings','()=>{loadRows();lyricAppearance()},libSettings');
replace('let t=time-(doc().offset||0)/1000','let t=device.lyricPosition()-(doc().offset||0)/1000');
replace(" $('#lyric').textContent=records[j]?.text", " device.scheduleLyrics(t,j)\n const preview=records[j]?.text");
replace(" if(verse.hidden&&!idle)return"," if($('#lyric').textContent!==preview)$('#lyric').textContent=preview\n if(verse.hidden&&!idle)return");
replace("connectAudio();syncSound();remember(true)","device.anchorLyrics(time,playing);connectAudio();syncSound();remember(true)");
// On a one-line advance only the neighbourhood around the highlight changes blur.
between(" Array.from(box.children).forEach((n,i)=>{\n n.classList.toggle(cls,i===j)", " if(!active){scrollRun++",` const prev=box._focus;
 const local=prev?.node===box.firstElementChild&&prev.blur===config.blur&&prev.j>=0&&j>=0&&Math.abs(prev.j-j)<=1;
 const from=local?Math.max(0,j-4):0,to=local?Math.min(box.children.length,j+5):box.children.length;
 for(let i=from;i<to;i++){
   const n=box.children[i];
   if(i!==j&&n.classList.contains(cls))n.querySelectorAll('.fill').forEach(w=>w.classList.remove('fill'))
   n.classList.toggle(cls,i===j)
   n.style.setProperty('--soft',j<0?'0px':Math.min(1,Math.max(0,Math.abs(i-j)-1)*.55)*config.blur+'px')
 }
 box._focus={j,blur:config.blur,node:box.firstElementChild};
`);
replace("function add(k){\n const label=prompt('Save as')?.trim().slice(0,45);if(!label)return","async function add(k){\n const label=await askLookName();if(!label)return");
between("  if(theme&&typeof navigator!=='undefined'&&navigator.canShare){"," }catch(e){if(e.name!=='AbortError')toast('Export failed.",`  const text=await blob.text()
  if(text.length>48*1024*1024)return toast('Backup too large. Remove large images or fonts and retry.')
  device.send({action:'settingsExport',name,text})
`);
// Discovery uses only IDs and genres. Defer text and saved lyric reads to
// actual queries, keeping each result local to this open search session.
const lyricStart=html.indexOf('  let raw=memo[key]?.raw',html.indexOf('function sxBuild()'));
const lyricEnd=html.indexOf('  const mood=',lyricStart);
if(lyricStart<0||lyricEnd<0)throw Error('Search lyrics anchor missing');
const lyricBody=html.slice(lyricStart,lyricEnd);
replace(lyricBody,'  let indexedLyrics,indexedText\n');
replace('title:sxNorm(songs[i]),text:sxNorm([songs[i]', 'get title(){return sxNorm(songs[i])},get text(){return indexedText??=sxNorm([songs[i]');
replace("mood,...pl].join(' ')),lyric}", "mood,...pl].join(' '))},get lyric(){if(indexedLyrics!==undefined)return indexedLyrics;\n"+lyricBody+"return indexedLyrics=lyric}}");
replace('   const lyric=x.lyric&&(!q||x.lyric.includes(q))\n','');
replace('if(!rank&&lyric&&(sxTab===0||sxTab===5))rank=1','if(!rank&&(sxTab===0||sxTab===5)&&x.lyric&&(!q||x.lyric.includes(q)))rank=1');
replace("  html+=sxHead('Browse by genre')","  if(sxIndex.some(x=>x.genre))html+=sxHead('Browse by genre')");
// Android player interactions and listening history.
replace('function tab(i){',fs.readFileSync(path.join(__dirname,'listening.js'),'utf8')+'\nfunction tab(i){');
between(' let ids=visibleLib().sort((a,b)=>(i?-1:1)', ' if(picks.length)list(picks)', ' const picks=Almanac.homePicksFor(i===1)');
replace('const api={today(){return db.log',`const api={
 homePicksFor(repeatList){
   const ids=new Map();
   for(const i of visibleLib())if(!db.exclude.includes(idFor(i))&&!db.artists.includes(artists[i]))ids.set(idFor(i),i);
   return homePicks(db.log,ids,repeatList,Date.now(),db.reset.Rankings);
 },
 today(){return db.log`);
replace("Songs you return to will appear here.","Songs played twice in the last 30 days appear here.");
replace("emptyView('Find your next song','Add music from another folder or choose more files.','Import music','importPage()')","emptyView('Nothing to rediscover yet','Songs you last listened to at least a week ago appear here.','Browse songs','show(1)',3)");
between('function makeOrder(){','function plan(){',`function makeOrder(){
 const q=current();
 return playbackOrder(q.ids.filter(available),track,strategy,q,seen,recentAll,usage,likes,artists)
}`);
replace("if(i===1)return shuffleMenu();","if(i===1)return cycleShuffle();");
replace('id="qmix" aria-label="Shuffle" onclick="shuffleSettings()"','id="qmix" aria-label="Shuffle" onclick="cycleShuffle()"');
replace("if(fresh){seen=[track];current().round++}","if(fresh||i===2&&current().ids.filter(available).every(id=>id===track||seen.includes(id))){seen=[track];current().round++}");
replace("Give liked songs more turns","Move liked songs earlier in the queue");
replace("Exclude recent","Defer recent");
replace("qb('Change artwork','coverForm()')","(single?qb('Search artwork online','onlineArtwork()'):'')+qb('Album artwork','coverForm()')+qb('Remove artwork','confirmRemoveArt()')");
replace("panelShow('More options',['Add to playlist'","panelShow('More options',qb('Album artwork','currentArtwork()')+['Add to playlist'");
replace("panelShow('Now Playing',setting('Layout'","panelShow('Now Playing',qb('Album artwork for this song','currentArtwork()')+setting('Layout'");
replace("function coverForm(){libModal('Artwork',","function coverForm(){libModal('Artwork',qb('Remove artwork','confirmRemoveArt()')+(libTarget.some(i=>meta(i).source==='Removed')?qb('Restore device artwork','restoreDeviceArt()'):'')+");
replace("function setLibCover(i,f){","function setLibCover(i,f){\n const previousCover=covers[i];");
replace("covers[i]=URL.createObjectURL(f);cache.delete(i);updateAlbum(i)","covers[i]=URL.createObjectURL(f);device.refreshCover(i,previousCover);cache.delete(i);updateAlbum(i)");
replace(" live.s=Math.round((live.s+delta)*1000)/1000",` const threshold=Math.max(1,Math.min(30,live.len>0?live.len/2:30)),before=live.s
 live.s=Math.round((live.s+delta)*1000)/1000
 if(before<threshold&&live.s>=threshold&&homeTab!==2)tab(homeTab)`);
// Library playback reuses a single working queue. Named copies are independent.
replace("n=queues.findIndex(q=>q.fromLibrary&&!q.lock)","n=libraryQueueSlot(queues,activeQ)");
replace("let q=newQ(group||categories[cat],ordered);q.fromLibrary=true","let q=newQ(queueName(group||categories[cat],n),ordered);q.fromLibrary=true");
replace("Object.assign(current(),{name:n,art:artDraft})","Object.assign(current(),{name:n,art:artDraft,fromLibrary:false})");
replace("Object.assign(q,{name:n,art:artDraft,lock:false})","Object.assign(q,{name:n,art:artDraft,lock:false,fromLibrary:false})");
replace(" stash();strategy=i;shuffle=i!==0",` stash();
 if(strategy&&upcoming.length)(current().shuffleHeads??={})[strategy]=upcoming[0]
 strategy=i;shuffle=i!==0`);
replace("if(i!==strategy||fresh){","if(i!==strategy||fresh||i!==0){");
replace("Start with the least recently played","Favour songs you haven’t heard recently");
replace("'selectMode('+i+',true)'","'selectMode('+i+')'");
replace("Choosing a mode starts a fresh order. Fair moves recent songs later so every song gets a turn.","Choose a mode to reshuffle. Fair keeps its heard list until the round ends.");
replace("qb('Resume current order','box.close()')","qb('Resume current order','box.close()')+qb('Start a new Fair round','selectMode(2,true)')");
between("function sessions(){","let artDraft=''",fs.readFileSync(path.join(__dirname,'queue-sessions.js'),'utf8'));

replace('const SleevePalette=',fs.readFileSync(path.join(__dirname,'library-backup.js'),'utf8')+'\nconst SleevePalette=');
replace("rowHold:4","rowHold:5");
replace("libModal('Library settings',","libModal('Library settings',qb('Long press · '+(Look.p.rowHold===5?'Select songs':'Choose action'),'libraryHold()')+");
replace("function libSettings(){",`function libraryHold(){
 libModal('Long press a song',Interact.holdOptions()+'<p>Choose Select to hold one Library song, then tap more songs and open Actions. The three dots still open song options. In Search, Select opens song options.</p>')
}
function libSettings(){`);
replace("return {defaults,editor,init,apply",`return {holdOptions(){return choices.map((label,i)=>qb((Look.p.rowHold===i?'✓ ':'')+label,'Look.set(Look.holdKey,'+i+',true);libSettings()')).join('')},defaults,editor,init,apply`);
replace('return {init,page,preview,resume,undo,set,','return {holdKey:"rowHold",init,page,preview,resume,undo,set,');
replace("if(k===5){checked.add(i);beginSelect();return}","if(k===5){buzz('Menu');checked.add(i);beginSelect();return}");
replace("if(!el||!e.detail||type==='lib'&&selectLib)return", "if(!el||!e.detail)return\n if(type==='lib'&&selectLib){if(held===el){e.preventDefault();e.stopImmediatePropagation();held=null}return}");
replace('let g,hold,blocked=0,last=null,delay','let g,hold,held,blocked=0,last=null,delay');
replace('clear();let el=e.target.closest(selector)','held=null;clear();let el=e.target.closest(selector)');
replace("blocked=Date.now()+650;clear();run(p,'Hold')","held=p.el;clearTimeout(delay);last=null;blocked=Date.now()+650;clear();run(p,'Hold')");
replace("if(n===7)s='<p>Back up profiles",`if(n===7)s='<button onclick="Care.backup()">Library &amp; listening backups ↗</button><p>Back up profiles`);
replace("qb('Library tools','Care.home()')","qb('Backup & restore','Care.backup()')+qb('Library tools','Care.home()')");
replace('Audio and cover images are separate.','Audio, artwork, lyrics, saved queues and sound presets are separate. Scan your music before restoring.');
replace('path:m.path,size:m.size','filename:m.name,folder:m.folder,path:m.path,size:m.size');
between('function exportData(){','async function loadData(file)',`function exportData(){
 const text=JSON.stringify(payload())
 if(text.length>16000000)return libMsg('Library exceeds the restore limit.')
 device.send({action:'settingsExport',name:'Hush-library.json',text})
}`);
between(' const ids=all(),map=new Map(),used=new Set(),known=', ' let names=new Set(),mix=[]',` const map=matchLibraryTracks(d.tracks,all().map(id=>({id,key:fileData[id].key,filename:meta(id).name,folder:meta(id).folder,size:meta(id).size})))
 if(d.tracks.length&&!map.size)return libMsg('No matching songs. Scan your music before restoring.')
 let skipped=0`);
replace('names.add(name);mix.push',`names.add(name)
 if(a.some(i=>!map.has(i))&&Object.hasOwn(lists,name)){skipped++;continue}
 mix.push`);
replace('entries matched, including samples.', 'songs matched.');
replace('unmatched entries will be skipped.', 'unmatched songs skipped. ${skipped} incomplete playlists kept unchanged.');
replace('pending={d,map,mix}',"pending={d,map,mix,keys:[...map.values()].map(i=>[i,fileData[i].key])}");
between(' let {d,map,mix}=pending;pending=null',' libMsg(\'Library restored.',` const {d,map,mix,keys}=pending;pending=null
 if(keys.some(([i,key])=>fileData[i]?.key!==key))return libMsg('Library changed. Please review the backup again.')
 const next=JSON.parse(JSON.stringify(lp)),liked=new Set(likes),hidden=new Set(next.hidden)
 const updated={...lists,...Object.fromEntries(mix)}
 for(const t of d.tracks){
  const i=map.get(t.id);if(i==null)continue
  for(const k of tagFields)if(typeof t.tags[k]==='string'&&safe(t.tags[k]))next.meta[i][k]=safe(t.tags[k])
  if(t.hidden)hidden.add(i)
  if(t.liked)liked.add(i)
 }
 next.hidden=[...hidden]
 next.excluded=[...new Set([...(next.excluded||[]),...d.excluded])]
 const names=new Set(mix.map(([k])=>k))
 next.rules=[...(next.rules||[]).filter(r=>!names.has(r.name)),...d.rules.filter(r=>names.has(r.name)).map(r=>({name:r.name,value:safe(r.value),kind:r.kind}))]
 try{libraryCommit(next,{pinned,likes:[...liked],mode},{prefs,lists:updated})}
 catch{return libMsg('Could not save restore. Free some storage and try again.')}
 lp=next;likes=[...liked];lists=updated
 for(const i of map.values()){
  if(meta(i).title)songs[i]=meta(i).title
  if(meta(i).artist)artists[i]=meta(i).artist
 }
 refreshLib.key=null;$('#qrows')._queue=null
 sync();persist();cleanLibrary();rotation(true);refreshLib();backup()`);
between(" download(new Blob([s],{type:'application/json'}),'Almanac-", "}catch{notice('Backup failed.",` if(s.length>48*1024*1024)return notice('Backup too large.')
 device.send({action:'settingsExport',text:s,name:lock?'Hush-Almanac.hush':'Hush-Almanac.json'})`);
replace('window.device = (() => {',fs.readFileSync(path.join(__dirname,'unified.js'),'utf8')+'\nwindow.device = (() => {');
replace("panel('Backup & restore','<p>Save three separate backups.",`panel('Backup & restore','<button class="cr cp" onclick="Vault.menu()"><span>Full backup &amp; restore<small>One password-protected file</small></span><b>↗</b></button><p>Or save separate backups.`);
// The outgoing page must never save stale Almanac or Studio data over a restore.
html=html.replaceAll("window.addEventListener('pagehide',save)", "window.addEventListener('pagehide',()=>{if(loaded&&!localStorage.getItem('hush.native.restoring'))save()})");
replace('function flushSessions(){','function flushSessions(){if(!loaded)return;');

// Original Android library. Folder choices only affect Hush visibility.
between('async function rescan(){','function captureMeta(', 'function rescan(){device.access()}');
replace("qb('Library tools','Care.home()')","qb('Music folders','Care.dirs()')+qb('Library tools','Care.home()')");
between('function dirs(){','function folder(j,on)',`function dirs(){
 const counts=new Map()
 for(const i of all()){
  const f=meta(i).folder
  if(f)counts.set(f,(counts.get(f)||0)+1)
 }
 const off=lp.excluded||[]
 folders=[...new Set([...counts.keys(),...off])].sort()
 panel('Music folders',button('Refresh library','rescanDevice()','Check Android for added, moved or removed audio')+
 '<div id="importState" role="status"></div><p>Turn off a folder to hide its songs and subfolders in Hush. Files stay on your device. Counts are for each folder only.</p>'+
 folders.map((f,i)=>{
  const parent=off.find(p=>f.startsWith(p+'/'))
  const count=counts.get(f)||0
  return '<label><span style="min-width:0;overflow-wrap:anywhere">'+esc(f)+'<br><small>'+count+(count===1?' song':' songs')+(parent?' · Hidden by '+esc(parent):'')+'</small></span><input type="checkbox" '+(parent?'disabled':off.includes(f)?'':'checked')+' onchange="Care.folder('+i+',this.checked)"></label>'
 }).join(''))
}
`);
replace("return {screenName(){return screen}","return {rescanDevice(){device.access()},screenName(){return screen}");
replace("Object.assign(meta(i),patch);","Object.assign(meta(i).edits??={},patch);Object.assign(meta(i),patch);");
replace("if(s)patch[k]=s","if(s&&(libTarget.length!==1||s!==$('#tag'+k).defaultValue))patch[k]=s");
replace("next.meta[i][k]=safe(t.tags[k])","{next.meta[i][k]=safe(t.tags[k]);(next.meta[i].edits??={})[k]=next.meta[i][k]}");
replace("Album:m.album,Artwork:m.issue","Album:m.album,'Album artist':m.albumArtist||'—',Composer:m.composer||'—',Disc:m.disc||'—',Track:m.trackNumber||'—',Artwork:m.issue");
replace("Size:bytes(i),File:m.path","Size:bytes(i),Storage:m.volume||'—',File:m.path");
fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync(path.join(dir,'hush.html'),html);
