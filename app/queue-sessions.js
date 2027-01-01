function sessions(){
 snapshot();
 const rows=queues.map((q,i)=>{
   const active=i===activeQ, label=esc(q.name), title=esc(songs[q.track]||'Unavailable song');
   const count=q.order.length;
   return '<div class="sessionRow"><button class="sessionPick'+(active?' active':'')+'" onclick="switchQ('+i+')" aria-current="'+active+'">'+
     '<img alt="" src="'+esc(q.art||covers[q.track]||'')+'"><span class="qwords"><b>'+label+(active?' ✓':'')+'</b>'+
     '<small>'+title+' · '+clock(q.pos)+'</small><small>'+esc(options[q.mode]||'Off')+' · '+count+' left'+(q.lock?' · Locked':'')+'</small></span></button>'+
     '<button class="sessionDelete" aria-label="Delete queue '+label+', '+count+' left" onclick="askDeleteQueue('+i+')"'+(q.lock?' disabled':'')+'>Delete</button></div>';
 }).join('');
 modalQ('Listening queues',rows+qb('＋ New queue',"nameForm('new')")+qb('Create a mix from listening history',"nameForm('mix')")+qb('Duplicate current queue',"nameForm('copy')"));
}
function askDeleteQueue(i){
 const q=queues[i];
 if(!q||q.lock)return;
 const next=queues.findIndex((other,j)=>j!==i&&available(other.track));
 const effect=i!==activeQ?'Your current queue won’t change.':
   next>=0?'Hush will open “'+esc(queues[next].name)+'” paused.':'Only the current song will remain in Now Playing.';
 modalQ('Delete queue?', '<p><b>'+esc(q.name)+'</b><br>'+esc(songs[q.track]||'Unavailable song')+' · '+q.order.length+' left</p><p>'+effect+' Your songs and playlists will stay in your library.</p>'+
   qb('Delete queue','deleteSession('+i+','+next+')')+qb('Cancel','sessions()'));
}
function deleteSession(i,next){
 const removed=queues[i];
 if(!removed||removed.lock)return;
 if(i===activeQ){
   if(next>=0){
     if(!queues[next]||!available(queues[next].track)||next===i)return sessions();
     restore(next,false);
     queues.splice(i,1);
     if(i<activeQ)activeQ--;
     syncSound();
   }else{
     // Media3 still needs a current item. Keep it and discard the session.
     queues[i]={...newQ(queueName('Now Playing',i),[track]),fromLibrary:true};
     $('#qterm').value='';$('#qterm').hidden=true;
     historyStack=[];upcoming=[];seen=[track];shuffle=false;strategy=0;
     rollback=null;multi=false;historyView=false;picked.clear();
   }
 }else{
   queues.splice(i,1);
   if(i<activeQ)activeQ--;
 }
 if(!queues.some(q=>q.fromLibrary)&&queues[0]?.name==='All songs'&&queues[0].fromLibrary===undefined)
   queues[0].fromLibrary=true;
 rotationKey='';
 remember();flushSessions();draw();renderDeck();sessions();
 notifyQ(storageOK?'Queue deleted':'Storage full. Changes are temporary.');
}
