(() => {
  // Reels are editorial references. Product names, photos, colors and prices come from the store.
  const looks = [
    ['DheNA3HhGeB','Noche negra','Vestido negro con transparencias','GRV-NOV-VES-NEG-15','GRV-NOV-ACC-NEG-02'],
    ['DheM79GzlgW','De espaldas','Campera con engranaje en la espalda','GRV-NOV-CHA-NEG-12','GRV-NOV-PAN-NEG-05'],
    ['DheM8NwhLoW','Toque rojo','Campera amplia, mini y pañuelo rojo','GRV-KIT-FAL-NEG-08','GRV-KIT-MUS-BLA-04'],
    ['DheNBmbsfz5','Camiseta 07','Camiseta negra con número 07 y bermuda','GRV-NOV-REM-VER-39','GRV-NOV-BER-NEG-01'],
    ['DheM9b5hfkG','Entre el humo','Buzo oscuro con capucha y pantalón cargo','GRV-KIT-PAN-NEG-03','GRV-NOV-REM-VER-48'],
    ['DheM-T4gHOd','Engranaje','Remera con estampa de ciudad y engranaje','GRV-NOV-REM-EXT-22','GRV-NOV-PAN-VER-50']
  ];
  const strip = el('ig-strip');
  const linkFor = (id, size) => {
    if(typeof productPage==='function')return productPage(id,size);
    const u=new URL('/',location.origin);u.searchParams.set('producto',id);if(size)u.searchParams.set('talle',size);return u.href;
  };
  for (const [index, [reel, title, alt, ...ids]] of looks.entries()) {
    const card = document.createElement('div');
    card.className = 'ig-look';
    const cover = document.createElement('a');
    cover.className = 'ig-cover';
    cover.href = 'https://www.instagram.com/reel/' + reel + '/';
    cover.target = '_blank';
    cover.rel = 'noopener noreferrer';
    cover.setAttribute('aria-label', 'Ver Reel en Instagram · ' + title);
    cover.innerHTML = '<img loading="lazy" decoding="async" width="480" height="686" src="/moda/instagram/look-' + (index+1) + '.webp" alt="' + alt + '"><span>▶ Reel ↗</span><strong>' + title + '</strong>';
    card.append(cover);
    for (const id of ids) {
      const p = products[id];
      if (!p || p.hold) continue;
      const link = document.createElement('a');
      link.href = linkFor(id);
      link.className = 'ig-buy';
      const name = document.createElement('span');
      name.textContent = p.name + (clean(p.name).includes(clean(p.color)) ? '' : ' · ' + p.color);
      const price = document.createElement('b');
      price.textContent = money(p.price);
      name.append(price);
      const arrow = document.createElement('i');
      arrow.textContent = '↗';
      arrow.setAttribute('aria-hidden','true');
      link.append(name,arrow);
      link.addEventListener('click', e => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button) return;
        e.preventDefault();
        openItem(id);
      });
      card.append(link);
    }
    strip.append(card);
  }
  const prev = el('ig-prev'), next = el('ig-next');
  function controls() {
    prev.disabled = strip.scrollLeft < 2;
    next.disabled = strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 2;
  }
  for (const [button, sign] of [[prev,-1],[next,1]]) {
    button.onclick = () => strip.scrollBy({
      left: sign * (strip.firstElementChild.getBoundingClientRect().width + 12),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    });
  }
  strip.addEventListener('scroll',controls,{passive:true});
  window.addEventListener('resize', controls);
  controls();

  // Only publish the product identifier and size, never checkout or attribution parameters.
  window.gravedadProductLink = linkFor;
  const params = new URLSearchParams(location.search);
  const id = params.get('producto');
  if (id && Object.prototype.hasOwnProperty.call(products,id) && !params.has('checkout_ref')) {
    openItem(id,params.get('talle'));
    if (!window.gravedadModa) window.addEventListener('grv-analytics-ready', () => {
      window.gravedadModa.track('moda_product_open','moda',products[id].item+' · '+products[id].name);
    }, {once:true});
    if (products[id].direct) window.addEventListener('grv-stock-ready', () => {
      const detail = el('detail');
      if (detail.open && detail.dataset.product === id) detail.querySelector('[data-size][aria-pressed="true"]')?.click();
    }, {once:true});
  }
})();
