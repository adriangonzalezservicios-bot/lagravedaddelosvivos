import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  writeBatch,
  query,
  where,
  limit,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

const SESSION_KEY = 'gravedad-analytics-sid';
const MODA_PV_KEY = 'gravedad-analytics-moda-pv';
const CATALOG_CACHE_KEY = 'gravedad-catalog-cache-v1';
const CATALOG_CACHE_TTL_MS = 5 * 60 * 1000;

let db = null;
let initPromise = null;

function getSessionId() {
  try {
    let sid = sessionStorage.getItem(SESSION_KEY);
    if (sid && /^[a-zA-Z0-9_-]{8,64}$/.test(sid)) return sid;
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    sid = 's_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem(SESSION_KEY, sid);
    return sid;
  } catch {
    return 's_ephemeral1';
  }
}

function todayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function makeOrderCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < bytes.length; i++) code += chars[bytes[i] % chars.length];
  return `GRV-${code}`;
}

async function ensureDb() {
  if (db) return db;
  if (initPromise) return initPromise;
  initPromise = (async () => {
    let cfg = null;
    for (const url of ['/firebase-applet-config.json', '/api/firebase-config']) {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) continue;
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('json')) continue;
        const candidate = await res.json();
        if (candidate?.apiKey && candidate?.firestoreDatabaseId && candidate?.projectId) {
          cfg = candidate;
          break;
        }
      } catch {
        // try next source
      }
    }
    if (!cfg) {
      throw new Error('Configuración de Firebase incompleta');
    }
    const app = getApps().length ? getApp() : initializeApp(cfg);
    db = getFirestore(app, cfg.firestoreDatabaseId);
    return db;
  })();
  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

async function track(eventType, section = 'moda', label = '') {
  try {
    const store = await ensureDb();
    await addDoc(collection(store, 'analyticsEvents'), {
      eventType,
      section,
      label: String(label || '').slice(0, 120),
      sessionId: getSessionId(),
      day: todayKey(),
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn('Moda analytics skipped:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

async function submitOrder(input) {
  const orderCode = makeOrderCode();
  const customerName = String(input?.customerName || '').trim().slice(0, 120);
  const customerPhone = String(input?.customerPhone || '').trim().slice(0, 30);
  const customerEmail = String(input?.customerEmail || '').trim().slice(0, 200);
  const customerCity = String(input?.customerCity || '').trim().slice(0, 160);
  const notes = String(input?.notes || '').trim().slice(0, 1000);

  const items = Array.isArray(input?.items)
    ? input.items.slice(0, 30).map((it) => ({
        sku: String(it.sku || '').slice(0, 64),
        item: String(it.item || '').slice(0, 80),
        name: String(it.name || '').slice(0, 100),
        color: String(it.color || '').slice(0, 40),
        size: String(it.size || '').slice(0, 12),
        qty: Math.max(1, Math.min(50, Math.round(Number(it.qty) || 1))),
        price: Math.max(0, Math.round(Number(it.price) || 0)),
      }))
    : [];

  if (!customerName || customerPhone.length < 6 || !/^[0-9+\-\s()]+$/.test(customerPhone)) {
    throw new Error('Completá tu nombre y un teléfono o WhatsApp válido.');
  }
  if (customerEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(customerEmail)) {
    throw new Error('El correo electrónico ingresado no es válido.');
  }
  if (items.length === 0) {
    throw new Error('Tu bolsa está vacía.');
  }

  const subtotal = Math.max(0, Math.min(100000000, Math.round(Number(input?.subtotal) || 0)));
  const discount = Math.max(0, Math.min(subtotal, Math.round(Number(input?.discount) || 0)));
  const total = Math.max(0, Math.min(100000000, Math.round(subtotal - discount)));
  const itemCount = Math.max(1, Math.min(200, items.reduce((s, it) => s + it.qty, 0)));

  const store = await ensureDb();
  const payload = {
    orderCode,
    customerName,
    customerPhone,
    customerEmail,
    customerCity,
    notes,
    items,
    subtotal,
    discount,
    total,
    itemCount,
    status: 'pending',
    day: todayKey(),
    createdAt: serverTimestamp(),
  };

  const batch = writeBatch(store);
  const orderRef = doc(collection(store, 'modaOrders'));
  const eventRef = doc(collection(store, 'analyticsEvents'));
  batch.set(orderRef, payload);
  batch.set(eventRef, {
    eventType: 'moda_order_submit',
    section: 'moda',
    label: `${orderCode} · $${total}`.slice(0, 120),
    sessionId: getSessionId(),
    day: todayKey(),
    createdAt: serverTimestamp(),
  });
  await batch.commit();
  return { orderCode, total, subtotal, discount, itemCount };
}

const imageCache = new Map();

async function loadImage(imageId) {
  const id = String(imageId || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) return '';
  if (imageCache.has(id)) return imageCache.get(id);
  try {
    const store = await ensureDb();
    const snap = await getDoc(doc(store, 'modaImages', id));
    if (!snap.exists()) return '';
    const dataUrl = String(snap.data()?.dataUrl || '');
    if (!/^data:image\/(jpeg|jpg|png|webp);base64,/.test(dataUrl)) return '';
    imageCache.set(id, dataUrl);
    return dataUrl;
  } catch (err) {
    console.warn('Moda image load skipped:', err instanceof Error ? err.message : String(err));
    return '';
  }
}

async function loadCatalog() {
  try {
    const raw = sessionStorage.getItem(CATALOG_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.rows) && Date.now() - Number(parsed.ts || 0) < CATALOG_CACHE_TTL_MS) {
        return parsed.rows;
      }
    }
  } catch {
    // ignore storage errors
  }
  try {
    const store = await ensureDb();
    const q = query(
      collection(store, 'modaProducts'),
      where('active', '==', true),
      limit(120)
    );
    const snap = await getDocs(q);
    const rows = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) || String(a.id).localeCompare(String(b.id)));
    try {
      sessionStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify({ ts: Date.now(), rows }));
    } catch {
      // ignore quota errors
    }
    return rows;
  } catch (err) {
    console.warn('Moda catalog fallback to defaults:', err instanceof Error ? err.message : String(err));
    return null;
  }
}

window.gravedadModa = {
  track,
  submitOrder,
  loadCatalog,
  loadImage,
};

window.dispatchEvent(new Event('grv-analytics-ready'));

// Hydrate catalog overrides from Firestore only on pages that render the full catalog
if (typeof window.onGravedadCatalogUpdate === 'function') {
  loadCatalog().then((rows) => {
    if (Array.isArray(rows) && typeof window.onGravedadCatalogUpdate === 'function') {
      window.onGravedadCatalogUpdate(rows);
    }
  });
}

// Use the existing session and event schema. Never store the visitor's URL or click ID.
const igEntry = (() => {
  const source = new URLSearchParams(location.search).get('utm_source') || '';
  if (/^(instagram|ig)$/i.test(source)) return true;
  try { return /(^|\.)instagram\.com$/i.test(new URL(document.referrer).hostname); }
  catch { return false; }
})();
const productRoot = document.querySelector('[data-product]');
const productSku = productRoot?.getAttribute('data-product') || '';
const entryLabel = igEntry
  ? 'Instagram · GRAVEDAD'
  : productSku
    ? `Ficha · ${productSku}`
    : 'GRAVEDAD • Drop 01';
const visitKey = igEntry ? MODA_PV_KEY + '-instagram' : MODA_PV_KEY;
// Track storefront page view once per session, marking sessionStorage only after write succeeds
(() => {
  let alreadyTracked = false;
  try {
    alreadyTracked = Boolean(sessionStorage.getItem(visitKey));
  } catch {
    alreadyTracked = false;
  }
  if (alreadyTracked) return;
  track('moda_view', 'moda', entryLabel).then((ok) => {
    if (!ok) return;
    try {
      sessionStorage.setItem(visitKey, '1');
      sessionStorage.setItem(MODA_PV_KEY, '1');
    } catch {
      // ignore storage errors
    }
  });
})();

// Track clicks to Probador and WhatsApp links across storefront and product pages
document.addEventListener('click', (e) => {
  const target = e.target instanceof Element ? e.target : null;
  if (!target) return;
  const link = target.closest('a[href]');
  if (!link) return;
  const href = link.getAttribute('href') || '';
  if (href.includes('probador.html')) {
    track('probador_view', 'probador', 'Probador conceptual');
  } else if (href.startsWith('https://wa.me/')) {
    const skuEl = link.closest('[data-product]');
    const label = link.id === 'measure'
      ? 'Consulta medidas'
      : link.closest('#bag')
        ? 'Pedido bolsa'
        : skuEl
          ? `Consulta producto ${skuEl.getAttribute('data-product') || ''}`.trim()
          : 'Footer WhatsApp';
    track('moda_wa_click', 'moda', label);
  }
});
