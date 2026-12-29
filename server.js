import express from 'express';
import { catalogHandler } from './catalogo-meta.js';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

const ALLOWED_AUDIO_IDS = new Set([
  '13Lo5GVEJy8_fu_EOuLpQKg66dMqZ8LwJ',
  '1N99_7W0qtcjpDpcSbwPjCRXwQ0H1NNvr',
  '1qxW2plOhkagMbZ6GRSl4SLLsyQSG0itu',
  '1pWYaWNXTMnGrbjJBOzEd_EdWxLsMr56S',
  '1kUH8v2lhMvwPpiqez1ls9pU_JiB9LNUY',
  '1LBNs5bVybndBGUypzGxW_6JceLKbTbeK',
  '1DRhqRBwqwA6C0bAgYMS5SFqa19Z7Aj-J',
  '1xSLvOapc1CElSgTW5mCPKO_qUfa3C4-w',
  '1CpLxZHmAu7jyp_SNpOb90rly8YmcF136',
]);

const NOVEL_PDF_PATH = path.join(
  __dirname,
  'public',
  'assets',
  'aistudio',
  'La_gravedad_de_los_vivos___Cap_tulos_1_y_2_af832ad1.pdf'
);

function sendFirebaseConfig(_req, res) {
  try {
    const configPath = path.join(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const config = JSON.parse(raw);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      apiKey: config.apiKey,
      authDomain: config.authDomain,
      projectId: config.projectId,
      firestoreDatabaseId: config.firestoreDatabaseId,
      storageBucket: config.storageBucket,
      messagingSenderId: config.messagingSenderId,
      appId: config.appId,
    });
  } catch (err) {
    res.status(500).json({ error: 'Firebase configuration not available' });
  }
}

app.get('/api/firebase-config', sendFirebaseConfig);
app.get('/firebase-applet-config.json', sendFirebaseConfig);

let cachedBaseCatalog = null;
let cachedBaseCatalogMtime = 0;

app.get('/api/storefront-catalog', (_req, res) => {
  try {
    const indexPath = path.join(__dirname, 'index.html');
    const stat = fs.statSync(indexPath);
    if (!cachedBaseCatalog || stat.mtimeMs !== cachedBaseCatalogMtime) {
      const html = fs.readFileSync(indexPath, 'utf-8');
      const match = html.match(/const products=\s*(\{[\s\S]*?\});\s*const money=/);
      if (!match) {
        res.status(500).json({ error: 'Catalog source not found' });
        return;
      }
      const parsed = JSON.parse(match[1]);
      cachedBaseCatalog = { count: Object.keys(parsed).length, products: parsed };
      cachedBaseCatalogMtime = stat.mtimeMs;
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.json(cachedBaseCatalog);
  } catch {
    res.status(500).json({ error: 'Unable to load storefront catalog' });
  }
});

app.get('/api/audio/:id', async (req, res) => {
  const { id } = req.params;
  if (!ALLOWED_AUDIO_IDS.has(id)) {
    res.status(404).json({ error: 'Track not found' });
    return;
  }

  const controller = new AbortController();
  const abortUpstream = () => {
    if (!res.writableEnded && !controller.signal.aborted) {
      controller.abort();
    }
  };
  res.on('close', abortUpstream);

  try {
    const headers = {};
    if (req.headers.range) {
      headers.Range = req.headers.range;
    }
    const upstreamUrl = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download`;
    const upstream = await fetch(upstreamUrl, {
      method: req.method === 'HEAD' ? 'HEAD' : 'GET',
      headers,
      redirect: 'follow',
      signal: controller.signal,
    });

    if (!upstream.ok && upstream.status !== 206) {
      res.status(upstream.status === 416 ? 416 : 502).end();
      return;
    }

    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'audio/mpeg');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const contentLength = upstream.headers.get('content-length');
    if (contentLength) {
      res.setHeader('Content-Length', contentLength);
    }
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) {
      res.setHeader('Content-Range', contentRange);
    }

    if (req.method === 'HEAD' || !upstream.body) {
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(upstream.body);
    nodeStream.on('error', () => {
      if (!res.headersSent) {
        res.status(502).end();
      } else {
        res.destroy();
      }
    });
    nodeStream.pipe(res);
  } catch (err) {
    if (controller.signal.aborted || res.headersSent) {
      res.end();
      return;
    }
    res.status(502).json({ error: 'Unable to load audio stream' });
  } finally {
    res.off('close', abortUpstream);
  }
});

app.get('/libro/tomo-1.pdf', (_req, res) => {
  res.sendFile(NOVEL_PDF_PATH);
});

app.use('/assets', express.static(path.join(__dirname, 'public', 'assets')));
app.use('/libro', express.static(path.join(__dirname, 'libro')));
app.use('/audio', express.static(path.join(__dirname, 'audio')));
app.use('/moda', express.static(path.join(__dirname, 'moda')));
app.use('/arte', express.static(path.join(__dirname, 'arte')));
app.use('/producto', express.static(path.join(__dirname,'producto')));
app.get('/producto/*',(_req,res)=>res.status(404).type('text/plain').send('Prenda no encontrada.'));
app.use('/legal', express.static(path.join(__dirname, 'legal')));
app.use('/admin', express.static(path.join(__dirname, 'admin')));

app.get('/drive-uploader.js', (_req, res) => {
  res.sendFile(path.join(__dirname, 'drive-uploader.js'));
});

app.get('/admin-analytics.js', (_req, res) => {
  res.sendFile(path.join(__dirname, 'admin-analytics.js'));
});

app.get('/catalogo-meta.csv', catalogHandler(() =>
  fs.promises.readFile(path.join(__dirname, 'index.html'), 'utf8')
));

app.get('/robots.txt', (_req, res) => {
  res.type('text/plain').sendFile(path.join(__dirname, 'robots.txt'));
});

app.get('/sitemap.xml', (_req, res) => {
  res.type('application/xml').sendFile(path.join(__dirname, 'sitemap.xml'));
});

app.get('/favicon.svg', (_req, res) => {
  res.type('image/svg+xml').sendFile(path.join(__dirname, 'public', 'assets', 'favicon.svg'));
});

app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server listening on http://0.0.0.0:${PORT}`);
});
