// This file is appended to the approved UI's classic script at build time.
// Android owns playback. The UI owns presentation, navigation and queue edits.
window.device = (() => {
  let warmupAllowed=false, channel, started=false, applying=false, lastOrder='', lastRepeat=-1, lastSpeed=1;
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
  let lastIndex=-1;
  function resetSync(order,index){
    searchOnPlayback();
    const q=order===undefined?lineup():null;
    lastIndex=index??q.index;
    lastOrder=order??JSON.stringify(q.ids);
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
      // A reorder does not change playback intent. Never send a stale time
      // or a seek for the song that is already in the decoder.
      if(bound&&!explicit&&lastIndex===q.index&&lastUri===uris[track]&&lastRun===playing&&lastRepeat===nativeRepeat()&&lastOrder){
        const previous=JSON.parse(lastOrder);
        if(q.ids.slice(0,q.index+1).every((id,i)=>id===previous[i])){
          send({action:'upcoming',index:q.index,uri:lastUri,ids:q.ids.slice(q.index+1)});
          if(lastSpeed!==speed){lastSpeed=speed;send({action:'speed',rate:speed});}
          resetSync(key,q.index);
          return;
        }
      }
      ignoreBefore=performance.now()+700;
      const args={pos:position(),repeat:nativeRepeat(),run:playing,restart:explicit};
      if(bound&&key===lastOrder&&lastUri!==uris[track]){
        send({...args,action:'jump',index:q.index,uri:uris[track],count:q.ids.length});
      }else send({...q,...args,action:'queue'});
      bound=true;
    } else {
      if(lastRun!==playing) {
        send({action:'toggle',run:playing});
        ignoreBefore=performance.now()+600;
      }
      if(lastRepeat!==nativeRepeat())send({action:'repeat',value:nativeRepeat()});
    }
    if(lastSpeed!==speed){lastSpeed=speed;send({action:'speed',rate:speed});}
    resetSync(key,q.index);
  }
  // Keep ordinary transport taps independent of queue size. Only a first play
  // without a native playlist needs to send the full list.
  let intent=null;
  // Extrapolate only the visible lyric clock, never the saved queue position.
  // Media3 snapshots correct drift and stop advancement during buffering.
  let anchor=null, lyricTimer=0;
  function lyricPosition(now=performance.now()){
    if(!anchor||anchor.track!==track)return time;
    return anchor.seconds+(anchor.run?Math.min(1.25,Math.max(0,now-anchor.at)/1000)*anchor.rate:0);
  }
  function anchorLyrics(seconds,run,rate=speed,delay=0){
    anchor={track,seconds,run,rate,at:performance.now()-Math.max(0,Math.min(350,delay))};
    clearTimeout(lyricTimer);lyricTimer=0;
  }
  function scheduleLyrics(t,j){
    if(lyricTimer||!playing||!anchor?.run||document.hidden||!np.open||!records.length)return;
    const next=records[j+1]?.t;
    const words=records[j]?.words?.length&&(config.sync!=='Line'||scene==='karaoke');
    if(!words&&next==null)return;
    const wait=next==null?33:Math.max(8,1000*(next-t)/anchor.rate);
    lyricTimer=setTimeout(()=>{
      lyricTimer=0;
      if(!document.hidden&&np.open&&playing&&anchor?.run)lyricClock();
    },Math.min(words?33:500,wait));
  }
  function refreshTransport(){
    if(intent)anchorLyrics(lyricPosition(),playing);
    if(np.open&&!verse.hidden){
      const v=$('#vplay');
      v.ariaLabel=playing?'Pause':'Play';
      v.innerHTML=icon(playing?'M6 5H9V19H6ZM15 5H18V19H15Z':'M7 4L20 12L7 20Z',true);
      lyricClock();
    }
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
    anchorLyrics(t,playing);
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
        const chain=[...historyStack,track,...upcoming];
        const k=!m.shuffle&&chain[m.queueIndex]===i?m.queueIndex:chain.indexOf(i);
        if(k>=0){historyStack=chain.slice(0,k);upcoming=chain.slice(k+1);}
        track=i;
        if(!seen.includes(i))seen.push(i);
        recentAll=[i,...recentAll.filter(j=>j!==i)].slice(0,100);
        refreshLib.key=null; if(!Almanac.blocked(i))usage[i]={last:Date.now(),count:(usage[i]?.count||0)+1};
        connectAudio();
      }
      time=Math.max(0,m.position/1000);
      anchorLyrics(time,!!m.playing&&!m.buffering&&!m.error,m.playbackRate||speed,m.sampledAt?Date.now()-m.sampledAt:0);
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
  function refreshCover(i,old){
    coverIds.delete(old);coverIds.set(covers[i],i);
    for(const node of document.images)if(node.getAttribute('src')===old)node.src=covers[i];
  }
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
    if(!available(i)||meta(i)!==info||info.source==='Removed'||(!manual && info.source==='Custom'))return false;
    const old=covers[i];
    const url=URL.createObjectURL(blob);
    const image=new Image();
    image.src=url;
    try{await image.decode();}catch{URL.revokeObjectURL(url);return false;}
    if(covers[i]!==old||info.source==='Removed'){URL.revokeObjectURL(url);return false;}
    coverIds.delete(old);coverIds.set(url,i);covers[i]=url;info.art=true;cache.delete(i);
    if(!manual)info.source='Device';
    for(const node of document.images)if(node.getAttribute('src')===old)node.src=url;
    if(old?.startsWith('blob:'))URL.revokeObjectURL(old);
    if(i===track){displayed=-1;draw();}
    return true;
  }
  function loadCover(i,retry=false){
    if(!available(i)||!uris[i]||meta(i).source==='Removed')return Promise.resolve(false);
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
  },{rootMargin:"180px 0px"});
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
    // Prefetch the next screen from local files only, once per new lineup.
    if(warmupAllowed&&started&&observe.next!==upcoming[0]){
      observe.next=upcoming[0];
      (window.requestIdleCallback||window.setTimeout)(()=>{
        for(const id of upcoming.slice(0,8))loadCover(id);
      });
    }
  }
  let scanning=false, unreadable=0, scanTimeout;
  function scanDone(note){
    clearTimeout(scanTimeout);
    const summary=note||library().length+' songs available';
    const line=libBox.open&&$('#importState');
    if(line)line.textContent=summary;
    if(scanning&&!line)libNote(summary);
    scanning=false;
  }
  function access(){
    if(!granted)return send({action:'access'});
    if(scanning)return;
    scanning=true;
    if(libBox.open&&$('#importState'))$('#importState').textContent='Scanning device audio…';
    else libNote('Scanning device audio…');
    scanTimeout=setTimeout(()=>scanDone('Scan taking longer than expected. Try again.'),30000);
    send({action:'scan'});
  }
  function catalog(m){
    document.documentElement.style.setProperty('--cutout',Math.max(0,m.top||0)+'px');
    refreshLib.key=null;
    $('#qrows')._queue=null;
    applying=true;
    const first=!started;
    legacy=m.legacy||[];
    granted=m.access==='granted';
    if(first){
      Ways.install();
      loadLP();
      // Playlists is a separate tab. Its saved category must not stop the
      // first Library visit from reusing the off-screen All songs shelf.
      if(cat===6){cat=0;pickSort();}
      lp.demo=false;
      const saved=JSON.parse(localStorage.getItem('hush.final.hush.deck.v1')||'{}');
      if(saved.queues?.length){
        queues=saved.queues;activeQ=saved.activeQ||0;
        usage=saved.usage||{};recentAll=saved.recentAll||[];
      }
      uris=JSON.parse(localStorage.getItem(storageKey)||'[null,null,null,null,null,null]');
      ids=new Map(uris.map((id,i)=>[id,i]));
    }
    const previous=new Set(Object.keys(fileData));
    let added=0;
    unreadable=m.unreadable||0;
    fileData={};
    const importing=first && !localStorage.getItem('hush.native.imported');
    const initialLength=uris.length;
    for(const t of m.tracks){
      if(m.rawLabels){
        const title=t.title.trim()||t.filename;
        const clean=title.includes('_')||title===t.filename
          ? title.replace(/\.(mp3|m4a|ogg|wav|flac|opus|aac)$/i,'').replace(/_+/g,' ').replace(/\s+/g,' ').trim() : null;
        t.title=clean?clean.replace(/\s+[(\[]?official (music )?(video|audio)\b.*$/i,'').trim()||clean:title;
        if(!t.artist.trim()||t.artist==='<unknown>')t.artist='Unknown artist';
      }
      let i=ids.get(t.uri);
      if(i===undefined){i=uris.length;ids.set(t.uri,i);uris.push(t.uri);}
      if(!previous.delete(String(i)))added++;
      fileData[i]={key:t.uri,url:'native:'+i};
      const old=meta(i);
      if(old.modified!==t.modified*1000 || old.size!==t.size){
        attempted.delete(i);
        if(old.source==='Device')old.art=false;
      }
      // Previous Android builds only received genre, composer and album artist
      // through manual edits. Preserve those on the first enriched scan.
      if(!old.deviceTags){
        for(const k of ['genre','composer','albumArtist'])if(old[k])(old.edits??={})[k]=old[k];
        old.deviceTags=true;
      }
      const edits=old.edits||{};
      const tags={album:t.album,year:t.year?String(t.year):'',albumArtist:t.albumArtist,composer:t.composer,genre:t.genre};
      for(const [key,value] of Object.entries(tags))old[key]=edits[key]??(value&&value!=='<unknown>'?value:'');
      Object.assign(old,{name:t.filename,folder:t.folder,volume:t.volume,disc:t.disc||0,trackNumber:t.trackNumber||0,
        path:((t.folder&&t.folder!=='/')?t.folder+'/':'')+t.filename,
        size:t.size,modified:t.modified*1000,added:t.added*1000,format:t.filename.split('.').pop().toUpperCase()});
      songs[i]=old.title||t.title;artists[i]=old.artist||t.artist;lengths[i]=Number.isSafeInteger(t.durationMs)&&t.durationMs>0 ? t.durationMs/1000 : 0;
      if(!attempted.has(i)){
        if(covers[i]?.startsWith('blob:'))URL.revokeObjectURL(covers[i]);
        coverIds.delete(covers[i]);covers[i]=defaultCover(i)+'#'+i;coverIds.set(covers[i],i);
        if(!old.source)old.art=false;
      }
      if(importing && m.plays[t.uri] && !usage[i])usage[i]={count:m.plays[t.uri],last:0};
    }
    if(!first){
      for(const i of previous){checked.delete(+i);attempted.delete(+i)}
      randomLib=[];sxIndex=[];
    }
    if(uris.length!==initialLength)localStorage.setItem(storageKey,JSON.stringify(uris));
    const pool=library();
    const restored=first&&granted&&localStorage.getItem('hush.native.resume')==='1';
    if(restored&&queues.length){
      const saved=current(),prior=saved.history.filter(available);
      m.queue=[...prior,saved.track,...saved.order].filter(available).map(i=>uris[i]);
      m.queueIndex=available(saved.track)?prior.length:0;
      m.uri=m.queue[m.queueIndex];m.position=available(saved.track)?Math.round(saved.pos*1000):0;
      m.repeat=[0,2,1][saved.repeat]||0;m.shuffle=false;m.playing=false;
    }
    const order=m.queue?.map(id=>ids.get(id)).filter(available)||[];
    const selected=ids.get(m.uri);
    const native=order.includes(selected);
    bound=native;
    const list=native?order:pool;
    const newSession=!queues.length;
    if(newSession)queues=[{...newQ('All songs',list),fromLibrary:true}];
    // Older releases created an unmarked startup session. Preserve every
    // existing session and only adopt the default when no Library slot exists.
    if(!queues.some(x=>x.fromLibrary)&&queues[0]?.name==='All songs'&&queues[0].fromLibrary===undefined)
      queues[0].fromLibrary=true;
    const q=current();
    if(newSession||!q.ids?.length){
      q.ids=native&&list.length===pool.length ? pool.slice() : list.slice();
    }
    q.ids=[...new Set(q.ids.filter(available))];
    if(!q.ids.length)q.ids=pool.slice();
    track=native?selected:list[0]??0;
    const index=native&&!m.shuffle&&list[m.queueIndex]===track?m.queueIndex:Math.max(0,list.indexOf(track));
    historyStack=list.slice(0,index);upcoming=list.slice(index+1);
    seen=(q.seen||[]).filter(available);
    if(newSession||!q.seen?.length||!native)seen=pool.filter(i=>usage[i]?.count);
    if(native&&!seen.includes(track))seen.push(track);
    time=native?m.position/1000:0;
    playing=native&&!!m.playing;
    anchorLyrics(time,playing);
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
    if(first)tab(0);
    if(first) {
      if(speed!==1){lastSpeed=speed;send({action:'speed',rate:speed});}
      if(!granted)Welcome.init();
    }
    else {
      if($('#intro').open && granted)Welcome.nativeScan(pool);
      if(libActive)refreshLib(true);
      if(homeTab===0)tab(0);
      if(sx.open){sxBuild();sxRender()}
      if(libBox.open&&document.getElementById("libheading").textContent==='Music folders')Care.dirs();
      if(granted)scanDone(unreadable?'Storage unavailable · showing cached results':pool.length+' available · '+added+' added · '+previous.size+' unavailable');
      else scanDone('Music access required');
    }
    applying=false;
    if(restored){
      if(available(track)){bound=false;lastOrder='';sync(true);}
      else send({action:'clear'});
      localStorage.removeItem('hush.native.resume');
    }
    if(!first && m.access!=='granted')feedback('Music access is required');
    const reveal=()=>{
      color();
      document.documentElement.classList.add('native-ready');
      requestAnimationFrame(()=>{
        send({action:'loaded'});
        if(!granted)return;
        const idle=window.requestIdleCallback||window.setTimeout;
        const warmup=()=>idle(()=>{
          warmupAllowed=true;
          observe();
          prepareShelf();
          idle(()=>{if(!deck.open&&!historyView&&!multi&&!$('#qterm').value&&upcoming.length)showRows();});
        });
        // Keep hidden rows and offscreen artwork out of the initial Home draw.
        if(first)requestAnimationFrame(()=>setTimeout(warmup,250));
        else warmup();
      });
    };
    if(first)Promise.race([loadCover(track),new Promise(r=>setTimeout(r,110))]).then(reveal);
    else reveal();
  }
  window.addEventListener('message',e=>{
    if(e.data!=='hush'||channel||!e.ports[0])return;
    channel=e.ports[0];
    channel.onmessage=evt=>{
      const msg=JSON.parse(evt.data);
      try {
        if(msg.type==='archive'||msg.type==='archiveResult')return Vault.ack(msg);
        if(msg.type==='unchanged')scanDone(unreadable?'Storage unavailable · showing cached results':library().length+' available · no changes');
        if(msg.type==='catalog')catalog(msg);
        if(msg.type==='state')update(msg);
        if(msg.type==='resync'){lastOrder='';bound=false;sync(true);}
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
    if(localStorage.getItem('hush.native.restoring')){
      Vault.recover().catch(()=>feedback('Unable to recover restore. Reopen Hush.'));
      return;
    }
    send({action:'ready'});
  });
  return {
    legacyHidden(){return legacy.map((row,i)=>qb(row.label,'device.restore('+i+')')).join('')},
    restore(i){send({action:'restore',uri:legacy[i].uri});libBox.close()},
    lyricPosition,anchorLyrics,scheduleLyrics,transport,sync,send,color,loadCover,refreshCover,seek:seekNative,get granted(){return granted;},access};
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

// Keep the last virtualized shelf mounted while Home is visible.
function shelfKey(){
 if(selectLib||cat===6||cat===19||lp.layout===5)return null;
 return JSON.stringify([cat,group,needle.value,filterBy,format,sort,desc,lp.layout,track,playing,likes.length]);
}
function reuseShelf(f){
 if(libActive||!refreshLib.key||refreshLib.key!==shelfKey())return false;
 return f?f.cat===cat&&f.group===group&&f.term===needle.value&&f.filter===filterBy&&f.format===format&&f.sort===sort&&f.desc===desc:
   cat===0&&group===null&&!needle.value&&!filterBy&&!format;
}
function prepareShelf(){
 if(libActive||cat!==0||group!==null||needle.value||selectLib||filterBy||format||$('#intro').open||lp.layout===5||lp.layout===2||lp.layout===4)return;
 refreshLib(false,true);
}

document.addEventListener('click',e=>{
 if(!e.target.closest('button[onclick="previous()"],button[onclick="advance(false)"]'))return;
 const start=performance.now();
 queueMicrotask(()=>requestAnimationFrame(()=>{
   const frame=Math.round(performance.now()-start);
   requestAnimationFrame(()=>device.send({action:'timing',key:'track',frame,total:Math.round(performance.now()-start)}));
 }));
},true);

function askLookName(){
 return new Promise(resolve=>{
   hushChoice.innerHTML='<div class="sheetBar"><strong id="choiceTitle">Save as</strong><button type="button">Cancel</button></div><form><input id="saveLookName" maxlength="45" placeholder="Name" aria-label="Name" required><button id="saveLookSubmit">Save</button></form>';
   const field=$('#saveLookName');
   let value='';
   hushChoice.querySelector('button').onclick=()=>hushChoice.close();
   hushChoice.querySelector('form').onsubmit=e=>{
     e.preventDefault();value=field.value.trim();
     if(value)hushChoice.close();
   };
   hushChoice.addEventListener('close',()=>resolve(value),{once:true});
   hushChoice.showModal();field.focus();
 });
}

function cycleShuffle(){
 if(current().lock)return feedback('Unlock the queue to change shuffle');
 selectMode((strategy+1)%options.length);
 if($('#panel').open)openPanel(0);
 feedback('Shuffle · '+options[strategy]);
}
{
 const buttonOf=e=>e.target.closest('button[onclick="act(1)"],#qmix');
 let hold,skip;
 function cancel(){if(hold)clearTimeout(hold.timer);hold=null}
 document.addEventListener('pointerdown',e=>{
   cancel();skip=null;
   const button=buttonOf(e);
   if(!button||!e.isPrimary||e.button!==0)return;
   hold={x:e.clientX,y:e.clientY,id:e.pointerId,timer:setTimeout(()=>{
     if(button.isConnected){skip=button;shuffleMenu()}
     cancel();
   },500)};
 },true);
 document.addEventListener('pointermove',e=>{
   if(hold&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>10)cancel();
 },true);
 for(const event of ['pointerup','pointercancel'])document.addEventListener(event,e=>{
   if(hold?.id===e.pointerId)cancel();
 },true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});
 document.addEventListener('contextmenu',e=>{if(buttonOf(e))e.preventDefault()},true);
 document.addEventListener('click',e=>{
   if(skip&&buttonOf(e)===skip){skip=null;e.preventDefault();e.stopImmediatePropagation()}
 },true);
 document.addEventListener('keydown',e=>{
   if(buttonOf(e)&&e.key==='F10'&&e.shiftKey){e.preventDefault();shuffleMenu()}
 });
}
function currentArtwork(){
 if(!available(track))return feedback('Choose a song first');
 sheet.close();libTarget=[track];coverForm();
}
function confirmRemoveArt(){
 const label=libTarget.length===1?esc(songs[libTarget[0]]):libTarget.length+' songs';
 libModal('Remove artwork','<p>Remove artwork for '+label+' in Hush? Saved cover copies will be deleted. Pictures inside music files will be hidden. Your files stay unchanged.</p>'+qb('Remove artwork','removeSelectedArt()')+qb('Cancel','libBox.close()'));
}
function redrawArtwork(){
 cache.clear();displayed=-1;rotationKey='';saveLP();
 if(homeTab!==2)tab(homeTab);
 if(selectLib)endSelect();
 draw();if(deck.open)renderDeck();
}
async function removeSelectedArt(){
 const targets=libTarget.slice();
 try{
   const store=await db();
   await new Promise((resolve,reject)=>{
     const tx=store.transaction('songs','readwrite');
     tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
     for(const i of targets)tx.objectStore('songs').delete('cover:'+i);
   });
 }catch{return libMsg('Could not remove the saved artwork. Please retry.')}
 for(const i of targets){
   const old=covers[i];
   Object.assign(meta(i),{source:'Removed',art:false});
   covers[i]=defaultCover(i)+'#'+i;
   device.refreshCover(i,old);
   if(old?.startsWith('blob:'))URL.revokeObjectURL(old);
 }
 libBox.close();redrawArtwork();feedback('Artwork removed');
}
async function restoreDeviceArt(){
 const targets=libTarget.filter(i=>meta(i).source==='Removed');
 libBox.close();
 let restored=0;
 for(const i of targets){
   meta(i).source='Device';
   if(await device.loadCover(i,true))restored++;
 }
 redrawArtwork();feedback(restored+' device covers restored');
}
