// Lecture page par page — PWA personnelle, 100 % locale.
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
  $('library-empty').hidden = docs.length > 0;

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
        <button class="btn btn-outline btn-icon" data-action="rename" aria-label="Renommer">✎</button>
        <button class="btn btn-outline btn-icon" data-action="delete" aria-label="Supprimer">🗑</button>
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

async function importFiles(fileList) {
  const files = [...fileList].filter(
    (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
  if (!files.length) {
    toast('Choisis un fichier PDF.');
    return;
  }

  let imported = 0;
  for (const file of files) {
    try {
      toast(`Ajout de « ${file.name} »…`, 15000);
      const buffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({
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
      await pdf.destroy();
      await dbPutDoc(doc);
      imported += 1;
    } catch (err) {
      console.error(err);
      toast(`Impossible d'ajouter « ${file.name} » (PDF protégé ou illisible ?).`, 5000);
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
    console.error(err);
    toast('Impossible d\'ouvrir ce PDF.', 5000);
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
  $('fs-prev').disabled = app.currentPage <= 1;
  $('fs-next').disabled = app.currentPage >= app.doc.numPages;
}

async function setPageState(page, state) {
  if (state) {
    app.states.set(page, state);
    await dbPutState(app.doc.id, page, state);
  } else {
    app.states.delete(page);
    await dbDeleteState(app.doc.id, page);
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
  if (!standalone && !app.deferredInstall) {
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
    if (event.target.matches('input, textarea')) return;
    if (event.key === 'ArrowRight') goToPage(app.currentPage + 1);
    if (event.key === 'ArrowLeft') goToPage(app.currentPage - 1);
  });
}

/* ============================================================
   Démarrage
   ============================================================ */

async function init() {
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
