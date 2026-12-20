// Lecture page par page — v1.4.0 publique, 100 % locale.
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
   ============================================================ */

const DB_NAME = 'lecture-page-par-page';
const DB_VERSION = 3; // v3 : pages/assets dérivés (formats v1.4), données v1/v2 préservées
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
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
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
const dbDeleteDoc = (id) => idb('documents', 'readwrite', (s) => s.delete(id));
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

async function dbDeleteStatesForDoc(docId) {
  await idbTx(['pageStates'], 'readwrite', (tx) => {
    const store = tx.objectStore('pageStates');
    const req = store.index('byDoc').getAllKeys(docId);
    req.onsuccess = () => {
      try {
        for (const key of req.result) store.delete(key);
      } catch (err) {
        // Annuler : rollback complet, onabort rejettera la promesse.
        tx.__lpppError = err;
        try { tx.abort(); } catch { /* déjà terminée */ }
      }
    };
  });
}

// Remplace atomiquement la progression d'un livre (restauration de
// sauvegarde) : suppression des anciens états, écriture des nouveaux
// et dernière page dans UNE transaction. En cas d'échec, l'ancienne
// progression reste intacte.
async function dbReplaceDocProgress(doc, validStates, validBookmarks = null) {
  // validBookmarks === null : ancienne sauvegarde sans signets,
  // on préserve les signets actuels. Sinon remplacement atomique.
  const stores = validBookmarks === null
    ? ['documents', 'pageStates']
    : ['documents', 'pageStates', 'bookmarks'];
  await idbTx(stores, 'readwrite', (tx) => {
    const statesStore = tx.objectStore('pageStates');
    const req = statesStore.index('byDoc').getAllKeys(doc.id);
    req.onsuccess = () => {
      try {
        for (const key of req.result) statesStore.delete(key);
        for (const st of validStates) {
          statesStore.put({ docId: doc.id, page: st.page, state: st.state });
        }
        tx.objectStore('documents').put(doc);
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
    ['documents', 'pageStates', 'bookmarks', 'derivedPages', 'derivedAssets'],
    'readwrite', (tx) => {
    tx.objectStore('documents').delete(docId);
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
  assetUrls: new Map(), // assetId -> object URL (session du livre)
  imageUrl: null,       // object URL de l'image de page affichée
  states: new Map(),    // page -> 'read' | 'reread'
  bookmarks: new Map(), // page -> nom du signet
  outline: [],          // sommaire PDF aplati [{title,page,depth}]
  searchIndex: null,    // index texte en mémoire seulement
  highlight: null,      // surlignage recherche {docId,page,query,count,scrollPending}
  currentPage: 1,
  zoomIndex: 2,         // voir ZOOM_STEPS
  session: null,        // { target, done, requested } ou null
  marking: false,       // anti double-appui sur « Marquer comme lue »
  renderTask: null,
  renderToken: 0,
  deferredInstall: null,
  fsHideTimer: null,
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
const APP_VERSION = 'v1.4.0';
const MAX_PDF_BYTES = 300 * 1024 * 1024; // au-delà, le navigateur risque de refuser le stockage
const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
const zoom = () => ZOOM_STEPS[app.zoomIndex];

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

function showView(name) {
  for (const view of ['library', 'reader', 'map']) {
    $(`view-${view}`).hidden = view !== name;
  }
  window.scrollTo(0, 0);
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
  doc: 'les anciens fichiers Word .doc ne sont pas pris en charge : convertis-le en .docx ou en PDF',
  docm: 'les documents Word à macros ne sont pas acceptés : enregistre une copie .docx sans macros, ou un PDF',
  xls: 'les tableurs Excel ne sont pas pris en charge : exporte le document en PDF pour le lire page par page',
  xlsx: 'les tableurs Excel ne sont pas pris en charge : exporte le document en PDF pour le lire page par page',
  xlsm: 'les tableurs Excel à macros ne sont pas acceptés',
  ppt: 'les anciennes présentations .ppt ne sont pas prises en charge : convertis-la en PDF',
  pptx: 'les présentations PowerPoint ne sont pas prises en charge : exporte-la en PDF',
  epub: 'les livres EPUB ne sont pas encore pris en charge : le PDF reste le format livre recommandé',
  odt: 'les documents OpenDocument ne sont pas encore pris en charge : exporte-le en PDF ou en .docx',
  rtf: 'les fichiers RTF ne sont pas encore pris en charge : convertis-le en PDF ou en texte',
  html: 'les fichiers HTML ne sont pas pris en charge : enregistre la page en PDF',
  htm: 'les fichiers HTML ne sont pas pris en charge : enregistre la page en PDF',
  heic: 'les photos HEIC ne sont pas lisibles partout : convertis-les en JPG',
  heif: 'les photos HEIF ne sont pas lisibles partout : convertis-les en JPG',
  csv: 'les fichiers CSV ne sont pas pris en charge',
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
      return { error: 'ce fichier porte l\'extension .pdf mais n\'est pas un vrai PDF' };
    }
    return { format: 'pdf' };
  }
  if (IMAGE_EXTENSIONS[ext]) {
    if (signature !== IMAGE_EXTENSIONS[ext]) {
      return { error: 'cette image semble corrompue ou son extension ne correspond pas à son contenu' };
    }
    return { format: 'images' };
  }
  if (ext === 'docx') {
    if (signature !== 'zip') {
      return { error: 'ce fichier .docx est illisible (archive absente ou corrompue)' };
    }
    return { format: 'docx' };
  }
  if (ext === 'txt' || ext === 'md' || ext === 'markdown') {
    if (['pdf', 'zip', 'ole', 'jpeg', 'png', 'webp', 'gif', 'bmp'].includes(signature)) {
      return { error: 'ce fichier n\'est pas du texte malgré son extension' };
    }
    return { format: ext === 'txt' ? 'txt' : 'md' };
  }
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
function loadDomPurify() {
  if (!lazyLibs.dompurify) {
    lazyLibs.dompurify = import('./vendor/formats/dompurify.mjs')
      .then((mod) => mod.default);
  }
  return lazyLibs.dompurify;
}
function loadMarked() {
  if (!lazyLibs.marked) {
    lazyLibs.marked = import('./vendor/formats/marked.mjs')
      .then((mod) => mod.marked || mod.default);
  }
  return lazyLibs.marked;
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
        'le module Word n\'a pas pu se charger (première utilisation : '
        + 'une connexion est nécessaire, ensuite il reste hors ligne)'));
      document.head.appendChild(script);
    });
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
      note.textContent = alt ? `🖼 ${alt}` : '🖼 (image non incluse)';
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
        const html = '<div class="derived-table-wrap"><table dir="auto">'
          + (header ? `<thead>${header.outerHTML}</thead>` : '')
          + `<tbody>${chunk.map((r) => r.outerHTML).join('')}</tbody></table></div>`;
        out.push({
          tag: 'table', html, heavy: true,
          text: chunk.map((r) => r.textContent.replace(/\s+/g, ' ').trim()).join('\n'),
        });
      }
      continue;
    }
    if (words > 700 && ['p', 'li', 'blockquote', 'pre'].includes(block.tag)) {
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
  if (pages.length > MAX_DERIVED_PAGES || chars > MAX_DERIVED_CHARS) {
    throw new Error(`« ${fileName} » est trop volumineux à convertir `
      + `(${pages.length} pages de lecture). Convertis-le en PDF pour l'ajouter.`);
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
      + `(${Math.round(file.size / 1048576)} Mo, maximum ${MAX_TEXT_BYTES / 1048576} Mo).`);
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
  if (eocd < 0) throw new Error(`« ${fileName} » est un .docx corrompu (archive illisible).`);
  const count = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  if (count > 2000) {
    throw new Error(`« ${fileName} » contient trop d'éléments (${count}) pour être converti en sécurité.`);
  }
  const names = new Set();
  let totalUncompressed = 0;
  for (let i = 0; i < count; i += 1) {
    if (offset + 46 > bytes.length || view.getUint32(offset, true) !== 0x02014b50) {
      throw new Error(`« ${fileName} » est un .docx corrompu (répertoire illisible).`);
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
      throw new Error(`« ${fileName} » a une structure d'archive suspecte et n'a pas été converti.`);
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  if (totalUncompressed > 250 * 1024 * 1024) {
    throw new Error(`« ${fileName} » est trop volumineux une fois décompressé pour être converti en sécurité.`);
  }
  if (!names.has('[Content_Types].xml') || !names.has('word/document.xml')) {
    throw new Error(`« ${fileName} » n'est pas un document Word .docx valide.`);
  }
}

async function convertDocxFile(file) {
  if (file.size > MAX_DOCX_BYTES) {
    throw new Error(`« ${file.name} » est trop gros pour un document Word `
      + `(${Math.round(file.size / 1048576)} Mo, maximum ${MAX_DOCX_BYTES / 1048576} Mo). `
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
    throw new Error('Trop d\'images en une fois (maximum 1000 pages).');
  }
  const pages = [];
  const assets = [];
  const hashes = [];
  let totalSize = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const file = sorted[i];
    if (file.size === 0) throw new Error(`« ${file.name} » est vide (0 octet).`);
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error(`« ${file.name} » est trop grosse (${Math.round(file.size / 1048576)} Mo, maximum ${MAX_IMAGE_BYTES / 1048576} Mo par image).`);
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

async function renderLibrary() {
  const [docs, allStates] = await Promise.all([dbGetAllDocs(), dbGetAllStates()]);
  const statesByDoc = new Map();
  for (const st of allStates) {
    if (!statesByDoc.has(st.docId)) statesByDoc.set(st.docId, new Map());
    statesByDoc.get(st.docId).set(st.page, st.state);
  }

  docs.sort((a, b) => (b.lastOpenedAt || b.addedAt) - (a.lastOpenedAt || a.addedAt));
  updateBackupCard(allStates.length > 0);

  const list = $('library-list');
  list.innerHTML = '';
  $('library-empty').hidden = true;
  $('onboarding').hidden = docs.length > 0;

  for (const doc of docs) {
    const states = statesByDoc.get(doc.id) || new Map();
    const { read } = countStates(states);
    const percent = doc.numPages ? Math.round((read / doc.numPages) * 100) : 0;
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
      <p class="doc-meta"><span class="format-badge">${FORMAT_LABELS[docFormat(doc)] || 'Document'}</span>
        ${read} page${read > 1 ? 's' : ''} lue${read > 1 ? 's' : ''}
        sur ${doc.numPages} · ${percent}&nbsp;%</p>
      <div class="progress-track" role="progressbar" aria-valuenow="${percent}"
           aria-valuemin="0" aria-valuemax="100">
        <div class="progress-fill" style="width:${percent}%"></div>
      </div>
      <div class="doc-actions">
        <button class="btn btn-primary btn-resume" data-action="resume">
          ${resume ? `▶ Reprendre · page ${resume}` : '↺ Relire depuis le début'}
        </button>
        <button class="btn btn-outline btn-map" data-action="map">▦ Carte</button>
      </div>`;

    card.querySelector('[data-action="resume"]').addEventListener('click', () =>
      openDocument(doc.id, resume || 1));
    card.querySelector('[data-action="map"]').addEventListener('click', async () => {
      await openDocument(doc.id, resume || 1, { showMap: true });
    });
    card.querySelector('[data-action="rename"]').addEventListener('click', () =>
      renameDocument(doc));
    card.querySelector('[data-action="delete"]').addEventListener('click', () =>
      deleteDocument(doc));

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
        + `(${Math.round(bytes / 1048576)} Mo). Libère de l'espace puis réessaie.`);
    }
  }
}

async function importPdfFile(file) {
  if (file.size > MAX_PDF_BYTES) {
    throw new Error(`« ${file.name} » est trop gros (${Math.round(file.size / 1048576)} Mo, `
      + `maximum ${Math.round(MAX_PDF_BYTES / 1048576)} Mo).`);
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
  await dbPutDocumentBundle(doc, converted.pages, converted.assets);
  return doc;
}

async function importImageBook(files) {
  const total = files.reduce((sum, f) => sum + f.size, 0);
  if (total > MAX_PDF_BYTES) {
    throw new Error(`Ce lot d'images est trop gros (${Math.round(total / 1048576)} Mo, `
      + `maximum ${Math.round(MAX_PDF_BYTES / 1048576)} Mo).`);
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
  await dbPutDocumentBundle(doc, converted.pages, converted.assets);
  return doc;
}

async function importFiles(fileList) {
  const all = [...fileList];
  if (!all.length) return;
  const classified = [];
  for (const file of all) {
    if (file.size === 0) {
      toast(`« ${file.name} » est vide (0 octet).`, 5000);
      continue;
    }
    const result = await classifyFile(file);
    if (result.error) {
      toast(`« ${file.name} » : ${result.error}.`, 7000);
      continue;
    }
    classified.push({ file, format: result.format });
  }
  if (!classified.length) return;

  const imageFiles = classified.filter((c) => c.format === 'images').map((c) => c.file);
  const others = classified.filter((c) => c.format !== 'images');
  let imported = 0;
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
      imported += 1;
      if (doc.format === 'docx') {
        toast('Document Word ajouté. Sa mise en forme est simplifiée '
          + 'pour la lecture page par page (contenu fidèle, pas facsimilé).', 6000);
      } else if (doc.format === 'images' && doc.numPages > 1) {
        toast(`${doc.numPages} images ajoutées comme un seul livre, dans l'ordre des noms de fichiers.`, 5500);
      }
    } catch (err) {
      console.warn(err);
      const message = err && err.message ? err.message : '';
      toast(/quota|place/i.test(message)
        ? `Pas assez de place sur l'appareil pour « ${job.label} ». Rien n'a été ajouté.`
        : (message || `Impossible d'ajouter « ${job.label} ». Rien n'a été ajouté.`), 7000);
    }
  }
  if (imported) {
    if (imported > 1) toast(`${imported} documents ajoutés à ta bibliothèque.`);
    else if (!others.some((c) => c.format === 'docx') && !imageFiles.length) {
      toast('Document ajouté à ta bibliothèque.');
    }
    await renderLibrary();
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
    const title = input.value.trim();
    if (!title) return;
    doc.title = title;
    await dbPutDoc(doc);
    if (app.doc && app.doc.id === doc.id) {
      app.doc.title = title;
      $('reader-title').textContent = title;
      $('map-title').textContent = title;
    }
    await renderLibrary();
    toast('Document renommé.');
  };
}

function deleteDocument(doc) {
  const dialog = $('dialog-delete');
  $('delete-text').textContent = `« ${doc.title} » (${doc.numPages} pages)`;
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
    }
    await renderLibrary();
    toast('Document supprimé.');
  };
}

/* ============================================================
   Lecteur
   ============================================================ */

function closeCurrentDocument() {
  if (app.pdf) app.pdf.destroy().catch(() => {});
  app.pdf = null;
  app.derivedPages = [];
  for (const url of app.assetUrls.values()) URL.revokeObjectURL(url);
  app.assetUrls = new Map();
  if (app.imageUrl) URL.revokeObjectURL(app.imageUrl);
  app.imageUrl = null;
}

async function openDocument(docId, startPage, { showMap = false } = {}) {
  const doc = await dbGetDoc(docId);
  if (!doc) {
    toast('Document introuvable.');
    return;
  }
  const format = docFormat(doc);
  toast('Ouverture du document…', 15000);
  cancelSearchIndex();
  clearSearchHighlight();
  closeCurrentDocument();
  app.doc = null;
  try {
    if (format === 'pdf') {
      const buffer = await doc.blob.arrayBuffer();
      app.pdf = await pdfjsLib.getDocument({
        data: new Uint8Array(buffer),
        cMapUrl: CMAP_URL, cMapPacked: true, standardFontDataUrl: STANDARD_FONT_URL,
      }).promise;
    } else {
      app.derivedPages = (await dbGetDerivedPages(docId))
        .sort((a, b) => a.page - b.page);
      if (app.derivedPages.length !== doc.numPages) {
        throw new Error('pages dérivées absentes ou incomplètes');
      }
    }
  } catch (err) {
    console.warn(err);
    closeCurrentDocument();
    toast(format === 'pdf'
      ? pdfErrorMessage(err, doc.title)
      : `Impossible d'ouvrir « ${doc.title} » : ses pages converties sont illisibles. `
        + 'Supprime-le puis réimporte le fichier.', 7000);
    return;
  }

  app.doc = doc;
  const [states, bookmarks] = await Promise.all([
    dbGetStates(docId), dbGetBookmarks(docId),
  ]);
  app.states = new Map(states.map((st) => [st.page, st.state]));
  app.bookmarks = new Map(bookmarks.map((bm) => [bm.page, bm.name]));
  app.outline = format === 'pdf' ? [] : (Array.isArray(doc.outline) ? doc.outline : []);
  $('btn-outline').hidden = app.outline.length === 0;
  app.searchIndex = null;
  app.session = null;
  if (format === 'pdf') loadOutline(); // asynchrone, ne bloque pas l'ouverture
  updateSessionUi();

  doc.lastOpenedAt = Date.now();
  await dbPutDoc(doc);

  $('reader-title').textContent = doc.title;
  $('map-title').textContent = doc.title;
  $('goto-total').textContent = `sur ${doc.numPages}`;
  $('goto-input').max = doc.numPages;

  await goToPage(startPage || firstUnreadPage(doc.numPages, app.states) || 1);
  if (showMap) {
    renderMap();
    showView('map');
  } else {
    showView('reader');
    await renderCurrentPage({ resetScroll: true });
  }
  toast(`« ${doc.title} » — page ${app.currentPage} sur ${doc.numPages}.`, 2200);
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
  app.currentPage = Math.min(Math.max(1, page), app.doc.numPages);
  app.doc.lastPage = app.currentPage;
  dbPutDoc(app.doc).catch(() => {});
  updateReaderUi();
  // Tout changement de page repart en haut de la page (zoom conservé).
  await renderCurrentPage({ resetScroll: true });
}

async function assetObjectUrl(assetId) {
  if (app.assetUrls.has(assetId)) return app.assetUrls.get(assetId);
  const asset = await dbGetDerivedAsset(app.doc.id, assetId);
  if (!asset || !asset.blob) return null;
  const url = URL.createObjectURL(asset.blob);
  app.assetUrls.set(assetId, url);
  return url;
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
    const url = await assetObjectUrl(page.assetId);
    if (token !== app.renderToken) return;
    if (url && image.src !== url) image.src = url;
    const width = Math.floor(fitWidth * zoom());
    image.style.width = `${width}px`;
    wrap.style.width = `${width}px`;
    wrap.style.height = '';
  } else {
    image.hidden = true;
    article.hidden = false;
    article.innerHTML = page.html || '';
    article.style.fontSize = `${(1.06 * zoom()).toFixed(3)}rem`;
    article.style.width = `${Math.floor(Math.min(fitWidth, 720))}px`;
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
  $('btn-bookmark-page').textContent = bookmarkName ? '📌 Signet ✓' : '📌 Signet';
  $('bookmark-count').textContent = app.bookmarks.size ? `(${app.bookmarks.size})` : '';
  const { reread } = countStates(app.states);
  $('reread-count').textContent = reread ? `(${reread})` : '';
  $('fs-page-label').textContent = `${app.currentPage} / ${app.doc.numPages}`
    + (bookmarkName ? ' 📌' : '');
  $('page-canvas').setAttribute('aria-label',
    `Page ${app.currentPage} sur ${app.doc.numPages} de ${app.doc.title}, ${pageStatusLabel(state)}`
    + (bookmarkName ? `, signet ${bookmarkName}` : ''));
  $('fs-prev').disabled = app.currentPage <= 1;
  $('fs-next').disabled = app.currentPage >= app.doc.numPages;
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
  const wasRead = app.states.get(app.currentPage) === 'read';
  const saved = await setPageState(app.currentPage, 'read');
  if (!saved) return; // ni comptage de session, ni avance de page

  if (app.session && !wasRead) {
    app.session.done += 1;
    updateSessionUi();
  }

  const sessionDone = app.session && app.session.done >= app.session.target;
  const isLast = app.currentPage >= app.doc.numPages;

  if (!isLast) {
    await goToPage(app.currentPage + 1);
  } else {
    updateReaderUi();
    toast('Dernière page du livre. Bravo ! 🎉', 4500);
  }

  if (sessionDone) {
    const { target } = app.session;
    app.session = null;
    updateSessionUi();
    const resume = firstUnreadPage(app.doc.numPages, app.states);
    $('session-summary-text').textContent = resume
      ? `${target} page${target > 1 ? 's' : ''} lue${target > 1 ? 's' : ''}. ` +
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
    chip.classList.toggle('active',
      Boolean(app.session)
      && Number(chip.dataset.session) === (app.session.requested || app.session.target));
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

async function startSession(requested) {
  if (!app.doc) return;
  const { read, reread } = countStates(app.states);
  const unread = app.doc.numPages - read - reread;
  const remaining = unread + reread; // pages pouvant encore être marquées lues

  if (remaining === 0) {
    app.session = null;
    updateSessionUi();
    toast('Livre terminé 🎉 Toutes les pages sont lues. '
      + 'Marque une page « À relire » si tu veux la revoir.', 5500);
    return;
  }

  const target = Math.min(requested, remaining);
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
      + `session de ${target} page${target > 1 ? 's' : ''}. Bonne lecture !`, 5000);
  } else {
    toast(`Petite session de ${target} page${target > 1 ? 's' : ''}. Bonne lecture !`);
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
    let start = Math.min(Math.max(1, Number(from.value) || 1), app.doc.numPages);
    let end = Math.min(Math.max(1, Number(to.value) || start), app.doc.numPages);
    if (end < start) [start, end] = [end, start];
    const state = dialog.returnValue === 'read' ? 'read' : null;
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
    updateReaderUi();
    toast(state
      ? `Pages ${start} à ${end} marquées comme lues.`
      : `Pages ${start} à ${end} démarquées.`);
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
  $('count-unread').textContent = app.doc.numPages - read - reread;
  $('count-bookmarks').textContent = app.bookmarks.size;
  const resume = firstUnreadPage(app.doc.numPages, app.states);
  $('btn-map-resume').textContent = resume ? `Reprendre · page ${resume}` : 'Livre terminé 🎉';
  $('btn-map-resume').disabled = !resume;

  const container = $('map-groups');
  container.innerHTML = '';
  const GROUP = 50;
  for (let start = 1; start <= app.doc.numPages; start += GROUP) {
    const end = Math.min(start + GROUP - 1, app.doc.numPages);
    const heading = document.createElement('h3');
    heading.textContent = `Pages ${start} – ${end}`;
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

function openReferenceDialog(title, { searchMode = false } = {}) {
  $('reference-title').textContent = title;
  $('search-form').hidden = !searchMode;
  $('reference-status').textContent = '';
  $('reference-list').innerHTML = '';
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
      excerpt.append(document.createTextNode(item.excerpt.before));
      const mark = document.createElement('mark');
      mark.textContent = item.excerpt.match;
      excerpt.appendChild(mark);
      excerpt.append(document.createTextNode(item.excerpt.after));
      button.appendChild(excerpt);
    }
    button.setAttribute('aria-label', `${item.title}, aller à la page ${item.page}`);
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

function openBookmarksList() {
  if (!app.doc) return;
  openReferenceDialog('📌 Signets');
  const items = [...app.bookmarks.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([page, name]) => ({ title: name, meta: `page ${page}`, page }));
  $('reference-status').textContent = items.length
    ? `${items.length} signet${items.length > 1 ? 's' : ''} dans ce document.`
    : '';
  renderReferenceItems(items,
    'Aucun signet pour l\'instant. Ouvre une page importante, puis touche « 📌 Signet » pour la retrouver en un geste.');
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
  renderReferenceItems(items,
    'Aucune page « à relire ». Marque une page avec le bouton « 🔖 À relire » pour la retrouver ici.');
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
      toast(`📌 Signet « ${name} » enregistré page ${page}.`);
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

/* ---------- Sommaire intégré au PDF (outline) ---------- */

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
  $('btn-outline').hidden = true;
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
    $('btn-outline').hidden = flat.length === 0;
  } catch (err) {
    console.warn('Sommaire PDF illisible :', err);
    if (app.pdf === pdf) {
      app.outline = [];
      $('btn-outline').hidden = true;
    }
  }
}

function openOutlineList() {
  if (!app.doc || !app.outline.length) return;
  openReferenceDialog('☰ Sommaire du document');
  $('reference-status').textContent = `${app.outline.length} entrée${app.outline.length > 1 ? 's' : ''} dans le sommaire du document.`;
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
    : ` » — page ${app.highlight.page}`);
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
    `Indexation locale : ${index.indexed} page${index.indexed > 1 ? 's' : ''} sur ${app.doc.numPages}… `
    + 'Tu peux fermer et continuer à lire.';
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
    openReferenceDialog('🔍 Rechercher', { searchMode: true });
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
      'Indexation locale en cours… les résultats arrivent dès qu\'elle se termine. '
      + 'Tu peux fermer cette fenêtre et continuer à lire.';
    renderReferenceItems([], 'Indexation en cours…');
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
      `Indexation annulée après ${index.indexed} page${index.indexed > 1 ? 's' : ''} sur ${app.doc.numPages} : `
      + `résultats partiels pour « ${clean} ». Relance la recherche pour indexer la suite.`;
  } else {
    $('reference-status').textContent = results.length
      ? `${total} occurrence${total > 1 ? 's' : ''} sur ${results.length} page${results.length > 1 ? 's' : ''} pour « ${clean} ».`
      : `Aucun résultat pour « ${clean} » dans ce document.`;
  }
  let emptyMessage =
    `Aucune page ne contient « ${clean} ». Essaie un mot plus court ou sans accent.`;
  if (!results.length && hasArabic(clean)) {
    if (index.complete && index.arabicChars === 0 && index.puaChars > 10) {
      emptyMessage = 'Aucun texte arabe extractible dans ce document : '
        + 'son arabe semble composé de glyphes spéciaux sans '
        + 'correspondance Unicode, donc non recherchables. Les signets '
        + 'et les pages « à relire » restent disponibles.';
    } else if (index.complete && index.puaChars > 10) {
      emptyMessage = `Aucune page ne contient « ${clean} », et une `
        + 'partie de l\'arabe de ce document semble composée de glyphes '
        + 'sans correspondance Unicode, donc non recherchables. Les '
        + 'signets et les pages « à relire » restent disponibles.';
    } else if (index.complete && index.arabicChars === 0) {
      emptyMessage = 'Ce document ne contient pas de texte arabe '
        + 'extractible : son arabe est peut-être en image. La '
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

function showFsControls(autoHide = true) {
  const controls = $('fs-controls');
  controls.hidden = false;
  controls.classList.remove('hidden');
  clearTimeout(app.fsHideTimer);
  if (autoHide) {
    app.fsHideTimer = setTimeout(() => controls.classList.add('hidden'), 2800);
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
   Format JSON : aucun PDF, seulement titres, nombres de pages,
   empreintes SHA-256, états de pages, signets et dernière page.
   Réassociation prioritaire par empreinte exacte, repli titre
   normalisé + nombre de pages pour les anciennes sauvegardes.
   ============================================================ */

const normalizeTitle = (title) => String(title || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/\s+/g, ' ').trim();

// Empreinte SHA-256 du PDF : identifie le document à coup sûr lors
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
      await dbPutDoc(doc).catch(() => {});
    }
    return sha;
  } catch {
    return null;
  }
}

const LAST_BACKUP_KEY = 'lppp-last-backup-at';
function lastBackupAt() {
  try {
    const v = Number(localStorage.getItem(LAST_BACKUP_KEY));
    return v > 0 ? v : null;
  } catch { return null; }
}
function updateBackupCard(hasProgress) {
  const el = $('backup-last');
  if (!el) return;
  const at = lastBackupAt();
  const fmt = (ts) => new Date(ts).toLocaleDateString('fr-FR',
    { day: 'numeric', month: 'long', year: 'numeric' });
  if (!at) {
    el.textContent = hasProgress
      ? '⚠️ Aucune sauvegarde exportée pour le moment : si cet appareil '
        + 'est perdu ou réinitialisé, ta progression le sera aussi. '
        + 'Un export prend quelques secondes.'
      : 'Aucune sauvegarde exportée pour le moment.';
  } else if (hasProgress && Date.now() - at > 30 * 24 * 3600 * 1000) {
    el.textContent = `⚠️ Dernière sauvegarde : ${fmt(at)} — elle date de `
      + 'plus d\'un mois. Pense à en exporter une nouvelle.';
  } else {
    el.textContent = `✓ Dernière sauvegarde : ${fmt(at)}.`;
  }
}

async function exportBackup() {
  const [docs, allStates, allBookmarks] = await Promise.all([
    dbGetAllDocs(), dbGetAllStates(), dbGetAllBookmarks(),
  ]);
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
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  try { localStorage.setItem(LAST_BACKUP_KEY, String(Date.now())); } catch { /* stockage refusé */ }
  updateBackupCard(true);
  toast('Sauvegarde exportée. Garde-la précieusement !');
}

function showBackupResult(title, html) {
  $('backup-result-title').textContent = title;
  $('backup-result-text').innerHTML = html;
  const dialog = $('dialog-backup');
  dialog.returnValue = '';
  dialog.showModal();
}

async function importBackup(file) {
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

  const docs = await dbGetAllDocs();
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
        || !Number.isInteger(saved.numPages) || !Array.isArray(saved.states)) {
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
    html += '<p>⚠️ La restauration a échoué pour ces livres '
      + '(stockage peut-être plein) — leur progression actuelle est '
      + 'restée intacte. Libère de l\'espace puis réimporte la sauvegarde :</p><ul>'
      + failed.map((f) => `<li><strong>${escapeHtml(f.title)}</strong></li>`).join('')
      + '</ul>';
  }
  if (missing.length) {
    html += '<p>📚 Ces livres de la sauvegarde ne sont pas encore dans ta bibliothèque'
      + ' (ou pas dans la même édition : l\'empreinte ne correspond pas). '
      + 'Importe d\'abord le document exact, puis réimporte la sauvegarde :</p><ul>'
      + missing.map((m) => `<li><strong>${escapeHtml(m.title)}</strong> (${m.numPages} pages)</li>`).join('')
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
    html = '<p>La sauvegarde ne contenait aucun livre exploitable.</p>';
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
  const text = $('install-help-text');
  if (isIos) {
    text.innerHTML = 'Dans Safari, touche le bouton <strong>Partager</strong> '
      + 'puis <strong>« Sur l\'écran d\'accueil »</strong>. '
      + 'Ensuite, l\'application fonctionne même sans connexion.';
  } else if (!isAndroid) {
    text.innerHTML = 'Dans Chrome ou Edge, clique sur l\'icône '
      + '<strong>« Installer »</strong> dans la barre d\'adresse, ou menu '
      + '<strong>⋮ → Installer Lecture page par page</strong>. '
      + 'Sur ton téléphone, ouvre cette même adresse dans Chrome (Android) '
      + 'ou Safari (iPhone).';
  }
  if (!app.deferredInstall) {
    // Chrome peut proposer l'installation plus tard ; en attendant,
    // on explique le chemin manuel.
    $('install-help').hidden = false;
  }
}

/* ============================================================
   Événements
   ============================================================ */

function bindEvents() {
  $('file-input').addEventListener('change', async (event) => {
    await importFiles(event.target.files);
    event.target.value = '';
  });

  $('btn-export-backup').addEventListener('click', () => {
    exportBackup().catch((err) => {
      console.error(err);
      toast('L\'export a échoué. Réessaie.', 5000);
    });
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
    if (!resume) return;
    showView('reader');
    await goToPage(resume);
  });

  document.querySelectorAll('[data-session]').forEach((chip) => {
    chip.addEventListener('click', () => startSession(Number(chip.dataset.session)));
  });
  $('btn-session-cancel').addEventListener('click', () => {
    app.session = null;
    updateSessionUi();
    toast('Session arrêtée. Ta progression est gardée.');
  });

  $('btn-prev').addEventListener('click', () => goToPage(app.currentPage - 1));
  $('btn-next').addEventListener('click', () => goToPage(app.currentPage + 1));
  $('fs-prev').addEventListener('click', () => { goToPage(app.currentPage - 1); showFsControls(); });
  $('fs-next').addEventListener('click', () => { goToPage(app.currentPage + 1); showFsControls(); });

  $('goto-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const page = Number($('goto-input').value);
    if (page >= 1) goToPage(page);
    $('goto-input').blur();
  });

  const zoomBy = (delta) => {
    app.zoomIndex = Math.min(Math.max(0, app.zoomIndex + delta), ZOOM_STEPS.length - 1);
    updateReaderUi();
    renderCurrentPage();
  };
  $('btn-zoom-in').addEventListener('click', () => zoomBy(1));
  $('btn-zoom-out').addEventListener('click', () => zoomBy(-1));
  $('fs-zoom-in').addEventListener('click', () => { zoomBy(1); showFsControls(); });
  $('fs-zoom-out').addEventListener('click', () => { zoomBy(-1); showFsControls(); });

  $('btn-mark-read').addEventListener('click', markCurrentAsRead);
  $('fs-mark-read').addEventListener('click', async () => {
    await markCurrentAsRead();
    if (isFullscreenLike()) showFsControls();
  });
  $('btn-unmark').addEventListener('click', async () => {
    if (await setPageState(app.currentPage, null)) {
      toast(`Page ${app.currentPage} démarquée.`);
    }
  });
  $('btn-reread').addEventListener('click', async () => {
    if (await setPageState(app.currentPage, 'reread')) {
      toast(`Page ${app.currentPage} mise « à relire ».`);
    }
  });
  $('btn-range').addEventListener('click', markRangeDialog);

  $('btn-search').addEventListener('click', openSearch);
  $('btn-bookmark-page').addEventListener('click', openBookmarkDialog);
  $('btn-bookmarks').addEventListener('click', openBookmarksList);
  $('btn-map-bookmarks').addEventListener('click', openBookmarksList);
  $('btn-reread-list').addEventListener('click', openRereadList);
  $('btn-outline').addEventListener('click', openOutlineList);
  $('btn-reference-close').addEventListener('click', () => {
    $('dialog-reference').close();
  });
  $('search-form').addEventListener('submit', (event) => {
    event.preventDefault();
    runSearch($('search-input').value);
  });
  $('btn-search-banner-close').addEventListener('click', clearSearchHighlight);
  $('btn-search-cancel').addEventListener('click', () => {
    cancelSearchIndex();
    $('reference-status').textContent =
      'Indexation annulée. Relance la recherche quand tu veux indexer la suite.';
  });

  $('btn-fullscreen').addEventListener('click', enterFullscreen);
  $('fs-exit').addEventListener('click', exitFullscreen);

  // Un appui sur la page affiche/masque les contrôles en plein écran.
  $('page-scroll').addEventListener('click', () => {
    if (!isFullscreenLike()) return;
    const controls = $('fs-controls');
    if (controls.classList.contains('hidden')) showFsControls();
    else {
      controls.classList.add('hidden');
      clearTimeout(app.fsHideTimer);
    }
  });

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!$('view-reader').hidden) renderCurrentPage();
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
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      goToPage(app.currentPage + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goToPage(app.currentPage - 1);
    } else if (event.key === 'Enter'
        && !event.target.matches('button, a, label')) {
      event.preventDefault();
      markCurrentAsRead();
    } else if (event.key === 'f' || event.key === 'F') {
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
        'Tes livres et ta progression sont gardés durablement sur cet appareil.';
    }
  }
}

init().catch((err) => {
  console.error(err);
  toast('Un problème est survenu au démarrage.', 6000);
});
