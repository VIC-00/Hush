// HUSH1: random salt, manifest byte length, authenticated manifest and ordered
// 256 KiB asset blocks. Every export derives a new key. No song audio is copied.
const Vault=(()=>{
 const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true})
 const limit=512*1024*1024,block=262144,marker='hush.native.restoring',undo='restore:before'
 const idsKey='hush.native.ids.v1',deck='hush.final.hush.deck.v1',collection='hush.final.hush.collection.1'
 const owned=k=>k.startsWith('hush.final.')||k===idsKey||k==='hush.native.imported'
 const asset=k=>typeof k==='string'&&/^(cover:\d+|mix:\d+|look-[a-zA-Z0-9-]+)$/.test(k)
 const read=()=>Object.fromEntries(Object.keys(localStorage).filter(owned).map(k=>[k,localStorage.getItem(k)]))
 const write=values=>{
  for(const k of Object.keys(localStorage))if(owned(k))localStorage.removeItem(k)
  for(const [k,v] of Object.entries(values))localStorage.setItem(k,v)
 }
 function keys(){
  return db().then(conn=>new Promise((resolve,reject)=>{
   const req=conn.transaction('songs').objectStore('songs').getAllKeys()
   req.onsuccess=()=>resolve(req.result.filter(asset));req.onerror=()=>reject(req.error)
  }))
 }
 async function cipher(password,salt){
  const sub=crypto.subtle
  const base=await sub.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey'])
  const key=await sub.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
  let index=0
  return async(data,opening=false)=>{
   const iv=new Uint8Array(12)
   new DataView(iv.buffer).setUint32(8,index++)
   return new Uint8Array(await sub[opening?'decrypt':'encrypt']({name:'AES-GCM',iv},key,data))
  }
 }
 function catalog(){
  return Care.payload().tracks.map(({id,key,filename,folder,size})=>({id,key,filename,folder,size,tags:{},liked:false,hidden:false}))
 }
 async function pack(password,emit,progress){
  snapshot();flushSessions()
  if(!device.granted)throw Error('access')
  if(!storageOK)throw Error('storage')
  const tracks=catalog(),values=read(),assets=[],blobs=[]
  values[collection]=JSON.stringify(lp)
  values['hush.final.hush.np']=JSON.stringify({prefs,lists})
  values['hush.final.hush.mini.1']=JSON.stringify({pinned,likes,mode})
  for(const k of await keys()){
   const blob=await fileDB(k)
   if(!(blob instanceof Blob))throw Error()
   assets.push([k,blob.type,blob.size]);blobs.push(blob)
  }
  const raw=enc.encode(JSON.stringify({version:1,date:Date.now(),tracks,values,assets}))
  const total=25+raw.length+16+blobs.reduce((n,b)=>n+b.size+16*Math.ceil(b.size/block),0)
  if(total>limit||raw.length>32*1024*1024)throw Error('size')
  const header=new Uint8Array(25)
  header.set(enc.encode('HUSH1'));crypto.getRandomValues(header.subarray(5,21))
  new DataView(header.buffer).setUint32(21,raw.length+16)
  const seal=await cipher(password,header.slice(5,21))
  await emit(header,true)
  const body=await seal(raw)
  for(let i=0;i<body.length;i+=block)await emit(body.subarray(i,i+block))
  for(const [j,b] of blobs.entries()){
   progress(j+1,blobs.length)
   for(let i=0;i<b.size;i+=block)await emit(await seal(await b.slice(i,i+block).arrayBuffer()))
  }
 }
 async function unpack(file,password,progress){
  if(file.size>limit||file.size<41)throw Error()
  let offset=0
  async function take(n){
   if(offset+n>file.size)throw Error()
   const b=await file.slice(offset,offset+n).arrayBuffer()
   if(b.byteLength!==n)throw Error()
   offset+=n;return b
  }
  const header=await take(25),len=new DataView(header).getUint32(21)
  if(dec.decode(header.slice(0,5))!=='HUSH1'||len>32*1024*1024+16)throw Error()
  const open=await cipher(password,header.slice(5,21))
  const m=JSON.parse(dec.decode(await open(await take(len),true)))
  if(m.version!==1||!Array.isArray(m.assets)||!Array.isArray(m.tracks)||m.assets.length>50000||
    !Object.entries(m.values).every(([k,v])=>owned(k)&&typeof v==='string'))throw Error()
  const saved=JSON.parse(m.values[deck]),ids=JSON.parse(m.values[idsKey])
  if(!Array.isArray(ids)||!Array.isArray(saved.queues)||!saved.queues[saved.activeQ]||
    !saved.queues.every(q=>['order','history','ids','seen'].every(k=>Array.isArray(q[k])))||
    !JSON.parse(m.values[collection]).meta||m.tracks.some(t=>ids[t.id]!==t.key))throw Error()
  const blobs=new Map()
  for(const [j,[k,type,size]] of m.assets.entries()){
   if(!asset(k)||blobs.has(k)||typeof type!=='string'||!Number.isSafeInteger(size)||size<0||size>limit)throw Error()
   progress(j+1,m.assets.length)
   const parts=[]
   for(let i=0;i<size;i+=block)parts.push(await open(await take(Math.min(size-i,block)+16),true))
   blobs.set(k,new Blob(parts,{type}))
  }
  if(offset!==file.size)throw Error()
  return {m,blobs}
 }
 // Preserve the archived numeric slots. The catalogue appends new device songs.
 function plan(m,local){
  const matches=matchLibraryTracks(m.tracks,local),live=new Map(local.map(t=>[t.id,t.key]))
  const remap=new Map(),ids=JSON.parse(m.values[idsKey])
  for(let i=6;i<ids.length;i++){
   const old=ids[i],next=live.get(matches.get(i))||(old.startsWith('missing:')?old:'missing:'+i+':'+old)
   ids[i]=next;remap.set(old,next)
  }
  const values={}
  for(const [k,v] of Object.entries(m.values)){
   if(k===idsKey)values[k]=JSON.stringify(ids)
   else if(k.startsWith('hush.final.ly.')){
    const id=k.slice('hush.final.ly.'.length)
    values['hush.final.ly.'+(remap.get(id)||id)]=v
   }else if(k==='hush.final.hush.almanac.v1'||k==='hush.final.hush.audio.1'){
    function translate(x){
     if(Array.isArray(x))return x.map(translate)
     if(x&&typeof x==='object')return Object.fromEntries(Object.entries(x).map(([k,v])=>[remap.get(k)||k,translate(v)]))
     return remap.get(x)||x
    }
    values[k]=JSON.stringify(translate(JSON.parse(v)))
   }else values[k]=v
  }
  return {values,count:matches.size}
 }
 // The old preferences survive until the same transaction that installs all
 // blobs deletes them. A killed process can tell which side committed.
 async function commit(values,blobs){
  const before=read(),conn=await db(),old=await keys()
  await fileDB(undo,before)
  localStorage.setItem(marker,'1')
  try{
   await new Promise((resolve,reject)=>{
    const tx=conn.transaction('songs','readwrite'),store=tx.objectStore('songs')
    tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)
    try{
     for(const k of old)store.delete(k)
     for(const [k,blob] of blobs)store.put(blob,k)
     store.delete(undo)
     write(values)
     localStorage.setItem('hush.native.resume','1')
    }catch(e){tx.abort();reject(e)}
   })
  }catch(e){
   write(before)
   localStorage.removeItem('hush.native.resume')
   localStorage.removeItem(marker)
   await fileDB(undo,{})
   throw e
  }
  localStorage.removeItem(marker)
 }
 async function recover(){
  const before=await fileDB(undo)
  if(before){write(before);localStorage.removeItem('hush.native.resume')}
  localStorage.removeItem(marker)
  device.send({action:'archiveReload'})
 }
 let seq=0,waiter,pending,busy=false,cancelled=false
 function ack(msg){
  if(msg.type==='archiveResult'){busy=false;status(msg.message);return}
  if(msg.id===waiter?.id)waiter.finish(msg.ok)
 }
 function blockOut(data,first=false){
  if(cancelled)throw Error('cancel')
  let binary=''
  for(let i=0;i<data.length;i+=8192)binary+=String.fromCharCode(...data.subarray(i,i+8192))
  return new Promise((resolve,reject)=>{
   const id=++seq,timer=setTimeout(()=>finish(false),30000)
   function finish(ok){clearTimeout(timer);waiter=null;ok?resolve():reject(Error('write'))}
   waiter={id,finish}
   device.send({action:'archiveBlock',first,id,data:btoa(binary)})
  })
 }
 function status(text){
  const el=$('#vaultStatus')
  if(el){el.textContent=text;$('#vaultForm').disabled=busy;$('#vaultCancel').hidden=!busy}
 }
 function progress(i,n){
  if(cancelled)throw Error('cancel')
  status('Processing artwork and fonts · '+i+' / '+n)
 }
 function menu(){
  if(busy)return
  pending=null
  libModal('Full backup','<div class="care"><p>One encrypted file for your library, playlists, hidden and removed tracks, saved queues, artwork, lyrics, Almanac, presets and settings. Music files stay separate. Maximum 512 MB.</p>'+
   '<p>Keep your password safe. Hush cannot recover it. Only restore files you created. Scan your music first.</p>'+
   '<fieldset id="vaultForm" style="border:0;margin:0;padding:0;min-width:0"><label class="cf">Backup password<input id="vaultPass" type="password" autocomplete="off" placeholder="At least 10 characters"></label>'+
   '<label class="cf">Repeat password for export<input id="vaultAgain" type="password" autocomplete="off" placeholder="Leave blank for restore"></label>'+
   '<button class="cr cp" onclick="Vault.run()">Save full backup</button>'+'<label class="cf">Review a backup<input type="file" accept=".hush,application/octet-stream" onchange="if(this.files.length)Vault.run(this.files[0]);this.value=\'\'"></label></fieldset>'+
   '<p id="vaultStatus" role="status"></p><button id="vaultCancel" hidden onclick="Vault.cancel()">Cancel</button></div>')
 }
 async function run(file){
  if(busy||file===null)return
  if(!device.granted)return status('Grant music access and scan your library first.')
  const pw=$('#vaultPass').value
  if(pw.length<10)return status('Enter at least 10 characters.')
  if(!file&&pw!==$('#vaultAgain').value)return status('Passwords do not match.')
  if(playing)return status('Pause playback first so the saved position stays accurate.')
  busy=true;cancelled=false;status(file?'Checking backup…':'Preparing backup…')
  $('#vaultPass').value=$('#vaultAgain').value=''
  try{
   if(!file){
    await pack(pw,blockOut,progress)
    if(cancelled)throw Error()
    status('Choose a local destination.')
    device.send({action:'archiveSave'})
    return
   }
   const {m,blobs}=await unpack(file,pw,progress)
   if(cancelled)throw Error()
   const local=catalog(),{values,count}=plan(m,local)
   if(m.tracks.length&&!count)throw Error('scan')
   const q=JSON.parse(values[deck]),np=JSON.parse(values['hush.final.hush.np'])
   busy=false
   const library=JSON.parse(values[collection])
   const deviceCovers=Object.values(library.meta).filter(x=>x.source==='Device'&&x.art).length
   const countOf=(n,label)=>n+' '+label+(n===1?'':'s')
   const summary=[countOf(q.queues.length,'queue'),countOf(Object.keys(np.lists).length,'playlist'),
    countOf(Object.keys(values).filter(k=>k.startsWith('hush.final.ly.')).length,'lyric file'),
    countOf(blobs.size,'custom asset'),countOf(library.hidden.length,'hidden song'),countOf(library.removed.length,'removed song')]
   libModal('Review full restore','<div class="care"><p>'+esc(new Date(m.date).toLocaleString())+'</p><p>'+count+' of '+m.tracks.length+' songs matched. '+(m.tracks.length-count)+' unavailable.</p><p>'+summary.join(' · ')+'</p>'+
    '<p>'+countOf(deviceCovers,'device cover')+' recorded. Hush reads these again from your music files.</p>'+
    '<p>This replaces settings, playlists, queues, history, lyrics and custom artwork. Audio files stay untouched. Save a current backup first.</p>'+
    '<button class="cr" onclick="Vault.menu()">Cancel</button>'+
    '<label class="cr"><input type="checkbox" id="vaultAgree" onchange="document.getElementById( &quot;vaultReplace&quot; ).disabled=!this.checked">I want to replace my current Hush data</label>'+
    '<button class="cr cp" id="vaultReplace" disabled onclick="Vault.apply()">Replace data and reopen</button></div>')
   pending={values,blobs,inventory:JSON.stringify(local)}
  }catch(e){
   busy=false
   if(!file)device.send({action:'archiveCancel'})
   status(cancelled?'Cancelled.':e.message==='scan'?'No matches. Scan your music first.':file?'Check the password and backup file. Nothing was replaced.':'Could not prepare backup. Check storage and the 512 MB limit.')
  }
 }
 async function apply(){
  if(!pending||busy||!$('#vaultAgree')?.checked)return
  if(playing||pending.inventory!==JSON.stringify(catalog()))return libMsg('Pause playback and review the backup again.')
  busy=true
  const data=pending;pending=null
  clearTimeout(remember.pending)
  try{
   await commit(data.values,data.blobs)
   loaded=false
   clearTimeout(remember.pending)
   device.send({action:'archiveReload'})
  }catch{busy=false;menu();status('Restore failed. Check available storage.')}
 }
 libBox.addEventListener('close',()=>{pending=null;cancelled=true;for(const el of libBox.querySelectorAll('input[type=password]'))el.value=''})
 return {menu,run,apply,ack,recover,cancel(){cancelled=true}}
})()
