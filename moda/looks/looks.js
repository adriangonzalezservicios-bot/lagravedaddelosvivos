/* GRAVEDAD LOOKS — uses the storefront's existing SKU, price, cart and stock data. */
(() => {
  'use strict';
  const root = document.getElementById('grv-looks');
  const modal = document.getElementById('lookOrder');
  if (!root || !modal || typeof products !== 'object') return;
  const $ = (id) => document.getElementById(id);
  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const valid = (id) => typeof id === 'string' && own(products, id) && products[id].sizes;
  const names = {mujer:'Mujer',hombre:'Hombre',unisex:'Unisex'};
  const lines = {'after-dark':'After Dark',looks:'GRAVEDAD Looks',summer:'Black Summer',beach:'Black Tide'};
  const priceFor = (id) => Number(products[id].price);
  // A previously cached storefront can still load this shared script.
  const lookPricing=typeof quantitySummary==='function'?quantitySummary:(rows)=>({total:rows.reduce((sum,row)=>sum+row.qty*row.price,0),discount:0,next:null});
  const sizeOptions = (id) => Object.keys(products[id].sizes);
  const defaultSize = (id) => {
    const sizes = sizeOptions(id);
    return sizes.length === 1 ? sizes[0] : '';
  };
  let looks = [], line = root.querySelector('[data-grv-line][aria-pressed=true]')?.dataset.grvLine || 'after-dark', audience = 'all', current = null;
  let refreshOrder = () => {};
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
    if (!p.photo) return node('span', 'Foto en preparación', 'look-photo-fallback');
    const img = node('img');
    img.src = p.photo;
    img.alt = p.name + ' · ' + p.color;
    img.loading = 'lazy'; img.decoding = 'async';
    return img;
  }
  function productLink(id, size = '') {
    if(typeof productPage==='function')return productPage(id,size);
    const u=new URL('/',location.origin);u.searchParams.set('producto',id);if(size)u.searchParams.set('talle',size);return u.href;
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
  function openProduct(id) { openItem(id); }
  function option(value,label) {
    const o=node('option',label); o.value=value; return o;
  }
  function chooseLook(look) {
    current = look;
    modal.replaceChildren();
    const heading=node('div',null,'line');
    const title=node('h2',look.name); title.id='lookOrderTitle';
    heading.append(title, button('Cerrar ×',()=>modal.close()));
    const rows=node('div',null,'grv-order-rows');
    const selections=look.items.map(id=>({id,size:defaultSize(id)}));
    const messages=[];
    for (const piece of selections) {
      const p=products[piece.id], row=node('div',null,'grv-order-row');
      const info=node('div',null,'grv-order-info');
      info.append(node('strong',p.name),node('small',money(p.price)));
      const label=node('label','Talle');
      const select=node('select'); select.setAttribute('aria-label','Talle de '+p.name);
      select.append(option('','Elegí talle'));
      for(const s of sizeOptions(piece.id))select.append(option(s,sizeLabel(s)));
      select.value=piece.size;select.onchange=()=>{piece.size=select.value;refreshOrder()};
      label.append(select);
      const availability=node('p',null,'grv-order-availability');messages.push(availability);
      info.append(label,availability);row.append(photo(piece.id),info);rows.append(row);
    }
    const listTotal=selections.reduce((sum,p)=>sum+priceFor(p.id),0);
    const pricePreview=()=>lookPricing(selections.map(({id,size})=>({id,size,qty:1,price:priceFor(id)})));
    const totalEl=node('div',null,'grv-look-total');totalEl.append(node('small',look.items.some(id=>products[id].availabilityNote?.startsWith('Precio estimado'))?'Total estimado':'Total de prendas'),node('strong',money(listTotal)));
    const saving=node('p',null,'quantity-hint');saving.hidden=true;
    const msg=node('p',null,'grv-order-msg');msg.setAttribute('role','status');
    const buy=button('Agregar conjunto a la bolsa',()=>{
      if(directBusy)return;
      if(selections.some(({id,size})=>!size||size==='CONSULTAR'||products[id].hold||!stock[id+'-'+size]||(order[id+'-'+size]||0)>=stock[id+'-'+size].max)){
        refreshOrder();msg.textContent='Elegí todos los talles disponibles antes de agregar el conjunto.';return;
      }
      for(const {id,size} of selections){const sku=id+'-'+size;order[sku]=(order[sku]||0)+1}
      try{localStorage.grv01=JSON.stringify(order)}catch{}
      for(const {id,size} of selections)window.gravedadModa?.track('moda_add_bag','moda',products[id].name+' ('+size+')');
      render();modal.close();bag.showModal();
    },'cta');
    const consult=node('a','Consultar conjunto por WhatsApp ↗','grv-order-consult');consult.target='_blank';consult.rel='noopener';
    refreshOrder=()=>{
      const pricing=pricePreview();
      totalEl.children[1].textContent=money(pricing.total);
      saving.hidden=!pricing.discount&&!pricing.next;saving.textContent=pricing.discount?'Ahorrás '+money(pricing.discount)+' por cantidad. Precio del conjunto, antes del envío.':pricing.next?'Sumá '+(pricing.next.minimum-pricing.eligible)+' prenda(s) participante(s) para alcanzar el '+pricing.next.percent+'% de descuento.':'';
      selections.forEach(({id,size},i)=>{messages[i].textContent=currentInfo(id,size)});
      const hold=selections.some(({id,size})=>products[id].hold||size==='CONSULTAR');
      const unavailable=selections.some(({id,size})=>!size||!stock[id+'-'+size]||(order[id+'-'+size]||0)>=stock[id+'-'+size].max);
      buy.disabled=hold||unavailable||directBusy;
      buy.textContent=hold?'Conjunto a consultar':'Agregar conjunto a la bolsa';
      consult.href='https://wa.me/5491133672920?text='+encodeURIComponent('Hola GRAVEDAD, quiero consultar por el conjunto '+look.name+':\n'+selections.map(({id,size})=>products[id].name+' · '+(size?sizeLabel(size):'talle a elegir')+' · '+money(priceFor(id))).join('\n')+'\n'+(look.items.some(id=>products[id].availabilityNote?.startsWith('Precio estimado'))?'Total estimado: ':'Total: ')+money(pricing.total)+(pricing.discount?' (descuento por cantidad incluido; ':' (')+'sin envío).');
      msg.textContent=hold?'Alguna prenda requiere confirmar disponibilidad. Consultanos por el conjunto.':unavailable?'Elegí los talles disponibles.':'El envío se calcula al pedir.';
    };
    modal.append(heading,node('p',names[look.audience]+' · '+lines[look.line]),rows,totalEl,saving,msg,buy,consult);
    refreshOrder();if(!modal.open)modal.showModal();
  }
  window.addEventListener('grv-stock-ready',()=>{drawLooks();if(modal.open&&current)refreshOrder()});
  function stepGallery(gallery,dir) {
    const track=gallery.querySelector('.grv-track');
    if(!track||!track.clientWidth)return;
    const n=track.children.length;
    const index=(Math.round(track.scrollLeft/track.clientWidth)+dir+n)%n;
    track.scrollTo({left:index*track.clientWidth,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }
  document.addEventListener('click',e=>{
    const arrow=e.target.closest?.('[data-grv-step]');
    if(arrow)stepGallery(arrow.closest('[data-grv-carousel]'),Number(arrow.dataset.grvStep));
  });
  document.addEventListener('keydown',e=>{
    if(!e.target.matches?.('.grv-track')||!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();stepGallery(e.target.closest('[data-grv-carousel]'),e.key==='ArrowLeft'?-1:1);
  });
  document.addEventListener('scroll',e=>{
    const track=e.target;
    if(!track.matches?.('.grv-track')||!track.clientWidth)return;
    const counter=track.parentElement.querySelector('.grv-counter');
    if(counter)counter.textContent=(Math.round(track.scrollLeft/track.clientWidth)+1)+' / '+track.children.length;
  },{capture:true,passive:true});
  const pick = document.querySelector('[data-featured-look]');
  function drawPick() {
    if (!pick) return;
    const look = looks.find(l => l.id === pick.dataset.featuredLook);
    pick.hidden = !look || look.items.some(id => !valid(id) || products[id].hold ||
      !sizeOptions(id).length || !(priceFor(id) > 0) || products[id].availabilityNote?.startsWith('Precio estimado'));
    if (pick.hidden) return;
    const price = lookPricing(look.items.map(id => ({id, qty:1, price:priceFor(id)})));
    pick.querySelector('.grv-pick-buy strong').textContent = money(price.total);
    pick.querySelector('.grv-pick-text strong').textContent = look.name;
    const images = pick.querySelector('.grv-pick-images');
    const key = look.items.map(id => products[id].photo).join('|');
    if (images.dataset.photos !== key) {
      images.replaceChildren(...look.items.map(photo));
      images.dataset.photos = key;
    }
    pick.onclick = event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      chooseLook(look);
    };
  }
  function drawLooks() {
    drawPick();
    const visible = looks.filter(l => (line==='all'||l.line===line) && (audience==='all'||l.audience===audience||(l.audience==='unisex'&&audience!=='unisex')));
    $('grv-look-grid').replaceChildren();
    $('grv-look-count').textContent = visible.length+' conjuntos';
    for (const l of visible) {
      const card = node('article',null,'grv-look-card');
      const visual = node('div',null,'grv-look-visual');
      const slides=l.items.map(id=>({src:products[id].photo,alt:products[id].name+' · '+products[id].color,id,label:products[id].name}));
      if(l.cover)slides.unshift({src:l.cover,alt:'Imagen de inspiración: '+l.name,cover:true});
      if(l.accessory)slides.push({src:l.accessory,alt:'Accesorio de inspiración: pañuelo a cuadros, no incluido',cover:true});
      visual.innerHTML=grvCarousel(slides,'Fotos de '+l.name);
      const copy = node('div',null,'grv-look-content');
      copy.append(node('small',lines[l.line]+' · '+names[l.audience],'grv-look-label'),node('h3',l.name),node('p',l.note));
      const list=node('ul');
      for (const id of l.items) {
        const li=node('li');
        li.append(button(products[id].name,()=>openProduct(id)),node('strong',money(priceFor(id))));
        list.append(li);
      }
      const total=node('div',null,'grv-look-total');
      const pricing=lookPricing(l.items.map(id=>({id,qty:1,price:priceFor(id)})));
      total.append(node('small','Conjunto'),node('strong',money(pricing.total)));
      const pending=l.items.some(id=>products[id].hold);
      const estimate=l.items.some(id=>products[id].availabilityNote?.startsWith('Precio estimado'));
      if(estimate)total.children[0].textContent='Total estimado';
      if(l.cover)copy.append(node('small','Imagen de inspiración. Incluye solo las prendas listadas.','grv-look-note'));
      copy.append(list,total);
      if(pricing.discount&&!pending)copy.append(node('p','Ahorrás '+money(pricing.discount)+' por cantidad.','quantity-hint'));
      copy.append(button(pending?'Consultar conjunto':'Comprar conjunto',()=>chooseLook(l),'cta'),node('p',estimate?'Precio estimado · disponibilidad a confirmar.':pending?'Incluye prendas a consultar.':'Disponibilidad a confirmar.','grv-look-note'));
      card.append(visual,copy); $('grv-look-grid').append(card);
    }
    if (!visible.length) $('grv-look-grid').append(node('p','No hay conjuntos en esta selección.'));
  }
  function pickLine(next){line=next;root.querySelectorAll('[data-grv-line]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.grvLine===next)));drawLooks()}
  for (const b of root.querySelectorAll('[data-grv-line]')) b.onclick=()=>pickLine(b.dataset.grvLine);
  for (const a of document.querySelectorAll('[data-grv-jump]')) a.addEventListener('click',()=>{audience='all';root.querySelectorAll('[data-grv-audience]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.grvAudience==='all')));pickLine(a.dataset.grvJump)});
  for (const b of root.querySelectorAll('[data-grv-audience]')) b.onclick=()=>{audience=b.dataset.grvAudience;root.querySelectorAll('[data-grv-audience]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));drawLooks()};
  fetch('/moda/looks/coleccion.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('No se cargaron los conjuntos');return r.json()}).then(data=>{
    if (!Array.isArray(data)) throw Error('Colección inválida');
    const seen=new Set();
    looks=data.filter(l=>l&&typeof l.id==='string'&&!seen.has(l.id)&&(seen.add(l.id),true)&&typeof l.name==='string'&&typeof l.note==='string'&&own(lines,l.line)&&own(names,l.audience)&&Array.isArray(l.items)&&l.items.length>=1&&l.items.length<=3&&new Set(l.items).size===l.items.length&&l.items.every(valid));
    drawLooks();
    const chosen=looks.find(l=>l.id===new URLSearchParams(location.search).get('look'));
    if(chosen)chooseLook(chosen);
  }).catch(()=>{
    $('grv-look-count').textContent='No se pudieron cargar los looks. Visitá el catálogo o volvé a cargar.';

  });
})();
