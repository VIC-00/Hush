import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync('native-ui.js','utf8');
function clock(){
  let now=0;
  const ctx={track:7,time:0,speed:1,clearTimeout(){},performance:{now:()=>now}};
  runInNewContext(source.slice(source.indexOf('  let anchor=null'),source.indexOf('  function refreshTransport')),ctx);
  return {ctx,at:n=>{now=n;return ctx.lyricPosition()}};
}
test('lyrics interpolate snapshots at the real speed and include bridge latency',()=>{
  const {ctx,at}=clock();
  ctx.anchorLyrics(10,true,1.5,40);
  assert.equal(at(160),10.3);
  assert.equal(at(460),10.75);
  ctx.anchorLyrics(10.75,false);
  assert.equal(at(910),10.75);
});
test('stale anchors stop, seek resets immediately and never leaks between songs',()=>{
  const {ctx,at}=clock();
  ctx.anchorLyrics(1,true);
  assert.equal(at(8000),2.25);
  ctx.anchorLyrics(28,true);
  assert.equal(at(8300),28.3);
  ctx.track=8;
  assert.equal(at(8400),0);
});
test('timed lines schedule before the next 500 ms Android snapshot and cancel on pause',()=>{
  const {ctx,at}=clock();
  let task;
  Object.assign(ctx,{playing:true,document:{hidden:false},np:{open:true},records:[{t:0},{t:.12}],
    setTimeout(fn,delay){task={fn,delay};return 1},clearTimeout(){task=null},lyricClock(){ctx.highlight=ctx.lyricPosition()}});
  ctx.anchorLyrics(0,true);
  ctx.scheduleLyrics(0,0);
  assert.equal(task.delay,120);
  at(120);task.fn();assert.equal(ctx.highlight,.12);
  ctx.anchorLyrics(.12,false);
  ctx.scheduleLyrics(.12,0);
  assert.equal(task,null);
});
