import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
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
  collection,
  query,
  where,
  orderBy,
  limit,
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
};

const SECTION_LABELS = {
  inicio: 'Inicio',
  videos: 'Videos',
  comic: 'Cómic',
  libro: 'Libro',
  musica: 'Música',
  contacto: 'Contacto',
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
let activeTab = 'analytics';
let liveConfig = cloneConfig(DEFAULT_CONFIG);
let draftConfig = cloneConfig(DEFAULT_CONFIG);
let analyticsRows = [];
let analyticsLoaded = false;
let analyticsLoading = false;
let messagesRows = [];
let messagesLoaded = false;
let messagesLoading = false;
let messageFilter = 'all';
let confirmDeleteMsgId = null;
let notice = null;
let confirmReset = false;
let savingConfig = false;
let lastBookPageTracked = 0;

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
  if (!db) return;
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
  } catch (err) {
    // Non-blocking for visitors; log context only for diagnostics.
    console.warn('Analytics event skipped:', err instanceof Error ? err.message : String(err));
  }
}

function attachAnalyticsListeners() {
  try {
    if (!sessionStorage.getItem(PAGEVIEW_KEY)) {
      sessionStorage.setItem(PAGEVIEW_KEY, '1');
      recordEvent('page_view', 'inicio', document.title || 'Inicio');
    }
  } catch {
    recordEvent('page_view', 'inicio', document.title || 'Inicio');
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
        if (isVerifiedAdmin && messagesLoaded) {
          loadMessages();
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
  if (footerBottom) footerBottom.textContent = cfg.footerNote;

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
    return 'El inicio de sesión con Google no está habilitado en Firebase Authentication.';
  }
  if (code === 'auth/network-request-failed') {
    return 'No se pudo conectar con Google. Verificá tu conexión a internet e intentá de nuevo.';
  }
  if (code === 'auth/invalid-api-key' || code === 'auth/configuration-not-found') {
    return `La configuración de Firebase Auth no es válida (${code}).`;
  }
  return code
    ? `No se pudo completar el inicio de sesión (${code}).`
    : `No se pudo completar el inicio de sesión: ${err instanceof Error ? err.message : 'error desconocido'}`;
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
          if (activeTab === 'analytics' && !analyticsLoaded && !analyticsLoading) await loadAnalytics();
          if (!messagesLoaded && !messagesLoading) loadMessages();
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

async function loadAnalytics() {
  if (!isVerifiedAdmin || !db) return;
  analyticsLoading = true;
  render();
  const path = 'analyticsEvents';
  try {
    const q = query(
      collection(db, path),
      where('day', '>=', '2000-01-01'),
      orderBy('day', 'desc'),
      limit(500)
    );
    const snap = await getDocs(q);
    analyticsRows = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => {
        const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return tb - ta;
      });
    analyticsLoaded = true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch {
      notice = { type: 'error', text: 'No se pudieron cargar las analíticas. Verificá los permisos de administrador.' };
    }
  } finally {
    analyticsLoading = false;
    render();
  }
}

async function loadMessages() {
  if (!isVerifiedAdmin || !db) return;
  messagesLoading = true;
  render();
  const path = 'contactMessages';
  try {
    const q = query(
      collection(db, path),
      where('day', '>=', '2000-01-01'),
      orderBy('day', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    messagesRows = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => {
        const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return tb - ta;
      });
    messagesLoaded = true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch {
      notice = { type: 'error', text: 'No se pudo cargar la casilla de mensajes. Verificá tus permisos.' };
    }
  } finally {
    messagesLoading = false;
    render();
  }
}

async function setMessageStatus(id, status) {
  if (!isVerifiedAdmin || !db || !id) return;
  try {
    await updateDoc(doc(db, 'contactMessages', id), { status });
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
  try {
    await deleteDoc(doc(db, 'contactMessages', id));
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
    el('button', {
      type: 'button',
      className: 'admin-btn-secondary',
      textContent: 'Actualizar datos',
      onclick: () => loadAnalytics(),
    }),
    el('button', {
      type: 'button',
      className: 'admin-btn-secondary',
      textContent: 'Exportar CSV',
      disabled: analyticsRows.length === 0,
      onclick: () => exportAnalyticsCsv(),
    }),
  ]);

  return el('div', { className: 'admin-stack' }, [
    toolbar,
    kpiGrid,
    chartCard,
    el('div', { className: 'admin-two-col' }, [tracksCard, sectionCard]),
    recentCard,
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
    ['all', `Todos (${messagesRows.length})`],
    ['unread', `Sin leer (${unreadCount})`],
    ['read', `Leídos (${messagesRows.filter((m) => m.status === 'read').length})`],
    ['archived', `Archivados (${messagesRows.filter((m) => m.status === 'archived').length})`],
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
            render();
          },
        })
      )
    ),
    el('button', {
      type: 'button',
      className: 'admin-btn-secondary',
      textContent: 'Actualizar',
      onclick: () => loadMessages(),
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

  return el('div', { className: 'admin-stack' }, [toolbar, list]);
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
          if (!analyticsLoaded && !analyticsLoading && activeTab === 'analytics') loadAnalytics();
          if (!messagesLoaded && !messagesLoading) loadMessages();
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
      actions.push(
        el('button', {
          type: 'button',
          className: 'admin-btn-primary',
          disabled: authBusy,
          textContent: authBusy ? 'Abriendo Google…' : 'Ingresar con Google',
          onclick: () => startAdminSignIn(),
        })
      );
    }

    panel.append(
      el('div', { className: 'admin-auth-box' }, [
        el('small', { textContent: 'PANEL PRIVADO' }),
        el('h3', { textContent: 'Administración y analíticas' }),
        el('p', {
          className: 'admin-muted',
          textContent: 'Iniciá sesión con la cuenta de Google autorizada para editar el contenido del sitio y consultar las estadísticas.',
        }),
        ...actions,
      ])
    );
    root.append(panel);
    return;
  }

  if (!isVerifiedAdmin) {
    const reasonText = !currentUser.emailVerified
      ? `La cuenta ${currentUser.email || 'actual'} todavía no tiene el correo verificado en Google.`
      : `Sesión iniciada como ${currentUser.email || 'usuario'}. Este panel solo está disponible para la cuenta administradora autorizada.`;
    panel.append(
      el('div', { className: 'admin-auth-box' }, [
        el('small', { textContent: 'ACCESO RESTRINGIDO' }),
        el('h3', { textContent: 'Cuenta no autorizada' }),
        el('p', {
          className: 'admin-muted',
          textContent: reasonText,
        }),
        el('div', { className: 'admin-toolbar' }, [
          el('button', {
            type: 'button',
            className: 'admin-btn-primary',
            disabled: authBusy,
            textContent: 'Cambiar de cuenta Google',
            onclick: () => startAdminSignIn(),
          }),
          el('button', {
            type: 'button',
            className: 'admin-btn-secondary',
            textContent: 'Cerrar sesión',
            onclick: () => signOut(auth),
          }),
        ]),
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
        messagesLoaded = false;
        messagesRows = [];
        signOut(auth);
      },
    }),
  ]);

  const unreadBadge = messagesRows.filter((m) => m.status === 'unread').length;
  const messagesLabel = unreadBadge > 0 ? `Mensajes (${unreadBadge})` : 'Mensajes';

  const tabs = el('div', { className: 'admin-tabs', role: 'tablist' }, [
    el('button', {
      type: 'button',
      role: 'tab',
      'aria-selected': String(activeTab === 'analytics'),
      className: activeTab === 'analytics' ? 'admin-tab active' : 'admin-tab',
      textContent: 'Analíticas',
      onclick: () => {
        activeTab = 'analytics';
        if (!analyticsLoaded && !analyticsLoading) loadAnalytics();
        else render();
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
        if (!messagesLoaded && !messagesLoading) loadMessages();
        else render();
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
      : activeTab === 'messages'
        ? renderMessagesTab()
        : renderEditorTab();

  panel.append(header, tabs, content);
  root.append(panel);
}

async function init() {
  initError = null;
  render();
  try {
    const res = await fetch('/api/firebase-config', { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const cfg = await res.json();
    if (!cfg?.apiKey || !cfg?.firestoreDatabaseId) {
      throw new Error('Configuración de Firebase incompleta');
    }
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
        if (activeTab === 'analytics' && !analyticsLoaded && !analyticsLoading) {
          await loadAnalytics();
        }
        if (!messagesLoaded && !messagesLoading) {
          loadMessages();
        }
      }
      render();
    });

    render();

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
