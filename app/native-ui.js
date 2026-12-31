// This file is appended to the approved UI's classic script at build time.
// Android owns playback. The UI owns presentation, navigation and queue edits.
window.device = (() => {
  let channel, started=false, applying=false, lastOrder='', lastRepeat=-1, lastSpeed=1;
  let lastUri='', lastRun=false, ignoreBefore=0, granted=false, lastColor='';
  let ids=new Map(), uris=[];
  const storageKey='hush.native.ids.v1';
  const send=data=>channel?.postMessage(JSON.stringify(data));
  // main animates background-color. Read the destination colour, not the
  // preceding frame, for the safe area around a display cutout.
  const paperToken=document.createElement('span');
  paperToken.hidden=true;
  paperToken.style.cssText='display:none;transition:none;background-color:var(--paper)';
  document.querySelector('main').append(paperToken);
  function color(){
    const paper=getComputedStyle(paperToken).backgroundColor;
    if (paper!==lastColor) {
      lastColor=paper;
      send({action:'theme',paper,dark:!!mode});
    }
  }
  const nativeRepeat=()=>[0,2,1][repeat]||0;
  const position=()=>Math.max(0,Math.round(time*1000));
  function lineup(){
    const before=historyStack.filter(available);
    return {ids:[...before,track,...upcoming.filter(available)].map(i=>uris[i]),index:before.length};
  }
  let lyricTrack;
  function searchOnPlayback(){
    if(!playing || !config.online || !available(track) || lyricTrack===track)return;
    lyricTrack=track;
    if(!doc().raw && !(studio.open && $("#titleLookup")))queueMicrotask(()=>lookup(true));
  }
  function resetSync(){
    searchOnPlayback();
    lastOrder=JSON.stringify(lineup().ids);
    lastUri=uris[track]; lastRun=playing; lastRepeat=nativeRepeat();
  }
  function sync(explicit){
    if(!started||applying)return;
    if (!available(track)) {
      if(lastUri)send({action:'clear'});
      lastUri='';lastOrder='';return;
    }
    const q=lineup(), key=JSON.stringify(q.ids);
    if (key!==lastOrder || lastUri!==uris[track] || (!lastRun && playing && !bound)) {
      if(q.ids.some(id=>!id))return;
      ignoreBefore=performance.now()+700;
      send({...q,action:'queue',pos:position(),repeat:nativeRepeat(),run:playing,restart:explicit});
      bound=true;
    } else {
      if(lastRun!==playing) {
        send({action:'toggle',run:playing});
        ignoreBefore=performance.now()+600;
      }
      if(lastRepeat!==nativeRepeat())send({action:'repeat',value:nativeRepeat()});
    }
    if(lastSpeed!==speed){lastSpeed=speed;send({action:'speed',rate:speed});}
    resetSync();
  }
  // Keep ordinary transport taps independent of queue size. Only a first play
  // without a native playlist needs to send the full list.
  let intent=null;
  function refreshTransport(){
    const symbol=playing?icon('M7 6q1-2 3 0v12q-2 2-3 0zM15 6q1-2 3 0v12q-2 2-3 0z',true):play;
    const label=playing?'Pause':'Play';
    putButton('.toggle',symbol,label);
    putButton('.orbit',symbol,label+' '+songs[track]);
    document.body.classList.toggle('off',!playing);
    if(np.open){putButton('#switch',symbol,label);wake()}
    if(deck.open){
      putButton('#qplay',symbol,label);
      $('#qlive').textContent=playing?'NOW PLAYING':'PAUSED';
    }
    if($('#soundStudio').open)putButton('#sPlay',playing?'Ⅱ':symbol,label);
    const lead=libActive&&shelf.querySelector('.libLead button[onclick="toggle()"]');
    if(lead){
      lead.textContent=playing?'Ⅱ':'▶';lead.ariaLabel=label;
      lead.closest('.libLead').querySelector('small').textContent=playing?'Playing':'Paused';
    }
  }
  function transport(){
    if(!started||applying)return;
    const now=performance.now();
    if(intent?.uri===uris[track]&&intent.run&&now-intent.at<280)return;
    playing=!playing;
    intent={uri:uris[track],run:playing,at:now};
    if(!bound||lastUri!==uris[track]){
      sync(true);
    }else{
      lastRun=playing;
      send({action:'toggle',run:playing});
      searchOnPlayback();
    }
    refreshTransport();
  }
  function acceptTransport(m){
    if(!intent)return true;
    if(intent.uri!==uris[track]||m.error){intent=null;return true}
    // An older service poll can still be in flight when the button is tapped.
    if(m.uri===intent.uri&&m.playing===intent.run){intent=null;return true}
    if(performance.now()-intent.at<1000)return false;
    intent=null;return true;
  }
  function seekNative(t){
    ignoreBefore=performance.now()+700;
    send({action:'seek',pos:Math.round(t*1000)});
  }
  let bound=false, legacy=[];
  function update(m){
    if(!started||performance.now()<ignoreBefore||!m.uri)return;
    if(!acceptTransport(m))return;
    const i=ids.get(m.uri);
    if(!available(i))return;
    const changed=i!==track;
    const requested=m.playing||!!(m.buffering&&m.ready&&!m.error);
    const redraw=changed || playing!==requested;
    applying=true;
    try{
      if(changed){
        Almanac.finish();
        const chain=[...historyStack,track,...upcoming], k=chain.indexOf(i);
        if(k>=0){historyStack=chain.slice(0,k);upcoming=chain.slice(k+1);}
        track=i;
        if(!seen.includes(i))seen.push(i);
        recentAll=[i,...recentAll.filter(j=>j!==i)].slice(0,100);
        if(!Almanac.blocked(i))usage[i]={last:Date.now(),count:(usage[i]?.count||0)+1};
        connectAudio();
      }
      time=Math.max(0,m.position/1000);
      if(Number.isSafeInteger(m.duration)&&m.duration>0)lengths[i]=m.duration/1000;
      playing=requested;
      deadline=m.sleepMs ? Date.now()+m.sleepMs : 0;
      if(changed){
        resetSync();remember();draw();
        if(deck.open)renderDeck();
      }else if(redraw){
        lastRun=playing;refreshTransport();searchOnPlayback();
      }
      if(m.error&&redraw)feedback('Unable to play this track');
      $('#line').style.width=(time/Math.max(1,lengths[i])*100)+'%';
      tick();
    } finally {applying=false;}
  }

  // Load visible artwork only. The full library pass is an explicit Library Tools action.
  const attempted=new Set(), loading=new Map(), coverIds=new Map();
  async function resolveCover(i){
    const info=meta(i);
    const manual=info.source==='Custom'||info.source==='Album';
    let blob=manual ? await fileDB('cover:'+i).catch(()=>null) : null;
    if(!blob){
      const src='/cover?id='+encodeURIComponent(uris[i])+'&v='+info.modified;
      const response=await fetch(src,{cache:'no-store'});
      if(!response.ok){
        info.art=false;
        return false;
      }
      blob=await response.blob();
    }
    if(!available(i)||meta(i)!==info||(!manual && info.source==='Custom'))return false;
    const old=covers[i];
    const url=URL.createObjectURL(blob);
    const image=new Image();
    image.src=url;
    try{await image.decode();}catch{URL.revokeObjectURL(url);return false;}
    if(covers[i]!==old){URL.revokeObjectURL(url);return false;}
    coverIds.delete(old);coverIds.set(url,i);covers[i]=url;info.art=true;cache.delete(i);
    if(!manual)info.source='Device';
    for(const node of document.images)if(node.getAttribute('src')===old)node.src=url;
    if(old?.startsWith('blob:'))URL.revokeObjectURL(old);
    if(i===track){displayed=-1;draw();}
    return true;
  }
  function loadCover(i,retry=false){
    if(!available(i)||!uris[i])return Promise.resolve(false);
    if(loading.has(i))return loading.get(i);
    if(!retry&&attempted.has(i))return Promise.resolve(!!meta(i).art);
    attempted.add(i);
    const pending=resolveCover(i).catch(()=>false).finally(()=>loading.delete(i));
    loading.set(i,pending);
    return pending;
  }
  const observer=new IntersectionObserver(entries=>{
    for(const e of entries)if(e.isIntersecting){
      observer.unobserve(e.target);
      loadCover(+e.target.dataset.hushId);
    }
  });
  function observe(){
    for(const image of document.querySelectorAll('img:not([data-hush-id])')){
      const src=image.getAttribute('src');
      if(!src)continue;
      const i=coverIds.get(src)??covers.indexOf(src);
      if(i<6)continue;
      image.dataset.hushId=i;
      observer.observe(image);
    }
    loadCover(track);
  }
  function catalog(m){
    applying=true;
    const first=!started;
    legacy=m.legacy||[];
    granted=m.access==='granted';
    if(first){
      Ways.install();
      loadLP();
      lp.demo=false;
      const saved=JSON.parse(localStorage.getItem('hush.final.hush.deck.v1')||'{}');
      if(saved.queues?.length){
        queues=saved.queues;activeQ=saved.activeQ||0;
        usage=saved.usage||{};recentAll=saved.recentAll||[];
      }
      uris=JSON.parse(localStorage.getItem(storageKey)||'[null,null,null,null,null,null]');
      ids=new Map(uris.map((id,i)=>[id,i]));
    }
    fileData={};
    const importing=first && !localStorage.getItem('hush.native.imported');
    for(const t of m.tracks){
      let i=ids.get(t.uri);
      if(i===undefined){i=uris.length;ids.set(t.uri,i);uris.push(t.uri);}
      fileData[i]={key:t.uri,url:'native:'+i};
      const old=meta(i);
      if(old.modified!==t.modified*1000 || old.size!==t.size){
        attempted.delete(i);
        if(old.source==='Device')old.art=false;
      }
      Object.assign(old,{name:t.filename,album:t.album,folder:t.folder,year:t.year?String(t.year):'',
        size:t.size,modified:t.modified*1000,added:t.added*1000,format:t.filename.split('.').pop().toUpperCase()});
      songs[i]=old.title||t.title;artists[i]=old.artist||t.artist;lengths[i]=Number.isSafeInteger(t.durationMs)&&t.durationMs>0 ? t.durationMs/1000 : 0;
      if(!attempted.has(i)){
        if(covers[i]?.startsWith('blob:'))URL.revokeObjectURL(covers[i]);
        coverIds.delete(covers[i]);covers[i]=defaultCover(i)+'#'+i;coverIds.set(covers[i],i);
        if(!old.source)old.art=false;
      }
      if(importing && m.plays[t.uri] && !usage[i])usage[i]={count:m.plays[t.uri],last:0};
    }
    localStorage.setItem(storageKey,JSON.stringify(uris));
    const pool=library();
    const order=m.queue?.map(id=>ids.get(id)).filter(available)||[];
    const selected=ids.get(m.uri);
    const native=order.includes(selected);
    bound=native;
    const list=native?order:pool;
    const newSession=!queues.length;
    if(newSession)queues=[newQ('All songs',list)];
    const q=current();
    if(newSession||!native||q.fromLibrary||queues.length===1){
      q.ids=native&&list.length===pool.length ? pool.slice() : list.slice();
    }
    if(!q.ids.length)q.ids=pool.slice();
    track=native?selected:list[0]??0;
    const index=Math.max(0,list.indexOf(track));
    historyStack=list.slice(0,index);upcoming=list.slice(index+1);
    seen=(q.seen||[]).filter(available);
    if(newSession||!q.seen?.length||!native)seen=pool.filter(i=>usage[i]?.count);
    if(native&&!seen.includes(track))seen.push(track);
    time=native?m.position/1000:0;
    playing=native&&!!m.playing;
    repeat=[0,2,1][m.repeat]||0;
    strategy=m.shuffle?1:q.mode||0;shuffle=strategy!==0;
    if(!localStorage.getItem('hush.native.imported') && granted){
      for(const l of m.lists)if(!(l.name in Object.prototype))lists[l.name]=l.ids.map(id=>ids.get(id)).filter(Number.isInteger);
      persist();localStorage.setItem('hush.native.imported','1');
    }
    if(first){
      if(!localStorage.getItem('hush.final.hush.edition.v1'))Editions.pick(m.appearance.edition);
      if(!localStorage.getItem('hush.final.hush.look.1')){
        Look.p.mode=['Light','Dark','AMOLED'].indexOf(m.appearance.mode);
        Look.p.dynamic=m.appearance.adaptive;
        Look.p.hue={Lime:74,Ocean:210,Plum:278,Coral:12,Mint:164,Gold:42}[m.appearance.tone]??210;
      }
      Care.init();Look.init();
      new MutationObserver(changes=>{
        let added=false;
        for(const change of changes){
          for(const n of change.removedNodes)if(n.nodeType===1){
            if(n.tagName==='IMG')observer.unobserve(n);
            for(const image of n.querySelectorAll('img[data-hush-id]'))observer.unobserve(image);
          }
          if(!added)added=[...change.addedNodes].some(n=>n.nodeType===1&&(n.tagName==='IMG'||n.querySelector('img')));
        }
        if(added)observe();
      }).observe(document.body,{childList:true,subtree:true});
    }
    loaded=true;started=true;
    connectAudio();resetSync();remember();draw();observe();
    if(first) {
      if(speed!==1){lastSpeed=speed;send({action:'speed',rate:speed});}
      if(!granted)Welcome.init();
    }
    else {
      if($('#intro').open && granted)Welcome.nativeScan(pool);
      if(libActive)refreshLib(true);
      if(homeTab===0)tab(0);
      if(granted && libBox.open && document.querySelector("#importState"))document.querySelector("#importState").textContent=pool.length+" tracks available";
    }
    applying=false;
    if(!first && m.access!=='granted')feedback('Music access is required');
    const reveal=()=>{
      color();
      document.documentElement.classList.add('native-ready');
      requestAnimationFrame(()=>requestAnimationFrame(()=>send({action:'loaded'})));
    };
    if(first)Promise.race([loadCover(track),new Promise(r=>setTimeout(r,650))]).then(reveal);
    else reveal();
  }
  window.addEventListener('message',e=>{
    if(e.data!=='hush'||channel||!e.ports[0])return;
    channel=e.ports[0];
    channel.onmessage=evt=>{
      const msg=JSON.parse(evt.data);
      try {
        if(msg.type==='catalog')catalog(msg);
        if(msg.type==='state')update(msg);
        if(msg.type==='error'){
          if(intent){playing=lastRun=!intent.run;intent=null;refreshTransport()}
          feedback('Track unavailable. Rescan your library.');
        }
        if(msg.type==='back'&&hushChoice.open)hushChoice.close();else if(msg.type==='back'&&!Ways.back())send({action:'exit'});
      } catch(err) {
        console.error(String(err),err.stack);
        if(!started)send({action:'failure'});
      }
    };
    send({action:'ready'});
  });
  return {
    legacyHidden(){return legacy.map((row,i)=>qb(row.label,'device.restore('+i+')')).join('')},
    restore(i){send({action:'restore',uri:legacy[i].uri});libBox.close()},
    transport,sync,send,color,loadCover,seek:seekNative,get granted(){return granted;},access(){send({action:granted?'scan':'access'});}};
})();

// Keep the real select as the source of truth, including dynamically built forms.
const hushChoice=document.createElement('dialog');
hushChoice.id='hushChoice';
hushChoice.setAttribute('aria-labelledby','choiceTitle');
document.body.append(hushChoice);
hushChoice.addEventListener('click',e=>{
 if(e.target===hushChoice && e.clientY<hushChoice.getBoundingClientRect().top)hushChoice.close();
});
function chooseHushOption(field){
 if(field.disabled||hushChoice.open)return;
 const label=field.labels?.[0]?.cloneNode(true);
 label?.querySelectorAll('select').forEach(n=>n.remove());
 hushChoice.innerHTML='<div class="sheetBar"><strong id="choiceTitle"></strong><button type="button">Cancel</button></div>';
 hushChoice.querySelector('strong').textContent=field.getAttribute('aria-label')||label?.textContent.trim()||'Choose an option';
 hushChoice.querySelector('button').onclick=()=>hushChoice.close();
 for(const option of field.options){
   if(option.hidden)continue;
   const item=document.createElement('button');
   item.textContent=option.label;
   item.disabled=option.matches(':disabled');
   item.setAttribute('aria-pressed',String(option.selected));
   item.onclick=()=>{
     hushChoice.close();
     if(!field.isConnected||option.selected)return;
     field.selectedIndex=option.index;
     for(const type of ['input','change'])field.dispatchEvent(new Event(type,{bubbles:true}));
   };
   hushChoice.append(item);
 }
 hushChoice.showModal();
 hushChoice.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
}
document.addEventListener('mousedown',e=>{if(e.target.matches('select'))e.preventDefault()},true);
document.addEventListener('click',e=>{
 if(e.target.matches('select')){
   e.preventDefault();e.stopImmediatePropagation();chooseHushOption(e.target);
 }
},true);
document.addEventListener('keydown',e=>{
 if(e.target.matches('select')&&['Enter',' ','F4','ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault();chooseHushOption(e.target);
 }
},true);
document.addEventListener('contextmenu',e=>{
 if(!e.target.closest('input:not([type=range]),textarea,[contenteditable=true]'))e.preventDefault();
});

function onlineArtwork(){
 const id=libTarget[0];
 const parsed=Care.trackCoverTerms(id);
 const term=parsed?[parsed.artist,parsed.title].filter(Boolean).join(" "):songs[id];
 libModal('Search artwork','<p>Uses mobile data or Wi-Fi. Only the search words go to Apple’s iTunes Search. Tap a cover to preview it before saving.</p><label>Search<input id="artWords"></label>'+qb('Search online','searchArtwork()')+'<div id="artMatches" aria-live="polite"></div>');
 $('#artWords').value=term;
}
async function searchArtwork(){
 const words=$('#artWords').value.trim();
 const box=document.createElement('div');
 box.id='artMatches';box.setAttribute('aria-live','polite');
 $('#artMatches').replaceWith(box);
 if(!words){box.textContent='Enter a song or album.';return}
 box.textContent='Searching…';
 try{
   const result=await fetch('/art-search?q='+encodeURIComponent(words),{cache:'no-store'});
   if(!result.ok)throw Error();
   const rows=await result.json();
   if(!box.isConnected)return;
   box.textContent=rows.length?'':'No matches. Try the artist and album.';
   for(const row of rows){
     const item=document.createElement('button'),img=new Image();
     img.src='/art-image?url='+encodeURIComponent(row.url);
     img.alt='';item.append(img,document.createTextNode(row.label));
     item.onclick=async()=>{
       box.textContent='Loading preview…';
       try{
         const response=await fetch(img.src+'&large=1');
         if(!response.ok)throw Error();
         const blob=await response.blob(),preview=new Image(),save=document.createElement('button');
         preview.src=URL.createObjectURL(blob);
         try{await preview.decode()}finally{URL.revokeObjectURL(preview.src)}
         if(!box.isConnected)return;
         save.textContent='Use this cover';
         save.onclick=()=>{save.disabled=true;applyCover(blob)};
         box.replaceChildren(preview,document.createTextNode(row.label),save);
         save.scrollIntoView({block:'nearest'});
       }catch{box.textContent='Preview unavailable. Try searching again.'}
     };
     box.append(item);
   }
 }catch{box.textContent='Search unavailable. Check your connection and try again.'}
}

// Preserve full scroll extent and indices while mounting only nearby rows.
function mountRows(host,count,height,render,lead,empty,restore){
 host._releaseRows?.();host._releaseRows=host._jumpRow=null;
 if(!height||count<=32){
   host.innerHTML=lead+Array.from({length:count},(_,k)=>render(k)).join('')||empty();
   host.scrollTop=restore;return;
 }
 const size=12,step=size*height,blocks=[],live=new Set();
 host.innerHTML=lead;
 const fragment=document.createDocumentFragment();
 for(let i=0;i<count;i+=size){
   const block=document.createElement('div');
   block.className='rowBlock';
   block.style.height=Math.min(size,count-i)*height+'px';
   block.style.setProperty('--rowHeight',height+'px');
   blocks.push(block);fragment.append(block);
 }
 host.append(fragment);
 let frame=0;
 function paint(initial=false){
   frame=0;
   const top=initial?0:Math.max(0,host.scrollTop-blocks[0].offsetTop);
   const first=Math.max(0,Math.floor(top/step)-1);
   // Mount the first screen now. ResizeObserver adds the scroll buffer after layout.
   const last=initial?Math.floor(window.innerHeight*.75/step):Math.floor((top+host.clientHeight)/step)+1;
   const end=Math.min(blocks.length-1,last);
   for(const j of live)if(j<first||j>end){
     blocks[j].replaceChildren();live.delete(j);
   }
   for(let j=first;j<=end;j++){
     if(live.has(j))continue;
     let body='';
     for(let k=j*size;k<Math.min(count,(j+1)*size);k++)body+=render(k);
     blocks[j].innerHTML=body;live.add(j);
   }
 }
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(()=>paint())};
 const resize=new ResizeObserver(schedule);
 resize.observe(host);
 host.addEventListener('scroll',schedule,{passive:true});
 host._jumpRow=i=>{host.scrollTop=blocks[0].offsetTop+i*height;schedule()};
 host._releaseRows=()=>{
   host.removeEventListener('scroll',schedule);
   resize.disconnect();cancelAnimationFrame(frame);
 };
 if(restore)host.scrollTop=restore;
 paint(!restore);
}

// Use identical header geometry without replacing the prototype's event handlers.
for(const [id,body] of [['sheet','sheetBody'],['panel','content'],['qbox','boxBody']]){
 const dialog=document.getElementById(id);
 const bar=document.createElement('div');
 bar.className='sheetBar';
 while(dialog.firstElementChild.id!==body)bar.append(dialog.firstElementChild);
 dialog.prepend(bar);
}
document.querySelector('#studio header').classList.add('sheetBar');
document.querySelector('#libraryBox .libtop').classList.add('sheetBar');

// Buttons in the fixed bar don't need WebView's synthetic mouse sequence.
// Leave keyboard, accessibility clicks and drags on the normal event path.
{
 const barButton=e=>e.target.closest('main>nav button,#openQueue');
 for(const bar of document.querySelectorAll('main>nav,main>#pins')){
 let origin;
 bar.addEventListener('touchstart',e=>{
   const button=barButton(e),t=e.touches[0];
   origin=button&&e.touches.length===1?{button,x:t.clientX,y:t.clientY}:null;
 },{passive:true});
 bar.addEventListener('touchcancel',()=>{origin=null},{passive:true});
 bar.addEventListener('touchend',e=>{
   const start=origin;origin=null;
   if(!start||!e.cancelable||e.defaultPrevented||e.touches.length||barButton(e)!==start.button)return;
   const t=e.changedTouches[0];
   if(Math.hypot(t.clientX-start.x,t.clientY-start.y)>10)return;
   e.preventDefault();
   start.button.click();
 },{passive:false});
 // Measure the normal click path too, including accessibility and keyboard input.
 bar.addEventListener('click',e=>{
   const button=barButton(e);
   if(!button)return;
   const begin=performance.now();
   const key=button.id==='openQueue'?'queue':'tab'+Array.from(bar.querySelectorAll('button')).indexOf(button);
   queueMicrotask(()=>requestAnimationFrame(()=>{
     const frame=Math.round(performance.now()-begin);
     requestAnimationFrame(()=>device.send({action:'timing',key,frame,total:Math.round(performance.now()-begin)}));
   }));
 },true);
 }
}
