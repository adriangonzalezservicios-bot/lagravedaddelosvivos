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
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  writeBatch,
  collection,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  documentId,
  getCountFromServer,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

const ADMIN_EMAILS = ['eurofoodmantenimiento2@gmail.com', 'adriangonzalezservicios@gmail.com'];
const CONTACT_EMAIL = 'adriangonzalezservicios@gmail.com';
const SESSION_KEY = 'gravedad-analytics-sid';
const PAGEVIEW_KEY = 'gravedad-analytics-pv';

const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
});

const DEFAULT_CONFIG = Object.freeze({
  heroEyebrow: 'Un universo narrativo independiente',
  heroTitle: 'LA GRAVEDAD\nDE LOS VIVOS',
  heroSubtitle: 'Toda historia tiene un peso. Algunas nunca dejan de caer.',
  storyLabel: 'Historia 01',
  storyTitle: 'Manual de la Oscuridad',
  storyDesc:
    'Un operario descubre que es un engranaje de una maquinaria política condenada a repetir eternamente las mismas mentiras.',
  comicTitle: 'Audiocomic interactivo.',
  comicSubtitle: 'Muy pronto lanzaremos un audiocomic interactivo.',
  comicDriveId: '1tw9Kyb9NdEdQcfAdWZv708aWCOFoz5Gc',
  comicFolderUrl: 'https://drive.google.com/drive/folders/1RkkqyU3vJpLPu2w6VUvjkE3AR1INFH2X',
  bookTitle: 'La Gravedad de los Vivos.',
  bookSubtitle: 'Prólogo y capítulos 1 y 2 · 21 páginas',
  footerNote:
    '© 2026 Adrian Gonzalez · La Gravedad de los Vivos · Derechos reservados sobre las obras originales.',
  whatsappNumber: '5491133672920',
  whatsappMessage: 'Hola, te escribo desde La Gravedad de los Vivos.',
  videos: [
    { label: 'Historia 01', title: 'Manual de la Oscuridad', id: 'ZvoSNbqift8' },
    { label: 'Historia 02', title: 'Callejón', id: 'etV2kqb6R1I' },
    { label: 'Historia 03', title: 'Títere del cable', id: 'hmwmDB5lyec' },
  ],
  tracks: [
    { num: '01', title: 'El Manual de la Oscuridad', duration: '3:50', id: '13Lo5GVEJy8_fu_EOuLpQKg66dMqZ8LwJ' },
    { num: '02', title: 'Callejón', duration: '4:39', id: '1N99_7W0qtcjpDpcSbwPjCRXwQ0H1NNvr' },
    { num: '03', title: 'Títere', duration: '3:20', id: '1qxW2plOhkagMbZ6GRSl4SLLsyQSG0itu' },
    { num: '04', title: 'Laberintos', duration: '4:19', id: '1pWYaWNXTMnGrbjJBOzEd_EdWxLsMr56S' },
    { num: '05', title: 'Ego', duration: '3:23', id: '1kUH8v2lhMvwPpiqez1ls9pU_JiB9LNUY' },
    { num: '06', title: 'Sirena', duration: '3:39', id: '1LBNs5bVybndBGUypzGxW_6JceLKbTbeK' },
    { num: '07', title: 'Endiablada', duration: '3:30', id: '1DRhqRBwqwA6C0bAgYMS5SFqa19Z7Aj-J' },
    { num: '09', title: 'El Pozo', duration: '3:19', id: '1xSLvOapc1CElSgTW5mCPKO_qUfa3C4-w' },
    { num: '10', title: 'Limbo', duration: '2:45', id: '1CpLxZHmAu7jyp_SNpOb90rly8YmcF136' },
  ],
});

const EVENT_LABELS = {
  page_view: 'Visita al sitio',
  video_open: 'Apertura de video',
  comic_open: 'Cómic abierto',
  comic_download: 'Cómic descargado',
  comic_fullscreen: 'Cómic pantalla completa',
  book_open: 'Libro abierto',
  book_page: 'Página del libro',
  book_download: 'Libro descargado',
  track_play: 'Reproducción de canción',
  player_mode: 'Cambio de reproductor',
  contact_prepare: 'Mensaje enviado',
  moda_view: 'Visita a Moda',
  probador_view: 'Visita al Probador',
  moda_product_open: 'Prenda vista',
  moda_add_bag: 'Agregada a bolsa',
  moda_order_submit: 'Pedido enviado',
  moda_wa_click: 'Clic WhatsApp Moda',
};

const SECTION_LABELS = {
  inicio: 'Inicio',
  videos: 'Videos',
  comic: 'Cómic',
  libro: 'Libro',
  musica: 'Música',
  contacto: 'Contacto',
  moda: 'Moda',
  probador: 'Probador',
};

let app = null;
let auth = null;
let db = null;
let googleProvider = null;

let currentUser = null;
let isVerifiedAdmin = false;
let authReady = false;
let authBusy = false;
let initError = null;
let adminOpen = false;
let activeTab = new URLSearchParams(window.location.search).get('panel') === 'moda' ? 'moda' : 'analytics';
let liveConfig = cloneConfig(DEFAULT_CONFIG);
let draftConfig = cloneConfig(DEFAULT_CONFIG);
let analyticsRows = [];
let analyticsLoaded = false;
let analyticsLoading = false;
let analyticsDays = 30;
let analyticsCursor = null;
let analyticsHasMore = false;
let messagesRows = [];
let messagesLoaded = false;
let messagesLoading = false;
let messagesCursor = null;
let messagesHasMore = false;
let unreadMsgCount = 0;
let messageFilter = 'all';
let confirmDeleteMsgId = null;
const PRODUCT_CATEGORIES = Object.freeze({
  REM: 'Remeras',
  MUS: 'Musculosas',
  CAM: 'Camisas',
  GOR: 'Gorras',
  TOT: 'Totes',
  OTR: 'Otros',
});

const LOOK_CODES = ['', 'MO', 'CA', 'TC', 'LA', 'ET', 'EE', 'LI'];
const STANDARD_SIZES = ['S', 'M', 'L', 'XL', 'XXL', 'TU'];
const DEFAULT_MODA_PRODUCTS = Object.freeze({
  'GRV-FA1-REM-OVS-NEG-CG': { item: 'Remera Oversize', category: 'REM', color: 'Negro', name: 'Charly García · Ciudad de teclas', sizes: { S: 5, M: 5, L: 5, XL: 5 }, price: 38000, lookCode: '', sortOrder: 10, photo: '/moda/artistas/charly.webp', story: 'Frecuencia Argentina · Homenaje al rock nacional.' },
  'GRV-FA1-REM-OVS-NEG-LS': { item: 'Remera Oversize', category: 'REM', color: 'Negro', name: 'Luis Alberto Spinetta · Jardín eléctrico', sizes: { S: 5, M: 5, L: 5, XL: 5 }, price: 38000, lookCode: '', sortOrder: 20, photo: '/moda/artistas/spinetta.webp', story: 'Frecuencia Argentina · Homenaje al rock nacional.' },
  'GRV-FA1-REM-OVS-NEG-IS': { item: 'Remera Oversize', category: 'REM', color: 'Negro', name: 'Indio Solari · La multitud', sizes: { S: 5, M: 5, L: 5, XL: 5 }, price: 38000, lookCode: '', sortOrder: 30, photo: '/moda/artistas/indio.webp', story: 'Frecuencia Argentina · Homenaje al rock nacional.' },
  'GRV-FA1-REM-OVS-NEG-LP': { item: 'Remera Oversize', category: 'REM', color: 'Negro', name: 'Luca Prodan · Esquina del Abasto', sizes: { S: 5, M: 5, L: 5, XL: 5 }, price: 38000, lookCode: '', sortOrder: 40, photo: '/moda/artistas/luca.webp', story: 'Frecuencia Argentina · Homenaje al rock nacional.' },
  'GRV-FA1-REM-OVS-NEG-PP': { item: 'Remera Oversize', category: 'REM', color: 'Negro', name: 'Pappo · Motor de blues', sizes: { S: 5, M: 5, L: 5, XL: 5 }, price: 38000, lookCode: '', sortOrder: 50, photo: '/moda/artistas/pappo.webp', story: 'Frecuencia Argentina · Homenaje al rock nacional.' },
  'GRV-D01-REM-OVS-NEG-MO': { item: 'Remera Oversize', category: 'REM', color: 'Negro', name: 'Manual de la Oscuridad', sizes: { S: 1, M: 2, L: 2, XL: 1 }, price: 38000, lookCode: 'MO', sortOrder: 60, photo: '/assets/aistudio/Camiseta_negra_con_estampado_de_f_brica-2_517ff357.png', story: '' },
  'GRV-D01-REM-OVS-NEG-ET': { item: 'Remera Oversize', category: 'REM', color: 'Negro', name: 'El Testigo', sizes: { S: 1, M: 2, L: 2, XL: 1 }, price: 38000, lookCode: 'ET', sortOrder: 70, photo: '/assets/aistudio/Camiseta_negra_oversize_con_luna_roja-4_37f78dc2.png', story: '' },
  'GRV-D01-REM-OVS-NEG-CA': { item: 'Remera Oversize', category: 'REM', color: 'Negro', name: 'Callejón', sizes: { M: 2, L: 2, XL: 2 }, price: 38000, lookCode: 'CA', sortOrder: 80, photo: '/assets/aistudio/Camiseta_negra__callej_n_porte_o_y_pa_uelo_rojo-5_bb01e7b0.png', story: '' },
  'GRV-D01-REM-OVS-GPL-TC': { item: 'Remera Oversize', category: 'REM', color: 'Gris plomo', name: 'Títere del Cable', sizes: { S: 1, M: 2, L: 2, XL: 1 }, price: 38000, lookCode: 'TC', sortOrder: 90, photo: '/assets/aistudio/Camiseta_gris_oversize_con_marioneta_de_madera-1_a35fd55b.png', story: '' },
  'GRV-D01-REM-OVS-GPL-LA': { item: 'Remera Oversize', category: 'REM', color: 'Gris plomo', name: 'Laberinto', sizes: { M: 2, L: 2, XL: 2 }, price: 38000, lookCode: 'LA', sortOrder: 100, photo: '/assets/aistudio/Camiseta_oversize_gris__laberinto_rojo-3_c7d72911.png', story: '' },
  'GRV-D01-MUS-BOX-NEG-EE': { item: 'Musculosa Boxy', category: 'MUS', color: 'Negro', name: 'El Ente', sizes: { S: 1, M: 2, L: 1, XL: 1 }, price: 30000, lookCode: 'EE', sortOrder: 110, photo: '', story: '' },
  'GRV-D01-MUS-BOX-NEG-MO': { item: 'Musculosa Boxy', category: 'MUS', color: 'Negro', name: 'Manual de la Oscuridad', sizes: { M: 2, L: 2, XL: 1 }, price: 30000, lookCode: 'MO', sortOrder: 120, photo: '', story: '' },
  'GRV-D01-CAM-MC-NEG-LI': { item: 'Camisa Manga Corta', category: 'CAM', color: 'Negro', name: 'Lisa / Solo etiqueta', sizes: { M: 2, L: 2, XL: 2 }, price: 44000, lookCode: 'LI', sortOrder: 130, photo: '', story: '' },
  'GRV-D01-GOR-DAD-NEG-MO': { item: 'Gorra Dad Hat/Trucker', category: 'GOR', color: 'Negro', name: 'Manual de la Oscuridad', sizes: { TU: 5 }, price: 20000, lookCode: 'MO', sortOrder: 140, photo: '', story: '' },
  'GRV-D01-GOR-DAD-NEG-ET': { item: 'Gorra Dad Hat/Trucker', category: 'GOR', color: 'Negro', name: 'El Testigo', sizes: { TU: 5 }, price: 20000, lookCode: 'ET', sortOrder: 150, photo: '', story: '' },
  'GRV-D01-TOT-LNZ-CRU-CA': { item: 'Tote Bag Lienzo Pesado', category: 'TOT', color: 'Crudo', name: 'Callejón', sizes: { TU: 5 }, price: 16000, lookCode: 'CA', sortOrder: 160, photo: '', story: '' },
  'GRV-D01-TOT-LNZ-CRU-LA': { item: 'Tote Bag Lienzo Pesado', category: 'TOT', color: 'Crudo', name: 'Laberinto', sizes: { TU: 5 }, price: 16000, lookCode: 'LA', sortOrder: 170, photo: '', story: '' },
});

const EMPTY_IMG_PLACEHOLDER = 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';

let modaOrdersRows = [];
let modaOrdersLoaded = false;
let modaOrdersLoading = false;
let modaOrdersCursor = null;
let modaOrdersHasMore = false;
let pendingOrderCount = 0;
let modaProductsRows = [];
let modaProductsLoaded = false;
let modaProductsLoading = false;
let modaProductsCursor = null;
let modaProductsHasMore = false;
let badgesLoaded = false;
let modaProdFilter = 'all';
let modaProdSearch = '';
let editingProduct = null;
let customSizeDraft = '';
let pendingImageUpload = null;
let modaImageCache = new Map();
let savingProduct = false;
let confirmDeleteProductSku = null;
let modaSubTab = 'overview';
let modaOrderFilter = 'all';
let confirmDeleteOrderId = null;
let notice = null;
let confirmReset = false;
let savingConfig = false;
let lastBookPageTracked = 0;
let adminEmailDraft = '';
let adminPasswordDraft = '';

function normalizeWaNumber(raw) {
  return String(raw || '').replace(/[^0-9]/g, '').slice(0, 20);
}

function buildWaUrl(number, message) {
  const digits = normalizeWaNumber(number);
  if (digits.length < 8) return '';
  const text = String(message || '').trim();
  return text ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : `https://wa.me/${digits}`;
}

function cloneConfig(cfg) {
  return {
    heroEyebrow: String(cfg.heroEyebrow ?? DEFAULT_CONFIG.heroEyebrow),
    heroTitle: String(cfg.heroTitle ?? DEFAULT_CONFIG.heroTitle),
    heroSubtitle: String(cfg.heroSubtitle ?? DEFAULT_CONFIG.heroSubtitle),
    storyLabel: String(cfg.storyLabel ?? DEFAULT_CONFIG.storyLabel),
    storyTitle: String(cfg.storyTitle ?? DEFAULT_CONFIG.storyTitle),
    storyDesc: String(cfg.storyDesc ?? DEFAULT_CONFIG.storyDesc),
    comicTitle: String(cfg.comicTitle ?? DEFAULT_CONFIG.comicTitle),
    comicSubtitle: String(cfg.comicSubtitle ?? DEFAULT_CONFIG.comicSubtitle),
    comicDriveId: String(cfg.comicDriveId ?? DEFAULT_CONFIG.comicDriveId),
    comicFolderUrl: String(cfg.comicFolderUrl ?? DEFAULT_CONFIG.comicFolderUrl),
    bookTitle: String(cfg.bookTitle ?? DEFAULT_CONFIG.bookTitle),
    bookSubtitle: String(cfg.bookSubtitle ?? DEFAULT_CONFIG.bookSubtitle),
    footerNote: String(cfg.footerNote ?? DEFAULT_CONFIG.footerNote),
    whatsappNumber: normalizeWaNumber(cfg.whatsappNumber ?? DEFAULT_CONFIG.whatsappNumber),
    whatsappMessage: String(cfg.whatsappMessage ?? DEFAULT_CONFIG.whatsappMessage).slice(0, 240),
    videos: Array.isArray(cfg.videos)
      ? cfg.videos.slice(0, 20).map((v) => ({
          label: String(v?.label ?? '').slice(0, 60),
          title: String(v?.title ?? '').slice(0, 120),
          id: extractYouTubeId(v?.id ?? ''),
        })).filter((v) => v.id)
      : DEFAULT_CONFIG.videos.map((v) => ({ ...v })),
    tracks: Array.isArray(cfg.tracks)
      ? cfg.tracks.slice(0, 30).map((t, idx) => ({
          num: String(t?.num ?? String(idx + 1).padStart(2, '0')).slice(0, 8),
          title: String(t?.title ?? '').slice(0, 120),
          duration: String(t?.duration ?? '').slice(0, 12),
          id: extractDriveId(t?.id ?? ''),
        })).filter((t) => t.id)
      : DEFAULT_CONFIG.tracks.map((t) => ({ ...t })),
  };
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'className') node.className = v;
    else if (k === 'textContent') node.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (v === true) {
      node.setAttribute(k, '');
    } else {
      node.setAttribute(k, String(v));
    }
  }
  for (const child of Array.isArray(children) ? children : [children]) {
    if (child === null || child === undefined || child === false) continue;
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

function extractDriveId(raw) {
  const v = String(raw || '').trim();
  if (!v) return '';
  if (/^[-\w]{10,80}$/.test(v)) return v;
  try {
    const u = new URL(v);
    if (u.hostname !== 'drive.google.com' && u.hostname !== 'docs.google.com') return '';
    const m = u.pathname.match(/\/file\/d\/([-\w]{10,80})/);
    if (m) return m[1];
    const q = u.searchParams.get('id');
    if (q && /^[-\w]{10,80}$/.test(q)) return q;
  } catch {
    return '';
  }
  return '';
}

function extractYouTubeId(raw) {
  const v = String(raw || '').trim();
  if (/^[\w-]{11}$/.test(v)) return v;
  try {
    const u = new URL(v);
    if (u.hostname === 'youtu.be') {
      const id = u.pathname.slice(1, 12);
      return /^[\w-]{11}$/.test(id) ? id : '';
    }
    if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(u.hostname)) {
      const id = u.searchParams.get('v') || u.pathname.split('/')[2] || '';
      return /^[\w-]{11}$/.test(id) ? id : '';
    }
  } catch {
    return '';
  }
  return '';
}

function isSafeHttpsUrl(raw, allowedHosts = null) {
  try {
    const u = new URL(String(raw || '').trim());
    if (u.protocol !== 'https:') return false;
    if (allowedHosts && !allowedHosts.includes(u.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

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

function daysAgoKey(days) {
  const d = new Date();
  d.setDate(d.getDate() - Math.max(0, Number(days) || 0));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid ?? null,
      email: auth?.currentUser?.email ?? null,
      emailVerified: auth?.currentUser?.emailVerified ?? null,
      isAnonymous: auth?.currentUser?.isAnonymous ?? null,
      tenantId: auth?.currentUser?.tenantId ?? null,
      providerInfo:
        auth?.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

async function recordEvent(eventType, section, label = '') {
  if (!db) return false;
  const payload = {
    eventType,
    section,
    label: String(label || '').slice(0, 120),
    sessionId: getSessionId(),
    day: todayKey(),
    createdAt: serverTimestamp(),
  };
  try {
    await addDoc(collection(db, 'analyticsEvents'), payload);
    return true;
  } catch (err) {
    // Non-blocking for visitors; log context only for diagnostics.
    console.warn('Analytics event skipped:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

function attachAnalyticsListeners() {
  let seen = false;
  try {
    seen = Boolean(sessionStorage.getItem(PAGEVIEW_KEY));
  } catch {
    seen = false;
  }
  if (!seen) {
    recordEvent('page_view', 'inicio', document.title || 'Inicio').then((ok) => {
      if (!ok) return;
      try {
        sessionStorage.setItem(PAGEVIEW_KEY, '1');
      } catch {
        // ignore storage errors
      }
    });
  }

  document.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;

    const videoLink = target.closest('#videoList a');
    if (videoLink) {
      const card = videoLink.closest('.video-card');
      const title = card?.querySelector('h3')?.textContent?.trim() || 'Video';
      recordEvent('video_open', 'videos', title);
      return;
    }

    const comicLink = target.closest('#comic a');
    if (comicLink) {
      const text = comicLink.textContent?.trim() || 'Cómic';
      const isDl = /descargar/i.test(text);
      recordEvent(isDl ? 'comic_download' : 'comic_open', 'comic', text);
      return;
    }

    if (target.closest('#comicFullBtn')) {
      recordEvent('comic_fullscreen', 'comic', 'Pantalla completa');
      return;
    }

    const bookLink = target.closest('#libro a[href*="pdf"]');
    if (bookLink) {
      const isDl = bookLink.hasAttribute('download');
      recordEvent(isDl ? 'book_download' : 'book_open', 'libro', isDl ? 'Descargar PDF' : 'Abrir PDF');
      return;
    }

    const chapterBtn = target.closest('#libro [data-page]');
    if (chapterBtn) {
      recordEvent('book_page', 'libro', chapterBtn.textContent?.trim() || 'Capítulo');
      return;
    }

    if (target.closest('#bookNext, #bookPrev')) {
      const status = document.getElementById('bookStatus')?.textContent?.trim() || '';
      const now = Date.now();
      if (now - lastBookPageTracked > 4000) {
        lastBookPageTracked = now;
        recordEvent('book_page', 'libro', status || 'Lectura');
      }
      return;
    }

    if (target.closest('#togglePlayerMode')) {
      recordEvent('player_mode', 'musica', 'Cambio de reproductor');
    }
  });

  window.addEventListener('gravedad-track-play', (e) => {
    const title = e?.detail?.title || 'Canción';
    recordEvent('track_play', 'musica', title);
  });

  const contactForm = document.getElementById('contact-form');
  if (contactForm) {
    contactForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const statusEl = document.getElementById('contact-status');
      const submitBtn = document.getElementById('contact-submit-btn');
      const fd = new FormData(contactForm);

      // Silently ignore spam bots filling the hidden honeypot field.
      if (String(fd.get('website') || '').trim()) {
        contactForm.reset();
        return;
      }

      const name = String(fd.get('nombre') || '').trim().slice(0, 120);
      const email = String(fd.get('email') || '').trim().slice(0, 200);
      const subject = String(fd.get('asunto') || '').trim().slice(0, 160);
      const message = String(fd.get('mensaje') || '').trim().slice(0, 5000);

      const showStatus = (text, kind) => {
        if (!statusEl) return;
        statusEl.textContent = text;
        statusEl.className = kind ? `is-${kind}` : '';
      };

      if (!name || !email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !subject || !message) {
        showStatus('Completá todos los campos con un correo electrónico válido.', 'error');
        return;
      }

      if (!db) {
        showStatus(`No se pudo conectar con la casilla ahora. Podés escribir directo a ${CONTACT_EMAIL}.`, 'error');
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Enviando…';
      }
      showStatus('Enviando tu mensaje…', '');

      try {
        await addDoc(collection(db, 'contactMessages'), {
          name,
          email,
          subject,
          message,
          status: 'unread',
          day: todayKey(),
          createdAt: serverTimestamp(),
        });
        contactForm.reset();
        showStatus('Mensaje enviado. Lo recibimos en la casilla de La Gravedad de los Vivos.', 'success');
        recordEvent('contact_prepare', 'contacto', subject.slice(0, 80) || 'Mensaje enviado');
        if (isVerifiedAdmin) {
          unreadMsgCount += 1;
          if (messagesLoaded && (messageFilter === 'all' || messageFilter === 'unread')) {
            messagesRows = [
              {
                id: `local_${Date.now()}`,
                name,
                email,
                subject,
                message,
                status: 'unread',
                day: todayKey(),
                createdAt: null,
              },
              ...messagesRows,
            ];
            render();
          }
        }
      } catch (err) {
        console.error('Contact message submit failed:', err instanceof Error ? err.message : String(err));
        showStatus(`No se pudo enviar el mensaje. Probá de nuevo o escribí a ${CONTACT_EMAIL}.`, 'error');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Enviar mensaje';
        }
      }
    });
  }
}

function applySiteConfig(cfg) {
  const heroEyebrow = document.querySelector('.hero .eyebrow');
  if (heroEyebrow) heroEyebrow.textContent = cfg.heroEyebrow;

  const heroH1 = document.querySelector('.hero h1');
  if (heroH1) {
    heroH1.textContent = '';
    const lines = String(cfg.heroTitle || '').split('\n').slice(0, 4);
    lines.forEach((line, idx) => {
      if (idx > 0) heroH1.append(document.createElement('br'));
      heroH1.append(document.createTextNode(line));
    });
    const dot = document.createElement('span');
    dot.style.color = '#c33';
    dot.textContent = '.';
    heroH1.append(dot);
  }

  const heroP = document.querySelector('.hero p');
  if (heroP) heroP.textContent = cfg.heroSubtitle;

  const storySec = document.getElementById('historia01');
  if (storySec) {
    const small = storySec.querySelector('small');
    const h2 = storySec.querySelector('h2');
    const p = storySec.querySelector('p');
    if (small) small.textContent = cfg.storyLabel;
    if (h2) h2.textContent = cfg.storyTitle;
    if (p) p.textContent = cfg.storyDesc;
  }

  const videoList = document.getElementById('videoList');
  if (videoList && Array.isArray(cfg.videos) && cfg.videos.length > 0) {
    videoList.textContent = '';
    for (const v of cfg.videos) {
      const id = extractYouTubeId(v.id);
      if (!id) continue;
      const card = el('article', { className: 'video-card' }, [
        el('small', { textContent: v.label || 'Historia' }),
        el('h3', { textContent: v.title || 'Videoclip' }),
        el('iframe', {
          allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share',
          allowfullscreen: true,
          loading: 'lazy',
          referrerpolicy: 'strict-origin-when-cross-origin',
          src: `https://www.youtube.com/embed/${id}?playsinline=1&controls=1&rel=0`,
          title: `${v.title || 'Video'} — videoclip`,
        }),
        el('a', {
          className: 'video-link',
          href: `https://youtu.be/${id}`,
          rel: 'noopener noreferrer',
          target: '_blank',
          textContent: 'Ver en YouTube ↗',
        }),
      ]);
      videoList.append(card);
    }
  }

  const comicSec = document.getElementById('comic');
  if (comicSec) {
    const h2 = comicSec.querySelector('h2');
    const sub = comicSec.querySelector('p');
    const iframe = document.getElementById('comicPdf');
    if (h2) h2.textContent = cfg.comicTitle;
    if (sub) sub.textContent = cfg.comicSubtitle;
    const driveId = extractDriveId(cfg.comicDriveId);
    if (driveId && iframe) {
      const desired = `https://drive.google.com/file/d/${driveId}/preview`;
      if (iframe.getAttribute('src') !== desired) {
        iframe.setAttribute('src', desired);
      }
      const links = comicSec.querySelectorAll('.comic-meta-links a');
      links.forEach((a) => {
        const txt = a.textContent || '';
        if (/abrir pdf/i.test(txt)) a.href = `https://drive.google.com/file/d/${driveId}/view`;
        if (/descargar pdf/i.test(txt)) a.href = `https://drive.google.com/uc?export=download&id=${driveId}`;
        if (/carpeta drive/i.test(txt) && isSafeHttpsUrl(cfg.comicFolderUrl, ['drive.google.com'])) {
          a.href = cfg.comicFolderUrl;
        }
      });
    }
  }

  const bookSec = document.getElementById('libro');
  if (bookSec) {
    const h2 = bookSec.querySelector('h2');
    const sub = bookSec.querySelector('p');
    if (h2) h2.textContent = cfg.bookTitle;
    if (sub) sub.textContent = cfg.bookSubtitle;
  }

  const footerBottom = document.querySelector('#site-footer .footer-bottom');
  if (footerBottom) {
    footerBottom.textContent = '';
    footerBottom.append(
      document.createTextNode(`${cfg.footerNote} · `),
      el('a', { href: '#admin', id: 'footerAdminLink', textContent: 'Administración' })
    );
  }

  const waUrl = buildWaUrl(cfg.whatsappNumber, cfg.whatsappMessage);
  const waFloat = document.getElementById('wa-float');
  if (waFloat) {
    if (waUrl) {
      waFloat.setAttribute('href', waUrl);
      waFloat.hidden = false;
    } else {
      waFloat.hidden = true;
    }
  }
  const footerWa = document.getElementById('footer-wa-link');
  if (footerWa) {
    const digits = normalizeWaNumber(cfg.whatsappNumber);
    if (waUrl) {
      footerWa.setAttribute('href', waUrl);
      footerWa.textContent = `WhatsApp: ${digits.replace(/^549/, '')} ↗`;
      footerWa.hidden = false;
    } else {
      footerWa.hidden = true;
    }
  }

  if (typeof window.setLaGravedadTracks === 'function' && Array.isArray(cfg.tracks) && cfg.tracks.length > 0) {
    window.setLaGravedadTracks(cfg.tracks);
  }
}

async function loadPublicSiteConfig() {
  if (!db) return;
  const path = 'siteConfig';
  try {
    const snap = await getDoc(doc(db, path, 'main'));
    if (snap.exists()) {
      liveConfig = cloneConfig({ ...DEFAULT_CONFIG, ...snap.data() });
      draftConfig = cloneConfig(liveConfig);
      applySiteConfig(liveConfig);
      render();
    }
  } catch (err) {
    // Non-blocking on initial page load if rules or offline fail.
    console.warn('Site config fallback to defaults:', err instanceof Error ? err.message : String(err));
  }
}

function formatAuthError(err) {
  const code = String(err?.code || '');
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  if (code === 'auth/unauthorized-domain') {
    return `El dominio "${host}" no está autorizado en Firebase Authentication. Agregalo en Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/popup-blocked') {
    return 'El navegador bloqueó la ventana de inicio de sesión de Google. Permití las ventanas emergentes para este sitio o abrilo en una pestaña nueva.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Se cerró la ventana de Google antes de completar el ingreso. Probá nuevamente.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Ya hay una ventana de inicio de sesión abierta. Cerrala e intentá de nuevo.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Este método de ingreso todavía no está activado en Firebase Console. Entrá en Authentication → Sign-in method y activá «Correo electrónico/Contraseña».';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Correo o contraseña incorrectos. Si es la primera vez que entrás sin Google, tocá «Crear o restablecer contraseña» para recibir el enlace en tu correo.';
  }
  if (code === 'auth/invalid-email') {
    return 'Ingresá un correo electrónico válido.';
  }
  if (code === 'auth/missing-password') {
    return 'Ingresá tu contraseña.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Demasiados intentos seguidos. Esperá unos minutos e intentá de nuevo.';
  }
  if (code === 'auth/network-request-failed') {
    return 'No se pudo conectar con Firebase. Verificá tu conexión a internet e intentá de nuevo.';
  }
  if (code === 'auth/invalid-api-key' || code === 'auth/configuration-not-found') {
    return `La configuración de Firebase Auth no es válida (${code}).`;
  }
  return code
    ? `No se pudo completar el inicio de sesión (${code}).`
    : `No se pudo completar el inicio de sesión: ${err instanceof Error ? err.message : 'error desconocido'}`;
}

function formatFirestoreReadError(error, label) {
  const code = String(error?.code || '');
  const msg = error instanceof Error ? error.message : String(error || '');
  if (code === 'permission-denied' || /permission/i.test(msg)) {
    const email = currentUser?.email || 'sin sesión';
    const verified = currentUser?.emailVerified ? 'verificado' : 'sin verificar';
    return `No se pudieron cargar ${label}: permiso denegado (${email}, ${verified}). Probá cerrar sesión y volver a entrar, o verificá las reglas en Firebase.`;
  }
  if (code === 'failed-precondition' || /index/i.test(msg)) {
    return `No se pudieron cargar ${label}: falta un índice en Firestore (${code || 'failed-precondition'}).`;
  }
  if (code === 'unavailable' || /offline/i.test(msg)) {
    return `No se pudieron cargar ${label}: sin conexión con Firestore. Reintentá en unos segundos.`;
  }
  return `No se pudieron cargar ${label}${code ? ` (${code})` : ''}.`;
}

async function startEmailSignIn(e) {
  e?.preventDefault?.();
  if (!auth) {
    notice = { type: 'error', text: initError || 'El servicio de acceso todavía se está iniciando.' };
    render();
    return;
  }
  if (authBusy) return;
  const email = adminEmailDraft.trim();
  const password = adminPasswordDraft;
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    notice = { type: 'error', text: 'Ingresá un correo electrónico válido.' };
    render();
    return;
  }
  if (!password) {
    notice = { type: 'error', text: 'Ingresá tu contraseña (o tocá «Crear o restablecer contraseña»).' };
    render();
    return;
  }
  authBusy = true;
  notice = null;
  render();
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    adminPasswordDraft = '';
    if (cred?.user) {
      currentUser = cred.user;
      isVerifiedAdmin = await checkAdminStatus(cred.user);
      if (isVerifiedAdmin && adminOpen) {
        await ensureTabDataLoaded(activeTab);
      }
    }
  } catch (err) {
    console.error('Admin email sign-in failed:', err?.code || '', err?.message || err);
    notice = { type: 'error', text: formatAuthError(err) };
  } finally {
    authBusy = false;
    render();
  }
}

async function requestPasswordReset() {
  if (!auth) return;
  const email = adminEmailDraft.trim();
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    notice = { type: 'error', text: 'Escribí primero tu correo electrónico arriba y después tocá «Crear o restablecer contraseña».' };
    render();
    return;
  }
  if (authBusy) return;
  authBusy = true;
  notice = null;
  render();
  try {
    await sendPasswordResetEmail(auth, email);
    notice = {
      type: 'success',
      text: `Te enviamos un enlace a ${email} para crear o cambiar tu contraseña. Revisá también spam/correo no deseado.`,
    };
  } catch (err) {
    console.error('Password reset failed:', err?.code || '', err?.message || err);
    notice = { type: 'error', text: formatAuthError(err) };
  } finally {
    authBusy = false;
    render();
  }
}

async function resendVerificationEmail() {
  if (!auth?.currentUser || authBusy) return;
  authBusy = true;
  notice = null;
  render();
  try {
    await sendEmailVerification(auth.currentUser);
    notice = {
      type: 'success',
      text: `Enviamos un correo de verificación a ${auth.currentUser.email || 'tu cuenta'}. Abrí el enlace y después tocá «Ya verifiqué mi correo».`,
    };
  } catch (err) {
    notice = { type: 'error', text: formatAuthError(err) };
  } finally {
    authBusy = false;
    render();
  }
}

async function refreshCurrentUserVerification() {
  if (!auth?.currentUser || authBusy) return;
  authBusy = true;
  notice = null;
  render();
  try {
    await reload(auth.currentUser);
    await auth.currentUser.getIdToken(true);
    currentUser = auth.currentUser;
    isVerifiedAdmin = await checkAdminStatus(currentUser);
    if (isVerifiedAdmin && adminOpen) {
      await ensureTabDataLoaded(activeTab);
    } else {
      notice = { type: 'error', text: 'Todavía figura como correo sin verificar. Confirmá el enlace que te llegó por mail y volvé a probar.' };
    }
  } catch (err) {
    notice = { type: 'error', text: formatAuthError(err) };
  } finally {
    authBusy = false;
    render();
  }
}

function startAdminSignIn() {
  if (!auth || !googleProvider) {
    notice = {
      type: 'error',
      text: initError || 'El servicio de acceso todavía se está iniciando. Esperá un segundo e intentá de nuevo.',
    };
    render();
    return;
  }
  if (authBusy) return;
  // Invoke signInWithPopup synchronously in the click stack to preserve popup user activation.
  const popupPromise = signInWithPopup(auth, googleProvider);
  authBusy = true;
  notice = null;
  render();
  popupPromise
    .then(async (cred) => {
      if (cred?.user) {
        currentUser = cred.user;
        isVerifiedAdmin = await checkAdminStatus(cred.user);
        if (isVerifiedAdmin && adminOpen) {
          await ensureTabDataLoaded(activeTab);
        }
      }
    })
    .catch((err) => {
      console.error('Admin sign-in failed:', err?.code || '', err?.message || err);
      notice = { type: 'error', text: formatAuthError(err) };
    })
    .finally(() => {
      authBusy = false;
      render();
    });
}

async function checkAdminStatus(user) {
  if (!user || !user.emailVerified) return false;
  if (ADMIN_EMAILS.includes(String(user.email || '').toLowerCase())) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

const ANALYTICS_PAGE_SIZE = 50;
const MESSAGES_PAGE_SIZE = 25;
const ORDERS_PAGE_SIZE = 25;
const PRODUCTS_PAGE_SIZE = 50;

async function loadAdminBadges() {
  if (!isVerifiedAdmin || !db || badgesLoaded) return;
  badgesLoaded = true;
  try {
    const [msgSnap, ordSnap] = await Promise.all([
      getCountFromServer(query(collection(db, 'contactMessages'), where('status', '==', 'unread'))),
      getCountFromServer(query(collection(db, 'modaOrders'), where('status', '==', 'pending'))),
    ]);
    unreadMsgCount = Number(msgSnap.data().count) || 0;
    pendingOrderCount = Number(ordSnap.data().count) || 0;
    render();
  } catch {
    // Non-blocking badge counts; fall back to loaded rows if index unavailable.
    badgesLoaded = false;
  }
}

async function ensureTabDataLoaded(tab) {
  if (!isVerifiedAdmin || !db) return;
  loadAdminBadges();
  if (tab === 'analytics') {
    if (!analyticsLoaded && !analyticsLoading) await loadAnalytics();
  } else if (tab === 'messages') {
    if (!messagesLoaded && !messagesLoading) await loadMessages();
  } else if (tab === 'moda') {
    if (modaSubTab === 'products') {
      if (!modaProductsLoaded && !modaProductsLoading) await loadModaProducts();
    } else if (modaSubTab === 'orders' || modaSubTab === 'customers') {
      if (!modaOrdersLoaded && !modaOrdersLoading) await loadModaOrders();
    } else {
      const tasks = [];
      if (!analyticsLoaded && !analyticsLoading) tasks.push(loadAnalytics());
      if (!modaOrdersLoaded && !modaOrdersLoading) tasks.push(loadModaOrders());
      await Promise.all(tasks);
    }
  }
}

async function loadAnalytics({ append = false } = {}) {
  if (!isVerifiedAdmin || !db) return;
  if (append && (!analyticsCursor || !analyticsHasMore)) return;
  analyticsLoading = true;
  render();
  const path = 'analyticsEvents';
  try {
    const cutoff = daysAgoKey(analyticsDays);
    const parts = [
      where('day', '>=', cutoff),
      orderBy('day', 'desc'),
      orderBy(documentId(), 'desc'),
      ...(append && analyticsCursor ? [startAfter(analyticsCursor)] : []),
      limit(ANALYTICS_PAGE_SIZE),
    ];
    const snap = await getDocs(query(collection(db, path), ...parts));
    const pageRows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    analyticsRows = append ? [...analyticsRows, ...pageRows] : pageRows;
    analyticsCursor = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
    analyticsHasMore = snap.docs.length === ANALYTICS_PAGE_SIZE;
    analyticsLoaded = true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch {
      notice = { type: 'error', text: formatFirestoreReadError(error, 'las analíticas') };
    }
  } finally {
    analyticsLoading = false;
    render();
  }
}

async function loadMessages({ append = false } = {}) {
  if (!isVerifiedAdmin || !db) return;
  if (append && (!messagesCursor || !messagesHasMore)) return;
  messagesLoading = true;
  render();
  const path = 'contactMessages';
  try {
    const parts = [
      ...(messageFilter !== 'all' ? [where('status', '==', messageFilter)] : [where('day', '>=', '2000-01-01')]),
      orderBy('day', 'desc'),
      orderBy(documentId(), 'desc'),
      ...(append && messagesCursor ? [startAfter(messagesCursor)] : []),
      limit(MESSAGES_PAGE_SIZE),
    ];
    const snap = await getDocs(query(collection(db, path), ...parts));
    const pageRows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    messagesRows = append ? [...messagesRows, ...pageRows] : pageRows;
    messagesCursor = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
    messagesHasMore = snap.docs.length === MESSAGES_PAGE_SIZE;
    if (messageFilter === 'unread' && !append && !messagesHasMore) {
      unreadMsgCount = messagesRows.length;
    }
    messagesLoaded = true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch {
      notice = { type: 'error', text: formatFirestoreReadError(error, 'la casilla de mensajes') };
    }
  } finally {
    messagesLoading = false;
    render();
  }
}

async function setMessageStatus(id, status) {
  if (!isVerifiedAdmin || !db || !id) return;
  const prev = messagesRows.find((m) => m.id === id);
  try {
    await updateDoc(doc(db, 'contactMessages', id), { status });
    if (prev && prev.status !== status) {
      if (prev.status === 'unread' && status !== 'unread') unreadMsgCount = Math.max(0, unreadMsgCount - 1);
      else if (prev.status !== 'unread' && status === 'unread') unreadMsgCount += 1;
    }
    messagesRows = messagesRows.map((m) => (m.id === id ? { ...m, status } : m));
    render();
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, `contactMessages/${id}`);
    } catch {
      notice = { type: 'error', text: 'No se pudo actualizar el estado del mensaje.' };
      render();
    }
  }
}

async function deleteMessage(id) {
  if (!isVerifiedAdmin || !db || !id) return;
  confirmDeleteMsgId = null;
  const prev = messagesRows.find((m) => m.id === id);
  try {
    await deleteDoc(doc(db, 'contactMessages', id));
    if (prev && prev.status === 'unread') unreadMsgCount = Math.max(0, unreadMsgCount - 1);
    messagesRows = messagesRows.filter((m) => m.id !== id);
    notice = { type: 'success', text: 'Mensaje eliminado.' };
    render();
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.DELETE, `contactMessages/${id}`);
    } catch {
      notice = { type: 'error', text: 'No se pudo eliminar el mensaje.' };
      render();
    }
  }
}

function formatARS(n) {
  return '$' + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function buildCustomerWaUrl(rawPhone, text) {
  let digits = normalizeWaNumber(rawPhone);
  if (digits.length < 8) return '';
  if (digits.length === 10) digits = `549${digits}`;
  else if (digits.length === 11 && digits.startsWith('0')) digits = `549${digits.slice(1)}`;
  return buildWaUrl(digits, text);
}

async function loadModaOrders({ append = false } = {}) {
  if (!isVerifiedAdmin || !db) return;
  if (append && (!modaOrdersCursor || !modaOrdersHasMore)) return;
  modaOrdersLoading = true;
  render();
  const path = 'modaOrders';
  try {
    const parts = [
      ...(modaOrderFilter !== 'all' ? [where('status', '==', modaOrderFilter)] : [where('day', '>=', '2000-01-01')]),
      orderBy('day', 'desc'),
      orderBy(documentId(), 'desc'),
      ...(append && modaOrdersCursor ? [startAfter(modaOrdersCursor)] : []),
      limit(ORDERS_PAGE_SIZE),
    ];
    const snap = await getDocs(query(collection(db, path), ...parts));
    const pageRows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    modaOrdersRows = append ? [...modaOrdersRows, ...pageRows] : pageRows;
    modaOrdersCursor = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
    modaOrdersHasMore = snap.docs.length === ORDERS_PAGE_SIZE;
    if (modaOrderFilter === 'pending' && !append && !modaOrdersHasMore) {
      pendingOrderCount = modaOrdersRows.length;
    }
    modaOrdersLoaded = true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch {
      notice = { type: 'error', text: formatFirestoreReadError(error, 'los pedidos de Moda') };
    }
  } finally {
    modaOrdersLoading = false;
    render();
  }
}

function normalizePhotoInput(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('fs:')) {
    const id = s.slice(3).trim();
    return /^[a-zA-Z0-9_-]{1,128}$/.test(id) ? `fs:${id}` : null;
  }
  const driveMatch = s.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i) || s.match(/[?&]id=([a-zA-Z0-9_-]+)/i);
  if (driveMatch && /drive\.google\.com/i.test(s)) {
    return `https://lh3.googleusercontent.com/d/${driveMatch[1]}`;
  }
  if (/^artistas\/[a-zA-Z0-9._-]+\.(?:png|jpe?g|webp|gif)$/i.test(s)) {
    return `/moda/${s}`;
  }
  if ((s.startsWith('/assets/') || s.startsWith('/moda/') || /^https:\/\/\S+/i.test(s)) && !s.includes('..')) {
    return s.length <= 500 ? s : null;
  }
  return null;
}

function resolveAdminThumbSrc(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('artistas/')) return `/moda/${s}`;
  return s;
}

function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type || !file.type.startsWith('image/')) {
      reject(new Error('Elegí un archivo de imagen válido (JPG, PNG o WebP).'));
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      reject(new Error('La imagen es demasiado grande (máximo 12 MB antes de comprimir).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('No se pudo procesar el archivo de imagen.'));
      img.onload = () => {
        const tryEncode = (maxDim, quality) => {
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round((img.width || 1) * scale));
          const h = Math.max(1, Math.round((img.height || 1) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#c8c4bc';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          return canvas.toDataURL('image/jpeg', quality);
        };
        let dataUrl = tryEncode(720, 0.78);
        if (dataUrl.length > 360000) dataUrl = tryEncode(640, 0.65);
        if (dataUrl.length > 360000) dataUrl = tryEncode(520, 0.56);
        if (dataUrl.length > 375000) {
          reject(new Error('No se pudo comprimir lo suficiente la imagen. Probá con una foto más liviana o pegá una URL.'));
          return;
        }
        resolve({
          dataUrl,
          contentType: 'image/jpeg',
          kb: Math.round((dataUrl.length * 0.75) / 1024),
        });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

async function loadModaImage(imageId) {
  const id = String(imageId || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) return '';
  if (modaImageCache.has(id)) return modaImageCache.get(id);
  if (!db) return '';
  try {
    const snap = await getDoc(doc(db, 'modaImages', id));
    if (!snap.exists()) return '';
    const dataUrl = String(snap.data()?.dataUrl || '');
    if (!/^data:image\/(jpeg|jpg|png|webp);base64,/.test(dataUrl)) return '';
    modaImageCache.set(id, dataUrl);
    return dataUrl;
  } catch {
    return '';
  }
}

async function loadModaProducts({ append = false } = {}) {
  if (!isVerifiedAdmin || !db) return;
  if (append && (!modaProductsCursor || !modaProductsHasMore)) return;
  modaProductsLoading = true;
  render();
  const path = 'modaProducts';
  try {
    const parts = [
      where('active', 'in', [true, false]),
      orderBy('sortOrder', 'asc'),
      orderBy(documentId(), 'asc'),
      ...(append && modaProductsCursor ? [startAfter(modaProductsCursor)] : []),
      limit(PRODUCTS_PAGE_SIZE),
    ];
    const snap = await getDocs(query(collection(db, path), ...parts));
    const pageRows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    modaProductsRows = append ? [...modaProductsRows, ...pageRows] : pageRows;
    modaProductsCursor = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
    modaProductsHasMore = snap.docs.length === PRODUCTS_PAGE_SIZE;
    modaProductsLoaded = true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch {
      notice = { type: 'error', text: formatFirestoreReadError(error, 'los productos de Moda') };
    }
  } finally {
    modaProductsLoading = false;
    render();
  }
}

function getMergedAdminProducts() {
  const overrideMap = new Map();
  for (const r of modaProductsRows) {
    const sku = String(r.sku || r.id || '').trim().toUpperCase();
    if (sku) overrideMap.set(sku, r);
  }
  const list = [];
  for (const [sku, def] of Object.entries(DEFAULT_MODA_PRODUCTS)) {
    const ov = overrideMap.get(sku);
    if (ov) {
      overrideMap.delete(sku);
      list.push({
        sku,
        item: String(ov.item || def.item),
        category: PRODUCT_CATEGORIES[ov.category] ? ov.category : def.category,
        name: String(ov.name || def.name),
        color: String(ov.color || def.color),
        price: Math.max(0, Math.round(Number(ov.price) || 0)),
        sizes: ov.sizes && typeof ov.sizes === 'object' ? { ...ov.sizes } : { ...def.sizes },
        photo: String(ov.photo ?? ''),
        lookCode: String(ov.lookCode ?? ''),
        story: String(ov.story ?? ''),
        active: ov.active !== false,
        sortOrder: Number.isFinite(Number(ov.sortOrder)) ? Math.round(Number(ov.sortOrder)) : def.sortOrder,
        isDefault: true,
        hasOverride: true,
        isCustom: false,
      });
    } else {
      list.push({
        sku,
        item: def.item,
        category: def.category,
        name: def.name,
        color: def.color,
        price: def.price,
        sizes: { ...def.sizes },
        photo: def.photo || '',
        lookCode: def.lookCode || '',
        story: def.story || '',
        active: true,
        sortOrder: def.sortOrder,
        isDefault: true,
        hasOverride: false,
        isCustom: false,
      });
    }
  }
  for (const [sku, ov] of overrideMap.entries()) {
    list.push({
      sku,
      item: String(ov.item || 'Prenda'),
      category: PRODUCT_CATEGORIES[ov.category] ? ov.category : 'OTR',
      name: String(ov.name || sku),
      color: String(ov.color || '—'),
      price: Math.max(0, Math.round(Number(ov.price) || 0)),
      sizes: ov.sizes && typeof ov.sizes === 'object' ? { ...ov.sizes } : { TU: 1 },
      photo: String(ov.photo ?? ''),
      lookCode: String(ov.lookCode ?? ''),
      story: String(ov.story ?? ''),
      active: ov.active !== false,
      sortOrder: Number.isFinite(Number(ov.sortOrder)) ? Math.round(Number(ov.sortOrder)) : 150,
      isDefault: false,
      hasOverride: true,
      isCustom: true,
    });
  }
  return list.sort((a, b) => a.sortOrder - b.sortOrder || a.sku.localeCompare(b.sku));
}

function startNewProductDraft() {
  pendingImageUpload = null;
  customSizeDraft = '';
  confirmDeleteProductSku = null;
  const maxOrder = getMergedAdminProducts().reduce((m, p) => Math.max(m, p.sortOrder || 0), 120);
  editingProduct = {
    isNew: true,
    isDefault: false,
    originalPhoto: '',
    sku: 'GRV-D01-REM-',
    item: 'Remera Oversize',
    category: 'REM',
    name: '',
    color: 'Negro',
    price: 38000,
    sizes: { S: 1, M: 2, L: 2, XL: 1 },
    photo: '',
    lookCode: '',
    story: '',
    active: true,
    sortOrder: Math.min(9990, maxOrder + 10),
  };
  render();
}

function startEditProductDraft(prod) {
  pendingImageUpload = null;
  customSizeDraft = '';
  confirmDeleteProductSku = null;
  editingProduct = {
    isNew: false,
    isDefault: Boolean(prod.isDefault),
    originalPhoto: String(prod.photo || ''),
    sku: prod.sku,
    item: prod.item,
    category: prod.category,
    name: prod.name,
    color: prod.color,
    price: prod.price,
    sizes: { ...prod.sizes },
    photo: prod.photo || '',
    lookCode: prod.lookCode || '',
    story: prod.story || '',
    active: prod.active !== false,
    sortOrder: prod.sortOrder ?? 100,
  };
  render();
}

async function saveModaProduct(e) {
  if (e && e.preventDefault) e.preventDefault();
  if (!isVerifiedAdmin || !db || !currentUser || !editingProduct || savingProduct) return;

  const sku = String(editingProduct.sku || '').trim().toUpperCase();
  if (!/^[A-Z0-9-]{3,40}$/.test(sku)) {
    notice = { type: 'error', text: 'El SKU debe tener entre 3 y 40 caracteres usando solo letras mayúsculas, números y guiones (ej: GRV-D01-REM-NEG-01).' };
    render();
    return;
  }
  const existingConflict = editingProduct.isNew && getMergedAdminProducts().some((p) => p.sku === sku);
  if (existingConflict) {
    notice = { type: 'error', text: `Ya existe un producto con el SKU ${sku}. Elegí otro código o editalo desde la lista.` };
    render();
    return;
  }
  const name = String(editingProduct.name || '').trim().slice(0, 120);
  const item = String(editingProduct.item || '').trim().slice(0, 80);
  const color = String(editingProduct.color || '').trim().slice(0, 60);
  const category = PRODUCT_CATEGORIES[editingProduct.category] ? editingProduct.category : 'OTR';
  const price = Math.round(Number(editingProduct.price));
  const sortOrder = Math.max(0, Math.min(10000, Math.round(Number(editingProduct.sortOrder) || 100)));
  const lookCode = LOOK_CODES.includes(String(editingProduct.lookCode || '').toUpperCase())
    ? String(editingProduct.lookCode || '').toUpperCase()
    : '';
  const story = String(editingProduct.story || '').trim().slice(0, 600);

  if (!name || !item || !color) {
    notice = { type: 'error', text: 'Completá nombre, tipo de prenda y color.' };
    render();
    return;
  }
  if (!Number.isFinite(price) || price < 0 || price > 100000000) {
    notice = { type: 'error', text: 'Ingresá un precio válido en pesos argentinos.' };
    render();
    return;
  }

  const sizes = {};
  for (const [sz, qty] of Object.entries(editingProduct.sizes || {})) {
    const cleanSz = String(sz || '').trim().toUpperCase().slice(0, 8);
    const n = Math.round(Number(qty) || 0);
    if (cleanSz && n > 0) sizes[cleanSz] = Math.min(999, n);
  }
  const sizeCount = Object.keys(sizes).length;
  if (sizeCount < 1 || sizeCount > 10) {
    notice = { type: 'error', text: 'Agregá entre 1 y 10 talles con stock mayor a 0.' };
    render();
    return;
  }

  let finalPhoto = '';
  if (!pendingImageUpload) {
    const normalized = normalizePhotoInput(editingProduct.photo);
    if (normalized === null) {
      notice = { type: 'error', text: 'La URL de foto debe empezar con https://, /assets/ o ser un enlace de Google Drive válido (o subí un archivo desde tu dispositivo).' };
      render();
      return;
    }
    finalPhoto = normalized;
  }

  savingProduct = true;
  notice = null;
  render();
  let newImgId = '';
  const oldFsId = String(editingProduct.originalPhoto || '').startsWith('fs:')
    ? String(editingProduct.originalPhoto).slice(3)
    : '';

  try {
    const batch = writeBatch(db);
    if (pendingImageUpload) {
      newImgId = `img_${sku.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${Date.now().toString(36)}`.slice(0, 128);
      batch.set(doc(db, 'modaImages', newImgId), {
        dataUrl: pendingImageUpload.dataUrl,
        contentType: pendingImageUpload.contentType,
        updatedBy: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
      finalPhoto = `fs:${newImgId}`;
    }

    const payload = {
      sku,
      item,
      category,
      name,
      color,
      price,
      sizes,
      photo: finalPhoto,
      lookCode,
      story,
      active: editingProduct.active !== false,
      sortOrder,
      updatedBy: currentUser.uid,
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(db, 'modaProducts', sku), payload);

    if (oldFsId && finalPhoto !== `fs:${oldFsId}`) {
      batch.delete(doc(db, 'modaImages', oldFsId));
    }

    await batch.commit();

    if (newImgId && pendingImageUpload) {
      modaImageCache.set(newImgId, pendingImageUpload.dataUrl);
    }
    if (oldFsId && finalPhoto !== `fs:${oldFsId}`) {
      modaImageCache.delete(oldFsId);
    }

    const localEntry = { id: sku, ...payload, updatedAt: null };
    const idx = modaProductsRows.findIndex((r) => String(r.sku || r.id).toUpperCase() === sku);
    if (idx >= 0) modaProductsRows[idx] = localEntry;
    else modaProductsRows = [...modaProductsRows, localEntry];
    try { sessionStorage.removeItem('gravedad-catalog-cache-v1'); } catch {}

    const wasNew = editingProduct.isNew;
    editingProduct = null;
    pendingImageUpload = null;
    customSizeDraft = '';
    notice = {
      type: 'success',
      text: wasNew
        ? `Producto «${name}» agregado a la tienda de Moda.`
        : `Producto «${name}» actualizado en la tienda de Moda.`,
    };
  } catch (error) {
    console.error('Save product failed:', error?.code || '', error?.message || error);
    notice = {
      type: 'error',
      text: error?.code === 'permission-denied'
        ? 'No tenés permisos para guardar productos. Verificá que tu correo esté verificado y autorizado.'
        : 'No se pudo guardar el producto. Revisá los datos y tu conexión.',
    };
  } finally {
    savingProduct = false;
    render();
  }
}

async function toggleModaProductActive(prod) {
  if (!isVerifiedAdmin || !db || !currentUser || !prod) return;
  const nextActive = !prod.active;
  try {
    if (prod.hasOverride) {
      await updateDoc(doc(db, 'modaProducts', prod.sku), {
        active: nextActive,
        updatedBy: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
      modaProductsRows = modaProductsRows.map((r) =>
        String(r.sku || r.id).toUpperCase() === prod.sku ? { ...r, active: nextActive } : r
      );
    } else {
      const cleanSizes = {};
      for (const [sz, qty] of Object.entries(prod.sizes || {})) {
        const n = Math.round(Number(qty) || 0);
        if (sz && n > 0) cleanSizes[String(sz).slice(0, 8)] = Math.min(999, n);
      }
      if (!Object.keys(cleanSizes).length) cleanSizes.TU = 1;
      const payload = {
        sku: prod.sku,
        item: String(prod.item || 'Prenda').slice(0, 80),
        category: PRODUCT_CATEGORIES[prod.category] ? prod.category : 'OTR',
        name: String(prod.name || prod.sku).slice(0, 120),
        color: String(prod.color || '—').slice(0, 60),
        price: Math.max(0, Math.round(Number(prod.price) || 0)),
        sizes: cleanSizes,
        photo: String(prod.photo || '').slice(0, 500),
        lookCode: LOOK_CODES.includes(String(prod.lookCode || '')) ? String(prod.lookCode || '') : '',
        story: String(prod.story || '').slice(0, 600),
        active: nextActive,
        sortOrder: Math.max(0, Math.min(10000, Math.round(Number(prod.sortOrder) || 100))),
        updatedBy: currentUser.uid,
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'modaProducts', prod.sku), payload);
      modaProductsRows = [...modaProductsRows, { id: prod.sku, ...payload, updatedAt: null }];
    }
    try { sessionStorage.removeItem('gravedad-catalog-cache-v1'); } catch {}
    notice = {
      type: 'success',
      text: nextActive
        ? `«${prod.name}» ahora está visible en la tienda.`
        : `«${prod.name}» quedó oculto en la tienda.`,
    };
    render();
  } catch (error) {
    console.error('Toggle product failed:', error?.code || '', error?.message || error);
    notice = { type: 'error', text: 'No se pudo cambiar la visibilidad del producto.' };
    render();
  }
}

async function deleteOrRestoreModaProduct(prod) {
  if (!isVerifiedAdmin || !db || !prod) return;
  confirmDeleteProductSku = null;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'modaProducts', prod.sku));
    const imgId = !prod.isDefault && String(prod.photo || '').startsWith('fs:')
      ? String(prod.photo).slice(3)
      : '';
    if (imgId) {
      batch.delete(doc(db, 'modaImages', imgId));
    }
    await batch.commit();
    if (imgId) modaImageCache.delete(imgId);
    modaProductsRows = modaProductsRows.filter((r) => String(r.sku || r.id).toUpperCase() !== prod.sku);
    try { sessionStorage.removeItem('gravedad-catalog-cache-v1'); } catch {}
    notice = {
      type: 'success',
      text: prod.isDefault
        ? `Se restauró la versión original de «${prod.name}».`
        : `Producto «${prod.name}» eliminado.`,
    };
    render();
  } catch (error) {
    console.error('Delete product failed:', error?.code || '', error?.message || error);
    notice = { type: 'error', text: prod.isDefault ? 'No se pudo restaurar el producto.' : 'No se pudo eliminar el producto.' };
    render();
  }
}

function hydrateAdminProductThumbs(scope) {
  if (!scope) return;
  for (const img of scope.querySelectorAll('img[data-fs-img]')) {
    const id = img.getAttribute('data-fs-img');
    if (!id || img.dataset.loading) continue;
    img.dataset.loading = '1';
    loadModaImage(id).then((url) => {
      if (url) {
        img.src = url;
        img.removeAttribute('data-fs-img');
      }
    });
  }
}

async function setModaOrderStatus(id, status) {
  if (!isVerifiedAdmin || !db || !id) return;
  const prev = modaOrdersRows.find((o) => o.id === id);
  const prevStatus = prev?.status || 'pending';
  try {
    await updateDoc(doc(db, 'modaOrders', id), { status });
    if (prev && prevStatus !== status) {
      if (prevStatus === 'pending' && status !== 'pending') pendingOrderCount = Math.max(0, pendingOrderCount - 1);
      else if (prevStatus !== 'pending' && status === 'pending') pendingOrderCount += 1;
    }
    modaOrdersRows = modaOrdersRows.map((o) => (o.id === id ? { ...o, status } : o));
    notice = { type: 'success', text: 'Estado del pedido actualizado.' };
    render();
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, `modaOrders/${id}`);
    } catch {
      notice = { type: 'error', text: 'No se pudo actualizar el estado del pedido.' };
      render();
    }
  }
}

async function deleteModaOrder(id) {
  if (!isVerifiedAdmin || !db || !id) return;
  confirmDeleteOrderId = null;
  const prev = modaOrdersRows.find((o) => o.id === id);
  try {
    await deleteDoc(doc(db, 'modaOrders', id));
    if (prev && (prev.status || 'pending') === 'pending') pendingOrderCount = Math.max(0, pendingOrderCount - 1);
    modaOrdersRows = modaOrdersRows.filter((o) => o.id !== id);
    notice = { type: 'success', text: 'Pedido eliminado.' };
    render();
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.DELETE, `modaOrders/${id}`);
    } catch {
      notice = { type: 'error', text: 'No se pudo eliminar el pedido.' };
      render();
    }
  }
}

function exportModaOrdersCsv() {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = ['Codigo,Fecha,Estado,Cliente,Telefono,Email,Ciudad,Prendas,Subtotal,Descuento,Total,Notas'];
  for (const o of modaOrdersRows) {
    const itemsText = Array.isArray(o.items)
      ? o.items.map((it) => `${it.name || 'Prenda'} (${it.size || '—'}) x${it.qty || 1}`).join(' | ')
      : '';
    lines.push([
      esc(o.orderCode || o.id),
      esc(o.day || ''),
      esc(o.status || 'pending'),
      esc(o.customerName || ''),
      esc(o.customerPhone || ''),
      esc(o.customerEmail || ''),
      esc(o.customerCity || ''),
      esc(itemsText),
      esc(o.subtotal ?? 0),
      esc(o.discount ?? 0),
      esc(o.total ?? 0),
      esc(o.notes || ''),
    ].join(','));
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `pedidos-moda-${todayKey()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function computeModaStats() {
  const confirmedStatuses = new Set(['confirmed', 'shipped', 'delivered']);
  let confirmedRevenue = 0;
  let confirmedCount = 0;
  let activeRevenue = 0;
  let activeCount = 0;
  let pendingCount = 0;

  const salesByDay = {};
  const ordersByDay = {};
  const productSales = {};
  const customerMap = new Map();

  for (const o of modaOrdersRows) {
    const total = Number(o.total) || 0;
    const status = o.status || 'pending';
    const isConfirmed = confirmedStatuses.has(status);
    const isCancelled = status === 'cancelled';

    if (status === 'pending') pendingCount++;
    if (isConfirmed) {
      confirmedRevenue += total;
      confirmedCount++;
      if (o.day) salesByDay[o.day] = (salesByDay[o.day] || 0) + total;
    }
    if (!isCancelled) {
      activeRevenue += total;
      activeCount++;
      if (o.day) ordersByDay[o.day] = (ordersByDay[o.day] || 0) + 1;

      if (Array.isArray(o.items)) {
        for (const it of o.items) {
          const name = String(it?.name || 'Prenda').trim();
          const qty = Math.max(1, Number(it?.qty) || 1);
          const lineTotal = (Number(it?.price) || 0) * qty;
          if (!productSales[name]) productSales[name] = { name, qty: 0, revenue: 0 };
          productSales[name].qty += qty;
          productSales[name].revenue += lineTotal;
        }
      }
    }

    const phoneKey = normalizeWaNumber(o.customerPhone);
    const emailKey = String(o.customerEmail || '').trim().toLowerCase();
    const nameKey = String(o.customerName || 'Cliente').trim().toLowerCase();
    const custKey = phoneKey.length >= 6 ? `p:${phoneKey}` : emailKey ? `e:${emailKey}` : `n:${nameKey}`;

    let cust = customerMap.get(custKey);
    if (!cust) {
      cust = {
        name: String(o.customerName || 'Cliente'),
        phone: String(o.customerPhone || ''),
        email: String(o.customerEmail || ''),
        city: String(o.customerCity || ''),
        ordersCount: 0,
        confirmedCount: 0,
        totalSpent: 0,
        lastDay: String(o.day || ''),
        lastCode: String(o.orderCode || ''),
      };
      customerMap.set(custKey, cust);
    }
    cust.ordersCount++;
    if (isConfirmed) cust.confirmedCount++;
    if (!isCancelled) cust.totalSpent += total;
    if (!cust.email && o.customerEmail) cust.email = String(o.customerEmail);
    if (!cust.city && o.customerCity) cust.city = String(o.customerCity);
    if (String(o.day || '') > cust.lastDay) {
      cust.lastDay = String(o.day || '');
      cust.lastCode = String(o.orderCode || '');
    }
  }

  const avgTicket = confirmedCount > 0
    ? Math.round(confirmedRevenue / confirmedCount)
    : activeCount > 0
      ? Math.round(activeRevenue / activeCount)
      : 0;

  const customers = [...customerMap.values()].sort(
    (a, b) => b.totalSpent - a.totalSpent || b.ordersCount - a.ordersCount
  );

  const topProducts = Object.values(productSales)
    .sort((a, b) => b.revenue - a.revenue || b.qty - a.qty)
    .slice(0, 8);

  const modaEventTypes = new Set([
    'moda_view',
    'probador_view',
    'moda_product_open',
    'moda_add_bag',
    'moda_order_submit',
    'moda_wa_click',
  ]);
  const counts = {
    moda_view: 0,
    probador_view: 0,
    moda_product_open: 0,
    moda_add_bag: 0,
    moda_order_submit: 0,
    moda_wa_click: 0,
  };
  const trafficByDay = {};
  const viewedProducts = {};
  const modaSessions = new Set();
  const instagramVisits = new Set(analyticsRows
    .filter(r => r.eventType === 'moda_view' && r.label === 'Instagram · GRAVEDAD' && r.sessionId)
    .map(r => r.sessionId));

  for (const r of analyticsRows) {
    if (!modaEventTypes.has(r.eventType)) continue;
    counts[r.eventType] = (counts[r.eventType] || 0) + 1;
    if (r.sessionId) modaSessions.add(r.sessionId);
    if (r.day) trafficByDay[r.day] = (trafficByDay[r.day] || 0) + 1;
    if (r.eventType === 'moda_product_open' && r.label) {
      viewedProducts[r.label] = (viewedProducts[r.label] || 0) + 1;
    }
  }

  const last7DaysTraffic = [];
  const last7DaysSales = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const shortLabel = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    last7DaysTraffic.push({ key, label: shortLabel, count: trafficByDay[key] || 0 });
    last7DaysSales.push({
      key,
      label: shortLabel,
      revenue: salesByDay[key] || 0,
      orders: ordersByDay[key] || 0,
    });
  }

  const topViewed = Object.entries(viewedProducts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);

  const conversionBase = counts.moda_view > 0 ? counts.moda_view : modaSessions.size;
  const conversionPct = conversionBase > 0
    ? ((activeCount / conversionBase) * 100).toFixed(1).replace('.', ',')
    : '0';

  return {
    confirmedRevenue,
    confirmedCount,
    activeRevenue,
    activeCount,
    pendingCount,
    avgTicket,
    customers,
    topProducts,
    counts,
    modaViews: counts.moda_view,
    probadorViews: counts.probador_view,
    modaUniqueSessions: modaSessions.size,
    instagramSessions: instagramVisits.size,
    last7DaysTraffic,
    last7DaysSales,
    topViewed,
    conversionPct,
  };
}

async function saveSiteConfig() {
  if (!isVerifiedAdmin || !currentUser || !db) return;
  const sanitized = cloneConfig(draftConfig);
  const driveId = extractDriveId(sanitized.comicDriveId);
  if (!driveId) {
    notice = { type: 'error', text: 'El ID o enlace del PDF del cómic en Google Drive no es válido.' };
    render();
    return;
  }
  const folderUrl = isSafeHttpsUrl(sanitized.comicFolderUrl, ['drive.google.com'])
    ? sanitized.comicFolderUrl.trim()
    : DEFAULT_CONFIG.comicFolderUrl;

  if (sanitized.videos.length === 0) {
    notice = { type: 'error', text: 'Agregá al menos un video válido de YouTube.' };
    render();
    return;
  }
  if (sanitized.tracks.length === 0) {
    notice = { type: 'error', text: 'Agregá al menos una canción con un enlace o ID válido de Google Drive.' };
    render();
    return;
  }

  savingConfig = true;
  notice = { type: 'info', text: 'Guardando cambios…' };
  render();

  const payload = {
    heroEyebrow: sanitized.heroEyebrow.slice(0, 120),
    heroTitle: sanitized.heroTitle.slice(0, 120),
    heroSubtitle: sanitized.heroSubtitle.slice(0, 300),
    storyLabel: sanitized.storyLabel.slice(0, 80),
    storyTitle: sanitized.storyTitle.slice(0, 120),
    storyDesc: sanitized.storyDesc.slice(0, 500),
    comicTitle: sanitized.comicTitle.slice(0, 120),
    comicSubtitle: sanitized.comicSubtitle.slice(0, 160),
    comicDriveId: driveId.slice(0, 80),
    comicFolderUrl: folderUrl.slice(0, 240),
    bookTitle: sanitized.bookTitle.slice(0, 120),
    bookSubtitle: sanitized.bookSubtitle.slice(0, 160),
    footerNote: sanitized.footerNote.slice(0, 240),
    whatsappNumber: normalizeWaNumber(sanitized.whatsappNumber),
    whatsappMessage: sanitized.whatsappMessage.slice(0, 240),
    videos: sanitized.videos.slice(0, 20),
    tracks: sanitized.tracks.slice(0, 30),
    updatedBy: currentUser.uid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'siteConfig', 'main'), payload);
    liveConfig = cloneConfig(payload);
    draftConfig = cloneConfig(liveConfig);
    applySiteConfig(liveConfig);
    notice = { type: 'success', text: 'Cambios guardados y publicados en el sitio.' };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, 'siteConfig/main');
    } catch {
      notice = { type: 'error', text: 'No se pudieron guardar los cambios. Revisá tu sesión y los campos.' };
    }
  } finally {
    savingConfig = false;
    render();
  }
}

async function resetSiteConfig() {
  if (!isVerifiedAdmin || !db) return;
  savingConfig = true;
  confirmReset = false;
  notice = { type: 'info', text: 'Restaurando valores originales…' };
  render();
  try {
    await deleteDoc(doc(db, 'siteConfig', 'main'));
    liveConfig = cloneConfig(DEFAULT_CONFIG);
    draftConfig = cloneConfig(DEFAULT_CONFIG);
    applySiteConfig(liveConfig);
    notice = { type: 'success', text: 'El sitio volvió a los textos, videos y canciones originales.' };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.DELETE, 'siteConfig/main');
    } catch {
      notice = { type: 'error', text: 'No se pudo restaurar la configuración.' };
    }
  } finally {
    savingConfig = false;
    render();
  }
}

function exportAnalyticsCsv() {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = ['Fecha,Hora,Tipo,Seccion,Detalle,Sesion'];
  for (const r of analyticsRows) {
    const dt = r.createdAt?.toDate ? r.createdAt.toDate() : null;
    const hora = dt ? dt.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '';
    lines.push([esc(r.day), esc(hora), esc(r.eventType), esc(r.section), esc(r.label), esc(r.sessionId)].join(','));
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `analiticas-${todayKey()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function computeStats(rows) {
  const sessions = new Set();
  const byType = {};
  const bySection = {};
  const byDay = {};
  const trackPlays = {};

  for (const r of rows) {
    if (r.sessionId) sessions.add(r.sessionId);
    byType[r.eventType] = (byType[r.eventType] || 0) + 1;
    bySection[r.section] = (bySection[r.section] || 0) + 1;
    if (r.day) byDay[r.day] = (byDay[r.day] || 0) + 1;
    if (r.eventType === 'track_play' && r.label) {
      trackPlays[r.label] = (trackPlays[r.label] || 0) + 1;
    }
  }

  const last7Days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const shortLabel = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    last7Days.push({ key, label: shortLabel, count: byDay[key] || 0 });
  }

  const topTracks = Object.entries(trackPlays)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  return {
    totalEvents: rows.length,
    pageViews: byType.page_view || 0,
    uniqueSessions: sessions.size,
    trackPlaysCount: byType.track_play || 0,
    comicCount: (byType.comic_open || 0) + (byType.comic_download || 0) + (byType.comic_fullscreen || 0),
    bookCount: (byType.book_open || 0) + (byType.book_page || 0) + (byType.book_download || 0),
    videoCount: byType.video_open || 0,
    contactCount: byType.contact_prepare || 0,
    last7Days,
    topTracks,
    bySection,
  };
}

function renderAnalyticsTab() {
  if (analyticsLoading) {
    return el('p', { className: 'admin-muted', textContent: 'Cargando analíticas…' });
  }
  const s = computeStats(analyticsRows);
  const maxDay = Math.max(1, ...s.last7Days.map((d) => d.count));
  const maxTrack = Math.max(1, ...s.topTracks.map(([, c]) => c));
  const maxSec = Math.max(1, ...Object.values(s.bySection));

  const kpis = [
    ['Visitas', s.pageViews],
    ['Sesiones únicas', s.uniqueSessions],
    ['Reproducciones', s.trackPlaysCount],
    ['Cómic', s.comicCount],
    ['Libro', s.bookCount],
    ['Videos / Contacto', `${s.videoCount} / ${s.contactCount}`],
  ];

  const kpiGrid = el(
    'div',
    { className: 'admin-kpis' },
    kpis.map(([label, val]) =>
      el('div', { className: 'admin-kpi' }, [
        el('span', { className: 'admin-kpi-label', textContent: label }),
        el('strong', { className: 'admin-kpi-val', textContent: String(val) }),
      ])
    )
  );

  const chartCard = el('div', { className: 'admin-card' }, [
    el('h4', { textContent: 'Actividad · Últimos 7 días' }),
    el(
      'div',
      { className: 'admin-bars' },
      s.last7Days.map((d) => {
        const pct = Math.max(d.count > 0 ? 8 : 2, Math.round((d.count / maxDay) * 100));
        const fill = el('div', { className: 'admin-bar-fill' });
        fill.style.height = `${pct}%`;
        return el('div', { className: 'admin-bar-col' }, [
          el('span', { className: 'admin-bar-count', textContent: String(d.count) }),
          el('div', { className: 'admin-bar-track' }, fill),
          el('span', { className: 'admin-bar-label', textContent: d.label }),
        ]);
      })
    ),
  ]);

  const tracksCard = el('div', { className: 'admin-card' }, [
    el('h4', { textContent: 'Canciones más reproducidas' }),
    s.topTracks.length === 0
      ? el('p', { className: 'admin-muted', textContent: 'Todavía no hay reproducciones registradas.' })
      : el(
          'div',
          { className: 'admin-rank-list' },
          s.topTracks.map(([title, count]) => {
            const fill = el('div', { className: 'admin-rank-fill' });
            fill.style.width = `${Math.round((count / maxTrack) * 100)}%`;
            return el('div', { className: 'admin-rank-row' }, [
              el('div', { className: 'admin-rank-meta' }, [
                el('span', { textContent: title }),
                el('strong', { textContent: String(count) }),
              ]),
              el('div', { className: 'admin-rank-track' }, fill),
            ]);
          })
        ),
  ]);

  const sectionCard = el('div', { className: 'admin-card' }, [
    el('h4', { textContent: 'Interacciones por sección' }),
    el(
      'div',
      { className: 'admin-rank-list' },
      Object.entries(SECTION_LABELS).map(([key, label]) => {
        const count = s.bySection[key] || 0;
        const fill = el('div', { className: 'admin-rank-fill admin-rank-fill-alt' });
        fill.style.width = `${count ? Math.round((count / maxSec) * 100) : 0}%`;
        return el('div', { className: 'admin-rank-row' }, [
          el('div', { className: 'admin-rank-meta' }, [
            el('span', { textContent: label }),
            el('strong', { textContent: String(count) }),
          ]),
          el('div', { className: 'admin-rank-track' }, fill),
        ]);
      })
    ),
  ]);

  const recent = analyticsRows.slice(0, 15);
  const recentCard = el('div', { className: 'admin-card' }, [
    el('h4', { textContent: `Actividad reciente (${analyticsRows.length} eventos registrados)` }),
    recent.length === 0
      ? el('p', { className: 'admin-muted', textContent: 'Aún no hay eventos. Navegá o reproducí una canción para ver datos en vivo.' })
      : el('div', { className: 'admin-table-wrap' }, [
          el('table', { className: 'admin-table' }, [
            el('thead', {}, [
              el('tr', {}, [
                el('th', { textContent: 'Fecha' }),
                el('th', { textContent: 'Acción' }),
                el('th', { textContent: 'Sección' }),
                el('th', { textContent: 'Detalle' }),
              ]),
            ]),
            el(
              'tbody',
              {},
              recent.map((r) => {
                const dt = r.createdAt?.toDate ? r.createdAt.toDate() : null;
                const time = dt ? ` ${dt.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}` : '';
                return el('tr', {}, [
                  el('td', { textContent: `${r.day || ''}${time}` }),
                  el('td', { textContent: EVENT_LABELS[r.eventType] || r.eventType }),
                  el('td', { textContent: SECTION_LABELS[r.section] || r.section }),
                  el('td', { textContent: r.label || '—' }),
                ]);
              })
            ),
          ]),
        ]),
  ]);

  const toolbar = el('div', { className: 'admin-toolbar' }, [
    el('div', { className: 'admin-filter-bar' }, [7, 30, 90].map((d) =>
      el('button', {
        type: 'button',
        className: analyticsDays === d ? 'admin-filter-btn active' : 'admin-filter-btn',
        textContent: `Últimos ${d} días`,
        onclick: () => {
          analyticsDays = d;
          analyticsCursor = null;
          loadAnalytics({ append: false });
        },
      })
    )),
    el('button', {
      type: 'button',
      className: 'admin-btn-secondary',
      textContent: 'Actualizar datos',
      onclick: () => loadAnalytics({ append: false }),
    }),
    el('button', {
      type: 'button',
      className: 'admin-btn-secondary',
      textContent: 'Exportar CSV',
      disabled: analyticsRows.length === 0,
      onclick: () => exportAnalyticsCsv(),
    }),
  ]);

  const loadMoreBtn = analyticsHasMore
    ? el('div', { className: 'admin-toolbar' }, [
        el('button', {
          type: 'button',
          className: 'admin-btn-secondary',
          disabled: analyticsLoading,
          textContent: analyticsLoading ? 'Cargando…' : `Cargar más eventos (${analyticsRows.length} cargados)`,
          onclick: () => loadAnalytics({ append: true }),
        }),
      ])
    : null;

  return el('div', { className: 'admin-stack' }, [
    toolbar,
    kpiGrid,
    chartCard,
    el('div', { className: 'admin-two-col' }, [tracksCard, sectionCard]),
    recentCard,
    loadMoreBtn,
  ]);
}

function makeField(label, value, onInput, { textarea = false, maxLength = 240, placeholder = '' } = {}) {
  const input = textarea
    ? el('textarea', { maxLength, placeholder, rows: 3 })
    : el('input', { type: 'text', maxLength, placeholder });
  input.value = value;
  input.addEventListener('input', () => onInput(input.value));
  return el('label', { className: 'admin-field' }, [
    el('span', { textContent: label }),
    input,
  ]);
}

function renderEditorTab() {
  const textsCard = el('div', { className: 'admin-card' }, [
    el('h4', { textContent: 'Portada e Historia 01' }),
    el('div', { className: 'admin-form-grid' }, [
      makeField('Etiqueta portada', draftConfig.heroEyebrow, (v) => (draftConfig.heroEyebrow = v), { maxLength: 120 }),
      makeField('Título principal (usá salto de línea para dividir)', draftConfig.heroTitle, (v) => (draftConfig.heroTitle = v), { textarea: true, maxLength: 120 }),
      makeField('Subtítulo portada', draftConfig.heroSubtitle, (v) => (draftConfig.heroSubtitle = v), { maxLength: 300 }),
      makeField('Etiqueta Historia 01', draftConfig.storyLabel, (v) => (draftConfig.storyLabel = v), { maxLength: 80 }),
      makeField('Título Historia 01', draftConfig.storyTitle, (v) => (draftConfig.storyTitle = v), { maxLength: 120 }),
      makeField('Descripción Historia 01', draftConfig.storyDesc, (v) => (draftConfig.storyDesc = v), { textarea: true, maxLength: 500 }),
    ]),
  ]);

  const mediaCard = el('div', { className: 'admin-card' }, [
    el('h4', { textContent: 'Cómic, libro y pie de página' }),
    el('div', { className: 'admin-form-grid' }, [
      makeField('Título audiocomic (próximamente)', draftConfig.comicTitle, (v) => (draftConfig.comicTitle = v), { maxLength: 120 }),
      makeField('Subtítulo audiocomic', draftConfig.comicSubtitle, (v) => (draftConfig.comicSubtitle = v), { maxLength: 160 }),
      makeField('PDF cómic (ID o enlace de Google Drive)', draftConfig.comicDriveId, (v) => (draftConfig.comicDriveId = v), { maxLength: 180 }),
      makeField('Carpeta Drive del cómic (URL)', draftConfig.comicFolderUrl, (v) => (draftConfig.comicFolderUrl = v), { maxLength: 240 }),
      makeField('Título libro', draftConfig.bookTitle, (v) => (draftConfig.bookTitle = v), { maxLength: 120 }),
      makeField('Subtítulo libro', draftConfig.bookSubtitle, (v) => (draftConfig.bookSubtitle = v), { maxLength: 160 }),
      makeField('Texto legal del pie', draftConfig.footerNote, (v) => (draftConfig.footerNote = v), { maxLength: 240 }),
    ]),
  ]);

  const contactCard = el('div', { className: 'admin-card' }, [
    el('h4', { textContent: 'WhatsApp flotante y contacto' }),
    el('div', { className: 'admin-form-grid' }, [
      makeField('Número de WhatsApp (solo dígitos, con código de país)', draftConfig.whatsappNumber, (v) => (draftConfig.whatsappNumber = normalizeWaNumber(v)), { maxLength: 20, placeholder: '5491133672920' }),
      makeField('Mensaje inicial de WhatsApp', draftConfig.whatsappMessage, (v) => (draftConfig.whatsappMessage = v), { maxLength: 240, placeholder: 'Hola, te escribo desde La Gravedad de los Vivos.' }),
    ]),
    el('p', { className: 'admin-muted', textContent: `Los mensajes enviados desde el formulario se guardan en la pestaña Mensajes. Dejá el número vacío si querés ocultar el botón flotante.` }),
  ]);

  const videosCard = el('div', { className: 'admin-card' }, [
    el('div', { className: 'admin-card-head' }, [
      el('h4', { textContent: `Videos de YouTube (${draftConfig.videos.length}/20)` }),
      el('button', {
        type: 'button',
        className: 'admin-btn-secondary',
        disabled: draftConfig.videos.length >= 20,
        textContent: '+ Agregar video',
        onclick: () => {
          draftConfig.videos.push({
            label: `Historia ${String(draftConfig.videos.length + 1).padStart(2, '0')}`,
            title: 'Nuevo video',
            id: '',
          });
          render();
        },
      }),
    ]),
    el(
      'div',
      { className: 'admin-list-editor' },
      draftConfig.videos.map((v, idx) =>
        el('div', { className: 'admin-list-item' }, [
          makeField('Etiqueta', v.label, (val) => (draftConfig.videos[idx].label = val), { maxLength: 60 }),
          makeField('Título', v.title, (val) => (draftConfig.videos[idx].title = val), { maxLength: 120 }),
          makeField('URL o ID YouTube', v.id, (val) => (draftConfig.videos[idx].id = val), { maxLength: 160, placeholder: 'https://youtu.be/...' }),
          el('button', {
            type: 'button',
            className: 'admin-btn-danger',
            textContent: 'Quitar',
            onclick: () => {
              draftConfig.videos.splice(idx, 1);
              render();
            },
          }),
        ])
      )
    ),
  ]);

  const tracksCard = el('div', { className: 'admin-card' }, [
    el('div', { className: 'admin-card-head' }, [
      el('h4', { textContent: `Canciones (${draftConfig.tracks.length}/30)` }),
      el('button', {
        type: 'button',
        className: 'admin-btn-secondary',
        disabled: draftConfig.tracks.length >= 30,
        textContent: '+ Agregar canción',
        onclick: () => {
          draftConfig.tracks.push({
            num: String(draftConfig.tracks.length + 1).padStart(2, '0'),
            title: 'Nueva canción',
            duration: '3:00',
            id: '',
          });
          render();
        },
      }),
    ]),
    el(
      'div',
      { className: 'admin-list-editor' },
      draftConfig.tracks.map((t, idx) =>
        el('div', { className: 'admin-list-item admin-list-item-track' }, [
          makeField('N°', t.num, (val) => (draftConfig.tracks[idx].num = val), { maxLength: 8 }),
          makeField('Título', t.title, (val) => (draftConfig.tracks[idx].title = val), { maxLength: 120 }),
          makeField('Duración', t.duration, (val) => (draftConfig.tracks[idx].duration = val), { maxLength: 12 }),
          makeField('ID o URL Drive', t.id, (val) => (draftConfig.tracks[idx].id = val), { maxLength: 180, placeholder: 'https://drive.google.com/file/d/...' }),
          el('button', {
            type: 'button',
            className: 'admin-btn-danger',
            textContent: 'Quitar',
            onclick: () => {
              draftConfig.tracks.splice(idx, 1);
              render();
            },
          }),
        ])
      )
    ),
  ]);

  const actions = el('div', { className: 'admin-toolbar' }, [
    el('button', {
      type: 'button',
      className: 'admin-btn-primary',
      disabled: savingConfig,
      textContent: savingConfig ? 'Guardando…' : 'Guardar cambios',
      onclick: () => saveSiteConfig(),
    }),
    confirmReset
      ? el('div', { className: 'admin-inline-confirm' }, [
          el('span', { textContent: '¿Restaurar todos los textos, videos y canciones originales?' }),
          el('button', {
            type: 'button',
            className: 'admin-btn-danger',
            disabled: savingConfig,
            textContent: 'Sí, restaurar',
            onclick: () => resetSiteConfig(),
          }),
          el('button', {
            type: 'button',
            className: 'admin-btn-secondary',
            textContent: 'Cancelar',
            onclick: () => {
              confirmReset = false;
              render();
            },
          }),
        ])
      : el('button', {
          type: 'button',
          className: 'admin-btn-secondary',
          disabled: savingConfig,
          textContent: 'Restaurar originales',
          onclick: () => {
            confirmReset = true;
            render();
          },
        }),
  ]);

  return el('div', { className: 'admin-stack' }, [
    actions,
    contactCard,
    textsCard,
    mediaCard,
    videosCard,
    tracksCard,
  ]);
}

function renderMessagesTab() {
  if (messagesLoading) {
    return el('p', { className: 'admin-muted', textContent: 'Cargando mensajes…' });
  }

  const unreadCount = messagesRows.filter((m) => m.status === 'unread').length;
  const filtered =
    messageFilter === 'all' ? messagesRows : messagesRows.filter((m) => m.status === messageFilter);

  const filterDefs = [
    ['all', 'Todos'],
    ['unread', unreadMsgCount > 0 ? `Sin leer (${unreadMsgCount})` : 'Sin leer'],
    ['read', 'Leídos'],
    ['archived', 'Archivados'],
  ];

  const toolbar = el('div', { className: 'admin-toolbar' }, [
    el(
      'div',
      { className: 'admin-filter-bar' },
      filterDefs.map(([key, label]) =>
        el('button', {
          type: 'button',
          className: messageFilter === key ? 'admin-filter-btn active' : 'admin-filter-btn',
          textContent: label,
          onclick: () => {
            messageFilter = key;
            messagesCursor = null;
            loadMessages({ append: false });
          },
        })
      )
    ),
    el('button', {
      type: 'button',
      className: 'admin-btn-secondary',
      textContent: 'Actualizar',
      onclick: () => {
        badgesLoaded = false;
        loadAdminBadges();
        loadMessages({ append: false });
      },
    }),
  ]);

  if (filtered.length === 0) {
    return el('div', { className: 'admin-stack' }, [
      toolbar,
      el('p', {
        className: 'admin-muted',
        textContent:
          messagesRows.length === 0
            ? 'Todavía no recibiste mensajes en la casilla.'
            : 'No hay mensajes en esta vista.',
      }),
    ]);
  }

  const statusText = { unread: 'Sin leer', read: 'Leído', archived: 'Archivado' };

  const list = el(
    'div',
    { className: 'admin-msg-list' },
    filtered.map((m) => {
      const dt = m.createdAt?.toDate ? m.createdAt.toDate() : null;
      const dateStr = dt
        ? `${m.day || ''} · ${dt.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`
        : String(m.day || '');
      const replyHref = `mailto:${encodeURIComponent(String(m.email || ''))}?subject=${encodeURIComponent('Re: ' + String(m.subject || 'Consulta'))}`;

      const actionButtons = [
        el('a', {
          href: replyHref,
          className: 'admin-btn-primary',
          textContent: 'Responder por correo',
          style: 'text-decoration:none',
        }),
        el('button', {
          type: 'button',
          className: 'admin-btn-secondary',
          textContent: m.status === 'unread' ? 'Marcar como leído' : 'Marcar sin leer',
          onclick: () => setMessageStatus(m.id, m.status === 'unread' ? 'read' : 'unread'),
        }),
      ];

      if (m.status !== 'archived') {
        actionButtons.push(
          el('button', {
            type: 'button',
            className: 'admin-btn-secondary',
            textContent: 'Archivar',
            onclick: () => setMessageStatus(m.id, 'archived'),
          })
        );
      }

      if (confirmDeleteMsgId === m.id) {
        actionButtons.push(
          el('button', {
            type: 'button',
            className: 'admin-btn-danger',
            textContent: 'Confirmar borrado',
            onclick: () => deleteMessage(m.id),
          }),
          el('button', {
            type: 'button',
            className: 'admin-btn-secondary',
            textContent: 'Cancelar',
            onclick: () => {
              confirmDeleteMsgId = null;
              render();
            },
          })
        );
      } else {
        actionButtons.push(
          el('button', {
            type: 'button',
            className: 'admin-btn-danger',
            textContent: 'Eliminar',
            onclick: () => {
              confirmDeleteMsgId = m.id;
              render();
            },
          })
        );
      }

      return el(
        'article',
        { className: m.status === 'unread' ? 'admin-msg-card is-unread' : 'admin-msg-card' },
        [
          el('div', { className: 'admin-msg-top' }, [
            el('div', {}, [
              el('h4', { className: 'admin-msg-subject', textContent: m.subject || 'Sin asunto' }),
              el('div', { className: 'admin-msg-meta' }, [
                el('span', { textContent: m.name || 'Visitante' }),
                el('span', { 'aria-hidden': 'true', textContent: '·' }),
                el('a', { href: `mailto:${encodeURIComponent(String(m.email || ''))}`, textContent: m.email || '' }),
                el('span', { 'aria-hidden': 'true', textContent: '·' }),
                el('span', { textContent: dateStr }),
              ]),
            ]),
            el('span', {
              className: `admin-msg-state is-${m.status || 'unread'}`,
              textContent: statusText[m.status] || 'Sin leer',
            }),
          ]),
          el('p', { className: 'admin-msg-body', textContent: m.message || '' }),
          el('div', { className: 'admin-msg-actions' }, actionButtons),
        ]
      );
    })
  );

  const loadMoreMsgs = messagesHasMore
    ? el('div', { className: 'admin-toolbar' }, [
        el('button', {
          type: 'button',
          className: 'admin-btn-secondary',
          disabled: messagesLoading,
          textContent: messagesLoading ? 'Cargando…' : `Cargar más mensajes (${messagesRows.length} cargados)`,
          onclick: () => loadMessages({ append: true }),
        }),
      ])
    : null;

  return el('div', { className: 'admin-stack' }, [toolbar, list, loadMoreMsgs]);
}

function renderModaTab() {
  if (modaOrdersLoading && !modaOrdersLoaded) {
    return el('p', { className: 'admin-muted', textContent: 'Cargando pedidos y datos de Moda…' });
  }

  const ms = computeModaStats();

  const mergedProducts = getMergedAdminProducts();
  const activeProductsCount = mergedProducts.filter((p) => p.active).length;

  const subTabsBar = el('div', { className: 'admin-toolbar' }, [
    el('div', { className: 'admin-subtabs', role: 'tablist' }, [
      el('button', {
        type: 'button',
        role: 'tab',
        'aria-selected': String(modaSubTab === 'overview'),
        className: modaSubTab === 'overview' ? 'admin-subtab active' : 'admin-subtab',
        textContent: 'Resumen y tráfico',
        onclick: () => {
          modaSubTab = 'overview';
          render();
        },
      }),
      el('button', {
        type: 'button',
        role: 'tab',
        'aria-selected': String(modaSubTab === 'products'),
        className: modaSubTab === 'products' ? 'admin-subtab active' : 'admin-subtab',
        textContent: `Productos (${activeProductsCount})`,
        onclick: () => {
          modaSubTab = 'products';
          if (!modaProductsLoaded && !modaProductsLoading) loadModaProducts();
          render();
        },
      }),
      el('button', {
        type: 'button',
        role: 'tab',
        'aria-selected': String(modaSubTab === 'orders'),
        className: modaSubTab === 'orders' ? 'admin-subtab active' : 'admin-subtab',
        textContent: pendingOrderCount > 0 ? `Pedidos (${pendingOrderCount} pend.)` : `Pedidos (${modaOrdersRows.length})`,
        onclick: () => {
          modaSubTab = 'orders';
          if (!modaOrdersLoaded && !modaOrdersLoading) loadModaOrders();
          render();
        },
      }),
      el('button', {
        type: 'button',
        role: 'tab',
        'aria-selected': String(modaSubTab === 'customers'),
        className: modaSubTab === 'customers' ? 'admin-subtab active' : 'admin-subtab',
        textContent: `Clientes (${ms.customers.length})`,
        onclick: () => {
          modaSubTab = 'customers';
          if (!modaOrdersLoaded && !modaOrdersLoading) loadModaOrders();
          render();
        },
      }),
    ]),
    el('div', { className: 'admin-toolbar', style: 'margin:0' }, [
      el('button', {
        type: 'button',
        className: 'admin-btn-secondary',
        textContent: modaOrdersLoading || modaProductsLoading ? 'Actualizando…' : 'Actualizar',
        disabled: modaOrdersLoading || modaProductsLoading,
        onclick: () => {
          badgesLoaded = false;
          loadAdminBadges();
          if (modaSubTab === 'products') loadModaProducts({ append: false });
          else if (modaSubTab === 'orders' || modaSubTab === 'customers') loadModaOrders({ append: false });
          else {
            loadModaOrders({ append: false });
            loadAnalytics({ append: false });
          }
        },
      }),
      el('button', {
        type: 'button',
        className: 'admin-btn-secondary',
        textContent: 'Exportar pedidos CSV',
        disabled: modaOrdersRows.length === 0,
        onclick: () => exportModaOrdersCsv(),
      }),
      el('a', {
        className: 'admin-btn-secondary',
        textContent: 'Catálogo para Meta ↗',
        href: '/moda/instagram/catalogo.html',
        target: '_blank', rel: 'noopener',
      }),
    ]),
  ]);

  const kpis = [
    ['Ventas confirmadas', formatARS(ms.confirmedRevenue)],
    ['Total en curso', formatARS(ms.activeRevenue)],
    ['Ticket promedio', formatARS(ms.avgTicket)],
    ['Visitas Moda / Probador', `${ms.modaViews} / ${ms.probadorViews}`],
    ['Clientes únicos', String(ms.customers.length)],
    ['Conversión', `${ms.conversionPct}%`],
  ];

  const kpiGrid = el(
    'div',
    { className: 'admin-kpis' },
    kpis.map(([label, val]) =>
      el('div', { className: 'admin-kpi' }, [
        el('span', { className: 'admin-kpi-label', textContent: label }),
        el('strong', { className: 'admin-kpi-val', textContent: val }),
      ])
    )
  );

  if (modaSubTab === 'overview') {
    const maxTraffic = Math.max(1, ...ms.last7DaysTraffic.map((d) => d.count));
    const maxSales = Math.max(1, ...ms.last7DaysSales.map((d) => d.revenue));

    const trafficCard = el('div', { className: 'admin-card' }, [
      el('h4', { textContent: 'Ingresos a la web de Moda · Últimos 7 días' }),
      el(
        'div',
        { className: 'admin-bars' },
        ms.last7DaysTraffic.map((d) => {
          const pct = Math.max(d.count > 0 ? 8 : 2, Math.round((d.count / maxTraffic) * 100));
          const fill = el('div', { className: 'admin-bar-fill' });
          fill.style.height = `${pct}%`;
          return el('div', { className: 'admin-bar-col' }, [
            el('span', { className: 'admin-bar-count', textContent: String(d.count) }),
            el('div', { className: 'admin-bar-track' }, fill),
            el('span', { className: 'admin-bar-label', textContent: d.label }),
          ]);
        })
      ),
    ]);

    const salesCard = el('div', { className: 'admin-card' }, [
      el('h4', { textContent: 'Ventas confirmadas · Últimos 7 días' }),
      el(
        'div',
        { className: 'admin-bars' },
        ms.last7DaysSales.map((d) => {
          const pct = Math.max(d.revenue > 0 ? 10 : 2, Math.round((d.revenue / maxSales) * 100));
          const fill = el('div', { className: 'admin-bar-fill admin-bar-fill-sales' });
          fill.style.height = `${pct}%`;
          const shortVal = d.revenue > 0
            ? d.revenue >= 1000
              ? `$${Math.round(d.revenue / 1000)}k`
              : `$${d.revenue}`
            : '$0';
          return el('div', { className: 'admin-bar-col', title: `${d.label}: ${formatARS(d.revenue)} (${d.orders} pedidos)` }, [
            el('span', { className: 'admin-bar-count', textContent: shortVal }),
            el('div', { className: 'admin-bar-track' }, fill),
            el('span', { className: 'admin-bar-label', textContent: d.label }),
          ]);
        })
      ),
    ]);

    const funnelItems = [
      ['Visitas a Moda', ms.counts.moda_view],
      ['Sesiones desde Instagram', ms.instagramSessions],
      ['Visitas al Probador', ms.counts.probador_view],
      ['Prendas abiertas', ms.counts.moda_product_open],
      ['Agregadas a la bolsa', ms.counts.moda_add_bag],
      ['Pedidos registrados', ms.counts.moda_order_submit],
      ['Clics a WhatsApp', ms.counts.moda_wa_click],
    ];
    const maxFunnel = Math.max(1, ...funnelItems.map(([, c]) => c));
    const funnelCard = el('div', { className: 'admin-card' }, [
      el('h4', { textContent: `Embudo de Moda (${ms.modaUniqueSessions} sesiones únicas)` }),
      el(
        'div',
        { className: 'admin-rank-list' },
        funnelItems.map(([label, count]) => {
          const fill = el('div', { className: 'admin-rank-fill' });
          fill.style.width = `${count ? Math.round((count / maxFunnel) * 100) : 0}%`;
          return el('div', { className: 'admin-rank-row' }, [
            el('div', { className: 'admin-rank-meta' }, [
              el('span', { textContent: label }),
              el('strong', { textContent: String(count) }),
            ]),
            el('div', { className: 'admin-rank-track' }, fill),
          ]);
        })
      ),
    ]);

    const maxViewed = Math.max(1, ...ms.topViewed.map(([, c]) => c));
    const viewedCard = el('div', { className: 'admin-card' }, [
      el('h4', { textContent: 'Prendas más vistas' }),
      ms.topViewed.length === 0
        ? el('p', { className: 'admin-muted', textContent: 'Todavía no hay aperturas de prendas registradas.' })
        : el(
            'div',
            { className: 'admin-rank-list' },
            ms.topViewed.map(([label, count]) => {
              const fill = el('div', { className: 'admin-rank-fill admin-rank-fill-alt' });
              fill.style.width = `${Math.round((count / maxViewed) * 100)}%`;
              return el('div', { className: 'admin-rank-row' }, [
                el('div', { className: 'admin-rank-meta' }, [
                  el('span', { textContent: label }),
                  el('strong', { textContent: String(count) }),
                ]),
                el('div', { className: 'admin-rank-track' }, fill),
              ]);
            })
          ),
    ]);

    const maxProd = Math.max(1, ...ms.topProducts.map((p) => p.revenue));
    const soldCard = el('div', { className: 'admin-card' }, [
      el('h4', { textContent: 'Prendas más vendidas' }),
      ms.topProducts.length === 0
        ? el('p', { className: 'admin-muted', textContent: 'Todavía no hay ventas registradas.' })
        : el(
            'div',
            { className: 'admin-rank-list' },
            ms.topProducts.map((p) => {
              const fill = el('div', { className: 'admin-rank-fill admin-bar-fill-sales' });
              fill.style.width = `${Math.round((p.revenue / maxProd) * 100)}%`;
              return el('div', { className: 'admin-rank-row' }, [
                el('div', { className: 'admin-rank-meta' }, [
                  el('span', { textContent: `${p.name} · ${p.qty} u.` }),
                  el('strong', { textContent: formatARS(p.revenue) }),
                ]),
                el('div', { className: 'admin-rank-track' }, fill),
              ]);
            })
          ),
    ]);

    return el('div', { className: 'admin-stack' }, [
      subTabsBar,
      kpiGrid,
      el('div', { className: 'admin-two-col' }, [trafficCard, salesCard]),
      el('div', { className: 'admin-two-col' }, [funnelCard, viewedCard]),
      soldCard,
    ]);
  }

  if (modaSubTab === 'products') {
    const stackChildren = [subTabsBar];

    const topBar = el('div', { className: 'admin-card-head' }, [
      el('div', {}, [
        el('h4', { style: 'margin:0', textContent: `Catálogo de Moda (${activeProductsCount} activos / ${mergedProducts.length} total)` }),
        el('p', {
          className: 'admin-muted',
          style: 'font-size:12.5px;margin-top:3px',
          textContent: 'Los cambios se reflejan automáticamente en /moda/. Podés cargar fotos subiéndolas desde tu dispositivo o pegando una URL / enlace de Google Drive.',
        }),
      ]),
      el('button', {
        type: 'button',
        className: 'admin-btn-primary',
        textContent: '+ Nuevo producto',
        onclick: () => startNewProductDraft(),
      }),
    ]);
    stackChildren.push(topBar);

    if (editingProduct) {
      const draft = editingProduct;
      const skuInput = el('input', {
        type: 'text',
        value: draft.sku,
        disabled: !draft.isNew,
        maxLength: 40,
        placeholder: 'GRV-D01-REM-NEG-01',
      });
      skuInput.addEventListener('input', () => {
        draft.sku = skuInput.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
        if (skuInput.value !== draft.sku) skuInput.value = draft.sku;
      });

      const nameInput = el('input', { type: 'text', maxLength: 120, required: true, placeholder: 'Ej: Manual de la Oscuridad' });
      nameInput.value = draft.name;
      nameInput.addEventListener('input', () => { draft.name = nameInput.value; });

      const itemInput = el('input', { type: 'text', maxLength: 80, required: true, placeholder: 'Ej: Remera Oversize' });
      itemInput.value = draft.item;
      itemInput.addEventListener('input', () => { draft.item = itemInput.value; });

      const colorInput = el('input', { type: 'text', maxLength: 60, required: true, placeholder: 'Ej: Negro' });
      colorInput.value = draft.color;
      colorInput.addEventListener('input', () => { draft.color = colorInput.value; });

      const catSelect = el('select', {}, Object.entries(PRODUCT_CATEGORIES).map(([code, label]) =>
        el('option', { value: code, textContent: label })
      ));
      catSelect.value = draft.category;
      catSelect.addEventListener('change', () => { draft.category = catSelect.value; });

      const priceInput = el('input', { type: 'number', min: '0', max: '100000000', step: '100', required: true });
      priceInput.value = String(draft.price);
      priceInput.addEventListener('input', () => { draft.price = priceInput.value; });

      const orderInput = el('input', { type: 'number', min: '0', max: '10000', step: '10' });
      orderInput.value = String(draft.sortOrder);
      orderInput.addEventListener('input', () => { draft.sortOrder = orderInput.value; });

      const lookSelect = el('select', {}, LOOK_CODES.map((code) =>
        el('option', { value: code, textContent: code ? `Lookbook ${code}` : 'Ninguno (solo foto)' })
      ));
      lookSelect.value = draft.lookCode || '';
      lookSelect.addEventListener('change', () => { draft.lookCode = lookSelect.value; });

      const storyInput = el('textarea', { maxLength: 600, placeholder: 'Descripción opcional de la prenda o la estampa…' });
      storyInput.value = draft.story || '';
      storyInput.addEventListener('input', () => { draft.story = storyInput.value; });

      const photoInput = el('input', {
        type: 'text',
        maxLength: 500,
        placeholder: draft.photo && draft.photo.startsWith('fs:')
          ? 'Foto subida desde tu dispositivo (pegá una URL para reemplazarla)'
          : 'https://... o /assets/... o enlace de Google Drive',
      });
      photoInput.value = draft.photo && !draft.photo.startsWith('fs:') ? draft.photo : '';
      photoInput.addEventListener('input', () => {
        const val = photoInput.value;
        draft.photo = val === '' && draft.originalPhoto.startsWith('fs:') && !draft.clearedFsPhoto && !pendingImageUpload
          ? draft.originalPhoto
          : val;
        if (val.trim()) draft.clearedFsPhoto = false;
        if (pendingImageUpload) pendingImageUpload = null;
      });

      const fileInput = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/*', className: 'admin-prod-file-input' });
      fileInput.addEventListener('change', async () => {
        const f = fileInput.files && fileInput.files[0];
        if (!f) return;
        try {
          const compressed = await compressImageFile(f);
          pendingImageUpload = compressed;
          draft.clearedFsPhoto = false;
          notice = { type: 'info', text: `Foto lista para guardar (~${compressed.kb} KB). Tocá «Guardar producto» para publicarla.` };
        } catch (err) {
          notice = { type: 'error', text: err instanceof Error ? err.message : 'No se pudo cargar la imagen.' };
        }
        render();
      });

      const previewBox = el('div', { className: 'admin-upload-preview' });
      const previewSrc = pendingImageUpload?.dataUrl
        || (draft.photo && draft.photo.startsWith('fs:')
          ? (modaImageCache.get(draft.photo.slice(3)) || EMPTY_IMG_PLACEHOLDER)
          : resolveAdminThumbSrc(draft.photo));
      if (previewSrc) {
        const imgAttrs = { src: previewSrc, alt: draft.name || 'Vista previa' };
        if (!pendingImageUpload && draft.photo && draft.photo.startsWith('fs:') && !modaImageCache.has(draft.photo.slice(3))) {
          imgAttrs['data-fs-img'] = draft.photo.slice(3);
        }
        previewBox.append(el('img', imgAttrs));
      } else {
        previewBox.textContent = 'Sin foto';
      }

      const activeCheck = el('input', { type: 'checkbox' });
      activeCheck.checked = draft.active !== false;
      activeCheck.addEventListener('change', () => { draft.active = activeCheck.checked; });

      const sizeKeys = Object.keys(draft.sizes || {});
      const sizesGrid = el('div', { className: 'admin-sizes-grid' }, sizeKeys.map((sz) => {
        const qtyIn = el('input', { type: 'number', min: '0', max: '999', step: '1' });
        qtyIn.value = String(draft.sizes[sz] ?? 0);
        qtyIn.addEventListener('input', () => { draft.sizes[sz] = qtyIn.value; });
        return el('div', { className: 'admin-size-box' }, [
          el('div', { className: 'admin-size-head' }, [
            el('strong', { textContent: sz === 'TU' ? 'TU (único)' : sz }),
            sizeKeys.length > 1
              ? el('button', {
                  type: 'button',
                  className: 'admin-size-rm',
                  title: `Quitar talle ${sz}`,
                  textContent: '×',
                  onclick: () => {
                    delete draft.sizes[sz];
                    render();
                  },
                })
              : null,
          ]),
          qtyIn,
        ]);
      }));

      const quickAddBtns = STANDARD_SIZES.filter((sz) => !Object.prototype.hasOwnProperty.call(draft.sizes, sz)).map((sz) =>
        el('button', {
          type: 'button',
          className: 'admin-filter-btn',
          textContent: `+ ${sz}`,
          onclick: () => {
            if (Object.keys(draft.sizes).length >= 10) return;
            draft.sizes[sz] = 1;
            render();
          },
        })
      );

      const customSzIn = el('input', { type: 'text', maxLength: 8, placeholder: 'Otro (ej: 38)', style: 'width:110px;padding:6px 8px;font-size:12px;background:#111115;border:1px solid #3c3c45;border-radius:4px;color:#fff' });
      customSzIn.value = customSizeDraft;
      customSzIn.addEventListener('input', () => { customSizeDraft = customSzIn.value.toUpperCase(); });

      const form = el('form', { className: 'admin-card', onsubmit: (ev) => saveModaProduct(ev) }, [
        el('div', { className: 'admin-card-head' }, [
          el('h4', { textContent: draft.isNew ? 'Nuevo producto' : `Editando: ${draft.sku}` }),
          el('button', {
            type: 'button',
            className: 'admin-btn-secondary',
            textContent: 'Cancelar',
            onclick: () => {
              editingProduct = null;
              pendingImageUpload = null;
              render();
            },
          }),
        ]),
        el('div', { className: 'admin-form-grid' }, [
          el('label', { className: 'admin-field' }, [el('span', { textContent: 'SKU (código único) *' }), skuInput]),
          el('label', { className: 'admin-field' }, [el('span', { textContent: 'Nombre del modelo *' }), nameInput]),
          el('label', { className: 'admin-field' }, [el('span', { textContent: 'Categoría' }), catSelect]),
          el('label', { className: 'admin-field' }, [el('span', { textContent: 'Tipo de prenda *' }), itemInput]),
          el('label', { className: 'admin-field' }, [el('span', { textContent: 'Color *' }), colorInput]),
          el('label', { className: 'admin-field' }, [el('span', { textContent: 'Precio (ARS) *' }), priceInput]),
          el('label', { className: 'admin-field' }, [el('span', { textContent: 'Orden en el catálogo' }), orderInput]),
          el('label', { className: 'admin-field' }, [el('span', { textContent: 'Lookbook (sprites del book)' }), lookSelect]),
        ]),
        el('div', { className: 'admin-field' }, [
          el('span', { textContent: 'Talles y stock disponible' }),
          sizesGrid,
          el('div', { className: 'admin-toolbar', style: 'margin-top:6px' }, [
            ...quickAddBtns,
            customSzIn,
            el('button', {
              type: 'button',
              className: 'admin-filter-btn',
              textContent: 'Agregar talle',
              onclick: () => {
                const sz = customSizeDraft.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
                if (!sz || Object.keys(draft.sizes).length >= 10) return;
                draft.sizes[sz] = 1;
                customSizeDraft = '';
                render();
              },
            }),
          ]),
        ]),
        el('div', { className: 'admin-field' }, [
          el('span', { textContent: 'Foto de la prenda' }),
          el('div', { className: 'admin-upload-row' }, [
            previewBox,
            el('div', { style: 'flex:1;min-width:220px;display:flex;flex-direction:column;gap:8px' }, [
              photoInput,
              el('div', { className: 'admin-toolbar' }, [
                el('button', {
                  type: 'button',
                  className: 'admin-btn-secondary',
                  textContent: pendingImageUpload ? `Cambiar foto (~${pendingImageUpload.kb} KB)` : 'Subir foto desde mi dispositivo',
                  onclick: () => fileInput.click(),
                }),
                fileInput,
                (pendingImageUpload || draft.photo)
                  ? el('button', {
                      type: 'button',
                      className: 'admin-btn-danger',
                      textContent: 'Quitar foto',
                      onclick: () => {
                        pendingImageUpload = null;
                        draft.photo = '';
                        draft.clearedFsPhoto = true;
                        render();
                      },
                    })
                  : null,
              ]),
            ]),
          ]),
        ]),
        el('label', { className: 'admin-field' }, [el('span', { textContent: 'Descripción / historia (opcional)' }), storyInput]),
        el('label', { className: 'admin-check-label' }, [
          activeCheck,
          el('span', { textContent: 'Visible en la tienda de Moda' }),
        ]),
        el('div', { className: 'admin-toolbar' }, [
          el('button', {
            type: 'submit',
            className: 'admin-btn-primary',
            disabled: savingProduct,
            textContent: savingProduct ? 'Guardando…' : 'Guardar producto',
          }),
          el('button', {
            type: 'button',
            className: 'admin-btn-secondary',
            disabled: savingProduct,
            textContent: 'Cancelar',
            onclick: () => {
              editingProduct = null;
              pendingImageUpload = null;
              render();
            },
          }),
        ]),
      ]);
      stackChildren.push(form);
    }

    const listHost = el('div');

    const populateProductList = () => {
      listHost.textContent = '';
      const needle = modaProdSearch.trim().toLowerCase();
      const visibleProducts = mergedProducts.filter((p) => {
        if (modaProdFilter === 'hidden' && p.active) return false;
        if (modaProdFilter !== 'all' && modaProdFilter !== 'hidden' && p.category !== modaProdFilter) return false;
        if (!needle) return true;
        return `${p.sku} ${p.name} ${p.item} ${p.color}`.toLowerCase().includes(needle);
      });

      if (modaProductsLoading && !modaProductsLoaded) {
        listHost.append(el('p', { className: 'admin-muted', textContent: 'Cargando catálogo de productos…' }));
        return;
      }
      if (visibleProducts.length === 0) {
        listHost.append(el('p', { className: 'admin-muted', textContent: 'No hay productos que coincidan con el filtro.' }));
        return;
      }

      const listEl = el('div', { className: 'admin-prod-list' }, visibleProducts.map((p) => {
        const thumb = el('div', { className: 'admin-prod-thumb' });
        if (p.photo) {
          if (p.photo.startsWith('fs:')) {
            const imgId = p.photo.slice(3);
            const cached = modaImageCache.get(imgId);
            const attrs = { src: cached || EMPTY_IMG_PLACEHOLDER, alt: p.name };
            if (!cached) attrs['data-fs-img'] = imgId;
            thumb.append(el('img', attrs));
          } else {
            thumb.append(el('img', { src: resolveAdminThumbSrc(p.photo), alt: p.name, loading: 'lazy' }));
          }
        } else {
          thumb.textContent = p.lookCode ? `Book\n${p.lookCode}` : 'Sin foto';
        }

        const totalStock = Object.values(p.sizes || {}).reduce((s, q) => s + Math.max(0, Math.round(Number(q) || 0)), 0);
        const sizeStr = Object.entries(p.sizes || {}).map(([sz, q]) => `${sz}:${q}`).join(' · ');

        const actionBtns = [
          el('button', {
            type: 'button',
            className: 'admin-btn-secondary',
            textContent: 'Editar',
            onclick: () => startEditProductDraft(p),
          }),
          el('button', {
            type: 'button',
            className: 'admin-btn-secondary',
            textContent: p.active ? 'Ocultar' : 'Mostrar',
            onclick: () => toggleModaProductActive(p),
          }),
        ];

        if (p.hasOverride) {
          if (confirmDeleteProductSku === p.sku) {
            actionBtns.push(
              el('button', {
                type: 'button',
                className: 'admin-btn-danger',
                textContent: p.isDefault ? 'Confirmar restauración' : 'Confirmar borrado',
                onclick: () => deleteOrRestoreModaProduct(p),
              }),
              el('button', {
                type: 'button',
                className: 'admin-btn-secondary',
                textContent: 'Cancelar',
                onclick: () => {
                  confirmDeleteProductSku = null;
                  render();
                },
              })
            );
          } else {
            actionBtns.push(
              el('button', {
                type: 'button',
                className: 'admin-btn-danger',
                textContent: p.isDefault ? 'Restaurar' : 'Eliminar',
                onclick: () => {
                  confirmDeleteProductSku = p.sku;
                  render();
                },
              })
            );
          }
        }

        return el('article', { className: p.active ? 'admin-prod-row' : 'admin-prod-row is-hidden' }, [
          thumb,
          el('div', { className: 'admin-prod-info' }, [
            el('div', { className: 'admin-prod-title' }, [
              el('span', { textContent: p.name }),
              el('span', {
                className: p.active ? 'admin-prod-state' : 'admin-prod-state is-hidden',
                textContent: p.active ? 'Activo' : 'Oculto',
              }),
              p.isCustom ? el('span', { className: 'admin-prod-badge', textContent: 'Nuevo' }) : null,
              p.isDefault && p.hasOverride ? el('span', { className: 'admin-prod-badge', textContent: 'Editado' }) : null,
            ]),
            el('div', { className: 'admin-prod-meta' }, [
              el('span', { textContent: p.sku }),
              el('span', { textContent: `${p.item} · ${p.color}` }),
              el('strong', { style: 'color:#eee', textContent: formatARS(p.price) }),
            ]),
            el('div', { className: 'admin-prod-meta' }, [
              el('span', { textContent: `Stock: ${totalStock} (${sizeStr || 'sin talles'})` }),
            ]),
          ]),
          el('div', { className: 'admin-prod-actions' }, actionBtns),
        ]);
      }));
      listHost.append(listEl);
      hydrateAdminProductThumbs(listHost);
    };

    const searchIn = el('input', {
      type: 'search',
      placeholder: 'Buscar por nombre, SKU o color…',
      style: 'max-width:260px;padding:7px 10px;font-size:13px;background:#111115;border:1px solid #35353f;border-radius:4px;color:#fff',
    });
    searchIn.value = modaProdSearch;
    searchIn.addEventListener('input', () => {
      modaProdSearch = searchIn.value;
      populateProductList();
    });

    const hiddenCount = mergedProducts.filter((p) => !p.active).length;
    const catFilters = [
      ['all', `Todos (${mergedProducts.length})`],
      ...Object.entries(PRODUCT_CATEGORIES).map(([c, label]) => [c, `${label} (${mergedProducts.filter((p) => p.category === c).length})`]),
      ...(hiddenCount > 0 ? [['hidden', `Ocultos (${hiddenCount})`]] : []),
    ];

    const filterRow = el('div', { className: 'admin-toolbar', style: 'justify-content:space-between' }, [
      el('div', { className: 'admin-filter-bar' }, catFilters.map(([key, label]) =>
        el('button', {
          type: 'button',
          className: modaProdFilter === key ? 'admin-filter-btn active' : 'admin-filter-btn',
          textContent: label,
          onclick: () => {
            modaProdFilter = key;
            render();
          },
        })
      )),
      searchIn,
    ]);
    stackChildren.push(filterRow);
    populateProductList();
    stackChildren.push(listHost);
    if (modaProductsHasMore) {
      stackChildren.push(
        el('div', { className: 'admin-toolbar' }, [
          el('button', {
            type: 'button',
            className: 'admin-btn-secondary',
            disabled: modaProductsLoading,
            textContent: modaProductsLoading ? 'Cargando…' : `Cargar más productos (${modaProductsRows.length} guardados cargados)`,
            onclick: () => loadModaProducts({ append: true }),
          }),
        ])
      );
    }

    const wrap = el('div', { className: 'admin-stack' }, stackChildren);
    requestAnimationFrame(() => hydrateAdminProductThumbs(wrap));
    return wrap;
  }

  if (modaSubTab === 'orders') {
    const statusLabels = {
      pending: 'Pendiente',
      confirmed: 'Confirmado',
      shipped: 'Enviado',
      delivered: 'Entregado',
      cancelled: 'Cancelado',
    };
    const filterDefs = [
      ['all', 'Todos'],
      ['pending', pendingOrderCount > 0 ? `Pendientes (${pendingOrderCount})` : 'Pendientes'],
      ['confirmed', 'Confirmados'],
      ['shipped', 'Enviados'],
      ['delivered', 'Entregados'],
      ['cancelled', 'Cancelados'],
    ];
    const filtered = modaOrderFilter === 'all'
      ? modaOrdersRows
      : modaOrdersRows.filter((o) => (o.status || 'pending') === modaOrderFilter);

    const filterBar = el(
      'div',
      { className: 'admin-filter-bar' },
      filterDefs.map(([key, label]) =>
        el('button', {
          type: 'button',
          className: modaOrderFilter === key ? 'admin-filter-btn active' : 'admin-filter-btn',
          textContent: label,
          onclick: () => {
            modaOrderFilter = key;
            modaOrdersCursor = null;
            loadModaOrders({ append: false });
          },
        })
      )
    );

    if (filtered.length === 0) {
      return el('div', { className: 'admin-stack' }, [
        subTabsBar,
        kpiGrid,
        filterBar,
        el('p', {
          className: 'admin-muted',
          textContent: modaOrdersRows.length === 0
            ? 'Todavía no hay pedidos registrados desde la tienda de Moda.'
            : 'No hay pedidos con este estado.',
        }),
      ]);
    }

    const orderList = el(
      'div',
      { className: 'admin-msg-list' },
      filtered.map((o) => {
        const status = o.status || 'pending';
        const dt = o.createdAt?.toDate ? o.createdAt.toDate() : null;
        const dateStr = dt
          ? `${o.day || ''} · ${dt.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`
          : String(o.day || '');
        const waHref = buildCustomerWaUrl(
          o.customerPhone,
          `Hola ${o.customerName || ''}, te escribimos por tu pedido ${o.orderCode || ''} en La Gravedad de los Vivos.`
        );
        const mailHref = o.customerEmail
          ? `mailto:${encodeURIComponent(String(o.customerEmail))}?subject=${encodeURIComponent(`Pedido ${o.orderCode || ''} · La Gravedad de los Vivos`)}`
          : '';

        const itemsBox = el(
          'div',
          { className: 'admin-order-items' },
          (Array.isArray(o.items) ? o.items : []).map((it) =>
            el('div', { className: 'admin-order-item' }, [
              el('span', { textContent: `${it.name || 'Prenda'} · Talle ${it.size || '—'} × ${it.qty || 1}` }),
              el('strong', { textContent: formatARS((Number(it.price) || 0) * (Number(it.qty) || 1)) }),
            ])
          )
        );

        const totalsRow = el('div', { className: 'admin-order-totals' }, [
          el('span', { textContent: `Subtotal: ${formatARS(o.subtotal)}` }),
          Number(o.discount) > 0 ? el('span', { textContent: `Descuento: −${formatARS(o.discount)}` }) : null,
          el('strong', { textContent: `Total: ${formatARS(o.total)}` }),
        ]);

        const metaParts = [
          el('span', { textContent: o.customerName || 'Cliente' }),
          o.customerPhone ? el('span', { 'aria-hidden': 'true', textContent: '·' }) : null,
          o.customerPhone ? el('span', { textContent: o.customerPhone }) : null,
          o.customerEmail ? el('span', { 'aria-hidden': 'true', textContent: '·' }) : null,
          o.customerEmail
            ? el('a', { href: mailHref, textContent: o.customerEmail })
            : null,
          o.customerCity ? el('span', { 'aria-hidden': 'true', textContent: '·' }) : null,
          o.customerCity ? el('span', { textContent: o.customerCity }) : null,
          el('span', { 'aria-hidden': 'true', textContent: '·' }),
          el('span', { textContent: dateStr }),
        ];

        const actions = [];
        if (waHref) {
          actions.push(
            el('a', {
              href: waHref,
              target: '_blank',
              rel: 'noopener noreferrer',
              className: 'admin-btn-primary',
              textContent: 'WhatsApp ↗',
              style: 'text-decoration:none',
            })
          );
        }
        if (mailHref) {
          actions.push(
            el('a', {
              href: mailHref,
              className: 'admin-btn-secondary',
              textContent: 'Email',
              style: 'text-decoration:none',
            })
          );
        }

        if (status === 'pending') {
          actions.push(
            el('button', {
              type: 'button',
              className: 'admin-btn-secondary',
              textContent: 'Confirmar',
              onclick: () => setModaOrderStatus(o.id, 'confirmed'),
            })
          );
        }
        if (status === 'confirmed') {
          actions.push(
            el('button', {
              type: 'button',
              className: 'admin-btn-secondary',
              textContent: 'Marcar enviado',
              onclick: () => setModaOrderStatus(o.id, 'shipped'),
            })
          );
        }
        if (status === 'shipped') {
          actions.push(
            el('button', {
              type: 'button',
              className: 'admin-btn-secondary',
              textContent: 'Marcar entregado',
              onclick: () => setModaOrderStatus(o.id, 'delivered'),
            })
          );
        }
        if (status !== 'cancelled' && status !== 'delivered') {
          actions.push(
            el('button', {
              type: 'button',
              className: 'admin-btn-secondary',
              textContent: 'Cancelar',
              onclick: () => setModaOrderStatus(o.id, 'cancelled'),
            })
          );
        }
        if (status !== 'pending') {
          actions.push(
            el('button', {
              type: 'button',
              className: 'admin-btn-secondary',
              textContent: 'Volver a pendiente',
              onclick: () => setModaOrderStatus(o.id, 'pending'),
            })
          );
        }

        if (confirmDeleteOrderId === o.id) {
          actions.push(
            el('button', {
              type: 'button',
              className: 'admin-btn-danger',
              textContent: 'Confirmar borrado',
              onclick: () => deleteModaOrder(o.id),
            }),
            el('button', {
              type: 'button',
              className: 'admin-btn-secondary',
              textContent: 'No borrar',
              onclick: () => {
                confirmDeleteOrderId = null;
                render();
              },
            })
          );
        } else {
          actions.push(
            el('button', {
              type: 'button',
              className: 'admin-btn-danger',
              textContent: 'Eliminar',
              onclick: () => {
                confirmDeleteOrderId = o.id;
                render();
              },
            })
          );
        }

        return el(
          'article',
          { className: status === 'pending' ? 'admin-msg-card is-unread' : 'admin-msg-card' },
          [
            el('div', { className: 'admin-msg-top' }, [
              el('div', {}, [
                el('h4', { className: 'admin-msg-subject', textContent: `Pedido ${o.orderCode || o.id}` }),
                el('div', { className: 'admin-msg-meta' }, metaParts),
              ]),
              el('span', {
                className: `admin-order-state is-${status}`,
                textContent: statusLabels[status] || status,
              }),
            ]),
            itemsBox,
            totalsRow,
            o.notes ? el('p', { className: 'admin-msg-body', textContent: `Notas: ${o.notes}` }) : null,
            el('div', { className: 'admin-msg-actions' }, actions),
          ]
        );
      })
    );

    const loadMoreOrders = modaOrdersHasMore
      ? el('div', { className: 'admin-toolbar' }, [
          el('button', {
            type: 'button',
            className: 'admin-btn-secondary',
            disabled: modaOrdersLoading,
            textContent: modaOrdersLoading ? 'Cargando…' : `Cargar más pedidos (${modaOrdersRows.length} cargados)`,
            onclick: () => loadModaOrders({ append: true }),
          }),
        ])
      : null;

    return el('div', { className: 'admin-stack' }, [subTabsBar, kpiGrid, filterBar, orderList, loadMoreOrders]);
  }

  // Customers subtab
  const customersCard = el('div', { className: 'admin-card' }, [
    el('h4', { textContent: `Clientes registrados (${ms.customers.length})` }),
    ms.customers.length === 0
      ? el('p', { className: 'admin-muted', textContent: 'Todavía no hay datos de clientes. Aparecen automáticamente al recibir pedidos desde la bolsa de Moda.' })
      : el('div', { className: 'admin-table-wrap' }, [
          el('table', { className: 'admin-table' }, [
            el('thead', {}, [
              el('tr', {}, [
                el('th', { textContent: 'Cliente' }),
                el('th', { textContent: 'WhatsApp / Tel' }),
                el('th', { textContent: 'Email' }),
                el('th', { textContent: 'Ciudad' }),
                el('th', { textContent: 'Pedidos' }),
                el('th', { textContent: 'Total' }),
                el('th', { textContent: 'Último pedido' }),
              ]),
            ]),
            el(
              'tbody',
              {},
              ms.customers.map((c) => {
                const wa = buildCustomerWaUrl(c.phone, `Hola ${c.name}, te escribimos de La Gravedad de los Vivos.`);
                return el('tr', {}, [
                  el('td', { textContent: c.name }),
                  el('td', {}, wa
                    ? [el('a', { href: wa, target: '_blank', rel: 'noopener noreferrer', style: 'color:#86efac', textContent: c.phone })]
                    : [document.createTextNode(c.phone || '—')]),
                  el('td', {}, c.email
                    ? [el('a', { href: `mailto:${encodeURIComponent(c.email)}`, style: 'color:#ccc', textContent: c.email })]
                    : [document.createTextNode('—')]),
                  el('td', { textContent: c.city || '—' }),
                  el('td', { textContent: `${c.ordersCount} (${c.confirmedCount} conf.)` }),
                  el('td', { textContent: formatARS(c.totalSpent) }),
                  el('td', { textContent: c.lastDay ? `${c.lastDay}${c.lastCode ? ` · ${c.lastCode}` : ''}` : '—' }),
                ]);
              })
            ),
          ]),
        ]),
  ]);

  return el('div', { className: 'admin-stack' }, [subTabsBar, kpiGrid, customersCard]);
}

function render() {
  const root = document.getElementById('adminDock');
  if (!root) return;
  root.textContent = '';

  const toggleBar = el('div', { className: 'admin-entry-bar' }, [
    el('button', {
      type: 'button',
      className: 'quiet-btn admin-entry-btn',
      textContent: adminOpen ? 'Cerrar administración ×' : 'Administración',
      onclick: () => {
        adminOpen = !adminOpen;
        if (adminOpen && isVerifiedAdmin) {
          ensureTabDataLoaded(activeTab);
        }
        render();
      },
    }),
  ]);
  root.append(toggleBar);

  if (!adminOpen) return;

  const panel = el('div', { className: 'admin-panel' });

  if (notice) {
    panel.append(
      el('div', { className: `admin-notice admin-notice-${notice.type}`, role: 'status' }, notice.text)
    );
  }

  if (!currentUser) {
    const actions = [];
    if (!authReady && !initError) {
      actions.push(
        el('p', {
          className: 'admin-muted',
          textContent: 'Conectando con el servicio de acceso…',
        })
      );
    } else if (initError) {
      actions.push(
        el('div', { className: 'admin-notice admin-notice-error', role: 'alert' }, initError),
        el('button', {
          type: 'button',
          className: 'admin-btn-secondary',
          textContent: 'Reintentar conexión',
          onclick: () => init(),
        })
      );
    } else {
      const emailInput = el('input', {
        type: 'email',
        name: 'adminEmail',
        autocomplete: 'email',
        placeholder: 'adriangonzalezservicios@gmail.com',
        required: true,
        maxLength: 200,
      });
      emailInput.value = adminEmailDraft;
      emailInput.addEventListener('input', () => {
        adminEmailDraft = emailInput.value;
      });

      const passInput = el('input', {
        type: 'password',
        name: 'adminPassword',
        autocomplete: 'current-password',
        placeholder: 'Tu contraseña',
        required: true,
        maxLength: 200,
      });
      passInput.value = adminPasswordDraft;
      passInput.addEventListener('input', () => {
        adminPasswordDraft = passInput.value;
      });

      const emailForm = el('form', { className: 'admin-auth-form', onsubmit: (e) => startEmailSignIn(e) }, [
        el('label', { className: 'admin-field' }, [
          el('span', { textContent: 'Correo electrónico' }),
          emailInput,
        ]),
        el('label', { className: 'admin-field' }, [
          el('span', { textContent: 'Contraseña' }),
          passInput,
        ]),
        el('div', { className: 'admin-toolbar' }, [
          el('button', {
            type: 'submit',
            className: 'admin-btn-primary',
            disabled: authBusy,
            textContent: authBusy ? 'Ingresando…' : 'Ingresar con correo',
          }),
          el('button', {
            type: 'button',
            className: 'admin-auth-link-btn',
            disabled: authBusy,
            textContent: 'Crear o restablecer contraseña',
            onclick: () => requestPasswordReset(),
          }),
        ]),
      ]);

      actions.push(
        emailForm,
        el('div', { className: 'admin-auth-divider', textContent: 'o también' }),
        el('div', { className: 'admin-toolbar' }, [
          el('button', {
            type: 'button',
            className: 'admin-btn-secondary',
            disabled: authBusy,
            textContent: authBusy ? 'Abriendo Google…' : 'Ingresar con Google',
            onclick: () => startAdminSignIn(),
          }),
          notice?.type === 'error'
            ? el('a', {
                href: '/arte/?admin=1#admin',
                target: '_blank',
                rel: 'noopener noreferrer',
                className: 'admin-btn-secondary',
                textContent: 'Abrir en pestaña nueva ↗',
                style: 'text-decoration:none',
              })
            : null,
        ])
      );
    }

    if (initError) {
      actions.push(
        el('a', {
          href: '/arte/?admin=1#admin',
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'admin-btn-secondary',
          textContent: 'Abrir en pestaña nueva ↗',
          style: 'text-decoration:none',
        })
      );
    }

    panel.append(
      el('div', { className: 'admin-auth-box' }, [
        el('small', { textContent: 'PANEL PRIVADO' }),
        el('h3', { textContent: 'Administración y analíticas' }),
        el('p', {
          className: 'admin-muted',
          textContent: 'Ingresá con tu correo y contraseña (sin ventanas emergentes de Google) o usá el botón de Google.',
        }),
        ...actions,
      ])
    );
    root.append(panel);
    return;
  }

  if (!isVerifiedAdmin) {
    const unverified = !currentUser.emailVerified;
    const reasonText = unverified
      ? `La cuenta ${currentUser.email || 'actual'} todavía no tiene el correo verificado. Verificalo desde el enlace en tu email para habilitar el acceso.`
      : `Sesión iniciada como ${currentUser.email || 'usuario'}. Este panel solo está disponible para las cuentas administradoras autorizadas.`;
    const buttons = [];
    if (unverified) {
      buttons.push(
        el('button', {
          type: 'button',
          className: 'admin-btn-primary',
          disabled: authBusy,
          textContent: 'Ya verifiqué mi correo',
          onclick: () => refreshCurrentUserVerification(),
        }),
        el('button', {
          type: 'button',
          className: 'admin-btn-secondary',
          disabled: authBusy,
          textContent: 'Reenviar verificación',
          onclick: () => resendVerificationEmail(),
        })
      );
    } else {
      buttons.push(
        el('button', {
          type: 'button',
          className: 'admin-btn-primary',
          disabled: authBusy,
          textContent: 'Cambiar de cuenta Google',
          onclick: () => startAdminSignIn(),
        })
      );
    }
    buttons.push(
      el('button', {
        type: 'button',
        className: 'admin-btn-secondary',
        textContent: 'Cerrar sesión',
        onclick: () => signOut(auth),
      })
    );
    panel.append(
      el('div', { className: 'admin-auth-box' }, [
        el('small', { textContent: 'ACCESO RESTRINGIDO' }),
        el('h3', { textContent: unverified ? 'Falta verificar tu correo' : 'Cuenta no autorizada' }),
        el('p', {
          className: 'admin-muted',
          textContent: reasonText,
        }),
        el('div', { className: 'admin-toolbar' }, buttons),
      ])
    );
    root.append(panel);
    return;
  }

  const header = el('div', { className: 'admin-head' }, [
    el('div', {}, [
      el('small', { textContent: 'ADMINISTRACIÓN' }),
      el('h3', { textContent: 'Panel de control' }),
      el('span', { className: 'admin-user-label', textContent: currentUser.email || '' }),
    ]),
    el('button', {
      type: 'button',
      className: 'admin-btn-secondary',
      textContent: 'Cerrar sesión',
      onclick: () => {
        analyticsLoaded = false;
        analyticsRows = [];
        analyticsCursor = null;
        analyticsHasMore = false;
        messagesLoaded = false;
        messagesRows = [];
        messagesCursor = null;
        messagesHasMore = false;
        unreadMsgCount = 0;
        modaOrdersLoaded = false;
        modaOrdersRows = [];
        modaOrdersCursor = null;
        modaOrdersHasMore = false;
        pendingOrderCount = 0;
        modaProductsLoaded = false;
        modaProductsRows = [];
        modaProductsCursor = null;
        modaProductsHasMore = false;
        badgesLoaded = false;
        editingProduct = null;
        pendingImageUpload = null;
        confirmDeleteProductSku = null;
        confirmDeleteOrderId = null;
        signOut(auth);
      },
    }),
  ]);

  const messagesLabel = unreadMsgCount > 0 ? `Mensajes (${unreadMsgCount})` : 'Mensajes';
  const modaLabel = pendingOrderCount > 0 ? `Moda (${pendingOrderCount})` : 'Moda';

  const tabs = el('div', { className: 'admin-tabs', role: 'tablist' }, [
    el('button', {
      type: 'button',
      role: 'tab',
      'aria-selected': String(activeTab === 'analytics'),
      className: activeTab === 'analytics' ? 'admin-tab active' : 'admin-tab',
      textContent: 'Analíticas',
      onclick: () => {
        activeTab = 'analytics';
        ensureTabDataLoaded('analytics');
        render();
      },
    }),
    el('button', {
      type: 'button',
      role: 'tab',
      'aria-selected': String(activeTab === 'moda'),
      className: activeTab === 'moda' ? 'admin-tab active' : 'admin-tab',
      textContent: modaLabel,
      onclick: () => {
        activeTab = 'moda';
        ensureTabDataLoaded('moda');
        render();
      },
    }),
    el('button', {
      type: 'button',
      role: 'tab',
      'aria-selected': String(activeTab === 'messages'),
      className: activeTab === 'messages' ? 'admin-tab active' : 'admin-tab',
      textContent: messagesLabel,
      onclick: () => {
        activeTab = 'messages';
        ensureTabDataLoaded('messages');
        render();
      },
    }),
    el('button', {
      type: 'button',
      role: 'tab',
      'aria-selected': String(activeTab === 'editor'),
      className: activeTab === 'editor' ? 'admin-tab active' : 'admin-tab',
      textContent: 'Editar sitio',
      onclick: () => {
        activeTab = 'editor';
        draftConfig = cloneConfig(liveConfig);
        render();
      },
    }),
  ]);

  const content =
    activeTab === 'analytics'
      ? renderAnalyticsTab()
      : activeTab === 'moda'
        ? renderModaTab()
        : activeTab === 'messages'
          ? renderMessagesTab()
          : renderEditorTab();

  const liveStorePanel = el('div', { className: 'admin-notice' }, [
    el('strong', {textContent:'Tienda GRAVEDAD · cobros y stock actuales'}),
    el('p', {className:'admin-muted', textContent:'Los cobros online y el stock actual se guardan en Cloudflare. Las solicitudes de arrepentimiento llegan a Mensajes.'}),
    el('a', {className:'admin-btn-secondary', href:'https://dash.cloudflare.com/76e3320ad2ff5c7f815f699ec8b3ca15/workers/d1/databases/3ffdb344-08d5-4020-a294-83d9d1a8f346/studio',target:'_blank',rel:'noopener noreferrer',textContent:'Abrir pedidos y stock (Cloudflare) ↗'}),
    el('div', {className:'admin-stack', style:'margin-top:12px'}, [
      el('strong', {textContent:'GRAVEDAD LOOKS · AFTER DARK'}),
      el('p', {className:'admin-muted', textContent:'Los conjuntos usan los SKU y precios de la tienda. Administrá precios y stock de cada prenda en el sistema actual; para cambiar la composición, editá el archivo de conjuntos en el repositorio. No se crean SKU ni descuentos ficticios.'}),
      el('div', {className:'admin-toolbar'}, [
        el('a', {className:'admin-btn-secondary',href:'/#grv-looks',target:'_blank',rel:'noopener',textContent:'Ver conjuntos publicados ↗'}),
        el('a', {className:'admin-btn-secondary',href:'https://github.com/adriangonzalezservicios-bot/lagravedaddelosvivos/edit/main/moda/looks/coleccion.json',target:'_blank',rel:'noopener noreferrer',textContent:'Editar composición (GitHub) ↗'})
      ])
    ])
  ]);
  panel.append(header, tabs, ...(activeTab === 'moda' ? [liveStorePanel] : []), content);
  root.append(panel);
}

function shouldAutoOpenAdmin() {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.location.hash === '#admin' ||
      window.location.pathname === '/admin' ||
      new URLSearchParams(window.location.search).get('admin') === '1'
    );
  } catch {
    return false;
  }
}

function openAdminPanel({ scroll = true } = {}) {
  adminOpen = true;
  if (isVerifiedAdmin) {
    ensureTabDataLoaded(activeTab);
  }
  render();
  if (scroll) {
    const dock = document.getElementById('adminDock');
    if (dock) {
      requestAnimationFrame(() => dock.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }
}

async function init() {
  initError = null;
  if (shouldAutoOpenAdmin()) {
    adminOpen = true;
  }
  render();

  if (typeof window !== 'undefined' && !window.__gravedadAdminRoutesBound) {
    window.__gravedadAdminRoutesBound = true;
    window.addEventListener('hashchange', () => {
      if (window.location.hash === '#admin') {
        openAdminPanel({ scroll: true });
      }
    });
    document.addEventListener('click', (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      if (target.closest('#footerAdminLink, a[href="#admin"]')) {
        e.preventDefault();
        if (window.location.hash !== '#admin') {
          try {
            history.pushState(null, '', '#admin');
          } catch {
            // ignore history errors inside sandboxed contexts
          }
        }
        openAdminPanel({ scroll: true });
      }
    });
  }

  try {
    // Static Cloudflare hosting has no Express /api/firebase-config endpoint.
    // Web SDK config is public; Firebase Authentication and Firestore rules still enforce access.
    let cfg;
    for (const path of ['/firebase-applet-config.json', '/api/firebase-config']) {
      try {
        const res = await fetch(path, { cache: 'no-store' });
        if (!res.ok) continue;
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('json')) continue;
        const candidate = await res.json();
        if (candidate?.apiKey && candidate?.firestoreDatabaseId && candidate?.projectId && candidate?.authDomain) { cfg = candidate; break; }
      } catch { /* try the alternate deployment route */ }
    }
    if (!cfg) throw new Error('Configuración de Firebase incompleta');
    app = getApps().length ? getApp() : initializeApp(cfg);
    auth = getAuth(app);
    db = getFirestore(app, cfg.firestoreDatabaseId);
    googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });
    authReady = true;

    onAuthStateChanged(auth, async (user) => {
      currentUser = user;
      isVerifiedAdmin = user ? await checkAdminStatus(user) : false;
      if (isVerifiedAdmin && adminOpen) {
        await ensureTabDataLoaded(activeTab);
      }
      render();
    });

    render();
    if (adminOpen) {
      const dock = document.getElementById('adminDock');
      if (dock) {
        setTimeout(() => dock.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
      }
    }

    if (typeof window !== 'undefined') {
      testConnection();
    }
    attachAnalyticsListeners();
    loadPublicSiteConfig();
  } catch (err) {
    console.error('Admin module init failed:', err instanceof Error ? err.message : String(err));
    authReady = false;
    initError = 'No se pudo inicializar el acceso de administrador en este servidor.';
    render();
  }
}

init();
