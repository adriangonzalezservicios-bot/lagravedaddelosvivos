import {metaCatalog} from './moda/instagram/catalogo.js';
const origin = 'https://lagravedaddelosvivos.com.ar';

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
