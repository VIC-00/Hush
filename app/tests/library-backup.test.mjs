import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import fs from 'node:fs'
const code=fs.readFileSync('library-backup.js','utf8')+';({matchLibraryTracks,libraryCommit})'
const keys=['hush.collection.1','hush.mini.1','hush.np'].map(k=>'hush.final.'+k)
function setup(){
 const map=new Map(keys.map(k=>[k,'original']))
 const localStorage={getItem:k=>map.get(k)??null,removeItem:k=>map.delete(k),setItem:(k,v)=>map.set(k,v)}
 const start=()=>vm.runInNewContext(code,{localStorage})
 return {map,localStorage,start,...start()}
}
test('remaps reindexed songs and skips ambiguous or reused IDs',()=>{
 const {matchLibraryTracks}=setup()
 const a={id:6,key:'a',tags:{},size:4,filename:'a.mp3',folder:'old',liked:true,hidden:false}
 const b={...a,key:'b',id:9,folder:'new'}
 const c={...b,key:'c',id:10}
 assert.equal(matchLibraryTracks([a],[b]).get(6),9)
 assert.equal(matchLibraryTracks([a],[b,c]).size,0)
 assert.equal(matchLibraryTracks([a],[{...a,size:5}]).size,0)
 assert.throws(()=>matchLibraryTracks([a,a],[b]))
})
test('rollback on quota failure then commit on retry',()=>{
 const {localStorage,map,libraryCommit}=setup()
 const write=localStorage.setItem
 localStorage.setItem=(k,v)=>{if(k===keys[1]&&v==='2')throw Error();write(k,v)}
 assert.throws(()=>libraryCommit(1,2,3))
 assert.deepEqual([...map.values()],Array(3).fill('original'))
 libraryCommit(4,5,6)
 assert.deepEqual([...map.values()],['4','5','6'])
})
test('restart repairs interrupted restore before readers run',()=>{
 const {map,start}=setup()
 map.set('hush.native.library.rollback',JSON.stringify(['a',null,'c']))
 start()
 assert.deepEqual([...map.values()],['a','c'])
})
