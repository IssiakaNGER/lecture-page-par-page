// Lecture page par page — v1.6.2 publique, 100 % locale.
// Les documents et la progression vivent dans IndexedDB, sur l'appareil.
// Aucune donnée n'est envoyée sur le réseau.

import * as pdfjsLib from './vendor/pdf.min.mjs';

pdfjsLib.GlobalWorkerOptions.workerSrc =
  new URL('./vendor/pdf.worker.min.mjs', import.meta.url).href;

const CMAP_URL = new URL('./vendor/cmaps/', import.meta.url).href;
const STANDARD_FONT_URL = new URL('./vendor/standard_fonts/', import.meta.url).href;

/* ============================================================
   IndexedDB
   - documents  : { id, title, fileName, size, numPages, blob,
                    addedAt, lastPage, lastOpenedAt, sha256?,
                    format?, paginationVersion?, outline? }
                    (format absent = 'pdf', documents d'avant v1.4)
   - derivedPages : { docId, page, html, text, assetId? }
                    pages figées à l'import (TXT/MD/DOCX/images)
   - derivedAssets : { docId, assetId, blob, mime, name? }
                    images de pages et images extraites d'un DOCX
   - pageStates : { docId, page, state: 'read' | 'reread' }
                  (absence d'enregistrement = page à lire)
   - bookmarks  : { docId, page, name } (un signet par page et livre)
   - docMeta    : { docId, title?, lastPage, lastOpenedAt, sha256? }
                  métadonnées légères, séparées du document
                  (v1.4.6, titre en v1.4.8) : les mettre à jour
                  ne réécrit jamais le Blob du livre.
                  Absent = repli sur les champs du document.
   ============================================================ */

const DB_NAME = 'lecture-page-par-page';
const DB_VERSION = 4; // v4 : docMeta séparé (v1.4.6) ; v3 : pages/assets dérivés ; données préservées
let dbPromise = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('documents')) {
          db.createObjectStore('documents', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('pageStates')) {
          const store = db.createObjectStore('pageStates', { keyPath: ['docId', 'page'] });
          store.createIndex('byDoc', 'docId', { unique: false });
        }
        if (!db.objectStoreNames.contains('bookmarks')) {
          const store = db.createObjectStore('bookmarks', { keyPath: ['docId', 'page'] });
          store.createIndex('byDoc', 'docId', { unique: false });
        }
        if (!db.objectStoreNames.contains('derivedPages')) {
          const store = db.createObjectStore('derivedPages', { keyPath: ['docId', 'page'] });
          store.createIndex('byDoc', 'docId', { unique: false });
        }
        if (!db.objectStoreNames.contains('derivedAssets')) {
          const store = db.createObjectStore('derivedAssets', { keyPath: ['docId', 'assetId'] });
          store.createIndex('byDoc', 'docId', { unique: false });
        }
        if (!db.objectStoreNames.contains('docMeta')) {
          db.createObjectStore('docMeta', { keyPath: 'docId' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => { db.close(); dbPromise = null; };
        resolve(db);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error(
        'La base locale est bloquée par un autre onglet : ferme les autres onglets de l\'application puis réessaie.'));
    }).catch((err) => { dbPromise = null; throw err; });
  }
  return dbPromise;
}

function idb(storeName, mode, run) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    let request;
    try {
      request = run(store);
    } catch (err) {
      reject(err);
      return;
    }
    tx.oncomplete = () => resolve(request ? request.result : undefined);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

const dbGetAllDocs = () => idb('documents', 'readonly', (s) => s.getAll());
const dbGetDoc = (id) => idb('documents', 'readonly', (s) => s.get(id));
const dbPutDoc = (doc) => idb('documents', 'readwrite', (s) => s.put(doc));
const dbGetStates = (docId) =>
  idb('pageStates', 'readonly', (s) => s.index('byDoc').getAll(docId));
const dbGetAllStates = () => idb('pageStates', 'readonly', (s) => s.getAll());
const dbPutState = (docId, page, state) =>
  idb('pageStates', 'readwrite', (s) => s.put({ docId, page, state }));
const dbDeleteState = (docId, page) =>
  idb('pageStates', 'readwrite', (s) => s.delete([docId, page]));
const dbGetBookmarks = (docId) =>
  idb('bookmarks', 'readonly', (s) => s.index('byDoc').getAll(docId));
const dbGetAllBookmarks = () => idb('bookmarks', 'readonly', (s) => s.getAll());
const dbPutBookmark = (docId, page, name) =>
  idb('bookmarks', 'readwrite', (s) => s.put({ docId, page, name }));
const dbDeleteBookmark = (docId, page) =>
  idb('bookmarks', 'readwrite', (s) => s.delete([docId, page]));
const dbGetDerivedPages = (docId) =>
  idb('derivedPages', 'readonly', (s) => s.index('byDoc').getAll(docId));
const dbGetDerivedAsset = (docId, assetId) =>
  idb('derivedAssets', 'readonly', (s) => s.get([docId, assetId]));
const dbGetDerivedAssets = (docId) =>
  idb('derivedAssets', 'readonly', (s) => s.index('byDoc').getAll(docId));
const dbGetAllDocMeta = () => idb('docMeta', 'readonly', (s) => s.getAll());
const dbGetDocMeta = (docId) => idb('docMeta', 'readonly', (s) => s.get(docId));
// Métadonnées légères (dernière page, dernière ouverture) : écrites
// dans docMeta, JAMAIS en réécrivant l'enregistrement document.
// Réécrire le document recopierait son Blob (des dizaines de Mo)
// dans IndexedDB à chaque page lue, et le navigateur conserverait
// l'ancienne copie jusqu'à compaction : l'espace estimé doublait
// pendant la lecture (constaté en v1.4.5 : 55 → 93 Mo).
function dbPutDocMeta(docId, patch) {
  return idbTx(['docMeta'], 'readwrite', (tx) => {
    const store = tx.objectStore('docMeta');
    const req = store.get(docId);
    req.onsuccess = () => {
      store.put({ ...(req.result || { docId }), ...patch, docId });
    };
  });
}
// Renommage léger (v1.4.8) : le titre vit dans docMeta. La
// transaction vérifie l'existence du document puis n'écrit que
// docMeta ; l'enregistrement contenant le Blob n'est jamais réécrit
// (sinon le navigateur conserverait une copie temporaire du livre).
function dbRenameDocument(docId, title) {
  return idbTx(['documents', 'docMeta'], 'readwrite', (tx) => {
    const docReq = tx.objectStore('documents').get(docId);
    docReq.onsuccess = () => {
      try {
        if (!docReq.result) throw new Error('Document introuvable');
        const metaStore = tx.objectStore('docMeta');
        const metaReq = metaStore.get(docId);
        metaReq.onsuccess = () => {
          metaStore.put({ ...(metaReq.result || { docId }), docId, title });
        };
      } catch (err) {
        tx.__lpppError = err;
        try { tx.abort(); } catch { /* déjà terminée */ }
      }
    };
  });
}
// Applique les métadonnées docMeta par-dessus les champs historiques
// du document (documents d'avant v1.4.6 sans docMeta : inchangés).
function mergeDocMeta(docs, metas) {
  const byId = new Map((metas || []).map((m) => [m.docId, m]));
  for (const doc of docs) {
    const meta = byId.get(doc.id);
    if (!meta) continue;
    if (Number.isInteger(meta.lastPage)) doc.lastPage = meta.lastPage;
    if (Number.isFinite(meta.lastOpenedAt)) doc.lastOpenedAt = meta.lastOpenedAt;
    if (typeof meta.sha256 === 'string') doc.sha256 = meta.sha256;
    if (typeof meta.title === 'string' && meta.title.trim()) doc.title = meta.title;
  }
  return docs;
}

// Import atomique d'un livre converti : document, pages dérivées et
// assets dans UNE transaction. Échec = rien n'est ajouté.
async function dbPutDocumentBundle(doc, pages = [], assets = []) {
  await idbTx(['documents', 'derivedPages', 'derivedAssets'], 'readwrite', (tx) => {
    tx.objectStore('documents').put(doc);
    const pagesStore = tx.objectStore('derivedPages');
    for (const page of pages) pagesStore.put({ docId: doc.id, ...page });
    const assetsStore = tx.objectStore('derivedAssets');
    for (const asset of assets) assetsStore.put({ docId: doc.id, ...asset });
  });
}

// Transaction multi-magasins : tout réussit ou tout est annulé
// (rollback IndexedDB), jamais d'état intermédiaire.
function idbTx(storeNames, mode, run) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, mode);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.__lpppError || tx.error
      || new Error('Transaction IndexedDB échouée'));
    tx.onabort = () => reject(tx.__lpppError || tx.error
      || new Error('Transaction IndexedDB annulée'));
    try {
      run(tx);
    } catch (err) {
      tx.__lpppError = err;
      try { tx.abort(); } catch { /* déjà terminée */ }
      reject(err);
    }
  }));
}

// Remplace atomiquement la progression d'un livre (restauration de
// sauvegarde) : suppression des anciens états, écriture des nouveaux
// et dernière page dans UNE transaction. En cas d'échec, l'ancienne
// progression reste intacte.
async function dbReplaceDocProgress(doc, validStates, validBookmarks = null) {
  // validBookmarks === null : ancienne sauvegarde sans signets,
  // on préserve les signets actuels. Sinon remplacement atomique.
  const stores = validBookmarks === null
    ? ['docMeta', 'pageStates']
    : ['docMeta', 'pageStates', 'bookmarks'];
  await idbTx(stores, 'readwrite', (tx) => {
    const statesStore = tx.objectStore('pageStates');
    const req = statesStore.index('byDoc').getAllKeys(doc.id);
    req.onsuccess = () => {
      try {
        for (const key of req.result) statesStore.delete(key);
        for (const st of validStates) {
          statesStore.put({ docId: doc.id, page: st.page, state: st.state });
        }
        // Dernière page restaurée dans docMeta : ne pas réécrire le
        // document (et son Blob) pour une métadonnée.
        const metaStore = tx.objectStore('docMeta');
        const metaReq = metaStore.get(doc.id);
        metaReq.onsuccess = () => {
          metaStore.put({
            ...(metaReq.result || { docId: doc.id }),
            docId: doc.id,
            lastPage: doc.lastPage || 1,
          });
        };
      } catch (err) {
        tx.__lpppError = err;
        try { tx.abort(); } catch { /* déjà terminée */ }
      }
    };
    if (validBookmarks !== null) {
      const bookmarksStore = tx.objectStore('bookmarks');
      const bReq = bookmarksStore.index('byDoc').getAllKeys(doc.id);
      bReq.onsuccess = () => {
        try {
          for (const key of bReq.result) bookmarksStore.delete(key);
          for (const bm of validBookmarks) {
            bookmarksStore.put({ docId: doc.id, page: bm.page, name: bm.name });
          }
        } catch (err) {
          tx.__lpppError = err;
          try { tx.abort(); } catch { /* déjà terminée */ }
        }
      };
    }
  });
}

// Suppression atomique d'un livre : document, progression, signets,
// pages dérivées et assets.
async function dbDeleteDocument(docId) {
  await idbTx(
    ['documents', 'pageStates', 'bookmarks', 'derivedPages', 'derivedAssets', 'docMeta'],
    'readwrite', (tx) => {
    tx.objectStore('documents').delete(docId);
    tx.objectStore('docMeta').delete(docId);
    for (const storeName of ['pageStates', 'bookmarks', 'derivedPages', 'derivedAssets']) {
      const store = tx.objectStore(storeName);
      const req = store.index('byDoc').getAllKeys(docId);
      req.onsuccess = () => {
        try {
          for (const key of req.result) store.delete(key);
        } catch (err) {
          tx.__lpppError = err;
          try { tx.abort(); } catch { /* déjà terminée */ }
        }
      };
    }
  });
}

// Recommencer un document : effacer tous les états de pages
// (lues ET à relire) et remettre la reprise à la page 1, dans UNE
// transaction. Les signets sont conservés. Échec = rien ne change.
async function dbResetProgress(docId) {
  await idbTx(['documents', 'pageStates', 'docMeta'], 'readwrite', (tx) => {
    const docsStore = tx.objectStore('documents');
    const getReq = docsStore.get(docId);
    getReq.onsuccess = () => {
      try {
        if (!getReq.result) throw new Error('Document introuvable');
        const metaStore = tx.objectStore('docMeta');
        const metaReq = metaStore.get(docId);
        metaReq.onsuccess = () => {
          metaStore.put({
            ...(metaReq.result || { docId }), docId, lastPage: 1,
          });
        };
      } catch (err) {
        tx.__lpppError = err;
        try { tx.abort(); } catch { /* déjà terminée */ }
      }
    };
    const statesStore = tx.objectStore('pageStates');
    const keysReq = statesStore.index('byDoc').getAllKeys(docId);
    keysReq.onsuccess = () => {
      try {
        for (const key of keysReq.result) statesStore.delete(key);
      } catch (err) {
        tx.__lpppError = err;
        try { tx.abort(); } catch { /* déjà terminée */ }
      }
    };
  });
}

async function dbPutStatesRange(docId, from, to, state) {
  // state === null : démarquer la plage. Une seule transaction :
  // la plage entière est appliquée ou rien ne l'est.
  await idbTx(['pageStates'], 'readwrite', (tx) => {
    const store = tx.objectStore('pageStates');
    for (let page = from; page <= to; page += 1) {
      if (state) store.put({ docId, page, state });
      else store.delete([docId, page]);
    }
  });
}

/* ============================================================
   État de l'application
   ============================================================ */

const $ = (id) => document.getElementById(id);

const app = {
  doc: null,            // métadonnées du document ouvert
  pdf: null,            // PDFDocumentProxy PDF.js (format pdf)
  derivedPages: [],     // pages figées (TXT/MD/DOCX/images)
  assetUrls: new Map(),
  assetUrlPromises: new Map(),
  openToken: 0,
  orphansCleaned: false, // assetId -> object URL (session du livre)
  imageUrl: null,       // object URL de l'image de page affichée
  states: new Map(),    // page -> 'read' | 'reread'
  bookmarks: new Map(), // page -> nom du signet
  outline: [],          // sommaire PDF aplati [{title,page,depth}]
  searchIndex: null,    // index texte en mémoire seulement
  highlight: null,      // surlignage recherche {docId,page,query,count,scrollPending}
  currentPage: 1,
  zoomValue: 1,         // zoom continu (boutons = paliers, pincement = libre)
  session: null,
  revision: null,       // { docId, queue, index, total, done } ou null        // { target, done, requested } ou null
  marking: false,       // anti double-appui sur « Marquer comme lue »
  renderTask: null,
  renderToken: 0,
  deferredInstall: null,
  fsHideTimer: null,
  storageSizes: null,   // cache mémoire des tailles par document
  storageSizesKey: '',
  documentsBytes: null, // dernier total documents calculé
  storageToken: 0,
};

/* SOURCE UNIQUE DE VÉRITÉ pour la version affichée.
   Procédure de release — mettre à jour ENSEMBLE, puis lancer
   tests/version-coherence.mjs qui vérifie la cohérence :
   1. app.js      : APP_VERSION ci-dessous + commentaire d'en-tête
   2. index.html  : <span id="app-version">
   3. privacy.html: pied de page
   4. sw.js       : CACHE_VERSION (incrémenter) + commentaire
   5. README.md   : section de la nouvelle version
   6. manifest.webmanifest : champ "version" s'il est présent */
const APP_VERSION = 'v1.6.2';
const MAX_PDF_BYTES = 300 * 1024 * 1024; // au-delà, le navigateur risque de refuser le stockage
const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
const ZOOM_MIN = ZOOM_STEPS[0];
const ZOOM_MAX = ZOOM_STEPS[ZOOM_STEPS.length - 1];
const zoom = () => app.zoomValue;
const clampZoom = (value) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, value));

/* Thème Clair / Sépia / Nuit (v1.3.0) : préférence locale
   uniquement (localStorage), aucun envoi. Le thème initial est
   posé par le script inline de index.html avant le premier rendu. */
const THEME_COLORS = { light: '#075e54', sepia: '#75601f', night: '#0d1f1c' };
function applyTheme(theme, { persist = true } = {}) {
  if (!THEME_COLORS[theme]) theme = 'light';
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
    const active = btn.dataset.themeChoice === theme;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_COLORS[theme]);
  if (persist) {
    try { localStorage.setItem('lppp-theme', theme); } catch (e) { /* stockage indisponible */ }
  }
}
function initTheme() {
  applyTheme(document.documentElement.dataset.theme || 'light', { persist: false });
  document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
    btn.addEventListener('click', () => applyTheme(btn.dataset.themeChoice));
  });
}

function toast(message, ms = 3200) {
  const el = $('toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { el.hidden = true; }, ms);
}

function formatMo(bytes) {
  const mo = bytes / 1048576;
  return `${mo >= 10 ? Math.round(mo) : mo.toFixed(1).replace('.', ',').replace(',0', '')} Mo`;
}

// Ordre de grandeur lisible, décimale française : octets, Ko, Mo, Go.
// Une décimale sous 10, entier au-delà : pas de fausse précision.
function formatBytes(bytes) {
  const value = Math.max(0, Number(bytes) || 0);
  if (value < 1024) return plural(Math.round(value), 'octet');
  const units = ['Ko', 'Mo', 'Go', 'To'];
  let size = value / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  const text = size >= 10
    ? String(Math.round(size))
    : size.toFixed(1).replace('.', ',').replace(',0', '');
  return `${text} ${units[unit]}`;
}
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function firstUnreadPage(numPages, statesMap) {
  for (let page = 1; page <= numPages; page += 1) {
    if (statesMap.get(page) !== 'read') return page;
  }
  return null; // tout est lu
}

function countStates(statesMap) {
  let read = 0;
  let reread = 0;
  for (const state of statesMap.values()) {
    if (state === 'read') read += 1;
    else if (state === 'reread') reread += 1;
  }
  return { read, reread };
}

function showView(name, { focus = true } = {}) {
  for (const view of ['library', 'reader', 'map']) {
    $(`view-${view}`).hidden = view !== name;
  }
  window.scrollTo(0, 0);
  if (focus) {
    const heading = { library: 'library-title', reader: 'reader-title', map: 'map-title' }[name];
    const el = heading && $(heading);
    if (el) el.focus({ preventScroll: true });
  }
}

/* ============================================================
   Formats v1.4.0 : images, TXT, Markdown, Word .docx
   Conversion 100 % locale à l'import vers des pages stables
   (~450 mots, figées) : le lecteur, la carte, les signets et la
   recherche restent les mêmes que pour le PDF. Les bibliothèques
   (marked, DOMPurify, mammoth) sont vendorées et chargées
   paresseusement, seulement à l'import du format concerné.
   ============================================================ */

const PAGINATION_VERSION = 1;
const FORMAT_LABELS = {
  pdf: 'PDF', images: 'Images', txt: 'Texte', md: 'Markdown', docx: 'Word',
};
const docFormat = (doc) => (doc && doc.format) || 'pdf';
const MAX_TEXT_BYTES = 20 * 1024 * 1024;
const MAX_DOCX_BYTES = 50 * 1024 * 1024;
const MAX_IMAGE_BYTES = 30 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 40 * 1000 * 1000;
const MAX_DERIVED_PAGES = 5000;
const MAX_DERIVED_CHARS = 12 * 1000 * 1000;

const newDocId = () => (crypto.randomUUID
  ? crypto.randomUUID() : `doc-${Date.now()}-${Math.random()}`);
const titleFromFileName = (name) => String(name || '')
  .replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ')
  .trim() || 'Document';
const fileExtension = (name) => {
  const match = String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
  return match ? match[1] : '';
};

async function fileSignature(file) {
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const starts = (...vals) => vals.every((v, i) => bytes[i] === v);
  const ascii = (from, len) => String.fromCharCode(...bytes.slice(from, from + len));
  if (starts(0x25, 0x50, 0x44, 0x46)) return 'pdf'; // %PDF
  if (starts(0xFF, 0xD8, 0xFF)) return 'jpeg';
  if (starts(0x89, 0x50, 0x4E, 0x47)) return 'png';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'webp';
  if (ascii(0, 4) === 'GIF8') return 'gif';
  if (ascii(0, 2) === 'BM') return 'bmp';
  if (starts(0x50, 0x4B, 0x03, 0x04) || starts(0x50, 0x4B, 0x05, 0x06)) return 'zip';
  if (starts(0xD0, 0xCF, 0x11, 0xE0)) return 'ole'; // .doc/.xls anciens
  return 'unknown';
}

const IMAGE_EXTENSIONS = {
  jpg: 'jpeg', jpeg: 'jpeg', png: 'png', webp: 'webp', gif: 'gif', bmp: 'bmp',
};
const UNSUPPORTED_HINTS = {
  doc: 'cet ancien fichier Word .doc n\'est pas pris en charge : convertis-le en .docx ou en PDF',
  docm: 'ce document Word à macros n\'est pas accepté : enregistre une copie .docx sans macros, ou un PDF',
  xls: 'ce tableur Excel n\'est pas pris en charge : exporte-le en PDF pour le lire page par page',
  xlsx: 'ce tableur Excel n\'est pas pris en charge : exporte-le en PDF pour le lire page par page',
  xlsm: 'ce tableur Excel à macros n\'est pas accepté : exporte-le en PDF',
  ppt: 'cette ancienne présentation .ppt n\'est pas prise en charge : convertis-la en PDF',
  pptx: 'cette présentation PowerPoint n\'est pas prise en charge : exporte-la en PDF',
  epub: 'ce livre EPUB n\'est pas encore pris en charge : le PDF reste le format recommandé pour un livre',
  odt: 'ce document OpenDocument n\'est pas encore pris en charge : exporte-le en PDF ou en .docx',
  rtf: 'ce fichier RTF n\'est pas encore pris en charge : convertis-le en PDF ou en texte',
  html: 'ce fichier HTML n\'est pas pris en charge : enregistre la page en PDF',
  htm: 'ce fichier HTML n\'est pas pris en charge : enregistre la page en PDF',
  heic: 'cette photo HEIC n\'est pas prise en charge : convertis-la en JPG',
  heif: 'cette photo HEIF n\'est pas prise en charge : convertis-la en JPG',
  csv: 'ce fichier CSV n\'est pas pris en charge : convertis-le en texte .txt ou en PDF',
};

// Classe un fichier : format reconnu, ou raison claire du refus.
// Extension d'abord (le type MIME est peu fiable sur Android),
// signature ensuite quand le format en possède une.
async function classifyFile(file) {
  const ext = fileExtension(file.name);
  if (UNSUPPORTED_HINTS[ext]) return { error: UNSUPPORTED_HINTS[ext] };
  const signature = await fileSignature(file).catch(() => 'unknown');
  if (ext === 'pdf' || signature === 'pdf') {
    if (signature !== 'pdf') {
      return { error: 'ce fichier porte l\'extension .pdf mais n\'est pas un vrai PDF : vérifie l\'extension ou réexporte-le au bon format' };
    }
    return { format: 'pdf' };
  }
  if (IMAGE_EXTENSIONS[ext]) {
    if (signature !== IMAGE_EXTENSIONS[ext]) {
      return { error: 'cette image semble corrompue ou son extension ne correspond pas à son contenu : vérifie le fichier ou réexporte-le' };
    }
    return { format: 'images' };
  }
  if (ext === 'docx') {
    if (signature !== 'zip') {
      return { error: 'ce fichier .docx est illisible : vérifie qu\'il s\'ouvre dans Word, puis réexporte-le' };
    }
    return { format: 'docx' };
  }
  if (ext === 'txt' || ext === 'md' || ext === 'markdown') {
    if (['pdf', 'zip', 'ole', 'jpeg', 'png', 'webp', 'gif', 'bmp'].includes(signature)) {
      return { error: 'ce fichier n\'est pas du texte malgré son extension : vérifie l\'extension ou réexporte-le au bon format' };
    }
    return { format: ext === 'txt' ? 'txt' : 'md' };
  }
  if (!ext && Object.values(IMAGE_EXTENSIONS).includes(signature)) {
    return { format: 'images' };
  }
  if (!ext && signature === 'zip') return { format: 'docx' };
  if (signature === 'ole') {
    return { error: 'les anciens formats Office binaires ne sont pas pris en charge : convertis le fichier en PDF' };
  }
  return {
    error: 'format non pris en charge (acceptés : PDF, images de pages, '
      + 'texte .txt, Markdown .md, Word .docx)',
  };
}

/* ---------- Chargement paresseux des bibliothèques ---------- */

const lazyLibs = {};
function lazyOnce(key, loader, label) {
  if (!lazyLibs[key]) {
    lazyLibs[key] = loader().catch((err) => {
      delete lazyLibs[key]; // un échec (hors ligne) ne condamne pas la session
      throw new Error(`Le module ${label} n'a pas pu se charger. `
        + 'Vérifie ta connexion (nécessaire à la première utilisation), puis réessaie.');
    });
  }
  return lazyLibs[key];
}
function loadDomPurify() {
  return lazyOnce('dompurify',
    () => import('./vendor/formats/dompurify.mjs').then((mod) => mod.default),
    'de lecture');
}
function loadMarked() {
  return lazyOnce('marked',
    () => import('./vendor/formats/marked.mjs').then((mod) => mod.marked || mod.default),
    'Markdown');
}
function loadMammoth() {
  if (!lazyLibs.mammoth) {
    lazyLibs.mammoth = new Promise((resolve, reject) => {
      if (window.mammoth) { resolve(window.mammoth); return; }
      const script = document.createElement('script');
      script.src = new URL('./vendor/formats/mammoth.js', import.meta.url).href;
      script.onload = () => (window.mammoth
        ? resolve(window.mammoth)
        : reject(new Error('mammoth indisponible')));
      script.onerror = () => reject(new Error(
        'Le module Word n\'a pas pu se charger. Vérifie ta connexion '
        + '(nécessaire à la première utilisation), puis réessaie.'));
      document.head.appendChild(script);
    }).catch((err) => { delete lazyLibs.mammoth; throw err; });
  }
  return lazyLibs.mammoth;
}

// Assainissement strict : aucun script, aucun formulaire, aucune
// ressource externe. Les liens http(s) restent cliquables mais ne
// sont jamais préchargés ; les images externes sont retirées
// (hors ligne et zéro suivi), seules les images extraites d'un
// DOCX (data-asset-id) survivent.
async function sanitizeHtml(html) {
  const DOMPurify = await loadDomPurify();
  const clean = DOMPurify.sanitize(String(html || ''), {
    ALLOWED_TAGS: ['p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'em', 'strong', 'b',
      'i', 'u', 's', 'sub', 'sup', 'a', 'img', 'table', 'thead', 'tbody',
      'tfoot', 'tr', 'th', 'td', 'caption', 'figure', 'figcaption',
      'span', 'div', 'section', 'article', 'dl', 'dt', 'dd'],
    ALLOWED_ATTR: ['href', 'title', 'alt', 'colspan', 'rowspan',
      'dir', 'lang', 'data-asset-id'],
    FORBID_TAGS: ['script', 'style', 'iframe', 'form', 'object', 'embed',
      'link', 'meta', 'base', 'svg', 'math', 'video', 'audio', 'source'],
    FORBID_ATTR: ['style', 'class', 'id', 'srcset'],
  });
  const template = document.createElement('template');
  template.innerHTML = clean;
  template.content.querySelectorAll('a').forEach((a) => {
    const href = a.getAttribute('href') || '';
    if (/^https?:\/\//i.test(href)) {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    } else {
      a.removeAttribute('href'); // ancres internes et schémas exotiques
    }
  });
  template.content.querySelectorAll('img').forEach((img) => {
    if (!img.dataset.assetId) {
      const alt = img.getAttribute('alt');
      const note = document.createElement('span');
      note.className = 'derived-image-note';
      note.textContent = alt ? `🖼 ${alt} (image externe non chargée)` : '🖼 (image externe non chargée)';
      img.replaceWith(note);
    } else {
      img.removeAttribute('src');
      img.setAttribute('loading', 'lazy');
    }
  });
  return template.innerHTML;
}

/* ---------- Pagination stable (~450 mots) ---------- */

const countWords = (text) => (String(text || '').match(/\S+/g) || []).length;

function splitSentences(text) {
  const parts = String(text).match(/[^.!?…。！？]+[.!?…。！？]+["»”’)]*\s*|[^.!?…。！？]+$/g);
  return (parts || [text]).map((part) => part.trim()).filter(Boolean);
}

// Découpe un bloc trop long aux phrases, puis aux mots si une
// phrase elle-même dépasse la cible. Jamais au milieu d'un mot.
function splitLongText(text, target = 450) {
  const chunks = [];
  let current = '';
  let currentWords = 0;
  const push = () => {
    if (current.trim()) chunks.push(current.trim());
    current = '';
    currentWords = 0;
  };
  for (const sentence of splitSentences(text)) {
    const words = sentence.split(/\s+/).filter(Boolean);
    if (words.length > target) {
      push();
      for (let i = 0; i < words.length; i += target) {
        chunks.push(words.slice(i, i + target).join(' '));
      }
      continue;
    }
    if (currentWords && currentWords + words.length > target) push();
    current += (current ? ' ' : '') + sentence;
    currentWords += words.length;
  }
  push();
  return chunks.length ? chunks : [String(text || '')];
}

function blocksFromHtml(html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const blocks = [];
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent.trim();
        if (text) blocks.push({ tag: 'p', html: `<p dir="auto">${escapeHtml(text)}</p>`, text });
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const tag = child.tagName.toLowerCase();
      if (['div', 'section', 'article', 'main', 'figure'].includes(tag)
          && child.querySelector('p,h1,h2,h3,h4,h5,h6,ul,ol,table,blockquote,pre')) {
        walk(child);
        continue;
      }
      const text = (child.textContent || '').replace(/\s+/g, ' ').trim();
      const hasImage = Boolean(child.querySelector && child.querySelector('img'));
      if (!text && !hasImage && tag !== 'hr') continue;
      if (!child.hasAttribute('dir')) child.setAttribute('dir', 'auto');
      blocks.push({
        tag,
        html: child.outerHTML,
        text,
        heading: /^h[1-6]$/.test(tag) ? Number(tag[1]) : 0,
        heavy: hasImage || tag === 'table' || tag === 'pre',
      });
    }
  };
  walk(template.content);
  return blocks;
}

// Un bloc énorme (paragraphe de plusieurs milliers de mots, très
// grand tableau) est découpé proprement ; la mise en forme inline
// d'un paragraphe découpé est simplifiée, le texte est intact.
function expandLargeBlocks(blocks) {
  const out = [];
  for (const block of blocks) {
    const words = countWords(block.text);
    if (block.tag === 'table' && words > 700) {
      const template = document.createElement('template');
      template.innerHTML = block.html;
      const table = template.content.querySelector('table');
      const rows = table ? [...table.querySelectorAll('tr')] : [];
      const header = rows.length && rows[0].querySelector('th') ? rows[0] : null;
      const bodyRows = header ? rows.slice(1) : rows;
      for (let i = 0; i < bodyRows.length; i += 40) {
        const chunk = bodyRows.slice(i, i + 40);
        const caption = table.querySelector(':scope > caption');
        const tfoot = table.querySelector(':scope > tfoot');
        const html = '<div class="derived-table-wrap"><table dir="auto">'
          + (caption && i === 0 ? caption.outerHTML : '')
          + (header ? `<thead>${header.outerHTML}</thead>` : '')
          + `<tbody>${chunk.map((r) => r.outerHTML).join('')}</tbody>`
          + (tfoot && i + 40 >= bodyRows.length ? tfoot.outerHTML : '')
          + '</table></div>';
        out.push({
          tag: 'table', html, heavy: true,
          text: chunk.map((r) => r.textContent.replace(/\s+/g, ' ').trim()).join('\n'),
        });
      }
      continue;
    }
    if (words > 700 && ['p', 'li', 'blockquote', 'pre', 'ul', 'ol', 'dl', 'div'].includes(block.tag)) {
      for (const chunk of splitLongText(block.text)) {
        const tag = block.tag === 'li' ? 'p' : block.tag;
        out.push({
          tag,
          html: `<${tag} dir="auto">${escapeHtml(chunk)}</${tag}>`,
          text: chunk,
        });
      }
      continue;
    }
    out.push(block);
  }
  return out;
}

// Pages figées : cible ~450 mots, un titre reste avec la suite,
// un bloc lourd (image/tableau) ne s'entasse pas sur une page déjà
// pleine. Le sommaire pointe sur la page où chaque titre tombe.
function paginateBlocks(rawBlocks) {
  const blocks = expandLargeBlocks(rawBlocks);
  const pages = [];
  const outline = [];
  let current = [];
  let currentWords = 0;
  const flush = () => {
    if (!current.length) return;
    pages.push({
      page: pages.length + 1,
      html: current.map((b) => b.html).join('\n'),
      text: current.map((b) => b.text).filter(Boolean).join('\n'),
    });
    current = [];
    currentWords = 0;
  };
  blocks.forEach((block, index) => {
    const words = Math.max(countWords(block.text), block.heavy ? 60 : 0);
    const next = blocks[index + 1];
    if (current.length && block.heading && currentWords > 320) flush();
    else if (current.length && currentWords >= 450) flush();
    else if (current.length && currentWords + words > 620 && currentWords > 240) flush();
    else if (current.length && block.heavy && currentWords > 380) flush();
    if (block.heading) {
      outline.push({
        title: block.text.slice(0, 120) || `Page ${pages.length + 1}`,
        page: pages.length + 1,
        depth: Math.min(block.heading - 1, 4),
      });
    }
    current.push(block);
    currentWords += words;
    if (block.heavy && currentWords > 520 && next && !next.heading) flush();
  });
  flush();
  if (!pages.length) pages.push({ page: 1, html: '<p dir="auto"></p>', text: '' });
  return { pages, outline: outline.slice(0, 500) };
}

function checkDerivedLimits(pages, fileName) {
  const chars = pages.reduce((sum, p) => sum + p.text.length, 0);
  if (pages.length > MAX_DERIVED_PAGES) {
    throw new Error(`« ${fileName} » donnerait ${pages.length} pages de lecture `
      + `(maximum ${MAX_DERIVED_PAGES}). Convertis-le en PDF pour l'ajouter.`);
  }
  if (chars > MAX_DERIVED_CHARS) {
    throw new Error(`« ${fileName} » contient trop de texte à convertir `
      + `(${Math.round(chars / 1000000)} millions de caractères, maximum 12). `
      + 'Convertis-le en PDF pour l\'ajouter.');
  }
}

/* ---------- TXT / Markdown ---------- */

function decodeTextBuffer(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
    return new TextDecoder('utf-8').decode(bytes);
  }
  if (bytes[0] === 0xFF && bytes[1] === 0xFE) {
    return new TextDecoder('utf-16le').decode(bytes);
  }
  if (bytes[0] === 0xFE && bytes[1] === 0xFF) {
    return new TextDecoder('utf-16be').decode(bytes);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

async function convertTextFile(file, format) {
  if (file.size > MAX_TEXT_BYTES) {
    throw new Error(`« ${file.name} » est trop gros pour un fichier texte `
      + `(${formatMo(file.size)}, maximum ${formatMo(MAX_TEXT_BYTES)}).`);
  }
  const buffer = await file.arrayBuffer();
  const raw = decodeTextBuffer(buffer);
  if (raw.includes('\u0000')) {
    throw new Error(`« ${file.name} » contient des données binaires : ce n'est pas du texte lisible.`);
  }
  const text = raw.replace(/\r\n?/g, '\n');
  let blocks;
  if (format === 'md') {
    const marked = await loadMarked();
    const html = await sanitizeHtml(marked.parse(text, { gfm: true, breaks: false }));
    blocks = blocksFromHtml(html);
  } else {
    blocks = text.split(/\n[ \t]*\n/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean)
      .map((paragraph) => {
        const lines = paragraph.split('\n').map((line) => line.trim()).filter(Boolean);
        return {
          tag: 'p',
          html: `<p dir="auto">${lines.map(escapeHtml).join('<br>')}</p>`,
          text: lines.join(' '),
        };
      });
  }
  if (!blocks.length) {
    throw new Error(`« ${file.name} » ne contient aucun texte à lire.`);
  }
  const { pages, outline } = paginateBlocks(blocks);
  checkDerivedLimits(pages, file.name);
  return { pages, outline, assets: [], buffer };
}

/* ---------- Word .docx ---------- */

// Lecture du répertoire central ZIP sans décompression : limites
// anti-zip-bomb, rejet macros/chiffré, présence des pièces DOCX.
function inspectDocxArchive(buffer, fileName) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let eocd = -1;
  const min = Math.max(0, bytes.length - 22 - 65536);
  for (let i = bytes.length - 22; i >= min; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error(`« ${fileName} » est un .docx illisible : vérifie qu'il s'ouvre dans Word, puis réexporte-le.`);
  const count = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  if (count > 2000) {
    throw new Error(`« ${fileName} » contient trop d'éléments (${count}) pour être converti en toute sécurité.`);
  }
  const names = new Set();
  let totalUncompressed = 0;
  for (let i = 0; i < count; i += 1) {
    if (offset + 46 > bytes.length || view.getUint32(offset, true) !== 0x02014b50) {
      throw new Error(`« ${fileName} » est un .docx illisible : vérifie qu'il s'ouvre dans Word, puis réexporte-le.`);
    }
    const flags = view.getUint16(offset + 8, true);
    const compressed = view.getUint32(offset + 20, true);
    const uncompressed = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const name = new TextDecoder().decode(
      bytes.slice(offset + 46, offset + 46 + nameLength));
    names.add(name);
    if (flags & 0x1) {
      throw new Error(`« ${fileName} » est chiffré ou protégé par un mot de passe : enlève la protection puis réessaie.`);
    }
    if (/vbaProject|vbaData|\.bin$/i.test(name) && /macro|vba/i.test(name)) {
      throw new Error(`« ${fileName} » contient des macros : enregistre une copie .docx sans macros, ou un PDF.`);
    }
    totalUncompressed += uncompressed;
    if (uncompressed > 80 * 1024 * 1024
        || (compressed > 0 && uncompressed / compressed > 120
          && uncompressed > 10 * 1024 * 1024)) {
      throw new Error(`« ${fileName} » est trop complexe pour être converti en toute sécurité. Convertis-le en PDF pour l'ajouter.`);
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  if (totalUncompressed > 250 * 1024 * 1024) {
    throw new Error(`« ${fileName} » est trop volumineux une fois décompressé pour être converti en toute sécurité.`);
  }
  if (!names.has('[Content_Types].xml') || !names.has('word/document.xml')) {
    throw new Error(`« ${fileName} » n'est pas un document Word .docx valide.`);
  }
}

async function convertDocxFile(file) {
  if (file.size > MAX_DOCX_BYTES) {
    throw new Error(`« ${file.name} » est trop gros pour un document Word `
      + `(${formatMo(file.size)}, maximum ${formatMo(MAX_DOCX_BYTES)}). `
      + 'Convertis-le en PDF pour l\'ajouter.');
  }
  const buffer = await file.arrayBuffer();
  inspectDocxArchive(buffer, file.name);
  const mammoth = await loadMammoth();
  const assets = [];
  let assetCounter = 0;
  const result = await mammoth.convertToHtml(
    { arrayBuffer: buffer.slice(0) },
    {
      styleMap: [
        "p[style-name='Title'] => h1:fresh",
        "p[style-name='Titre'] => h1:fresh",
        "p[style-name='Subtitle'] => h2:fresh",
        "p[style-name='Sous-titre'] => h2:fresh",
      ],
      convertImage: mammoth.images.imgElement(async (image) => {
        const base64 = await image.readAsBase64String();
        const binary = atob(base64);
        const data = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) data[i] = binary.charCodeAt(i);
        assetCounter += 1;
        if (assetCounter > 500 || assets.reduce((sum, a) => sum + a.blob.size, 0) + data.length > 150 * 1024 * 1024) {
          throw new Error('Ce document Word contient trop d\'images pour être converti en toute sécurité. Convertis-le en PDF pour l\'ajouter.');
        }
        const assetId = `img-${assetCounter}`;
        assets.push({
          assetId,
          blob: new Blob([data], { type: image.contentType || 'image/png' }),
          mime: image.contentType || 'image/png',
        });
        return { src: '', 'data-asset-id': assetId };
      }),
    });
  const html = await sanitizeHtml(result.value || '');
  const blocks = blocksFromHtml(html);
  if (!blocks.length) {
    throw new Error(`« ${file.name} » ne contient aucun texte à lire.`);
  }
  const { pages, outline } = paginateBlocks(blocks);
  checkDerivedLimits(pages, file.name);
  return { pages, outline, assets, buffer };
}

/* ---------- Images de pages ---------- */

const naturalCompare = (a, b) => a.name.localeCompare(
  b.name, 'fr', { numeric: true, sensitivity: 'base' });

function imagesBookTitle(files) {
  const first = titleFromFileName(files[0].name)
    .replace(/\b(page|img|image|scan|photo)?\s*\d+\s*$/i, '').trim();
  if (first && first.length > 2 && !/^(page|img|image|scan|photo)$/i.test(first)) {
    return first;
  }
  return files.length > 1 ? 'Pages photographiées' : 'Page photographiée';
}

async function convertImageFiles(files) {
  const sorted = [...files].sort(naturalCompare);
  if (sorted.length > 1000) {
    throw new Error('Trop d\'images en une fois (maximum 1 000 images, une par page).');
  }
  const pages = [];
  const assets = [];
  const hashes = [];
  let totalSize = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const file = sorted[i];
    if (file.size === 0) throw new Error(`« ${file.name} » est vide (0 octet).`);
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error(`« ${file.name} » est trop grosse (${formatMo(file.size)}, maximum ${formatMo(MAX_IMAGE_BYTES)} par image).`);
    }
    totalSize += file.size;
    let bitmap = null;
    try {
      bitmap = await createImageBitmap(file);
      if (bitmap.width * bitmap.height > MAX_IMAGE_PIXELS) {
        throw new Error(`« ${file.name} » est trop grande en pixels (${bitmap.width}×${bitmap.height}) pour être lue confortablement.`);
      }
    } catch (err) {
      if (err && /trop grande/.test(err.message)) throw err;
      throw new Error(`« ${file.name} » n'a pas pu être décodée comme image.`);
    } finally {
      if (bitmap && bitmap.close) bitmap.close();
    }
    const assetId = `page-${i + 1}`;
    assets.push({ assetId, blob: file, mime: file.type || 'image/jpeg', name: file.name });
    pages.push({ page: i + 1, html: '', text: '', assetId });
    hashes.push(await sha256Hex(await file.arrayBuffer()).catch(() => null));
  }
  // Empreinte de l'ensemble ordonné : l'ordre fait partie de
  // l'identité du livre (sauvegarde/restauration).
  const fingerprintSource = hashes.every(Boolean)
    ? hashes.join('\n')
    : sorted.map((f) => `${f.name}:${f.size}`).join('\n');
  const sha256 = await sha256Hex(
    new TextEncoder().encode(fingerprintSource).buffer).catch(() => null);
  return { pages, outline: [], assets, sha256, totalSize, sorted };
}


/* ============================================================
   Bibliothèque
   ============================================================ */

function reportUnexpected(err) {
  console.error(err);
  toast('Un problème est survenu. Réessaie ; ta progression est intacte.', 6000);
}

async function cleanupOrphans() {
  if (app.orphansCleaned) return;
  app.orphansCleaned = true;
  try {
    const docs = await dbGetAllDocs();
    const ids = new Set(docs.map((d) => d.id));
    await idbTx(['pageStates', 'bookmarks', 'derivedPages', 'derivedAssets', 'docMeta'],
      'readwrite', (tx) => {
        const metaStore = tx.objectStore('docMeta');
        const metaReq = metaStore.getAllKeys();
        metaReq.onsuccess = () => {
          for (const key of metaReq.result) {
            if (!ids.has(key)) metaStore.delete(key);
          }
        };
        for (const storeName of ['pageStates', 'bookmarks', 'derivedPages', 'derivedAssets']) {
          const store = tx.objectStore(storeName);
          const req = store.getAllKeys();
          req.onsuccess = () => {
            for (const key of req.result) {
              if (Array.isArray(key) && !ids.has(key[0])) store.delete(key);
            }
          };
        }
      });
  } catch (err) { console.warn('Nettoyage des orphelins impossible :', err); }
}

/* ============================================================
   Espace utilisé sur l'appareil (v1.4.3)
   Ordre de grandeur honnête, 100 % local :
   - documents : somme des tailles réelles stockées (fichier source,
     pages de lecture dérivées, images/assets), lues via Blob.size
     et la longueur UTF-8 des textes, sans charger les fichiers ;
   - total : navigator.storage.estimate() quand le navigateur le
     fournit (application + caches + documents, pour cette origine) ;
   - détail : usageDetails sépare caches et IndexedDB ; un excédent
     IndexedDB est une copie temporaire du navigateur, jamais
     attribuée à l'application (v1.4.6) ;
   - sans cette API : on affiche la part documents seule et on le dit.
   Le résultat par document est mis en cache mémoire : le curseur
   IndexedDB ne repasse que si la bibliothèque change.
   ============================================================ */

function dbCursorEach(storeName, onValue) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      try { onValue(cursor.value); } catch (err) { reject(err); return; }
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

const utf8Bytes = (text) => (text ? new Blob([text]).size : 0);

async function documentStoredSizes(docs) {
  const key = docs.map((d) => `${d.id}:${d.numPages}:${d.blob ? d.blob.size : 0}`).join('|');
  if (app.storageSizes && app.storageSizesKey === key) return app.storageSizes;
  const sizes = new Map();
  for (const doc of docs) {
    // Images : pas de blob source, les assets comptent ci-dessous.
    // Autres formats : le fichier source est conservé tel quel.
    const source = doc.blob && typeof doc.blob.size === 'number'
      ? doc.blob.size
      : (docFormat(doc) === 'images' ? 0 : (Number(doc.size) || 0));
    sizes.set(doc.id, source);
  }
  const add = (docId, bytes) => {
    if (sizes.has(docId) && bytes > 0) sizes.set(docId, sizes.get(docId) + bytes);
  };
  await Promise.all([
    dbCursorEach('derivedPages', (page) => {
      add(page.docId, utf8Bytes(page.html) + utf8Bytes(page.text));
    }).catch(() => {}),
    dbCursorEach('derivedAssets', (asset) => {
      add(asset.docId, asset.blob && typeof asset.blob.size === 'number'
        ? asset.blob.size : 0);
    }).catch(() => {}),
  ]);
  app.storageSizes = sizes;
  app.storageSizesKey = key;
  return sizes;
}

function setStorageDetail(lines) {
  const detailEl = $('storage-usage-detail');
  if (!detailEl) return;
  detailEl.innerHTML = lines
    .map((line) => `<span class="storage-line">${escapeHtml(line)}</span>`)
    .join('');
}

async function refreshStorageUsage(documentsBytes = app.documentsBytes) {
  const totalEl = $('storage-usage-total');
  const detailEl = $('storage-usage-detail');
  if (!totalEl || !detailEl || documentsBytes === null) return;
  const token = ++app.storageToken;
  let usage = null;
  let usageDetails = null;
  if (navigator.storage && typeof navigator.storage.estimate === 'function') {
    try {
      const estimate = await Promise.race([
        navigator.storage.estimate(),
        new Promise((resolve) => { setTimeout(() => resolve(null), 1500); }),
      ]);
      if (estimate && Number.isFinite(estimate.usage)) {
        usage = estimate.usage;
        if (estimate.usageDetails
          && typeof estimate.usageDetails === 'object') {
          usageDetails = estimate.usageDetails;
        }
      }
    } catch { usage = null; }
  }
  if (token !== app.storageToken) return; // un calcul plus récent a gagné
  const documentsText = `Documents : environ ${formatBytes(documentsBytes)}`;
  if (usage === null) {
    totalEl.textContent = 'Espace utilisé sur cet appareil : '
      + `environ ${formatBytes(documentsBytes)} pour tes documents`;
    setStorageDetail([documentsText,
      'Application et caches : non mesurables dans ce navigateur '
      + '(quelques mégaoctets en général).']);
    return;
  }
  // L'estimation du navigateur peut être inférieure à la somme des
  // fichiers (compression, arrondis) : ne jamais afficher un reste
  // négatif ni un total inférieur aux documents connus.
  const total = Math.max(usage, documentsBytes);
  totalEl.textContent = 'Espace utilisé sur cet appareil : '
    + `environ ${formatBytes(total)}`;
  // Détail honnête (v1.4.6) : le reste de l'estimation n'est pas
  // forcément l'application. Pendant la lecture, le navigateur peut
  // conserver temporairement une ancienne copie des documents dans
  // IndexedDB (jusqu'à sa compaction interne) : constaté en v1.4.5,
  // 55 → 93 Mo après reprise d'un livre de 39 Mo, caches inchangés.
  // usageDetails, quand il existe, sépare caches et IndexedDB.
  const cachesBytes = usageDetails
    && Number.isFinite(usageDetails.caches) ? usageDetails.caches : null;
  const idbBytes = usageDetails
    && Number.isFinite(usageDetails.indexedDB) ? usageDetails.indexedDB : null;
  if (cachesBytes !== null && idbBytes !== null) {
    const tempBytes = Math.max(0, idbBytes - documentsBytes);
    // Seuil : progression/signets et arrondis restent sous quelques
    // centaines de Ko ; au-delà, c'est une copie temporaire réelle.
    const tempThreshold = Math.max(2 * 1024 * 1024, documentsBytes * 0.1);
    const lines = [documentsText,
      `Application et caches : environ ${formatBytes(cachesBytes)}`];
    if (tempBytes > tempThreshold) {
      lines.push(`Copie temporaire du navigateur : environ ${formatBytes(tempBytes)} `
        + '(ancienne copie des documents, elle disparaîtra d\'elle-même).');
    }
    setStorageDetail(lines);
    return;
  }
  setStorageDetail(usage > documentsBytes
    ? [documentsText,
      'Application, caches et copie temporaire du navigateur : '
      + `environ ${formatBytes(usage - documentsBytes)}`]
    : [documentsText,
      "Application et caches inclus dans l'estimation du navigateur."]);
}

async function renderLibrary() {
  await cleanupOrphans();
  const [docs, allStates, allBookmarks, allMeta] = await Promise.all([
    dbGetAllDocs(), dbGetAllStates(), dbGetAllBookmarks(),
    dbGetAllDocMeta().catch(() => []),
  ]);
  mergeDocMeta(docs, allMeta);
  const statesByDoc = new Map();
  for (const st of allStates) {
    if (!statesByDoc.has(st.docId)) statesByDoc.set(st.docId, new Map());
    statesByDoc.get(st.docId).set(st.page, st.state);
  }

  docs.sort((a, b) => (b.lastOpenedAt || b.addedAt) - (a.lastOpenedAt || a.addedAt));
  updateBackupCard(allStates.length > 0 || allBookmarks.length > 0,
    allStates.length + allBookmarks.length);
  const storedSizes = await documentStoredSizes(docs).catch(() => new Map());
  app.documentsBytes = docs.reduce(
    (sum, doc) => sum + (storedSizes.get(doc.id) || 0), 0);
  refreshStorageUsage(app.documentsBytes).catch(() => {});
  // L'estimation du navigateur bouge autour d'une mise à jour
  // (purge/recréation des caches, comptabilité différée) : mesuré
  // en v1.4.9, caches 4,2 → 7,6 → 4,2 Mo sans que les documents
  // changent. Une re-mesure différée affiche la valeur stabilisée
  // sans attendre une lecture ; aucune variation n'est masquée,
  // le premier chiffre reste affiché entre-temps.
  clearTimeout(app.storageRecheckTimer);
  app.storageRecheckTimer = setTimeout(() => {
    if (!$('view-library').hidden) refreshStorageUsage().catch(() => {});
  }, 2500);

  const list = $('library-list');
  list.innerHTML = '';
  $('onboarding').hidden = docs.length > 0;

  for (const doc of docs) {
    const states = statesByDoc.get(doc.id) || new Map();
    const { read, reread } = countStates(states);
    const percent = doc.numPages ? Math.min(100, Math.round((read / doc.numPages) * 100)) : 0;
    const remaining = Math.max(0, doc.numPages - read);
    const finished = doc.numPages > 0 && remaining === 0;
    const resume = firstUnreadPage(doc.numPages, states);

    const card = document.createElement('article');
    card.className = 'doc-card';
    card.innerHTML = `
      <div class="doc-head">
        <h3 title="${escapeHtml(doc.title)}">${escapeHtml(doc.title)}</h3>
        <span class="doc-icon-actions">
          <button class="doc-icon-btn" data-action="rename" title="Renommer"
                  aria-label="Renommer ${escapeHtml(doc.title)}">✎</button>
          <button class="doc-icon-btn doc-icon-danger" data-action="delete" title="Supprimer"
                  aria-label="Supprimer ${escapeHtml(doc.title)}">🗑</button>
        </span>
      </div>
      <p class="doc-meta"><span class="doc-meta-line"><span class="format-badge format-badge--${FORMAT_LABELS[docFormat(doc)] ? docFormat(doc) : 'document'}">${FORMAT_LABELS[docFormat(doc)] || 'Document'}</span>${finished ? '<span class="finished-badge">✓ Terminé</span>' : ''}${read} page${read > 1 ? 's' : ''} lue${read > 1 ? 's' : ''} sur ${doc.numPages} · ${percent}&nbsp;%</span><span class="doc-meta-line">${finished ? 'Toutes les pages sont lues' : `${remaining} page${remaining > 1 ? 's' : ''} restante${remaining > 1 ? 's' : ''}`}${reread ? ` · ${reread} à relire` : ''}</span><span class="doc-meta-line">Poids du document : environ ${formatBytes(storedSizes.get(doc.id) || 0)}</span></p>
      <div class="progress-track" role="progressbar" aria-valuenow="${percent}"
           aria-valuemin="0" aria-valuemax="100"
           aria-label="Progression de ${escapeHtml(doc.title)} : ${percent} %">
        <div class="progress-fill" style="width:${percent}%"></div>
      </div>
      <div class="doc-actions">
        <button class="btn btn-primary btn-resume" data-action="resume">
          ${resume ? `▶ Reprendre · page ${resume}` : '↺ Relire depuis le début'}
        </button>
        <button class="btn btn-outline btn-map" data-action="map">▦ Carte</button>
      </div>`;

    card.querySelector('[data-action="resume"]').addEventListener('click', () => {
      if (resume) openDocument(doc.id, resume).catch(reportUnexpected);
      else restartDocument(doc, () => openDocument(doc.id, 1).catch(reportUnexpected));
    });
    card.querySelector('[data-action="map"]').addEventListener('click', async () => {
      await openDocument(doc.id, resume || 1, { showMap: true }).catch(reportUnexpected);
    });
    card.querySelector('[data-action="rename"]').addEventListener('click', () =>
      renameDocument(doc));
    card.querySelector('[data-action="delete"]').addEventListener('click', () =>
      deleteDocument(doc, storedSizes.get(doc.id)));

    list.appendChild(card);
  }
}

function pdfErrorMessage(err, fileName) {
  const name = err && err.name;
  const message = String((err && err.message) || '');
  if (name === 'PasswordException' || /password/i.test(message)) {
    return `« ${fileName} » est protégé par un mot de passe : ` +
      'enlève la protection puis réessaie.';
  }
  if (name === 'InvalidPDFException' || /invalid pdf|corrupt|missing pdf/i.test(message)) {
    return `« ${fileName} » n'est pas un PDF lisible (fichier corrompu ou incomplet).`;
  }
  if (name === 'QuotaExceededError' || /quota/i.test(message)) {
    return `Pas assez de place sur l'appareil pour « ${fileName} ». ` +
      'Libère de l\'espace ou supprime un livre, puis réessaie.';
  }
  return `Impossible d'ajouter « ${fileName} ». Réessaie, ou vérifie que le fichier s'ouvre dans un autre lecteur PDF.`;
}

async function checkStorageRoom(bytes, label) {
  if (navigator.storage && navigator.storage.estimate) {
    const { quota = 0, usage = 0 } = await navigator.storage.estimate().catch(() => ({}));
    if (quota && bytes > (quota - usage) * 0.95) {
      throw new Error(`Pas assez de place sur l'appareil pour ${label} `
        + `(${formatMo(bytes)}). Libère de l'espace puis réessaie.`);
    }
  }
}

async function findDuplicate(sha256) {
  if (!sha256) return null;
  const docs = mergeDocMeta(await dbGetAllDocs(),
    await dbGetAllDocMeta().catch(() => []));
  return docs.find((d) => d.sha256 === sha256) || null;
}

async function importPdfFile(file) {
  if (file.size > MAX_PDF_BYTES) {
    throw new Error(`« ${file.name} » est trop gros (${formatMo(file.size)}, `
      + `maximum ${formatMo(MAX_PDF_BYTES)}).`);
  }
  await checkStorageRoom(file.size, `« ${file.name} »`);
  let pdf = null;
  try {
    const buffer = await file.arrayBuffer();
    pdf = await pdfjsLib.getDocument({
      data: new Uint8Array(buffer.slice(0)),
      cMapUrl: CMAP_URL, cMapPacked: true, standardFontDataUrl: STANDARD_FONT_URL,
    }).promise;
    const doc = {
      id: newDocId(),
      title: titleFromFileName(file.name),
      fileName: file.name,
      format: 'pdf',
      size: file.size,
      numPages: pdf.numPages,
      blob: file,
      addedAt: Date.now(),
      sha256: await sha256Hex(buffer).catch(() => null),
      lastPage: 1,
      lastOpenedAt: Date.now(),
    };
    const duplicate = await findDuplicate(doc.sha256);
    if (duplicate) return { ...duplicate, duplicate: true };
    await dbPutDoc(doc);
    return doc;
  } catch (err) {
    if (err && /trop gros|Pas assez de place/.test(err.message || '')) throw err;
    throw new Error(pdfErrorMessage(err, file.name));
  } finally {
    if (pdf) await pdf.destroy().catch(() => {});
  }
}

async function importDerivedFile(file, format) {
  await checkStorageRoom(file.size * 2, `« ${file.name} »`);
  const converted = format === 'docx'
    ? await convertDocxFile(file)
    : await convertTextFile(file, format);
  const doc = {
    id: newDocId(),
    title: titleFromFileName(file.name),
    fileName: file.name,
    format,
    paginationVersion: PAGINATION_VERSION,
    outline: converted.outline,
    size: file.size,
    numPages: converted.pages.length,
    blob: file,
    addedAt: Date.now(),
    sha256: await sha256Hex(converted.buffer).catch(() => null),
    lastPage: 1,
    lastOpenedAt: Date.now(),
  };
  const duplicate = await findDuplicate(doc.sha256);
  if (duplicate) return { ...duplicate, duplicate: true };
  await dbPutDocumentBundle(doc, converted.pages, converted.assets);
  return doc;
}

async function importImageBook(files) {
  const total = files.reduce((sum, f) => sum + f.size, 0);
  if (total > MAX_PDF_BYTES) {
    throw new Error(`Ce lot d'images est trop gros (${formatMo(total)}, `
      + `maximum ${formatMo(MAX_PDF_BYTES)}).`);
  }
  await checkStorageRoom(total, 'ce lot d\'images');
  const converted = await convertImageFiles(files);
  const doc = {
    id: newDocId(),
    title: imagesBookTitle(converted.sorted),
    fileName: converted.sorted[0].name,
    format: 'images',
    paginationVersion: PAGINATION_VERSION,
    outline: [],
    size: converted.totalSize,
    numPages: converted.pages.length,
    blob: null,
    addedAt: Date.now(),
    sha256: converted.sha256,
    lastPage: 1,
    lastOpenedAt: Date.now(),
  };
  const duplicate = await findDuplicate(doc.sha256);
  if (duplicate) return { ...duplicate, duplicate: true };
  await dbPutDocumentBundle(doc, converted.pages, converted.assets);
  return doc;
}

async function importFiles(fileList) {
  const all = [...fileList];
  if (!all.length) return;
  const failures = [];
  const classified = [];
  for (const file of all) {
    if (file.size === 0) {
      failures.push(`« ${file.name} » est vide (0 octet)`);
      continue;
    }
    const result = await classifyFile(file);
    if (result.error) {
      failures.push(`« ${file.name} » : ${result.error}`);
      continue;
    }
    classified.push({ file, format: result.format });
  }

  const imageFiles = classified.filter((c) => c.format === 'images').map((c) => c.file);
  const others = classified.filter((c) => c.format !== 'images');
  let imported = 0;
  const duplicates = [];
  const notes = [];
  const jobs = others.map(({ file, format }) => ({
    label: file.name,
    run: () => (format === 'pdf' ? importPdfFile(file) : importDerivedFile(file, format)),
  }));
  if (imageFiles.length) {
    jobs.push({
      label: imageFiles.length > 1
        ? `${imageFiles.length} images (un seul livre)` : imageFiles[0].name,
      run: () => importImageBook(imageFiles),
    });
  }
  for (const job of jobs) {
    try {
      toast(`Ajout de « ${job.label} »…`, 20000);
      const doc = await job.run();
      if (doc.duplicate) {
        duplicates.push(doc.title);
        continue;
      }
      imported += 1;
      if (doc.format === 'docx') {
        notes.push('mise en forme Word simplifiée pour la lecture (contenu fidèle, pas un fac-similé)');
      } else if (doc.format === 'images' && doc.numPages > 1) {
        notes.push(`${doc.numPages} images regroupées en un seul livre, dans l'ordre naturel des noms`);
      }
    } catch (err) {
      console.warn(err);
      const message = err && err.message ? err.message : '';
      failures.push(/quota|place/i.test(message)
        ? `pas assez de place sur l'appareil pour « ${job.label} »`
        : (message.replace(/\.$/, '') || `impossible d'ajouter « ${job.label} »`));
    }
  }
  if (imported) await renderLibrary();
  const parts = [];
  if (imported) parts.push(`${plural(imported, 'document')} ajouté${imported > 1 ? 's' : ''} à ta bibliothèque`);
  if (duplicates.length) {
    parts.push(`déjà présent${duplicates.length > 1 ? 's' : ''}, non réimporté${duplicates.length > 1 ? 's' : ''} : ${duplicates.map((t) => `« ${t} »`).join(', ')}`);
  }
  if (notes.length) parts.push(notes.join(' ; '));
  if (failures.length) {
    parts.push(`${plural(failures.length, 'refus')} : ${failures.join(' ; ')}`);
  }
  if (parts.length) {
    toast(`${parts.join('. ')}.`, failures.length || duplicates.length ? 9000 : 5000);
  }
}

function renameDocument(doc) {
  const dialog = $('dialog-rename');
  const input = $('rename-input');
  input.value = doc.title;
  dialog.returnValue = '';
  dialog.showModal();
  input.select();
  dialog.onclose = async () => {
    if (dialog.returnValue !== 'ok') return;
    const title = input.value.trim().slice(0, 120);
    if (!title) {
      toast('Titre vide : le document n\'a pas été renommé.', 5000);
      return;
    }
    const previous = doc.title;
    doc.title = title;
    try {
      await dbRenameDocument(doc.id, title);
    } catch (err) {
      doc.title = previous;
      console.error(err);
      toast('Le renommage a échoué : rien n\'a changé.', 6000);
      return;
    }
    if (app.doc && app.doc.id === doc.id) {
      app.doc.title = title;
      $('reader-title').textContent = title;
      $('map-title').textContent = title;
    }
    await renderLibrary();
    toast('Document renommé.');
  };
}

function deleteDocument(doc, storedBytes) {
  const dialog = $('dialog-delete');
  $('delete-text').textContent = `« ${doc.title} » (${plural(doc.numPages, 'page')}`
    + `${Number.isFinite(storedBytes) ? ` · environ ${formatBytes(storedBytes)}` : ''})`;
  dialog.returnValue = '';
  dialog.showModal();
  dialog.onclose = async () => {
    if (dialog.returnValue !== 'ok') return;
    try {
      await dbDeleteDocument(doc.id);
    } catch (err) {
      console.error(err);
      toast('La suppression a échoué : le document est toujours là.', 6000);
      return;
    }
    if (app.doc && app.doc.id === doc.id) {
      cancelSearchIndex();
      clearSearchHighlight();
      closeCurrentDocument();
      app.doc = null;
      app.states = new Map();
      app.bookmarks = new Map();
      app.outline = [];
      app.searchIndex = null;
      app.session = null;
      updateSessionUi();
      stopRevision();
    }
    await renderLibrary();
    toast('Document supprimé.');
  };
}

// « Relire depuis le début » : recommencer réellement la lecture.
// Confirmation d'abord ; les signets sont conservés, seule la
// progression (lues et à relire) est démarquée, atomiquement.
function restartDocument(doc, onDone) {
  const dialog = $('dialog-restart');
  $('restart-text').textContent = `« ${doc.title} » (${plural(doc.numPages, 'page')})`;
  dialog.returnValue = '';
  dialog.showModal();
  dialog.onclose = async () => {
    if (dialog.returnValue !== 'ok') return;
    try {
      await dbResetProgress(doc.id);
    } catch (err) {
      console.error(err);
      toast('Impossible de recommencer : le stockage de l\'appareil est '
        + 'peut-être plein. Ta progression est intacte.', 6000);
      return;
    }
    if (app.doc && app.doc.id === doc.id) {
      app.states = new Map();
      app.session = null;
      updateSessionUi();
      stopRevision();
      app.doc.lastPage = 1;
      clearSearchHighlight();
      updateReaderUi();
    }
    refreshStorageUsage().catch(() => {});
    toast('Document recommencé : toutes les pages sont à lire. Bonne relecture !', 4500);
    if (onDone) await onDone();
  };
}

/* ============================================================
   Lecteur
   ============================================================ */

function closeCurrentDocument() {
  if (app.renderTask) {
    app.renderTask.cancel();
    app.renderTask = null;
  }
  if (app.pdf) app.pdf.destroy().catch(() => {});
  app.pdf = null;
  app.derivedPages = [];
  for (const url of app.assetUrls.values()) URL.revokeObjectURL(url);
  app.assetUrls = new Map();
  app.assetUrlPromises = new Map();
  app.lastRendered = null;
  const image = $('image-page');
  if (image) image.removeAttribute('src');
  const article = $('derived-page');
  if (article) article.innerHTML = '';
}

async function openDocument(docId, startPage, { showMap = false } = {}) {
  const token = ++app.openToken;
  const [doc, meta] = await Promise.all([
    dbGetDoc(docId),
    dbGetDocMeta(docId).catch(() => null),
  ]);
  if (token !== app.openToken) return;
  if (!doc) {
    toast('Document introuvable.');
    return;
  }
  if (meta) mergeDocMeta([doc], [meta]);
  const format = docFormat(doc);
  toast('Ouverture du document…', 15000);
  cancelSearchIndex();
  clearSearchHighlight();
  closeCurrentDocument();
  app.doc = null;
  app.session = null;
  updateSessionUi();
  stopRevision();
  $('search-input').value = '';
  let pdf = null;
  let derivedPages = [];
  try {
    if (format === 'pdf') {
      const buffer = await doc.blob.arrayBuffer();
      pdf = await pdfjsLib.getDocument({
        data: new Uint8Array(buffer),
        cMapUrl: CMAP_URL, cMapPacked: true, standardFontDataUrl: STANDARD_FONT_URL,
      }).promise;
    } else {
      derivedPages = (await dbGetDerivedPages(docId))
        .sort((a, b) => a.page - b.page);
      if (derivedPages.length !== doc.numPages) {
        throw new Error('pages dérivées absentes ou incomplètes');
      }
    }
    if (token !== app.openToken) {
      if (pdf) await pdf.destroy().catch(() => {});
      return;
    }
    const [states, bookmarks, stillThere, meta] = await Promise.all([
      dbGetStates(docId), dbGetBookmarks(docId), dbGetDoc(docId),
      dbGetDocMeta(docId).catch(() => null),
    ]);
    if (token !== app.openToken) {
      if (pdf) await pdf.destroy().catch(() => {});
      return;
    }
    if (!stillThere) {
      if (pdf) await pdf.destroy().catch(() => {});
      toast('Ce document vient d\'être supprimé.');
      await renderLibrary();
      showView('library');
      return;
    }
    app.pdf = pdf;
    app.derivedPages = derivedPages;
    app.doc = stillThere;
    app.states = new Map(states.map((st) => [st.page, st.state]));
    app.bookmarks = new Map(bookmarks.map((bm) => [bm.page, bm.name]));
    app.outline = format === 'pdf' ? [] : (Array.isArray(stillThere.outline) ? stillThere.outline : []);
    app.searchIndex = null;
    if (format === 'pdf') app.outlinePromise = loadOutline();
    if (meta) mergeDocMeta([stillThere], [meta]);
    stillThere.lastOpenedAt = Date.now();
    await dbPutDocMeta(docId, { lastOpenedAt: stillThere.lastOpenedAt })
      .catch(() => {});
    if (token !== app.openToken) return;
    $('reader-title').textContent = stillThere.title;
    $('reader-title').title = stillThere.title;
    $('map-title').textContent = stillThere.title;
    $('map-title').title = stillThere.title;
    $('goto-total').textContent = `sur ${stillThere.numPages}`;
    $('goto-input').max = stillThere.numPages;
    if (showMap) {
      app.currentPage = Math.min(Math.max(1, Math.round(startPage) || 1), stillThere.numPages);
      updateReaderUi();
      renderMap();
      showView('map');
    } else {
      showView('reader');
      await goToPage(startPage || firstUnreadPage(stillThere.numPages, app.states) || 1);
    }
    toast(`« ${stillThere.title} » — page ${app.currentPage} sur ${stillThere.numPages}.`, 2200);
  } catch (err) {
    if (token !== app.openToken) return;
    console.warn(err);
    if (pdf) await pdf.destroy().catch(() => {});
    closeCurrentDocument();
    app.doc = null;
    toast(`Impossible d'ouvrir « ${doc.title} ». Réessaie ; si le problème persiste, `
      + 'supprime le document (progression et signets seront perdus) puis réimporte-le.', 8000);
    await renderLibrary().catch(() => {});
    showView('library');
  }
}

async function goToPage(page, { highlight = null } = {}) {
  if (!app.doc) return;
  // Le surlignage ne vit que pour le saut depuis un résultat de
  // recherche : tout autre changement de page l'efface.
  if (highlight) {
    app.highlight = { ...highlight, scrollPending: true };
  } else {
    clearSearchHighlight();
  }
  const target = Math.min(Math.max(1, Math.round(Number(page)) || 1), app.doc.numPages);
  if (target === app.currentPage && !highlight && !$('view-reader').hidden
      && app.lastRendered === `${app.doc.id}:${target}`) return;
  app.currentPage = target;
  app.doc.lastPage = app.currentPage;
  dbPutDocMeta(app.doc.id, { lastPage: app.currentPage }).catch(() => {});
  updateReaderUi();
  // Tout changement de page repart en haut de la page (zoom conservé).
  await renderCurrentPage({ resetScroll: true });
}

async function assetObjectUrl(assetId) {
  if (app.assetUrls.has(assetId)) return app.assetUrls.get(assetId);
  if (app.assetUrlPromises.has(assetId)) return app.assetUrlPromises.get(assetId);
  const docId = app.doc.id;
  const promise = (async () => {
    const asset = await dbGetDerivedAsset(docId, assetId);
    if (!asset || !asset.blob) return null;
    const url = URL.createObjectURL(asset.blob);
    if (!app.doc || app.doc.id !== docId) {
      URL.revokeObjectURL(url);
      return null;
    }
    app.assetUrls.set(assetId, url);
    // Borne mémoire : au-delà de 60 images, révoquer les plus anciennes.
    while (app.assetUrls.size > 60) {
      const [oldId, oldUrl] = app.assetUrls.entries().next().value;
      if (oldId === assetId) break;
      app.assetUrls.delete(oldId);
      URL.revokeObjectURL(oldUrl);
    }
    return url;
  })().finally(() => app.assetUrlPromises.delete(assetId));
  app.assetUrlPromises.set(assetId, promise);
  return promise;
}

// Rendu d'une page dérivée : article HTML (TXT/MD/DOCX) ou image
// pleine page. Mêmes navigation, thèmes, plein écran et zoom que
// le PDF ; le zoom règle la taille du texte ou la largeur d'image.
async function renderDerivedPage({ resetScroll = false } = {}) {
  const token = ++app.renderToken;
  const format = docFormat(app.doc);
  const page = app.derivedPages[app.currentPage - 1];
  const scroll = $('page-scroll');
  const wrap = $('page-wrap');
  const canvas = $('page-canvas');
  const article = $('derived-page');
  const image = $('image-page');
  const loading = $('page-loading');
  canvas.hidden = true;
  $('highlight-layer').innerHTML = '';
  loading.hidden = true;
  const keepRatio = !resetScroll && scroll.scrollHeight > 0
    ? (scroll.scrollTop + scroll.clientHeight / 2) / scroll.scrollHeight : null;
  if (!page) {
    article.hidden = false;
    image.hidden = true;
    article.innerHTML = '<p dir="auto">Page illisible.</p>';
    return;
  }
  const fitWidth = Math.max(280, scroll.clientWidth || window.innerWidth - 32);
  if (format === 'images') {
    article.hidden = true;
    image.hidden = false;
    image.alt = `Page ${app.currentPage} sur ${app.doc.numPages} — ${app.doc.title}`;
    image.removeAttribute('src');
    const url = await assetObjectUrl(page.assetId);
    if (token !== app.renderToken) return;
    if (url) image.src = url;
    else {
      article.hidden = false;
      image.hidden = true;
      article.innerHTML = '<p dir="auto">Cette page image est illisible.</p>';
      return;
    }
    const width = Math.floor(fitWidth * zoom());
    image.style.width = `${width}px`;
    wrap.style.width = `${width}px`;
    wrap.style.height = '';
  } else {
    image.hidden = true;
    article.hidden = false;
    article.innerHTML = page.html || '';
    // Ordinateur (v1.4.7) : mesure de lecture plus généreuse
    // (920 px, police un peu plus grande) sans ligne interminable ;
    // mobile strictement inchangé (720 px, 1.06rem).
    const desktop = window.innerWidth >= 900;
    article.style.fontSize = `${((desktop ? 1.14 : 1.06) * zoom()).toFixed(3)}rem`;
    article.style.width = `${Math.floor(Math.min(fitWidth, desktop ? 920 : 720))}px`;
    wrap.style.width = article.style.width;
    wrap.style.height = '';
    // Images extraites d'un DOCX : object URLs locaux, jamais de réseau.
    const imgs = [...article.querySelectorAll('img[data-asset-id]')];
    await Promise.all(imgs.map(async (img) => {
      const url = await assetObjectUrl(img.dataset.assetId);
      if (url) img.src = url;
    }));
    if (token !== app.renderToken) return;
  }
  const highlightJump = Boolean(app.highlight && app.highlight.scrollPending
    && app.highlight.page === app.currentPage);
  if (resetScroll && !highlightJump) {
    scroll.scrollTop = 0;
    scroll.scrollLeft = Math.max(0, (scroll.scrollWidth - scroll.clientWidth) / 2);
  } else if (keepRatio !== null) {
    scroll.scrollTop = Math.max(0,
      keepRatio * scroll.scrollHeight - scroll.clientHeight / 2);
  }
  if (format !== 'images') drawDerivedHighlights(token);
}

async function renderCurrentPage({ resetScroll = false } = {}) {
  if (!app.doc) return;
  app.lastRendered = `${app.doc.id}:${app.currentPage}`;
  if (docFormat(app.doc) !== 'pdf') {
    await renderDerivedPage({ resetScroll });
    return;
  }
  if (!app.pdf) return;
  $('derived-page').hidden = true;
  $('image-page').hidden = true;
  $('page-canvas').hidden = false;
  const token = ++app.renderToken;
  const canvas = $('page-canvas');
  const scroll = $('page-scroll');
  const loading = $('page-loading');

  // Position relative avant re-rendu (zoom, redimensionnement) :
  // on la restaure proportionnellement pour ne pas perdre sa ligne.
  const keepRatio = !resetScroll && scroll.scrollHeight > 0
    ? (scroll.scrollTop + scroll.clientHeight / 2) / scroll.scrollHeight
    : null;
  const keepRatioX = !resetScroll && scroll.scrollWidth > 0
    ? (scroll.scrollLeft + scroll.clientWidth / 2) / scroll.scrollWidth
    : null;

  // Navigation rapide : annuler le rendu en cours et attendre son
  // arrêt avant de réutiliser le canvas, sinon page fantôme.
  if (app.renderTask) {
    const previousTask = app.renderTask;
    app.renderTask = null;
    previousTask.cancel();
    await previousTask.promise.catch(() => {});
    if (token !== app.renderToken) return; // un rendu plus récent a pris la main
  }

  try {
    const page = await app.pdf.getPage(app.currentPage);
    if (token !== app.renderToken) return;

    const baseViewport = page.getViewport({ scale: 1 });
    const fitWidth = Math.max(280, scroll.clientWidth || window.innerWidth - 32);
    const cssWidth = fitWidth * zoom();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const scale = (cssWidth / baseViewport.width) * dpr;
    const viewport = page.getViewport({ scale });

    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    canvas.style.width = `${Math.floor(cssWidth)}px`;
    canvas.style.height = `${Math.floor(cssWidth * (baseViewport.height / baseViewport.width))}px`;
    const wrap = $('page-wrap');
    wrap.style.width = canvas.style.width;
    wrap.style.height = canvas.style.height;
    loading.hidden = true;

    const highlightJump = Boolean(app.highlight && app.highlight.scrollPending
      && app.highlight.page === app.currentPage);
    if (resetScroll && !highlightJump) {
      // Nouvelle page : haut de la page, centrée horizontalement.
      scroll.scrollTop = 0;
      scroll.scrollLeft = Math.max(0, (scroll.scrollWidth - scroll.clientWidth) / 2);
    } else if (keepRatio !== null) {
      scroll.scrollTop = Math.max(0,
        keepRatio * scroll.scrollHeight - scroll.clientHeight / 2);
      if (keepRatioX !== null) {
        scroll.scrollLeft = Math.max(0,
          keepRatioX * scroll.scrollWidth - scroll.clientWidth / 2);
      }
    }

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    app.renderTask = page.render({ canvasContext: ctx, viewport });
    await app.renderTask.promise;
    if (token === app.renderToken) {
      app.renderTask = null;
      if (resetScroll && !highlightJump) scroll.scrollTop = 0;
      // Surlignage recalculé à chaque rendu (zoom, plein écran,
      // redimensionnement) pour rester aligné sur les mots.
      await drawSearchHighlights(page, cssWidth / baseViewport.width, token);
    }
  } catch (err) {
    if (err && err.name === 'RenderingCancelledException') return;
    if (token !== app.renderToken) return;
    console.error(err);
    loading.hidden = false;
    loading.textContent = 'Cette page n\'a pas pu s\'afficher.';
    const ctx2 = canvas.getContext('2d');
    ctx2.clearRect(0, 0, canvas.width, canvas.height);
  }
}

function pageStatusLabel(state) {
  if (state === 'read') return '✓ Lue';
  if (state === 'reread') return '🔖 À relire';
  return 'À lire';
}

function updateReaderUi() {
  if (!app.doc) return;
  const state = app.states.get(app.currentPage);
  $('goto-input').value = app.currentPage;
  $('zoom-label').textContent = `${Math.round(zoom() * 100)} %`;
  $('btn-prev').disabled = app.currentPage <= 1;
  $('btn-next').disabled = app.currentPage >= app.doc.numPages;
  $('btn-unmark').disabled = !state;

  const pill = $('page-status');
  pill.textContent = pageStatusLabel(state);
  pill.className = `status-pill${state === 'read' ? ' is-read' : state === 'reread' ? ' is-reread' : ''}`;

  const bookmarkName = app.bookmarks.get(app.currentPage);
  const indicator = $('bookmark-indicator');
  indicator.hidden = !bookmarkName;
  indicator.textContent = bookmarkName ? `📌 ${bookmarkName}` : '';
  $('btn-bookmark-page').setAttribute('aria-pressed', bookmarkName ? 'true' : 'false');
  $('btn-bookmark-page').textContent = bookmarkName ? '📌 Modifier le signet' : '📌 Ajouter un signet';
  $('bookmark-count').textContent = app.bookmarks.size ? `(${app.bookmarks.size})` : '';
  const { reread } = countStates(app.states);
  $('reread-count').textContent = reread ? `(${reread})` : '';
  $('fs-page-label').textContent = `${app.currentPage} / ${app.doc.numPages}`
    + (bookmarkName ? ' 📌' : '')
    + (app.revision && app.revision.docId === app.doc.id
      ? ` · Révision ${app.revision.index + 1}/${app.revision.total}` : '');
  $('page-canvas').setAttribute('aria-label',
    `Page ${app.currentPage} sur ${app.doc.numPages} de ${app.doc.title}, ${pageStatusLabel(state)}`
    + (bookmarkName ? `, signet ${bookmarkName}` : ''));
  $('btn-zoom-in').disabled = zoom() >= ZOOM_MAX - 1e-9;
  $('btn-zoom-out').disabled = zoom() <= ZOOM_MIN + 1e-9;
  $('fs-zoom-in').disabled = zoom() >= ZOOM_MAX - 1e-9;
  $('fs-zoom-out').disabled = zoom() <= ZOOM_MIN + 1e-9;
  $('fs-prev').disabled = app.currentPage <= 1;
  $('fs-next').disabled = app.currentPage >= app.doc.numPages;
  updateRevisionUi();
}

// Écrit d'abord en base, puis en mémoire. Retourne true seulement
// si l'enregistrement a réellement réussi : les appelants ne doivent
// ni compter la page ni avancer en cas d'échec.
async function setPageState(page, state) {
  try {
    if (state) {
      await dbPutState(app.doc.id, page, state);
      app.states.set(page, state);
    } else {
      await dbDeleteState(app.doc.id, page);
      app.states.delete(page);
    }
  } catch (err) {
    console.error(err);
    toast('Impossible d\'enregistrer : le stockage de l\'appareil est peut-être plein. '
      + 'Ta progression précédente est intacte.', 6000);
    updateReaderUi();
    return false;
  }
  updateReaderUi();
  return true;
}

async function markCurrentAsRead() {
  if (!app.doc || app.marking) return;
  app.marking = true;
  try {
    await markCurrentAsReadInner();
  } finally {
    app.marking = false;
  }
}

async function markCurrentAsReadInner() {
  const page = app.currentPage;
  const wasRead = app.states.get(page) === 'read';
  const wasComplete = firstUnreadPage(app.doc.numPages, app.states) === null;
  const saved = await setPageState(page, 'read');
  if (!saved) return; // ni comptage, ni avance (révision inchangée)

  // Révision des pages « à relire » : enchaîner directement sur la
  // suivante encore « à relire », sans repasser par la liste.
  if (app.revision && app.revision.docId === app.doc.id
      && app.revision.queue[app.revision.index] === page) {
    app.revision.done += 1;
    let nextIndex = app.revision.index + 1;
    while (nextIndex < app.revision.queue.length
        && app.states.get(app.revision.queue[nextIndex]) !== 'reread') {
      nextIndex += 1; // page déjà traitée entre-temps (plage, etc.)
    }
    if (nextIndex < app.revision.queue.length) {
      app.revision.index = nextIndex;
      updateRevisionUi();
      updateReaderUi();
      await goToPage(app.revision.queue[nextIndex]);
      return;
    }
    const { done, total } = app.revision;
    stopRevision();
    updateReaderUi();
    showRevisionSummary(done, total);
    return;
  }

  if (app.session && !wasRead) {
    app.session.done += 1;
    updateSessionUi();
  }

  const sessionDone = app.session && app.session.done >= app.session.target;
  const isLast = page >= app.doc.numPages;

  const nowComplete = firstUnreadPage(app.doc.numPages, app.states) === null;
  if (!isLast && app.currentPage === page) {
    await goToPage(page + 1);
    if (nowComplete && !wasComplete && !sessionDone) {
      toast('Livre terminé 🎉 Toutes les pages sont lues. Bravo !', 5000);
    }
  } else if (isLast) {
    updateReaderUi();
    if (!sessionDone && !wasRead) toast('Dernière page du livre. Bravo ! 🎉', 4500);
  }

  if (sessionDone) {
    const { target } = app.session;
    app.session = null;
    updateSessionUi();
    const resume = firstUnreadPage(app.doc.numPages, app.states);
    $('session-title').textContent = 'Session terminée 🎉';
    $('session-summary-text').textContent = resume
      ? `${target} page${target > 1 ? 's' : ''} lue${target > 1 ? 's' : ''}. ` +
        (isLast ? 'Dernière page du livre. Bravo ! ' : '') +
        `Tu reprendras à la page ${resume}. Repose-toi, le livre t'attend.`
      : `${target} page${target > 1 ? 's' : ''} lue${target > 1 ? 's' : ''}, ` +
        'et le livre est terminé. Bravo !';
    const dialog = $('dialog-session');
    dialog.returnValue = '';
    dialog.showModal();
    dialog.onclose = () => {
      if (dialog.returnValue === 'map') {
        renderMap();
        showView('map');
      } else if (dialog.returnValue === 'library') {
        exitFullscreen();
        renderLibrary();
        showView('library');
      }
    };
  }
}

function updateSessionUi() {
  const progress = $('session-progress');
  const cancel = $('btn-session-cancel');
  document.querySelectorAll('[data-session]').forEach((chip) => {
    const active = Boolean(app.session)
      && Number(chip.dataset.session) === (app.session.requested || app.session.target);
    chip.classList.toggle('active', active);
    chip.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  if (app.session) {
    progress.hidden = false;
    cancel.hidden = false;
    progress.textContent = `Session : ${app.session.done}/${app.session.target}`;
  } else {
    progress.hidden = true;
    cancel.hidden = true;
  }
}

/* ---------- Révision des pages « à relire » (v1.5.0) ----------
   File figée au départ ; marquer une page comme lue enchaîne sur
   la suivante. Quitter ramène à la reprise normale (première page
   non lue) : la place de lecture linéaire n'est jamais perdue. */
function updateRevisionUi() {
  const bar = $('revision-bar');
  if (!bar) return;
  const active = Boolean(app.revision && app.doc
    && app.revision.docId === app.doc.id);
  bar.hidden = !active;
  if (active) {
    $('revision-label').textContent =
      `🔖 Révision : page ${app.revision.index + 1} sur ${app.revision.total}`
      + ` (page ${app.revision.queue[app.revision.index]} du document)`;
  }
}

function stopRevision() {
  app.revision = null;
  updateRevisionUi();
}

async function startRevision(pages) {
  if (!app.doc || !pages.length) return;
  const hadSession = Boolean(app.session);
  if (hadSession) { app.session = null; updateSessionUi(); }
  app.revision = {
    docId: app.doc.id, queue: [...pages], index: 0,
    total: pages.length, done: 0,
  };
  updateRevisionUi();
  showView('reader');
  await goToPage(pages[0]);
  updateReaderUi();
  toast(`Révision : ${pages.length} page${pages.length > 1 ? 's' : ''} à relire, `
    + 'les unes après les autres. Marque chaque page comme lue pour passer à la suivante.'
    + (hadSession ? ' Petite session arrêtée.' : ''), 5500);
}

async function quitRevision() {
  if (!app.revision || !app.doc) return;
  stopRevision();
  const resume = firstUnreadPage(app.doc.numPages, app.states);
  if (resume && resume !== app.currentPage) await goToPage(resume);
  updateReaderUi();
  toast(resume
    ? `Révision arrêtée. Tu reprends ta lecture normale à la page ${resume}.`
    : 'Révision arrêtée. Toutes les pages sont lues. Bravo !', 4500);
}

function showRevisionSummary(done, total) {
  const resume = firstUnreadPage(app.doc.numPages, app.states);
  const remaining = countStates(app.states).reread;
  $('session-title').textContent = 'Révision terminée 🎉';
  $('session-summary-text').textContent =
    `${done} page${done > 1 ? 's' : ''} relue${done > 1 ? 's' : ''} sur ${total}. `
    + (remaining
      ? `Il reste ${remaining} page${remaining > 1 ? 's' : ''} « à relire » dans ce document. `
      : 'Il ne reste aucune page « à relire ». ')
    + (resume
      ? `Tu reprendras ta lecture normale à la page ${resume}.`
      : 'Et le livre est terminé. Bravo !');
  const dialog = $('dialog-session');
  dialog.returnValue = '';
  dialog.showModal();
  dialog.onclose = async () => {
    if (dialog.returnValue === 'map') {
      renderMap();
      showView('map');
    } else if (dialog.returnValue === 'library') {
      exitFullscreen();
      renderLibrary();
      showView('library');
    } else if (resume && resume !== app.currentPage) {
      await goToPage(resume);
    }
  };
}

async function startSession(requested) {
  if (!app.doc) return;
  const hadRevision = Boolean(app.revision);
  if (hadRevision) stopRevision();
  if (app.session && (app.session.requested || app.session.target) === requested) {
    app.session = null;
    updateSessionUi();
    toast('Session arrêtée. Ta progression est gardée.');
    return;
  }
  const { read, reread } = countStates(app.states);
  const unread = app.doc.numPages - read - reread;
  const remaining = unread + reread; // pages pouvant encore être marquées lues

  if (remaining <= 0) {
    app.session = null;
    updateSessionUi();
    toast('Livre terminé 🎉 Toutes les pages sont lues. '
      + 'Marque une page « Marquer à relire » si tu veux la revoir.', 5500);
    return;
  }

  const target = Math.min(requested, remaining);
  const revisionNote = hadRevision ? ' Révision arrêtée.' : '';
  app.session = { target, done: 0, requested };
  updateSessionUi();
  const resume = firstUnreadPage(app.doc.numPages, app.states);
  if (resume && resume !== app.currentPage) {
    await goToPage(resume);
  }

  if (unread === 0 && reread > 0) {
    toast(`Session de relecture : ${target} page${target > 1 ? 's' : ''} `
      + `« à relire ». Bonne relecture !`, 5000);
  } else if (target < requested) {
    toast(`Il ne reste que ${remaining} page${remaining > 1 ? 's' : ''} : `
      + `session de ${target} page${target > 1 ? 's' : ''}. Bonne lecture !` + revisionNote, 5000);
  } else {
    toast(`Petite session de ${target} page${target > 1 ? 's' : ''}. Bonne lecture !` + revisionNote);
  }
}

function markRangeDialog() {
  if (!app.doc) return;
  const dialog = $('dialog-range');
  const from = $('range-from');
  const to = $('range-to');
  from.max = app.doc.numPages;
  to.max = app.doc.numPages;
  from.value = 1;
  to.value = Math.max(1, app.currentPage - 1);
  dialog.returnValue = '';
  dialog.showModal();
  dialog.onclose = async () => {
    if (dialog.returnValue !== 'read' && dialog.returnValue !== 'unread') return;
    let start = Math.min(Math.max(1, Math.round(Number(from.value)) || 1), app.doc.numPages);
    let end = Math.min(Math.max(1, Math.round(Number(to.value)) || start), app.doc.numPages);
    if (end < start) [start, end] = [end, start];
    const state = dialog.returnValue === 'read' ? 'read' : null;
    const wasComplete = firstUnreadPage(app.doc.numPages, app.states) === null;
    try {
      await dbPutStatesRange(app.doc.id, start, end, state);
    } catch (err) {
      console.error(err);
      toast('Impossible d\'enregistrer la plage : le stockage de l\'appareil '
        + 'est peut-être plein. Ta progression précédente est intacte.', 6000);
      return;
    }
    for (let page = start; page <= end; page += 1) {
      if (state) app.states.set(page, state);
      else app.states.delete(page);
    }
    const nowComplete = state === 'read' && !wasComplete
      && firstUnreadPage(app.doc.numPages, app.states) === null;
    if (nowComplete) {
      if (app.session) { app.session = null; updateSessionUi(); }
      stopRevision();
      toast('Livre terminé 🎉 Toutes les pages sont lues. Bravo !', 5000);
    } else if (app.session || app.revision) {
      app.session = null;
      updateSessionUi();
      stopRevision();
      toast(start === end
        ? `Page ${start} ${state ? 'marquée comme lue' : 'démarquée'}. Session et révision arrêtées (plage modifiée).`
        : `Pages ${start} à ${end} ${state ? 'marquées comme lues' : 'démarquées'}. Session et révision arrêtées (plage modifiée).`, 6000);
    } else {
      toast(start === end
        ? `Page ${start} ${state ? 'marquée comme lue' : 'démarquée'}.`
        : `Pages ${start} à ${end} ${state ? 'marquées comme lues' : 'démarquées'}.`);
    }
    updateReaderUi();
  };
}

/* ============================================================
   Carte du livre
   ============================================================ */

function renderMap() {
  if (!app.doc) return;
  const { read, reread } = countStates(app.states);
  $('count-read').textContent = read;
  $('count-reread').textContent = reread;
  $('count-unread').textContent = Math.max(0, app.doc.numPages - read - reread);
  $('count-bookmarks').textContent = app.bookmarks.size;
  const resume = firstUnreadPage(app.doc.numPages, app.states);
  $('btn-map-resume').textContent = resume ? `Reprendre · page ${resume}` : '↺ Relire depuis le début';
  $('btn-map-resume').disabled = false;

  const container = $('map-groups');
  container.innerHTML = '';
  const GROUP = 50;
  for (let start = 1; start <= app.doc.numPages; start += GROUP) {
    const end = Math.min(start + GROUP - 1, app.doc.numPages);
    const heading = document.createElement('h3');
    heading.textContent = start === end ? `Page ${start}` : `Pages ${start} – ${end}`;
    container.appendChild(heading);

    const grid = document.createElement('div');
    grid.className = 'map-grid';
    for (let page = start; page <= end; page += 1) {
      const state = app.states.get(page);
      const cell = document.createElement('button');
      const bookmarkName = app.bookmarks.get(page);
      cell.className = 'map-cell'
        + (state === 'read' ? ' is-read' : state === 'reread' ? ' is-reread' : '')
        + (page === app.currentPage ? ' is-current' : '')
        + (bookmarkName ? ' has-bookmark' : '');
      cell.textContent = page;
      if (page === app.currentPage) cell.setAttribute('aria-current', 'page');
      cell.setAttribute('aria-label',
        `Page ${page}, ${pageStatusLabel(state).replace(/^[✓🔖] /, '')}`
        + (bookmarkName ? `, signet ${bookmarkName}` : ''));
      cell.addEventListener('click', async () => {
        showView('reader');
        await goToPage(page);
      });
      grid.appendChild(cell);
    }
    container.appendChild(grid);
  }
}

/* ============================================================
   Documents de référence : signets, recherche, à relire, sommaire
   Tout est local. L'index de recherche vit uniquement en mémoire,
   pour le livre ouvert, et disparaît à la fermeture/changement.
   ============================================================ */

let searchToken = 0;

function openReferenceDialog(title, { searchMode = false, bookmarkMode = false } = {}) {
  $('reference-title').textContent = title;
  $('search-form').hidden = !searchMode;
  $('bookmark-filter-form').hidden = !bookmarkMode;
  if (!bookmarkMode) $('bookmark-filter-input').value = '';
  $('reference-status').textContent = '';
  $('reference-list').innerHTML = '';
  $('btn-reference-bookmarks').hidden = true;
  $('btn-reference-reread').hidden = true;
  const dialog = $('dialog-reference');
  if (!dialog.open) dialog.showModal();
  if (searchMode) setTimeout(() => $('search-input').focus(), 50);
  return dialog;
}

function renderReferenceItems(items, emptyText) {
  const list = $('reference-list');
  list.innerHTML = '';
  if (!items.length) {
    const empty = document.createElement('p');
    empty.className = 'reference-empty';
    empty.textContent = emptyText;
    list.appendChild(empty);
    return;
  }
  for (const item of items) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'reference-item';
    if (item.depth) button.style.paddingLeft = `${14 + item.depth * 18}px`;
    const strong = document.createElement('strong');
    strong.textContent = item.title;
    strong.dir = 'auto';
    button.appendChild(strong);
    if (item.meta) {
      const meta = document.createElement('span');
      meta.className = 'ref-meta';
      meta.textContent = ` — ${item.meta}`;
      button.appendChild(meta);
    }
    if (item.excerpt) {
      const excerpt = document.createElement('span');
      excerpt.className = 'ref-excerpt';
      excerpt.dir = 'auto';
      excerpt.append(document.createTextNode(item.excerpt.before));
      const mark = document.createElement('mark');
      mark.textContent = item.excerpt.match;
      excerpt.appendChild(mark);
      excerpt.append(document.createTextNode(item.excerpt.after));
      button.appendChild(excerpt);
    }
    const excerptText = item.excerpt
      ? ` ${item.excerpt.before}${item.excerpt.match}${item.excerpt.after}` : '';
    button.setAttribute('aria-label',
      `${item.title}, aller à la page ${item.page}.${excerptText}`.slice(0, 400));
    button.addEventListener('click', async () => {
      $('dialog-reference').close();
      exitFullscreen();
      showView('reader');
      await goToPage(item.page, item.highlightQuery ? {
        highlight: {
          docId: app.doc.id,
          page: item.page,
          query: item.highlightQuery,
          count: item.count || 0,
        },
      } : {});
    });
    list.appendChild(button);
  }
}

// Filtre instantané de la liste des signets, par mot-clé du nom.
// Même normalisation que la recherche plein texte : casse et
// accents ignorés, diacritiques arabes ignorés. Plusieurs mots =
// tous doivent se retrouver dans le nom.
function renderBookmarksList() {
  const all = [...app.bookmarks.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([page, name]) => ({ title: name, meta: `page ${page}`, page }));
  const query = $('bookmark-filter-input').value.trim();
  const terms = normalizeForSearch(query).text.split(' ').filter(Boolean);
  const items = terms.length
    ? all.filter((item) => {
        const name = normalizeForSearch(item.title).text;
        return terms.every((term) => name.includes(term));
      })
    : all;
  $('btn-bookmark-filter-clear').hidden = !query;
  if (!all.length) {
    $('reference-status').textContent = '';
    renderReferenceItems([],
      'Aucun signet pour l\'instant. Ouvre une page importante, puis utilise « 📌 Ajouter un signet » pour la retrouver en un geste.');
    return;
  }
  $('reference-status').textContent = terms.length
    ? `${items.length} signet${items.length > 1 ? 's' : ''} sur ${all.length} `
      + `correspond${items.length > 1 ? 'ent' : ''} à « ${query} ».`
    : `${all.length} signet${all.length > 1 ? 's' : ''} dans ce document.`;
  renderReferenceItems(items,
    `Aucun signet ne correspond à « ${query} ». Essaie un autre mot-clé, `
    + 'ou efface la recherche pour voir tous les signets.');
}

function openBookmarksList() {
  if (!app.doc) return;
  $('bookmark-filter-input').value = '';
  openReferenceDialog('📌 Signets', { bookmarkMode: true });
  renderBookmarksList();
  // Avec beaucoup de signets, le champ est l'outil principal :
  // focus direct. Avec quelques signets, ne pas ouvrir le clavier :
  // showModal focaliserait le champ (premier élément focalisable),
  // on déplace donc le focus sur « Fermer ».
  if (app.bookmarks.size > 8) {
    setTimeout(() => $('bookmark-filter-input').focus(), 50);
  } else {
    setTimeout(() => $('btn-reference-close').focus(), 50);
  }
}

function openRereadList() {
  if (!app.doc) return;
  openReferenceDialog('🔖 Pages à relire');
  const items = [...app.states.entries()]
    .filter(([, state]) => state === 'reread')
    .sort((a, b) => a[0] - b[0])
    .map(([page]) => {
      const bookmark = app.bookmarks.get(page);
      return {
        title: bookmark ? `📌 ${bookmark}` : `Page ${page}`,
        meta: bookmark ? `page ${page} · à relire` : 'à relire',
        page,
      };
    });
  $('reference-status').textContent = items.length
    ? `${items.length} page${items.length > 1 ? 's' : ''} à relire.`
    : '';
  const rereadBtn = $('btn-reference-reread');
  rereadBtn.hidden = !items.length;
  rereadBtn.textContent = items.length > 1
    ? '🔖 Relire ces pages' : '🔖 Relire cette page';
  renderReferenceItems(items,
    'Aucune page « à relire ». Marque une page avec le bouton « 🔖 Marquer à relire » pour la retrouver ici.');
}

function openBookmarkDialog() {
  if (!app.doc) return;
  const page = app.currentPage;
  const existing = app.bookmarks.get(page);
  const dialog = $('dialog-bookmark');
  $('bookmark-dialog-title').textContent = existing ? 'Modifier le signet' : 'Ajouter un signet';
  $('bookmark-page-label').textContent = `Page ${page} sur ${app.doc.numPages} — ${app.doc.title}`;
  $('bookmark-name').value = existing || '';
  $('btn-bookmark-delete').hidden = !existing;
  dialog.returnValue = '';
  dialog.showModal();
  setTimeout(() => $('bookmark-name').select(), 50);
  dialog.onclose = async () => {
    if (!app.doc) return;
    if (dialog.returnValue === 'save') {
      const name = $('bookmark-name').value.trim().slice(0, 80) || `Page ${page}`;
      try {
        await dbPutBookmark(app.doc.id, page, name);
      } catch (err) {
        console.error(err);
        toast('Impossible d\'enregistrer le signet : le stockage de l\'appareil '
          + 'est peut-être plein. Rien n\'a changé.', 6000);
        return;
      }
      app.bookmarks.set(page, name);
      updateReaderUi();
      if (!$('view-map').hidden) renderMap();
      toast(`📌 Signet « ${name} » enregistré à la page ${page}.`);
    } else if (dialog.returnValue === 'delete') {
      try {
        await dbDeleteBookmark(app.doc.id, page);
      } catch (err) {
        console.error(err);
        toast('Impossible de supprimer le signet. Rien n\'a changé.', 6000);
        return;
      }
      app.bookmarks.delete(page);
      updateReaderUi();
      if (!$('view-map').hidden) renderMap();
      toast(`Signet de la page ${page} supprimé.`);
    }
  };
}

/* ---------- Sommaire intégré au document (outline) ---------- */

async function resolveOutlinePage(dest) {
  try {
    let explicit = dest;
    if (typeof dest === 'string') explicit = await app.pdf.getDestination(dest);
    if (!Array.isArray(explicit) || !explicit.length) return null;
    const ref = explicit[0];
    if (Number.isInteger(ref)) return ref + 1;
    const index = await app.pdf.getPageIndex(ref);
    return index + 1;
  } catch {
    return null;
  }
}

async function loadOutline() {
  const pdf = app.pdf;
  const docId = app.doc && app.doc.id;
  if (!pdf) return;
  try {
    const outline = await pdf.getOutline();
    if (!outline || !outline.length || app.pdf !== pdf) return;
    const flat = [];
    const walk = async (items, depth) => {
      for (const item of items || []) {
        if (flat.length >= 500) return;
        const page = await resolveOutlinePage(item.dest);
        if (page && page >= 1 && page <= app.doc.numPages) {
          flat.push({
            title: String(item.title || `Page ${page}`).trim() || `Page ${page}`,
            page,
            depth: Math.min(depth, 4),
          });
        }
        if (item.items && item.items.length) await walk(item.items, depth + 1);
      }
    };
    await walk(outline, 0);
    if (app.pdf !== pdf || !app.doc || app.doc.id !== docId) return;
    app.outline = flat;
  } catch (err) {
    console.warn('Sommaire PDF illisible :', err);
    if (app.pdf === pdf) app.outline = [];
  }
}

async function openOutlineList() {
  if (!app.doc) return;
  const docId = app.doc.id;
  // Le sommaire PDF se charge en arrière-plan : attendre sa fin
  // pour ne jamais annoncer à tort qu'il n'y en a pas.
  if (app.outlinePromise) {
    openReferenceDialog('☰ Sommaire du document');
    $('reference-status').textContent = 'Lecture du sommaire du document…';
    try { await app.outlinePromise; } catch { /* déjà journalisé */ }
    if (!app.doc || app.doc.id !== docId) return;
    if (!$('dialog-reference').open) return;
  }
  if (!app.outline.length) {
    openReferenceDialog('☰ Sommaire du document');
    renderReferenceItems([],
      'Ce document ne contient pas de sommaire intégré. '
      + 'Tes signets peuvent te servir de sommaire personnel.');
    $('btn-reference-bookmarks').hidden = false;
    return;
  }
  openReferenceDialog('☰ Sommaire du document');
  $('reference-status').textContent = `${app.outline.length} entrée${app.outline.length > 1 ? 's' : ''} dans le sommaire du document.`
    + (app.outline.length >= 500 ? ' 500 premières entrées affichées.' : '');
  renderReferenceItems(
    app.outline.map((item) => ({ ...item, meta: `page ${item.page}` })),
    'Ce document ne contient pas de sommaire intégré.');
}

/* ---------- Recherche plein texte locale ---------- */

// Normalisation insensible à la casse et aux accents, avec une
// correspondance vers les positions du texte original pour les
// extraits. Arabe : suppression des diacritiques (harakat, marques
// coraniques, tatweel, contrôles directionnels) et unification des
// variantes de lettres (إ أ آ ٱ → ا, ى → ي, ة → ه, ؤ → و, ئ → ي,
// hamza isolée ignorée). Les formes de présentation (U+FB50–FDFF,
// U+FE70–FEFF, dont les lam-alef) se décomposent en NFKD ; les
// ligatures religieuses sans décomposition Unicode (﷽ surtout,
// fréquent dans les versets cités) sont développées à la main.
const ARABIC_VARIANTS = {
  'إ': 'ا', 'أ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ٲ': 'ا', 'ٳ': 'ا',
  'ٵ': 'ا', 'ى': 'ي', 'ی': 'ي', 'ې': 'ي', 'ة': 'ه', 'ھ': 'ه',
  'ؤ': 'و', 'ئ': 'ي', 'ک': 'ك', 'ء': '',
};
const ARABIC_LIGATURES = {
  '﷽': 'بسم الله الرحمن الرحيم',
  'ﷲ': 'الله',
  'ﷺ': 'صلى الله عليه وسلم',
  'ﷻ': 'جل جلاله',
  'ﷴ': 'محمد',
};

function normalizeForSearch(text) {
  let normalized = '';
  const map = [];
  let originalIndex = 0;
  const chars = [...String(text || '')];
  const isArabic = (char) => char
    && /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(char);
  for (let i = 0; i < chars.length; i += 1) {
    const char = chars[i];
    const start = originalIndex;
    originalIndex += char.length;
    // Certains PDF arabes vocalisés livrent un espace entre chaque
    // lettre : entre deux caractères arabes, l'espace est ignoré
    // (la requête subit la même normalisation).
    if (/\s/u.test(char) && isArabic(normalized.slice(-1))) {
      let next = '';
      for (let j = i + 1; j < chars.length; j += 1) {
        if (!/\s/u.test(chars[j])) { next = chars[j]; break; }
      }
      if (isArabic(next)) continue;
    }
    const code = char.codePointAt(0);
    // Contrôles directionnels et marques invisibles (RLM/LRM,
    // embeddings, BOM, trait d'union conditionnel) : certains PDF
    // les insèrent dans les mots arabes, ils casseraient la
    // correspondance sans rien apporter.
    if ((code >= 0x200B && code <= 0x200F)
        || (code >= 0x202A && code <= 0x202E)
        || (code >= 0x2066 && code <= 0x2069)
        || code === 0xFEFF || code === 0x00AD) continue;
    if (ARABIC_LIGATURES[char]) {
      // Expansion d'un seul glyphe en plusieurs mots : chaque
      // caractère normalisé pointe sur le glyphe d'origine, pour
      // que l'extrait et le surlignage couvrent la ligature.
      for (const piece of ARABIC_LIGATURES[char]) {
        if (piece === ' ') continue; // espaces ignorés entre mots arabes
        normalized += ARABIC_VARIANTS[piece] ?? piece;
        map.push(start);
      }
      continue;
    }
    if (code < 128) { // chemin rapide ASCII, le cas le plus fréquent
      if (code === 32 || (code >= 9 && code <= 13)) {
        if (normalized && !normalized.endsWith(' ')) {
          normalized += ' ';
          map.push(start);
        }
      } else {
        normalized += char.toLowerCase();
        map.push(start);
      }
      continue;
    }
    if (char === 'ـ' // tatweel
        || (code >= 0x0610 && code <= 0x061A) // marques coraniques
        || (code >= 0x064B && code <= 0x065F) // harakat
        || code === 0x0670 // alef suscrit
        || code === 0x0674
        || (code >= 0x06D6 && code <= 0x06DC)
        || (code >= 0x06DF && code <= 0x06E4)
        || (code >= 0x06E7 && code <= 0x06E8)
        || (code >= 0x06EA && code <= 0x06ED)) continue;
    if (/\s/u.test(char)) {
      if (normalized && !normalized.endsWith(' ')) {
        normalized += ' ';
        map.push(start);
      }
      continue;
    }
    if (char in ARABIC_VARIANTS) {
      if (ARABIC_VARIANTS[char]) {
        normalized += ARABIC_VARIANTS[char];
        map.push(start);
      }
      continue;
    }
    const decomposed = char.normalize('NFKD').replace(/\p{M}/gu, '');
    for (const piece of decomposed) {
      // Certaines formes de présentation arabes se décomposent avec
      // un espace parasite (ex. shadda) : l'ignorer entre lettres arabes.
      if (/\s/u.test(piece) && isArabic(normalized.slice(-1))) continue;
      if (piece in ARABIC_VARIANTS && !ARABIC_VARIANTS[piece]) continue;
      const mapped = (ARABIC_VARIANTS[piece] || piece).toLowerCase();
      for (const out of mapped) {
        normalized += out;
        map.push(start);
      }
    }
  }
  if (normalized.endsWith(' ')) {
    normalized = normalized.slice(0, -1);
    map.pop();
  }
  return { text: normalized, map };
}

const ARABIC_CHAR_RE = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const hasArabic = (text) => ARABIC_CHAR_RE.test(text || '');

// Dans une ligne majoritairement latine (verset arabe cité dans un
// texte anglais, le cas d'un Tafsir traduit), les fragments arabes
// triés de gauche à droite sont en ordre VISUEL : le premier mot
// arabe est le plus à droite. On inverse chaque suite contiguë de
// fragments arabes (espaces intercalés admis) pour retrouver
// l'ordre logique. Sans cela, « بسم » extrait en glyphes séparés
// devient « مسب » et la recherche ne trouve rien.
function reorderArabicRuns(sortedItems) {
  const isArabicItem = (item) => {
    if (item.dir === 'rtl') return true;
    const str = item.str || '';
    const arabic = (str.match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
    const visible = str.replace(/\s/g, '').length;
    return arabic > 0 && arabic >= visible * 0.5;
  };
  const isSpaceItem = (item) => !/\S/.test(item.str || '');
  const out = [];
  let i = 0;
  while (i < sortedItems.length) {
    if (!isArabicItem(sortedItems[i])) {
      out.push(sortedItems[i]);
      i += 1;
      continue;
    }
    let j = i;
    let lastArabic = i;
    while (j < sortedItems.length
        && (isArabicItem(sortedItems[j]) || isSpaceItem(sortedItems[j]))) {
      if (isArabicItem(sortedItems[j])) lastArabic = j;
      j += 1;
    }
    out.push(...sortedItems.slice(i, lastArabic + 1).reverse());
    i = lastArabic + 1;
  }
  return out;
}

// Positions des occurrences du terme normalisé dans un texte
// normalisé. Repli arabe : certains PDF livrent l'arabe en ordre
// visuel inversé jusque dans un même fragment (« مسب » pour
// « بسم ») ; si la forme directe ne donne rien sur la page et que
// la requête contient de l'arabe, on cherche la requête inversée.
// Jamais pour le latin, et jamais en plus des résultats directs
// de la même page : pas d'occurrences inventées.
function findOccurrences(normalizedText, needle) {
  const scan = (term) => {
    const positions = [];
    let from = 0;
    while (true) {
      const at = normalizedText.indexOf(term, from);
      if (at < 0) break;
      positions.push(at);
      from = at + Math.max(1, term.length);
    }
    return positions;
  };
  const direct = scan(needle);
  if (direct.length || !hasArabic(needle) || needle.length < 2) {
    return { positions: direct, reversed: false };
  }
  const reversedNeedle = [...needle].reverse().join('');
  if (reversedNeedle === needle) return { positions: [], reversed: false };
  return { positions: scan(reversedNeedle), reversed: true };
}

function extractPageText(textContent) {
  const items = (textContent.items || [])
    .filter((item) => item && typeof item.str === 'string');
  if (!items.length) return '';
  // Sans géométrie exploitable : concaténation simple.
  if (!items.some((item) => Array.isArray(item.transform))) {
    return items.map((item) => item.str).join(' ')
      .replace(/[ \t]+/g, ' ').trim();
  }
  // Regrouper par ligne (coordonnée y), puis remettre chaque ligne
  // dans l'ordre logique : croissant en LTR, décroissant en RTL
  // (arabe), car PDF.js livre souvent les glyphes en ordre visuel.
  const lines = [];
  for (const item of items) {
    const y = item.transform[5] || 0;
    const height = Math.abs(item.height || item.transform[3] || 10) || 10;
    let line = lines.find((candidate) =>
      Math.abs(candidate.y - y) <= Math.max(2, height * 0.5));
    if (!line) {
      line = { y, items: [] };
      lines.push(line);
    }
    line.items.push(item);
  }
  lines.sort((a, b) => b.y - a.y);
  const renderedLines = lines.map((line) => {
    const arabicChars = line.items.reduce((sum, item) =>
      sum + (item.str.match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length, 0);
    const totalChars = line.items.reduce((sum, item) => sum + item.str.length, 0);
    const rtl = arabicChars > totalChars * 0.35;
    let sorted = [...line.items].sort((a, b) => rtl
      ? (b.transform[4] || 0) - (a.transform[4] || 0)
      : (a.transform[4] || 0) - (b.transform[4] || 0));
    // Ligne latine : les suites arabes y sont en ordre visuel.
    if (!rtl) sorted = reorderArabicRuns(sorted);
    let text = '';
    let previous = null;
    for (const item of sorted) {
      if (previous && text && !/\s$/.test(text) && !/^\s/.test(item.str)) {
        const height = Math.abs(item.height || item.transform[3] || 10) || 10;
        const gap = rtl
          ? (previous.transform[4] || 0)
            - ((item.transform[4] || 0) + (item.width || 0))
          : (item.transform[4] || 0)
            - ((previous.transform[4] || 0) + (previous.width || 0));
        if (gap > Math.max(2, height * 0.28)) text += ' ';
      }
      text += item.str;
      previous = item;
    }
    return text.replace(/[ \t]+/g, ' ').trim();
  }).filter(Boolean);
  return renderedLines.join('\n').trim();
}

/* ---------- Surlignage des occurrences sur la page ----------
   Même reconstruction de texte que extractPageText, mais en gardant
   la provenance de chaque caractère (fragment PDF.js + position
   dans le fragment) pour retrouver la géométrie des occurrences
   et les surligner sur la page elle-même. Tout reste local. */

function buildPageGeometry(textContent) {
  const items = (textContent.items || [])
    .filter((item) => item && typeof item.str === 'string');
  const tokensOf = (item) => {
    const tokens = [];
    for (let idx = 0; idx < item.str.length; idx += 1) {
      tokens.push({ ch: item.str[idx], item, idx });
    }
    return tokens;
  };
  const collapseAndTrim = (tokens) => {
    const collapsed = [];
    for (const token of tokens) {
      if ((token.ch === ' ' || token.ch === '\t')
          && collapsed.length
          && (collapsed[collapsed.length - 1].ch === ' '
            || collapsed[collapsed.length - 1].ch === '\t')) continue;
      collapsed.push(token);
    }
    let start = 0;
    let end = collapsed.length;
    while (start < end && /\s/.test(collapsed[start].ch)) start += 1;
    while (end > start && /\s/.test(collapsed[end - 1].ch)) end -= 1;
    return collapsed.slice(start, end);
  };

  let tokens;
  if (!items.some((item) => Array.isArray(item.transform))) {
    tokens = [];
    items.forEach((item, i) => {
      if (i) tokens.push({ ch: ' ', item: null, idx: -1 });
      tokens.push(...tokensOf(item));
    });
    tokens = collapseAndTrim(tokens);
  } else {
    const lines = [];
    for (const item of items) {
      const y = item.transform[5] || 0;
      const height = Math.abs(item.height || item.transform[3] || 10) || 10;
      let line = lines.find((candidate) =>
        Math.abs(candidate.y - y) <= Math.max(2, height * 0.5));
      if (!line) {
        line = { y, items: [] };
        lines.push(line);
      }
      line.items.push(item);
    }
    lines.sort((a, b) => b.y - a.y);
    tokens = [];
    for (const line of lines) {
      const arabicChars = line.items.reduce((sum, item) =>
        sum + (item.str.match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length, 0);
      const totalChars = line.items.reduce((sum, item) => sum + item.str.length, 0);
      const rtl = arabicChars > totalChars * 0.35;
      let sorted = [...line.items].sort((a, b) => rtl
        ? (b.transform[4] || 0) - (a.transform[4] || 0)
        : (a.transform[4] || 0) - (b.transform[4] || 0));
      // Ligne latine : les suites arabes y sont en ordre visuel.
      if (!rtl) sorted = reorderArabicRuns(sorted);
      const lineTokens = [];
      let previous = null;
      for (const item of sorted) {
        if (previous && lineTokens.length
            && !/\s$/.test(lineTokens[lineTokens.length - 1].ch)
            && !/^\s/.test(item.str)) {
          const height = Math.abs(item.height || item.transform[3] || 10) || 10;
          const gap = rtl
            ? (previous.transform[4] || 0)
              - ((item.transform[4] || 0) + (item.width || 0))
            : (item.transform[4] || 0)
              - ((previous.transform[4] || 0) + (previous.width || 0));
          if (gap > Math.max(2, height * 0.28)) {
            lineTokens.push({ ch: ' ', item: null, idx: -1 });
          }
        }
        lineTokens.push(...tokensOf(item));
        previous = item;
      }
      const cleaned = collapseAndTrim(lineTokens);
      if (!cleaned.length) continue;
      if (tokens.length) tokens.push({ ch: '\n', item: null, idx: -1 });
      tokens.push(...cleaned);
    }
    tokens = collapseAndTrim(tokens);
  }

  const text = tokens.map((token) => token.ch).join('');
  const segments = [];
  tokens.forEach((token, position) => {
    if (!token.item) return;
    const last = segments[segments.length - 1];
    if (last && last.item === token.item
        && last.end === position
        && last.itemEnd === token.idx) {
      last.end = position + 1;
      last.itemEnd = token.idx + 1;
    } else {
      segments.push({
        start: position, end: position + 1,
        item: token.item, itemStart: token.idx, itemEnd: token.idx + 1,
      });
    }
  });
  return { text, segments, styles: textContent.styles || {} };
}

let measureCtx = null;
function measureRatio(text, whole, font) {
  if (!whole) return 0;
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  measureCtx.font = font;
  const total = measureCtx.measureText(whole).width;
  if (!total) return whole.length ? text.length / whole.length : 0;
  return measureCtx.measureText(text).width / total;
}

// Rectangle (pixels CSS, relatif au coin haut-gauche de la page)
// d'un morceau [charStart, charEnd) d'un fragment de texte.
function fragmentRect(item, charStart, charEnd, viewport, styles) {
  if (!Array.isArray(item.transform)) return null;
  const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
  const fontHeight = Math.hypot(tx[2], tx[3])
    || Math.abs(item.height || 10) * viewport.scale;
  if (!fontHeight) return null;
  const style = styles[item.fontName] || {};
  const ascent = Math.min(Math.max(style.ascent ?? 0.8, 0.5), 1.0);
  const descent = Math.max(Math.min(style.descent ?? -0.25, -0.05), -0.35);
  const itemWidth = Math.abs(item.width || 0) * viewport.scale;
  const font = `${fontHeight}px ${style.fontFamily || 'sans-serif'}`;
  const rtl = item.dir === 'rtl';
  let leftRatio = measureRatio(item.str.slice(0, charStart), item.str, font);
  let rightRatio = measureRatio(item.str.slice(0, charEnd), item.str, font);
  if (rtl) {
    const mirroredLeft = 1 - rightRatio;
    rightRatio = 1 - leftRatio;
    leftRatio = mirroredLeft;
  }
  const alongStart = leftRatio * itemWidth;
  const alongEnd = Math.max(alongStart + 2, rightRatio * itemWidth);
  // Directions du texte dans le viewport (gère les pages pivotées).
  const ux = tx[0] / fontHeight;
  const uy = tx[1] / fontHeight;
  const vx = tx[2] / fontHeight;
  const vy = tx[3] / fontHeight;
  const corner = (along, up) => [
    tx[4] + ux * along + vx * up,
    tx[5] + uy * along + vy * up,
  ];
  const corners = [
    corner(alongStart, ascent * fontHeight),
    corner(alongEnd, ascent * fontHeight),
    corner(alongStart, descent * fontHeight),
    corner(alongEnd, descent * fontHeight),
  ];
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return {
    left, top,
    width: Math.max(2, Math.max(...xs) - left),
    height: Math.max(2, Math.max(...ys) - top),
  };
}

// Rectangles de toutes les occurrences du terme sur la page,
// groupés par occurrence (un terme peut couvrir plusieurs
// fragments, surtout en arabe où chaque glyphe est un fragment).
async function computeHighlightRects(page, query, cssScale) {
  const needle = normalizeForSearch(query).text;
  if (!needle) return [];
  const textContent = await page.getTextContent();
  const geometry = buildPageGeometry(textContent);
  const normalized = normalizeForSearch(geometry.text);
  const viewport = page.getViewport({ scale: cssScale });
  const occurrences = [];
  const found = findOccurrences(normalized.text, needle);
  for (const at of found.positions) {
    const start = normalized.map[at] ?? 0;
    let end = (normalized.map[at + needle.length - 1] ?? start) + 1;
    // Inclure les diacritiques finaux du dernier caractère
    // (arabe vocalisé : la voyelle fait partie du mot affiché).
    while (end < geometry.text.length
        && !/\s/.test(geometry.text[end])
        && normalizeForSearch(geometry.text[end]).text === '') end += 1;
    const rects = [];
    for (const segment of geometry.segments) {
      if (segment.end <= start || segment.start >= end) continue;
      const pieceStart = Math.max(start, segment.start);
      const pieceEnd = Math.min(end, segment.end);
      const rect = fragmentRect(
        segment.item,
        segment.itemStart + (pieceStart - segment.start),
        segment.itemStart + (pieceEnd - segment.start),
        viewport, geometry.styles);
      if (rect) rects.push(rect);
    }
    if (rects.length) occurrences.push(mergeRects(rects));
  }
  return occurrences;
}

// Fusionne les rectangles voisins d'une même ligne (fragments
// adjacents d'un même mot) en un seul surlignage lisible.
function mergeRects(rects) {
  const sorted = [...rects].sort((a, b) =>
    (a.top - b.top) || (a.left - b.left));
  const merged = [];
  for (const rect of sorted) {
    const last = merged[merged.length - 1];
    const sameLine = last
      && Math.abs((last.top + last.height / 2) - (rect.top + rect.height / 2))
        < Math.max(last.height, rect.height) * 0.6;
    const gap = last ? rect.left - (last.left + last.width) : Infinity;
    if (sameLine && gap < Math.max(8, rect.height * 0.7)
        && rect.left + rect.width > last.left - Math.max(8, rect.height * 0.7)) {
      const left = Math.min(last.left, rect.left);
      const top = Math.min(last.top, rect.top);
      last.width = Math.max(last.left + last.width, rect.left + rect.width) - left;
      last.height = Math.max(last.top + last.height, rect.top + rect.height) - top;
      last.left = left;
      last.top = top;
    } else {
      merged.push({ ...rect });
    }
  }
  return merged;
}

function clearSearchHighlight() {
  app.highlight = null;
  const layer = $('highlight-layer');
  if (layer) layer.innerHTML = '';
  document.querySelectorAll('.derived-highlight').forEach((mark) => {
    mark.replaceWith(document.createTextNode(mark.textContent));
  });
  const banner = $('search-banner');
  if (banner) banner.hidden = true;
}

function updateSearchBanner(count) {
  const banner = $('search-banner');
  if (!app.highlight) {
    banner.hidden = true;
    return;
  }
  banner.hidden = false;
  const label = $('search-banner-text');
  label.textContent = '';
  const query = document.createElement('bdi');
  query.textContent = app.highlight.query;
  label.append('🔍 « ', query, count > 0
    ? ` » — ${count} occurrence${count > 1 ? 's' : ''} sur cette page`
    : ` » — page ${app.highlight.page} (surlignage indisponible sur cette page)`);
}

async function drawSearchHighlights(page, cssScale, token) {
  const layer = $('highlight-layer');
  layer.innerHTML = '';
  if (!app.highlight || !app.doc
      || app.highlight.docId !== app.doc.id
      || app.highlight.page !== app.currentPage) {
    updateSearchBanner(0);
    return;
  }
  let occurrences = [];
  try {
    occurrences = await computeHighlightRects(page, app.highlight.query, cssScale);
  } catch (err) {
    // Texte dégradé : saut à la page sans surlignage, sans erreur.
    console.warn('Surlignage indisponible sur cette page :', err);
    occurrences = [];
  }
  if (token !== app.renderToken || !app.highlight) return;
  occurrences.forEach((rects, occurrenceIndex) => {
    for (const rect of rects) {
      const el = document.createElement('div');
      el.className = 'search-highlight'
        + (occurrenceIndex === 0 ? ' is-first' : '');
      el.style.left = `${Math.max(0, rect.left - 2)}px`;
      el.style.top = `${rect.top}px`;
      el.style.width = `${rect.width + 4}px`;
      el.style.height = `${rect.height}px`;
      layer.appendChild(el);
    }
  });
  app.highlight.count = occurrences.length;
  updateSearchBanner(occurrences.length);
  const canvas = $('page-canvas');
  const baseLabel = (canvas.getAttribute('aria-label') || '')
    .replace(/, recherche «[^»]*», \d+ occurrences? surlignées?$/, '');
  if (occurrences.length) {
    canvas.setAttribute('aria-label',
      `${baseLabel}, recherche « ${app.highlight.query} », `
      + `${occurrences.length} occurrence${occurrences.length > 1 ? 's' : ''} surlignée${occurrences.length > 1 ? 's' : ''}`);
  }
  if (app.highlight.scrollPending && occurrences.length
      && occurrences[0].length) {
    const first = occurrences[0][0];
    const scroll = $('page-scroll');
    const wrap = $('page-wrap');
    const targetTop = wrap.offsetTop + first.top
      - scroll.clientHeight * 0.35;
    const targetLeft = wrap.offsetLeft + first.left + first.width / 2
      - scroll.clientWidth / 2;
    scroll.scrollTop = Math.max(0, targetTop);
    scroll.scrollLeft = Math.max(0, targetLeft);
  }
  app.highlight.scrollPending = false;
}

// Surlignage dans une page HTML dérivée : mêmes normalisation et
// occurrences que le PDF, <mark> dans les nœuds texte.
function drawDerivedHighlights(token) {
  const article = $('derived-page');
  if (!app.highlight || !app.doc
      || app.highlight.docId !== app.doc.id
      || app.highlight.page !== app.currentPage) {
    updateSearchBanner(0);
    return;
  }
  const needle = normalizeForSearch(app.highlight.query).text;
  if (!needle) { updateSearchBanner(0); return; }
  // Texte concaténé avec provenance par nœud ; un saut de ligne
  // virtuel sépare les blocs pour ne pas coller deux paragraphes.
  const segments = [];
  let text = '';
  const blockTags = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'LI', 'BLOCKQUOTE', 'PRE', 'TR', 'DT', 'DD', 'FIGCAPTION']);
  const walk = (node) => {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        if (child.textContent) {
          segments.push({ node: child, start: text.length });
          text += child.textContent;
        }
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        if (child.tagName === 'BR') { text += '\n'; continue; }
        walk(child);
        if (blockTags.has(child.tagName) && !text.endsWith('\n')) text += '\n';
      }
    }
  };
  walk(article);
  const normalized = normalizeForSearch(text);
  const found = findOccurrences(normalized.text, needle);
  const ranges = found.positions.map((at) => ({
    start: normalized.map[at] ?? 0,
    end: (normalized.map[at + needle.length - 1] ?? 0) + 1,
  }));
  // Envelopper de la fin vers le début pour ne pas décaler les positions.
  [...ranges].reverse().forEach((range, reverseIndex) => {
    const occurrenceIndex = ranges.length - 1 - reverseIndex;
    const overlapping = segments.filter((seg) =>
      seg.start < range.end
      && seg.start + seg.node.textContent.length > range.start);
    [...overlapping].reverse().forEach((seg) => {
      const nodeText = seg.node.textContent;
      const from = Math.max(0, range.start - seg.start);
      const to = Math.min(nodeText.length, range.end - seg.start);
      if (to <= from) return;
      let target = seg.node;
      if (to < nodeText.length) target.splitText(to);
      if (from > 0) target = target.splitText(from);
      const mark = document.createElement('mark');
      mark.className = 'search-highlight derived-highlight'
        + (occurrenceIndex === 0 ? ' is-first' : '');
      target.parentNode.insertBefore(mark, target);
      mark.appendChild(target);
    });
  });
  if (token !== app.renderToken) return;
  app.highlight.count = ranges.length;
  updateSearchBanner(ranges.length);
  if (app.highlight.scrollPending && ranges.length) {
    const first = article.querySelector('.derived-highlight.is-first')
      || article.querySelector('.derived-highlight');
    if (first) {
      const scroll = $('page-scroll');
      const top = first.offsetTop - scroll.clientHeight * 0.35;
      scroll.scrollTop = Math.max(0, top);
    }
  }
  app.highlight.scrollPending = false;
}

function cancelSearchIndex() {
  searchToken += 1;
  if (app.searchIndex && !app.searchIndex.complete) {
    app.searchIndex.cancelled = true;
  }
  const wrap = $('search-progress-wrap');
  if (wrap) wrap.hidden = true;
}

function updateSearchProgress(index) {
  if (!index || !app.doc || index.docId !== app.doc.id) return;
  const wrap = $('search-progress-wrap');
  if (index.complete || index.cancelled) {
    wrap.hidden = true;
    return;
  }
  wrap.hidden = false;
  const percent = app.doc.numPages
    ? Math.round((index.indexed / app.doc.numPages) * 100) : 100;
  $('search-progress').setAttribute('aria-valuenow', String(percent));
  $('search-progress-fill').style.width = `${percent}%`;
  $('search-progress-label').textContent =
    `Lecture du texte pour la recherche : ${index.indexed} page${index.indexed > 1 ? 's' : ''} sur ${app.doc.numPages}…`;
}

function ensureSearchIndex() {
  if (app.searchIndex && app.doc && app.searchIndex.docId === app.doc.id
      && !app.searchIndex.cancelled) {
    return app.searchIndex;
  }
  const pdf = app.pdf;
  const doc = app.doc;
  const derived = docFormat(doc) !== 'pdf' ? app.derivedPages : null;
  const token = ++searchToken;
  const index = {
    docId: doc.id,
    pages: new Map(),
    indexed: 0,
    totalChars: 0,
    arabicChars: 0,
    puaChars: 0,
    complete: false,
    cancelled: false,
    failedPages: 0,
    promise: null,
  };
  app.searchIndex = index;
  if (derived) {
    // Pages dérivées : le texte est déjà là, index immédiat.
    for (const page of derived) {
      const normalized = normalizeForSearch(page.text || '');
      index.pages.set(page.page, {
        original: page.text || '', normalized: normalized.text, map: normalized.map,
      });
      index.totalChars += (page.text || '').replace(/\s/g, '').length;
      index.arabicChars +=
        ((page.text || '').match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
      index.indexed += 1;
    }
    index.complete = true;
    index.promise = Promise.resolve(index);
    return index;
  }
  index.promise = (async () => {
    let nextPage = 1;
    const worker = async () => {
      while (true) {
        if (index.cancelled || token !== searchToken || app.pdf !== pdf) {
          index.cancelled = true;
          return;
        }
        const pageNumber = nextPage;
        nextPage += 1;
        if (pageNumber > doc.numPages) return;
        try {
          const page = await pdf.getPage(pageNumber);
          const textContent = await page.getTextContent();
          const text = extractPageText(textContent);
          const normalized = normalizeForSearch(text);
          index.pages.set(pageNumber, {
            original: text, normalized: normalized.text, map: normalized.map,
          });
          index.totalChars += text.replace(/\s/g, '').length;
          index.arabicChars +=
            (text.match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
          // Glyphes sans correspondance Unicode : zone à usage privé,
          // NUL ou caractère de remplacement (police arabe sans table
          // ToUnicode exploitable pour ces glyphes).
          index.puaChars +=
            (text.match(/[\uE000-\uF8FF\u0000\uFFFD]/g) || []).length;
          if (page.cleanup) page.cleanup();
        } catch (err) {
          if (index.cancelled || token !== searchToken) return;
          console.warn(`Texte page ${pageNumber} illisible :`, err);
          index.failedPages += 1;
          index.pages.set(pageNumber, { original: '', normalized: '', map: [] });
        }
        index.indexed += 1;
        updateSearchProgress(index);
        // Respirer régulièrement : la lecture ne doit jamais bloquer.
        if (index.indexed % 6 === 0) {
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      }
    };
    // Trois pages en parallèle : PDF.js travaille dans son worker,
    // l'interface reste fluide et l'annulation reste immédiate.
    await Promise.all([worker(), worker(), worker()]);
    index.complete = !index.cancelled && index.indexed >= doc.numPages;
    updateSearchProgress(index);
    return index;
  })();
  return index;
}

function searchInIndex(index, query) {
  const needle = normalizeForSearch(query).text;
  if (!needle) return [];
  const results = [];
  for (const [page, entry] of [...index.pages.entries()].sort((a, b) => a[0] - b[0])) {
    const found = findOccurrences(entry.normalized, needle);
    const count = found.positions.length;
    if (!count) continue;
    const firstAt = found.positions[0];
    const start = entry.map[firstAt] ?? 0;
    const end = (entry.map[firstAt + needle.length - 1] ?? start) + 1;
    const contextStart = Math.max(0, start - 70);
    const contextEnd = Math.min(entry.original.length, end + 90);
    const rawMatch = entry.original.slice(start, end);
    results.push({
      title: `Page ${page}`,
      meta: `${count} occurrence${count > 1 ? 's' : ''}`,
      page,
      count,
      excerpt: {
        before: (contextStart > 0 ? '…' : '') + entry.original.slice(contextStart, start),
        // Arabe extrait en ordre visuel : remettre le mot en ordre
        // logique dans l'extrait pour qu'il se lise normalement.
        match: found.reversed ? [...rawMatch].reverse().join('') : rawMatch,
        after: entry.original.slice(end, contextEnd)
          + (contextEnd < entry.original.length ? '…' : ''),
      },
    });
  }
  return results;
}

async function runSearch(query) {
  if (!app.doc) return;
  const clean = String(query || '').trim();
  if (docFormat(app.doc) === 'images') {
    openReferenceDialog('🔍 Rechercher');
    $('reference-status').textContent = '';
    renderReferenceItems([],
      'Ce livre est composé d\'images de pages : il ne contient pas de '
      + 'texte recherchable. Les signets, la carte et les pages '
      + '« à relire » restent disponibles pour retrouver tes endroits importants.');
    return;
  }
  openReferenceDialog('🔍 Rechercher', { searchMode: true });
  if (!clean) {
    $('reference-status').textContent =
      'Écris un mot ou une expression, par exemple « dosage ».';
    renderReferenceItems([], 'La recherche couvre tout le document, '
      + 'sans tenir compte des accents ni de la casse.');
    return;
  }
  const index = ensureSearchIndex();
  updateSearchProgress(index);
  if (!index.complete) {
    $('reference-status').textContent =
      'Lecture du texte en cours… les résultats arrivent dès qu\'elle se termine.';
    renderReferenceItems([], 'Lecture du texte en cours…');
  }
  await index.promise;
  if (!app.doc || index.docId !== app.doc.id) return;
  updateSearchProgress(index);

  if (index.complete && index.totalChars < 20) {
    $('reference-status').textContent = '';
    renderReferenceItems([],
      'Ce document ne contient pas de texte '
      + 'recherchable. Les signets et les pages « à relire » restent '
      + 'disponibles pour retrouver tes endroits importants.');
    return;
  }

  const results = searchInIndex(index, clean);
  const total = results.reduce((sum, r) => sum + r.count, 0);
  if (index.cancelled) {
    $('reference-status').textContent =
      `Recherche interrompue après ${index.indexed} page${index.indexed > 1 ? 's' : ''} sur ${app.doc.numPages} : `
      + `résultats partiels pour « ${clean} ». Relance la recherche pour la refaire en entier.`;
  } else {
    $('reference-status').textContent = results.length
      ? `${total} occurrence${total > 1 ? 's' : ''} sur ${results.length} page${results.length > 1 ? 's' : ''} pour « ${clean} ».`
      : `Aucun résultat pour « ${clean} » dans ce document.`;
  }
  let emptyMessage =
    `Aucune page ne contient « ${clean} ». Essaie un mot plus court ou sans accent.`;
  if (!results.length && hasArabic(clean)) {
    if (index.complete && index.arabicChars === 0 && index.puaChars > 10) {
      emptyMessage = 'L\'arabe de ce document n\'est pas du texte que l\'application peut lire : '
        + 'il semble composé de glyphes spéciaux sans '
        + 'correspondance Unicode, donc non recherchables. Les signets '
        + 'et les pages « à relire » restent disponibles.';
    } else if (index.complete && index.puaChars > 10) {
      emptyMessage = `Aucune page ne contient « ${clean} », et une `
        + 'partie de l\'arabe de ce document semble composée de glyphes '
        + 'sans correspondance Unicode, donc non recherchables. Les '
        + 'signets et les pages « à relire » restent disponibles.';
    } else if (index.complete && index.arabicChars === 0) {
      emptyMessage = 'Ce document ne contient pas de texte arabe '
        + 'que l\'application peut lire : son arabe est peut-être en image. La '
        + 'recherche couvre le reste du texte ; les signets et les '
        + 'pages « à relire » restent disponibles.';
    } else {
      emptyMessage = `Aucune page ne contient « ${clean} ». `
        + 'Les voyelles (harakat) sont déjà ignorées : essaie un mot '
        + 'plus court, ou une autre forme du mot.';
    }
  }
  renderReferenceItems(
    results.slice(0, 200).map((r) => ({ ...r, highlightQuery: clean })),
    emptyMessage);
  if (results.length > 200) {
    $('reference-status').textContent += ' 200 premières pages affichées.';
  }
  if (index.failedPages > 0) {
    $('reference-status').textContent +=
      ` Attention : ${plural(index.failedPages, 'page')} illisible${index.failedPages > 1 ? 's' : ''} n'a pas pu être cherchée.`;
  }
}

function openSearch() {
  if (!app.doc) return;
  const query = $('search-input').value;
  if (query.trim() && app.searchIndex && app.searchIndex.complete) {
    runSearch(query);
  } else {
    openReferenceDialog('🔍 Rechercher', { searchMode: true });
    $('reference-status').textContent =
      'Écris un mot ou une expression, par exemple « dosage ».';
    renderReferenceItems([], 'La recherche couvre tout le document, '
      + 'sans tenir compte des accents ni de la casse.');
  }
}


/* ============================================================
   Plein écran (natif si possible, sinon immersif)
   ============================================================ */

const stage = () => $('reader-stage');
const isNativeFullscreen = () => Boolean(document.fullscreenElement);
const isImmersive = () => document.body.classList.contains('immersive');
const isFullscreenLike = () => isNativeFullscreen() || isImmersive();

function hideFsControls() {
  const controls = $('fs-controls');
  controls.classList.add('hidden');
  controls.inert = true;
  clearTimeout(app.fsHideTimer);
}
function showFsControls(autoHide = true) {
  const controls = $('fs-controls');
  controls.hidden = false;
  controls.inert = false;
  controls.classList.remove('hidden');
  clearTimeout(app.fsHideTimer);
  if (autoHide) {
    app.fsHideTimer = setTimeout(hideFsControls, 2800);
  }
}

async function enterFullscreen() {
  const el = stage();
  try {
    if (el.requestFullscreen) {
      await el.requestFullscreen();
    } else {
      throw new Error('Fullscreen API indisponible');
    }
  } catch {
    document.body.classList.add('immersive');
  }
  showFsControls();
  // Laisser le navigateur appliquer la nouvelle taille, puis re-rendre.
  setTimeout(() => renderCurrentPage(), 120);
}

async function exitFullscreen() {
  document.body.classList.remove('immersive');
  $('fs-controls').hidden = true;
  clearTimeout(app.fsHideTimer);
  if (isNativeFullscreen()) {
    await document.exitFullscreen().catch(() => {});
  }
  setTimeout(() => renderCurrentPage(), 120);
}

document.addEventListener('fullscreenchange', () => {
  if (isNativeFullscreen()) {
    showFsControls();
  } else if (!isImmersive()) {
    $('fs-controls').hidden = true;
  }
  setTimeout(() => renderCurrentPage(), 120);
});


/* ============================================================
   Sauvegarde et restauration de la progression
   Format JSON : aucun document, seulement titres, nombres de pages,
   empreintes SHA-256, états de pages, signets et dernière page.
   Réassociation prioritaire par empreinte exacte, repli titre
   normalisé + nombre de pages pour les anciennes sauvegardes.
   ============================================================ */

const normalizeTitle = (title) => String(title || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/\s+/g, ' ').trim();

// Empreinte SHA-256 du document : identifie le document à coup sûr lors
// d'une restauration, même si deux livres portent le même titre et
// le même nombre de pages. Calculée localement, jamais envoyée.
const SHA256_RE = /^[0-9a-f]{64}$/;
async function sha256Hex(buffer) {
  if (!crypto.subtle) return null;
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
}
// Documents importés avant la v1.2.4 : empreinte calculée paresseusement
// au premier besoin (export ou restauration), puis mémorisée.
async function ensureDocSha(doc) {
  if (doc.sha256 && SHA256_RE.test(doc.sha256)) return doc.sha256;
  if (!doc.blob) return null; // livre d'images : empreinte d'ensemble déjà calculée
  try {
    const buffer = await doc.blob.arrayBuffer();
    const sha = await sha256Hex(buffer);
    if (sha) {
      doc.sha256 = sha;
      // Empreinte mémorisée dans docMeta : ne pas réécrire le Blob.
      await dbPutDocMeta(doc.id, { sha256: sha }).catch(() => {});
    }
    return sha;
  } catch {
    return null;
  }
}

const LAST_BACKUP_KEY = 'lppp-last-backup-at';
// Compteur local au moment du dernier export (pages marquées +
// signets) : sert uniquement au rappel doux ci-dessous, sur cet
// appareil, sans aucun envoi. Absent (anciens utilisateurs) =
// pas de rappel d'avancement, comportement historique conservé.
const LAST_BACKUP_PROGRESS_KEY = 'lppp-last-backup-progress';
const BACKUP_REMINDER_THRESHOLD = 25;
function lastBackupAt() {
  try {
    const v = Number(localStorage.getItem(LAST_BACKUP_KEY));
    return v > 0 ? v : null;
  } catch { return null; }
}
function lastBackupProgress() {
  try {
    const raw = localStorage.getItem(LAST_BACKUP_PROGRESS_KEY);
    if (raw === null) return null;
    const v = Number(raw);
    return Number.isFinite(v) && v >= 0 ? v : null;
  } catch { return null; }
}
function updateBackupCard(hasProgress, progressCount = null) {
  const el = $('backup-last');
  const completeEl = $('backup-complete-last');
  const fmt = (ts) => new Date(ts).toLocaleDateString('fr-FR',
    { day: 'numeric', month: 'long', year: 'numeric' });
  const completeAt = lastCompleteBackupAt();
  if (completeEl) {
    completeEl.textContent = completeAt
      ? `✓ Dernière sauvegarde complète : ${fmt(completeAt)}.`
      : 'Aucune sauvegarde complète exportée pour le moment.';
  }
  if (!el) return;
  const at = lastBackupAt();
  // Une sauvegarde complète de TOUS les documents protège aussi la
  // progression : le rappel tient compte de la plus récente des deux.
  const effectiveAt = Math.max(at || 0, lastCompleteAllAt() || 0) || null;
  if (!effectiveAt) {
    el.textContent = hasProgress
      ? '⚠️ Aucune sauvegarde exportée pour le moment : si cet appareil '
        + 'est perdu ou réinitialisé, ta progression le sera aussi. '
        + 'Un export prend quelques secondes.'
      : 'Aucune sauvegarde exportée pour le moment.';
  } else if (hasProgress && Date.now() - effectiveAt > 30 * 24 * 3600 * 1000) {
    el.textContent = `⚠️ Dernière sauvegarde : ${fmt(effectiveAt)} — elle date de `
      + 'plus d\'un mois. Pense à en exporter une nouvelle.';
  } else if (hasProgress && progressCount !== null
      && lastBackupProgress() !== null
      && progressCount - lastBackupProgress() >= BACKUP_REMINDER_THRESHOLD) {
    const advanced = progressCount - lastBackupProgress();
    el.textContent = `💾 Dernière sauvegarde : ${fmt(effectiveAt)}. Ta progression `
      + `a bien avancé depuis (${advanced} pages marquées ou signets `
      + 'de plus) : pense à exporter une nouvelle sauvegarde.';
  } else if (at) {
    el.textContent = `✓ Dernière sauvegarde de la progression : ${fmt(at)}.`;
  } else {
    el.textContent = '✓ Ta progression est protégée par ta dernière '
      + 'sauvegarde complète de tous tes documents.';
  }
}

async function exportBackup() {
  const [docs, allStates, allBookmarks, allMeta] = await Promise.all([
    dbGetAllDocs(), dbGetAllStates(), dbGetAllBookmarks(),
    dbGetAllDocMeta().catch(() => []),
  ]);
  mergeDocMeta(docs, allMeta);
  if (!docs.length) {
    toast('Ta bibliothèque est vide : rien à sauvegarder pour l\'instant.', 5000);
    return;
  }
  const statesByDoc = new Map();
  for (const st of allStates) {
    if (!statesByDoc.has(st.docId)) statesByDoc.set(st.docId, []);
    statesByDoc.get(st.docId).push({ page: st.page, state: st.state });
  }
  const bookmarksByDoc = new Map();
  for (const bm of allBookmarks) {
    if (!bookmarksByDoc.has(bm.docId)) bookmarksByDoc.set(bm.docId, []);
    bookmarksByDoc.get(bm.docId).push({ page: bm.page, name: bm.name });
  }
  // Empreintes à jour avant export (documents anciens inclus).
  for (const doc of docs) await ensureDocSha(doc);
  const missingSha = docs.filter((d) => !d.sha256).length;
  const backup = {
    app: 'lecture-page-par-page',
    type: 'progress-backup',
    version: 4, // v4 : format + pagination ; v1/v2/v3 restent acceptées
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    documents: docs.map((doc) => ({
      title: doc.title,
      format: docFormat(doc),
      paginationVersion: doc.paginationVersion || null,
      numPages: doc.numPages,
      sha256: doc.sha256 || null,
      lastPage: doc.lastPage || 1,
      states: (statesByDoc.get(doc.id) || []).sort((a, b) => a.page - b.page),
      bookmarks: (bookmarksByDoc.get(doc.id) || []).sort((a, b) => a.page - b.page),
    })),
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const date = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `lecture-page-par-page-sauvegarde-${date}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  try {
    localStorage.setItem(LAST_BACKUP_KEY, String(Date.now()));
    localStorage.setItem(LAST_BACKUP_PROGRESS_KEY,
      String(allStates.length + allBookmarks.length));
  } catch { /* stockage refusé */ }
  updateBackupCard(true, allStates.length + allBookmarks.length);
  toast(missingSha
    ? `Sauvegarde exportée. Attention : ${plural(missingSha, 'document')} sans empreinte, la restauration se fera par titre.`
    : 'Sauvegarde exportée. Garde-la précieusement !', missingSha ? 8000 : 4000);
}


/* ============================================================
   Sauvegarde complète v1.6.0 : documents + progression + signets
   Un fichier ZIP (écrit/lu à la main, mode « stocké » pour les
   documents, deflate natif pour le manifeste et les pages
   dérivées texte) contenant manifest.json + documents/.
   Aucune bibliothèque supplémentaire, aucun envoi : création et
   restauration 100 % locales. La sauvegarde légère ci-dessus
   reste inchangée et toujours acceptée à l'import.
   ============================================================ */

const LAST_COMPLETE_BACKUP_KEY = 'lppp-last-complete-backup-at';
const LAST_COMPLETE_ALL_KEY = 'lppp-last-complete-all-at';
const COMPLETE_BACKUP_VERSION = 1;
const ZIP_MAX_ENTRIES = 5000;
const ZIP_MAX_TOTAL_BYTES = 1024 * 1024 * 1024; // 1 Go décompressé
const ZIP_MAX_ENTRY_BYTES = 512 * 1024 * 1024;
const ZIP_MAX_MANIFEST_BYTES = 20 * 1024 * 1024;

function lastCompleteBackupAt() {
  try {
    const v = Number(localStorage.getItem(LAST_COMPLETE_BACKUP_KEY));
    return v > 0 ? v : null;
  } catch { return null; }
}
function lastCompleteAllAt() {
  try {
    const v = Number(localStorage.getItem(LAST_COMPLETE_ALL_KEY));
    return v > 0 ? v : null;
  } catch { return null; }
}

/* ---------- CRC32 et ZIP maison ---------- */

const CRC32_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c;
  }
  return table;
})();
function crc32Update(crc, bytes) {
  let c = crc;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  }
  return c;
}
const crc32Finish = (crc) => (crc ^ 0xFFFFFFFF) >>> 0;

// CRC32 en flux par morceaux : progression et annulation entre
// morceaux, sans charger tout le document en mémoire.
async function crc32OfBlob(blob, { onBytes = null, cancel = null } = {}) {
  let crc = 0xFFFFFFFF;
  const CHUNK = 1024 * 1024;
  for (let offset = 0; offset < blob.size; offset += CHUNK) {
    if (cancel && cancel.cancelled) throw new Error('__cancelled__');
    const slice = blob.slice(offset, Math.min(blob.size, offset + CHUNK));
    crc = crc32Update(crc, new Uint8Array(await slice.arrayBuffer()));
    if (onBytes) onBytes(slice.size);
    // Laisser respirer l'interface entre gros morceaux.
    if (blob.size > CHUNK) await new Promise((r) => { setTimeout(r, 0); });
  }
  return crc32Finish(crc);
}

async function deflateBlob(blob) {
  if (typeof CompressionStream !== 'function') return null;
  try {
    const stream = blob.stream().pipeThrough(new CompressionStream('deflate-raw'));
    const out = await new Response(stream).blob();
    return out.size < blob.size ? out : null;
  } catch { return null; }
}

// Écrit un ZIP : entrées documents en mode stocké (les Blobs
// d'origine sont référencés, pas copiés), manifeste et pages
// dérivées en deflate quand ça sert. Retourne un Blob.
async function buildZip(entries, { onProgress = null, cancel = null } = {}) {
  const encoder = new TextEncoder();
  const totalBytes = entries.reduce((sum, e) => sum + e.blob.size, 0);
  let doneBytes = 0;
  const parts = [];
  const central = [];
  let offset = 0;
  const now = new Date();
  const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5)
    | Math.floor(now.getSeconds() / 2)) & 0xFFFF;
  const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) << 9)
    | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;
  for (const entry of entries) {
    if (cancel && cancel.cancelled) throw new Error('__cancelled__');
    if (entry.blob.size > 0xFFFFFFFF) {
      throw new Error(`« ${entry.label || entry.name} » est trop gros pour une sauvegarde complète.`);
    }
    let method = 0;
    let stored = entry.blob;
    if (entry.compress) {
      const deflated = await deflateBlob(entry.blob);
      if (deflated) { method = 8; stored = deflated; }
    }
    const crc = await crc32OfBlob(entry.blob, {
      cancel,
      onBytes: (n) => {
        doneBytes += n;
        if (onProgress) {
          onProgress(totalBytes ? doneBytes / totalBytes : 1, entry.label || entry.name);
        }
      },
    });
    const nameBytes = encoder.encode(entry.name);
    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0, 0x04034b50, true);
    header.setUint16(4, 20, true); // version nécessaire
    header.setUint16(6, 0x0800, true); // noms en UTF-8
    header.setUint16(8, method, true);
    header.setUint16(10, dosTime, true);
    header.setUint16(12, dosDate, true);
    header.setUint32(14, crc, true);
    header.setUint32(18, stored.size, true);
    header.setUint32(22, entry.blob.size, true);
    header.setUint16(26, nameBytes.length, true);
    header.setUint16(28, 0, true);
    parts.push(header.buffer, nameBytes, stored);
    central.push({
      nameBytes, method, crc, compressed: stored.size,
      size: entry.blob.size, offset,
    });
    offset += 30 + nameBytes.length + stored.size;
  }
  const centralStart = offset;
  for (const item of central) {
    const header = new DataView(new ArrayBuffer(46));
    header.setUint32(0, 0x02014b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(6, 20, true);
    header.setUint16(8, 0x0800, true);
    header.setUint16(10, item.method, true);
    header.setUint16(12, dosTime, true);
    header.setUint16(14, dosDate, true);
    header.setUint32(16, item.crc, true);
    header.setUint32(20, item.compressed, true);
    header.setUint32(24, item.size, true);
    header.setUint16(28, item.nameBytes.length, true);
    header.setUint32(42, item.offset, true);
    parts.push(header.buffer, item.nameBytes);
    offset += 46 + item.nameBytes.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, central.length, true);
  end.setUint16(10, central.length, true);
  end.setUint32(12, offset - centralStart, true);
  end.setUint32(16, centralStart, true);
  parts.push(end.buffer);
  return new Blob(parts, { type: 'application/zip' });
}

class CompleteBackupError extends Error {}

// Lit le répertoire central d'un ZIP et valide sa structure
// AVANT toute extraction : nombre d'entrées, chemins sûrs,
// méthodes connues, tailles bornées (anti-zip-bomb).
async function readZipDirectory(file) {
  if (file.size < 22) {
    throw new CompleteBackupError('fichier trop petit pour être une sauvegarde complète');
  }
  const tailSize = Math.min(file.size, 22 + 65536);
  const tail = new DataView(
    await file.slice(file.size - tailSize).arrayBuffer());
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i -= 1) {
    if (tail.getUint32(i, true) === 0x06054b50
        && i + 22 + tail.getUint16(i + 20, true) === tail.byteLength) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) {
    throw new CompleteBackupError('répertoire ZIP introuvable (fichier corrompu ou incomplet)');
  }
  const count = tail.getUint16(eocd + 10, true);
  const centralSize = tail.getUint32(eocd + 12, true);
  const centralOffset = tail.getUint32(eocd + 16, true);
  if (count > ZIP_MAX_ENTRIES) {
    throw new CompleteBackupError(`trop de fichiers dans la sauvegarde (maximum ${ZIP_MAX_ENTRIES})`);
  }
  if (centralOffset + centralSize > file.size) {
    throw new CompleteBackupError('répertoire ZIP incohérent (fichier corrompu)');
  }
  const central = new DataView(
    await file.slice(centralOffset, centralOffset + centralSize).arrayBuffer());
  const decoder = new TextDecoder();
  const entries = [];
  const seen = new Set();
  let totalUncompressed = 0;
  let pos = 0;
  for (let i = 0; i < count; i += 1) {
    if (pos + 46 > central.byteLength
        || central.getUint32(pos, true) !== 0x02014b50) {
      throw new CompleteBackupError('répertoire ZIP incohérent (fichier corrompu)');
    }
    const flags = central.getUint16(pos + 8, true);
    const method = central.getUint16(pos + 10, true);
    const crc = central.getUint32(pos + 16, true);
    const compressed = central.getUint32(pos + 20, true);
    const size = central.getUint32(pos + 24, true);
    const nameLen = central.getUint16(pos + 28, true);
    const extraLen = central.getUint16(pos + 30, true);
    const commentLen = central.getUint16(pos + 32, true);
    const localOffset = central.getUint32(pos + 42, true);
    if (pos + 46 + nameLen + extraLen + commentLen > central.byteLength) {
      throw new CompleteBackupError('répertoire ZIP incohérent (fichier corrompu)');
    }
    const name = decoder.decode(
      new Uint8Array(central.buffer, central.byteOffset + pos + 46, nameLen));
    pos += 46 + nameLen + extraLen + commentLen;
    if (flags & 0x0001) {
      throw new CompleteBackupError('sauvegarde protégée par mot de passe non prise en charge');
    }
    if (method !== 0 && method !== 8) {
      throw new CompleteBackupError('méthode de compression ZIP non prise en charge');
    }
    if (size === 0xFFFFFFFF || compressed === 0xFFFFFFFF
        || localOffset === 0xFFFFFFFF) {
      throw new CompleteBackupError('sauvegarde ZIP64 trop grosse non prise en charge');
    }
    // Chemins sûrs uniquement : le manifeste et documents/…,
    // jamais de ../ ni de chemin absolu (zip-slip).
    if (name !== 'manifest.json'
        && !/^documents\/[A-Za-z0-9._/-]+$/.test(name)) {
      throw new CompleteBackupError(`chemin inattendu dans la sauvegarde : ${name.slice(0, 60)}`);
    }
    if (name.includes('..') || name.startsWith('/') || name.includes('\\')) {
      throw new CompleteBackupError('chemin dangereux dans la sauvegarde');
    }
    if (seen.has(name)) {
      throw new CompleteBackupError('fichier en double dans la sauvegarde');
    }
    seen.add(name);
    if (size > ZIP_MAX_ENTRY_BYTES) {
      throw new CompleteBackupError('un fichier de la sauvegarde est trop gros');
    }
    totalUncompressed += size;
    if (totalUncompressed > ZIP_MAX_TOTAL_BYTES) {
      throw new CompleteBackupError('sauvegarde trop grosse une fois décompressée (maximum 1 Go)');
    }
    if (localOffset + 30 > file.size) {
      throw new CompleteBackupError('répertoire ZIP incohérent (fichier corrompu)');
    }
    entries.push({
      name, method, crc, compressed, size, localOffset,
    });
  }
  return entries;
}

// Extrait une entrée en vérifiant taille et CRC32. La
// décompression est plafonnée à la taille déclarée + 1 octet :
// une zip-bomb ne peut pas se matérialiser en mémoire.
async function extractZipEntry(file, entry, { cancel = null } = {}) {
  const local = new DataView(
    await file.slice(entry.localOffset, entry.localOffset + 30).arrayBuffer());
  if (local.byteLength < 30 || local.getUint32(0, true) !== 0x04034b50) {
    throw new CompleteBackupError(`en-tête local incohérent pour ${entry.name}`);
  }
  const nameLen = local.getUint16(26, true);
  const extraLen = local.getUint16(28, true);
  const dataStart = entry.localOffset + 30 + nameLen + extraLen;
  const dataEnd = dataStart + entry.compressed;
  if (dataEnd > file.size) {
    throw new CompleteBackupError(`données tronquées pour ${entry.name}`);
  }
  const raw = file.slice(dataStart, dataEnd);
  let blob;
  if (entry.method === 0) {
    if (entry.compressed !== entry.size) {
      throw new CompleteBackupError(`taille incohérente pour ${entry.name}`);
    }
    blob = raw;
  } else {
    if (typeof DecompressionStream !== 'function') {
      throw new CompleteBackupError(
        'ce navigateur ne sait pas décompresser cette sauvegarde');
    }
    const stream = raw.stream()
      .pipeThrough(new DecompressionStream('deflate-raw'));
    const reader = stream.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      if (cancel && cancel.cancelled) throw new Error('__cancelled__');
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > entry.size) {
        try { await reader.cancel(); } catch { /* déjà fermé */ }
        throw new CompleteBackupError(
          `taille décompressée incohérente pour ${entry.name} (zip-bomb possible)`);
      }
      chunks.push(value);
    }
    blob = new Blob(chunks);
  }
  if (blob.size !== entry.size) {
    throw new CompleteBackupError(`taille incohérente pour ${entry.name}`);
  }
  const crc = await crc32OfBlob(blob, { cancel });
  if (crc !== entry.crc) {
    throw new CompleteBackupError(`fichier corrompu dans la sauvegarde : ${entry.name}`);
  }
  return blob;
}

const sha256OfBlob = async (blob) => sha256Hex(await blob.arrayBuffer())
  .catch(() => null);

/* ---------- Validation partagée états / signets / sommaire ---------- */

function validStatesAndBookmarks(saved, numPages) {
  if (!Array.isArray(saved.states) || saved.states.length > 100000) return null;
  const byPage = new Map();
  for (const st of saved.states) {
    if (st && Number.isInteger(st.page) && st.page >= 1
        && st.page <= numPages && (st.state === 'read' || st.state === 'reread')) {
      byPage.set(st.page, st.state);
    }
  }
  const states = [...byPage.entries()]
    .map(([page, state]) => ({ page, state }))
    .sort((a, b) => a.page - b.page);
  let bookmarks = [];
  if (saved.bookmarks !== undefined) {
    if (!Array.isArray(saved.bookmarks) || saved.bookmarks.length > 100000) return null;
    const byBookmarkPage = new Map();
    for (const bm of saved.bookmarks) {
      if (bm && Number.isInteger(bm.page) && bm.page >= 1
          && bm.page <= numPages && typeof bm.name === 'string' && bm.name.trim()) {
        byBookmarkPage.set(bm.page, bm.name.trim().slice(0, 80));
      }
    }
    bookmarks = [...byBookmarkPage.entries()]
      .map(([page, name]) => ({ page, name }))
      .sort((a, b) => a.page - b.page);
  }
  return { states, bookmarks };
}

function validOutline(outline, numPages) {
  if (!Array.isArray(outline)) return [];
  return outline.slice(0, 5000)
    .filter((item) => item && typeof item.title === 'string'
      && Number.isInteger(item.page) && item.page >= 1 && item.page <= numPages)
    .map((item) => ({
      title: item.title.slice(0, 200),
      page: item.page,
      depth: Number.isInteger(item.depth)
        ? Math.min(10, Math.max(0, item.depth)) : 0,
    }));
}

/* ---------- Export complet : sélection ---------- */

async function gatherLibrary() {
  const [docs, allStates, allBookmarks, allMeta] = await Promise.all([
    dbGetAllDocs(), dbGetAllStates(), dbGetAllBookmarks(),
    dbGetAllDocMeta().catch(() => []),
  ]);
  mergeDocMeta(docs, allMeta);
  docs.sort((a, b) => (b.lastOpenedAt || b.addedAt) - (a.lastOpenedAt || a.addedAt));
  const statesByDoc = new Map();
  for (const st of allStates) {
    if (!statesByDoc.has(st.docId)) statesByDoc.set(st.docId, []);
    statesByDoc.get(st.docId).push({ page: st.page, state: st.state });
  }
  const bookmarksByDoc = new Map();
  for (const bm of allBookmarks) {
    if (!bookmarksByDoc.has(bm.docId)) bookmarksByDoc.set(bm.docId, []);
    bookmarksByDoc.get(bm.docId).push({ page: bm.page, name: bm.name });
  }
  return {
    docs, statesByDoc, bookmarksByDoc,
    totalProgress: allStates.length + allBookmarks.length,
  };
}

const SOURCE_EXTENSIONS = { pdf: 'pdf', txt: 'txt', md: 'md', docx: 'docx' };
const SOURCE_MIME = {
  pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
const ASSET_EXTENSIONS = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  'image/gif': 'gif', 'image/bmp': 'bmp',
};

async function openCompleteExport() {
  const { docs, statesByDoc, bookmarksByDoc, totalProgress } =
    await gatherLibrary();
  if (!docs.length) {
    toast('Ta bibliothèque est vide : rien à sauvegarder pour l\'instant.', 5000);
    return;
  }
  const sizes = await documentStoredSizes(docs).catch(() => new Map());
  app.completeExport = {
    docs, statesByDoc, bookmarksByDoc, totalProgress, sizes,
    cancel: null, creating: false,
  };
  const list = $('backup-export-list');
  list.innerHTML = '';
  docs.forEach((doc, index) => {
    const states = statesByDoc.get(doc.id) || [];
    const read = states.filter((s) => s.state === 'read').length;
    const bookmarks = (bookmarksByDoc.get(doc.id) || []).length;
    const item = document.createElement('div');
    item.className = 'backup-select-item';
    item.innerHTML = `<label class="backup-check">
        <input type="checkbox" data-export-index="${index}" checked
               aria-label="Inclure ${escapeHtml(doc.title)} dans la sauvegarde complète">
        <span><span class="backup-doc-title">${escapeHtml(doc.title)}</span>
        <span class="backup-doc-meta">${FORMAT_LABELS[docFormat(doc)] || 'Document'} · ${plural(doc.numPages, 'page')} · ${plural(read, 'page')} lue${read > 1 ? 's' : ''} · ${plural(bookmarks, 'signet')}</span>
        <span class="backup-doc-meta">Poids du document : environ ${formatBytes(sizes.get(doc.id) || 0)}</span></span>
      </label>`;
    item.querySelector('input').addEventListener('change', updateCompleteExportTotal);
    list.appendChild(item);
  });
  $('backup-export-progress-wrap').hidden = true;
  $('btn-backup-export-create').hidden = false;
  $('btn-backup-export-create').disabled = false;
  $('btn-backup-export-cancel').hidden = true;
  $('btn-backup-export-close').hidden = false;
  updateCompleteExportTotal();
  const dialog = $('dialog-backup-export');
  dialog.returnValue = '';
  dialog.showModal();
}

function selectedExportIndexes() {
  return [...document.querySelectorAll('#backup-export-list input[type="checkbox"]:checked')]
    .map((input) => Number(input.dataset.exportIndex));
}

function updateCompleteExportTotal() {
  const state = app.completeExport;
  if (!state) return;
  const indexes = selectedExportIndexes();
  const total = indexes.reduce(
    (sum, i) => sum + (state.sizes.get(state.docs[i].id) || 0), 0);
  $('backup-export-total').textContent = indexes.length
    ? `${plural(indexes.length, 'document')} choisi${indexes.length > 1 ? 's' : ''} · Poids de la sauvegarde : environ ${formatBytes(total)}`
    : 'Aucun document choisi : coche au moins un document.';
  $('btn-backup-export-create').disabled = !indexes.length || state.creating;
}

async function createCompleteBackup() {
  const state = app.completeExport;
  if (!state || state.creating) return;
  const indexes = selectedExportIndexes();
  if (!indexes.length) return;
  state.creating = true;
  state.cancel = { cancelled: false };
  const cancel = state.cancel;
  $('btn-backup-export-create').hidden = true;
  $('btn-backup-export-close').hidden = true;
  $('btn-backup-export-cancel').hidden = false;
  document.querySelectorAll('#backup-export-list input')
    .forEach((input) => { input.disabled = true; });
  const wrap = $('backup-export-progress-wrap');
  const bar = $('backup-export-progress');
  const fill = $('backup-export-progress-fill');
  const label = $('backup-export-progress-label');
  wrap.hidden = false;
  const setProgress = (ratio, text) => {
    const pct = Math.round(Math.min(1, Math.max(0, ratio)) * 100);
    bar.setAttribute('aria-valuenow', String(pct));
    fill.style.width = `${pct}%`;
    label.textContent = text;
  };
  setProgress(0, 'Préparation de la sauvegarde complète…');
  try {
    const entries = [];
    const manifestDocs = [];
    for (let n = 0; n < indexes.length; n += 1) {
      if (cancel.cancelled) throw new Error('__cancelled__');
      const doc = state.docs[indexes[n]];
      const format = docFormat(doc);
      setProgress(0, `Préparation de la sauvegarde : ${doc.title}…`);
      await ensureDocSha(doc);
      const dir = `documents/doc-${n + 1}`;
      const files = [];
      if (format !== 'images') {
        if (!doc.blob) {
          throw new Error(`« ${doc.title} » est illisible sur cet appareil : sauvegarde annulée.`);
        }
        const path = `${dir}/source.${SOURCE_EXTENSIONS[format] || 'bin'}`;
        files.push({
          path, role: 'source', size: doc.blob.size,
          sha256: doc.sha256 || await sha256OfBlob(doc.blob),
        });
        entries.push({ name: path, blob: doc.blob, label: doc.title });
      }
      if (format !== 'pdf') {
        const pages = (await dbGetDerivedPages(doc.id))
          .sort((a, b) => a.page - b.page)
          .map((page) => ({
            page: page.page, html: page.html || '', text: page.text || '',
            ...(page.assetId ? { assetId: page.assetId } : {}),
          }));
        const pagesBlob = new Blob(
          [JSON.stringify({ pages })], { type: 'application/json' });
        const pagesPath = `${dir}/pages.json`;
        files.push({
          path: pagesPath, role: 'derived-pages', size: pagesBlob.size,
          sha256: await sha256OfBlob(pagesBlob),
        });
        entries.push({
          name: pagesPath, blob: pagesBlob, compress: true, label: doc.title,
        });
        const assets = (await dbGetDerivedAssets(doc.id))
          .sort((a, b) => String(a.assetId).localeCompare(String(b.assetId),
            'fr', { numeric: true }));
        for (let k = 0; k < assets.length; k += 1) {
          if (cancel.cancelled) throw new Error('__cancelled__');
          const asset = assets[k];
          const ext = ASSET_EXTENSIONS[asset.mime] || 'bin';
          const path = `${dir}/asset-${k + 1}.${ext}`;
          files.push({
            path, role: 'asset', assetId: asset.assetId,
            mime: asset.mime || 'application/octet-stream',
            name: asset.name || null, size: asset.blob.size,
            sha256: await sha256OfBlob(asset.blob),
          });
          entries.push({ name: path, blob: asset.blob, label: doc.title });
        }
      }
      manifestDocs.push({
        title: doc.title,
        fileName: doc.fileName || null,
        format,
        paginationVersion: doc.paginationVersion || null,
        numPages: doc.numPages,
        size: doc.size || 0,
        addedAt: doc.addedAt || null,
        lastOpenedAt: doc.lastOpenedAt || null,
        lastPage: doc.lastPage || 1,
        sha256: doc.sha256 || null,
        outline: Array.isArray(doc.outline) ? doc.outline : [],
        states: (state.statesByDoc.get(doc.id) || [])
          .sort((a, b) => a.page - b.page),
        bookmarks: (state.bookmarksByDoc.get(doc.id) || [])
          .sort((a, b) => a.page - b.page),
        files,
      });
    }
    const manifest = {
      app: 'lecture-page-par-page',
      type: 'complete-backup',
      version: COMPLETE_BACKUP_VERSION,
      appVersion: APP_VERSION,
      exportedAt: new Date().toISOString(),
      documents: manifestDocs,
    };
    const manifestBlob = new Blob([JSON.stringify(manifest, null, 2)],
      { type: 'application/json' });
    entries.push({
      name: 'manifest.json', blob: manifestBlob, compress: true,
      label: 'manifeste de la sauvegarde',
    });
    const zip = await buildZip(entries, {
      cancel,
      onProgress: (ratio, entryLabel) => setProgress(ratio,
        `Préparation de la sauvegarde : ${entryLabel}… ${Math.round(ratio * 100)} %`),
    });
    if (cancel.cancelled) throw new Error('__cancelled__');
    const url = URL.createObjectURL(zip);
    const link = document.createElement('a');
    const date = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `lecture-page-par-page-sauvegarde-complete-${date}.zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    const allIncluded = indexes.length === state.docs.length;
    try {
      localStorage.setItem(LAST_COMPLETE_BACKUP_KEY, String(Date.now()));
      if (allIncluded) {
        // Tous les documents inclus : le rappel d'avancement est
        // réarmé, comme après une sauvegarde de la progression.
        localStorage.setItem(LAST_COMPLETE_ALL_KEY, String(Date.now()));
        localStorage.setItem(LAST_BACKUP_PROGRESS_KEY,
          String(state.totalProgress));
      }
    } catch { /* stockage refusé */ }
    $('dialog-backup-export').close();
    await renderLibrary();
    toast(allIncluded
      ? `Sauvegarde complète exportée (${formatBytes(zip.size)}). Garde-la en lieu sûr !`
      : `Sauvegarde complète partielle exportée (${formatBytes(zip.size)}). Garde-la en lieu sûr !`,
    7000);
  } catch (err) {
    $('dialog-backup-export').close();
    if (err && err.message === '__cancelled__') {
      toast('Création annulée : aucun fichier de sauvegarde créé.', 5000);
    } else {
      console.error(err);
      toast(err && err.message
        ? err.message
        : 'La création de la sauvegarde complète a échoué. Réessaie.', 7000);
    }
  } finally {
    state.creating = false;
    state.cancel = null;
  }
}

/* ---------- Import complet : validation puis restauration ---------- */

async function parseCompleteBackup(file) {
  const entries = await readZipDirectory(file);
  const byPath = new Map(entries.map((e) => [e.name, e]));
  const manifestEntry = byPath.get('manifest.json');
  if (!manifestEntry) {
    throw new CompleteBackupError(
      'ce ZIP ne contient pas de manifeste : ce n\'est pas une sauvegarde complète de Lecture page par page');
  }
  if (manifestEntry.size > ZIP_MAX_MANIFEST_BYTES) {
    throw new CompleteBackupError('manifeste de sauvegarde trop gros');
  }
  let manifest;
  try {
    manifest = JSON.parse(await (await extractZipEntry(file, manifestEntry)).text());
  } catch (err) {
    if (err instanceof CompleteBackupError) throw err;
    throw new CompleteBackupError('manifeste de sauvegarde illisible');
  }
  if (!manifest || manifest.app !== 'lecture-page-par-page'
      || manifest.type !== 'complete-backup'
      || !Array.isArray(manifest.documents)) {
    throw new CompleteBackupError(
      'ce fichier n\'est pas une sauvegarde complète de Lecture page par page');
  }
  if (Number.isInteger(manifest.version)
      && manifest.version > COMPLETE_BACKUP_VERSION) {
    throw new CompleteBackupError(
      'cette sauvegarde vient d\'une version plus récente de l\'application. Mets l\'application à jour puis réessaie');
  }
  if (!manifest.documents.length || manifest.documents.length > 2000) {
    throw new CompleteBackupError('sauvegarde complète sans document exploitable');
  }
  // Structure de chaque document et de ses fichiers, avant tout
  // affichage : chemins présents, tailles confrontées au ZIP.
  for (const saved of manifest.documents) {
    if (!saved || typeof saved.title !== 'string' || !saved.title.trim()
        || !FORMAT_LABELS[saved.format]
        || !Number.isInteger(saved.numPages) || saved.numPages < 1
        || saved.numPages > (saved.format === 'pdf' ? 100000 : MAX_DERIVED_PAGES)
        || !Array.isArray(saved.files) || !saved.files.length
        || saved.files.length > 2000) {
      throw new CompleteBackupError('manifeste de sauvegarde incohérent');
    }
    if (!validStatesAndBookmarks(saved, saved.numPages)) {
      throw new CompleteBackupError(
        `progression incohérente pour « ${saved.title.slice(0, 60)} »`);
    }
    for (const f of saved.files) {
      const entry = f && byPath.get(f.path);
      if (!entry || !['source', 'derived-pages', 'asset'].includes(f.role)
          || f.size !== entry.size
          || (f.sha256 !== null && f.sha256 !== undefined
            && !SHA256_RE.test(f.sha256))) {
        throw new CompleteBackupError(
          `fichiers incohérents pour « ${saved.title.slice(0, 60)} »`);
      }
    }
    const roles = saved.files.map((f) => f.role);
    if (saved.format === 'images') {
      if (roles.includes('source') || !roles.includes('derived-pages')
          || !roles.includes('asset')) {
        throw new CompleteBackupError(
          `fichiers incohérents pour « ${saved.title.slice(0, 60)} »`);
      }
    } else if (roles.filter((r) => r === 'source').length !== 1
        || (saved.format !== 'pdf' && !roles.includes('derived-pages'))) {
      throw new CompleteBackupError(
        `fichiers incohérents pour « ${saved.title.slice(0, 60)} »`);
    }
  }
  return { manifest, byPath };
}

async function openCompleteRestore(file, parsed) {
  const { docs, statesByDoc, bookmarksByDoc } = await gatherLibrary();
  for (const doc of docs) await ensureDocSha(doc);
  const items = parsed.manifest.documents.map((saved) => {
    const savedSha = (typeof saved.sha256 === 'string'
      && SHA256_RE.test(saved.sha256)) ? saved.sha256 : null;
    const existing = savedSha
      ? docs.find((doc) => doc.sha256 === savedSha) || null
      : null;
    const compatible = existing
      && docFormat(existing) === saved.format
      && existing.numPages === saved.numPages
      && (saved.paginationVersion === null
        || saved.paginationVersion === undefined
        || (existing.paginationVersion || null) === saved.paginationVersion);
    const valid = validStatesAndBookmarks(saved, saved.numPages);
    return {
      saved, existing, compatible: Boolean(compatible),
      savedRead: valid.states.filter((s) => s.state === 'read').length,
      savedBookmarks: valid.bookmarks.length,
      currentRead: existing
        ? (statesByDoc.get(existing.id) || [])
          .filter((s) => s.state === 'read').length : 0,
      currentBookmarks: existing
        ? (bookmarksByDoc.get(existing.id) || []).length : 0,
      weight: saved.files.reduce((sum, f) => sum + f.size, 0),
    };
  });
  app.completeRestore = {
    file, parsed, items, cancel: null, restoring: false,
  };
  const exported = parsed.manifest.exportedAt
    ? new Date(parsed.manifest.exportedAt) : null;
  $('backup-restore-intro').textContent =
    `Sauvegarde complète de ${plural(items.length, 'document')}`
    + (exported && !Number.isNaN(exported.getTime())
      ? `, créée le ${exported.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`
      : '')
    + '. Coche les documents à restaurer. Pour un document déjà dans '
    + 'ta bibliothèque, ta progression actuelle est gardée par défaut : '
    + 'rien n\'est écrasé sans ton choix.';
  const list = $('backup-restore-list');
  list.innerHTML = '';
  items.forEach((item, index) => {
    const el = document.createElement('div');
    el.className = 'backup-select-item';
    const status = !item.existing
      ? 'Nouveau dans ta bibliothèque'
      : item.compatible
        ? `Déjà dans ta bibliothèque : ${plural(item.currentRead, 'page')} lue${item.currentRead > 1 ? 's' : ''} ici, ${plural(item.currentBookmarks, 'signet')}`
        : 'Déjà présent mais édition incompatible (format, pagination ou pages différents) : il ne sera pas touché';
    el.innerHTML = `<label class="backup-check">
        <input type="checkbox" data-restore-index="${index}" checked
               ${item.existing && !item.compatible ? 'disabled' : ''}
               aria-label="Restaurer ${escapeHtml(item.saved.title)}">
        <span><span class="backup-doc-title">${escapeHtml(item.saved.title)}</span>
        <span class="backup-doc-meta">${FORMAT_LABELS[item.saved.format]} · ${plural(item.saved.numPages, 'page')} · ${plural(item.savedRead, 'page')} lue${item.savedRead > 1 ? 's' : ''} dans la sauvegarde · ${plural(item.savedBookmarks, 'signet')}</span>
        <span class="backup-doc-meta">Poids du document : environ ${formatBytes(item.weight)}</span>
        <span class="backup-doc-meta">${escapeHtml(status)}</span></span>
      </label>`
      + (item.existing && item.compatible ? `<div class="backup-choice"
          role="radiogroup" aria-label="Progression pour ${escapeHtml(item.saved.title)}">
          <label><input type="radio" name="restore-choice-${index}" value="keep" checked>
            Garder ma progression actuelle</label>
          <label><input type="radio" name="restore-choice-${index}" value="replace">
            Remplacer par celle de la sauvegarde</label>
        </div>` : '');
    list.appendChild(el);
  });
  $('backup-restore-progress-wrap').hidden = true;
  $('btn-backup-restore-start').hidden = false;
  $('btn-backup-restore-cancel').hidden = true;
  $('btn-backup-restore-close').hidden = false;
  const dialog = $('dialog-backup-restore');
  dialog.returnValue = '';
  dialog.showModal();
}

// Prépare et valide ENTIÈREMENT un document nouveau avant toute
// écriture : extraction, CRC, empreintes, signatures, pages
// dérivées ré-assainies. Échec = document refusé, rien d'écrit.
async function prepareRestoredDocument(file, byPath, saved, cancel) {
  const valid = validStatesAndBookmarks(saved, saved.numPages);
  if (!valid) throw new CompleteBackupError('progression incohérente');
  const extracted = new Map();
  for (const f of saved.files) {
    if (cancel && cancel.cancelled) throw new Error('__cancelled__');
    const blob = await extractZipEntry(file, byPath.get(f.path), { cancel });
    if (f.sha256) {
      const sha = await sha256OfBlob(blob);
      if (sha !== f.sha256) {
        throw new CompleteBackupError(
          `empreinte incohérente pour un fichier de « ${saved.title} » (sauvegarde corrompue ou modifiée)`);
      }
    }
    extracted.set(f.path, blob);
  }
  const sourceFile = saved.files.find((f) => f.role === 'source');
  let sourceBlob = null;
  if (sourceFile) {
    const raw = extracted.get(sourceFile.path);
    sourceBlob = new Blob([raw],
      { type: SOURCE_MIME[saved.format] || 'application/octet-stream' });
    const signature = await fileSignature(
      new File([raw], 'source')).catch(() => 'unknown');
    if (saved.format === 'pdf' && signature !== 'pdf') {
      throw new CompleteBackupError(`« ${saved.title} » n'est pas un vrai PDF`);
    }
    if (saved.format === 'docx' && signature !== 'zip') {
      throw new CompleteBackupError(`« ${saved.title} » n'est pas un vrai document Word`);
    }
    if ((saved.format === 'txt' || saved.format === 'md')
        && ['pdf', 'zip', 'ole', 'jpeg', 'png', 'webp', 'gif', 'bmp']
          .includes(signature)) {
      throw new CompleteBackupError(`« ${saved.title} » n'est pas du texte`);
    }
    if (saved.sha256 && SHA256_RE.test(saved.sha256)) {
      const sha = await sha256OfBlob(raw);
      if (sha && sha !== saved.sha256) {
        throw new CompleteBackupError(
          `empreinte du document incohérente pour « ${saved.title} »`);
      }
    }
  }
  const assets = [];
  const assetIds = new Set();
  for (const f of saved.files.filter((x) => x.role === 'asset')) {
    if (typeof f.assetId !== 'string' || !f.assetId || f.assetId.length > 80
        || assetIds.has(f.assetId) || !ASSET_EXTENSIONS[f.mime]) {
      throw new CompleteBackupError(
        `images incohérentes pour « ${saved.title} »`);
    }
    assetIds.add(f.assetId);
    const raw = extracted.get(f.path);
    const signature = await fileSignature(new File([raw], 'asset'))
      .catch(() => 'unknown');
    const expected = { 'image/jpeg': 'jpeg', 'image/png': 'png',
      'image/webp': 'webp', 'image/gif': 'gif', 'image/bmp': 'bmp' }[f.mime];
    if (signature !== expected) {
      throw new CompleteBackupError(
        `une image de « ${saved.title} » est corrompue ou d'un autre format`);
    }
    assets.push({
      assetId: f.assetId,
      blob: new Blob([raw], { type: f.mime }),
      mime: f.mime,
      name: typeof f.name === 'string' ? f.name.slice(0, 200) : null,
    });
  }
  let pages = [];
  const pagesFile = saved.files.find((f) => f.role === 'derived-pages');
  if (pagesFile) {
    let parsedPages;
    try {
      parsedPages = JSON.parse(await extracted.get(pagesFile.path).text());
    } catch {
      throw new CompleteBackupError(
        `pages de lecture illisibles pour « ${saved.title} »`);
    }
    const rawPages = parsedPages && parsedPages.pages;
    if (!Array.isArray(rawPages) || rawPages.length !== saved.numPages) {
      throw new CompleteBackupError(
        `pages de lecture incohérentes pour « ${saved.title} »`);
    }
    let totalChars = 0;
    const seenPages = new Set();
    for (const page of rawPages) {
      if (!page || !Number.isInteger(page.page) || page.page < 1
          || page.page > saved.numPages || seenPages.has(page.page)
          || typeof page.html !== 'string' || typeof page.text !== 'string'
          || (page.assetId !== undefined && !assetIds.has(page.assetId))) {
        throw new CompleteBackupError(
          `pages de lecture incohérentes pour « ${saved.title} »`);
      }
      seenPages.add(page.page);
      totalChars += page.html.length + page.text.length;
      if (totalChars > MAX_DERIVED_CHARS) {
        throw new CompleteBackupError(
          `pages de lecture trop grosses pour « ${saved.title} »`);
      }
    }
    // Ré-assainissement systématique : une sauvegarde modifiée à
    // la main ne doit jamais injecter de script dans le lecteur.
    pages = [];
    for (const page of [...rawPages].sort((a, b) => a.page - b.page)) {
      pages.push({
        page: page.page,
        html: page.html ? await sanitizeHtml(page.html) : '',
        text: page.text,
        ...(page.assetId ? { assetId: page.assetId } : {}),
      });
    }
    if (saved.format === 'images') {
      // Empreinte d'ensemble vérifiée comme à l'import d'images.
      const byAssetId = new Map(assets.map((a) => [a.assetId, a]));
      const hashes = [];
      for (const page of pages) {
        const asset = byAssetId.get(page.assetId);
        if (!asset) {
          throw new CompleteBackupError(
            `page image manquante pour « ${saved.title} »`);
        }
        hashes.push(await sha256OfBlob(asset.blob));
      }
      if (saved.sha256 && SHA256_RE.test(saved.sha256)
          && hashes.every(Boolean)) {
        const ensemble = await sha256Hex(
          new TextEncoder().encode(hashes.join('\n')).buffer)
          .catch(() => null);
        if (ensemble && ensemble !== saved.sha256) {
          throw new CompleteBackupError(
            `empreinte d'ensemble incohérente pour « ${saved.title} »`);
        }
      }
    }
  }
  const now = Date.now();
  const doc = {
    id: newDocId(),
    title: saved.title.trim().slice(0, 120),
    fileName: typeof saved.fileName === 'string'
      ? saved.fileName.slice(0, 200) : null,
    format: saved.format,
    ...(saved.format !== 'pdf'
      ? { paginationVersion: Number.isInteger(saved.paginationVersion)
        ? saved.paginationVersion : PAGINATION_VERSION } : {}),
    outline: validOutline(saved.outline, saved.numPages),
    size: sourceBlob ? sourceBlob.size
      : assets.reduce((sum, a) => sum + a.blob.size, 0),
    numPages: saved.numPages,
    blob: sourceBlob,
    addedAt: Number.isFinite(saved.addedAt) ? saved.addedAt : now,
    sha256: (typeof saved.sha256 === 'string' && SHA256_RE.test(saved.sha256))
      ? saved.sha256 : null,
    lastPage: Number.isInteger(saved.lastPage)
      ? Math.min(Math.max(1, saved.lastPage), saved.numPages) : 1,
    lastOpenedAt: Number.isFinite(saved.lastOpenedAt)
      ? saved.lastOpenedAt : now,
  };
  return { doc, pages, assets, states: valid.states, bookmarks: valid.bookmarks };
}

// Écriture atomique d'un document restauré : document, pages
// dérivées, assets, progression, signets et métadonnées dans
// UNE transaction. Échec = ce document inchangé/absent.
async function dbRestoreDocumentBundle(prepared) {
  const { doc, pages, assets, states, bookmarks } = prepared;
  await idbTx(
    ['documents', 'derivedPages', 'derivedAssets', 'pageStates',
      'bookmarks', 'docMeta'],
    'readwrite', (tx) => {
      tx.objectStore('documents').put(doc);
      const pagesStore = tx.objectStore('derivedPages');
      for (const page of pages) pagesStore.put({ docId: doc.id, ...page });
      const assetsStore = tx.objectStore('derivedAssets');
      for (const asset of assets) assetsStore.put({ docId: doc.id, ...asset });
      const statesStore = tx.objectStore('pageStates');
      for (const st of states) {
        statesStore.put({ docId: doc.id, page: st.page, state: st.state });
      }
      const bookmarksStore = tx.objectStore('bookmarks');
      for (const bm of bookmarks) {
        bookmarksStore.put({ docId: doc.id, page: bm.page, name: bm.name });
      }
      tx.objectStore('docMeta').put({
        docId: doc.id, title: doc.title, lastPage: doc.lastPage,
        lastOpenedAt: doc.lastOpenedAt, sha256: doc.sha256,
      });
    });
}

async function runCompleteRestore() {
  const state = app.completeRestore;
  if (!state || state.restoring) return;
  const chosen = [...document.querySelectorAll(
    '#backup-restore-list input[type="checkbox"]:checked:not(:disabled)')]
    .map((input) => Number(input.dataset.restoreIndex));
  if (!chosen.length) {
    toast('Aucun document choisi : coche au moins un document à restaurer.', 5000);
    return;
  }
  state.restoring = true;
  state.cancel = { cancelled: false };
  const cancel = state.cancel;
  $('btn-backup-restore-start').hidden = true;
  $('btn-backup-restore-close').hidden = true;
  $('btn-backup-restore-cancel').hidden = false;
  document.querySelectorAll('#backup-restore-list input')
    .forEach((input) => { input.disabled = true; });
  const wrap = $('backup-restore-progress-wrap');
  const bar = $('backup-restore-progress');
  const fill = $('backup-restore-progress-fill');
  const label = $('backup-restore-progress-label');
  wrap.hidden = false;
  const setProgress = (ratio, text) => {
    const pct = Math.round(Math.min(1, Math.max(0, ratio)) * 100);
    bar.setAttribute('aria-valuenow', String(pct));
    fill.style.width = `${pct}%`;
    label.textContent = text;
  };
  const summary = { added: [], replaced: [], kept: [], refused: [],
    failed: [], skipped: [], cancelled: false };
  try {
    // 1) Valider et préparer TOUS les documents choisis avant la
    //    première écriture.
    const prepared = new Map();
    for (let n = 0; n < chosen.length; n += 1) {
      const item = state.items[chosen[n]];
      if (cancel.cancelled) { summary.cancelled = true; break; }
      setProgress(n / chosen.length,
        `Vérification de la sauvegarde : ${item.saved.title}…`);
      if (item.existing) {
        const choice = document.querySelector(
          `input[name="restore-choice-${chosen[n]}"]:checked`);
        if (!choice || choice.value === 'keep') {
          summary.kept.push(item.saved.title);
          continue;
        }
        prepared.set(chosen[n], { kind: 'replace', item });
        continue;
      }
      try {
        const bundle = await prepareRestoredDocument(
          state.file, state.parsed.byPath, item.saved, cancel);
        prepared.set(chosen[n], { kind: 'new', item, bundle });
      } catch (err) {
        if (err && err.message === '__cancelled__') {
          summary.cancelled = true;
          break;
        }
        summary.refused.push({
          title: item.saved.title,
          reason: err instanceof CompleteBackupError
            ? err.message : 'document illisible dans la sauvegarde',
        });
      }
    }
    // 2) Espace nécessaire pour les nouveaux documents, annoncé
    //    honnêtement avant de commencer à écrire.
    const newBytes = [...prepared.values()]
      .filter((p) => p.kind === 'new')
      .reduce((sum, p) => sum + p.item.weight, 0);
    if (!summary.cancelled && newBytes > 0
        && navigator.storage && navigator.storage.estimate) {
      const estimate = await navigator.storage.estimate().catch(() => null);
      if (estimate && Number.isFinite(estimate.quota)
          && Number.isFinite(estimate.usage)
          && newBytes > (estimate.quota - estimate.usage) * 0.95) {
        throw new CompleteBackupError(
          `pas assez de place sur cet appareil pour restaurer ces documents `
          + `(environ ${formatBytes(newBytes)} nécessaires). `
          + 'Libère de l\'espace puis réimporte la sauvegarde : '
          + 'rien n\'a été commencé.');
      }
    }
    // 3) Écritures, atomiques par document.
    const toWrite = [...prepared.entries()];
    for (let n = 0; n < toWrite.length; n += 1) {
      const [, plan] = toWrite[n];
      if (cancel.cancelled) { summary.cancelled = true; break; }
      setProgress((n + 1) / Math.max(1, toWrite.length),
        `Restauration : ${plan.item.saved.title}…`);
      try {
        if (plan.kind === 'new') {
          await dbRestoreDocumentBundle(plan.bundle);
          summary.added.push({
            title: plan.bundle.doc.title,
            count: plan.bundle.states.length,
            bookmarks: plan.bundle.bookmarks.length,
          });
        } else {
          const valid = validStatesAndBookmarks(
            plan.item.saved, plan.item.saved.numPages);
          const updatedDoc = { ...plan.item.existing };
          if (Number.isInteger(plan.item.saved.lastPage)) {
            updatedDoc.lastPage = Math.min(
              Math.max(1, plan.item.saved.lastPage),
              plan.item.existing.numPages);
          }
          await dbReplaceDocProgress(updatedDoc, valid.states, valid.bookmarks);
          await dbPutDocMeta(plan.item.existing.id,
            { title: plan.item.saved.title.trim().slice(0, 120) })
            .catch(() => {});
          if (app.doc && app.doc.id === plan.item.existing.id) {
            app.session = null; updateSessionUi(); stopRevision();
            app.doc.title = plan.item.saved.title;
            app.doc.lastPage = updatedDoc.lastPage;
            app.states = new Map(valid.states.map((st) => [st.page, st.state]));
            app.bookmarks = new Map(
              valid.bookmarks.map((bm) => [bm.page, bm.name]));
            updateReaderUi();
          }
          summary.replaced.push({
            title: plan.item.saved.title,
            count: valid.states.length,
            bookmarks: valid.bookmarks.length,
          });
        }
      } catch (err) {
        console.error(err);
        summary.failed.push({ title: plan.item.saved.title });
      }
    }
    if (summary.cancelled) {
      const doneTitles = new Set([
        ...summary.added.map((x) => x.title),
        ...summary.replaced.map((x) => x.title),
        ...summary.kept, ...summary.refused.map((x) => x.title),
        ...summary.failed.map((x) => x.title),
      ]);
      for (const index of chosen) {
        const title = state.items[index].saved.title;
        if (!doneTitles.has(title)) summary.skipped.push(title);
      }
    }
  } catch (err) {
    $('dialog-backup-restore').close();
    if (err instanceof CompleteBackupError) {
      showBackupResult('Restauration de la sauvegarde complète',
        `<p>⚠️ ${escapeHtml(err.message)}</p>`);
    } else {
      console.error(err);
      toast('La restauration a échoué. Ta bibliothèque est intacte.', 7000);
    }
    state.restoring = false;
    state.cancel = null;
    await renderLibrary();
    return;
  }
  state.restoring = false;
  state.cancel = null;
  $('dialog-backup-restore').close();
  app.storageSizes = null; // les poids par document ont changé
  await renderLibrary();
  const lines = [];
  const docLine = (r) => `<li><strong>${escapeHtml(r.title)}</strong> — `
    + `${plural(r.count, 'page')} marquée${r.count > 1 ? 's' : ''}, `
    + `${plural(r.bookmarks, 'signet')}</li>`;
  if (summary.added.length) {
    lines.push('<p>✅ Documents restaurés avec leur progression :</p><ul>'
      + summary.added.map(docLine).join('') + '</ul>');
  }
  if (summary.replaced.length) {
    lines.push('<p>✅ Progression remplacée par celle de la sauvegarde pour :</p><ul>'
      + summary.replaced.map(docLine).join('') + '</ul>');
  }
  if (summary.kept.length) {
    lines.push('<p>📚 Déjà dans ta bibliothèque, progression actuelle gardée :</p><ul>'
      + summary.kept.map((t) => `<li><strong>${escapeHtml(t)}</strong></li>`).join('')
      + '</ul>');
  }
  if (summary.refused.length) {
    lines.push('<p>⚠️ Documents refusés (sauvegarde corrompue ou modifiée), '
      + 'rien n\'a été écrit pour eux :</p><ul>'
      + summary.refused.map((r) => `<li><strong>${escapeHtml(r.title)}</strong> — ${escapeHtml(r.reason)}</li>`).join('')
      + '</ul>');
  }
  if (summary.failed.length) {
    lines.push('<p>⚠️ Restauration échouée (stockage peut-être plein), '
      + 'ces documents sont inchangés. Libère de l\'espace puis réessaie :</p><ul>'
      + summary.failed.map((f) => `<li><strong>${escapeHtml(f.title)}</strong></li>`).join('')
      + '</ul>');
  }
  if (summary.cancelled) {
    lines.push('<p>⏹ Restauration annulée.'
      + (summary.skipped.length
        ? ' Documents non restaurés :</p><ul>'
          + summary.skipped.map((t) => `<li><strong>${escapeHtml(t)}</strong></li>`).join('')
          + '</ul>'
        : '</p>'));
  }
  if (!lines.length) lines.push('<p>Aucun document restauré.</p>');
  showBackupResult('Restauration de la sauvegarde complète', lines.join(''));
}

async function importCompleteBackup(file) {
  if (file.size > ZIP_MAX_TOTAL_BYTES) {
    toast('Ce fichier est trop gros pour être une sauvegarde complète (maximum 1 Go).', 7000);
    return;
  }
  let parsed;
  try {
    parsed = await parseCompleteBackup(file);
  } catch (err) {
    if (err instanceof CompleteBackupError) {
      toast(`Sauvegarde complète invalide : ${err.message}.`, 9000);
      return;
    }
    throw err;
  }
  await openCompleteRestore(file, parsed);
}

function showBackupResult(title, html) {
  $('backup-result-title').textContent = title;
  $('backup-result-text').innerHTML = html;
  const dialog = $('dialog-backup');
  dialog.returnValue = '';
  dialog.showModal();
}

async function importBackup(file) {
  // Distinction par signature, pas par extension : ZIP = sauvegarde
  // complète, sinon JSON = sauvegarde de la progression (v1 à v4).
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer()
    .catch(() => new ArrayBuffer(0)));
  const isZip = head[0] === 0x50 && head[1] === 0x4B
    && ((head[2] === 0x03 && head[3] === 0x04)
      || (head[2] === 0x05 && head[3] === 0x06));
  if (isZip) {
    await importCompleteBackup(file);
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    toast('Ce fichier est trop gros pour être une sauvegarde (maximum 10 Mo).', 6000);
    return;
  }
  let backup;
  try {
    backup = JSON.parse(await file.text());
  } catch {
    toast('Ce fichier n\'est pas une sauvegarde valide (JSON illisible).', 6000);
    return;
  }
  if (!backup || backup.app !== 'lecture-page-par-page'
      || !Array.isArray(backup.documents)) {
    toast('Ce fichier n\'est pas une sauvegarde de Lecture page par page.', 6000);
    return;
  }
  if (backup.type !== undefined && backup.type !== 'progress-backup') {
    toast('Ce fichier n\'est pas une sauvegarde de progression.', 6000);
    return;
  }
  if (Number.isInteger(backup.version) && backup.version > 4) {
    toast('Cette sauvegarde vient d\'une version plus récente de l\'application. Mets l\'application à jour puis réessaie.', 7000);
    return;
  }
  if (backup.documents.length > 2000) {
    toast('Cette sauvegarde contient trop de documents pour être importée.', 6000);
    return;
  }

  const docs = mergeDocMeta(await dbGetAllDocs(),
    await dbGetAllDocMeta().catch(() => []));
  // Empreintes des documents présents (anciens inclus) pour un
  // rapprochement exact quand la sauvegarde en contient une.
  for (const doc of docs) await ensureDocSha(doc);
  const used = new Set();
  const restored = [];
  const missing = [];
  const ambiguous = [];
  const failed = [];

  for (const saved of backup.documents) {
    if (!saved || typeof saved.title !== 'string'
        || !Number.isInteger(saved.numPages) || saved.numPages < 1
        || saved.numPages > 100000 || !Array.isArray(saved.states)
        || saved.states.length > 100000) {
      continue;
    }
    const savedSha = (typeof saved.sha256 === 'string'
      && SHA256_RE.test(saved.sha256)) ? saved.sha256 : null;
    const savedFormat = typeof saved.format === 'string' ? saved.format : 'pdf';
    const savedPagination = Number.isInteger(saved.paginationVersion)
      ? saved.paginationVersion : null;
    const compatible = (doc) => docFormat(doc) === savedFormat
      && (savedPagination === null
        || (doc.paginationVersion || null) === savedPagination)
      && doc.numPages === saved.numPages;
    let match = null;
    if (savedSha) {
      // Empreinte présente : correspondance exacte exigée. Si aucun
      // document ne la porte, on ne devine pas par le titre — ce
      // pourrait être une autre édition du même livre.
      match = docs.find((doc) => !used.has(doc.id) && doc.sha256 === savedSha && compatible(doc));
      if (!match) {
        missing.push({ ...saved, shaMismatch: true });
        continue;
      }
    } else {
      // Ancienne sauvegarde sans empreinte : titre + pages, mais
      // seulement si un seul document correspond (sinon ambigu).
      const candidates = docs.filter((doc) => !used.has(doc.id)
        && compatible(doc)
        && normalizeTitle(doc.title) === normalizeTitle(saved.title));
      if (!candidates.length) {
        missing.push(saved);
        continue;
      }
      if (candidates.length > 1) {
        ambiguous.push(saved);
        continue;
      }
      [match] = candidates;
    }
    used.add(match.id);

    // 1) Valider et dédupliquer TOUS les états avant de toucher
    //    à quoi que ce soit (dernière occurrence gagne).
    const byPage = new Map();
    for (const st of saved.states) {
      if (st && Number.isInteger(st.page)
          && st.page >= 1 && st.page <= match.numPages
          && (st.state === 'read' || st.state === 'reread')) {
        byPage.set(st.page, st.state);
      }
    }
    const validStates = [...byPage.entries()]
      .map(([page, state]) => ({ page, state }))
      .sort((a, b) => a.page - b.page);
    // Signets : absents (ancienne sauvegarde) = préserver les actuels ;
    // présents = valider/dédupliquer avant remplacement atomique.
    let validBookmarks = null;
    if (Array.isArray(saved.bookmarks)) {
      const byBookmarkPage = new Map();
      for (const bm of saved.bookmarks) {
        if (bm && Number.isInteger(bm.page)
            && bm.page >= 1 && bm.page <= match.numPages
            && typeof bm.name === 'string' && bm.name.trim()) {
          byBookmarkPage.set(bm.page, bm.name.trim().slice(0, 80));
        }
      }
      validBookmarks = [...byBookmarkPage.entries()]
        .map(([page, name]) => ({ page, name }))
        .sort((a, b) => a.page - b.page);
    }
    const updatedDoc = { ...match };
    if (Number.isInteger(saved.lastPage)) {
      updatedDoc.lastPage = Math.min(Math.max(1, saved.lastPage), match.numPages);
    }

    // 2) Remplacement atomique en une transaction : en cas d'échec,
    //    l'ancienne progression de ce livre reste réellement intacte.
    try {
      await dbReplaceDocProgress(updatedDoc, validStates, validBookmarks);
    } catch (err) {
      console.error(err);
      failed.push({ title: match.title });
      continue;
    }
    Object.assign(match, updatedDoc);
    if (app.doc && app.doc.id === match.id) { app.session = null; updateSessionUi(); stopRevision(); }
    if (app.doc && app.doc.id === match.id) {
      app.doc.lastPage = updatedDoc.lastPage;
      app.states = new Map(validStates.map((st) => [st.page, st.state]));
      if (validBookmarks !== null) {
        app.bookmarks = new Map(validBookmarks.map((bm) => [bm.page, bm.name]));
      }
      updateReaderUi();
    }
    restored.push({
      title: match.title,
      count: validStates.length,
      bookmarks: validBookmarks === null ? null : validBookmarks.length,
    });
  }

  await renderLibrary();

  let html = '';
  if (restored.length) {
    html += '<p>✅ Progression restaurée pour :</p><ul>'
      + restored.map((r) => `<li><strong>${escapeHtml(r.title)}</strong> — ${r.count} page${r.count > 1 ? 's' : ''} marquée${r.count > 1 ? 's' : ''}`
        + (r.bookmarks === null ? '' : `, ${r.bookmarks} signet${r.bookmarks > 1 ? 's' : ''}`)
        + '</li>').join('')
      + '</ul>';
  }
  if (failed.length) {
    html += '<p>⚠️ La restauration a échoué pour ces documents '
      + '(stockage peut-être plein) — leur progression actuelle est '
      + 'restée intacte. Libère de l\'espace puis réimporte la sauvegarde :</p><ul>'
      + failed.map((f) => `<li><strong>${escapeHtml(f.title)}</strong></li>`).join('')
      + '</ul>';
  }
  if (missing.length) {
    html += '<p>📚 Ces documents de la sauvegarde ne sont pas encore dans ta bibliothèque'
      + ' (ou pas dans une édition compatible : format, pagination ou nombre de pages différents). '
      + 'Importe d\'abord le document exact, puis réimporte la sauvegarde :</p><ul>'
      + missing.map((m) => `<li><strong>${escapeHtml(m.title)}</strong> (${plural(m.numPages, 'page')})</li>`).join('')
      + '</ul>';
  }
  if (ambiguous.length) {
    html += '<p>❓ Sauvegarde ancienne sans empreinte, et plusieurs livres portent '
      + 'le même titre et le même nombre de pages : impossible de savoir lequel '
      + 'restaurer sans risquer de se tromper. Renomme temporairement les autres '
      + 'exemplaires, puis réimporte la sauvegarde :</p><ul>'
      + ambiguous.map((m) => `<li><strong>${escapeHtml(m.title)}</strong> (${m.numPages} pages)</li>`).join('')
      + '</ul>';
  }
  if (!restored.length && !missing.length && !failed.length && !ambiguous.length) {
    html = '<p>La sauvegarde ne contenait aucun document exploitable.</p>';
  }
  showBackupResult('Import de la sauvegarde', html);
}

async function shareApp() {
  const url = window.location.href.split('#')[0];
  const data = {
    title: 'Lecture page par page',
    text: 'Un gros livre, une page à la fois : PDF, Word, texte, Markdown ou pages photographiées — marque tes pages lues et reprends toujours au bon endroit. Gratuit, sans compte, hors ligne.',
    url,
  };
  if (navigator.share) {
    try {
      await navigator.share(data);
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('Lien copié : partage-le à qui tu veux !');
  } catch {
    toast(`Copie ce lien : ${url}`, 8000);
  }
}

/* ============================================================
   Installation PWA
   ============================================================ */

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  app.deferredInstall = event;
  $('btn-install').hidden = false;
  $('install-help').hidden = true;
});

window.addEventListener('appinstalled', () => {
  app.deferredInstall = null;
  $('btn-install').hidden = true;
  $('install-help').hidden = true;
  toast('Application installée. Bonne lecture !');
});

function initInstallUi() {
  const standalone = window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true;
  if (standalone) return;
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isChromeAndroid = isAndroid && /Chrome\//.test(ua) && !/EdgA|SamsungBrowser/.test(ua);
  const text = $('install-help-text');
  if (isIos) {
    text.innerHTML = 'Dans Safari, touche le bouton <strong>Partager</strong> '
      + 'puis <strong>« Sur l\'écran d\'accueil »</strong>. '
      + 'Ensuite, l\'application fonctionne même sans connexion.';
  } else if (isAndroid && !isChromeAndroid) {
    text.innerHTML = 'Pour installer l\'application, ouvre cette adresse dans '
      + '<strong>Chrome</strong>, puis menu <strong>⋮ → Installer l\'application</strong>. '
      + 'Ensuite, elle fonctionne même sans connexion.';
  } else if (!isAndroid) {
    text.innerHTML = 'Dans Chrome ou Edge, clique sur l\'icône '
      + '<strong>« Installer »</strong> dans la barre d\'adresse, ou menu '
      + '<strong>⋮ → Installer Lecture page par page</strong>. '
      + 'Sur ton téléphone, ouvre cette même adresse dans Chrome (Android) '
      + 'ou Safari (iPhone).';
  }
  let dismissed = false;
  try { dismissed = localStorage.getItem('lppp-install-help-dismissed') === '1'; } catch { /* ignore */ }
  if (!app.deferredInstall && !dismissed) {
    $('install-help').hidden = false;
  }
}

/* ============================================================
   Événements
   ============================================================ */

function bindEvents() {
  $('file-input').addEventListener('change', async (event) => {
    try {
      await importFiles(event.target.files);
    } catch (err) {
      reportUnexpected(err);
    } finally {
      event.target.value = '';
    }
  });
  $('btn-install-help-close').addEventListener('click', () => {
    $('install-help').hidden = true;
    try { localStorage.setItem('lppp-install-help-dismissed', '1'); } catch { /* ignore */ }
  });
  // Glisser-déposer : importer au lieu de quitter l'application.
  window.addEventListener('dragover', (event) => event.preventDefault());
  window.addEventListener('drop', (event) => {
    event.preventDefault();
    const files = event.dataTransfer && event.dataTransfer.files;
    if (files && files.length) importFiles(files).catch(reportUnexpected);
  });

  $('btn-export-backup').addEventListener('click', () => {
    exportBackup().catch((err) => {
      console.error(err);
      toast('L\'export a échoué. Réessaie.', 5000);
    });
  });
  $('btn-export-complete').addEventListener('click', () => {
    openCompleteExport().catch((err) => {
      console.error(err);
      toast('Impossible de préparer la sauvegarde complète. Réessaie.', 6000);
    });
  });
  $('btn-backup-export-create').addEventListener('click', () => {
    createCompleteBackup().catch(reportUnexpected);
  });
  $('btn-backup-export-cancel').addEventListener('click', () => {
    if (app.completeExport && app.completeExport.cancel) {
      app.completeExport.cancel.cancelled = true;
    }
  });
  $('btn-backup-export-close').addEventListener('click', () => {
    $('dialog-backup-export').close();
  });
  $('dialog-backup-export').addEventListener('cancel', (event) => {
    if (app.completeExport && app.completeExport.creating) {
      event.preventDefault();
      if (app.completeExport.cancel) app.completeExport.cancel.cancelled = true;
    }
  });
  $('btn-backup-restore-start').addEventListener('click', () => {
    runCompleteRestore().catch(reportUnexpected);
  });
  $('btn-backup-restore-cancel').addEventListener('click', () => {
    if (app.completeRestore && app.completeRestore.cancel) {
      app.completeRestore.cancel.cancelled = true;
    }
  });
  $('btn-backup-restore-close').addEventListener('click', () => {
    $('dialog-backup-restore').close();
  });
  $('dialog-backup-restore').addEventListener('cancel', (event) => {
    if (app.completeRestore && app.completeRestore.restoring) {
      event.preventDefault();
      if (app.completeRestore.cancel) app.completeRestore.cancel.cancelled = true;
    }
  });
  $('backup-input').addEventListener('change', async (event) => {
    const [file] = event.target.files;
    event.target.value = '';
    if (file) {
      await importBackup(file).catch((err) => {
        console.error(err);
        toast('L\'import de la sauvegarde a échoué. Réessaie, ou vérifie le fichier.', 6000);
      });
    }
  });
  $('btn-share').addEventListener('click', shareApp);

  $('btn-install').addEventListener('click', async () => {
    if (!app.deferredInstall) return;
    app.deferredInstall.prompt();
    await app.deferredInstall.userChoice.catch(() => {});
    app.deferredInstall = null;
    $('btn-install').hidden = true;
  });

  $('btn-back-library').addEventListener('click', async () => {
    await exitFullscreen();
    app.session = null;
    updateSessionUi();
    stopRevision();
    await renderLibrary();
    showView('library');
  });

  $('btn-open-map').addEventListener('click', () => {
    renderMap();
    showView('map');
  });
  $('btn-map-back').addEventListener('click', async () => {
    showView('reader');
    await renderCurrentPage();
  });
  $('btn-map-resume').addEventListener('click', async () => {
    const resume = firstUnreadPage(app.doc.numPages, app.states);
    if (resume) {
      showView('reader');
      await goToPage(resume);
    } else {
      restartDocument(app.doc, async () => {
        renderMap();
        showView('reader');
        app.lastRendered = null; // forcer le rendu même si déjà page 1
        await goToPage(1);
      });
    }
  });

  document.querySelectorAll('[data-session]').forEach((chip) => {
    chip.addEventListener('click', () => startSession(Number(chip.dataset.session)).catch(reportUnexpected));
  });
  $('btn-session-cancel').addEventListener('click', () => {
    app.session = null;
    updateSessionUi();
    toast('Session arrêtée. Ta progression est gardée.');
  });

  $('btn-prev').addEventListener('click', () => goToPage(app.currentPage - 1).catch(reportUnexpected));
  $('btn-next').addEventListener('click', () => goToPage(app.currentPage + 1).catch(reportUnexpected));
  $('fs-prev').addEventListener('click', () => { goToPage(app.currentPage - 1); showFsControls(); });
  $('fs-next').addEventListener('click', () => { goToPage(app.currentPage + 1); showFsControls(); });

  $('goto-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const page = Math.round(Number($('goto-input').value));
    if (page >= 1 && app.doc) goToPage(Math.min(page, app.doc.numPages)).catch(reportUnexpected);
    else toast('Écris un numéro de page valide.', 4000);
    $('goto-input').blur();
  });

  // Boutons : palier suivant/précédent depuis le zoom courant,
  // y compris un niveau libre atteint au pincement.
  const zoomBy = (delta) => {
    const current = zoom();
    const next = delta > 0
      ? ZOOM_STEPS.find((step) => step > current + 1e-9)
      : [...ZOOM_STEPS].reverse().find((step) => step < current - 1e-9);
    if (next === undefined) return;
    app.zoomValue = next;
    updateReaderUi();
    renderCurrentPage().catch(reportUnexpected);
  };
  $('btn-zoom-in').addEventListener('click', () => zoomBy(1));
  $('btn-zoom-out').addEventListener('click', () => zoomBy(-1));
  $('fs-zoom-in').addEventListener('click', () => { zoomBy(1); showFsControls(); });
  $('fs-zoom-out').addEventListener('click', () => { zoomBy(-1); showFsControls(); });

  /* Pincement à deux doigts (v1.5.0) : aperçu transformé centré
     entre les doigts pendant le geste, puis re-rendu net à
     l'échelle finale (PDF/images) ou taille de texte finale
     (TXT/MD/DOCX, pagination stable inchangée). Le défilement à
     un doigt reste natif (touch-action: pan-x pan-y). */
  const pageScroll = $('page-scroll');
  const touchPointers = new Map();
  let pinch = null;
  let suppressPageClickUntil = 0;
  const pinchGeometry = () => {
    const [a, b] = [...touchPointers.values()];
    return {
      dist: Math.hypot(a.x - b.x, a.y - b.y),
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
    };
  };
  pageScroll.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch' || !app.doc) return;
    touchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (touchPointers.size === 2 && !pinch) {
      const geo = pinchGeometry();
      if (geo.dist < 10) return;
      const rect = pageScroll.getBoundingClientRect();
      const wrap = $('page-wrap');
      const wrapRect = wrap.getBoundingClientRect();
      pinch = {
        startDist: geo.dist,
        startZoom: zoom(),
        targetZoom: zoom(),
        midOffsetX: geo.midX - rect.left,
        midOffsetY: geo.midY - rect.top,
        fracX: pageScroll.scrollWidth
          ? (pageScroll.scrollLeft + geo.midX - rect.left) / pageScroll.scrollWidth : 0.5,
        fracY: pageScroll.scrollHeight
          ? (pageScroll.scrollTop + geo.midY - rect.top) / pageScroll.scrollHeight : 0,
      };
      wrap.style.transformOrigin =
        `${geo.midX - wrapRect.left}px ${geo.midY - wrapRect.top}px`;
      pageScroll.classList.add('is-pinching');
    }
  });
  pageScroll.addEventListener('pointermove', (event) => {
    if (!touchPointers.has(event.pointerId)) return;
    touchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (!pinch || touchPointers.size < 2) return;
    event.preventDefault();
    const geo = pinchGeometry();
    pinch.targetZoom = clampZoom(pinch.startZoom * (geo.dist / pinch.startDist));
    $('page-wrap').style.transform =
      `scale(${pinch.targetZoom / pinch.startZoom})`;
    $('zoom-label').textContent = `${Math.round(pinch.targetZoom * 100)} %`;
  });
  const endPinchPointer = (event) => {
    if (!touchPointers.has(event.pointerId)) return;
    touchPointers.delete(event.pointerId);
    if (!pinch || touchPointers.size >= 2) return;
    const { targetZoom, fracX, fracY, midOffsetX, midOffsetY } = pinch;
    pinch = null;
    const wrap = $('page-wrap');
    wrap.style.transform = '';
    wrap.style.transformOrigin = '';
    pageScroll.classList.remove('is-pinching');
    suppressPageClickUntil = Date.now() + 350;
    if (Math.abs(targetZoom - zoom()) <= 1e-9) {
      updateReaderUi();
      return;
    }
    app.zoomValue = targetZoom;
    updateReaderUi();
    // Re-rendu net, puis le point entre les doigts reste sous les doigts.
    renderCurrentPage().then(() => {
      pageScroll.scrollLeft = Math.max(0,
        fracX * pageScroll.scrollWidth - midOffsetX);
      pageScroll.scrollTop = Math.max(0,
        fracY * pageScroll.scrollHeight - midOffsetY);
    }).catch(reportUnexpected);
  };
  pageScroll.addEventListener('pointerup', endPinchPointer);
  pageScroll.addEventListener('pointercancel', endPinchPointer);
  // Safari iOS : empêcher le zoom navigateur de la page entière.
  pageScroll.addEventListener('gesturestart', (event) => event.preventDefault());

  $('btn-mark-read').addEventListener('click', markCurrentAsRead);
  $('fs-mark-read').addEventListener('click', async () => {
    await markCurrentAsRead();
    if (isFullscreenLike()) showFsControls();
  });
  $('btn-unmark').addEventListener('click', async () => {
    const page = app.currentPage;
    if (await setPageState(page, null)) {
      if (app.session) { app.session = null; updateSessionUi(); }
      toast(`Page ${page} démarquée.`);
    }
  });
  $('btn-reread').addEventListener('click', async () => {
    const page = app.currentPage;
    if (app.states.get(page) === 'reread') {
      toast(`Page ${page} déjà « à relire ».`);
      return;
    }
    if (await setPageState(page, 'reread')) {
      toast(`Page ${page} mise « à relire ».`);
    }
  });
  $('btn-range').addEventListener('click', markRangeDialog);

  $('btn-search').addEventListener('click', openSearch);
  $('btn-bookmark-page').addEventListener('click', openBookmarkDialog);
  $('btn-bookmarks').addEventListener('click', openBookmarksList);
  $('btn-map-bookmarks').addEventListener('click', openBookmarksList);
  $('btn-reread-list').addEventListener('click', openRereadList);
  $('btn-reference-reread').addEventListener('click', async () => {
    const pages = [...app.states.entries()]
      .filter(([, state]) => state === 'reread')
      .map(([page]) => page).sort((a, b) => a - b);
    $('dialog-reference').close();
    await exitFullscreen();
    await startRevision(pages);
  });
  $('btn-revision-quit').addEventListener('click', () => {
    quitRevision().catch(reportUnexpected);
  });
  $('btn-outline').addEventListener('click', openOutlineList);
  $('btn-reference-bookmarks').addEventListener('click', openBookmarksList);
  $('bookmark-filter-form').addEventListener('submit', (event) => {
    event.preventDefault();
  });
  $('bookmark-filter-input').addEventListener('input', renderBookmarksList);
  $('btn-bookmark-filter-clear').addEventListener('click', () => {
    $('bookmark-filter-input').value = '';
    renderBookmarksList();
    $('bookmark-filter-input').focus();
  });
  $('btn-reference-close').addEventListener('click', () => {
    $('dialog-reference').close();
  });
  $('search-form').addEventListener('submit', (event) => {
    event.preventDefault();
    runSearch($('search-input').value).catch(reportUnexpected);
  });
  $('btn-search-banner-close').addEventListener('click', clearSearchHighlight);
  $('btn-search-cancel').addEventListener('click', () => {
    cancelSearchIndex();
    $('reference-status').textContent =
      'Recherche interrompue. Relance-la quand tu veux la refaire en entier.';
  });

  $('btn-fullscreen').addEventListener('click', enterFullscreen);
  $('fs-exit').addEventListener('click', exitFullscreen);

  // Un appui sur la page affiche/masque les contrôles en plein écran.
  $('fs-controls').addEventListener('focusin', () => showFsControls());
  $('page-scroll').addEventListener('click', (event) => {
    if (Date.now() < suppressPageClickUntil) return; // fin de pincement
    if (event.target.closest('a')) return;
    if (!isFullscreenLike()) return;
    const controls = $('fs-controls');
    if (controls.classList.contains('hidden')) showFsControls();
    else hideFsControls();
  });

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!$('view-reader').hidden) renderCurrentPage().catch(() => {});
    }, 200);
  });

  document.addEventListener('keydown', (event) => {
    if ($('view-reader').hidden) return;
    if ((event.ctrlKey || event.metaKey) && (event.key === 'f' || event.key === 'F')) {
      event.preventDefault();
      openSearch();
      return;
    }
    if (event.target.matches('input, textarea, select')) return;
    if (document.querySelector('dialog[open]')) return;
    const onControl = event.target.matches('button, a, label, [role="button"]');
    if (event.key === 'ArrowRight' && !onControl) {
      event.preventDefault();
      goToPage(app.currentPage + 1).catch(reportUnexpected);
    } else if (event.key === 'ArrowLeft' && !onControl) {
      event.preventDefault();
      goToPage(app.currentPage - 1).catch(reportUnexpected);
    } else if (event.key === 'Enter' && !onControl) {
      event.preventDefault();
      markCurrentAsRead();
    } else if ((event.key === 'f' || event.key === 'F') && !onControl) {
      if (isFullscreenLike()) exitFullscreen();
      else enterFullscreen();
    }
  });
}

/* ============================================================
   Démarrage
   ============================================================ */

async function init() {
  $('app-version').textContent = APP_VERSION;
  initTheme();
  bindEvents();
  $('image-page').addEventListener('error', () => {
    if ($('image-page').hidden) return;
    $('image-page').hidden = true;
    const article = $('derived-page');
    article.hidden = false;
    article.innerHTML = '<p dir="auto">Cette page image est illisible.</p>';
  });
  initInstallUi();
  await renderLibrary();

  if ('serviceWorker' in navigator) {
    // Avis de mise à jour : si un nouveau service worker prend la
    // main alors qu'un ancien contrôlait déjà la page, proposer de
    // recharger (la progression, dans IndexedDB, n'est pas touchée).
    const hadController = Boolean(navigator.serviceWorker.controller);
    let updateShown = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || updateShown) return;
      updateShown = true;
      $('update-toast').hidden = false;
    });
    $('btn-update-reload').addEventListener('click', () => window.location.reload());
    $('btn-update-dismiss').addEventListener('click', () => {
      $('update-toast').hidden = true;
    });
    try {
      await navigator.serviceWorker.register('sw.js');
    } catch (err) {
      console.warn('Service worker non enregistré :', err);
    }
  }

  // Demander au navigateur de ne pas effacer les livres stockés.
  if (navigator.storage && navigator.storage.persist) {
    const persisted = await navigator.storage.persist().catch(() => false);
    if (persisted) {
      $('storage-note').textContent =
        'Tes documents, ta progression et tes signets sont gardés durablement sur cet appareil.';
    }
  }
}

init().catch((err) => {
  console.error(err);
  toast('Un problème est survenu au démarrage.', 6000);
});
