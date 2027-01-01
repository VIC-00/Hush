import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync('native-ui.js','utf8');
function player(){
  let now=0;
  const commands=[];
  const context={
    started:true, applying:false, bound:true, track:0, uris:['song'], lastUri:'song',
    playing:false, performance:{now:()=>now}, refreshTransport(){}, searchOnPlayback(){},
    send:msg=>commands.push([msg.action,msg.run]),sync:()=>commands.push(['queue'])
  };
  runInNewContext(source.slice(source.indexOf('  function transport()'),source.indexOf('  function seekNative(')).replace('function transport()', 'let intent=null;function transport()'),context);
  return {context,commands,at:ms=>{now=ms}};
}
test('play sends one command and ignores a stale pause poll and accidental repeat',()=>{
  const {context:p,commands,at}=player();
  p.transport();
  assert.equal(p.playing,true);
  assert.equal(p.acceptTransport({uri:'song',playing:false}),false);
  at(140);p.transport();
  assert.deepEqual(commands,[['toggle',true]]);
  assert.equal(p.acceptTransport({uri:'song',playing:true}),true);
  p.transport();
  assert.deepEqual(commands,[['toggle',true],['toggle',false]]);
});
test('a pending start can be paused and an error is never hidden',()=>{
  const {context:p,commands,at}=player();
  p.transport();at(350);p.transport();
  assert.deepEqual(commands,[['toggle',true],['toggle',false]]);
  assert.equal(p.acceptTransport({uri:'song',playing:true,error:'missing'}),true);
});
test('first play with no native queue still initializes the queue',()=>{
  const {context:p,commands}=player();
  p.bound=false;p.transport();
  assert.deepEqual(commands,[['queue']]);
});

test('skips use a direct index and upcoming edits leave the current track alone',()=>{
  const commands=[];
  const ids=Array.from({length:710},(_,i)=>String(i));
  const p={
    started:true,applying:false,bound:true,available:()=>true,track:14,uris:ids,
    playing:true,lastRun:true,lastUri:'13',lastOrder:JSON.stringify(ids),
    lastSpeed:1,speed:1,lastRepeat:0,nativeRepeat:()=>0,position:()=>0,
    performance:{now:()=>0},searchOnPlayback(){},lineup:()=>({ids,index:p.track}),
    send:msg=>commands.push(msg)
  };
  runInNewContext(source.slice(source.indexOf('  function resetSync('),source.indexOf('  // Keep ordinary transport')),p);
  p.sync(true);
  assert.equal(commands[0].action,'jump');
  assert.equal(commands[0].index,14);
  assert.equal(commands[0].uri,'14');
  assert.equal(commands[0].ids,undefined);
  p.track=13;
  p.sync(true);
  assert.equal(commands[1].index,13);
  p.sync(false);
  assert.equal(commands.length,2);
  ids.pop();
  p.sync(false);
  assert.equal(commands[2].action,'upcoming');
  assert.equal(commands[2].ids.length,695);
  assert.equal(commands[2].pos,undefined);
  assert.equal(commands[2].run,undefined);
  assert.equal(commands[2].index,13);
  assert.equal(commands[2].uri,'13');
  ids.splice(14);p.sync(false);
  assert.deepEqual(Array.from(commands[3].ids),[]);
  assert.equal(commands[3].action,'upcoming');
  ids.push('77');p.sync(true);
  assert.equal(commands[4].action,'queue');
  assert.equal(commands[4].restart,true);
});
