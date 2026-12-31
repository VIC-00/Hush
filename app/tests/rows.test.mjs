import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('windowed rows keep original indices, handle jumps and release listeners',()=>{
  const source=readFileSync('native-ui.js','utf8');
  let pending,listener,disconnected=false;
  const host={
    scrollTop:0,clientHeight:390,children:[],
    set innerHTML(text){this.text=text;this.children=[]},
    append(fragment){this.children=fragment.items},
    addEventListener(_,fn){listener=fn},
    removeEventListener(_,fn){assert.equal(fn,listener);listener=null},
  };
  const context={
    window:{innerHeight:820},
    document:{
      createDocumentFragment(){return {items:[],append(n){this.items.push(n)}}},
      createElement(){return {offsetTop:90,innerHTML:'',style:{setProperty(){}},replaceChildren(){this.innerHTML=''}}}
    },
    ResizeObserver:class{observe(){}disconnect(){disconnected=true}},
    requestAnimationFrame(fn){pending=fn;return 1},
    cancelAnimationFrame(){pending=null}
  };
  const mount=runInNewContext(source.slice(source.indexOf('function mountRows('),source.indexOf('// Use identical header'))+';mountRows',context);
  const render=k=>'['+k+']';
  const visible=()=>host.children.map(n=>n.innerHTML).join('');
  mount(host,719,64,render,'lead',()=>'',0);
  assert.ok(visible().startsWith('[0]')&&!visible().includes('[50]'));
  host._jumpRow(500);pending();
  assert.ok(visible().includes('[500]')&&!visible().includes('[0]'));
  host.scrollTop=90+719*64-host.clientHeight;listener();pending();
  assert.ok(visible().endsWith('[718]'));
  mount(host,719,64,render,'lead',()=>'',90+250*64);
  assert.ok(visible().includes('[250]'));
  mount(host,1,62,()=>render(715),'',()=>'',0);
  assert.equal(host.text,'[715]');
  assert.ok(disconnected&&!listener&&!host._jumpRow);
});
