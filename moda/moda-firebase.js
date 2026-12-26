import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getFirestore,
  collection,
  addDoc,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

const SESSION_KEY = 'gravedad-analytics-sid';
const MODA_PV_KEY = 'gravedad-analytics-moda-pv';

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
    const res = await fetch('/api/firebase-config', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const cfg = await res.json();
    if (!cfg?.apiKey || !cfg?.firestoreDatabaseId) {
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
  } catch (err) {
    console.warn('Moda analytics skipped:', err instanceof Error ? err.message : String(err));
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

  await addDoc(collection(store, 'modaOrders'), payload);
  track('moda_order_submit', 'moda', `${orderCode} · $${total}`);
  return { orderCode, total, subtotal, discount, itemCount };
}

window.gravedadModa = {
  track,
  submitOrder,
};

// Track storefront page view once per session
try {
  if (!sessionStorage.getItem(MODA_PV_KEY)) {
    sessionStorage.setItem(MODA_PV_KEY, '1');
    track('moda_view', 'moda', 'GRAVEDAD • Drop 01');
  }
} catch {
  track('moda_view', 'moda', 'GRAVEDAD • Drop 01');
}

// Track clicks to Probador and WhatsApp links across /moda/
document.addEventListener('click', (e) => {
  const target = e.target instanceof Element ? e.target : null;
  if (!target) return;
  const link = target.closest('a[href]');
  if (!link) return;
  const href = link.getAttribute('href') || '';
  if (href.includes('probador.html')) {
    track('probador_view', 'probador', 'Probador conceptual');
  } else if (href.startsWith('https://wa.me/')) {
    const label = link.id === 'measure' ? 'Consulta medidas' : link.closest('#bag') ? 'Pedido bolsa' : 'Footer WhatsApp';
    track('moda_wa_click', 'moda', label);
  }
});
