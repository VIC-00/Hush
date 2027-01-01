// Accept only tagged music or recognizable music download patterns.
const artworkNotes=new Map();
function coverKey(value){
 return String(value||'').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
}
function cleanMusicName(value){
 return value.replace(/\.(mp3|m4a|flac|wav|ogg|opus)$/i,'')
  .replace(/^y2mate\.com\s*-\s*/i,'').replace(/[_ -][\w-]{11}(?:-\d)?$/g,m=>/[A-Z]/.test(m)&&/[a-z]/.test(m)&&/\d/.test(m)?'':m)
  .replace(/_mp3_\d+$/i,'').replace(/_/g,' ')
  .replace(/\s*[[(]?\b(?:official (?:music |lyric )?(?:video|audio|visualizer)|music video|lyric video|lyrics|visualizer|\d+\s*kbps)\b[\])]?/ig,' ')
  .replace(/\s*[(\[]?\b(?:feat(?:uring)?|ft)\.?\s+[^)\]]*[)\]]?/ig,' ')
  .replace(/\s+/g,' ').trim();
}
function coverTerms(raw,artist){
 artist=String(artist||'').trim().replace(/ - Topic$/i,'');
 if(['unknownartist','unknown','localaudio',''].includes(coverKey(artist)))artist='';
 if(/^(aud|vid|ptt|rec|wa|recording|voice|whatsapp|call)[-_ ]*\d*\b|^\d{8}[_ -]\d+|https?:|@|[\\/]/i.test(raw))return null;
 let title=cleanMusicName(raw);
 if(artist&&title.toLowerCase().startsWith(artist.toLowerCase()+' ')&&/y2mate|official|_mp3_/i.test(raw)){
   title=title.slice(artist.length).replace(/^\s*[-–—]?\s*/,'');
 }
 const parts=title.split(/\s+[-–—]\s+/);
 if(parts.length>1&&(!artist||coverKey(parts[0])===coverKey(artist))){
   artist=parts.shift();title=parts.join(' - ');
 }
 if(!/\p{L}/u.test(title)||title.length>140)return null;
 if(!artist&&(!/(_mp3_\d+|y2mate\.com|official[_ ]|music[_ ]video)/i.test(raw)||!title.includes(' ')))return null;
 return {artist,title};
}
function trackCoverTerms(i){
 const title=songs[i],artist=artists[i],file=meta(i).name||'';
 const display=coverTerms(title,artist);
 // displayTitle strips download suffixes. Recover only structured music names.
 if(file&&/(_mp3_\d+|y2mate\.com|official[_ ]|music[_ ]video|\s[-–—]\s)/i.test(file)){
   const original=coverTerms(file,artist);
   if(original&&(!display||(!display.artist&&original.artist)||/ mp3 \d+$/i.test(display.title)))return original;
 }
 return display;
}
function chooseCover(terms,seconds,album,rows){
 const candidates=[];
 const key=s=>coverKey(s.replace(/\s+(?:and|x|&|ft\.?|feat\.?)\s+/ig,' '));
 const title=key(terms.title),artist=key(terms.artist);
 for(const row of rows){
   const a=key(row.artist||''),t=key(cleanMusicName(row.title||''));
   if(!a||!t||!seconds||!row.ms)continue;
   const delta=Math.abs(row.ms/1000-seconds);
   const exact=artist?artist===a&&title===t:title===a+t;
   const lead=key((row.artist||'').split(/, | & | feat\.? /i)[0]);
   const collaboration=lead&&lead!==a&&delta<=4&&(artist?artist===lead&&title===t:title===lead+t);
   if((!exact&&!collaboration)||delta>10)continue;
   const same=!!coverKey(album)&&coverKey(album)===coverKey(row.album);
   const single=coverKey(row.album)===coverKey(row.title+' Single');
   candidates.push({row,score:(exact?200:0)+(same?100:0)+(single?10:0)+(delta<=4?5:0),delta});
 }
 candidates.sort((a,b)=>b.score-a.score||a.delta-b.delta);
 const best=candidates[0];
 if(!best)return null;
 if(candidates.some(c=>c.score===best.score&&coverKey(c.row.album)!==coverKey(best.row.album)))return null;
 return best.row;
}
function missingDetail(i){
 return artworkNotes.get(i)||(!trackCoverTerms(i)?'Check artist and title':!lengths[i]?'Missing duration':artists[i]);
}
function bulkArtwork(){
 const count=local().filter(i=>!meta(i).art&&meta(i).source!=='Removed').length;
 panel('Missing covers','<p>'+count+' tracks without artwork</p><p>Search Apple for each song by artist and title, including names extracted from music filenames. Hush saves clear matches locally and leaves uncertain tracks for review. Existing covers and audio files stay unchanged.</p><p>Uses Wi-Fi or mobile data. Keep this screen open. You can stop anytime and keep saved covers.</p>'+
 (count?button('Search & download','downloadArtwork()','Check local artwork first',true):''),'art()');
}
async function downloadArtwork(){
 if(scanning)return libMsg('Another scan is running.');
 const ids=local().filter(i=>!meta(i).art&&meta(i).source!=='Removed');
 scanning=true;abort=false;
 let skipped=0,unmatched=0,searched=0,saved=0,checked=0,errors=0,localCount=0,next=0,failures=0,reason='';
 panel('Finding artwork','<p id="bulkStatus" role="status"></p><progress id="bulkProgress" style="width:100%;accent-color:var(--accent)" max="'+ids.length+'"></progress>'+button('Stop','stop()'),'art()');
 const status=$('#bulkStatus'),progress=$('#bulkProgress');
 const open=()=>libBox.open&&status.isConnected;
 const running=()=>open()&&!abort;
 const update=()=>{
   status.textContent=checked+' of '+ids.length+' checked · '+saved+' downloaded · '+localCount+' local';
   progress.value=checked;
 };
 update();
 try{
   for(const i of ids){
     if(!running())break;
     if(!fileData[i]||meta(i).art||meta(i).source==='Removed'){skipped++;checked++;update();continue}
     if(await device.loadCover(i,true)){localCount++;saveLP();checked++;update();continue}
     const terms=trackCoverTerms(i);
     if(!terms||!lengths[i]){artworkNotes.delete(i);skipped++;checked++;update();continue}
     while(running()&&Date.now()<next)await new Promise(resolve=>setTimeout(resolve,200));
     if(!running())break;
     status.textContent=checked+' of '+ids.length+' checked · '+saved+' downloaded · '+terms.title;
     next=Date.now()+3200;
     try{
       searched++;
       const response=await fetch('/art-search?q='+encodeURIComponent([terms.artist,terms.title].filter(Boolean).join(' ')),{cache:'no-store'});
       if(!response.ok)throw Error();
       const hit=chooseCover(terms,lengths[i],meta(i).album,await response.json());
       if(!hit){artworkNotes.set(i,'No clear match · '+terms.title);unmatched++;}
       if(hit&&running()&&!meta(i).art&&meta(i).source!=='Removed'){
         const image=await fetch('/art-image?large=1&url='+encodeURIComponent(hit.url),{cache:'no-store'});
         if(!image.ok)throw Error();
         const blob=await image.blob();
         const bitmap=await createImageBitmap(blob);
         bitmap.close();
         if(!running())break;
         if(fileData[i]&&!meta(i).art&&meta(i).source!=='Removed'){
           try{await fileDB('cover:'+i,blob)}catch{checked++;errors++;reason='Could not save artwork. Check available storage.';break}
           Object.assign(meta(i),{art:true,source:'Custom'});
           delete meta(i).issue;
           artworkNotes.delete(i);saveLP();saved++;setLibCover(i,blob);
         }
       }
       failures=0;
     }catch{
       artworkNotes.set(i,'Search failed · Retry later');errors++;
       if(++failures>=3){checked++;reason='Search unavailable. Check your connection and retry later.';break}
     }
     checked++;update();
   }
 }finally{
   scanning=false;saveLP();refreshLib(true);
   if(open())panel(abort||reason?'Search stopped':'Artwork results',
     '<p>'+saved+' downloaded · '+localCount+' found locally · '+errors+' failed</p><p>'+checked+' of '+ids.length+' checked · '+searched+' searched online · '+unmatched+' without a clear match · '+skipped+' skipped</p><p>'+reason+'</p>'+
     button('Review missing covers','review(0)',local().filter(i=>!meta(i).art&&meta(i).source!=='Removed').length+' remaining')+
     button('Search again','bulkArtwork()'),'art()');
 }
}
