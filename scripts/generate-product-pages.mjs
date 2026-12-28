// Rebuild static SKU pages after catalog edits: node scripts/generate-product-pages.mjs
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
const root=new URL('../',import.meta.url);
const html=readFileSync(new URL('index.html',root),'utf8');
const r=html.match(/const products=\s*(\{[\s\S]*?\});\s*const money=/);
if(!r)throw Error('Catalog source missing');
const products=JSON.parse(r[1]);
function generatePage(sku,product){
 const safe=v=>String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
 const origin="https://lagravedaddelosvivos.com.ar",path="/producto/"+sku.toLowerCase()+"/",url=origin+path,name=product.name,description=product.description||`${product.item} de la colección GRAVEDAD. ${product.color}.`,summary=`${description} Descubrí talles y disponibilidad en GRAVEDAD Moda.`.slice(0,270),isEstimated=product.availabilityNote?.startsWith("Precio estimado"),price=Number(product.price).toLocaleString("es-AR"),sizes=Object.keys(product.sizes),image=product.photo?.startsWith("/")?origin+product.photo:product.photo,shop=`/?producto=${encodeURIComponent(sku)}`;
 const json={"@context":"https://schema.org","@type":"Product","name":name,"description":description,"sku":sku,"brand":{"@type":"Brand","name":"GRAVEDAD"},"category":product.item,"color":product.color,"url":url,...(image?{image:[image]}:{}),...(!isEstimated&&!product.hold&&Number(product.price)>0&&product.direct?{offers:{"@type":"Offer","url":url,"priceCurrency":"ARS","price":product.price,"itemCondition":"https://schema.org/NewCondition"}}:{})};
 const imageMetas=image?`<meta property="og:image" content="${safe(image)}"><meta property="og:image:alt" content="${safe(name)}">`:"";
 const pic=product.photo?`<figure class="media"><img src="${safe(product.photo)}" alt="${safe(name+' · '+product.color)}" width="800" height="800" fetchpriority="high"><figcaption>Imagen ilustrativa</figcaption></figure>`:'<figure class="media"><figcaption>Foto en preparación</figcaption></figure>';
 const wa="https://wa.me/5491133672920?text="+encodeURIComponent(`Hola GRAVEDAD, quiero consultar por ${name} (${sku}).`);
 const sizeLinks=sizes.map(s=>`<a href="${safe(shop+'&talle='+encodeURIComponent(s))}" data-size="${safe(s)}">${safe(s==='TU'?'Único':s==='CONSULTAR'?'A consultar':s)}</a>`).join("");
 return `<!doctype html>
<html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${safe(name)} | GRAVEDAD Moda</title><meta name="description" content="${safe(summary)}"><meta name="robots" content="index, follow"><meta name="theme-color" content="#101010"><link rel="canonical" href="${safe(url)}"><link rel="icon" type="image/svg+xml" href="/assets/favicon.svg"><meta property="og:type" content="product"><meta property="og:locale" content="es_AR"><meta property="og:site_name" content="GRAVEDAD"><meta property="og:title" content="${safe(name+' | GRAVEDAD Moda')}"><meta property="og:description" content="${safe(summary)}"><meta property="og:url" content="${safe(url)}">${imageMetas}<meta name="twitter:card" content="summary_large_image"><link rel="stylesheet" href="/producto/ficha.css"><script type="application/ld+json">${JSON.stringify(json).replace(/</g,"\\u003c")}</script></head>
<body><header><a href="/"><strong>GRAVEDAD<em>●</em></strong></a><nav><a href="/#shop">Tienda</a><a href="/#grv-looks">Looks</a></nav></header>
<main class="wrap" data-product="${safe(sku)}"><div class="crumb"><a href="/">Inicio</a> / <a href="/#shop">Colección</a> / ${safe(product.item)}</div><article class="product">${pic}<div class="copy"><small>${safe(product.collection||product.item)} · ${safe(product.color)}</small><h1>${safe(name)}</h1><p class="price">${isEstimated?'Estim. ':''}$${safe(price)}</p><p class="note">Precio de lista en ARS · confirmá precio y disponibilidad en la tienda.</p><p class="desc">${safe(description)}</p>${product.availabilityNote?`<p class="note">${safe(product.availabilityNote)}</p>`:""}<small>Talles</small><div class="sizes" aria-label="Talles de ${safe(name)}">${sizeLinks}</div><a class="cta" id="shopProduct" href="${safe(shop)}">${product.hold?'Consultar en la tienda ↗':'Elegir talle y comprar ↗'}</a><a class="secondary" href="${safe(wa)}" target="_blank" rel="noopener">Consultar por WhatsApp ↗</a><p class="note">Comprá otras prendas y combiná tu look. El precio final, los descuentos aplicables y el envío se confirman antes de pagar.</p></div></article></main><footer><a href="/#grv-looks">GRAVEDAD LOOKS</a><a href="https://www.instagram.com/gravedadmoda/" target="_blank" rel="noopener">Instagram</a><a href="https://www.facebook.com/profile.php?id=61598135492379" target="_blank" rel="noopener">Facebook</a><a href="/legal/">Información legal</a><a href="/legal/#arrepentimiento">Botón de arrepentimiento</a></footer><script src="/producto/ficha.js" defer></script></body></html>
`;
}
for(const [sku,p] of Object.entries(products)){
 const target=new URL('producto/'+sku.toLowerCase()+'/index.html',root);
 mkdirSync(dirname(target.pathname),{recursive:true});
 writeFileSync(target,generatePage(sku,p));
}
const sitemapURL=new URL('sitemap.xml',root),original=readFileSync(sitemapURL,'utf8');
const base=original.replace(/\s*<url>\s*<loc>https:\/\/lagravedaddelosvivos\.com\.ar\/producto\/[^<]+<\/loc>[\s\S]*?<\/url>/g,'');
const urls=Object.keys(products).map(sku=>'  <url><loc>https://lagravedaddelosvivos.com.ar/producto/'+sku.toLowerCase()+'/</loc></url>').join('\n');
writeFileSync(sitemapURL,base.replace('</urlset>',urls+'\n</urlset>'));
