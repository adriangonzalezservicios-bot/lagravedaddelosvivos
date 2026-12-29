// Reuse the item-specific enquiry on product pages. Never include checkout data.
(() => {
  if (document.getElementById('grv-whatsapp')) return;
  const productLink = document.querySelector('[data-product] a.secondary[href^="https://wa.me/"]');
  const link = document.createElement('a');
  link.id = 'grv-whatsapp';
  link.href = productLink?.href || 'https://wa.me/5491133672920?text=' +
    encodeURIComponent('Hola GRAVEDAD, ¿me ayudan con talles y disponibilidad?');
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', 'Consultar por WhatsApp (abre en otra pestaña)');
  link.innerHTML = `<svg viewBox="0 0 32 32" aria-hidden="true" width="33" height="33">
    <path d="M5.6 22.3a12 12 0 1 1 4.4 4.1l-6.2 1.7z" fill="none" stroke="white" stroke-width="2.3" stroke-linejoin="round"/>
    <path fill="white" d="M11 9.3c.5-.4 1.8-.5 2.1.2l1.45 3.3c.27.72-.56 1.46-1.11 2.1-.22.24-.22.45-.04.75a11 11 0 0 0 4.87 4.16c.43.2.66.12.91-.19l1.33-1.6c.25-.32.57-.38.94-.22l3.03 1.45c.48.24.41 1.06.17 1.89-.34 1.3-2.05 2.48-3.85 2.4-2.31-.1-5.86-1.76-8.42-4.49-2.17-2.31-3.36-4.5-3.24-6.56.06-1.27.84-2.51 1.86-3.19Z"/>
  </svg><span>WhatsApp</span>`;
  const style = document.createElement('style');
  style.textContent = `
    #grv-whatsapp{position:fixed;right:calc(18px + env(safe-area-inset-right,0px));bottom:calc(18px + env(safe-area-inset-bottom,0px));z-index:9;display:grid;place-items:center;width:54px;height:54px;border-radius:50%;background:#13b860;box-shadow:0 3px 14px #0006,0 0 0 1px #fff4}
    #grv-whatsapp span{display:none;position:absolute;right:calc(100% + 9px);background:#fff;color:#101010;padding:6px 11px;border-radius:5px;font:600 13px system-ui;box-shadow:0 2px 8px #0004}
    #grv-whatsapp:focus-visible{outline:3px solid white;outline-offset:3px}
    #grv-whatsapp:focus-visible span{display:block}
    @media(hover:hover){#grv-whatsapp:hover span{display:block}#grv-whatsapp:hover{background:#07974d}}
    @media(max-width:600px){#grv-whatsapp{width:48px;height:48px;right:calc(12px + env(safe-area-inset-right,0px));bottom:calc(12px + env(safe-area-inset-bottom,0px))}}
    body:has(dialog[open],input:focus,textarea:focus,select:focus) #grv-whatsapp{display:none}
    @media print{#grv-whatsapp{display:none}}
  `;
  document.head.append(style);
  document.body.append(link);
})();
