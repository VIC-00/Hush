const fs=require('fs'),assert=require('node:assert/strict');
const {join}=require('path'),{pathToFileURL}=require('url'),{execFileSync}=require('child_process');
const dir=fs.mkdtempSync('/tmp/hush-settings-');
const harness=fs.readFileSync('tests/layout-check.cjs','utf8');
const bootstrap=harness.slice(harness.indexOf('const pipe='),harness.indexOf('function testUI()')).replace('length:719','length:24');
const html=fs.readFileSync('.test-build/hush.html','utf8');
function testUI(){
 const errors=[],results=[],details=[];
 const describe=el=>el.id||el.getAttribute('aria-label')||el.innerText?.slice(0,38)||el.tagName;
 window.onerror=(msg,src,line)=>errors.push([line,msg]);
 function check(d,section){
  const items=[...d.querySelectorAll('button,input,select,textarea,summary')].filter(el=>el.offsetWidth&&el.offsetHeight);
  if(!items.length)errors.push([section,'empty page']);
  const issue=[];
  for(const el of items){
   const r=el.getBoundingClientRect();
   const parent=el.closest('#sPages,.achips,.sxstrip,.rails,[hidden]');
   if(!parent&&(r.left< -1||r.right>innerWidth+1)&&!el.closest('[style*="overflow"]'))issue.push(['edges',describe(el),r.left|0,r.right|0]);
   if(el.tagName==='BUTTON'&&!el.querySelector('img,svg')&&el.scrollWidth>el.clientWidth+3)issue.push(['width',describe(el),el.scrollWidth-el.clientWidth]);
  }
  const pane=d.id==='settings'?$('#prefBody'):d;
  if(pane.scrollWidth>pane.clientWidth+2)issue.push(['wide pane',pane.scrollWidth-pane.clientWidth]);
  if(issue.length)details.push([section,issue.slice(0,6)]);
  return items.length;
 }
 try{
 for(const edition of ['Original','Print','Hybrid']){
  Editions.pick(edition);settingsPage();
  const ids=[...document.querySelectorAll('#prefBody [data-num]')].map(b=>b.dataset.num);
  for(const id of ids){
    settingsPage();
    const button=document.querySelector('#prefBody [data-num="'+id+'"]');
    const name=button.querySelector('b').textContent;
    button.click();
    const d=Ways.top()||$('#settings');
    const key=edition+'/'+name;
    if(d.id==='settings'&&$('#prefBody .sfHome'))errors.push([key,'did not open']);
    for(const el of d.querySelectorAll('details'))el.open=true;
    const adv=[...d.querySelectorAll('button')].find(b=>b.textContent==='Show advanced options');
    if(adv)adv.click();
    const count=check(d,key);
    let options=0;
    for(const select of [...d.querySelectorAll('select')]){
      if(!select.offsetWidth||select.disabled)continue;
      chooseHushOption(select);
      if(!hushChoice.open)errors.push([key,'no dropdown']);
      else {
        options+=select.options.length;
        check(hushChoice,key+'/picker');
        const selected=hushChoice.querySelector('[aria-pressed=true]');
        if(!selected)errors.push([key,'no current selection',select.outerHTML.slice(0,80)]);
        if(selected)selected.click();else hushChoice.close();
      }
    }
    // Exercise settings in a disposable library. Restore the original value
    // after each control because appearance changes regenerate the form.
    if(['1','2','3','4','5','6'].includes(id)){
      const fields=()=>[...d.querySelectorAll('#prefBody .look select,#prefBody .look input[type=checkbox],#prefBody .look input[type=range]')];
      for(const field of fields()){
        const handler=field.getAttribute('onchange')||field.getAttribute('oninput');
        if(!handler)continue;
        const live=()=>fields().find(f=>(f.getAttribute('onchange')||f.getAttribute('oninput'))===handler);
        if(!live()||live().disabled)continue;
        if(field.matches('select')){
          const pick=field.selectedIndex;
          for(const n of [...Array.from(field.options,o=>o.index),pick]){
            const current=live();
            if(!current||current.options[n].disabled)continue;
            chooseHushOption(current);
            hushChoice.querySelectorAll(':scope >button')[n].click();
            if(live()?.selectedIndex!==n&&field.options[n].text!=='Imported')errors.push([key,handler,field.options[n].text,'reverted']);
          }
        }else if(field.type==='checkbox'){
          const checked=live().checked;
          live().click();
          if(live()?.checked!==checked)live()?.click();
        }else{
          const before=live().value;
          for(const v of [field.max,before]){
            const input=live();
            if(input){input.value=v;input.dispatchEvent(new Event('input',{bubbles:true}))}
          }
        }
      }
    }
    if(id==='11'){
      const selects=[...d.querySelectorAll('#work select')];
      if(d.id!=='studio'||selects.length!==9)errors.push([key,'wrong lyric page']);
      for(const field of selects){
        const original=field.selectedIndex;
        for(const option of [...field.options]){
          chooseHushOption(field);
          hushChoice.querySelectorAll(':scope >button')[option.index].click();
          if(field.value!==option.value)errors.push([key,'selection mismatch']);
        }
        chooseHushOption(field);hushChoice.querySelectorAll(':scope >button')[original].click();
      }
    }
    if(id==='9'){
      for(let k=0;k<4;k++){
        const initial=d.querySelectorAll('select')[k];
        const values=[...initial.options].map(o=>o.value);
        for(const val of [...values,initial.value]){
          const field=d.querySelectorAll('select')[k];chooseHushOption(field);
          hushChoice.querySelectorAll(':scope >button')[values.indexOf(val)].click();
          if(d.querySelectorAll('select')[k].value!==val)errors.push([key,'selection mismatch',val]);
        }
      }
    }
    results.push([key,d.id,count,options]);
    for(const active of document.querySelectorAll('dialog[open]'))if(active.id!=='settings')active.close();
  }
  $('#settings').close()
 }
 }catch(e){errors.push(String(e.stack).slice(0,300))}
 parent.postMessage({results,errors,details,width:innerWidth},'*');
}
try{
 const path=join(dir,'settings.html');
 fs.writeFileSync(path,html+'<script>'+bootstrap+testUI.toString()+'</script>');
 for(const [w,h] of [[360,820],[320,640],[412,850]]){
 const host=join(dir,'test.html');
 fs.writeFileSync(host,'<title>Loading</title><script>onmessage=e=>{if(e.data?.results)document.title=JSON.stringify(e.data)}</script><iframe width="'+w+'" height="'+h+'" src="settings.html"></iframe>');
 const data=execFileSync('google-chrome',['--headless','--no-first-run','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--user-data-dir='+join(dir,'p'+w),'--window-size=500,1000','--virtual-time-budget=7500','--dump-dom',pathToFileURL(host).href],{encoding:'utf8',maxBuffer:8e6,timeout:140000});
 const r=JSON.parse(data.match(/<title>([^<]*)/)[1].replaceAll('&amp;','&'));
 assert.equal(r.width,w);
 console.log(w,r.results.length,JSON.stringify(r.errors).slice(0,350),JSON.stringify(r.details).slice(0,1800));
 if(w===360)console.log(JSON.stringify(r.results.slice(0,18)));
 if(r.results.length!==54||r.errors.length||r.details.length)process.exitCode=1;
 }
}finally{fs.rmSync(dir,{recursive:true,force:true})}
