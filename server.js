import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

const NOVEL_PDF_PATH = path.join(
  __dirname,
  'public',
  'assets',
  'aistudio',
  'La_gravedad_de_los_vivos___Cap_tulos_1_y_2_af832ad1.pdf'
);

app.get('/api/firebase-config', (_req, res) => {
  try {
    const configPath = path.join(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const config = JSON.parse(raw);
    res.json({
      apiKey: config.apiKey,
      authDomain: config.authDomain,
      projectId: config.projectId,
      storageBucket: config.storageBucket,
      messagingSenderId: config.messagingSenderId,
      appId: config.appId,
    });
  } catch (err) {
    res.status(500).json({ error: 'Firebase configuration not available' });
  }
});

app.get('/libro/tomo-1.pdf', (_req, res) => {
  res.sendFile(NOVEL_PDF_PATH);
});

app.use('/assets', express.static(path.join(__dirname, 'public', 'assets')));
app.use('/libro', express.static(path.join(__dirname, 'libro')));
app.use('/audio', express.static(path.join(__dirname, 'audio')));

app.get('/drive-uploader.js', (_req, res) => {
  res.sendFile(path.join(__dirname, 'drive-uploader.js'));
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
