import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const {homePicks,playbackOrder}=runInNewContext(readFileSync('listening.js','utf8')+';({homePicks,playbackOrder})');
const day=86400000,now=day*100;
const event=(k,days,s=35)=>({k,t:now-days*day,s,len:200});
const eligible=new Map([['a',1],['b',2],['c',3],['never',4]]);
test('Rediscover excludes unplayed, hidden, recently heard and quick skips',()=>{
 const rows=[event('a',1),event('b',15),event('a',40),event('hidden',10),event('c',9,2)];
 assert.deepEqual([...homePicks(rows,eligible,false,now)],[2]);
 assert.equal(homePicks(rows,eligible,false,now,now-7*day).length,0);
});
test('On repeat uses a rolling month, counts short songs and breaks ties by recency',()=>{
 const rows=[event('a',2),event('a',5),event('b',33),event('b',4),event('b',1,3),
   {...event('c',1,10),len:20},event('c',7)];
 assert.deepEqual([...homePicks(rows,eligible,true,now)],[3,1]);
});
const order=(mode,opts={})=>[...playbackOrder(opts.ids||[0,1,2,3],0,mode,
 {omit:0,fav:5,separate:false,...opts},opts.seen||[],[1],{1:{last:90},2:{last:30},3:{last:60}},[1],['A','A','B','C'],opts.random||(()=>.4))];
test('Off, Classic, Fair, Discovery, Favourites and Balanced use their own priorities',()=>{
 assert.deepEqual(order(0),[1,2,3]);
 assert.deepEqual(order(1,{random:(()=>{let i=0;return ()=>[.2,.3,.9][i++]})()}),[3,2,1]);
 assert.deepEqual(order(2,{seen:[2],omit:1}),[3,1]);
 assert.deepEqual(order(3),[2,3,1]);
 assert.deepEqual(order(4,{ids:[0,3,2,1]}),[1,3,2]);
 assert.deepEqual(order(5),[2,1,3]);
});
test('No duplicate picks, adjacent artists deferred and exhausted rounds terminate',()=>{
 for(let i=1;i<=5;i++){
   assert.equal(order(i,{ids:[0]}).length,0);
   const result=order(i,{ids:[0,1,1,2,3],separate:true});
   assert.notEqual(result[0],1);
   assert.deepEqual(result.sort(),[1,2,3]);
 }
 assert.deepEqual(order(2,{seen:[0,1,2,3]}),[]);
});
test('returning to each shuffle mode redraws the order while Fair honours seen songs',()=>{
 for(let mode=1;mode<=5;mode++){
   const q={omit:0,fav:3,separate:false};
   const make=(m,session)=>Array.from(playbackOrder([0,1,2,3,4],0,m,session,[0,1],[],{},[],[],()=>.5));
   const first=make(mode,q);
   make(mode===1?2:1,q);
   const again=make(mode,JSON.parse(JSON.stringify(q)));
   assert.notEqual(first[0],again[0]);
   assert.deepEqual(again.sort(),mode===2?[2,3,4]:[1,2,3,4]);
 }
});
test('Discovery is varied even with distinct listening dates and still favours older tracks',()=>{
 let seed=12;
 const random=()=>((seed=seed*16807%2147483647)/2147483647);
 const first=[0,0,0,0];
 for(let i=0;i<500;i++)first[order(3,{random})[0]]++;
 assert.ok(first[2]>first[3]&&first[3]>first[1]&&first[1]>0);
});
test('Library reuses unlocked automatic queues and protects named copies',()=>{
 const {libraryQueueSlot,queueName}=runInNewContext(readFileSync('listening.js','utf8')+';({libraryQueueSlot,queueName})',{queues:[{name:'All songs'}]});
 assert.equal(queueName('All songs'),'All songs (2)');
 const queues=[{fromLibrary:true},{fromLibrary:false}];
 assert.equal(libraryQueueSlot(queues,1),0);
 queues[0].lock=true;
 assert.equal(libraryQueueSlot(queues,1),-1);
});
