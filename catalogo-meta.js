// Only public fields. A size listed for WhatsApp inquiries isn't necessarily in stock.
const origin = 'https://lagravedaddelosvivos.com.ar';
const fields = ['id','item_group_id','title','description','availability','condition','price','link','image_link','brand','color','size'];
const csv = value => '"' + String(value).replace(/[\r\n]+/g,' ').replaceAll('"','""') + '"';

export function metaCatalog(html, inventory) {
  const raw = html.match(/const products=\s*(\{[^\n]+\});?\s*\nconst money=/);
  if (!raw || !inventory?.enabled || !inventory.available || Array.isArray(inventory.available)
      || typeof inventory.available !== 'object') throw new Error('Catálogo o stock no disponible');
  const rows = [fields.join(',')];
  for (const [key,p] of Object.entries(JSON.parse(raw[1]))) {
    if (p.hold || !p.direct || !p.name || !p.description || !p.photo?.startsWith('/moda/')
        || !Number.isFinite(p.price) || p.price <= 0) continue;
    for (const size of Object.keys(p.sizes)) {
      if (size === 'CONSULTAR') continue;
      const id = key + '-' + size;
      const units = Number(inventory.available[id]);
      const available = Number.isSafeInteger(units) && units > 0 && p.sizes[size] !== 0;
      const label = size === 'TU' ? 'Único' : size;
      const url = new URL(origin);
      url.search = new URLSearchParams({producto:key, talle:size, utm_source:'meta', utm_medium:'catalogo'});
      rows.push([id,key,p.name + ' · ' + p.color + ' · ' + label,p.description,
        available ? 'in stock' : 'out of stock','new', p.price.toFixed(2) + ' ARS',
        url.href, origin + p.photo, 'GRAVEDAD', p.color, label].map(csv).join(','));
    }
  }
  if (rows.length < 2) throw new Error('Catálogo vacío');
  return rows.join('\r\n') + '\r\n';
}

export function catalogHandler(readStorefront) {
  let cached;
  let pending;
  async function refresh() {
    const response = await fetch(origin + '/api/gravedad-checkout/config', {
      signal: AbortSignal.timeout(7000), redirect: 'error', headers: {Accept:'application/json'}
    });
    if (!response.ok) throw new Error('Stock no disponible');
    const csv = metaCatalog(await readStorefront(), await response.json());
    cached = {csv,expires:Date.now()+60000};
    return csv;
  }
  return async (_req, res) => {
    try {
      const data = cached?.expires > Date.now() ? cached.csv :
        await (pending ??= refresh().finally(()=>{pending=undefined}));
      res.set('Cache-Control','public, max-age=60').type('text/csv').send(data);
    } catch {
      res.set('Cache-Control','no-store').status(503).type('text/plain').send('No se pudo verificar el catálogo y el stock.');
    }
  };
}
