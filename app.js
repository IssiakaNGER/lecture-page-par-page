// Lecture page par page — v1.0.0 publique, 100 % locale.
// Les PDF et la progression vivent dans IndexedDB, sur l'appareil.
// Aucune donnée n'est envoyée sur le réseau.

import * as pdfjsLib from './vendor/pdf.min.mjs';

pdfjsLib.GlobalWorkerOptions.workerSrc =
  new URL('./vendor/pdf.worker.min.mjs', import.meta.url).href;

const CMAP_URL = new URL('./vendor/cmaps/', import.meta.url).href;
const STANDARD_FONT_URL = new URL('./vendor/standard_fonts/', import.meta.url).href;

/* ============================================================
   IndexedDB
   - documents  : { id, title, fileName, size, numPages, blob,
                    addedAt, lastPage, lastOpenedAt }
   - pageStates : { docId, page, state: 'read' | 'reread' }
                  (absence d'enregistrement = page à lire)
   ============================================================ */

const DB_NAME = 'lecture-page-par-page';
const DB_VERSION = 1;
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

async function dbDeleteStatesForDoc(docId) {
  const states = await dbGetStates(docId);
  await Promise.all(states.map((st) => dbDeleteState(docId, st.page)));
}

async function dbPutStatesRange(docId, from, to, state) {
  // state === null : démarquer la plage
  const jobs = [];
  for (let page = from; page <= to; page += 1) {
    jobs.push(state ? dbPutState(docId, page, state) : dbDeleteState(docId, page));
  }
  await Promise.all(jobs);
}

/* ============================================================
   État de l'application
   ============================================================ */

const $ = (id) => document.getElementById(id);

const app = {
  doc: null,            // métadonnées du document ouvert
  pdf: null,            // PDFDocumentProxy PDF.js
  states: new Map(),    // page -> 'read' | 'reread'
  currentPage: 1,
  zoomIndex: 2,         // voir ZOOM_STEPS
  session: null,        // { target, done } ou null
  renderTask: null,
  renderToken: 0,
  deferredInstall: null,
  fsHideTimer: null,
};

const APP_VERSION = 'v1.0.0';
const MAX_PDF_BYTES = 300 * 1024 * 1024; // au-delà, le navigateur risque de refuser le stockage
const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
const zoom = () => ZOOM_STEPS[app.zoomIndex];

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
      <h3 title="${escapeHtml(doc.title)}">${escapeHtml(doc.title)}</h3>
      <p class="doc-meta">${read} page${read > 1 ? 's' : ''} lue${read > 1 ? 's' : ''}
        sur ${doc.numPages} · ${percent}&nbsp;%</p>
      <div class="progress-track" role="progressbar" aria-valuenow="${percent}"
           aria-valuemin="0" aria-valuemax="100">
        <div class="progress-fill" style="width:${percent}%"></div>
      </div>
      <div class="doc-actions">
        <button class="btn btn-primary" data-action="resume">
          ${resume ? `▶ Reprendre · page ${resume}` : '↺ Relire depuis le début'}
        </button>
        <button class="btn btn-outline" data-action="map">▦ Carte</button>
        <button class="btn btn-outline btn-icon" data-action="rename" aria-label="Renommer ${escapeHtml(doc.title)}">✎</button>
        <button class="btn btn-outline btn-icon" data-action="delete" aria-label="Supprimer ${escapeHtml(doc.title)}">🗑</button>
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

async function importFiles(fileList) {
  const all = [...fileList];
  const files = all.filter(
    (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
  const ignored = all.length - files.length;
  if (!files.length) {
    toast('Choisis un fichier PDF (les autres formats ne sont pas acceptés).', 5000);
    return;
  }
  if (ignored > 0) {
    toast(`${ignored} fichier${ignored > 1 ? 's' : ''} non-PDF ignoré${ignored > 1 ? 's' : ''}.`, 4000);
  }

  let imported = 0;
  for (const file of files) {
    if (file.size === 0) {
      toast(`« ${file.name} » est vide (0 octet).`, 5000);
      continue;
    }
    if (file.size > MAX_PDF_BYTES) {
      toast(`« ${file.name} » est trop gros (${Math.round(file.size / 1048576)} Mo, ` +
        `maximum ${Math.round(MAX_PDF_BYTES / 1048576)} Mo).`, 6000);
      continue;
    }
    // Vérifier la place disponible avant de commencer, pour ne rien casser.
    if (navigator.storage && navigator.storage.estimate) {
      const { quota = 0, usage = 0 } = await navigator.storage.estimate().catch(() => ({}));
      if (quota && file.size > (quota - usage) * 0.95) {
        toast(`Pas assez de place sur l'appareil pour « ${file.name} » ` +
          `(${Math.round(file.size / 1048576)} Mo). Libère de l'espace puis réessaie.`, 6000);
        continue;
      }
    }
    let pdf = null;
    try {
      toast(`Ajout de « ${file.name} »…`, 15000);
      const buffer = await file.arrayBuffer();
      pdf = await pdfjsLib.getDocument({
        data: new Uint8Array(buffer.slice(0)),
        cMapUrl: CMAP_URL, cMapPacked: true, standardFontDataUrl: STANDARD_FONT_URL,
      }).promise;
      const doc = {
        id: crypto.randomUUID ? crypto.randomUUID() : `doc-${Date.now()}-${Math.random()}`,
        title: file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim() || 'Document',
        fileName: file.name,
        size: file.size,
        numPages: pdf.numPages,
        blob: file,
        addedAt: Date.now(),
        lastPage: 1,
        lastOpenedAt: Date.now(),
      };
      await dbPutDoc(doc);
      imported += 1;
    } catch (err) {
      console.warn(err);
      toast(pdfErrorMessage(err, file.name), 6500);
    } finally {
      if (pdf) await pdf.destroy().catch(() => {});
    }
  }

  if (imported) {
    toast(imported === 1 ? 'Document ajouté à ta bibliothèque.' : `${imported} documents ajoutés.`);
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
    await dbDeleteStatesForDoc(doc.id);
    await dbDeleteDoc(doc.id);
    if (app.doc && app.doc.id === doc.id) {
      app.doc = null;
      app.pdf = null;
      app.states = new Map();
    }
    await renderLibrary();
    toast('Document supprimé.');
  };
}

/* ============================================================
   Lecteur
   ============================================================ */

async function openDocument(docId, startPage, { showMap = false } = {}) {
  const doc = await dbGetDoc(docId);
  if (!doc) {
    toast('Document introuvable.');
    return;
  }

  toast('Ouverture du document…', 15000);
  try {
    if (app.pdf) await app.pdf.destroy().catch(() => {});
    const buffer = await doc.blob.arrayBuffer();
    app.pdf = await pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      cMapUrl: CMAP_URL, cMapPacked: true, standardFontDataUrl: STANDARD_FONT_URL,
    }).promise;
  } catch (err) {
    console.warn(err);
    toast(pdfErrorMessage(err, doc.title), 6500);
    return;
  }

  app.doc = doc;
  app.states = new Map((await dbGetStates(docId)).map((st) => [st.page, st.state]));
  app.session = null;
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
    await renderCurrentPage();
  }
  toast(`« ${doc.title} » — page ${app.currentPage} sur ${doc.numPages}.`, 2200);
}

async function goToPage(page) {
  if (!app.doc) return;
  app.currentPage = Math.min(Math.max(1, page), app.doc.numPages);
  app.doc.lastPage = app.currentPage;
  dbPutDoc(app.doc).catch(() => {});
  updateReaderUi();
  await renderCurrentPage();
}

async function renderCurrentPage() {
  if (!app.pdf || !app.doc) return;
  const token = ++app.renderToken;
  const canvas = $('page-canvas');
  const scroll = $('page-scroll');
  const loading = $('page-loading');

  if (app.renderTask) {
    app.renderTask.cancel();
    app.renderTask = null;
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
    loading.hidden = true;

    const ctx = canvas.getContext('2d');
    app.renderTask = page.render({ canvasContext: ctx, viewport });
    await app.renderTask.promise;
    if (token === app.renderToken) app.renderTask = null;
  } catch (err) {
    if (err && err.name === 'RenderingCancelledException') return;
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

  $('fs-page-label').textContent = `${app.currentPage} / ${app.doc.numPages}`;
  $('page-canvas').setAttribute('aria-label',
    `Page ${app.currentPage} sur ${app.doc.numPages} de ${app.doc.title}, ${pageStatusLabel(state)}`);
  $('fs-prev').disabled = app.currentPage <= 1;
  $('fs-next').disabled = app.currentPage >= app.doc.numPages;
}

async function setPageState(page, state) {
  const previous = app.states.get(page);
  try {
    if (state) {
      app.states.set(page, state);
      await dbPutState(app.doc.id, page, state);
    } else {
      app.states.delete(page);
      await dbDeleteState(app.doc.id, page);
    }
  } catch (err) {
    console.error(err);
    if (previous) app.states.set(page, previous);
    else app.states.delete(page);
    toast('Impossible d\'enregistrer : le stockage de l\'appareil est peut-être plein.', 6000);
  }
  updateReaderUi();
}

async function markCurrentAsRead() {
  if (!app.doc) return;
  const wasRead = app.states.get(app.currentPage) === 'read';
  await setPageState(app.currentPage, 'read');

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
      Boolean(app.session) && Number(chip.dataset.session) === app.session.target);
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

async function startSession(target) {
  if (!app.doc) return;
  app.session = { target, done: 0 };
  updateSessionUi();
  const resume = firstUnreadPage(app.doc.numPages, app.states);
  if (resume && resume !== app.currentPage) {
    await goToPage(resume);
  }
  toast(`Petite session de ${target} page${target > 1 ? 's' : ''}. Bonne lecture !`);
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
    await dbPutStatesRange(app.doc.id, start, end, state);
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
      cell.className = 'map-cell'
        + (state === 'read' ? ' is-read' : state === 'reread' ? ' is-reread' : '')
        + (page === app.currentPage ? ' is-current' : '');
      cell.textContent = page;
      cell.setAttribute('aria-label',
        `Page ${page}, ${pageStatusLabel(state).replace(/^[✓🔖] /, '')}`);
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
  setTimeout(renderCurrentPage, 120);
}

async function exitFullscreen() {
  document.body.classList.remove('immersive');
  $('fs-controls').hidden = true;
  clearTimeout(app.fsHideTimer);
  if (isNativeFullscreen()) {
    await document.exitFullscreen().catch(() => {});
  }
  setTimeout(renderCurrentPage, 120);
}

document.addEventListener('fullscreenchange', () => {
  if (isNativeFullscreen()) {
    showFsControls();
  } else if (!isImmersive()) {
    $('fs-controls').hidden = true;
  }
  setTimeout(renderCurrentPage, 120);
});


/* ============================================================
   Sauvegarde et restauration de la progression
   Format JSON : aucun PDF, seulement titres, nombres de pages,
   états de pages et dernière page. Réassociation par
   titre normalisé + nombre de pages.
   ============================================================ */

const normalizeTitle = (title) => String(title || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/\s+/g, ' ').trim();

async function exportBackup() {
  const [docs, allStates] = await Promise.all([dbGetAllDocs(), dbGetAllStates()]);
  if (!docs.length) {
    toast('Ta bibliothèque est vide : rien à sauvegarder pour l\'instant.', 5000);
    return;
  }
  const statesByDoc = new Map();
  for (const st of allStates) {
    if (!statesByDoc.has(st.docId)) statesByDoc.set(st.docId, []);
    statesByDoc.get(st.docId).push({ page: st.page, state: st.state });
  }
  const backup = {
    app: 'lecture-page-par-page',
    type: 'progress-backup',
    version: 1,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    documents: docs.map((doc) => ({
      title: doc.title,
      numPages: doc.numPages,
      lastPage: doc.lastPage || 1,
      states: (statesByDoc.get(doc.id) || []).sort((a, b) => a.page - b.page),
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
  const used = new Set();
  const restored = [];
  const missing = [];

  for (const saved of backup.documents) {
    if (!saved || typeof saved.title !== 'string'
        || !Number.isInteger(saved.numPages) || !Array.isArray(saved.states)) {
      continue;
    }
    const match = docs.find((doc) => !used.has(doc.id)
      && doc.numPages === saved.numPages
      && normalizeTitle(doc.title) === normalizeTitle(saved.title));
    if (!match) {
      missing.push(saved);
      continue;
    }
    used.add(match.id);
    // Remplacer les états existants par ceux de la sauvegarde.
    await dbDeleteStatesForDoc(match.id);
    const validStates = saved.states.filter((st) => st
      && Number.isInteger(st.page) && st.page >= 1 && st.page <= match.numPages
      && (st.state === 'read' || st.state === 'reread'));
    for (const st of validStates) {
      await dbPutState(match.id, st.page, st.state);
    }
    if (Number.isInteger(saved.lastPage)) {
      match.lastPage = Math.min(Math.max(1, saved.lastPage), match.numPages);
      await dbPutDoc(match);
    }
    if (app.doc && app.doc.id === match.id) {
      app.states = new Map(validStates.map((st) => [st.page, st.state]));
      updateReaderUi();
    }
    restored.push({ title: match.title, count: validStates.length });
  }

  await renderLibrary();

  let html = '';
  if (restored.length) {
    html += '<p>✅ Progression restaurée pour :</p><ul>'
      + restored.map((r) => `<li><strong>${escapeHtml(r.title)}</strong> — ${r.count} page${r.count > 1 ? 's' : ''} marquée${r.count > 1 ? 's' : ''}</li>`).join('')
      + '</ul>';
  }
  if (missing.length) {
    html += '<p>📚 Ces livres de la sauvegarde ne sont pas encore dans ta bibliothèque. '
      + 'Importe d\'abord leur PDF (avec le même titre), puis réimporte la sauvegarde :</p><ul>'
      + missing.map((m) => `<li><strong>${escapeHtml(m.title)}</strong> (${m.numPages} pages)</li>`).join('')
      + '</ul>';
  }
  if (!restored.length && !missing.length) {
    html = '<p>La sauvegarde ne contenait aucun livre exploitable.</p>';
  }
  showBackupResult('Import de la sauvegarde', html);
}

async function shareApp() {
  const url = window.location.href.split('#')[0];
  const data = {
    title: 'Lecture page par page',
    text: 'Un gros livre PDF, une page à la fois : marque tes pages lues et reprends toujours au bon endroit. Gratuit, sans compte, hors ligne.',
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
        toast('L\'import de la sauvegarde a échoué, ta progression actuelle est intacte.', 6000);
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
    await setPageState(app.currentPage, null);
    toast(`Page ${app.currentPage} démarquée.`);
  });
  $('btn-reread').addEventListener('click', async () => {
    await setPageState(app.currentPage, 'reread');
    toast(`Page ${app.currentPage} mise « à relire ».`);
  });
  $('btn-range').addEventListener('click', markRangeDialog);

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
  bindEvents();
  initInstallUi();
  await renderLibrary();

  if ('serviceWorker' in navigator) {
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
