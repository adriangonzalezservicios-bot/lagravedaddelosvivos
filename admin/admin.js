import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  reload,
  signOut,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  getFirestore,
  doc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  writeBatch,
  collection,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  getCountFromServer,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

const ADMIN_EMAILS = new Set([
  'eurofoodmantenimiento2@gmail.com',
  'adriangonzalezservicios@gmail.com',
]);

const CATALOG_CACHE_KEY = 'gravedad-catalog-cache-v1';

const CATEGORIES = {
  REM: 'Remeras',
  MUS: 'Musculosas',
  TOP: 'Tops',
  PAN: 'Pantalones',
  BER: 'Shorts y bermudas',
  FAL: 'Faldas',
  CAM: 'Camisas',
  BLA: 'Blazers',
  CHA: 'Camperas y chalecos',
  MAL: 'Trajes de baño',
  ACC: 'Accesorios',
  VES: 'Vestidos',
  GOR: 'Gorras',
  TOT: 'Totes',
  SET: 'Conjuntos',
  OTR: 'Otros',
};

const ORDER_STATUS = {
  pending: { label: 'Pendiente', cls: 'status-warn' },
  confirmed: { label: 'Confirmado', cls: 'status-ok' },
  shipped: { label: 'Enviado', cls: 'status-ok' },
  delivered: { label: 'Entregado', cls: 'status-ok' },
  cancelled: { label: 'Cancelado', cls: 'status-danger' },
};

const MSG_STATUS = {
  unread: { label: 'Sin leer', cls: 'status-warn' },
  read: { label: 'Leído', cls: 'status-muted' },
  archived: { label: 'Archivado', cls: 'status-muted' },
};

const EVENT_LABELS = {
  page_view: 'Visita arte',
  moda_view: 'Visita tienda',
  probador_view: 'Visita probador',
  moda_product_open: 'Prenda vista',
  moda_add_bag: 'Agregada a bolsa',
  moda_order_submit: 'Pedido enviado',
  moda_wa_click: 'Clic WhatsApp',
  video_open: 'Video abierto',
  comic_open: 'Cómic abierto',
  comic_download: 'Cómic descargado',
  comic_fullscreen: 'Cómic pantalla completa',
  book_open: 'Libro abierto',
  book_page: 'Página del libro',
  book_download: 'Libro descargado',
  track_play: 'Canción reproducida',
  player_mode: 'Cambio reproductor',
  contact_prepare: 'Consulta enviada',
};

const SECTION_LABELS = {
  moda: 'Tienda',
  inicio: 'Inicio arte',
  videos: 'Videos',
  comic: 'Cómic',
  libro: 'Libro',
  musica: 'Música',
  contacto: 'Contacto',
  probador: 'Probador',
};

const PRESET_SIZES = ['S', 'M', 'L', 'XL', 'XXL', 'TU', '36', '38', '40', '42', '44', '46', '48', '85', '90', '95', '100', '1', '2', '3', '4', 'CONSULTAR'];

const appRoot = document.getElementById('app');
const toastRegion = document.getElementById('toast-region');

let auth = null;
let db = null;
let googleProvider = null;

const state = {
  authReady: false,
  authBusy: false,
  authError: '',
  authInfo: '',
  user: null,
  isAdmin: false,
  loginEmail: '',
  route: initialRoute(),
  sidebarOpen: false,
  days: 30,
  loadingOverview: false,
  dataErrors: {},
  // Analytics
  analyticsRows: [],
  analyticsLoadedDays: 0,
  analyticsLoading: false,
  analyticsCursor: null,
  analyticsHasMore: false,
  analyticsSectionFilter: 'all',
  analyticsTypeFilter: 'all',
  confirmDeleteEventId: null,
  // Orders
  orders: [],
  ordersLoaded: false,
  ordersLoading: false,
  ordersCursor: null,
  ordersHasMore: false,
  orderFilter: 'all',
  expandedOrderId: null,
  confirmDeleteOrderId: null,
  pendingOrderCount: 0,
  // Messages
  messages: [],
  messagesLoaded: false,
  messagesLoading: false,
  messagesCursor: null,
  messagesHasMore: false,
  msgFilter: 'all',
  expandedMsgId: null,
  confirmDeleteMsgId: null,
  unreadMsgCount: 0,
  // Catalog
  baseProducts: {},
  fsProducts: {},
  productsLoaded: false,
  productsLoading: false,
  prodFilter: 'all',
  prodCategory: 'all',
  prodSearch: '',
  confirmDeleteSku: null,
  bulkImporting: false,
  imageCache: new Map(),
  // Editor Drawer
  editor: null, // { isNew, sku, item, category, name, color, price, collection, kits, seasons, hold, availabilityNote, story, photo, lookCode, active, sortOrder, sizes: [{code, qty}], pendingImage: null, saving: false, error: '' }
  customSizeInput: '',
};

function initialRoute() {
  const hash = location.hash.replace('#', '');
  if (['resumen', 'estadisticas', 'articulos', 'pedidos', 'mensajes'].includes(hash)) return hash;
  const tab = new URLSearchParams(location.search).get('tab');
  if (['resumen', 'estadisticas', 'articulos', 'pedidos', 'mensajes'].includes(tab)) return tab;
  return 'resumen';
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function money(value) {
  const n = Math.round(Number(value) || 0);
  return '$' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function numFmt(value) {
  return String(Math.round(Number(value) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dayCutoff(days) {
  const d = new Date();
  d.setDate(d.getDate() - Math.max(1, days - 1));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function shortDay(dayStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dayStr)) return dayStr || '';
  const [, m, d] = dayStr.split('-');
  return `${d}/${m}`;
}

function safePhotoUrl(url) {
  const s = String(url || '').trim();
  if (!s) return '';
  if (s.startsWith('fs:')) {
    const id = s.slice(3);
    return state.imageCache.get(id) || '';
  }
  if (/^data:image\/(jpeg|jpg|png|webp);base64,/.test(s)) return s;
  if (/^(\/assets\/|\/moda\/)/.test(s)) return s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:') return parsed.href;
  } catch {
    return '';
  }
  return '';
}

function cleanWaPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 8) return '';
  return digits.startsWith('54') ? digits : `549${digits.replace(/^0+/, '')}`;
}

function inferCategoryFromSku(sku) {
  const parts = String(sku || '').split('-');
  if (parts.length >= 3 && Object.prototype.hasOwnProperty.call(CATEGORIES, parts[2])) {
    return parts[2];
  }
  return 'OTR';
}

function toast(text, kind = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${kind === 'ok' ? 'toast-ok' : kind === 'error' ? 'toast-error' : ''}`;
  el.textContent = text;
  toastRegion.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 4200);
}

function clearStorefrontCatalogCache() {
  try {
    sessionStorage.removeItem(CATALOG_CACHE_KEY);
  } catch {
    // ignore storage errors
  }
}

function csvCell(v) {
  const s = String(v ?? '').replace(/\r?\n/g, ' ');
  return `"${s.replace(/"/g, '""')}"`;
}

function downloadCsv(filename, headers, rows) {
  const content = [
    headers.map(csvCell).join(','),
    ...rows.map((r) => r.map(csvCell).join(',')),
  ].join('\n');
  const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function formatFirestoreError(err) {
  const code = err?.code || '';
  if (code === 'permission-denied') return 'Tu cuenta no tiene permisos para esta acción.';
  if (code === 'failed-precondition') return 'Falta un índice en la base de datos para este filtro.';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Correo o contraseña incorrectos.';
  }
  if (code === 'auth/too-many-requests') return 'Demasiados intentos. Esperá unos minutos y reintentá.';
  if (code === 'auth/popup-closed-by-user') return 'Se cerró la ventana de acceso antes de terminar.';
  if (code === 'auth/popup-blocked') return 'El navegador bloqueó la ventana de Google. Permití ventanas emergentes.';
  return err?.message || 'Ocurrió un error inesperado.';
}

async function fetchFirebaseConfig() {
  for (const url of ['/firebase-applet-config.json', '/api/firebase-config']) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) continue;
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) continue;
      const cfg = await res.json();
      if (cfg?.apiKey && cfg?.firestoreDatabaseId) return cfg;
    } catch {
      // try next source
    }
  }
  throw new Error('No se pudo cargar la configuración de Firebase.');
}

async function checkIsAdmin(user) {
  if (!user || !user.emailVerified) return false;
  const email = String(user.email || '').trim().toLowerCase();
  if (ADMIN_EMAILS.has(email)) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

async function compressImageFile(file) {
  if (!file || !/^image\/(jpeg|png|webp|jpg)$/i.test(file.type)) {
    throw new Error('Elegí una imagen JPG, PNG o WebP.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      i.src = objectUrl;
    });

    const maxSide = 960;
    let w = img.naturalWidth || img.width;
    let h = img.naturalHeight || img.height;
    if (w > maxSide || h > maxSide) {
      const ratio = Math.min(maxSide / w, maxSide / h);
      w = Math.max(1, Math.round(w * ratio));
      h = Math.max(1, Math.round(h * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const qualities = [0.82, 0.72, 0.62, 0.52];
    for (const mime of ['image/webp', 'image/jpeg']) {
      for (const q of qualities) {
        const dataUrl = canvas.toDataURL(mime, q);
        if (dataUrl.length <= 360000) {
          return { dataUrl, contentType: mime };
        }
      }
    }
    throw new Error('La imagen es demasiado pesada. Probá con una foto más chica.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function ensureFsImage(photo) {
  if (typeof photo !== 'string' || !photo.startsWith('fs:')) return;
  const id = photo.slice(3).trim();
  if (!id || state.imageCache.has(id)) return;
  try {
    const snap = await getDoc(doc(db, 'modaImages', id));
    if (!snap.exists()) return;
    const dataUrl = String(snap.data()?.dataUrl || '');
    if (/^data:image\/(jpeg|jpg|png|webp);base64,/.test(dataUrl)) {
      state.imageCache.set(id, dataUrl);
      if (state.isAdmin) render();
    }
  } catch {
    // ignore missing image
  }
}

// ---------- Data Loading ----------

async function loadBadges() {
  if (!state.isAdmin) return;
  try {
    const [ordersCount, msgCount] = await Promise.all([
      getCountFromServer(query(collection(db, 'modaOrders'), where('status', '==', 'pending'))),
      getCountFromServer(query(collection(db, 'contactMessages'), where('status', '==', 'unread'))),
    ]);
    state.pendingOrderCount = ordersCount.data().count || 0;
    state.unreadMsgCount = msgCount.data().count || 0;
  } catch {
    // keep current badge counts if composite index not ready
  }
}

function recordDataError(key, err) {
  const email = state.user?.email || 'sin correo';
  const code = err?.code || '';
  const detail = formatFirestoreError(err);
  state.dataErrors[key] = code === 'permission-denied'
    ? `${detail} (Sesión: ${email}${code ? ` · ${code}` : ''})`
    : detail;
}

async function fetchBaseCatalog() {
  for (const url of ['/api/storefront-catalog', '/admin/base-catalog.json']) {
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) continue;
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) continue;
      const data = await res.json();
      if (data?.products && typeof data.products === 'object' && Object.keys(data.products).length) {
        return data.products;
      }
    } catch {
      // try next source
    }
  }
  try {
    const res = await fetch('/', { cache: 'no-cache' });
    if (res.ok) {
      const html = await res.text();
      const match = html.match(/const products=\s*(\{[\s\S]*?\});\s*const money=/);
      if (match) {
        const parsed = JSON.parse(match[1]);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    }
  } catch {
    // ignore fallback failure
  }
  return {};
}

async function loadAnalytics(reset = true) {
  if (!state.isAdmin || state.analyticsLoading) return;
  state.analyticsLoading = true;
  if (reset) {
    state.analyticsCursor = null;
    state.analyticsHasMore = false;
  }
  render();
  try {
    const cutoff = dayCutoff(state.days);
    const parts = [
      where('day', '>=', cutoff),
      orderBy('day', 'desc'),
      limit(reset ? 400 : 200),
    ];
    if (!reset && state.analyticsCursor) {
      parts.push(startAfter(state.analyticsCursor));
    }
    const snap = await getDocs(query(collection(db, 'analyticsEvents'), ...parts));
    const batch = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    state.analyticsRows = reset ? batch : state.analyticsRows.concat(batch);
    state.analyticsCursor = snap.docs.length ? snap.docs[snap.docs.length - 1] : null;
    state.analyticsHasMore = snap.docs.length === (reset ? 400 : 200);
    state.analyticsLoadedDays = state.days;
    delete state.dataErrors.analytics;
  } catch (err) {
    recordDataError('analytics', err);
  } finally {
    state.analyticsLoading = false;
    render();
  }
}

async function loadOrders(reset = true) {
  if (!state.isAdmin || state.ordersLoading) return;
  state.ordersLoading = true;
  if (reset) {
    state.ordersCursor = null;
    state.ordersHasMore = false;
  }
  render();
  try {
    const parts = [];
    if (state.orderFilter !== 'all') {
      parts.push(where('status', '==', state.orderFilter));
    }
    parts.push(orderBy('day', 'desc'));
    parts.push(limit(50));
    if (!reset && state.ordersCursor) {
      parts.push(startAfter(state.ordersCursor));
    }
    const snap = await getDocs(query(collection(db, 'modaOrders'), ...parts));
    const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    state.orders = reset ? rows : state.orders.concat(rows);
    state.ordersCursor = snap.docs.length ? snap.docs[snap.docs.length - 1] : null;
    state.ordersHasMore = snap.docs.length === 50;
    state.ordersLoaded = true;
    delete state.dataErrors.orders;
  } catch (err) {
    recordDataError('orders', err);
  } finally {
    state.ordersLoading = false;
    render();
  }
}

async function loadMessages(reset = true) {
  if (!state.isAdmin || state.messagesLoading) return;
  state.messagesLoading = true;
  if (reset) {
    state.messagesCursor = null;
    state.messagesHasMore = false;
  }
  render();
  try {
    const parts = [];
    if (state.msgFilter !== 'all') {
      parts.push(where('status', '==', state.msgFilter));
    }
    parts.push(orderBy('day', 'desc'));
    parts.push(limit(50));
    if (!reset && state.messagesCursor) {
      parts.push(startAfter(state.messagesCursor));
    }
    const snap = await getDocs(query(collection(db, 'contactMessages'), ...parts));
    const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    state.messages = reset ? rows : state.messages.concat(rows);
    state.messagesCursor = snap.docs.length ? snap.docs[snap.docs.length - 1] : null;
    state.messagesHasMore = snap.docs.length === 50;
    state.messagesLoaded = true;
    delete state.dataErrors.messages;
  } catch (err) {
    recordDataError('messages', err);
  } finally {
    state.messagesLoading = false;
    render();
  }
}

async function loadProducts() {
  if (!state.isAdmin || state.productsLoading) return;
  state.productsLoading = true;
  render();
  try {
    const [baseProducts, fsResult] = await Promise.all([
      fetchBaseCatalog(),
      getDocs(query(collection(db, 'modaProducts'), limit(200)))
        .then((snap) => ({ ok: true, snap }))
        .catch((err) => ({ ok: false, err })),
    ]);
    state.baseProducts = baseProducts;
    if (fsResult.ok) {
      const fsMap = {};
      for (const d of fsResult.snap.docs) {
        const data = { id: d.id, ...d.data() };
        fsMap[d.id] = data;
        if (typeof data.photo === 'string' && data.photo.startsWith('fs:')) {
          ensureFsImage(data.photo);
        }
      }
      state.fsProducts = fsMap;
      delete state.dataErrors.products;
    } else {
      recordDataError('products', fsResult.err);
    }
    state.productsLoaded = true;
  } finally {
    state.productsLoading = false;
    render();
  }
}

async function ensureRouteData(route) {
  if (!state.isAdmin) return;
  if (route === 'resumen') {
    await Promise.all([
      loadBadges(),
      state.analyticsLoadedDays !== state.days ? loadAnalytics(true) : Promise.resolve(),
      !state.ordersLoaded ? loadOrders(true) : Promise.resolve(),
      !state.productsLoaded ? loadProducts() : Promise.resolve(),
    ]);
  } else if (route === 'estadisticas') {
    if (state.analyticsLoadedDays !== state.days) await loadAnalytics(true);
  } else if (route === 'articulos') {
    if (!state.productsLoaded) await loadProducts();
  } else if (route === 'pedidos') {
    if (!state.ordersLoaded) await loadOrders(true);
  } else if (route === 'mensajes') {
    if (!state.messagesLoaded) await loadMessages(true);
  }
  render();
}

function getMergedCatalog() {
  const allSkus = new Set([...Object.keys(state.baseProducts), ...Object.keys(state.fsProducts)]);
  const list = [];
  let sortIdx = 0;
  for (const sku of allSkus) {
    sortIdx += 1;
    const base = state.baseProducts[sku];
    const fsDoc = state.fsProducts[sku];
    if (fsDoc) {
      list.push({
        sku,
        source: 'firestore',
        hasBase: Boolean(base),
        item: fsDoc.item || base?.item || 'Prenda',
        category: fsDoc.category || inferCategoryFromSku(sku),
        name: fsDoc.name || base?.name || sku,
        color: fsDoc.color || base?.color || '',
        price: Number(fsDoc.price ?? base?.price ?? 0),
        sizes: fsDoc.sizes && typeof fsDoc.sizes === 'object' ? fsDoc.sizes : (base?.sizes || { TU: 0 }),
        photo: typeof fsDoc.photo === 'string' ? fsDoc.photo : (base?.photo || ''),
        lookCode: fsDoc.lookCode || '',
        story: typeof fsDoc.story === 'string' ? fsDoc.story : (base?.description || ''),
        collection: typeof fsDoc.collection === 'string' ? fsDoc.collection : (base?.collection || 'Selección nueva'),
        kits: typeof fsDoc.kits === 'string' ? fsDoc.kits : (base?.kits || ''),
        seasons: Array.isArray(fsDoc.seasons) ? fsDoc.seasons : (base?.seasons || []),
        hold: typeof fsDoc.hold === 'boolean' ? fsDoc.hold : Boolean(base?.hold),
        availabilityNote: typeof fsDoc.availabilityNote === 'string' ? fsDoc.availabilityNote : (base?.availabilityNote || ''),
        active: fsDoc.active !== false,
        sortOrder: Number.isFinite(Number(fsDoc.sortOrder)) ? Number(fsDoc.sortOrder) : sortIdx * 10,
      });
    } else if (base) {
      list.push({
        sku,
        source: 'base',
        hasBase: true,
        item: base.item || 'Prenda',
        category: inferCategoryFromSku(sku),
        name: base.name || sku,
        color: base.color || '',
        price: Number(base.price || 0),
        sizes: base.sizes && typeof base.sizes === 'object' ? base.sizes : { TU: null },
        photo: base.photo || '',
        lookCode: '',
        story: base.description || '',
        collection: base.collection || 'Selección nueva',
        kits: base.kits || '',
        seasons: Array.isArray(base.seasons) ? base.seasons : [],
        hold: Boolean(base.hold),
        availabilityNote: base.availabilityNote || '',
        active: true,
        sortOrder: sortIdx * 10,
      });
    }
  }
  return list.sort((a, b) => a.sortOrder - b.sortOrder || a.sku.localeCompare(b.sku));
}

// ---------- Analytics Aggregation ----------

function computeStats() {
  const cutoff = dayCutoff(state.days);
  const events = state.analyticsRows.filter((e) => (e.day || '') >= cutoff);
  const orders = state.orders.filter((o) => (o.day || '') >= cutoff);

  const uniqueSessions = new Set();
  const byDay = new Map();
  const bySection = new Map();
  const topProducts = new Map();
  let totalVisits = 0;
  let modaVisits = 0;
  let arteVisits = 0;
  let igVisits = 0;
  let productOpens = 0;
  let bagAdds = 0;
  let waClicks = 0;
  let trackPlays = 0;

  // Initialize continuous date buckets
  for (let i = state.days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    byDay.set(key, { day: key, visits: 0, modaVisits: 0, arteVisits: 0, productOpens: 0, orders: 0, waClicks: 0 });
  }

  for (const e of events) {
    if (e.sessionId) uniqueSessions.add(e.sessionId);
    const dayEntry = byDay.get(e.day) || { day: e.day, visits: 0, modaVisits: 0, arteVisits: 0, productOpens: 0, orders: 0, waClicks: 0 };
    if (e.eventType === 'page_view' || e.eventType === 'moda_view' || e.eventType === 'probador_view') {
      totalVisits += 1;
      dayEntry.visits += 1;
      if (e.eventType === 'moda_view' || e.eventType === 'probador_view') {
        modaVisits += 1;
        dayEntry.modaVisits += 1;
        if (/instagram/i.test(e.label || '')) igVisits += 1;
      } else {
        arteVisits += 1;
        dayEntry.arteVisits += 1;
      }
    }
    if (e.eventType === 'moda_product_open') {
      productOpens += 1;
      dayEntry.productOpens += 1;
      const lbl = String(e.label || '').trim();
      if (lbl) topProducts.set(lbl, (topProducts.get(lbl) || 0) + 1);
    }
    if (e.eventType === 'moda_add_bag') bagAdds += 1;
    if (e.eventType === 'moda_wa_click') {
      waClicks += 1;
      dayEntry.waClicks += 1;
    }
    if (e.eventType === 'track_play') trackPlays += 1;

    const sec = e.section || 'moda';
    bySection.set(sec, (bySection.get(sec) || 0) + 1);
    byDay.set(e.day, dayEntry);
  }

  let revenue = 0;
  let validOrders = 0;
  let pendingOrders = 0;
  for (const o of orders) {
    const dayEntry = byDay.get(o.day);
    if (dayEntry) dayEntry.orders += 1;
    if (o.status !== 'cancelled') {
      validOrders += 1;
      revenue += Number(o.total || 0);
    }
    if (o.status === 'pending') pendingOrders += 1;
  }

  const dailySeries = Array.from(byDay.values()).sort((a, b) => a.day.localeCompare(b.day));
  const sectionRows = Array.from(bySection.entries())
    .map(([key, count]) => ({ key, label: SECTION_LABELS[key] || key, count }))
    .sort((a, b) => b.count - a.count);
  const topProductRows = Array.from(topProducts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return {
    totalVisits,
    uniqueVisitors: uniqueSessions.size,
    modaVisits,
    arteVisits,
    igVisits,
    productOpens,
    bagAdds,
    waClicks,
    trackPlays,
    orderCount: orders.length,
    validOrders,
    pendingOrders,
    revenue,
    dailySeries,
    sectionRows,
    topProductRows,
    eventCount: events.length,
  };
}

// ---------- SVG Chart ----------

function renderVisitsChart(dailySeries) {
  const w = 960;
  const h = 230;
  const padL = 40;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const n = Math.max(1, dailySeries.length);
  const maxVal = Math.max(4, ...dailySeries.map((d) => Math.max(d.visits, d.productOpens)));
  const niceMax = Math.ceil(maxVal / 4) * 4;
  const gap = innerW / n;
  const barW = Math.max(3, Math.min(26, gap * 0.56));

  const gridLines = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const y = padT + innerH - t * innerH;
    const val = Math.round(niceMax * t);
    return `
      <line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="rgba(255,255,255,0.06)" stroke-width="1" />
      <text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="#7a7770" font-size="11" font-family="IBM Plex Mono, monospace">${val}</text>
    `;
  }).join('');

  const bars = dailySeries.map((d, idx) => {
    const x = padL + idx * gap + (gap - barW) / 2;
    const barH = d.visits > 0 ? Math.max(2, (d.visits / niceMax) * innerH) : 0;
    const y = padT + innerH - barH;
    const cx = x + barW / 2;
    const labelEvery = n > 45 ? 10 : n > 14 ? 5 : 1;
    const showLabel = idx === 0 || idx === n - 1 || idx % labelEvery === 0;
    return `
      <g class="chart-col" data-day="${esc(d.day)}" data-visits="${d.visits}" data-opens="${d.productOpens}" data-orders="${d.orders}" data-wa="${d.waClicks}" data-cx="${cx}">
        <rect x="${padL + idx * gap}" y="${padT}" width="${gap}" height="${innerH}" fill="transparent" />
        <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="2" fill="${d.visits > 0 ? '#e32630' : 'rgba(255,255,255,0.04)'}" />
        ${showLabel ? `<text x="${cx}" y="${h - 10}" text-anchor="middle" fill="#7a7770" font-size="10.5" font-family="IBM Plex Mono, monospace">${esc(shortDay(d.day))}</text>` : ''}
      </g>
    `;
  }).join('');

  const linePoints = dailySeries.map((d, idx) => {
    const cx = padL + idx * gap + gap / 2;
    const cy = padT + innerH - (d.productOpens / niceMax) * innerH;
    return `${cx.toFixed(1)},${cy.toFixed(1)}`;
  }).join(' ');

  return `
    <div class="chart-wrap" id="visits-chart-wrap">
      <svg class="chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Visitas y prendas vistas por día">
        ${gridLines}
        ${bars}
        <polyline fill="none" stroke="#f4f1ea" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" points="${linePoints}" pointer-events="none" />
      </svg>
      <div class="chart-tooltip" id="chart-tooltip" hidden></div>
      <div class="chart-legend">
        <span><i class="swatch" style="background:#e32630"></i>Visitas diarias</span>
        <span><i class="swatch" style="background:#f4f1ea"></i>Prendas vistas</span>
      </div>
    </div>
  `;
}

// ---------- Views ----------

function renderAuthGate() {
  if (!state.authReady) {
    return `
      <div class="boot-screen">
        <div class="brand-mark">GRAVEDAD<span class="brand-dot">.</span></div>
        <p class="boot-text">Verificando sesión de administrador...</p>
      </div>
    `;
  }

  // Signed in but email not verified
  if (state.user && !state.user.emailVerified) {
    return `
      <div class="auth-screen">
        <div class="auth-card">
          <div class="brand-mark">GRAVEDAD<span class="brand-dot">.</span></div>
          <h1>Verificá tu correo</h1>
          <p class="auth-sub">La cuenta <strong>${esc(state.user.email)}</strong> todavía no tiene el correo verificado.</p>
          ${state.authError ? `<div class="auth-error">${esc(state.authError)}</div>` : ''}
          ${state.authInfo ? `<div class="auth-info">${esc(state.authInfo)}</div>` : ''}
          <button class="btn btn-primary btn-block" id="btn-reload-user" ${state.authBusy ? 'disabled' : ''}>Ya verifiqué, ingresar</button>
          <button class="btn btn-block" id="btn-resend-verify" style="margin-top:10px" ${state.authBusy ? 'disabled' : ''}>Reenviar correo de verificación</button>
          <div class="auth-links">
            <button class="link-btn" id="btn-logout">Cerrar sesión</button>
            <a href="/">Volver a la tienda</a>
          </div>
        </div>
      </div>
    `;
  }

  // Signed in & verified, but not authorized admin
  if (state.user && !state.isAdmin) {
    return `
      <div class="auth-screen">
        <div class="auth-card">
          <div class="brand-mark">GRAVEDAD<span class="brand-dot">.</span></div>
          <h1>Acceso restringido</h1>
          <p class="auth-sub">Iniciaste sesión con <strong>${esc(state.user.email)}</strong>, pero esta cuenta no tiene permisos de administrador.</p>
          <button class="btn btn-primary btn-block" id="btn-logout">Cerrar sesión y cambiar de cuenta</button>
          <div class="auth-links">
            <a href="/">Volver a la tienda</a>
            <a href="/arte/">Ir a arte</a>
          </div>
        </div>
      </div>
    `;
  }

  // Login form
  return `
    <div class="auth-screen">
      <div class="auth-card">
        <div class="brand-mark">GRAVEDAD<span class="brand-dot">.</span></div>
        <h1>Administración</h1>
        <p class="auth-sub">Ingresá con una cuenta autorizada para ver visitas, gestionar pedidos y editar artículos.</p>
        ${state.authError ? `<div class="auth-error">${esc(state.authError)}</div>` : ''}
        ${state.authInfo ? `<div class="auth-info">${esc(state.authInfo)}</div>` : ''}
        <button class="btn btn-primary btn-block" id="btn-google-login" ${state.authBusy ? 'disabled' : ''}>Continuar con Google</button>
        <div class="auth-divider">o con correo</div>
        <form id="email-login-form">
          <div class="field">
            <label for="login-email">Correo electrónico</label>
            <input class="input" id="login-email" type="email" required autocomplete="email" placeholder="tu@correo.com" value="${esc(state.loginEmail)}">
          </div>
          <div class="field">
            <label for="login-pass">Contraseña</label>
            <input class="input" id="login-pass" type="password" required autocomplete="current-password" placeholder="Tu contraseña">
          </div>
          <button class="btn btn-block" type="submit" ${state.authBusy ? 'disabled' : ''}>Ingresar con correo</button>
        </form>
        <div class="auth-links">
          <button class="link-btn" id="btn-reset-pass" type="button">Olvidé mi contraseña</button>
          <a href="/">Volver a la tienda</a>
        </div>
      </div>
    </div>
  `;
}

function renderSidebar() {
  const navItems = [
    { id: 'resumen', label: 'Resumen' },
    { id: 'estadisticas', label: 'Estadísticas' },
    { id: 'articulos', label: 'Artículos' },
    { id: 'pedidos', label: 'Pedidos', count: state.pendingOrderCount },
    { id: 'mensajes', label: 'Mensajes', count: state.unreadMsgCount },
  ];
  return `
    <div class="sidebar-backdrop ${state.sidebarOpen ? 'open' : ''}" id="sidebar-backdrop"></div>
    <aside class="sidebar ${state.sidebarOpen ? 'open' : ''}" aria-label="Menú de administración">
      <div class="sidebar-top">
        <a class="brand-mark" href="#resumen" data-nav="resumen">GRAVEDAD<span class="brand-dot">.</span></a>
        <button class="btn btn-ghost btn-sm" id="btn-close-sidebar" type="button" style="display:${state.sidebarOpen ? 'inline-flex' : 'none'}">Cerrar</button>
      </div>
      <nav class="sidebar-nav">
        ${navItems.map((item) => `
          <button type="button" class="nav-item" data-nav="${item.id}" ${state.route === item.id ? 'aria-current="page"' : ''}>
            <span>${item.label}</span>
            ${item.count > 0 ? `<span class="nav-count">${item.count}</span>` : ''}
          </button>
        `).join('')}
      </nav>
      <div class="sidebar-footer">
        <div class="admin-user" title="${esc(state.user?.email || '')}">${esc(state.user?.email || '')}</div>
        <div class="sidebar-links">
          <a href="/" target="_blank" rel="noopener">Ver tienda</a>
          <a href="/arte/" target="_blank" rel="noopener">Arte</a>
        </div>
        <button type="button" class="btn btn-sm" id="btn-logout">Cerrar sesión</button>
      </div>
    </aside>
  `;
}

function renderRangeControl() {
  return `
    <div class="segmented" role="group" aria-label="Período de tiempo">
      ${[7, 30, 90].map((d) => `
        <button type="button" data-days="${d}" aria-pressed="${state.days === d}">${d} días</button>
      `).join('')}
    </div>
  `;
}

function renderOverviewView() {
  const stats = computeStats();
  const catalog = getMergedCatalog();
  const activeCount = catalog.filter((p) => p.active).length;
  const fsCount = catalog.filter((p) => p.source === 'firestore').length;
  const latestOrders = state.orders.slice(0, 5);
  const maxSec = Math.max(1, ...stats.sectionRows.map((s) => s.count));
  const maxProd = Math.max(1, ...stats.topProductRows.map((p) => p.count));

  return `
    <header class="page-head">
      <div>
        <h1>Resumen</h1>
        <p>Actividad real de la tienda y del universo artístico en los últimos ${state.days} días.</p>
      </div>
      <div class="page-actions">
        ${renderRangeControl()}
        <button class="btn" type="button" id="btn-refresh-overview">Actualizar</button>
        <button class="btn btn-primary" type="button" id="btn-new-product">Nuevo artículo</button>
      </div>
    </header>

    <section class="kpi-strip" aria-label="Indicadores principales">
      <div class="kpi-item">
        <div class="kpi-label">Visitas totales</div>
        <div class="kpi-value">${numFmt(stats.totalVisits)}</div>
        <div class="kpi-meta">${numFmt(stats.uniqueVisitors)} visitantes únicos · ${numFmt(stats.igVisits)} desde Instagram</div>
      </div>
      <div class="kpi-item">
        <div class="kpi-label">Prendas vistas</div>
        <div class="kpi-value">${numFmt(stats.productOpens)}</div>
        <div class="kpi-meta">${numFmt(stats.bagAdds)} agregadas a bolsa · ${numFmt(stats.waClicks)} clics WA</div>
      </div>
      <div class="kpi-item">
        <div class="kpi-label">Pedidos (${state.days} días)</div>
        <div class="kpi-value">${numFmt(stats.orderCount)}</div>
        <div class="kpi-meta">${numFmt(stats.pendingOrders)} pendientes · ${numFmt(activeCount)} artículos activos</div>
      </div>
      <div class="kpi-item">
        <div class="kpi-label">Ingresos registrados</div>
        <div class="kpi-value">${money(stats.revenue)}</div>
        <div class="kpi-meta">${numFmt(stats.validOrders)} pedidos no cancelados · ${numFmt(fsCount)} editados en nube</div>
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <h2>Visitas y prendas vistas por día</h2>
        <span class="meta-inline">${state.analyticsLoading ? 'Actualizando datos...' : `${numFmt(stats.eventCount)} eventos registrados`}</span>
      </div>
      <div class="panel">
        ${renderVisitsChart(stats.dailySeries)}
      </div>
    </section>

    <div class="two-col">
      <section class="panel">
        <div class="section-head">
          <h2>Actividad por sección</h2>
          <button type="button" class="link-btn" data-nav="estadisticas">Ver detalle</button>
        </div>
        ${stats.sectionRows.length === 0 ? `<div class="empty-state"><strong>Sin actividad en este período</strong>Aún no se registraron eventos en los últimos ${state.days} días.</div>` : `
          <div class="breakdown-list">
            ${stats.sectionRows.map((s) => `
              <div class="breakdown-row">
                <span class="breakdown-name">${esc(s.label)}</span>
                <span class="breakdown-val">${numFmt(s.count)}</span>
                <div class="breakdown-track"><div class="breakdown-fill" style="width:${Math.max(2, (s.count / maxSec) * 100)}%"></div></div>
              </div>
            `).join('')}
          </div>
        `}
      </section>

      <section class="panel">
        <div class="section-head">
          <h2>Artículos más vistos</h2>
          <button type="button" class="link-btn" data-nav="articulos">Editar catálogo</button>
        </div>
        ${stats.topProductRows.length === 0 ? `<div class="empty-state"><strong>Sin visualizaciones aún</strong>Cuando los visitantes abran prendas aparecerán aquí.</div>` : `
          <div class="breakdown-list">
            ${stats.topProductRows.map((p) => `
              <div class="breakdown-row">
                <span class="breakdown-name">${esc(p.label)}</span>
                <span class="breakdown-val">${numFmt(p.count)}</span>
                <div class="breakdown-track"><div class="breakdown-fill" style="width:${Math.max(2, (p.count / maxProd) * 100)}%"></div></div>
              </div>
            `).join('')}
          </div>
        `}
      </section>
    </div>

    <section class="section">
      <div class="section-head">
        <h2>Últimos pedidos</h2>
        <button type="button" class="link-btn" data-nav="pedidos">Ver todos los pedidos</button>
      </div>
      ${latestOrders.length === 0 ? `<div class="panel"><div class="empty-state"><strong>Todavía no hay pedidos</strong>Los pedidos enviados desde la bolsa de la tienda aparecerán aquí automáticamente.</div></div>` : `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Código</th>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Estado</th>
                <th class="num">Prendas</th>
                <th class="num">Total</th>
              </tr>
            </thead>
            <tbody>
              ${latestOrders.map((o) => `
                <tr>
                  <td class="mono">${esc(o.orderCode || o.id)}</td>
                  <td class="mono">${esc(shortDay(o.day || ''))}</td>
                  <td>${esc(o.customerName || '—')}</td>
                  <td>
                    <select class="inline-select" data-order-status="${esc(o.id)}" aria-label="Estado de ${esc(o.orderCode || o.id)}">
                      ${Object.entries(ORDER_STATUS).map(([k, v]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${v.label}</option>`).join('')}
                    </select>
                  </td>
                  <td class="num">${numFmt(o.itemCount || 0)}</td>
                  <td class="num">${money(o.total || 0)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `}
    </section>
  `;
}

function renderStatsView() {
  const stats = computeStats();
  const filteredEvents = state.analyticsRows.filter((e) => {
    if (state.analyticsSectionFilter !== 'all' && e.section !== state.analyticsSectionFilter) return false;
    if (state.analyticsTypeFilter !== 'all' && e.eventType !== state.analyticsTypeFilter) return false;
    return true;
  });

  const nonZeroDays = [...stats.dailySeries].reverse().filter((d) => d.visits || d.productOpens || d.orders || d.waClicks);

  return `
    <header class="page-head">
      <div>
        <h1>Estadísticas y visitas</h1>
        <p>Desglose diario de visitas, sesiones únicas e interacciones reales del sitio.</p>
      </div>
      <div class="page-actions">
        ${renderRangeControl()}
        <button class="btn" type="button" id="btn-export-stats">Exportar CSV</button>
        <button class="btn" type="button" id="btn-refresh-stats">Actualizar</button>
      </div>
    </header>

    <section class="kpi-strip">
      <div class="kpi-item">
        <div class="kpi-label">Visitas a tienda</div>
        <div class="kpi-value">${numFmt(stats.modaVisits)}</div>
        <div class="kpi-meta">${numFmt(stats.igVisits)} desde Instagram</div>
      </div>
      <div class="kpi-item">
        <div class="kpi-label">Visitas a arte</div>
        <div class="kpi-value">${numFmt(stats.arteVisits)}</div>
        <div class="kpi-meta">${numFmt(stats.trackPlays)} canciones reproducidas</div>
      </div>
      <div class="kpi-item">
        <div class="kpi-label">Visitantes únicos</div>
        <div class="kpi-value">${numFmt(stats.uniqueVisitors)}</div>
        <div class="kpi-meta">Sesiones distintas en ${state.days} días</div>
      </div>
      <div class="kpi-item">
        <div class="kpi-label">Clics a WhatsApp</div>
        <div class="kpi-value">${numFmt(stats.waClicks)}</div>
        <div class="kpi-meta">${numFmt(stats.bagAdds)} agregados a bolsa</div>
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <h2>Evolución diaria</h2>
      </div>
      <div class="panel">
        ${renderVisitsChart(stats.dailySeries)}
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <h2>Resumen por fecha</h2>
        <span class="meta-inline">${nonZeroDays.length} días con actividad</span>
      </div>
      ${nonZeroDays.length === 0 ? `<div class="panel"><div class="empty-state"><strong>Sin registros en este período</strong>Probá ampliar el rango a 30 o 90 días.</div></div>` : `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th class="num">Visitas totales</th>
                <th class="num">Tienda</th>
                <th class="num">Arte</th>
                <th class="num">Prendas vistas</th>
                <th class="num">Clics WA</th>
                <th class="num">Pedidos</th>
              </tr>
            </thead>
            <tbody>
              ${nonZeroDays.map((d) => `
                <tr>
                  <td class="mono">${esc(d.day)}</td>
                  <td class="num">${numFmt(d.visits)}</td>
                  <td class="num">${numFmt(d.modaVisits)}</td>
                  <td class="num">${numFmt(d.arteVisits)}</td>
                  <td class="num">${numFmt(d.productOpens)}</td>
                  <td class="num">${numFmt(d.waClicks)}</td>
                  <td class="num">${numFmt(d.orders)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `}
    </section>

    <section class="section">
      <div class="section-head">
        <h2>Registro de eventos</h2>
        <span class="meta-inline">${numFmt(filteredEvents.length)} mostrados</span>
      </div>
      <div class="toolbar">
        <div class="toolbar-group">
          <select class="select" id="stats-section-filter" aria-label="Filtrar por sección">
            <option value="all">Todas las secciones</option>
            ${Object.entries(SECTION_LABELS).map(([k, v]) => `<option value="${k}" ${state.analyticsSectionFilter === k ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
          <select class="select" id="stats-type-filter" aria-label="Filtrar por evento">
            <option value="all">Todos los eventos</option>
            ${Object.entries(EVENT_LABELS).map(([k, v]) => `<option value="${k}" ${state.analyticsTypeFilter === k ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
        </div>
      </div>
      ${state.analyticsLoading ? `<p class="meta-line">Cargando eventos...</p>` : filteredEvents.length === 0 ? `<div class="panel"><div class="empty-state"><strong>No hay eventos que coincidan</strong>Cambiá los filtros para ver otros registros.</div></div>` : `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Evento</th>
                <th>Sección</th>
                <th>Detalle</th>
                <th class="num">Acción</th>
              </tr>
            </thead>
            <tbody>
              ${filteredEvents.slice(0, 100).map((e) => `
                <tr>
                  <td class="mono">${esc(e.day || '')}</td>
                  <td>${esc(EVENT_LABELS[e.eventType] || e.eventType)}</td>
                  <td>${esc(SECTION_LABELS[e.section] || e.section)}</td>
                  <td>${esc(e.label || '—')}</td>
                  <td class="num">
                    ${state.confirmDeleteEventId === e.id ? `
                      <button type="button" class="btn btn-danger btn-sm" data-confirm-del-event="${esc(e.id)}">Confirmar</button>
                      <button type="button" class="btn btn-sm" data-cancel-del-event>No</button>
                    ` : `
                      <button type="button" class="btn btn-ghost btn-sm" data-ask-del-event="${esc(e.id)}">Eliminar</button>
                    `}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        ${state.analyticsHasMore ? `<div class="pager"><span class="meta-inline">Mostrando ${numFmt(state.analyticsRows.length)} eventos</span><button type="button" class="btn" id="btn-more-analytics">Cargar más</button></div>` : ''}
      `}
    </section>
  `;
}

function renderProductsView() {
  const catalog = getMergedCatalog();
  const activeCount = catalog.filter((p) => p.active).length;
  const hiddenCount = catalog.filter((p) => !p.active).length;
  const fsCount = catalog.filter((p) => p.source === 'firestore').length;
  const searchNorm = state.prodSearch.trim().toLowerCase();

  const filtered = catalog.filter((p) => {
    if (state.prodFilter === 'firestore' && p.source !== 'firestore') return false;
    if (state.prodFilter === 'base' && p.source !== 'base') return false;
    if (state.prodFilter === 'active' && !p.active) return false;
    if (state.prodFilter === 'hidden' && p.active) return false;
    if (state.prodFilter === 'nophoto' && p.photo) return false;
    if (state.prodCategory !== 'all' && p.category !== state.prodCategory) return false;
    if (searchNorm) {
      const hay = `${p.sku} ${p.name} ${p.item} ${p.color} ${p.collection}`.toLowerCase();
      if (!hay.includes(searchNorm)) return false;
    }
    return true;
  });

  const baseOnlyCount = catalog.filter((p) => p.source === 'base').length;

  return `
    <header class="page-head">
      <div>
        <h1>Artículos</h1>
        <p>${numFmt(catalog.length)} artículos en total · ${numFmt(activeCount)} publicados · ${numFmt(hiddenCount)} ocultos · ${numFmt(fsCount)} guardados en base de datos.</p>
      </div>
      <div class="page-actions">
        ${baseOnlyCount > 0 ? `<button class="btn" type="button" id="btn-import-base" ${state.bulkImporting ? 'disabled' : ''}>${state.bulkImporting ? 'Sincronizando...' : `Importar base (${baseOnlyCount})`}</button>` : ''}
        <button class="btn btn-primary" type="button" id="btn-new-product">Nuevo artículo</button>
      </div>
    </header>

    <div class="toolbar">
      <div class="toolbar-group">
        <div class="segmented" role="group" aria-label="Filtrar artículos">
          ${[
            ['all', 'Todos'],
            ['active', 'Publicados'],
            ['hidden', 'Ocultos'],
            ['firestore', 'Editados'],
            ['base', 'Base'],
            ['nophoto', 'Sin foto'],
          ].map(([id, label]) => `
            <button type="button" data-prod-filter="${id}" aria-pressed="${state.prodFilter === id}">${label}</button>
          `).join('')}
        </div>
      </div>
      <div class="toolbar-group">
        <select class="select" id="prod-cat-filter" aria-label="Categoría">
          <option value="all">Todas las categorías</option>
          ${Object.entries(CATEGORIES).map(([k, v]) => `<option value="${k}" ${state.prodCategory === k ? 'selected' : ''}>${v}</option>`).join('')}
        </select>
        <input class="input" id="prod-search" type="search" placeholder="Buscar por nombre, SKU o color" value="${esc(state.prodSearch)}">
      </div>
    </div>

    <div class="meta-line">Mostrando ${numFmt(filtered.length)} de ${numFmt(catalog.length)} artículos. Los cambios guardados se reflejan automáticamente en la tienda.</div>

    ${state.productsLoading ? `<p class="meta-line">Cargando catálogo...</p>` : filtered.length === 0 ? `
      <div class="panel"><div class="empty-state"><strong>No se encontraron artículos</strong>Probá limpiar el buscador o crear un artículo nuevo.</div></div>
    ` : `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Artículo</th>
              <th>Categoría</th>
              <th>Talles</th>
              <th>Estado</th>
              <th class="num">Precio</th>
              <th class="num">Acciones</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map((p) => {
              const imgUrl = safePhotoUrl(p.photo);
              const sizeKeys = Object.keys(p.sizes || {});
              const statusLabel = !p.active ? 'Oculto' : p.hold ? 'En consulta' : 'Publicado';
              const statusCls = !p.active ? 'status-muted' : p.hold ? 'status-warn' : 'status-ok';
              return `
                <tr>
                  <td>
                    <div class="prod-cell">
                      ${imgUrl ? `<img class="prod-thumb" src="${esc(imgUrl)}" alt="" loading="lazy">` : `<div class="prod-thumb-empty">Sin foto</div>`}
                      <div>
                        <div class="prod-title">${esc(p.name)}</div>
                        <div class="prod-sub"><span class="mono">${esc(p.sku)}</span> · ${esc(p.color || 'Sin color')} · ${p.source === 'firestore' ? 'Editado' : 'Base'}</div>
                      </div>
                    </div>
                  </td>
                  <td>${esc(CATEGORIES[p.category] || p.category)}</td>
                  <td class="mono">${esc(sizeKeys.join(' / '))}</td>
                  <td><span class="status-text ${statusCls}">${statusLabel}</span></td>
                  <td class="num">${money(p.price)}</td>
                  <td class="num">
                    <div class="row-actions">
                      <button type="button" class="btn btn-sm" data-edit-sku="${esc(p.sku)}">Editar</button>
                      <button type="button" class="btn btn-ghost btn-sm" data-toggle-sku="${esc(p.sku)}">${p.active ? 'Ocultar' : 'Mostrar'}</button>
                      ${p.source === 'firestore' ? (
                        state.confirmDeleteSku === p.sku ? `
                          <button type="button" class="btn btn-danger btn-sm" data-confirm-del-sku="${esc(p.sku)}">Borrar</button>
                          <button type="button" class="btn btn-sm" data-cancel-del-sku>No</button>
                        ` : `
                          <button type="button" class="btn btn-ghost btn-sm" data-ask-del-sku="${esc(p.sku)}">Eliminar</button>
                        `
                      ) : ''}
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `}
  `;
}

function renderOrdersView() {
  const totalOrders = state.orders.length;
  const totalRev = state.orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + Number(o.total || 0), 0);

  return `
    <header class="page-head">
      <div>
        <h1>Pedidos</h1>
        <p>${numFmt(totalOrders)} pedidos cargados · ${money(totalRev)} en ventas no canceladas.</p>
      </div>
      <div class="page-actions">
        <button class="btn" type="button" id="btn-export-orders">Exportar CSV</button>
        <button class="btn" type="button" id="btn-refresh-orders">Actualizar</button>
      </div>
    </header>

    <div class="toolbar">
      <div class="segmented" role="group" aria-label="Filtrar pedidos por estado">
        ${[
          ['all', 'Todos'],
          ['pending', 'Pendientes'],
          ['confirmed', 'Confirmados'],
          ['shipped', 'Enviados'],
          ['delivered', 'Entregados'],
          ['cancelled', 'Cancelados'],
        ].map(([k, v]) => `
          <button type="button" data-order-filter="${k}" aria-pressed="${state.orderFilter === k}">${v}</button>
        `).join('')}
      </div>
    </div>

    ${state.ordersLoading ? `<p class="meta-line">Cargando pedidos...</p>` : state.orders.length === 0 ? `
      <div class="panel"><div class="empty-state"><strong>Sin pedidos en este estado</strong>Cuando un cliente envíe un pedido desde la bolsa, aparecerá aquí listo para gestionar.</div></div>
    ` : `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Código</th>
              <th>Fecha</th>
              <th>Cliente</th>
              <th>Ciudad</th>
              <th>Estado</th>
              <th class="num">Total</th>
              <th class="num">Acciones</th>
            </tr>
          </thead>
          <tbody>
            ${state.orders.map((o) => {
              const waPhone = cleanWaPhone(o.customerPhone);
              const waLink = waPhone ? `https://wa.me/${waPhone}?text=${encodeURIComponent(`Hola ${o.customerName || ''}, te escribimos de GRAVEDAD por tu pedido ${o.orderCode || ''}.`)}` : '';
              const expanded = state.expandedOrderId === o.id;
              return `
                <tr>
                  <td class="mono">${esc(o.orderCode || o.id)}</td>
                  <td class="mono">${esc(o.day || '')}</td>
                  <td>
                    <div class="prod-title">${esc(o.customerName || '—')}</div>
                    <div class="prod-sub">${esc(o.customerPhone || '')}${o.customerEmail ? ` · ${esc(o.customerEmail)}` : ''}</div>
                  </td>
                  <td>${esc(o.customerCity || '—')}</td>
                  <td>
                    <select class="inline-select" data-order-status="${esc(o.id)}" aria-label="Estado de ${esc(o.orderCode || o.id)}">
                      ${Object.entries(ORDER_STATUS).map(([k, v]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${v.label}</option>`).join('')}
                    </select>
                  </td>
                  <td class="num">${money(o.total || 0)}</td>
                  <td class="num">
                    <div class="row-actions">
                      <button type="button" class="btn btn-sm" data-toggle-order="${esc(o.id)}">${expanded ? 'Ocultar' : 'Detalle'}</button>
                      ${waLink ? `<a class="btn btn-ghost btn-sm" href="${esc(waLink)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
                      ${state.confirmDeleteOrderId === o.id ? `
                        <button type="button" class="btn btn-danger btn-sm" data-confirm-del-order="${esc(o.id)}">Borrar</button>
                        <button type="button" class="btn btn-sm" data-cancel-del-order>No</button>
                      ` : `
                        <button type="button" class="btn btn-ghost btn-sm" data-ask-del-order="${esc(o.id)}">Eliminar</button>
                      `}
                    </div>
                  </td>
                </tr>
                ${expanded ? `
                  <tr class="detail-row">
                    <td colspan="7">
                      <div class="order-detail-grid">
                        <div>
                          <strong>Prendas del pedido</strong>
                          <ul class="order-items-list">
                            ${(Array.isArray(o.items) ? o.items : []).map((it) => `
                              <li>
                                <span>${numFmt(it.qty || 1)} × ${esc(it.item || '')} ${esc(it.name || '')} · ${esc(it.color || '')} · Talle ${esc(it.size || '')} <span class="mono" style="color:var(--text-subtle)">${esc(it.sku || '')}</span></span>
                                <span class="mono">${money((it.qty || 1) * (it.price || 0))}</span>
                              </li>
                            `).join('')}
                          </ul>
                        </div>
                        <div>
                          <strong>Resumen y notas</strong>
                          <p class="meta-line" style="margin:8px 0 4px">Subtotal: <span class="mono">${money(o.subtotal || 0)}</span> · Descuento: <span class="mono">${money(o.discount || 0)}</span> · Total: <span class="mono">${money(o.total || 0)}</span></p>
                          <p style="margin:8px 0 0;color:var(--text-muted)">${esc(o.notes || 'Sin notas adicionales.')}</p>
                        </div>
                      </div>
                    </td>
                  </tr>
                ` : ''}
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      ${state.ordersHasMore ? `<div class="pager"><span class="meta-inline">${numFmt(state.orders.length)} pedidos cargados</span><button type="button" class="btn" id="btn-more-orders">Cargar más</button></div>` : ''}
    `}
  `;
}

function renderMessagesView() {
  return `
    <header class="page-head">
      <div>
        <h1>Mensajes</h1>
        <p>Consultas recibidas y solicitudes enviadas desde el botón de arrepentimiento.</p>
      </div>
      <div class="page-actions">
        <button class="btn" type="button" id="btn-refresh-msgs">Actualizar</button>
      </div>
    </header>

    <div class="toolbar">
      <div class="segmented" role="group" aria-label="Filtrar mensajes">
        ${[
          ['all', 'Todos'],
          ['unread', 'Sin leer'],
          ['read', 'Leídos'],
          ['archived', 'Archivados'],
        ].map(([k, v]) => `
          <button type="button" data-msg-filter="${k}" aria-pressed="${state.msgFilter === k}">${v}</button>
        `).join('')}
      </div>
    </div>

    ${state.messagesLoading ? `<p class="meta-line">Cargando mensajes...</p>` : state.messages.length === 0 ? `
      <div class="panel"><div class="empty-state"><strong>No hay mensajes en esta bandeja</strong>Cuando lleguen nuevas consultas aparecerán aquí.</div></div>
    ` : `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Remitente</th>
              <th>Asunto</th>
              <th>Estado</th>
              <th class="num">Acciones</th>
            </tr>
          </thead>
          <tbody>
            ${state.messages.map((m) => {
              const st = MSG_STATUS[m.status] || { label: m.status, cls: 'status-muted' };
              const expanded = state.expandedMsgId === m.id;
              return `
                <tr>
                  <td class="mono">${esc(m.day || '')}</td>
                  <td>
                    <div class="prod-title">${esc(m.name || '—')}</div>
                    <div class="prod-sub">${esc(m.email || '')}</div>
                  </td>
                  <td>${esc(m.subject || '—')}</td>
                  <td><span class="status-text ${st.cls}">${st.label}</span></td>
                  <td class="num">
                    <div class="row-actions">
                      <button type="button" class="btn btn-sm" data-toggle-msg="${esc(m.id)}">${expanded ? 'Ocultar' : 'Leer'}</button>
                      <select class="inline-select" data-msg-status="${esc(m.id)}" aria-label="Estado del mensaje">
                        ${Object.entries(MSG_STATUS).map(([k, v]) => `<option value="${k}" ${m.status === k ? 'selected' : ''}>${v.label}</option>`).join('')}
                      </select>
                      ${state.confirmDeleteMsgId === m.id ? `
                        <button type="button" class="btn btn-danger btn-sm" data-confirm-del-msg="${esc(m.id)}">Borrar</button>
                        <button type="button" class="btn btn-sm" data-cancel-del-msg>No</button>
                      ` : `
                        <button type="button" class="btn btn-ghost btn-sm" data-ask-del-msg="${esc(m.id)}">Eliminar</button>
                      `}
                    </div>
                  </td>
                </tr>
                ${expanded ? `
                  <tr class="detail-row">
                    <td colspan="5">
                      <p style="margin:0 0 12px;white-space:pre-wrap;color:var(--text)">${esc(m.message || '')}</p>
                      ${m.email ? `<a class="btn btn-sm" href="mailto:${esc(m.email)}?subject=${encodeURIComponent('Re: ' + (m.subject || 'GRAVEDAD'))}">Responder por correo</a>` : ''}
                    </td>
                  </tr>
                ` : ''}
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      ${state.messagesHasMore ? `<div class="pager"><span class="meta-inline">${numFmt(state.messages.length)} mensajes cargados</span><button type="button" class="btn" id="btn-more-msgs">Cargar más</button></div>` : ''}
    `}
  `;
}

function renderEditorDrawer() {
  const ed = state.editor;
  if (!ed) return '';
  const previewSrc = ed.pendingImage ? ed.pendingImage.dataUrl : safePhotoUrl(ed.photo);

  return `
    <div class="drawer-backdrop" id="editor-backdrop">
      <div class="drawer-panel" role="dialog" aria-modal="true" aria-labelledby="editor-title">
        <div class="drawer-head">
          <h2 id="editor-title">${ed.isNew ? 'Nuevo artículo' : 'Editar artículo'}</h2>
          <button type="button" class="btn btn-ghost btn-sm" id="btn-close-editor">Cerrar</button>
        </div>
        <form class="drawer-body" id="product-editor-form">
          ${ed.error ? `<div class="auth-error">${esc(ed.error)}</div>` : ''}

          <div class="photo-editor">
            ${previewSrc ? `<img class="photo-preview" src="${esc(previewSrc)}" alt="Vista previa">` : `<div class="photo-preview-empty">Sin imagen</div>`}
            <div class="photo-controls">
              <div class="field" style="margin-bottom:8px">
                <label for="ed-photo">Imagen (ruta o URL https://)</label>
                <input class="input" id="ed-photo" value="${esc(ed.photo)}" placeholder="/moda/seleccion/white-01.webp o https://...">
              </div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <label class="btn btn-sm" for="ed-file-upload" style="cursor:pointer;margin:0">Subir foto</label>
                <input id="ed-file-upload" type="file" accept="image/jpeg,image/png,image/webp" hidden>
                ${ed.pendingImage ? `<button type="button" class="btn btn-ghost btn-sm" id="btn-clear-upload">Quitar foto subida</button>` : ''}
                <span class="field-hint">${ed.pendingImage ? 'Foto comprimida lista para guardar' : 'Se comprime automáticamente'}</span>
              </div>
            </div>
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label for="ed-sku">SKU (identificador único)</label>
              <input class="input mono" id="ed-sku" required maxlength="40" value="${esc(ed.sku)}" placeholder="GRV-NOV-REM-NEG-01" ${ed.isNew ? '' : 'readonly'}>
            </div>
            <div class="field">
              <label for="ed-category">Categoría</label>
              <select class="select" id="ed-category">
                ${Object.entries(CATEGORIES).map(([k, v]) => `<option value="${k}" ${ed.category === k ? 'selected' : ''}>${v} (${k})</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="field">
            <label for="ed-name">Nombre del artículo</label>
            <input class="input" id="ed-name" required maxlength="120" value="${esc(ed.name)}" placeholder="Remera oversize negro">
          </div>

          <div class="form-grid-3">
            <div class="field">
              <label for="ed-item">Tipo de prenda</label>
              <input class="input" id="ed-item" required maxlength="80" value="${esc(ed.item)}" placeholder="Remera">
            </div>
            <div class="field">
              <label for="ed-color">Color</label>
              <input class="input" id="ed-color" required maxlength="60" value="${esc(ed.color)}" placeholder="Negro">
            </div>
            <div class="field">
              <label for="ed-price">Precio (ARS)</label>
              <input class="input mono" id="ed-price" type="number" min="0" max="100000000" step="1" required value="${esc(ed.price)}">
            </div>
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label for="ed-collection">Colección</label>
              <input class="input" id="ed-collection" maxlength="80" value="${esc(ed.collection)}" placeholder="Selección nueva">
            </div>
            <div class="field">
              <label for="ed-sort">Orden de aparición</label>
              <input class="input mono" id="ed-sort" type="number" min="0" max="10000" step="1" value="${esc(ed.sortOrder)}">
            </div>
          </div>

          <div class="field">
            <label for="ed-story">Descripción</label>
            <textarea class="textarea" id="ed-story" maxlength="600" placeholder="Material, calce, detalles de confección...">${esc(ed.story)}</textarea>
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label for="ed-kits">Kits / etiqueta breve (opcional)</label>
              <input class="input" id="ed-kits" maxlength="120" value="${esc(ed.kits)}" placeholder="Street Rock">
            </div>
            <div class="field">
              <label for="ed-note">Nota de disponibilidad (opcional)</label>
              <input class="input" id="ed-note" maxlength="160" value="${esc(ed.availabilityNote)}" placeholder="Disponibilidad a consultar">
            </div>
          </div>

          <div class="check-row">
            <label class="check-label"><input type="checkbox" id="ed-active" ${ed.active ? 'checked' : ''}>Publicado en la tienda</label>
            <label class="check-label"><input type="checkbox" id="ed-hold" ${ed.hold ? 'checked' : ''}>Solo consulta (sin carrito directo)</label>
            <label class="check-label"><input type="checkbox" id="ed-season-ver" ${ed.seasons.includes('VER') ? 'checked' : ''}>Verano</label>
            <label class="check-label"><input type="checkbox" id="ed-season-pla" ${ed.seasons.includes('PLA') ? 'checked' : ''}>Playa</label>
          </div>

          <div class="field">
            <label>Talles y stock (máx. 10 talles)</label>
            <div class="sizes-editor">
              ${ed.sizes.map((s, idx) => `
                <div class="size-row">
                  <input class="input mono" data-size-code="${idx}" value="${esc(s.code)}" maxlength="12" aria-label="Código de talle">
                  <input class="input mono" data-size-qty="${idx}" type="number" min="0" max="9999" value="${s.qty === null || s.qty === '' ? '' : esc(s.qty)}" placeholder="Sin límite fijo (opcional)">
                  <button type="button" class="btn btn-ghost btn-sm" data-remove-size="${idx}" ${ed.sizes.length <= 1 ? 'disabled' : ''}>Quitar</button>
                </div>
              `).join('')}
            </div>
            <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
              <select class="select" id="ed-add-size-select" style="width:160px;min-height:36px">
                <option value="">Agregar talle...</option>
                ${PRESET_SIZES.filter((c) => !ed.sizes.some((s) => s.code === c)).map((c) => `<option value="${c}">${c}</option>`).join('')}
              </select>
              <input class="input mono" id="ed-custom-size" style="width:140px;min-height:36px" placeholder="Otro talle" value="${esc(state.customSizeInput)}">
              <button type="button" class="btn btn-sm" id="btn-add-custom-size">Sumar</button>
            </div>
          </div>
        </form>
        <div class="drawer-foot">
          <button type="button" class="btn" id="btn-cancel-editor">Cancelar</button>
          <button type="submit" form="product-editor-form" class="btn btn-primary" ${ed.saving ? 'disabled' : ''}>${ed.saving ? 'Guardando...' : 'Guardar cambios'}</button>
        </div>
      </div>
    </div>
  `;
}

function render() {
  if (!state.authReady || !state.user || !state.user.emailVerified || !state.isAdmin) {
    appRoot.className = '';
    appRoot.innerHTML = renderAuthGate();
    bindAuthEvents();
    return;
  }

  let viewHtml = '';
  if (state.route === 'resumen') viewHtml = renderOverviewView();
  else if (state.route === 'estadisticas') viewHtml = renderStatsView();
  else if (state.route === 'articulos') viewHtml = renderProductsView();
  else if (state.route === 'pedidos') viewHtml = renderOrdersView();
  else if (state.route === 'mensajes') viewHtml = renderMessagesView();

  const errLabels = {
    analytics: 'Estadísticas',
    orders: 'Pedidos',
    messages: 'Mensajes',
    products: 'Catálogo en la nube',
  };
  const errEntries = Object.entries(state.dataErrors);
  const errorBanner = errEntries.length
    ? `<div class="auth-error" style="margin-bottom:20px"><strong>No se pudieron leer algunos datos:</strong><br>${errEntries.map(([k, msg]) => `${esc(errLabels[k] || k)}: ${esc(msg)}`).join('<br>')}</div>`
    : '';

  appRoot.className = '';
  appRoot.innerHTML = `
    <div class="mobile-bar">
      <div class="brand-mark">GRAVEDAD<span class="brand-dot">.</span></div>
      <button type="button" class="btn btn-sm" id="btn-open-sidebar">Menú</button>
    </div>
    <div class="shell">
      ${renderSidebar()}
      <main class="main">
        ${errorBanner}
        ${viewHtml}
      </main>
    </div>
    ${renderEditorDrawer()}
  `;

  bindAppEvents();
  bindChartTooltip();
}

// ---------- Actions ----------

function openNewProductEditor() {
  state.customSizeInput = '';
  state.editor = {
    isNew: true,
    sku: `GRV-NOV-REM-NEG-${String(Math.floor(100 + Math.random() * 899))}`,
    item: 'Remera',
    category: 'REM',
    name: '',
    color: 'Negro',
    price: 25000,
    collection: 'Selección nueva',
    kits: '',
    seasons: [],
    hold: false,
    availabilityNote: '',
    story: '',
    photo: '',
    lookCode: '',
    active: true,
    sortOrder: 500,
    sizes: [
      { code: 'S', qty: 5 },
      { code: 'M', qty: 5 },
      { code: 'L', qty: 5 },
      { code: 'XL', qty: 5 },
    ],
    pendingImage: null,
    saving: false,
    error: '',
  };
  render();
}

function openEditProductEditor(sku) {
  const p = getMergedCatalog().find((x) => x.sku === sku);
  if (!p) return;
  state.customSizeInput = '';
  const sizeEntries = Object.entries(p.sizes || { TU: null }).map(([code, qty]) => ({
    code,
    qty: qty === null || qty === undefined ? '' : Number(qty),
  }));
  state.editor = {
    isNew: false,
    sku: p.sku,
    item: p.item,
    category: p.category,
    name: p.name,
    color: p.color,
    price: p.price,
    collection: p.collection || 'Selección nueva',
    kits: p.kits || '',
    seasons: Array.isArray(p.seasons) ? [...p.seasons] : [],
    hold: Boolean(p.hold),
    availabilityNote: p.availabilityNote || '',
    story: p.story || '',
    photo: p.photo || '',
    lookCode: p.lookCode || '',
    active: p.active !== false,
    sortOrder: p.sortOrder || 100,
    sizes: sizeEntries.length ? sizeEntries : [{ code: 'TU', qty: '' }],
    pendingImage: null,
    saving: false,
    error: '',
  };
  render();
}

async function saveEditorProduct() {
  const ed = state.editor;
  if (!ed || ed.saving) return;

  const sku = String(ed.sku || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (sku.length < 3 || sku.length > 40) {
    ed.error = 'El SKU debe tener entre 3 y 40 caracteres (letras mayúsculas, números o guiones).';
    render();
    return;
  }
  const name = String(ed.name || '').trim().slice(0, 120);
  const item = String(ed.item || '').trim().slice(0, 80);
  const color = String(ed.color || '').trim().slice(0, 60);
  const price = Math.max(0, Math.min(100000000, Math.round(Number(ed.price) || 0)));
  if (!name || !item || !color) {
    ed.error = 'Completá nombre, tipo de prenda y color.';
    render();
    return;
  }

  const sizesMap = {};
  for (const s of ed.sizes) {
    const code = String(s.code || '').trim().slice(0, 12);
    if (!code) continue;
    if (s.qty === '' || s.qty === null || s.qty === undefined) {
      sizesMap[code] = null;
    } else {
      sizesMap[code] = Math.max(0, Math.min(9999, Math.round(Number(s.qty) || 0)));
    }
  }
  const sizeKeys = Object.keys(sizesMap);
  if (sizeKeys.length === 0 || sizeKeys.length > 10) {
    ed.error = 'Indicá entre 1 y 10 talles válidos.';
    render();
    return;
  }

  const photoInput = String(ed.photo || '').trim().slice(0, 500);
  if (!ed.pendingImage && photoInput && !/^(\/assets\/|\/moda\/|https:\/\/|fs:[a-zA-Z0-9_-]+)/.test(photoInput)) {
    ed.error = 'La imagen debe empezar con /moda/, /assets/ o https://';
    render();
    return;
  }

  ed.saving = true;
  ed.error = '';
  render();

  try {
    const batch = writeBatch(db);
    let finalPhoto = photoInput;

    if (ed.pendingImage) {
      const imgRef = doc(db, 'modaImages', sku);
      batch.set(imgRef, {
        dataUrl: ed.pendingImage.dataUrl,
        contentType: ed.pendingImage.contentType,
        updatedBy: state.user.uid,
        updatedAt: serverTimestamp(),
      });
      finalPhoto = `fs:${sku}`;
    }

    const payload = {
      sku,
      item,
      category: Object.prototype.hasOwnProperty.call(CATEGORIES, ed.category) ? ed.category : 'OTR',
      name,
      color,
      price,
      sizes: sizesMap,
      photo: finalPhoto,
      lookCode: String(ed.lookCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8),
      story: String(ed.story || '').trim().slice(0, 600),
      collection: String(ed.collection || '').trim().slice(0, 80),
      kits: String(ed.kits || '').trim().slice(0, 120),
      seasons: Array.isArray(ed.seasons) ? ed.seasons.filter((s) => ['VER', 'PLA'].includes(s)).slice(0, 5) : [],
      hold: Boolean(ed.hold),
      availabilityNote: String(ed.availabilityNote || '').trim().slice(0, 160),
      active: Boolean(ed.active),
      sortOrder: Math.max(0, Math.min(10000, Math.round(Number(ed.sortOrder) || 0))),
      updatedBy: state.user.uid,
      updatedAt: serverTimestamp(),
    };

    batch.set(doc(db, 'modaProducts', sku), payload);
    await batch.commit();

    if (ed.pendingImage) {
      state.imageCache.set(sku, ed.pendingImage.dataUrl);
    }
    state.fsProducts[sku] = { id: sku, ...payload };
    clearStorefrontCatalogCache();
    state.editor = null;
    toast(`Artículo "${name}" guardado y publicado.`, 'ok');
    render();
  } catch (err) {
    ed.saving = false;
    ed.error = formatFirestoreError(err);
    render();
  }
}

async function toggleProductVisibility(sku) {
  const p = getMergedCatalog().find((x) => x.sku === sku);
  if (!p) return;
  const nextActive = !p.active;
  try {
    if (p.source === 'firestore') {
      await updateDoc(doc(db, 'modaProducts', sku), {
        active: nextActive,
        updatedBy: state.user.uid,
        updatedAt: serverTimestamp(),
      });
      state.fsProducts[sku].active = nextActive;
    } else {
      const payload = {
        sku: p.sku,
        item: p.item,
        category: p.category,
        name: p.name,
        color: p.color,
        price: Math.max(0, Math.round(Number(p.price) || 0)),
        sizes: p.sizes,
        photo: p.photo || '',
        lookCode: '',
        story: String(p.story || '').slice(0, 600),
        collection: String(p.collection || '').slice(0, 80),
        kits: String(p.kits || '').slice(0, 120),
        seasons: Array.isArray(p.seasons) ? p.seasons.slice(0, 5) : [],
        hold: Boolean(p.hold),
        availabilityNote: String(p.availabilityNote || '').slice(0, 160),
        active: nextActive,
        sortOrder: Math.max(0, Math.min(10000, Math.round(Number(p.sortOrder) || 0))),
        updatedBy: state.user.uid,
        updatedAt: serverTimestamp(),
      };
      const batch = writeBatch(db);
      batch.set(doc(db, 'modaProducts', sku), payload);
      await batch.commit();
      state.fsProducts[sku] = { id: sku, ...payload };
    }
    clearStorefrontCatalogCache();
    toast(nextActive ? 'Artículo visible en la tienda.' : 'Artículo ocultado de la tienda.', 'ok');
    render();
  } catch (err) {
    toast(`No se pudo actualizar: ${formatFirestoreError(err)}`, 'error');
  }
}

async function deleteProduct(sku) {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'modaProducts', sku));
    if (String(state.fsProducts[sku]?.photo || '').startsWith('fs:')) {
      batch.delete(doc(db, 'modaImages', sku));
    }
    await batch.commit();
    delete state.fsProducts[sku];
    state.imageCache.delete(sku);
    state.confirmDeleteSku = null;
    clearStorefrontCatalogCache();
    toast('Artículo eliminado de la base de datos.', 'ok');
    render();
  } catch (err) {
    toast(`No se pudo eliminar: ${formatFirestoreError(err)}`, 'error');
  }
}

async function bulkImportBaseCatalog() {
  if (state.bulkImporting) return;
  const toImport = getMergedCatalog().filter((p) => p.source === 'base');
  if (!toImport.length) return;
  state.bulkImporting = true;
  render();
  try {
    const chunkSize = 200;
    for (let i = 0; i < toImport.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const p of toImport.slice(i, i + chunkSize)) {
        const payload = {
          sku: p.sku,
          item: String(p.item || 'Prenda').slice(0, 80),
          category: Object.prototype.hasOwnProperty.call(CATEGORIES, p.category) ? p.category : 'OTR',
          name: String(p.name || p.sku).slice(0, 120),
          color: String(p.color || 'Sin color').slice(0, 60),
          price: Math.max(0, Math.round(Number(p.price) || 0)),
          sizes: Object.keys(p.sizes || {}).length ? p.sizes : { TU: null },
          photo: String(p.photo || '').slice(0, 500),
          lookCode: '',
          story: String(p.story || '').slice(0, 600),
          collection: String(p.collection || '').slice(0, 80),
          kits: String(p.kits || '').slice(0, 120),
          seasons: Array.isArray(p.seasons) ? p.seasons.slice(0, 5) : [],
          hold: Boolean(p.hold),
          availabilityNote: String(p.availabilityNote || '').slice(0, 160),
          active: true,
          sortOrder: Math.max(0, Math.min(10000, Math.round(Number(p.sortOrder) || 0))),
          updatedBy: state.user.uid,
          updatedAt: serverTimestamp(),
        };
        batch.set(doc(db, 'modaProducts', p.sku), payload);
        state.fsProducts[p.sku] = { id: p.sku, ...payload };
      }
      await batch.commit();
    }
    clearStorefrontCatalogCache();
    toast(`${toImport.length} artículos sincronizados en Firestore.`, 'ok');
  } catch (err) {
    toast(`Error al importar catálogo: ${formatFirestoreError(err)}`, 'error');
  } finally {
    state.bulkImporting = false;
    render();
  }
}

async function updateOrderStatus(orderId, status) {
  if (!ORDER_STATUS[status]) return;
  try {
    await updateDoc(doc(db, 'modaOrders', orderId), { status });
    const row = state.orders.find((o) => o.id === orderId);
    if (row) {
      const wasPending = row.status === 'pending';
      row.status = status;
      if (wasPending && status !== 'pending') state.pendingOrderCount = Math.max(0, state.pendingOrderCount - 1);
      if (!wasPending && status === 'pending') state.pendingOrderCount += 1;
    }
    toast(`Pedido actualizado a ${ORDER_STATUS[status].label}.`, 'ok');
    render();
  } catch (err) {
    toast(`No se pudo cambiar el estado: ${formatFirestoreError(err)}`, 'error');
  }
}

async function deleteOrder(orderId) {
  try {
    await deleteDoc(doc(db, 'modaOrders', orderId));
    const removed = state.orders.find((o) => o.id === orderId);
    if (removed?.status === 'pending') state.pendingOrderCount = Math.max(0, state.pendingOrderCount - 1);
    state.orders = state.orders.filter((o) => o.id !== orderId);
    state.confirmDeleteOrderId = null;
    toast('Pedido eliminado.', 'ok');
    render();
  } catch (err) {
    toast(`No se pudo eliminar: ${formatFirestoreError(err)}`, 'error');
  }
}

async function updateMessageStatus(msgId, status) {
  if (!MSG_STATUS[status]) return;
  try {
    await updateDoc(doc(db, 'contactMessages', msgId), { status });
    const row = state.messages.find((m) => m.id === msgId);
    if (row) {
      const wasUnread = row.status === 'unread';
      row.status = status;
      if (wasUnread && status !== 'unread') state.unreadMsgCount = Math.max(0, state.unreadMsgCount - 1);
      if (!wasUnread && status === 'unread') state.unreadMsgCount += 1;
    }
    toast(`Mensaje marcado como ${MSG_STATUS[status].label.toLowerCase()}.`, 'ok');
    render();
  } catch (err) {
    toast(`No se pudo actualizar: ${formatFirestoreError(err)}`, 'error');
  }
}

async function deleteMessage(msgId) {
  try {
    await deleteDoc(doc(db, 'contactMessages', msgId));
    const removed = state.messages.find((m) => m.id === msgId);
    if (removed?.status === 'unread') state.unreadMsgCount = Math.max(0, state.unreadMsgCount - 1);
    state.messages = state.messages.filter((m) => m.id !== msgId);
    state.confirmDeleteMsgId = null;
    toast('Mensaje eliminado.', 'ok');
    render();
  } catch (err) {
    toast(`No se pudo eliminar: ${formatFirestoreError(err)}`, 'error');
  }
}

async function deleteAnalyticsEvent(eventId) {
  try {
    await deleteDoc(doc(db, 'analyticsEvents', eventId));
    state.analyticsRows = state.analyticsRows.filter((e) => e.id !== eventId);
    state.confirmDeleteEventId = null;
    toast('Evento eliminado.', 'ok');
    render();
  } catch (err) {
    toast(`No se pudo eliminar: ${formatFirestoreError(err)}`, 'error');
  }
}

function navigate(route) {
  state.route = route;
  state.sidebarOpen = false;
  history.replaceState(null, '', `#${route}`);
  ensureRouteData(route);
  render();
}

// ---------- Event Binding ----------

function bindAuthEvents() {
  const gBtn = document.getElementById('btn-google-login');
  if (gBtn) {
    gBtn.onclick = async () => {
      state.authError = '';
      state.authInfo = '';
      state.authBusy = true;
      const promise = signInWithPopup(auth, googleProvider);
      render();
      try {
        await promise;
      } catch (err) {
        state.authError = formatFirestoreError(err);
      } finally {
        state.authBusy = false;
        render();
      }
    };
  }

  const emailForm = document.getElementById('email-login-form');
  if (emailForm) {
    emailForm.onsubmit = async (e) => {
      e.preventDefault();
      const email = (document.getElementById('login-email')?.value || '').trim();
      const pass = document.getElementById('login-pass')?.value || '';
      state.loginEmail = email;
      state.authError = '';
      state.authInfo = '';
      state.authBusy = true;
      render();
      try {
        await signInWithEmailAndPassword(auth, email, pass);
      } catch (err) {
        state.authError = formatFirestoreError(err);
      } finally {
        state.authBusy = false;
        render();
      }
    };
  }

  const resetBtn = document.getElementById('btn-reset-pass');
  if (resetBtn) {
    resetBtn.onclick = async () => {
      const email = (document.getElementById('login-email')?.value || state.loginEmail || '').trim();
      if (!email) {
        state.authError = 'Escribí tu correo arriba y volvé a tocar "Olvidé mi contraseña".';
        render();
        return;
      }
      try {
        await sendPasswordResetEmail(auth, email);
        state.authError = '';
        state.authInfo = 'Te enviamos un enlace para restablecer tu contraseña.';
      } catch (err) {
        state.authError = formatFirestoreError(err);
      }
      render();
    };
  }

  const resendBtn = document.getElementById('btn-resend-verify');
  if (resendBtn) {
    resendBtn.onclick = async () => {
      if (!auth.currentUser) return;
      state.authBusy = true;
      render();
      try {
        await sendEmailVerification(auth.currentUser);
        state.authInfo = 'Correo de verificación reenviado.';
        state.authError = '';
      } catch (err) {
        state.authError = formatFirestoreError(err);
      } finally {
        state.authBusy = false;
        render();
      }
    };
  }

  const reloadBtn = document.getElementById('btn-reload-user');
  if (reloadBtn) {
    reloadBtn.onclick = async () => {
      if (!auth.currentUser) return;
      state.authBusy = true;
      render();
      try {
        await reload(auth.currentUser);
        state.user = auth.currentUser;
        state.isAdmin = await checkIsAdmin(state.user);
        if (!state.user.emailVerified) {
          state.authInfo = 'Todavía no figura como verificado. Revisá tu bandeja de entrada.';
        } else if (state.isAdmin) {
          await ensureRouteData(state.route);
        }
      } catch (err) {
        state.authError = formatFirestoreError(err);
      } finally {
        state.authBusy = false;
        render();
      }
    };
  }

  const outBtn = document.getElementById('btn-logout');
  if (outBtn) {
    outBtn.onclick = async () => {
      await signOut(auth);
      state.authError = '';
      state.authInfo = '';
    };
  }
}

function bindAppEvents() {
  appRoot.querySelectorAll('[data-nav]').forEach((el) => {
    el.onclick = (e) => {
      e.preventDefault();
      navigate(el.getAttribute('data-nav'));
    };
  });

  appRoot.querySelectorAll('[data-days]').forEach((el) => {
    el.onclick = () => {
      const next = Number(el.getAttribute('data-days'));
      if (next && next !== state.days) {
        state.days = next;
        loadAnalytics(true);
      }
    };
  });

  const openSide = document.getElementById('btn-open-sidebar');
  if (openSide) openSide.onclick = () => { state.sidebarOpen = true; render(); };
  const closeSide = document.getElementById('btn-close-sidebar');
  if (closeSide) closeSide.onclick = () => { state.sidebarOpen = false; render(); };
  const backdrop = document.getElementById('sidebar-backdrop');
  if (backdrop) backdrop.onclick = () => { state.sidebarOpen = false; render(); };

  const outBtn = document.getElementById('btn-logout');
  if (outBtn) outBtn.onclick = () => signOut(auth);

  // Overview / refresh buttons
  const refOv = document.getElementById('btn-refresh-overview');
  if (refOv) refOv.onclick = () => { state.ordersLoaded = false; state.productsLoaded = false; state.analyticsLoadedDays = 0; ensureRouteData('resumen'); };
  const refSt = document.getElementById('btn-refresh-stats');
  if (refSt) refSt.onclick = () => loadAnalytics(true);
  const refOr = document.getElementById('btn-refresh-orders');
  if (refOr) refOr.onclick = () => loadOrders(true);
  const refMs = document.getElementById('btn-refresh-msgs');
  if (refMs) refMs.onclick = () => loadMessages(true);

  const moreAn = document.getElementById('btn-more-analytics');
  if (moreAn) moreAn.onclick = () => loadAnalytics(false);
  const moreOr = document.getElementById('btn-more-orders');
  if (moreOr) moreOr.onclick = () => loadOrders(false);
  const moreMs = document.getElementById('btn-more-msgs');
  if (moreMs) moreMs.onclick = () => loadMessages(false);

  // Stats filters & CSV
  const secFilter = document.getElementById('stats-section-filter');
  if (secFilter) secFilter.onchange = () => { state.analyticsSectionFilter = secFilter.value; render(); };
  const typeFilter = document.getElementById('stats-type-filter');
  if (typeFilter) typeFilter.onchange = () => { state.analyticsTypeFilter = typeFilter.value; render(); };
  const expStats = document.getElementById('btn-export-stats');
  if (expStats) {
    expStats.onclick = () => {
      downloadCsv(
        `gravedad-visitas-${todayKey()}.csv`,
        ['Fecha', 'Evento', 'Seccion', 'Detalle', 'Sesion'],
        state.analyticsRows.map((e) => [e.day, e.eventType, e.section, e.label, e.sessionId])
      );
    };
  }
  appRoot.querySelectorAll('[data-ask-del-event]').forEach((b) => { b.onclick = () => { state.confirmDeleteEventId = b.getAttribute('data-ask-del-event'); render(); }; });
  appRoot.querySelectorAll('[data-cancel-del-event]').forEach((b) => { b.onclick = () => { state.confirmDeleteEventId = null; render(); }; });
  appRoot.querySelectorAll('[data-confirm-del-event]').forEach((b) => { b.onclick = () => deleteAnalyticsEvent(b.getAttribute('data-confirm-del-event')); });

  // Products
  const newProd = document.getElementById('btn-new-product');
  if (newProd) newProd.onclick = openNewProductEditor;
  const impBtn = document.getElementById('btn-import-base');
  if (impBtn) impBtn.onclick = bulkImportBaseCatalog;
  appRoot.querySelectorAll('[data-prod-filter]').forEach((b) => { b.onclick = () => { state.prodFilter = b.getAttribute('data-prod-filter'); render(); }; });
  const catSel = document.getElementById('prod-cat-filter');
  if (catSel) catSel.onchange = () => { state.prodCategory = catSel.value; render(); };
  const prodSearch = document.getElementById('prod-search');
  if (prodSearch) {
    prodSearch.oninput = () => {
      const pos = prodSearch.selectionStart;
      state.prodSearch = prodSearch.value;
      render();
      const next = document.getElementById('prod-search');
      if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch {} }
    };
  }
  appRoot.querySelectorAll('[data-edit-sku]').forEach((b) => { b.onclick = () => openEditProductEditor(b.getAttribute('data-edit-sku')); });
  appRoot.querySelectorAll('[data-toggle-sku]').forEach((b) => { b.onclick = () => toggleProductVisibility(b.getAttribute('data-toggle-sku')); });
  appRoot.querySelectorAll('[data-ask-del-sku]').forEach((b) => { b.onclick = () => { state.confirmDeleteSku = b.getAttribute('data-ask-del-sku'); render(); }; });
  appRoot.querySelectorAll('[data-cancel-del-sku]').forEach((b) => { b.onclick = () => { state.confirmDeleteSku = null; render(); }; });
  appRoot.querySelectorAll('[data-confirm-del-sku]').forEach((b) => { b.onclick = () => deleteProduct(b.getAttribute('data-confirm-del-sku')); });

  // Orders
  appRoot.querySelectorAll('[data-order-filter]').forEach((b) => { b.onclick = () => { state.orderFilter = b.getAttribute('data-order-filter'); loadOrders(true); }; });
  appRoot.querySelectorAll('[data-order-status]').forEach((s) => { s.onchange = () => updateOrderStatus(s.getAttribute('data-order-status'), s.value); });
  appRoot.querySelectorAll('[data-toggle-order]').forEach((b) => { b.onclick = () => { const id = b.getAttribute('data-toggle-order'); state.expandedOrderId = state.expandedOrderId === id ? null : id; render(); }; });
  appRoot.querySelectorAll('[data-ask-del-order]').forEach((b) => { b.onclick = () => { state.confirmDeleteOrderId = b.getAttribute('data-ask-del-order'); render(); }; });
  appRoot.querySelectorAll('[data-cancel-del-order]').forEach((b) => { b.onclick = () => { state.confirmDeleteOrderId = null; render(); }; });
  appRoot.querySelectorAll('[data-confirm-del-order]').forEach((b) => { b.onclick = () => deleteOrder(b.getAttribute('data-confirm-del-order')); });
  const expOrders = document.getElementById('btn-export-orders');
  if (expOrders) {
    expOrders.onclick = () => {
      downloadCsv(
        `gravedad-pedidos-${todayKey()}.csv`,
        ['Codigo', 'Fecha', 'Cliente', 'Telefono', 'Email', 'Ciudad', 'Estado', 'Prendas', 'Subtotal', 'Descuento', 'Total', 'Notas'],
        state.orders.map((o) => [o.orderCode, o.day, o.customerName, o.customerPhone, o.customerEmail, o.customerCity, o.status, o.itemCount, o.subtotal, o.discount, o.total, o.notes])
      );
    };
  }

  // Messages
  appRoot.querySelectorAll('[data-msg-filter]').forEach((b) => { b.onclick = () => { state.msgFilter = b.getAttribute('data-msg-filter'); loadMessages(true); }; });
  appRoot.querySelectorAll('[data-msg-status]').forEach((s) => { s.onchange = () => updateMessageStatus(s.getAttribute('data-msg-status'), s.value); });
  appRoot.querySelectorAll('[data-toggle-msg]').forEach((b) => {
    b.onclick = () => {
      const id = b.getAttribute('data-toggle-msg');
      state.expandedMsgId = state.expandedMsgId === id ? null : id;
      const row = state.messages.find((m) => m.id === id);
      if (state.expandedMsgId === id && row?.status === 'unread') {
        updateMessageStatus(id, 'read');
      } else {
        render();
      }
    };
  });
  appRoot.querySelectorAll('[data-ask-del-msg]').forEach((b) => { b.onclick = () => { state.confirmDeleteMsgId = b.getAttribute('data-ask-del-msg'); render(); }; });
  appRoot.querySelectorAll('[data-cancel-del-msg]').forEach((b) => { b.onclick = () => { state.confirmDeleteMsgId = null; render(); }; });
  appRoot.querySelectorAll('[data-confirm-del-msg]').forEach((b) => { b.onclick = () => deleteMessage(b.getAttribute('data-confirm-del-msg')); });

  // Editor Drawer events
  if (state.editor) bindEditorEvents();
}

function bindEditorEvents() {
  const ed = state.editor;
  const close = () => { state.editor = null; render(); };
  document.getElementById('btn-close-editor')?.addEventListener('click', close);
  document.getElementById('btn-cancel-editor')?.addEventListener('click', close);
  document.getElementById('editor-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'editor-backdrop') close();
  });

  const syncInput = (id, key, transform) => {
    const node = document.getElementById(id);
    if (!node) return;
    node.oninput = () => {
      ed[key] = transform ? transform(node.value) : node.value;
    };
  };
  syncInput('ed-sku', 'sku', (v) => v.toUpperCase());
  syncInput('ed-name', 'name');
  syncInput('ed-item', 'item');
  syncInput('ed-color', 'color');
  syncInput('ed-price', 'price');
  syncInput('ed-collection', 'collection');
  syncInput('ed-sort', 'sortOrder');
  syncInput('ed-story', 'story');
  syncInput('ed-kits', 'kits');
  syncInput('ed-note', 'availabilityNote');

  const photoEl = document.getElementById('ed-photo');
  if (photoEl) {
    photoEl.oninput = () => {
      ed.photo = photoEl.value;
    };
    photoEl.onchange = () => render();
  }

  const catEl = document.getElementById('ed-category');
  if (catEl) catEl.onchange = () => { ed.category = catEl.value; };
  const actEl = document.getElementById('ed-active');
  if (actEl) actEl.onchange = () => { ed.active = actEl.checked; };
  const holdEl = document.getElementById('ed-hold');
  if (holdEl) holdEl.onchange = () => { ed.hold = holdEl.checked; };
  const verEl = document.getElementById('ed-season-ver');
  if (verEl) {
    verEl.onchange = () => {
      const s = new Set(ed.seasons);
      if (verEl.checked) s.add('VER'); else s.delete('VER');
      ed.seasons = Array.from(s);
    };
  }
  const plaEl = document.getElementById('ed-season-pla');
  if (plaEl) {
    plaEl.onchange = () => {
      const s = new Set(ed.seasons);
      if (plaEl.checked) s.add('PLA'); else s.delete('PLA');
      ed.seasons = Array.from(s);
    };
  }

  const fileInput = document.getElementById('ed-file-upload');
  if (fileInput) {
    fileInput.onchange = async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        ed.pendingImage = await compressImageFile(file);
        ed.error = '';
      } catch (err) {
        ed.error = err?.message || 'No se pudo procesar la foto.';
      }
      render();
    };
  }

  const clearUpload = document.getElementById('btn-clear-upload');
  if (clearUpload) clearUpload.onclick = () => { ed.pendingImage = null; render(); };

  appRoot.querySelectorAll('[data-size-code]').forEach((input) => {
    input.oninput = () => {
      const idx = Number(input.getAttribute('data-size-code'));
      if (ed.sizes[idx]) ed.sizes[idx].code = input.value;
    };
  });
  appRoot.querySelectorAll('[data-size-qty]').forEach((input) => {
    input.oninput = () => {
      const idx = Number(input.getAttribute('data-size-qty'));
      if (ed.sizes[idx]) ed.sizes[idx].qty = input.value;
    };
  });
  appRoot.querySelectorAll('[data-remove-size]').forEach((btn) => {
    btn.onclick = () => {
      const idx = Number(btn.getAttribute('data-remove-size'));
      if (ed.sizes.length > 1) {
        ed.sizes.splice(idx, 1);
        render();
      }
    };
  });

  const addSizeSel = document.getElementById('ed-add-size-select');
  if (addSizeSel) {
    addSizeSel.onchange = () => {
      const code = addSizeSel.value;
      if (code && ed.sizes.length < 10 && !ed.sizes.some((s) => s.code === code)) {
        ed.sizes.push({ code, qty: 5 });
        render();
      }
    };
  }

  const customInput = document.getElementById('ed-custom-size');
  if (customInput) customInput.oninput = () => { state.customSizeInput = customInput.value; };
  const addCustomBtn = document.getElementById('btn-add-custom-size');
  if (addCustomBtn) {
    addCustomBtn.onclick = () => {
      const code = state.customSizeInput.trim().toUpperCase().slice(0, 12);
      if (code && ed.sizes.length < 10 && !ed.sizes.some((s) => s.code === code)) {
        ed.sizes.push({ code, qty: 5 });
        state.customSizeInput = '';
        render();
      }
    };
  }

  const form = document.getElementById('product-editor-form');
  if (form) {
    form.onsubmit = (e) => {
      e.preventDefault();
      saveEditorProduct();
    };
  }
}

function bindChartTooltip() {
  const wrap = document.getElementById('visits-chart-wrap');
  const tip = document.getElementById('chart-tooltip');
  if (!wrap || !tip) return;
  const cols = wrap.querySelectorAll('.chart-col');
  cols.forEach((col) => {
    col.addEventListener('mouseenter', () => {
      const day = col.getAttribute('data-day');
      const visits = col.getAttribute('data-visits');
      const opens = col.getAttribute('data-opens');
      const orders = col.getAttribute('data-orders');
      const wa = col.getAttribute('data-wa');
      const cx = Number(col.getAttribute('data-cx') || 0);
      tip.textContent = `${shortDay(day)} · ${visits} visitas · ${opens} vistas · ${orders} pedidos · ${wa} WA`;
      tip.style.left = `${Math.max(10, Math.min(90, (cx / 960) * 100))}%`;
      tip.style.top = '14px';
      tip.hidden = false;
    });
    col.addEventListener('mouseleave', () => {
      tip.hidden = true;
    });
  });
}

// ---------- Bootstrap ----------

async function boot() {
  try {
    const cfg = await fetchFirebaseConfig();
    const app = getApps().length ? getApp() : initializeApp(cfg);
    auth = getAuth(app);
    db = getFirestore(app, cfg.firestoreDatabaseId);
    googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });

    onAuthStateChanged(auth, async (user) => {
      state.user = user;
      state.authReady = true;
      state.dataErrors = {};
      if (!user) {
        state.isAdmin = false;
        render();
        return;
      }
      try {
        await user.getIdToken(true);
      } catch {
        // continue with existing token
      }
      state.isAdmin = await checkIsAdmin(user);
      if (state.isAdmin) {
        await ensureRouteData(state.route);
      }
      render();
    });
  } catch (err) {
    state.authReady = true;
    state.authError = formatFirestoreError(err);
    render();
  }
}

window.addEventListener('hashchange', () => {
  const next = initialRoute();
  if (next !== state.route && state.isAdmin) {
    state.route = next;
    ensureRouteData(next);
    render();
  }
});

boot();
