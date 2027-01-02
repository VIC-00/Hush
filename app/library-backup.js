// Run before the library, mini-player or playlist preferences are read.
const libraryCommit=(()=>{
 const keys=['hush.collection.1','hush.mini.1','hush.np'].map(k=>'hush.final.'+k)
 const journal='hush.native.library.rollback'
 function recover(){
  const raw=localStorage.getItem(journal)
  if(!raw)return
  const before=JSON.parse(raw)
  // Release expanded records first, so rollback also works at the quota limit.
  keys.forEach(k=>localStorage.removeItem(k))
  keys.forEach((k,i)=>{if(before[i]!==null)localStorage.setItem(k,before[i])})
  localStorage.removeItem(journal)
 }
 recover()
 return (...values)=>{
  const next=values.map(v=>JSON.stringify(v))
  localStorage.setItem(journal,JSON.stringify(keys.map(k=>localStorage.getItem(k))))
  try{
   keys.forEach((k,i)=>localStorage.setItem(k,next[i]))
   localStorage.removeItem(journal)
  }catch(e){recover();throw e}
 }
})()
function matchLibraryTracks(tracks,local){
 const ids=new Set(),used=new Set(),map=new Map()
 const files=new Map(),uris=new Map(local.map(t=>[t.key,t]))
 const signature=t=>JSON.stringify([t.filename,t.size])
 for(const t of local){
  const key=signature(t)
  if(!files.has(key))files.set(key,[])
  files.get(key).push(t)
 }
 for(const t of tracks){
  if(!Number.isSafeInteger(t.id)||t.id<6||ids.has(t.id)||typeof t.key!=='string'||!t.key||
    !Number.isSafeInteger(t.size)||t.size<0||!t.tags||typeof t.tags!=='object'||Array.isArray(t.tags)||
    typeof t.hidden!=='boolean'||typeof t.liked!=='boolean')throw Error()
  ids.add(t.id)
  const direct=uris.get(t.key)
  let match
  if(direct&&direct.size===t.size&&(!t.filename||direct.filename===t.filename))match=direct
  else if(t.size&&typeof t.filename==='string'&&t.filename){
   const options=files.get(signature(t))||[]
   const same=options.filter(x=>x.folder===t.folder)
   if(same.length===1)match=same[0]
   else if(options.length===1)match=options[0]
  }
  if(match&&!used.has(match.id)){used.add(match.id);map.set(t.id,match.id)}
 }
 return map
}
