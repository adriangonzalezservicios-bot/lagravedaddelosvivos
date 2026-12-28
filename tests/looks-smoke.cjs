// Node-only smoke test of the collection and composer. No network or payments.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const products=JSON.parse(fs.readFileSync('index.html','utf8').match(/const products=\n(\{.*\});/)[1]);
const looks=JSON.parse(fs.readFileSync('moda/looks/coleccion.json','utf8'));
const source=fs.readFileSync('moda/looks/looks.js','utf8');
class El {
 constructor(tag='div'){this.tag=tag;this.children=[];this.dataset={};this.attrs={};this.textContent='';this.value='';this.disabled=false;}
 append(...els){this.children.push(...els)}
 replaceChildren(...els){this.children=els}
 setAttribute(k,v){this.attrs[k]=v}
 querySelectorAll(q){const all=this.children.flatMap(x=>[x,...x.querySelectorAll(q)]);return all.filter(x=>q==='select'?x.tag==='select':q==='[data-grv-line]'?x.dataset.grvLine:q==='[data-grv-audience]'?x.dataset.grvAudience:false)}
 focus(){} scrollIntoView(){}
}
const persistent={};
function harness(){
 const nodes=Object.fromEntries(['grv-looks','probador','grv-look-grid','grv-look-count','grv-fitting-title','grv-fitting-items','grv-fit-add-select','grv-fit-add-btn','grv-fit-total','grv-fit-buy-all','grv-fit-consult','grv-fit-msg','grv-fit-clear','detail'].map(k=>[k,new El()]));
 for(const v of ['all','looks','after-dark']){const b=new El('button');b.dataset.grvLine=v;nodes['grv-looks'].append(b)}
 for(const v of ['all','mujer','hombre','unisex']){const b=new El('button');b.dataset.grvAudience=v;nodes['grv-looks'].append(b)}
 const stock={};for(const [id,p] of Object.entries(products))if(!p.hold)for(const [size,n] of Object.entries(p.sizes))stock[id+'-'+size]={max:n===null?Number.MAX_SAFE_INTEGER:n};
 const order={},storage={getItem:k=>persistent[k]||null,setItem:(k,v)=>persistent[k]=v};
 let renders=0,bagOpened=false;
 const ctx={products,stock,order,directConfig:{enabled:false,available:{}},directBusy:false,money:n=>'$'+String(n).replace(/\B(?=(\d{3})+(?!\d))/g,'.'),sizeLabel:s=>s==='TU'?'Talle único':s==='CONSULTAR'?'A consultar':s,document:{getElementById:id=>nodes[id],createElement:tag=>new El(tag),addEventListener(){}},Element:El,localStorage:storage,location:{origin:'https://test.invalid',pathname:'/',search:'',hash:''},history:{replaceState(){}},matchMedia:()=>({matches:true}),URL,URLSearchParams,fetch:async()=>({ok:true,json:async()=>looks}),render:()=>renders++,bag:{showModal:()=>bagOpened=true},window:{addEventListener(){}},console};
 vm.createContext(ctx);vm.runInContext(source,ctx);
 return {nodes,ctx,renders:()=>renders,bagOpened:()=>bagOpened};
}
(async()=>{
 assert.equal(looks.length,16);
 assert.equal(looks.filter(l=>l.line==='after-dark'&&l.audience==='mujer').length,3);
 assert.equal(looks.filter(l=>l.line==='after-dark'&&l.audience==='hombre').length,3);
 assert.ok(looks.every(l=>l.items.every(k=>products[k])));
 const h=harness();await new Promise(setImmediate);
 const n=h.nodes, cards=()=>n['grv-look-grid'].children;
 assert.equal(cards().length,6);
 n['grv-looks'].querySelectorAll('[data-grv-audience]').find(b=>b.dataset.grvAudience==='hombre').onclick();assert.equal(cards().length,3);
 n['grv-looks'].querySelectorAll('[data-grv-audience]').find(b=>b.dataset.grvAudience==='all').onclick();
 n['grv-looks'].querySelectorAll('[data-grv-line]').find(b=>b.dataset.grvLine==='all').onclick();assert.equal(cards().length,16);
 const choose=index=>cards()[index].children[1].children.find(x=>x.tag==='button').onclick();
 choose(0);assert.equal(n['grv-fitting-title'].textContent,'Medianoche');assert.equal(n['grv-fit-total'].textContent,'$45.500');
 n['grv-fit-buy-all'].onclick();assert.equal(Object.keys(h.ctx.order).length,0);assert.match(n['grv-fit-msg'].textContent,/Elegí todos los talles/);
 let selectAt=(i)=>n['grv-fitting-items'].children[i].querySelectorAll('select')[1];
 selectAt(0).value='S';selectAt(0).onchange();selectAt(1).value='2';selectAt(1).onchange();
 n['grv-fit-buy-all'].onclick();assert.equal(Object.values(h.ctx.order).reduce((a,b)=>a+b,0),3);assert.equal(h.renders(),1);assert.equal(h.bagOpened(),true);
 const reload=harness();await new Promise(setImmediate);
 assert.equal(reload.nodes['grv-fitting-title'].textContent,'Medianoche');
 assert.equal(reload.nodes['grv-fitting-items'].children[0].querySelectorAll('select')[1].value,'S');
 choose(15);assert.equal(n['grv-fit-buy-all'].disabled,true);assert.match(n['grv-fit-consult'].href,/wa\.me/);
 h.ctx.window.gravedadLooks.tryProduct('GRV-NOV-CAM-NEG-14','L',false);
 assert.equal(n['grv-fitting-title'].textContent,'Mi combinación');
 assert.equal(n['grv-fitting-items'].children[2].querySelectorAll('select')[1].value,'L');
 n['grv-fit-clear'].onclick();assert.equal(n['grv-fit-buy-all'].disabled,true);
 console.log('PASS: 16 valid looks, filters, size selection, cart, persistence, hold consultation and product preload.');
})().catch(e=>{console.error(e);process.exitCode=1});
