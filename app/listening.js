// Only completed or substantial plays from the personal Almanac count.
function homePicks(rows, eligible, repeatList, now, reset=0) {
 const day=86400000, scores=new Map();
 for(const e of rows){
   if(!eligible.has(e.k)||!(e.t>=reset&&e.t<=now)||!(e.s>=1))continue;
   if(e.end!=='done'&&e.s<Math.min(30,e.len>0?e.len/2:30))continue;
   const stat=scores.get(e.k)||{id:eligible.get(e.k),last:0,count:0};
   stat.last=Math.max(stat.last,e.t);
   if(now-e.t<=30*day)stat.count++;
   scores.set(e.k,stat);
 }
 return [...scores.values()].filter(x=>repeatList?x.count>=2:now-x.last>=7*day)
   .sort((a,b)=>repeatList?b.count-a.count||b.last-a.last:a.last-b.last)
   .slice(0,4).map(x=>x.id);
}

// Rank once per round. Each priority list visits each entry once, apart
// from deferring a same-artist run until it can be separated.
function playbackOrder(ids, track, mode, q, seen, recent, usage, likes, artists, random=Math.random){
 if(!mode)return ids.slice(ids.indexOf(track)+1);
 const heard=new Set(seen), blocked=new Set(recent.slice(0,q.omit)), liked=new Set(likes);
 const name=i=>(artists[i]||'').trim().toLowerCase();
 const rows=[];
 for(const i of new Set(ids)){
   if(i===track||mode===2&&heard.has(i))continue;
   const stat=usage[i]||{}, weight=(liked.has(i)?q.fav||1:1)*(mode===5?1+Math.log1p(stat.count||0):1);
   rows.push({i,artist:name(i),later:Number(blocked.has(i)),age:stat.last||0,
     score:random()**(1/(mode>=4?weight:1))});
 }
 // Older plays get more chances, without making their date a fixed order.
 // Tracks with the same date get the same weight.
 if(mode===3||mode===5){
   const byAge=rows.slice().sort((a,b)=>a.age-b.age);
   let rank=0;
   byAge.forEach((row,i)=>{
     if(i&&row.age!==byAge[i-1].age)rank=i;
     row.discovery=random()**(1/(1+7*(1-rank/Math.max(1,rows.length-1))));
   });
 }
 const ranked=key=>rows.slice().sort((a,b)=>a.later-b.later||b[key]-a[key]);
 const lists=mode===5?[ranked('discovery'),ranked('score')]:[ranked(mode===3?'discovery':'score')];
 const used=new Set(),out=[],cursor=[0,0];
 const heads=q.shuffleHeads??={};
 let prev=name(track);
 while(out.length<rows.length){
   const k=out.length%lists.length,list=lists[k];
   while(used.has(list[cursor[k]].i))cursor[k]++;
   const first=list[cursor[k]];
   let next=first;
   const avoid=out.length===0?heads[mode]:undefined;
   if(first.i===avoid||q.separate&&first.artist===prev){
     // Respect deferral and artist separation before trying a new opener.
     let best=Infinity;
     for(let j=cursor[k];j<list.length&&list[j].later===first.later;j++){
       const row=list[j];
       if(used.has(row.i))continue;
       const cost=(q.separate&&row.artist===prev?2:0)+(row.i===avoid?1:0);
       if(cost<best){next=row;best=cost}
       if(!cost)break;
     }
   }
   out.push(next.i);used.add(next.i);prev=next.artist;
 }
 if(out.length)heads[mode]=out[0];
 return out;
}

function libraryQueueSlot(all,active){
 const canReuse=q=>q?.fromLibrary&&!q.lock;
 return canReuse(all[active])?active:all.findIndex(canReuse);
}
function queueName(base,skip=-1){
 const names=new Set(queues.filter((_,i)=>i!==skip).map(q=>q.name));
 let label=base,n=2;
 while(names.has(label))label=base+' ('+(n++)+')';
 return label;
}
