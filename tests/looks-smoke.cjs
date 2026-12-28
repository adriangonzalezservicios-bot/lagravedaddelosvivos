// Node-only smoke test of the collection, galleries and look purchase. No network or payments.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const products=JSON.parse(fs.readFileSync('index.html','utf8').match(/const products=\n(\{.*\});/)[1]);
const looks=JSON.parse(fs.readFileSync('moda/looks/coleccion.json','utf8'));
const source=fs.readFileSync('moda/looks/looks.js','utf8');
const storefront=fs.readFileSync('index.html','utf8');
const quantitySource=storefront.slice(storefront.indexOf('function quantityPolicy()'),storefront.indexOf('function render(){'));
class El {
 constructor(tag='div'){this.tag=tag;this.children=[];this.dataset={};this.attrs={};this.textContent='';this.value='';this.disabled=false;}
 append(...els){this.children.push(...els)}
 replaceChildren(...els){this.children=els}
 setAttribute(k,v){this.attrs[k]=v}
 querySelectorAll(q){const all=this.children.flatMap(x=>[x,...x.querySelectorAll(q)]);return all.filter(x=>q==='select'?x.tag==='select':q==='[data-grv-line]'?x.dataset.grvLine:q==='[data-grv-audience]'?x.dataset.grvAudience:false)}
 querySelector(q){return q.includes('data-grv-line')?this.querySelectorAll('[data-grv-line]').find(b=>b.dataset.grvLine==='summer'):null}
 focus(){} scrollIntoView(){} showModal(){this.open=true} close(){this.open=false}
}
const persistent={};
function harness(){
 const nodes=Object.fromEntries(['grv-looks','grv-look-grid','grv-look-count','lookOrder','detail'].map(k=>[k,new El()]));
 for(const v of ['all','looks','after-dark','summer','beach']){const b=new El('button');b.dataset.grvLine=v;nodes['grv-looks'].append(b)}
 for(const v of ['all','mujer','hombre','unisex']){const b=new El('button');b.dataset.grvAudience=v;nodes['grv-looks'].append(b)}
 const stock={};for(const [id,p] of Object.entries(products))if(!p.hold)for(const [size,n] of Object.entries(p.sizes))stock[id+'-'+size]={max:n===null?Number.MAX_SAFE_INTEGER:n};
 const order={},storage={getItem:k=>persistent[k]||null,setItem:(k,v)=>persistent[k]=v};
 let renders=0,bagOpened=false;
 const ctx={products,stock,order,grvCarousel:(slides,label)=>JSON.stringify({slides,label}),directConfig:{enabled:false,available:{}},directBusy:false,money:n=>'$'+String(n).replace(/\B(?=(\d{3})+(?!\d))/g,'.'),sizeLabel:s=>s==='TU'?'Talle único':s==='CONSULTAR'?'A consultar':s,document:{getElementById:id=>nodes[id],createElement:tag=>new El(tag),querySelectorAll:()=>[],addEventListener(){}},Element:El,localStorage:storage,location:{origin:'https://test.invalid',pathname:'/',search:'',hash:''},history:{replaceState(){}},matchMedia:()=>({matches:true}),URL,URLSearchParams,fetch:async()=>({ok:true,json:async()=>looks}),render:()=>renders++,bag:{showModal:()=>bagOpened=true},window:{addEventListener(){}},console};
 vm.createContext(ctx);vm.runInContext(quantitySource,ctx);vm.runInContext(source,ctx);
 return {nodes,ctx,renders:()=>renders,bagOpened:()=>bagOpened};
}
(async()=>{
 assert.equal(looks.length,30);assert.equal(looks.filter(l=>l.line==='summer').length,8);assert.equal(looks.filter(l=>l.line==='beach').length,6);
 assert.equal(looks.filter(l=>l.line==='after-dark'&&l.audience==='mujer').length,3);
 assert.equal(looks.filter(l=>l.line==='after-dark'&&l.audience==='hombre').length,3);
 assert.ok(looks.every(l=>l.items.every(k=>products[k])));
 assert.ok(looks.filter(l=>l.cover).every(l=>fs.existsSync(l.cover.slice(1))));
 assert.ok(Object.values(products).filter(p=>p.collection==='Temporada 26/27').every(p=>p.hold&&!p.direct&&fs.existsSync(p.photo.slice(1))));
 const h=harness();await new Promise(setImmediate);
 const n=h.nodes, cards=()=>n['grv-look-grid'].children;
 assert.equal(cards().length,8);
 n['grv-looks'].querySelectorAll('[data-grv-line]').find(b=>b.dataset.grvLine==='beach').onclick();assert.equal(cards().length,6);
 assert.ok(JSON.parse(cards()[0].children[0].innerHTML).slides[0].cover);
 n['grv-looks'].querySelectorAll('[data-grv-audience]').find(b=>b.dataset.grvAudience==='hombre').onclick();assert.equal(cards().length,3);
 cards()[0].children[1].children.find(x=>x.tag==='button').onclick();assert.equal(n.lookOrder.children[6].disabled,true);assert.match(n.lookOrder.children[7].href,/wa\.me/);n.lookOrder.close();
 n['grv-looks'].querySelectorAll('[data-grv-audience]').find(b=>b.dataset.grvAudience==='all').onclick();
 n['grv-looks'].querySelectorAll('[data-grv-line]').find(b=>b.dataset.grvLine==='after-dark').onclick();assert.equal(cards().length,6);
 n['grv-looks'].querySelectorAll('[data-grv-audience]').find(b=>b.dataset.grvAudience==='hombre').onclick();assert.equal(cards().length,3);
 n['grv-looks'].querySelectorAll('[data-grv-audience]').find(b=>b.dataset.grvAudience==='all').onclick();
 n['grv-looks'].querySelectorAll('[data-grv-line]').find(b=>b.dataset.grvLine==='all').onclick();assert.equal(cards().length,30);
 const choose=index=>cards()[index].children[1].children.find(x=>x.tag==='button').onclick();
 choose(0);
 const modal=n.lookOrder;
 assert.equal(modal.open,true);assert.equal(modal.children[0].children[0].textContent,'Medianoche');
 assert.equal(modal.children[3].children[1].textContent,'$45.500');
 const buy=()=>modal.children[6];
 assert.equal(buy().disabled,true);buy().onclick();assert.equal(Object.keys(h.ctx.order).length,0);
 const selects=modal.querySelectorAll('select');
 selects[0].value='S';selects[0].onchange();selects[1].value='2';selects[1].onchange();
 assert.equal(buy().disabled,false);
 assert.equal(JSON.parse(cards()[0].children[0].innerHTML).slides.length,3);
 buy().onclick();assert.equal(Object.values(h.ctx.order).reduce((a,b)=>a+b,0),3);assert.equal(h.renders(),1);assert.equal(h.bagOpened(),true);assert.equal(modal.open,false);
 choose(15);assert.equal(buy().disabled,true);assert.match(modal.children[7].href,/wa\.me/);
 const html=fs.readFileSync('index.html','utf8');
 assert.ok(html.indexOf('<section class="hero banner-directo"')<html.indexOf('<section id="shop">'));assert.ok(html.indexOf('<section id="shop">')<html.indexOf('<section id="grv-looks"'));assert.match(html,/id="moreProducts"/);
 assert.doesNotMatch(html,/id="probador"|class="grv-try-product"|id="tryProduct"/);
 const galleryFunctions=html.slice(html.indexOf('function grvCarousel('),html.indexOf('function resetAll()'));
 const galleryCtx={escAttr:s=>String(s)};
 vm.createContext(galleryCtx);vm.runInContext(galleryFunctions,galleryCtx);
 assert.doesNotMatch(html,/originalPhoto|photoReference|foto original|proveedor|avellanedaauntoque|\/moda\/seleccion\/producto-\d+\.webp/i);
 let approved=0, pending=0;
 for(const [k,p] of Object.entries(products)){
   const photos=galleryCtx.grvProductPhotos(k,p);
   const markup=galleryCtx.grvCarousel(photos,'Fotos');
   assert.equal(photos.length,1);
   assert.equal((markup.match(/class="grv-slide"/g)||[]).length,1);
   assert.equal(markup.includes('data-grv-step'),false);
   if(p.photo){approved++;assert.match(p.photo,/^\/moda\/(?:prendas-kits\/prenda-|seleccion\/(?:white-|bikini-studio-|gravedad-studio-)|temporada\/producto-)/);assert.ok(markup.includes(p.photo))}
   else {pending++;assert.match(markup,/Foto en preparación/);assert.doesNotMatch(markup,/<img/)}
 }
 assert.equal(Object.keys(products).length,90);assert.equal(approved,90);assert.equal(pending,0);
 const price=vm.runInContext('quantitySummary',h.ctx);h.ctx.directConfig.quantityDiscount={version:1,eligiblePrices:{'GRV-KIT-REM-NEG-01':15900,'GRV-KIT-PAN-NEG-03':29300}};const mixed=price([{id:'GRV-KIT-REM-NEG-01',qty:2,price:15900},{id:'GRV-KIT-PAN-NEG-03',qty:1,price:29300}]);assert.equal(mixed.discount,6110);assert.equal(mixed.total,54990);assert.equal(mixed.percent,10);assert.equal(price([{id:'GRV-KIT-REM-NEG-01',qty:20,price:15900}]).quoteOnly,true);
 console.log('PASS: 90 products, 90 studio images, no pending images, no supplier links, 30 looks, filters, talles, cart and gallery markup.');
})().catch(e=>{console.error(e);process.exitCode=1});
