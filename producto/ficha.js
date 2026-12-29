(()=>{const root=document.querySelector('[data-product]');if(!root)return;const sku=root.dataset.product;const q=new URLSearchParams(location.search),size=q.get('talle');const go=document.getElementById('shopProduct');const params=new URLSearchParams({producto:sku});for(const k of ['utm_source','utm_medium','utm_campaign']){const v=q.get(k);if(v&&v.length<120)params.set(k,v)}const selected=[...root.querySelectorAll('[data-size]')].find(a=>a.dataset.size===size);if(selected){params.set('talle',size);selected.classList.add('selected');go.textContent='Elegir talle '+selected.textContent+' en la tienda ↗'}go.href='/?'+params.toString();for(const a of root.querySelectorAll('[data-size]')){const v=new URLSearchParams(params);v.set('talle',a.dataset.size);a.href='/?'+v.toString()}})();
import('/moda/contacto.js');

// Keep channel updates separate from the product-specific chat.
(() => {
  const social = document.querySelector('footer a[href^="https://www.facebook.com/"]');
  if (!social || document.querySelector('footer a[href^="https://whatsapp.com/channel/"]')) return;
  const channel = document.createElement('a');
  channel.href = 'https://whatsapp.com/channel/0029VbE5PAGDJ6GtuKl7RX1P';
  channel.target = '_blank';
  channel.rel = 'noopener noreferrer';
  channel.textContent = 'Canal de WhatsApp ↗';
  social.after(channel);
})();
