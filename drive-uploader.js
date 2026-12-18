import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';

const SCOPES = ['https://www.googleapis.com/auth/drive.file'];
const NOVEL_PDF_URL = '/assets/aistudio/La_gravedad_de_los_vivos___Cap_tulos_1_y_2_af832ad1.pdf';
const DRIVE_FILE_NAME = 'La gravedad de los vivos - Tomo I (Prólogo y Capítulos 1 y 2).pdf';

let auth = null;
let provider = null;
let isSigningIn = false;
let cachedAccessToken = null;

const state = {
  isCheckingAuth: true,
  needsAuth: true,
  isLoggingIn: false,
  isLoadingFiles: false,
  isUploading: false,
  user: null,
  files: [],
  authNotice: null,
  statusMessage: null,
  statusType: 'info',
  lastUploadedFile: null,
  confirmDialog: null,
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatBytes(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('es-AR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

async function initAuth(onAuthSuccess, onAuthFailure) {
  const res = await fetch('/api/firebase-config');
  if (!res.ok) {
    throw new Error('No se pudo cargar la configuración de autenticación.');
  }
  const firebaseConfig = await res.json();
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  provider = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    provider.addScope(scope);
  }

  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure();
    }
  });
}

async function googleSignIn() {
  if (!auth || !provider) {
    throw new Error('La autenticación aún no está inicializada.');
  }
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('No se obtuvo el token de acceso de Google Drive.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

async function getAccessToken() {
  return cachedAccessToken;
}

async function logout() {
  if (auth) {
    await auth.signOut();
  }
  cachedAccessToken = null;
}

function handleUnauthorized() {
  cachedAccessToken = null;
  state.needsAuth = true;
  state.user = null;
  state.files = [];
  state.authNotice = 'Tu sesión de Google Drive expiró. Iniciá sesión nuevamente para continuar.';
  render();
}

async function fetchDriveFiles() {
  const token = await getAccessToken();
  if (!token) {
    handleUnauthorized();
    return;
  }
  state.isLoadingFiles = true;
  render();

  try {
    const params = new URLSearchParams({
      q: 'trashed = false',
      fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink)',
      orderBy: 'modifiedTime desc',
      pageSize: '20',
    });
    const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      handleUnauthorized();
      return;
    }
    if (!res.ok) {
      throw new Error('No se pudieron obtener los archivos de Google Drive.');
    }
    const data = await res.json();
    state.files = Array.isArray(data.files) ? data.files : [];
  } catch (err) {
    state.statusMessage = err.message || 'Error al consultar Google Drive.';
    state.statusType = 'error';
  } finally {
    state.isLoadingFiles = false;
    render();
  }
}

async function performUpload(existingFileId = null) {
  const token = await getAccessToken();
  if (!token) {
    handleUnauthorized();
    return;
  }

  state.isUploading = true;
  state.statusMessage = 'Subiendo la novela en PDF a Google Drive…';
  state.statusType = 'info';
  render();

  try {
    const pdfRes = await fetch(NOVEL_PDF_URL);
    if (!pdfRes.ok) {
      throw new Error('No se pudo leer el PDF local de la novela.');
    }
    const pdfBlob = await pdfRes.blob();

    const metadata = existingFileId
      ? { name: DRIVE_FILE_NAME, mimeType: 'application/pdf' }
      : {
          name: DRIVE_FILE_NAME,
          mimeType: 'application/pdf',
          description: 'La Gravedad de los Vivos — Tomo I (Prólogo y capítulos 1 y 2)',
        };

    const form = new FormData();
    form.append(
      'metadata',
      new Blob([JSON.stringify(metadata)], { type: 'application/json' })
    );
    form.append('file', pdfBlob, DRIVE_FILE_NAME);

    const url = existingFileId
      ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
          existingFileId
        )}?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink`
      : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink';

    const uploadRes = await fetch(url, {
      method: existingFileId ? 'PATCH' : 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });

    if (uploadRes.status === 401) {
      handleUnauthorized();
      return;
    }
    if (!uploadRes.ok) {
      const errBody = await uploadRes.text();
      throw new Error(`Error al subir a Google Drive (${uploadRes.status}): ${errBody}`);
    }

    const uploaded = await uploadRes.json();
    state.lastUploadedFile = uploaded;
    state.statusMessage = existingFileId
      ? 'El PDF de la novela se actualizó correctamente en Google Drive.'
      : 'La novela se subió correctamente a tu Google Drive.';
    state.statusType = 'success';
    await fetchDriveFiles();
  } catch (err) {
    state.statusMessage = err.message || 'No se pudo subir la novela a Google Drive.';
    state.statusType = 'error';
  } finally {
    state.isUploading = false;
    render();
  }
}

function handleUploadClick() {
  const existing = state.files.find((f) => f.name === DRIVE_FILE_NAME);
  if (existing) {
    state.confirmDialog = {
      title: '¿Reemplazar archivo en Google Drive?',
      message: `Ya existe «${existing.name}» en tu Google Drive. ¿Querés sobrescribirlo con el PDF actual de la novela?`,
      confirmLabel: 'Reemplazar archivo',
      onConfirm: async () => {
        state.confirmDialog = null;
        render();
        await performUpload(existing.id);
      },
    };
    render();
    return;
  }
  performUpload(null);
}

function handleDeleteFile(file) {
  state.confirmDialog = {
    title: '¿Eliminar archivo de Google Drive?',
    message: `¿Seguro que querés eliminar «${file.name}» de tu Google Drive? Esta acción no se puede deshacer.`,
    confirmLabel: 'Eliminar',
    onConfirm: async () => {
      state.confirmDialog = null;
      render();
      const token = await getAccessToken();
      if (!token) {
        handleUnauthorized();
        return;
      }
      try {
        const res = await fetch(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (res.status === 401) {
          handleUnauthorized();
          return;
        }
        if (!res.ok) {
          throw new Error('No se pudo eliminar el archivo de Google Drive.');
        }
        if (state.lastUploadedFile?.id === file.id) {
          state.lastUploadedFile = null;
        }
        state.statusMessage = `Se eliminó «${file.name}» de Google Drive.`;
        state.statusType = 'success';
        await fetchDriveFiles();
      } catch (err) {
        state.statusMessage = err.message || 'Error al eliminar el archivo.';
        state.statusType = 'error';
        render();
      }
    },
  };
  render();
}

function renderGoogleSignInButton() {
  return `
    <button type="button" class="gsi-material-button" id="driveSignInBtn" ${
      state.isLoggingIn ? 'disabled' : ''
    }>
      <div class="gsi-material-button-state"></div>
      <div class="gsi-material-button-content-wrapper">
        <div class="gsi-material-button-icon">
          <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style="display:block;">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
            <path fill="none" d="M0 0h48v48H0z"></path>
          </svg>
        </div>
        <span class="gsi-material-button-contents">${
          state.isLoggingIn ? 'Conectando…' : 'Sign in with Google'
        }</span>
      </div>
    </button>
  `;
}

function render() {
  const root = document.getElementById('drivePanel');
  if (!root) return;

  if (state.isCheckingAuth) {
    root.innerHTML = `
      <div class="drive-card">
        <small>GOOGLE DRIVE</small>
        <h3>Subir la novela a Google Drive</h3>
        <p>Verificando sesión de Google…</p>
      </div>
    `;
    return;
  }

  if (state.needsAuth) {
    root.innerHTML = `
      <div class="drive-card">
        <small>GOOGLE DRIVE</small>
        <h3>Subir la novela a Google Drive</h3>
        <p>Conectá tu cuenta de Google Drive para subir el PDF completo de <strong>La Gravedad de los Vivos — Tomo I</strong> (21 páginas) directamente a tu Drive y gestionar los archivos guardados por esta aplicación.</p>
        ${
          state.authNotice
            ? `<p class="drive-notice drive-notice-error">${escapeHtml(state.authNotice)}</p>`
            : ''
        }
        <div class="drive-actions">${renderGoogleSignInButton()}</div>
      </div>
    `;
    const btn = document.getElementById('driveSignInBtn');
    if (btn) {
      btn.onclick = async () => {
        state.isLoggingIn = true;
        state.authNotice = null;
        render();
        try {
          const result = await googleSignIn();
          if (result) {
            state.user = result.user;
            state.needsAuth = false;
            state.isLoggingIn = false;
            render();
            await fetchDriveFiles();
          }
        } catch (err) {
          console.error('Login failed:', err);
          state.authNotice =
            'No se pudo iniciar sesión con Google. Habilitá las ventanas emergentes e intentá nuevamente.';
          state.isLoggingIn = false;
          render();
        }
      };
    }
    return;
  }

  const filesHtml = state.isLoadingFiles
    ? `<div class="drive-skeleton">Cargando archivos desde Google Drive…</div>`
    : state.files.length === 0
    ? `<p class="drive-empty">Todavía no hay archivos guardados en Google Drive desde esta aplicación.</p>`
    : `<ul class="drive-file-list">${state.files
        .map(
          (f) => `
          <li class="drive-file-item">
            <div class="drive-file-meta">
              <strong>${escapeHtml(f.name)}</strong>
              <span>${[formatBytes(f.size), formatDate(f.modifiedTime)]
                .filter(Boolean)
                .join(' · ')}</span>
            </div>
            <div class="drive-file-actions">
              ${
                f.webViewLink
                  ? `<a class="btn drive-btn-secondary" href="${escapeHtml(
                      f.webViewLink
                    )}" target="_blank" rel="noopener noreferrer">Abrir en Drive ↗</a>`
                  : ''
              }
              <button type="button" class="drive-btn-danger" data-delete-id="${escapeHtml(
                f.id
              )}">Eliminar</button>
            </div>
          </li>
        `
        )
        .join('')}</ul>`;

  const confirmHtml = state.confirmDialog
    ? `
      <div class="drive-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="driveConfirmTitle">
        <div class="drive-modal">
          <h4 id="driveConfirmTitle">${escapeHtml(state.confirmDialog.title)}</h4>
          <p>${escapeHtml(state.confirmDialog.message)}</p>
          <div class="drive-modal-actions">
            <button type="button" id="driveConfirmCancel" class="drive-btn-secondary">Cancelar</button>
            <button type="button" id="driveConfirmOk" class="drive-btn-primary">${escapeHtml(
              state.confirmDialog.confirmLabel
            )}</button>
          </div>
        </div>
      </div>
    `
    : '';

  root.innerHTML = `
    <div class="drive-card">
      <div class="drive-header">
        <div>
          <small>GOOGLE DRIVE CONECTADO</small>
          <h3>Subir la novela a Google Drive</h3>
          <p class="drive-user">Sesión iniciada como <strong>${escapeHtml(
            state.user?.email || state.user?.displayName || 'Usuario de Google'
          )}</strong></p>
        </div>
        <button type="button" id="driveLogoutBtn" class="drive-btn-secondary">Cerrar sesión</button>
      </div>

      <div class="drive-actions">
        <button type="button" id="driveUploadBtn" class="drive-btn-primary" ${
          state.isUploading ? 'disabled' : ''
        }>${
    state.isUploading ? 'Subiendo PDF a Drive…' : 'Subir novela a Google Drive (PDF)'
  }</button>
        <button type="button" id="driveRefreshBtn" class="drive-btn-secondary" ${
          state.isLoadingFiles ? 'disabled' : ''
        }>Actualizar lista</button>
        ${
          state.lastUploadedFile?.webViewLink
            ? `<a class="btn" href="${escapeHtml(
                state.lastUploadedFile.webViewLink
              )}" target="_blank" rel="noopener noreferrer">Ver novela en Google Drive ↗</a>`
            : ''
        }
      </div>

      ${
        state.statusMessage
          ? `<p class="drive-notice drive-notice-${escapeHtml(state.statusType)}">${escapeHtml(
              state.statusMessage
            )}</p>`
          : ''
      }

      <div class="drive-files-section">
        <h4>Archivos de la novela en tu Google Drive</h4>
        ${filesHtml}
      </div>
    </div>
    ${confirmHtml}
  `;

  document.getElementById('driveUploadBtn')?.addEventListener('click', handleUploadClick);
  document.getElementById('driveRefreshBtn')?.addEventListener('click', fetchDriveFiles);
  document.getElementById('driveLogoutBtn')?.addEventListener('click', async () => {
    await logout();
    state.user = null;
    state.needsAuth = true;
    state.files = [];
    state.lastUploadedFile = null;
    state.statusMessage = null;
    render();
  });

  root.querySelectorAll('[data-delete-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-delete-id');
      const file = state.files.find((item) => item.id === id);
      if (file) handleDeleteFile(file);
    });
  });

  document.getElementById('driveConfirmCancel')?.addEventListener('click', () => {
    state.confirmDialog = null;
    render();
  });
  document.getElementById('driveConfirmOk')?.addEventListener('click', () => {
    state.confirmDialog?.onConfirm?.();
  });
}

(async () => {
  render();
  try {
    await initAuth(
      (signedInUser) => {
        state.user = signedInUser;
        state.needsAuth = false;
        state.isCheckingAuth = false;
        render();
        fetchDriveFiles();
      },
      () => {
        state.user = null;
        state.needsAuth = true;
        state.isCheckingAuth = false;
        render();
      }
    );
  } catch (err) {
    console.error('Auth init failed:', err);
    state.isCheckingAuth = false;
    state.needsAuth = true;
    state.authNotice = 'No se pudo inicializar la conexión con Google Drive.';
    render();
  }
})();
