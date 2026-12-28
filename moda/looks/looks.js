/* GRAVEDAD LOOKS — uses the storefront's existing SKU, price, cart and stock data. */
(() => {
  'use strict';
  const root = document.getElementById('grv-looks');
  const fitting = document.getElementById('probador');
  if (!root || !fitting || typeof products !== 'object') return;
  const $ = (id) => document.getElementById(id);
  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const valid = (id) => typeof id === 'string' && own(products, id) && products[id].sizes;
  const names = {'mujer':'Mujer','hombre':'Hombre','unisex':'Unisex'};
  const storageKey = 'grv-fitting-catalog-v1';
  const moneyFor = (n) => money(n);
  const priceFor = (id) => Number(products[id].price);
  const sizeOptions = (id) => Object.keys(products[id].sizes);
  const defaultSize = (id) => {
    const sizes = sizeOptions(id);
    return sizes.length === 1 && ['TU','CONSULTAR'].includes(sizes[0]) ? sizes[0] : '';
  };
  const safeSize = (id, size) => sizeOptions(id).includes(size) ? size : defaultSize(id);
  let looks = [], line = 'after-dark', audience = 'all';
  let current = {title:'Mi combinación', lookId:'', pieces:[]};

  function node(tag, text, className) {
    const el = document.createElement(tag);
    if (text !== undefined && text !== null) el.textContent = text;
    if (className) el.className = className;
    return el;
  }
  function button(text, fn, cls) {
    const b = node('button', text, cls); b.type = 'button'; b.onclick = fn; return b;
  }
  function photo(id) {
    const p = products[id];
    if (!p.photo) return node('span', p.name, 'look-photo-fallback');
    const img = node('img');
    img.src = p.photo;
    img.alt = p.name + ' · ' + p.color;
    img.loading = 'lazy'; img.decoding = 'async';
    return img;
  }
  function productLink(id, size = '') {
    const u = new URL('/', location.origin);
    u.searchParams.set('producto', id);
    if(size) u.searchParams.set('talle', size);
    return u.href;
  }
  function currentInfo(id, size) {
    const p = products[id];
    if (p.hold || size === 'CONSULTAR') return 'Disponibilidad y talle a consultar.';
    if (!size) return 'Elegí el talle para consultar disponibilidad.';
    const sku = id + '-' + size;
    if (!stock[sku] || stock[sku].max <= (order[sku] || 0)) return 'No se puede agregar otra unidad de este talle.';
    if (directConfig.enabled && Number(directConfig.available?.[sku] || 0) > (order[sku] || 0)) return 'Disponible para pago online.';
    return 'Disponibilidad a confirmar al pedir.';
  }
  function persist() {
    try { localStorage.setItem(storageKey, JSON.stringify(current)); } catch {}
  }
  function cleanPieces(pieces) {
    if (!Array.isArray(pieces)) return [];
    const seen = new Set();
    return pieces.filter((p) => p && valid(p.id) && !seen.has(p.id) && (seen.add(p.id), true))
      .slice(0, 8).map((p) => ({id:p.id,size:safeSize(p.id,p.size)}));
  }
  function restore() {
    try {
      const old = JSON.parse(localStorage.getItem(storageKey) || 'null');
      if (!old) return false;
      const pieces = cleanPieces(old.pieces);
      const savedLook = looks.find(l => l.id === old.lookId);
      current = {title:savedLook ? savedLook.name : 'Mi combinación',lookId:savedLook?.id || '',pieces};
      return true;
    } catch { return false; }
  }
  function scrollFit() {
    if (location.hash !== '#probador') history.replaceState(null,'',location.pathname+location.search+'#probador');
    fitting.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    $('grv-fitting-title').focus({preventScroll:true});
  }
  function chooseLook(look, scroll = true) {
    const old = new Map(current.pieces.map(p => [p.id,p.size]));
    current = {title:look.name,lookId:look.id,pieces:look.items.map(id => ({id,size:safeSize(id,old.get(id))}))};
    persist(); drawFitting();
    if (scroll) scrollFit();
    window.gravedadModa?.track('probador_view','probador','Look · '+look.name+' · '+names[look.audience]);
  }
  function tryProduct(id, size = '', scroll = true) {
    if (!valid(id)) return;
    const old = current.pieces.find(p => p.id === id);
    if (old) { old.size = safeSize(id,size || old.size); }
    else if (current.pieces.length < 8) current.pieces.push({id,size:safeSize(id,size)});
    else { setMessage('Tu combinación admite hasta 8 prendas. Quitá una para agregar otra.'); if(scroll)scrollFit(); return; }
    current.title = 'Mi combinación'; current.lookId = '';
    persist(); drawFitting();
    if (scroll) scrollFit();
    window.gravedadModa?.track('probador_view','probador','Prenda · '+products[id].name);
  }
  window.gravedadLooks = {tryProduct};
  function openProduct(id,size) {
    if (typeof openItem === 'function') openItem(id,size || undefined);
    else location.assign(productLink(id,size));
  }
  function drawLooks() {
    const visible = looks.filter(l => (line==='all'||l.line===line) && (audience==='all'||l.audience===audience||(l.audience==='unisex'&&audience!=='unisex')));
    $('grv-look-grid').replaceChildren();
    $('grv-look-count').textContent = visible.length+' conjuntos';
    for (const l of visible) {
      const card = node('article',null,'grv-look-card');
      const visual = node('div',null,'grv-look-visual'+(l.items.length===3?' three':''));
      for (const id of l.items) {
        const shot = button('',()=>openProduct(id));
        shot.setAttribute('aria-label','Ver '+products[id].name); shot.append(photo(id)); visual.append(shot);
      }
      const copy = node('div',null,'grv-look-content');
      copy.append(node('small',(l.line==='after-dark'?'After Dark':'GRAVEDAD Looks')+' · '+names[l.audience],'grv-look-label'),node('h3',l.name),node('p',l.note));
      const list=node('ul');
      for (const id of l.items) {
        const li=node('li');
        li.append(button(products[id].name,()=>openProduct(id)),node('strong',moneyFor(priceFor(id))));
        list.append(li);
      }
      const total=node('div',null,'grv-look-total');
      total.append(node('small','Conjunto'),node('strong',moneyFor(l.items.reduce((s,id)=>s+priceFor(id),0))));
      copy.append(list,total,button('Probar / comprar conjunto',()=>chooseLook(l),'cta'),node('p',l.items.some(id=>products[id].hold)?'Incluye prendas a consultar.':'Disponibilidad a confirmar.','grv-look-note'));
      card.append(visual,copy); $('grv-look-grid').append(card);
    }
    if (!visible.length) $('grv-look-grid').append(node('p','No hay conjuntos en esta selección.'));
  }
  function slot(id) {
    const c = id.split('-')[2];
    return ['REM','MUS','TOP','CAM'].includes(c)?'superior':['PAN','FAL','BER'].includes(c)?'inferior':['CHA','BLA'].includes(c)?'capa':c==='VES'?'vestido':c==='ACC'?'accesorio':c==='MAL'?'baño':'otros';
  }
  function option(value,label) {
    const o=node('option',label); o.value=value; return o;
  }
  function candidateIds() {
    return Object.keys(products).filter(valid).sort((a,b)=>products[a].name.localeCompare(products[b].name,'es'));
  }
  const ids=candidateIds();
  function setMessage(s='') { $('grv-fit-msg').textContent=s; }
  function drawFitting(message='') {
    $('grv-fitting-title').textContent=current.title;
    const container=$('grv-fitting-items'); container.replaceChildren();
    if (!current.pieces.length) container.append(node('p','Elegí un conjunto o agregá una prenda del catálogo.'));
    for (const [index,piece] of current.pieces.entries()) {
      const {id,size}=piece,p=products[id];
      const card=node('div',null,'grv-fitting-item');
      card.append(photo(id),node('h3',p.name,'grv-fit-name'),node('strong',moneyFor(priceFor(id)),'grv-fit-price'));
      const label=node('label','Cambiar prenda');
      const swap=node('select');swap.setAttribute('aria-label','Cambiar '+p.name);
      for (const k of ids.filter(k=>slot(k)===slot(id)&&(k===id||!current.pieces.some(q=>q.id===k)))) swap.append(option(k,products[k].name+' · '+products[k].color));
      swap.value=id;swap.onchange=()=>{if(!valid(swap.value)||current.pieces.some((q,j)=>j!==index&&q.id===swap.value))return;current.pieces[index]={id:swap.value,size:defaultSize(swap.value)};current.title='Mi combinación';current.lookId='';persist();drawFitting()};label.append(swap);card.append(label);
      const sizeLabelEl=node('label','Talle');
      const pick=node('select'); pick.setAttribute('aria-label','Talle de '+p.name);
      pick.append(option('','Elegí talle'));
      for (const s of sizeOptions(id)) pick.append(option(s,sizeLabel(s)));
      pick.value=size; pick.onchange=()=>{piece.size=pick.value;persist();drawFitting();const replacement=$('grv-fitting-items').querySelectorAll('select')[index*2+1];replacement?.focus({preventScroll:true})};
      sizeLabelEl.append(pick);card.append(sizeLabelEl,node('p',currentInfo(id,size),'grv-fit-availability'));
      const actions=node('div',null,'grv-fit-actions');actions.append(button('Ver / comprar',()=>openProduct(id,size)),button('Quitar',()=>{current.pieces.splice(index,1);current.title='Mi combinación';current.lookId='';persist();drawFitting()}));card.append(actions);container.append(card);
    }
    const add=$('grv-fit-add-select'); add.replaceChildren(option('','Elegí una prenda'));
    for(const id of ids.filter(id=>!current.pieces.some(p=>p.id===id))) add.append(option(id,products[id].name+' · '+moneyFor(priceFor(id))));
    $('grv-fit-add-btn').disabled=current.pieces.length>=8;
    $('grv-fit-total').textContent=moneyFor(current.pieces.reduce((s,p)=>s+priceFor(p.id),0));
    const buy=$('grv-fit-buy-all');
    const hasHold=current.pieces.some(({id,size})=>products[id].hold||size==='CONSULTAR');
    buy.disabled=!current.pieces.length||hasHold;
    buy.textContent=hasHold?'Conjunto a consultar':'Agregar conjunto a la bolsa';
    const consult=$('grv-fit-consult');
    consult.hidden=!current.pieces.length;
    consult.href='https://wa.me/5491133672920?text='+encodeURIComponent('Hola GRAVEDAD, quiero consultar por el conjunto '+current.title+':\n'+current.pieces.map(({id,size})=>products[id].name+' · '+(size?sizeLabel(size):'talle a elegir')+' · '+moneyFor(priceFor(id))).join('\n')+'\nTotal de prendas: '+$('grv-fit-total').textContent+' (sin envío). ¿Disponibilidad?');
    setMessage(message|| (hasHold?'Alguna prenda requiere confirmar disponibilidad. Podés consultar el conjunto completo.':'Los precios corresponden a las prendas del catálogo; el envío se calcula al pedir.'));
  }
  function addAll() {
    if (!current.pieces.length || directBusy) return;
    const needs=current.pieces.filter(({id,size})=>!size||size==='CONSULTAR'||products[id].hold||!stock[id+'-'+size]);
    if (needs.length) {setMessage('Elegí todos los talles disponibles antes de agregar el conjunto.');return;}
    const counts = new Map();
    for(const {id,size} of current.pieces){const sku=id+'-'+size;counts.set(sku,(counts.get(sku)||0)+1)}
    for(const [sku,count] of counts) if((order[sku]||0)+count>stock[sku].max){setMessage('Un talle alcanzó el máximo permitido; cambiá la prenda o revisá tu bolsa.');return;}
    for(const [sku,count] of counts) order[sku]=(order[sku]||0)+count;
    try{localStorage.grv01=JSON.stringify(order)}catch{}
    for(const {id,size} of current.pieces) window.gravedadModa?.track('moda_add_bag','moda',products[id].name+' ('+size+')');
    render();drawFitting('Conjunto agregado a la bolsa.');bag.showModal();
  }
  $('grv-fit-buy-all').onclick=addAll;
  $('grv-fit-add-btn').onclick=()=>{const id=$('grv-fit-add-select').value;if(valid(id)&&current.pieces.length<8)tryProduct(id,'',false);else setMessage('Elegí una prenda del catálogo.');};
  $('grv-fit-clear').onclick=()=>{current={title:'Mi combinación',lookId:'',pieces:[]};persist();drawFitting()};
  document.addEventListener('click',(event)=>{
    const link=event.target instanceof Element?event.target.closest('[data-grv-try]'):null;
    if(!link||!valid(link.dataset.grvTry))return;
    event.preventDefault();
    if (link.closest('#detail')?.open) $('detail').close();
    tryProduct(link.dataset.grvTry,link.dataset.grvSize||'');
  });
  window.addEventListener('grv-stock-ready',()=>drawFitting());
  for (const b of root.querySelectorAll('[data-grv-line]')) b.onclick=()=>{line=b.dataset.grvLine;root.querySelectorAll('[data-grv-line]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));drawLooks()};
  for (const b of root.querySelectorAll('[data-grv-audience]')) b.onclick=()=>{audience=b.dataset.grvAudience;root.querySelectorAll('[data-grv-audience]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));drawLooks()};
  fetch('/moda/looks/coleccion.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('No se cargaron los conjuntos');return r.json()}).then(data=>{
    if (!Array.isArray(data)) throw Error('Colección inválida');
    const seen=new Set();
    looks=data.filter(l=>l&&typeof l.id==='string'&&!seen.has(l.id)&&(seen.add(l.id),true)&&typeof l.name==='string'&&typeof l.note==='string'&&['looks','after-dark'].includes(l.line)&&own(names,l.audience)&&Array.isArray(l.items)&&l.items.length>=2&&l.items.length<=3&&new Set(l.items).size===l.items.length&&l.items.every(valid));
    drawLooks();
    restore(); const params=new URLSearchParams(location.search), chosen=looks.find(l=>l.id===params.get('look'));
    if(chosen)chooseLook(chosen,false);
    else if(valid(params.get('probar')))tryProduct(params.get('probar'),params.get('talle')||'',false);
    else drawFitting();
  }).catch(()=>{
    $('grv-look-count').textContent='No se pudieron cargar los looks. Probá las prendas del catálogo o volvé a cargar.';
    restore();drawFitting();
  });
})();
