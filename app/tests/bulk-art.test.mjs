import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const src=readFileSync('bulk-art.js','utf8');
const row={artist:'Rita Ora',title:'Let You Love Me',album:'Phoenix',ms:190000,url:'test'};
test('ignore uncertain artwork matches and private recording names',()=>{
 const {coverTerms,chooseCover}=runInNewContext(src+';({coverTerms,chooseCover})');
 const terms=coverTerms('y2mate.com - Rita Ora - Let You Love Me (Official Video)','Rita Ora - Topic');
 assert.equal(terms.title,row.title);
 assert.equal(coverTerms('AUD-2026','Unknown artist'),null);
 assert.equal(coverTerms('AUD-20260220-WA0001','Test'),null);
 for(const change of [{artist:'Other'},{title:'Let You Love Me (Live)'},{ms:222000}])
   assert.equal(chooseCover(terms,190,'',[{...row,...change}]),null);
 const rows=[row,{...row,album:'Compilation'}];
 assert.equal(chooseCover(terms,190,'',rows),null);
 assert.equal(chooseCover(terms,190,'Phoenix',rows),row);
});
function setup(){
 const state=[{art:true},{},{},{}],events=[],status={isConnected:true};
 const env={scanning:false,abort:false,local:()=>[0,1,2,3],meta:i=>state[i],fileData:[1,1,1,1],
   device:{loadCover:async i=>{if(i===1)state[i].art=true;return !!state[i].art}},
   songs:['','',row.title,'AUD-20261220'],artists:['','',row.artist,'Unknown artist'],lengths:[0,0,190,0],
   panel(){},button(){},libBox:{open:true},$:()=>status,saveLP(){},refreshLib(){},setLibCover(){},
   fileDB:async key=>events.push(key),createImageBitmap:async()=>({close(){}}),
   fetch:async url=>{events.push(url);return {ok:true,json:async()=>[row],blob:async()=>({})}}};
 runInNewContext(src,env);
 return {env,events,state};
}
test('save only missing art, skip local and existing covers on repeat',async()=>{
 const {env,events,state}=setup();
 await env.downloadArtwork();await env.downloadArtwork();
 assert.deepEqual(events,['/art-search?q=Rita%20Ora%20Let%20You%20Love%20Me','/art-image?large=1&url=test','cover:2']);
 assert.equal(state[2].source,'Custom');
 assert.equal(state[3].art,undefined);
});
test('stop during lookup prevents downloads and allows restart',async()=>{
 const {env,events}=setup(),fetch=env.fetch;
 env.fetch=async url=>{env.abort=true;return fetch(url)};
 await env.downloadArtwork();
 assert.equal(events.length,1);
 assert.equal(env.scanning,false);
 env.fetch=fetch;
 await env.downloadArtwork();
 assert.equal(events.at(-1),'cover:2');
});
test('recover music names without artist tags and reject alternate versions',()=>{
 const {coverTerms,chooseCover}=runInNewContext(src+';({coverTerms,chooseCover})');
 const terms=coverTerms('Ayra Starr - Rush','Unknown artist');
 const single={title:'Rush',artist:'Ayra Starr',album:'Rush - Single',ms:185093};
 const rows=[{...single,album:'19 & Dangerous (Deluxe)'},{...single,title:'Rush (Sped Up)'},single];
 assert.equal(chooseCover(terms,185.461,'',rows),single);
 assert.equal(chooseCover(terms,185.461,rows[0].album,rows),rows[0]);
 assert.equal(chooseCover(terms,185,'',[rows[1]]),null);
 const flat=coverTerms('ayra_starr_rush_official_music_video_mp3_70961','<unknown>');
 assert.equal(chooseCover(flat,192,'',rows),single);
 assert.equal(chooseCover(flat,210,'',rows),null);
 for(const name of ['AUD-20261208-WA0001','20260402 123227','private memo','ABC'])
   assert.equal(coverTerms(name,'Unknown artist'),null);
});
test('show unmatched and skipped counts separately',async()=>{
 const {env}=setup();let html;
 env.panel=(_,body)=>html=body;
 env.fetch=async()=>({ok:true,json:async()=>[]});
 await env.downloadArtwork();
 assert.match(html,/1 searched online · 1 without a clear match · 1 skipped/);
});
test('artist collaborations require a close duration and the right lead',()=>{
 const {coverTerms,chooseCover}=runInNewContext(src+';({coverTerms,chooseCover})');
 const terms=coverTerms('24kGoldn - Mood ft. Iann Dior','Unknown artist');
 const match={title:'Mood',artist:'24kGoldn & iann dior',album:'Mood - Single',ms:140000};
 assert.equal(chooseCover(terms,142,'',[match]),match);
 assert.equal(chooseCover(terms,149,'',[match]),null);
 assert.equal(chooseCover(terms,140,'',[{...match,artist:'Other & 24kGoldn'}]),null);
 assert.equal(coverTerms('y2mate.com - rita ora let you love me','Rita Ora').title,'let you love me');
 assert.equal(coverTerms('artist_title_Pkh8UtuejGw-1','Artist').title,'artist title');
});
test('use structured music filename when the display formatter removed the clues',()=>{
 const {env,state}=setup();
 env.songs[3]='the weeknd sacrifice';
 state[3].name='the_weeknd_sacrifice_official_music_video_mp3_70961.mp3';
 assert.equal(env.trackCoverTerms(3).title,'the weeknd sacrifice');
 state[3].name='AUD-20260220-WA0001.mp3';
 assert.equal(env.trackCoverTerms(3),null);
});
test('bulk search leaves intentionally removed covers alone',async()=>{
 const {env,events,state}=setup();
 state[2]={art:false,source:'Removed'};
 await env.downloadArtwork();
 assert.deepEqual(events,[]);
 assert.equal(state[2].source,'Removed');
});
