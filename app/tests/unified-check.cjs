const fs=require('node:fs'),http=require('node:http'),os=require('node:os'),path=require('node:path')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hush-vault-'))
const page=fs.readFileSync('.test-build/hush.html','utf8')
const test=`<script>(()=>{
const pipe=new MessageChannel(),chunks=[]
const result=text=>fetch('/result',{method:'POST',body:text})
window.onerror=(message,src,line)=>result(line+' '+message)
const sendTest=m=>pipe.port1.postMessage(JSON.stringify(m))
let restored,stage=0
const sample=Array.from({length:5},(_,i)=>({uri:'content://test/'+i,artist:'Artist',title:'Song '+i,album:'Album',filename:i+'.mp3',folder:'Music',size:100+i,added:i,modified:2,durationMs:210000}))
pipe.port1.onmessage=e=>{
 const m=JSON.parse(e.data)
 if(m.action==='ready'||m.action==='scan'){
  if(m.action==='scan')Object.assign(sample[0],{filename:'Moved.mp3',folder:'Music/New',album:'Rescanned',year:2026,albumArtist:'Various',genre:'Jazz',composer:'Example',trackNumber:4,disc:2})
  if(sessionStorage.reloaded){sample[1].uri='content://test/reindexed';sample[0].filename='Moved.mp3'}
  sendTest({type:'catalog',rawLabels:true,top:36,tracks:sample,queue:[],playing:false,repeat:0,lists:[],plays:{},access:'granted',appearance:{edition:'Print',adaptive:true,mode:'Light'}})
 }
 if(m.action==='archiveBlock'){
  chunks.push(Uint8Array.from(atob(m.data),x=>x.charCodeAt(0)))
  sendTest({type:'archive',id:m.id,ok:true})
 }
 if(m.action==='queue')restored=m
 if(m.action==='archiveSave'){sendTest({type:'archiveResult',message:'Saved'});setTimeout(check,100)}
 if(m.action==='archiveReload'){if(!localStorage.getItem('hush.final.hush.audio.1')?.includes('Preset'))return result('missing before restart');sessionStorage.reloaded='yes';location.reload()}
 if(m.action==='loaded')setTimeout(start,100)
}
window.postMessage('hush','*',[pipe.port2])
function ok(test,label){if(!test)throw Error(label+' '+$('#vaultStatus')?.textContent)}
const pw='disposable test only'
async function start(){
 try{
 if(sessionStorage.reloaded){
   ok(restored?.run===false&&restored.pos===17000&&restored.ids[restored.index]==='content://test/reindexed','paused queue position')
   ok(lists.Test.join()==='6,7'&&likes.includes(7)&&lp.removed.includes(10)&&lp.hidden.includes(9),'library')
   ok(localStorage.getItem('hush.final.ly.content://test/reindexed')?.includes('fixture'),'lyrics')
   ok((await fileDB('mix:123')).size===310000,'artwork')
   ok(!await fileDB('cover:998'),'obsolete asset')
   ok(localStorage.getItem('hush.final.hush.audio.1')?.includes('Preset'),'presets')
   ok(JSON.parse(localStorage.getItem('hush.final.hush.almanac.v1')).exclude.includes('content://test/reindexed'),'almanac')
   return result('PASS')
 }
 if(stage===0){
  stage=1
  libTarget=[6];tagForm();$('#tagalbum').value='Local edit';applyTags()
  rescan();return
 }
 ok(meta(6).album==='Local edit'&&meta(6).year==='2026','edit survives scan')
 ok(keyFor(6,3)==='Various'&&keyFor(6,4)==='Jazz'&&keyFor(6,15)==='Example','metadata groups')
 ok(meta(6).path==='Music/New/Moved.mp3'&&meta(6).disc===2&&meta(6).trackNumber===4,'moved file')
 lp.excluded=['Music'];Care.dirs()
 ok(Care.excluded(6)&&$('#liboptions input:disabled'),'parent exclusion')
 lp.excluded=[];libBox.close()
 await new Promise(resolve=>setTimeout(resolve,100))
 track=7;time=17;historyStack=[6];upcoming=[8];likes=[7];lp.hidden=[9];lp.removed=[10];lists.Test=[6,7]
 localStorage.setItem('hush.final.ly.content://test/1',JSON.stringify({raw:'fixture'}))
 const bands=Array(10).fill(1)
 const tone={freq:Array(10).fill(220),gain:bands,q:bands,fx:bands,simple:[0,0,0],mode:0,room:0,pre:0}
 localStorage.setItem('hush.final.hush.audio.1',JSON.stringify({tone,custom:[['Preset',tone]]}))
 localStorage.setItem('hush.final.hush.almanac.v1',JSON.stringify({version:1,exclude:['content://test/1']}))
 await fileDB('mix:123',new Blob([new Uint8Array(310000)]))
 Care.backup();$('#liboptions .cp').click()
 $('#vaultPass').value=$('#vaultAgain').value=pw
 await Vault.run()
 ok($('#vaultStatus').textContent.includes('destination'),'save')
 }catch(e){result(e.stack)}
}
async function check(){
 try{
 const file=new Blob(chunks)
 await fileDB('cover:998',new Blob(['old']))
 await fileDB('mix:123',new Blob(['other']))
 localStorage.removeItem('hush.final.ly.content://test/1')
 localStorage.removeItem('hush.final.hush.audio.1')
 localStorage.removeItem('hush.final.hush.almanac.v1')
 fileData[7].key='content://test/reindexed'
 for(const [password,f] of [['wrong password',file],[pw,file.slice(0,-1)],[pw,new Blob([file,'!'])]]){
  $('#vaultPass').value=password;await Vault.run(f)
  ok($('#vaultStatus').textContent.includes('Nothing was replaced')&&(await fileDB('mix:123')).size===5,'invalid input')
 }
 $('#vaultPass').value=pw;await Vault.run(file)
 ok($('#libheading').textContent==='Review full restore','preview')
 ok((await fileDB('mix:123')).size===5,'premature overwrite')
 await Vault.apply()
 ok($('#vaultReplace').disabled&& (await fileDB('mix:123')).size===5,'unchecked restore')
 $('#vaultAgree').click()
 ok(!$('#vaultReplace').disabled,'confirmation')
 const original=Storage.prototype.setItem
 let failed=false
 Storage.prototype.setItem=function(k,v){
  if(!failed&&k==='hush.final.hush.deck.v1'){failed=true;throw new DOMException('full','QuotaExceededError')}
  return original.call(this,k,v)
 }
 try{await Vault.apply()}finally{Storage.prototype.setItem=original}
 ok(failed&&$('#vaultStatus').textContent.includes('Restore failed'),'storage failure detected')
 ok(!localStorage.getItem('hush.final.ly.content://test/1')&&(await fileDB('mix:123')).size===5,'rollback')
 $('#vaultPass').value=pw;await Vault.run(file)
 $('#vaultAgree').click()
 await Vault.apply()
 }catch(e){result(e.stack)}
}
})()</script>`
let chrome
const server=http.createServer((req,res)=>{
 if(req.url==='/result'){
  let body='';req.on('data',d=>body+=d);req.on('end',()=>{res.end();finish(body)})
 }else
 if(req.url==='/'){res.setHeader('Content-Type','text/html; charset=UTF-8');res.end(page+test)}
 else{res.writeHead(404);res.end()}
})
const timeout=setTimeout(()=>finish('timeout'),25000)
function finish(body){
 clearTimeout(timeout);console.log(body);process.exitCode=body==='PASS'?0:1
 server.close();chrome.kill()
}
server.listen(0,'127.0.0.1',()=>{
 chrome=require('node:child_process').spawn('google-chrome',['--headless','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--user-data-dir='+dir,'http://127.0.0.1:'+server.address().port+'/'],{stdio:'ignore'})
 chrome.on('exit',()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:3}))
})
