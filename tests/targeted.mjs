import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import crypto from 'node:crypto';
let ROOT = process.env.ROOT;
const CHROME=process.env.CHROME||'/usr/bin/chromium';
let pass=0,fail=0; const failures=[];
const check=(n,c,x='')=>{c?pass++:(fail++,failures.push(n+' '+x),console.log('FAIL',n,x));};
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.ico':'image/x-icon','.webp':'image/webp','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://x').pathname); if(p.endsWith('/'))p+='index.html';
 const f=path.join(ROOT,p); if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}
 res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(res);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const BASE=`http://127.0.0.1:${server.address().port}/`;
const browser=await puppeteer.launch({executablePath:CHROME,headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=fr-FR']});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const shaA=crypto.createHash('sha256').update(fs.readFileSync('tests/fixtures/livre-a.pdf')).digest('hex');
const shaB=crypto.createHash('sha256').update(fs.readFileSync('tests/fixtures/livre-b.pdf')).digest('hex');
console.log('shaA',shaA.slice(0,12),'shaB',shaB.slice(0,12));

async function newPage(ctx){
  const page=await ctx.newPage(); const errors=[];
  // Suites gardées en français (v1.7.0) : navigateur fr-FR par
  // défaut ; le contexte 23 surcharge navigator.language par page.
  await page.evaluateOnNewDocument(()=>{
    Object.defineProperty(navigator,'language',{get:()=>'fr-FR',configurable:true});
    Object.defineProperty(navigator,'languages',{get:()=>['fr-FR','fr'],configurable:true});
  });
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  return {page,errors};
}
const idbDocs=(page)=>page.evaluate(()=>new Promise((res,rej)=>{
  const r=indexedDB.open('lecture-page-par-page'); r.onsuccess=()=>{const db=r.result;
    const stores=['documents','pageStates','bookmarks'];
    if(db.objectStoreNames.contains('docMeta'))stores.push('docMeta');
    const tx=db.transaction(stores,'readonly');
    const out={meta:[]}; let n=0; const done=()=>{if(++n===stores.length){
      // v1.4.6 : empreinte/dernière page peuvent vivre dans docMeta
      for(const d of out.docs){const m=out.meta.find(x=>x.docId===d.id);
        if(m){if(m.sha256)d.sha256=m.sha256;
          if(Number.isInteger(m.lastPage))d.lastPage=m.lastPage;
          if(typeof m.title==='string')d.title=m.title;}}
      res(out);}};
    tx.objectStore('documents').getAll().onsuccess=e=>{out.docs=e.target.result.map(d=>({id:d.id,title:d.title,numPages:d.numPages,sha256:d.sha256||null,lastPage:d.lastPage||null}));done();};
    tx.objectStore('pageStates').getAll().onsuccess=e=>{out.states=e.target.result;done();};
    tx.objectStore('bookmarks').getAll().onsuccess=e=>{out.bookmarks=e.target.result;done();};
    if(stores.includes('docMeta'))
      tx.objectStore('docMeta').getAll().onsuccess=e=>{out.meta=e.target.result;done();};
  }; r.onerror=()=>rej(r.error);}));

// ===== Contexte 1 : restauration exacte entre doublons =====
{
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/livre-a.pdf','tests/fixtures/livre-b.pdf');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===2);
  let data=await idbDocs(page);
  check('empreintes stockées à l\'import', data.docs.every(d=>d.sha256), JSON.stringify(data.docs));
  check('empreintes = SHA-256 réels', data.docs.some(d=>d.sha256===shaA)&&data.docs.some(d=>d.sha256===shaB));
  // sauvegarde v3 visant le livre B uniquement (page 5 lue, signet)
  const backup={app:'lecture-page-par-page',type:'progress-backup',version:3,appVersion:'v1.2.4',
    exportedAt:new Date().toISOString(),documents:[{title:'Tafseer Demo',numPages:12,sha256:shaB,lastPage:6,
    states:[{page:5,state:'read'}],bookmarks:[{page:5,name:'Cible B'}]}]};
  fs.writeFileSync('tests/fixtures/backup-b.json',JSON.stringify(backup));
  const binput=await page.$('#backup-input'); await binput.uploadFile('tests/fixtures/backup-b.json');
  await sleep(1500);
  data=await idbDocs(page);
  const docB=data.docs.find(d=>d.sha256===shaB), docA=data.docs.find(d=>d.sha256===shaA);
  check('restauration sur le bon exemplaire (B)', data.states.length===1&&data.states[0].docId===docB.id&&data.states[0].page===5, JSON.stringify(data.states));
  check('exemplaire A intact', !data.states.some(s=>s.docId===docA.id));
  check('signet restauré sur B', data.bookmarks.length===1&&data.bookmarks[0].docId===docB.id);
  const dlg=await page.$eval('#backup-result-text',e=>e.textContent);
  check('dialogue restauration OK', dlg.includes('restaurée'), dlg.slice(0,120));
  await page.$$eval('#dialog-backup button',els=>els[0].click()); await sleep(400);

  // sauvegarde v3 empreinte inconnue : ne pas deviner par le titre
  const backupX={...backup,documents:[{title:'Tafseer Demo',numPages:12,sha256:'0'.repeat(64),lastPage:2,states:[{page:1,state:'read'}],bookmarks:[]}]};
  fs.writeFileSync('tests/fixtures/backup-x.json',JSON.stringify(backupX));
  await binput.uploadFile('tests/fixtures/backup-x.json'); await sleep(1500);
  data=await idbDocs(page);
  check('empreinte inconnue : aucune restauration devinée', data.states.length===1);
  const dlgX=await page.$eval('#backup-result-text',e=>e.textContent);
  check('message édition compatible', dlgX.includes('édition compatible'), dlgX.slice(0,160));
  await page.$$eval('#dialog-backup button',els=>els[0].click()); await sleep(400);

  // renommer les deux exemplaires au même titre (cas réel d'ambiguïté)
  await page.evaluate(()=>new Promise((res,rej)=>{const r=indexedDB.open('lecture-page-par-page');
    r.onsuccess=()=>{const db=r.result;const tx=db.transaction('documents','readwrite');const st=tx.objectStore('documents');
      st.getAll().onsuccess=e=>{for(const d of e.target.result){d.title='Tafseer Demo';st.put(d);}};tx.oncomplete=res;tx.onerror=()=>rej(tx.error);};}));
  // ancienne sauvegarde v2 sans empreinte + doublons : ambigu, signalé, rien écrasé
  const backupOld={app:'lecture-page-par-page',type:'progress-backup',version:2,documents:[
    {title:'Tafseer Demo',numPages:12,lastPage:3,states:[{page:1,state:'read'},{page:2,state:'read'}],bookmarks:[]}]};
  fs.writeFileSync('tests/fixtures/backup-old.json',JSON.stringify(backupOld));
  await binput.uploadFile('tests/fixtures/backup-old.json'); await sleep(1500);
  data=await idbDocs(page);
  check('ancienne sauvegarde ambiguë : rien écrasé', data.states.length===1&&data.states[0].page===5);
  const dlgO=await page.$eval('#backup-result-text',e=>e.textContent);
  check('ambiguïté signalée clairement', dlgO.includes('plusieurs livres'), dlgO.slice(0,160));
  await page.$$eval('#dialog-backup button',els=>els[0].click()); await sleep(300);
  check('contexte1 zéro erreur console', errors.length===0, errors.join('|'));
  await ctx.close();
}

// ===== Contexte 2 : document préexistant sans empreinte + ancienne sauvegarde unique =====
{
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/protocole.pdf');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===1);
  // simuler un document d'avant v1.2.4 : retirer l'empreinte
  await page.evaluate(()=>new Promise((res,rej)=>{const r=indexedDB.open('lecture-page-par-page');
    r.onsuccess=()=>{const db=r.result;const tx=db.transaction('documents','readwrite');const st=tx.objectStore('documents');
      st.getAll().onsuccess=e=>{const d=e.target.result[0];delete d.sha256;st.put(d);};tx.oncomplete=res;tx.onerror=()=>rej(tx.error);};}));
  let data=await idbDocs(page);
  check('préexistant sans empreinte (simulation)', data.docs[0].sha256===null);
  // ancienne sauvegarde v1 (sans signets ni empreinte), correspondance unique
  const backupV1={app:'lecture-page-par-page',type:'progress-backup',version:1,documents:[
    {title:'protocole',numPages:6,lastPage:4,states:[{page:1,state:'read'},{page:2,state:'read'},{page:3,state:'reread'}]}]};
  fs.writeFileSync('tests/fixtures/backup-v1.json',JSON.stringify(backupV1));
  const binput=await page.$('#backup-input'); await binput.uploadFile('tests/fixtures/backup-v1.json');
  await sleep(1500);
  data=await idbDocs(page);
  check('ancienne sauvegarde unique restaurée', data.states.length===3, JSON.stringify(data.states));
  check('empreinte calculée paresseusement', !!data.docs[0].sha256);
  await page.$$eval('#dialog-backup button',els=>els[0].click()); await sleep(300);

  // date de sauvegarde : jamais exportée -> rappel ; export -> date ; ancienne -> rappel
  let card=await page.$eval('#backup-last',e=>e.textContent);
  check('rappel aucune sauvegarde', card.includes('Aucune sauvegarde'), card);
  const client=await page.createCDPSession();
  fs.mkdirSync('tests/fixtures/dl2',{recursive:true});
  await client.send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:'tests/fixtures/dl2'});
  await page.evaluate(()=>document.querySelector('#btn-export-backup').click()); await sleep(1500);
  card=await page.$eval('#backup-last',e=>e.textContent);
  check('date affichée après export', card.includes('Dernière sauvegarde'), card);
  await page.evaluate(()=>localStorage.setItem('lppp-last-backup-at',String(Date.now()-40*24*3600*1000)));
  await page.reload({waitUntil:'networkidle0'}); await sleep(800);
  card=await page.$eval('#backup-last',e=>e.textContent);
  check('rappel sauvegarde > 30 jours', card.includes('plus d\'un mois'), card);
  check('contexte2 zéro erreur console', errors.length===0, errors.join('|'));
  await ctx.close();
}

// ===== Contexte 3 : montée de version même origine (OLD_ROOT -> ROOT) =====
{
  ROOT=process.env.OLD_ROOT;
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/livre-a.pdf');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===1);
  await page.$$eval('.doc-card [data-action="resume"]',els=>els[0].click()); await sleep(1500);
  await page.click('#btn-mark-read'); await sleep(700);
  await page.click('#btn-bookmark-page'); await sleep(400);
  await page.type('#bookmark-name','Avant MAJ');
  await page.$$eval('#dialog-bookmark button',els=>els.find(b=>b.value==='save').click()); await sleep(600);
  let data=await idbDocs(page);
  check('ancienne version : données créées', data.states.length===1&&data.bookmarks.length===1);
  // bascule du serveur vers la nouvelle version, même origine
  ROOT=process.env.ROOT;
  await page.evaluate(async()=>{const regs=await navigator.serviceWorker.getRegistrations();
    for(const r of regs) await r.update().catch(()=>{});});
  await sleep(2500);
  await page.reload({waitUntil:'networkidle0'}); await sleep(1500);
  const v=await page.$eval('#app-version',e=>e.textContent.trim());
  const expected=(fs.readFileSync(path.join(process.env.ROOT,'app.js'),'utf8').match(/const APP_VERSION = '(v[\d.]+)'/)||[])[1];
  check('après MAJ version '+expected, v===expected, v);
  data=await idbDocs(page);
  check('progression+signet intacts après MAJ', data.states.length===1&&data.bookmarks.length===1&&data.bookmarks[0].name==='Avant MAJ');
  check('livre toujours en bibliothèque', await page.$$eval('.doc-card',els=>els.length)===1);
  check('contexte3 zéro erreur console', errors.length===0, errors.join('|'));
  await ctx.close();
}

// ===== Contexte 4 : thèmes Clair / Sépia / Nuit (v1.3.0) =====
{
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/protocole.pdf');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===1);
  // bascule nuit depuis la bibliothèque
  await page.click('.library-theme [data-theme-choice="night"]'); await sleep(300);
  let t=await page.evaluate(()=>({theme:document.documentElement.dataset.theme,
    stored:localStorage.getItem('lppp-theme'),
    bg:getComputedStyle(document.body).backgroundColor,
    active:[...document.querySelectorAll('[data-theme-choice="night"]')].every(b=>b.classList.contains('active'))}));
  check('thème nuit appliqué + mémorisé', t.theme==='night'&&t.stored==='night'&&t.active, JSON.stringify(t));
  check('fond nuit sombre', t.bg==='rgb(13, 31, 28)', t.bg);
  // persistance après rechargement
  await page.reload({waitUntil:'networkidle0'}); await sleep(600);
  check('thème nuit restauré au lancement',
    await page.evaluate(()=>document.documentElement.dataset.theme)==='night');
  // lecteur en nuit : page inversée en douceur
  await page.$$eval('.doc-card [data-action="resume"]',els=>els[0].click()); await sleep(1500);
  const filt=await page.$eval('#page-canvas',c=>getComputedStyle(c).filter);
  check('page PDF inversée en nuit', filt.includes('invert'), filt);
  // sépia depuis le lecteur, synchronisé avec la bibliothèque
  await page.click('#view-reader [data-theme-choice="sepia"]'); await sleep(300);
  t=await page.evaluate(()=>({theme:document.documentElement.dataset.theme,
    filt:getComputedStyle(document.querySelector('#page-canvas')).filter,
    libActive:document.querySelector('.library-theme [data-theme-choice="sepia"]').classList.contains('active')}));
  check('thème sépia + page teintée + sélecteurs synchronisés',
    t.theme==='sepia'&&t.filt.includes('sepia')&&t.libActive, JSON.stringify(t));
  // retour clair : aucun filtre
  await page.click('#view-reader [data-theme-choice="light"]'); await sleep(300);
  check('thème clair sans filtre',
    await page.$eval('#page-canvas',c=>getComputedStyle(c).filter)==='none');
  // surlignage visible en nuit (blend normal, fond jaune)
  await page.click('#view-reader [data-theme-choice="night"]'); await sleep(300);
  await page.click('#btn-search'); await sleep(500);
  await page.type('#search-input','protocole');
  await page.$$eval('#search-form button',els=>els[0].click()); await sleep(2500);
  const items=await page.$$('.reference-item');
  if(items.length){ await items[0].click(); await sleep(1200); }
  const hl=await page.evaluate(()=>{const h=document.querySelector('.search-highlight');
    return h?{blend:getComputedStyle(h).mixBlendMode,bg:getComputedStyle(h).backgroundColor}:null;});
  check('surlignage présent et visible en nuit', !!hl&&hl.blend==='normal', JSON.stringify(hl));
  // icônes du manifeste accessibles
  const iconsOk=await page.evaluate(async()=>{
    const m=await (await fetch('manifest.webmanifest')).json();
    for(const i of m.icons){ const r=await fetch(i.src); if(!r.ok) return false; }
    return m.icons.length>=3;});
  check('icônes manifeste accessibles', iconsOk);
  check('contexte4 zéro erreur console', errors.length===0, errors.join('|'));
  await ctx.close();
}


// ===== Contexte 5 : recherche arabe robuste (v1.3.1) =====
// Cas réel : « بسم » sans résultat dans un Tafsir traduit dont les
// versets arabes sont cités dans des lignes anglaises.
{
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/arabe.pdf');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===1);
  await page.$$eval('.doc-card [data-action="resume"]',els=>els[0].click()); await sleep(1500);
  const search=async(q)=>{
    await page.evaluate(()=>{const d=document.querySelector('#dialog-reference');
      if(d.open)d.close();});
    await sleep(200);
    await page.$eval('#btn-search',e=>e.click()); await sleep(400);
    await page.$eval('#search-input',e=>{e.value='';});
    await page.type('#search-input',q);
    await page.$$eval('#search-form button',els=>els[0].click());
    await page.waitForFunction(()=>/occurrence|Aucun résultat/.test(
      document.querySelector('#reference-status').textContent),{timeout:20000});
    await sleep(300);
    return page.evaluate(()=>({
      status:document.querySelector('#reference-status').textContent,
      items:[...document.querySelectorAll('.reference-item')].map(e=>e.textContent),
      empty:document.querySelector('.reference-empty')?.textContent||'',
    }));
  };
  // بسم : vocalisé, présentation, ligature ﷽, glyphes séparés,
  // ordre visuel inversé, tatweel + lettres espacées = 6 pages.
  let r=await search('بسم');
  check('arabe بسم trouvé sur les 6 pages', /sur 6 pages/.test(r.status), r.status);
  check('arabe بسم occurrences (tatweel+espacé page 6)',
    r.items.length===6, JSON.stringify(r.items).slice(0,200));
  // surlignage sur la page des glyphes séparés (page 4)
  await page.$$eval('.reference-item',els=>{
    const it=els.find(e=>e.textContent.includes('Page 4')); it.click();});
  await sleep(1500);
  let hl=await page.$$eval('.search-highlight',els=>els.map(e=>({
    left:parseFloat(e.style.left),width:parseFloat(e.style.width)})));
  check('surlignage arabe glyphes séparés', hl.length>=1&&hl[0].width>10,
    JSON.stringify(hl));
  // surlignage de la ligature ﷽ (page 3)
  r=await search('الرحيم');
  check('ligature ﷽ développée (الرحيم page 3)',
    r.items.some(t=>t.includes('Page 3')), JSON.stringify(r.items).slice(0,200));
  await page.$$eval('.reference-item',els=>els[0].click()); await sleep(1500);
  hl=await page.$$eval('.search-highlight',els=>els.length);
  check('surlignage sur la ligature', hl>=1, String(hl));
  // variantes : ة cherchée en ه, ى cherchée en ي
  r=await search('مدرسه');
  check('variante ة/ه', r.items.some(t=>t.includes('Page 6')), r.status);
  r=await search('علي');
  check('variante ى/ي', r.items.some(t=>t.includes('Page 6')), r.status);
  // latin inchangé : Deaf une fois par page, pas d'explosion
  r=await search('Deaf');
  check('latin Deaf toujours 6 occurrences / 6 pages',
    /^6 occurrences sur 6 pages/.test(r.status), r.status);
  // aucun résultat arabe : conseil adapté, pas « sans accent »
  r=await search('قمر');
  check('message aucun résultat adapté à l\'arabe',
    r.empty.includes('harakat')&&!r.empty.includes('sans accent'), r.empty);
  check('contexte5 zéro erreur console', errors.length===0, errors.join('|'));
  await ctx.close();
}

// ===== Contexte 6 : arabe en glyphes PUA non extractible (v1.3.1) =====
{
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/pua.pdf');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===1);
  await page.$$eval('.doc-card [data-action="resume"]',els=>els[0].click()); await sleep(1500);
  await page.click('#btn-search'); await sleep(400);
  await page.type('#search-input','بسم');
  await page.$$eval('#search-form button',els=>els[0].click());
  await page.waitForFunction(()=>/Aucun résultat/.test(
    document.querySelector('#reference-status').textContent),{timeout:20000});
  await sleep(300);
  const empty=await page.$eval('.reference-empty',e=>e.textContent).catch(()=>'');
  check('message honnête glyphes non extractibles',
    empty.includes("n'est pas du texte que l'application peut lire"),
    empty);
  check('contexte6 zéro erreur console', errors.length===0, errors.join('|'));
  await ctx.close();
}


// ===== Contexte 7 : formats images/TXT/MD/DOCX (v1.4.0) =====
{
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  const requests=[];
  page.on('request',r=>requests.push(r.url()));
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  // PDF seul : aucun module de format chargé
  await input.uploadFile('tests/fixtures/protocole.pdf');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===1);
  check('chargement paresseux : PDF sans marked/mammoth/DOMPurify',
    !requests.some(u=>/marked|mammoth|dompurify/.test(u)), requests.join(','));
  // rejets propres
  await input.uploadFile('tests/fixtures/ancien.doc','tests/fixtures/tableur.xlsx','tests/fixtures/hostile.docx');
  await sleep(1800);
  check('formats interdits/hostiles rejetés sans ajout',
    await page.$$eval('.doc-card',els=>els.length)===1);
  const toastText=await page.$eval('#toast',e=>e.textContent);
  check('message de rejet clair', /macro|Excel|Word|convertis/i.test(toastText), toastText);
  // import des 4 formats (images désordonnées : tri naturel attendu)
  await input.uploadFile('tests/fixtures/images/page-10.png','tests/fixtures/images/page-1.png',
    'tests/fixtures/images/page-2.png','tests/fixtures/livre.txt',
    'tests/fixtures/livre.md','tests/fixtures/livre.docx','tests/fixtures/accents.txt');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===6,{timeout:30000});
  const cards=await page.$$eval('.doc-card',els=>els.map(e=>e.textContent.replace(/\s+/g,' ')));
  check('bibliothèque multi-formats + badges',
    cards.some(t=>t.includes('Images'))&&cards.some(t=>t.includes('Texte'))
    &&cards.some(t=>t.includes('Markdown'))&&cards.some(t=>t.includes('Word')),
    cards.join(' | ').slice(0,300));
  check('modules chargés seulement à l\'import des formats',
    requests.some(u=>u.includes('marked'))&&requests.some(u=>u.includes('mammoth')));
  let data=await page.evaluate(()=>new Promise((res,rej)=>{
    const r=indexedDB.open('lecture-page-par-page'); r.onsuccess=()=>{
      const db=r.result; const tx=db.transaction(['documents','derivedPages','derivedAssets'],'readonly');
      const out={}; let n=0; const done=()=>{if(++n===3)res(out);};
      tx.objectStore('documents').getAll().onsuccess=e=>{out.docs=e.target.result.map(d=>({title:d.title,format:d.format||'pdf',numPages:d.numPages,paginationVersion:d.paginationVersion||null,sha256:!!d.sha256,outline:(d.outline||[]).length}));done();};
      tx.objectStore('derivedPages').getAll().onsuccess=e=>{out.pages=e.target.result.map(p=>({page:p.page,words:(p.text.match(/\S+/g)||[]).length,assetId:p.assetId||null}));done();};
      tx.objectStore('derivedAssets').getAll().onsuccess=e=>{out.assets=e.target.result.length;done();};
    }; r.onerror=()=>rej(r.error);}));
  console.log('formats docs:',JSON.stringify(data.docs));
  const imgDoc=data.docs.find(d=>d.format==='images');
  check('livre images : 3 pages, empreinte d\'ensemble', !!imgDoc&&imgDoc.numPages===3&&imgDoc.sha256);
  check('pages dérivées + assets stockés', data.pages.length>20&&data.assets>=4,
    `pages=${data.pages.length} assets=${data.assets}`);
  check('pagination stable bornée (~450 mots)',
    data.pages.filter(p=>!p.assetId).every(p=>p.words<=760),
    JSON.stringify(data.pages.map(p=>p.words)));
  check('sommaires MD/DOCX présents',
    data.docs.filter(d=>['md','docx'].includes(d.format)).every(d=>d.outline>=2),
    JSON.stringify(data.docs));

  const openCard=async(needle)=>{
    await page.evaluate((n)=>{
      const card=[...document.querySelectorAll('.doc-card')]
        .find(e=>e.textContent.includes(n));
      card.querySelector('[data-action="resume"]').click();
    },needle);
    await sleep(1600);
  };
  const search=async(q)=>{
    await page.evaluate(()=>{const d=document.querySelector('#dialog-reference');
      if(d.open)d.close();});
    await sleep(200);
    await page.$eval('#btn-search',e=>e.click()); await sleep(400);
    await page.$eval('#search-input',e=>{e.value='';});
    await page.type('#search-input',q);
    await page.$$eval('#search-form button',els=>els[0].click());
    await page.waitForFunction(()=>/occurrence|Aucun résultat|images de pages/.test(
      document.querySelector('#reference-status').textContent
      +(document.querySelector('.reference-empty')?.textContent||'')),{timeout:20000});
    await sleep(300);
    return page.evaluate(()=>({
      status:document.querySelector('#reference-status').textContent,
      items:[...document.querySelectorAll('.reference-item')].map(e=>e.textContent),
      empty:document.querySelector('.reference-empty')?.textContent||'',
    }));
  };

  // Images : lecture, signet, carte, session, recherche honnête
  await openCard('Images');
  check('lecteur images page affichée',
    await page.$eval('#image-page',e=>!e.hidden&&e.naturalWidth>0));
  check('ordre naturel page 1 d\'abord',
    (await page.$eval('#image-page',e=>e.alt)).includes('Page 1'));
  await page.click('#btn-bookmark-page'); await sleep(400);
  await page.type('#bookmark-name','Photo repère');
  await page.$$eval('#dialog-bookmark button',els=>els.find(b=>b.value==='save').click());
  await sleep(500);
  await page.$$eval('[data-session="1"]',els=>els[0].click()); await sleep(400);
  await page.click('#btn-mark-read'); await sleep(900);
  const sessionDone=await page.evaluate(()=>document.querySelector('#dialog-session').open);
  check('session 1 page sur livre images', sessionDone);
  await page.$$eval('#dialog-session button',els=>els.find(b=>b.value==='continue').click());
  await sleep(400);
  let r=await search('بسم');
  check('recherche images : message honnête', r.empty.includes('images de pages'), r.empty);
  await page.evaluate(()=>document.querySelector('#dialog-reference').close());
  await page.click('#btn-open-map'); await sleep(500);
  check('carte livre images 3 cellules',
    await page.$$eval('.map-cell',els=>els.length)===3);
  await page.click('#btn-back-library').catch(()=>{});
  await page.evaluate(()=>{document.querySelector('#btn-map-back').click();});
  await sleep(500);
  await page.click('#btn-back-library'); await sleep(600);

  // TXT : recherche accent + arabe, surlignage DOM
  await openCard('livre');
  // ouvrir précisément le TXT par badge
  await page.click('#btn-back-library'); await sleep(500);
  await page.evaluate(()=>{
    const card=[...document.querySelectorAll('.doc-card')]
      .find(e=>e.querySelector('.format-badge')?.textContent==='Texte'
        && e.textContent.includes('livre'));
    card.querySelector('[data-action="resume"]').click();});
  await sleep(1400);
  check('lecteur TXT page HTML',
    await page.$eval('#derived-page',e=>!e.hidden&&e.textContent.includes('zebreunique')));
  r=await search('cafe');
  check('recherche TXT insensible aux accents', r.items.length>=1, r.status);
  await page.$$eval('.reference-item',els=>els[0].click()); await sleep(900);
  check('surlignage DOM TXT',
    await page.$$eval('.derived-highlight',els=>els.length)>=1);
  r=await search('بسم');
  check('recherche arabe TXT vocalisé', r.items.length>=1, r.status);
  await page.evaluate(()=>document.querySelector('#dialog-reference').close());
  await page.click('#btn-back-library'); await sleep(600);

  // Markdown : rendu, XSS neutralisé, sommaire, recherche
  await page.evaluate(()=>{
    const card=[...document.querySelectorAll('.doc-card')]
      .find(e=>e.querySelector('.format-badge')?.textContent==='Markdown');
    card.querySelector('[data-action="resume"]').click();});
  await sleep(1600);
  const mdState=await page.evaluate(()=>({
    text:document.querySelector('#derived-page').textContent,
    xss:window.__xss===true,
    scripts:document.querySelectorAll('#derived-page script').length,
    externalImgs:[...document.querySelectorAll('#derived-page img')]
      .filter(i=>/^https?:/.test(i.getAttribute('src')||'')).length,
    outlineHidden:document.querySelector('#btn-outline').hidden,
  }));
  check('Markdown rendu sans XSS ni ressource externe',
    mdState.text.includes('markdownunique')&&!mdState.xss
    &&mdState.scripts===0&&mdState.externalImgs===0, JSON.stringify(mdState).slice(0,200));
  check('sommaire Markdown visible', !mdState.outlineHidden);
  r=await search('markdownunique');
  check('recherche Markdown', r.items.length>=1, r.status);
  await page.$$eval('.reference-item',els=>els[0].click()); await sleep(900);
  check('surlignage DOM Markdown',
    await page.$$eval('.derived-highlight',els=>els.length)>=1);
  await page.click('#btn-back-library'); await sleep(600);

  // DOCX : rendu, image extraite, sommaire, recherche arabe, thèmes
  await page.evaluate(()=>{
    const card=[...document.querySelectorAll('.doc-card')]
      .find(e=>e.querySelector('.format-badge')?.textContent==='Word');
    card.querySelector('[data-action="resume"]').click();});
  await sleep(1800);
  check('lecteur DOCX page HTML',
    await page.$eval('#derived-page',e=>!e.hidden&&e.textContent.includes('wordunique')));
  r=await search('بسم');
  check('recherche arabe DOCX', r.items.length>=1, r.status);
  await page.evaluate(()=>document.querySelector('#dialog-reference').close());
  // aller à la page de l'image via recherche du chapitre deux puis navigation
  const docxImg=await page.evaluate(async()=>{
    const total=Number(document.querySelector('#goto-input').max);
    for(let p=1;p<=total;p++){
      document.querySelector('#goto-input').value=p;
      document.querySelector('#goto-form').requestSubmit();
      await new Promise(r=>setTimeout(r,450));
      const img=document.querySelector('#derived-page img[data-asset-id]');
      if(img&&img.src.startsWith('blob:')) return {page:p,ok:img.naturalWidth>0};
    }
    return {page:0,ok:false};
  });
  check('image DOCX extraite et affichée (blob local)', docxImg.ok, JSON.stringify(docxImg));
  await page.click('#view-reader [data-theme-choice="night"]'); await sleep(400);
  check('thème nuit sur page dérivée',
    await page.evaluate(()=>document.documentElement.dataset.theme)==='night');
  await page.click('#view-reader [data-theme-choice="sepia"]'); await sleep(300);
  await page.click('#view-reader [data-theme-choice="light"]'); await sleep(300);
  await page.click('#btn-back-library'); await sleep(600);

  // Sauvegarde v4 d'un livre non-PDF puis restauration après effacement
  const client=await page.createCDPSession();
  fs.mkdirSync('tests/fixtures/dl',{recursive:true});
  await client.send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:'tests/fixtures/dl'});
  for(const f of fs.readdirSync('tests/fixtures/dl')) fs.unlinkSync('tests/fixtures/dl/'+f);
  await page.evaluate(()=>document.querySelector('#btn-export-backup').click()); await sleep(1600);
  const dl=fs.readdirSync('tests/fixtures/dl');
  const backup=dl.length?JSON.parse(fs.readFileSync('tests/fixtures/dl/'+dl[0],'utf8')):null;
  check('sauvegarde v4 avec formats',
    !!backup&&backup.version===4
    &&backup.documents.some(d=>d.format==='docx'&&d.paginationVersion===1)
    &&backup.documents.some(d=>d.format==='images'),
    backup?JSON.stringify(backup.documents.map(d=>d.format)):'absente');
  // effacer la progression du DOCX en base, restaurer, vérifier
  await page.evaluate(()=>new Promise((res,rej)=>{
    const r=indexedDB.open('lecture-page-par-page'); r.onsuccess=()=>{
      const db=r.result; const tx=db.transaction(['documents','pageStates'],'readwrite');
      tx.objectStore('documents').getAll().onsuccess=e=>{
        const docx=e.target.result.find(d=>d.format==='docx');
        const st=tx.objectStore('pageStates');
        st.put({docId:docx.id,page:2,state:'read'});
      };
      tx.oncomplete=res; tx.onerror=()=>rej(tx.error);};}));
  const binput=await page.$('#backup-input');
  await binput.uploadFile('tests/fixtures/dl/'+dl[0]); await sleep(1800);
  const dlg=await page.$eval('#backup-result-text',e=>e.textContent);
  check('restauration sauvegarde multi-formats', dlg.includes('restaurée'), dlg.slice(0,160));
  await page.$$eval('#dialog-backup button',els=>els[0].click()); await sleep(400);
  // suppression atomique du livre images (pages+assets orphelins interdits)
  await page.evaluate(()=>{
    const card=[...document.querySelectorAll('.doc-card')]
      .find(e=>e.querySelector('.format-badge')?.textContent==='Images');
    card.querySelector('[data-action="delete"]').click();});
  await sleep(500);
  await page.$$eval('#dialog-delete button',els=>els.find(b=>b.value==='ok').click());
  await sleep(900);
  const orphans=await page.evaluate(()=>new Promise((res,rej)=>{
    const r=indexedDB.open('lecture-page-par-page'); r.onsuccess=()=>{
      const db=r.result; const tx=db.transaction(['documents','derivedPages','derivedAssets'],'readonly');
      const out={}; let n=0; const done=()=>{if(++n===3)res(out);};
      tx.objectStore('documents').getAll().onsuccess=e=>{out.ids=new Set(e.target.result.map(d=>d.id));done();};
      tx.objectStore('derivedPages').getAll().onsuccess=e=>{out.pages=e.target.result;done();};
      tx.objectStore('derivedAssets').getAll().onsuccess=e=>{out.assets=e.target.result;done();};
    }; r.onerror=()=>rej(r.error);}).then(o=>({
      pages:o.pages.filter(p=>!o.ids.has(p.docId)).length,
      assets:o.assets.filter(a=>!o.ids.has(a.docId)).length})));
  check('suppression sans orphelins dérivés', orphans.pages===0&&orphans.assets===0,
    JSON.stringify(orphans));
  check('contexte7 zéro erreur console', errors.length===0, errors.join('|'));
  await ctx.close();
}


// ===== Contexte 8 : grand nettoyage v1.4.1 =====
{
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  await page.setViewport({width:320,height:700,isMobile:true,hasTouch:true});
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/livre.txt');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===1);
  let toast=await page.$eval('#toast',e=>e.textContent);
  check('v1.4.1 import résumé succès', /1 document ajouté/.test(toast), toast);
  await input.uploadFile('tests/fixtures/livre.txt');
  await sleep(1500);
  toast=await page.$eval('#toast',e=>e.textContent);
  check('v1.4.1 doublon non réimporté',
    await page.$$eval('.doc-card',els=>els.length)===1 && /déjà présent/.test(toast), toast);
  await input.uploadFile('tests/fixtures/images/page-1.png');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===2);
  toast=await page.$eval('#toast',e=>e.textContent);
  check('v1.4.1 image unique toast succès', /1 document ajouté/.test(toast), toast);
  // suppression : libellé générique document + signets
  await page.$$eval('.doc-card [data-action="delete"]',els=>els[0].click());
  await sleep(400);
  const delText=await page.$eval('#dialog-delete',e=>e.textContent);
  check('v1.4.1 suppression dit document/signets',
    delText.includes('Le document, sa progression et ses signets'), delText.slice(0,160));
  await page.$$eval('#dialog-delete button',els=>els.find(b=>b.value!=='ok').click());
  await sleep(300);
  // ouvrir le TXT : libellés sans ambiguïté, session bascule, 320px
  await page.evaluate(()=>{
    const card=[...document.querySelectorAll('.doc-card')]
      .find(e=>e.querySelector('.format-badge')?.textContent==='Texte');
    card.querySelector('[data-action="resume"]').click();});
  await sleep(1400);
  const labels=await page.evaluate(()=>({
    bookmark:document.querySelector('#btn-bookmark-page').textContent,
    rereadList:document.querySelector('#btn-reread-list').textContent,
    reread:document.querySelector('#btn-reread').textContent,
    range:document.querySelector('#btn-range').textContent,
    overflow:document.documentElement.scrollWidth-innerWidth,
  }));
  check('v1.4.1 libellés lecteur sans ambiguïté',
    labels.bookmark.includes('Ajouter un signet')
    &&labels.rereadList.includes('Pages à relire')
    &&labels.reread.includes('Marquer à relire')
    &&labels.range.includes('Marquer une plage'), JSON.stringify(labels));
  check('v1.4.1 lecteur 320px sans débordement', labels.overflow<=0, String(labels.overflow));
  await page.$$eval('[data-session="3"]',els=>els[0].click()); await sleep(400);
  let sess=await page.$eval('#session-progress',e=>({hidden:e.hidden,text:e.textContent}));
  check('v1.4.1 session démarrée', !sess.hidden&&/0\/3/.test(sess.text), JSON.stringify(sess));
  await page.$$eval('[data-session="3"]',els=>els[0].click()); await sleep(400);
  sess=await page.$eval('#session-progress',e=>({hidden:e.hidden}));
  check('v1.4.1 re-cliquer le chip arrête la session', sess.hidden);
  // surlignage dérivé effacé par la fermeture du bandeau
  await page.$eval('#btn-search',e=>e.click()); await sleep(400);
  await page.type('#search-input','zebreunique');
  await page.$$eval('#search-form button',els=>els[0].click());
  await page.waitForFunction(()=>document.querySelectorAll('.reference-item').length>=1);
  await page.$$eval('.reference-item',els=>els[0].click()); await sleep(800);
  const marksBefore=await page.$$eval('.derived-highlight',els=>els.length);
  await page.click('#btn-search-banner-close'); await sleep(300);
  const marksAfter=await page.$$eval('.derived-highlight',els=>els.length);
  check('v1.4.1 bandeau fermé efface surlignage dérivé',
    marksBefore>=1&&marksAfter===0, `${marksBefore}->${marksAfter}`);
  // plein écran : contrôles masqués inertes
  await page.click('#btn-fullscreen'); await sleep(600);
  await page.evaluate(()=>document.querySelector('#page-scroll').click());
  await sleep(300);
  const fs=await page.$eval('#fs-controls',e=>({
    hidden:e.classList.contains('hidden'), inert:e.inert,
    visibility:getComputedStyle(e).visibility,
  }));
  check('v1.4.1 contrôles plein écran masqués inertes',
    fs.hidden&&fs.inert&&fs.visibility==='hidden', JSON.stringify(fs));
  await page.evaluate(()=>document.querySelector('#page-scroll').click());
  await sleep(300);
  await page.click('#fs-exit'); await sleep(500);
  // carte : un seul bouton signets avec compteur
  await page.click('#btn-open-map'); await sleep(500);
  const mapBtns=await page.$$eval('#view-map button',els=>els.map(e=>e.textContent.trim()));
  check('v1.4.1 carte un seul libellé signets',
    mapBtns.filter(t=>t.includes('Signets')).length===1, mapBtns.join('|'));
  await page.click('#btn-map-back'); await sleep(500);
  await page.click('#btn-back-library'); await sleep(600);
  // sauvegarde future refusée
  const fs2=await import('node:fs');
  fs2.writeFileSync('tests/fixtures/backup-future.json', JSON.stringify(
    {app:'lecture-page-par-page',type:'progress-backup',version:99,documents:[]}));
  const binput=await page.$('#backup-input');
  await binput.uploadFile('tests/fixtures/backup-future.json'); await sleep(800);
  toast=await page.$eval('#toast',e=>e.textContent);
  check('v1.4.1 sauvegarde version future refusée', /plus récente/.test(toast), toast);
  // thème nuit : badge lisible (couleur != fond, ratio approché via luminance)
  await page.click('#view-library [data-theme-choice="night"]'); await sleep(300);
  const badge=await page.$eval('.format-badge',e=>{
    const cs=getComputedStyle(e); return {color:cs.color,bg:cs.backgroundColor};});
  check('v1.4.1 badge nuit contraste renforcé',
    badge.color!==badge.bg, JSON.stringify(badge));
  check('contexte8 zéro erreur console', errors.length===0, errors.join('|'));
  await ctx.close();
}


// ===== Contexte 9 : relire depuis le début v1.4.2 =====
{
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/protocole.pdf');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===1);
  await page.$$eval('.doc-card [data-action="resume"]',els=>els[0].click());
  await sleep(1600);
  // signet page 1 (doit survivre au recommencement)
  await page.click('#btn-bookmark-page'); await sleep(400);
  await page.type('#bookmark-name','Départ');
  await page.$$eval('#dialog-bookmark button',els=>els.find(b=>b.value==='save').click());
  await sleep(500);
  // plage 1-5 lues, puis dernière page marquée : bravo
  await page.click('#btn-range'); await sleep(400);
  await page.evaluate(()=>{document.querySelector('#range-from').value=1;
    document.querySelector('#range-to').value=5;});
  await page.$$eval('#dialog-range button',els=>els.find(b=>b.value==='read').click());
  await sleep(700);
  await page.evaluate(()=>{document.querySelector('#goto-input').value=6;
    document.querySelector('#goto-form').requestSubmit();});
  await sleep(900);
  await page.click('#btn-mark-read'); await sleep(700);
  let toast=await page.$eval('#toast',e=>e.textContent);
  check('v1.4.2 bravo dernière page', /Bravo/.test(toast), toast);
  let data=await idbDocs(page);
  check('v1.4.2 livre terminé 6/6', data.states.filter(x=>x.state==='read').length===6,
    JSON.stringify(data.states));
  await page.click('#btn-back-library'); await sleep(700);
  let card=await page.$eval('.doc-card',e=>e.textContent);
  check('v1.4.2 bibliothèque propose Relire 100%',
    card.includes('Relire depuis le début')&&card.includes('100'), card.slice(0,160));
  // confirmation : annuler ne change rien (petit écran + nuit)
  await page.setViewport({width:320,height:700,isMobile:true,hasTouch:true});
  await page.click('#view-library [data-theme-choice="night"]'); await sleep(300);
  await page.$$eval('.doc-card [data-action="resume"]',els=>els[0].click());
  await sleep(500);
  const dlg=await page.evaluate(()=>({open:document.querySelector('#dialog-restart').open,
    text:document.querySelector('#dialog-restart').textContent,
    overflow:document.documentElement.scrollWidth-innerWidth}));
  check('v1.4.2 confirmation claire signets conservés',
    dlg.open&&dlg.text.includes('Recommencer ce document')
    &&dlg.text.includes('démarquées')&&dlg.text.includes('signets sont conservés'),
    dlg.text.slice(0,200));
  check('v1.4.2 dialogue 320px nuit sans débordement', dlg.overflow<=0, String(dlg.overflow));
  await page.$$eval('#dialog-restart button',els=>els.find(b=>b.value!=='ok').click());
  await sleep(500);
  data=await idbDocs(page);
  check('v1.4.2 annulation sans effet', data.states.length===6, JSON.stringify(data.states));
  await page.click('#view-library [data-theme-choice="light"]');
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  await sleep(300);
  // recommencer depuis la bibliothèque
  await page.$$eval('.doc-card [data-action="resume"]',els=>els[0].click());
  await sleep(500);
  await page.$$eval('#dialog-restart button',els=>els.find(b=>b.value==='ok').click());
  await sleep(1600);
  data=await idbDocs(page);
  const reader=await page.evaluate(()=>({page:document.querySelector('#goto-input').value,
    status:document.querySelector('#page-status').textContent,
    toast:document.querySelector('#toast').textContent}));
  check('v1.4.2 recommencé : états effacés, signet conservé',
    data.states.length===0&&data.bookmarks.length===1, JSON.stringify(data));
  check('v1.4.2 reprise page 1 à lire', reader.page==='1'&&reader.status.includes('À lire'),
    JSON.stringify(reader));
  await page.click('#btn-back-library'); await sleep(700);
  card=await page.$eval('.doc-card',e=>e.textContent);
  check('v1.4.2 bibliothèque 0% Reprendre page 1',
    card.includes('0 page')&&/0\s%/.test(card)&&card.includes('Reprendre · page 1'),
    card.slice(0,180));
  // bravo à nouveau via plage complète, puis échec de stockage simulé sur la carte
  await page.$$eval('.doc-card [data-action="resume"]',els=>els[0].click());
  await sleep(1600);
  await page.click('#btn-range'); await sleep(400);
  await page.evaluate(()=>{document.querySelector('#range-from').value=1;
    document.querySelector('#range-to').value=6;});
  await page.$$eval('#dialog-range button',els=>els.find(b=>b.value==='read').click());
  await sleep(800);
  toast=await page.$eval('#toast',e=>e.textContent);
  check('v1.4.2 bravo à nouveau après recommencement (plage)',
    /Livre terminé/.test(toast)&&/Bravo/.test(toast), toast);
  await page.click('#btn-open-map'); await sleep(600);
  const mapLabel=await page.$eval('#btn-map-resume',e=>e.textContent);
  check('v1.4.2 carte propose Relire', mapLabel.includes('Relire depuis le début'), mapLabel);
  await page.evaluate(()=>{window.__origDelete=IDBObjectStore.prototype.delete;
    IDBObjectStore.prototype.delete=function(){throw new Error('échec simulé');};});
  await page.click('#btn-map-resume'); await sleep(500);
  await page.$$eval('#dialog-restart button',els=>els.find(b=>b.value==='ok').click());
  await sleep(900);
  toast=await page.$eval('#toast',e=>e.textContent);
  data=await idbDocs(page);
  check('v1.4.2 échec stockage : progression intacte',
    /Impossible de recommencer/.test(toast)&&data.states.length===6,
    toast+' | '+JSON.stringify(data.states));
  await page.evaluate(()=>{IDBObjectStore.prototype.delete=window.__origDelete;});
  // recommencer depuis la carte (avec un état à-relire injecté : tout doit partir)
  await page.click('#btn-map-resume'); await sleep(500);
  await page.evaluate(()=>new Promise((res,rej)=>{
    const r=indexedDB.open('lecture-page-par-page');
    r.onsuccess=()=>{const db=r.result;
      const tx=db.transaction(['documents','pageStates'],'readwrite');
      tx.objectStore('documents').getAll().onsuccess=e=>{
        tx.objectStore('pageStates').put({docId:e.target.result[0].id,page:2,state:'reread'});};
      tx.oncomplete=()=>res(); tx.onerror=()=>rej(tx.error);};
    r.onerror=()=>rej(r.error);}));
  await page.$$eval('#dialog-restart button',els=>els.find(b=>b.value==='ok').click());
  await sleep(1200);
  data=await idbDocs(page);
  const sessHidden=await page.$eval('#session-progress',e=>e.hidden);
  check('v1.4.2 recommencé depuis la carte : lues et à-relire effacés, signet gardé',
    data.states.length===0&&data.bookmarks.length===1&&sessHidden, JSON.stringify(data));
  // autre format : livre images terminé puis recommencé
  await page.click('#btn-back-library'); await sleep(700);
  await input.uploadFile('tests/fixtures/images/page-1.png',
    'tests/fixtures/images/page-2.png','tests/fixtures/images/page-10.png');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===2);
  await page.evaluate(()=>{const c=[...document.querySelectorAll('.doc-card')]
    .find(e=>e.querySelector('.format-badge')?.textContent==='Images');
    c.querySelector('[data-action="resume"]').click();});
  await sleep(1400);
  await page.click('#btn-range'); await sleep(400);
  await page.evaluate(()=>{document.querySelector('#range-from').value=1;
    document.querySelector('#range-to').value=3;});
  await page.$$eval('#dialog-range button',els=>els.find(b=>b.value==='read').click());
  await sleep(800);
  toast=await page.$eval('#toast',e=>e.textContent);
  check('v1.4.2 bravo livre images', /Bravo/.test(toast), toast);
  await page.click('#btn-back-library'); await sleep(700);
  await page.evaluate(()=>{const c=[...document.querySelectorAll('.doc-card')]
    .find(e=>e.querySelector('.format-badge')?.textContent==='Images');
    c.querySelector('[data-action="resume"]').click();});
  await sleep(500);
  await page.$$eval('#dialog-restart button',els=>els.find(b=>b.value==='ok').click());
  await sleep(1400);
  data=await idbDocs(page);
  const imgDoc=data.docs.find(d=>d.numPages===3);
  check('v1.4.2 images recommencées à zéro',
    !data.states.some(x=>x.docId===imgDoc.id), JSON.stringify(data.states));
  check('contexte9 zéro erreur console (hors échec simulé)',
    errors.filter(e=>!e.includes('échec simulé')).length===0, errors.join('|'));
  await ctx.close();
}


// ===== Contexte 10 : espace utilisé v1.4.3 (estimate simulé) =====
{
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  await page.evaluateOnNewDocument(()=>{
    Object.defineProperty(StorageManager.prototype,'estimate',{
      configurable:true,
      value:async()=>({usage:Math.round(2.5*1024*1024*1024),quota:10*1024*1024*1024}),
    });
  });
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/livre-a.pdf','tests/fixtures/livre.txt',
    'tests/fixtures/images/page-1.png','tests/fixtures/images/page-2.png',
    'tests/fixtures/images/page-10.png');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===3,{timeout:20000});
  await page.waitForFunction(()=>
    document.querySelector('#storage-usage-total').textContent.includes('2,5 Go'),
    {timeout:10000});
  const usage=await page.evaluate(()=>({
    total:document.querySelector('#storage-usage-total').textContent,
    detail:document.querySelector('#storage-usage-detail').textContent,
    note:document.querySelector('.storage-usage-note').textContent,
    cards:[...document.querySelectorAll('.doc-card')].map(c=>({
      badge:c.querySelector('.format-badge').textContent,
      meta:c.querySelector('.doc-meta').textContent.replace(/\s+/g,' '),
    })),
  }));
  console.log('espace v1.4.3:',JSON.stringify(usage));
  check('v1.4.3 total estimé en Go décimale française',
    usage.total.includes('Espace utilisé sur cet appareil : environ 2,5 Go'),usage.total);
  check('v1.4.3 détail documents + application/caches',
    /Documents : environ [\d,]+ (Ko|Mo)/.test(usage.detail)
    &&usage.detail.includes('Application, caches et copie temporaire du navigateur : environ 2,5 Go'),usage.detail);
  check('v1.4.3 note navigateur/Android honnête',
    usage.note.includes('Tout reste sur cet appareil')
    &&usage.note.includes('navigateur compte ce poids')
    &&usage.note.includes('liste Android'),usage.note);
  const pdfCard=usage.cards.find(c=>c.badge==='PDF');
  const imgCard=usage.cards.find(c=>c.badge==='Images');
  const txtCard=usage.cards.find(c=>c.badge==='Texte');
  check('v1.4.3 taille PDF par document (7 114 octets = 6,9 Ko)',
    !!pdfCard&&pdfCard.meta.includes('environ 6,9 Ko'),JSON.stringify(usage.cards));
  check('v1.4.3 taille images par document (assets additionnés)',
    !!imgCard&&imgCard.meta.includes('environ 23 Ko'),JSON.stringify(usage.cards));
  check('v1.4.3 taille texte inclut source + pages dérivées',
    !!txtCard&&/environ (?:[3-9]\d|\d{3}) Ko|environ [\d,]+ Mo/.test(txtCard.meta),
    JSON.stringify(usage.cards));
  const docsBytes=(text)=>{
    const m=text.match(/Documents : environ ([\d,]+) (Ko|Mo|Go)/);
    if(!m)return NaN;
    const mult={Ko:1024,Mo:1024**2,Go:1024**3}[m[2]];
    return parseFloat(m[1].replace(',','.'))*mult;
  };
  const beforeBytes=docsBytes(usage.detail);
  // petit écran + thèmes : aucun débordement du bloc espace
  await page.setViewport({width:320,height:700,isMobile:true,hasTouch:true});
  for(const theme of ['night','sepia','light']){
    await page.click(`#view-library [data-theme-choice="${theme}"]`); await sleep(250);
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    check(`v1.4.3 espace 320px thème ${theme} sans débordement`,overflow<=0,String(overflow));
  }
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  // suppression : dialogue annonce la taille, détail documents diminue
  await page.evaluate(()=>{const c=[...document.querySelectorAll('.doc-card')]
    .find(e=>e.querySelector('.format-badge')?.textContent==='PDF');
    c.querySelector('[data-action="delete"]').click();});
  await sleep(500);
  const deleteText=await page.$eval('#delete-text',e=>e.textContent);
  check('v1.4.3 suppression annonce la taille du document',
    deleteText.includes('environ 6,9 Ko'),deleteText);
  await page.$$eval('#dialog-delete button',els=>els.find(b=>b.value==='ok').click());
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===2);
  await page.waitForFunction((before)=>{
    const text=document.querySelector('#storage-usage-detail').textContent;
    const m=text.match(/Documents : environ ([\d,]+) (Ko|Mo|Go)/);
    if(!m)return false;
    const mult={Ko:1024,Mo:1024**2,Go:1024**3}[m[2]];
    return parseFloat(m[1].replace(',','.'))*mult<before;
  },{timeout:10000},beforeBytes);
  check('v1.4.3 détail documents mis à jour après suppression',true);
  // recommencement : les chiffres restent affichés et cohérents au retour
  await page.evaluate(()=>{const c=[...document.querySelectorAll('.doc-card')]
    .find(e=>e.querySelector('.format-badge')?.textContent==='Images');
    c.querySelector('[data-action="resume"]').click();});
  await sleep(1400);
  await page.click('#btn-range'); await sleep(400);
  await page.evaluate(()=>{document.querySelector('#range-from').value=1;
    document.querySelector('#range-to').value=3;});
  await page.$$eval('#dialog-range button',els=>els.find(b=>b.value==='read').click());
  await sleep(800);
  await page.click('#btn-back-library'); await sleep(700);
  await page.evaluate(()=>{const c=[...document.querySelectorAll('.doc-card')]
    .find(e=>e.querySelector('.format-badge')?.textContent==='Images');
    c.querySelector('[data-action="resume"]').click();});
  await sleep(500);
  await page.$$eval('#dialog-restart button',els=>els.find(b=>b.value==='ok').click());
  await sleep(1400);
  await page.click('#btn-back-library'); await sleep(700);
  const afterRestart=await page.evaluate(()=>({
    total:document.querySelector('#storage-usage-total').textContent,
    detail:document.querySelector('#storage-usage-detail').textContent,
    img:[...document.querySelectorAll('.doc-card')]
      .find(e=>e.querySelector('.format-badge')?.textContent==='Images')?.textContent||'',
  }));
  check('v1.4.3 espace toujours affiché après recommencement',
    afterRestart.total.includes('environ 2,5 Go')
    &&/Documents : environ/.test(afterRestart.detail)
    &&/0\s%/.test(afterRestart.img),JSON.stringify(afterRestart));
  check('contexte10 zéro erreur console',errors.length===0,errors.join('|'));
  await ctx.close();
}

// ===== Contexte 11 : formatage Mo + repli sans storage.estimate =====
{
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  await page.evaluateOnNewDocument(()=>{
    if(sessionStorage.getItem('lppp-no-estimate')){
      Object.defineProperty(navigator,'storage',{
        configurable:true,value:{persist:async()=>false},
      });
    }else{
      Object.defineProperty(StorageManager.prototype,'estimate',{
        configurable:true,
        value:async()=>({usage:Math.round(12.4*1024*1024),quota:1024*1024*1024}),
      });
    }
  });
  await page.goto(BASE,{waitUntil:'networkidle0'});
  await page.waitForFunction(()=>
    document.querySelector('#storage-usage-total').textContent.includes('12 Mo'),
    {timeout:10000});
  const mo=await page.evaluate(()=>({
    total:document.querySelector('#storage-usage-total').textContent,
    detail:document.querySelector('#storage-usage-detail').textContent,
  }));
  check('v1.4.3 formatage Mo sans fausse décimale',
    mo.total.includes('environ 12 Mo')&&mo.detail.includes('Documents : environ 0 octet')
    &&mo.detail.includes('Application, caches et copie temporaire du navigateur : environ 12 Mo'),JSON.stringify(mo));
  await page.evaluate(()=>sessionStorage.setItem('lppp-no-estimate','1'));
  await page.reload({waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/livre-a.pdf');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===1);
  await page.waitForFunction(()=>
    document.querySelector('#storage-usage-detail').textContent.includes('non mesurables'),
    {timeout:10000});
  const fallback=await page.evaluate(()=>({
    total:document.querySelector('#storage-usage-total').textContent,
    detail:document.querySelector('#storage-usage-detail').textContent,
  }));
  check('v1.4.3 repli sans estimate : documents seuls, dit honnêtement',
    fallback.total.includes('environ 6,9 Ko pour tes documents')
    &&fallback.detail.includes('Documents : environ 6,9 Ko')
    &&fallback.detail.includes('non mesurables dans ce navigateur'),
    JSON.stringify(fallback));
  check('contexte11 zéro erreur console',errors.length===0,errors.join('|'));
  await ctx.close();
}


// ===== Contexte 12 : lecteur compact v1.4.4 (géométrie) =====
{
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/livre-a.pdf');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===1);
  await page.click('[data-action="resume"]');
  await page.waitForFunction(()=>!document.querySelector('#view-reader').hidden);
  await sleep(800);
  const measure=()=>page.evaluate(()=>{
    const h=s=>Math.round(document.querySelector(s).getBoundingClientRect().height);
    const top=s=>Math.round(document.querySelector(s).getBoundingClientRect().top);
    const targets=[...document.querySelectorAll('#view-reader button, #view-reader input')]
      .map(e=>e.getBoundingClientRect()).filter(b=>b.width>0&&b.height>0);
    return {
      tools:h('.reader-tools'), pageH:h('#page-scroll'),
      pageBar:h('.page-bar'), action:h('.action-bar'),
      overflow:document.documentElement.scrollWidth-window.innerWidth,
      minTarget:Math.min(...targets.map(b=>Math.round(b.height))),
      sessionTop:top('.options-row .session-segmented'),
      themeTop:top('.options-row .theme-segmented'),
      labelDisplay:getComputedStyle(document.querySelector('.options-label')).display,
      themeNameDisplay:getComputedStyle(document.querySelector('.options-row .theme-name')).display,
      themeAria:[...document.querySelectorAll('.options-row [data-theme-choice]')]
        .map(b=>b.getAttribute('aria-label')),
      labels:[...document.querySelectorAll('.options-label')]
        .map(e=>({t:e.textContent,w:Math.round(e.getBoundingClientRect().width)})),
      names:[...document.querySelectorAll('.options-row .theme-name')]
        .map(e=>({t:e.textContent.trim(),w:Math.round(e.getBoundingClientRect().width)})),
    };
  });
  // 390×844 révisé (libellés visibles) : outils 217 -> ~179 px, page 284 -> ~348 px
  let m=await measure(); console.log('compact 390:',JSON.stringify(m));
  check('v1.4.5 outils compacts 390px (≤200, avant v1.4.3 217)',m.tools<=200,String(m.tools));
  check('v1.4.5 page visible agrandie 390px (≥330, avant v1.4.3 284)',m.pageH>=330,String(m.pageH));
  check('v1.4.4 session puis affichage en deux rangées 390px',
    m.themeTop>m.sessionTop+30,`${m.sessionTop}/${m.themeTop}`);
  check('v1.4.4 libellés et noms de thèmes visibles mobile',
    m.labelDisplay!=='none'&&m.themeNameDisplay!=='none'
    &&m.labels.map(l=>l.t).join('|')==='Petite session|Affichage'
    &&m.labels.every(l=>l.w>0)
    &&m.names.map(n=>n.t).join('|')==='Clair|Sépia|Nuit'
    &&m.names.every(n=>n.w>0)
    &&m.themeAria.join('|')==='Affichage clair|Affichage sépia|Affichage nuit',
    JSON.stringify(m));
  check('v1.4.4 cibles ≥44px et aucun débordement 390px',
    m.minTarget>=44&&m.overflow<=0,JSON.stringify(m));
  // 360×800 révisé : outils 334 -> ~179 px, page 240 -> ~304 px
  await page.setViewport({width:360,height:800,isMobile:true,hasTouch:true});
  await sleep(200); m=await measure(); console.log('compact 360:',JSON.stringify(m));
  check('v1.4.5 outils compacts 360px (≤200, avant v1.4.3 334)',m.tools<=200,String(m.tools));
  check('v1.4.5 page visible agrandie 360px (≥290, avant v1.4.3 240)',m.pageH>=290,String(m.pageH));
  check('v1.4.4 libellés visibles 360px',
    m.labels.every(l=>l.w>0)&&m.names.every(n=>n.w>0),JSON.stringify(m));
  check('v1.4.4 bas compacté 360px (page-bar ≤140, action ≤155)',
    m.pageBar<=140&&m.action<=155,JSON.stringify(m));
  check('v1.4.4 cibles ≥44px et aucun débordement 360px',
    m.minTarget>=44&&m.overflow<=0,JSON.stringify(m));
  // thèmes sépia et nuit à 360px : même géométrie, aucun débordement
  for(const theme of ['sepia','night']){
    await page.click(`.options-row [data-theme-choice="${theme}"]`);
    await sleep(150); m=await measure();
    check(`v1.4.4 thème ${theme} 360px compact sans débordement`,
      m.tools<=200&&m.overflow<=0&&m.minTarget>=44
      &&m.labels.every(l=>l.w>0)&&m.names.every(n=>n.w>0),JSON.stringify(m));
  }
  await page.click('.options-row [data-theme-choice="light"]');
  // 320px : libellés toujours visibles, sans débordement
  await page.setViewport({width:320,height:700,isMobile:true,hasTouch:true});
  await sleep(200); m=await measure(); console.log('compact 320:',JSON.stringify(m));
  check('v1.4.5 320px sans débordement, cibles ≥44px, outils ≤215, libellés visibles',
    m.overflow<=0&&m.minTarget>=44&&m.tools<=215
    &&m.labels.every(l=>l.w>0)&&m.names.every(n=>n.w>0),JSON.stringify(m));
  // police 125 % à 360px
  await page.setViewport({width:360,height:800,isMobile:true,hasTouch:true});
  await page.evaluate(()=>{document.documentElement.style.fontSize='20px';});
  await sleep(200); m=await measure(); console.log('compact 360/125%:',JSON.stringify(m));
  check('v1.4.5 police 125% sans débordement, cibles ≥44px, outils ≤230, libellés visibles',
    m.overflow<=0&&m.minTarget>=44&&m.tools<=230
    &&m.labels.every(l=>l.w>0)&&m.names.every(n=>n.w>0),JSON.stringify(m));
  await page.evaluate(()=>{document.documentElement.style.fontSize='';});
  // v1.4.5 : bouton Sommaire toujours visible, intégré à la rangée
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  await sleep(150); m=await measure();
  const outlineBtn=await page.$eval('#btn-outline',e=>({hidden:e.hidden,
    text:e.textContent.trim(),h:Math.round(e.getBoundingClientRect().height),
    w:Math.round(e.getBoundingClientRect().width)}));
  check('v1.4.5 bouton Sommaire visible sans outline, libellé texte, cible ≥44px',
    !outlineBtn.hidden&&outlineBtn.text.includes('Sommaire')
    &&outlineBtn.h>=44&&outlineBtn.w>0&&m.tools<=200&&m.overflow<=0
    &&m.labels.every(l=>l.w>0),JSON.stringify(outlineBtn)+'/'+m.tools);
  // ordinateur : libellés et noms de thèmes visibles aussi
  await page.setViewport({width:1280,height:800});
  await sleep(400);
  // le changement d'émulation peut recharger la page : rouvrir le document
  if(await page.evaluate(()=>document.querySelector('#view-reader').hidden)){
    await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length>=1);
    await page.click('[data-action="resume"]');
    await page.waitForFunction(()=>!document.querySelector('#view-reader').hidden);
    await sleep(600);
  }
  m=await measure(); console.log('compact desktop:',JSON.stringify(m));
  check('v1.4.4 ordinateur libellés visibles, aucun débordement',
    m.tools>0&&m.labelDisplay!=='none'&&m.themeNameDisplay!=='none'
    &&m.labels.every(l=>l.w>0)&&m.names.every(n=>n.w>0)&&m.overflow<=0,
    JSON.stringify(m));
  check('contexte12 zéro erreur console',errors.length===0,errors.join('|'));
  await ctx.close();
}

// ===== Contexte 13 : bouton Sommaire toujours visible v1.4.5 =====
{
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/livre-a.pdf','tests/fixtures/sommaire.pdf',
    'tests/fixtures/livre.txt','tests/fixtures/livre.md',
    'tests/fixtures/images/page-1.png','tests/fixtures/images/page-2.png');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===5);
  const openByBadge=async(badge,titlePart)=>{
    await page.evaluate((badge,titlePart)=>{
      const card=[...document.querySelectorAll('.doc-card')].find(e=>
        e.querySelector('.format-badge')?.textContent===badge
        &&(!titlePart||e.textContent.includes(titlePart)));
      card.querySelector('[data-action="resume"]').click();
    },badge,titlePart);
    await page.waitForFunction(()=>!document.querySelector('#view-reader').hidden);
    await sleep(1400);
  };
  const outlineState=()=>page.$eval('#btn-outline',e=>({hidden:e.hidden,
    text:e.textContent.trim(),h:Math.round(e.getBoundingClientRect().height)}));
  const clickOutline=async()=>{ await page.click('#btn-outline'); await sleep(900);
    return page.evaluate(()=>({open:document.querySelector('#dialog-reference').open,
      title:document.querySelector('#reference-title').textContent,
      list:document.querySelector('#reference-list').innerText,
      items:document.querySelectorAll('.reference-item').length,
      bookmarksBtn:!document.querySelector('#btn-reference-bookmarks').hidden})); };
  const closeDialog=async()=>{ await page.click('#btn-reference-close'); await sleep(300); };
  const backLibrary=async()=>{ await page.click('#btn-back-library'); await sleep(600); };

  // PDF sans sommaire intégré (cas du Tafseer d'Issiaka)
  await openByBadge('PDF','livre a');
  let st=await outlineState();
  check('v1.4.5 Sommaire visible sur PDF sans outline',
    !st.hidden&&st.text.includes('Sommaire')&&st.h>=44,JSON.stringify(st));
  let dlg=await clickOutline();
  check('v1.4.5 message clair sans sommaire intégré',
    dlg.open&&dlg.list.includes('ne contient pas de sommaire intégré')
    &&dlg.list.includes('signets peuvent te servir de sommaire personnel'),
    JSON.stringify(dlg));
  check('v1.4.5 accès direct aux signets proposé', dlg.bookmarksBtn);
  await page.click('#btn-reference-bookmarks'); await sleep(500);
  dlg=await page.evaluate(()=>({title:document.querySelector('#reference-title').textContent,
    list:document.querySelector('#reference-list').innerText}));
  check('v1.4.5 Voir mes signets ouvre la liste des signets',
    dlg.title.includes('Signets'),JSON.stringify(dlg));
  await closeDialog(); await backLibrary();

  // Images de pages : pas de sommaire, même message
  await openByBadge('Images');
  st=await outlineState();
  check('v1.4.5 Sommaire visible sur images', !st.hidden&&st.h>=44,JSON.stringify(st));
  dlg=await clickOutline();
  check('v1.4.5 message sans sommaire sur images',
    dlg.list.includes('ne contient pas de sommaire intégré'),JSON.stringify(dlg));
  await closeDialog(); await backLibrary();

  // TXT sans titres : pas de sommaire, même message
  await openByBadge('Texte');
  st=await outlineState();
  check('v1.4.5 Sommaire visible sur TXT', !st.hidden&&st.h>=44,JSON.stringify(st));
  dlg=await clickOutline();
  check('v1.4.5 message sans sommaire sur TXT',
    dlg.list.includes('ne contient pas de sommaire intégré'),JSON.stringify(dlg));
  await closeDialog(); await backLibrary();

  // PDF avec sommaire intégré : liste cliquable et navigation
  await openByBadge('PDF','sommaire');
  st=await outlineState();
  check('v1.4.5 Sommaire visible sur PDF avec outline', !st.hidden,JSON.stringify(st));
  dlg=await clickOutline();
  check('v1.4.5 sommaire PDF listé (2 entrées)',
    dlg.items===2&&dlg.list.includes('Chapitre un')&&dlg.list.includes('Chapitre deux'),
    JSON.stringify(dlg));
  await page.$$eval('.reference-item',els=>els[1].click()); await sleep(1000);
  check('v1.4.5 navigation sommaire PDF vers page 4',
    await page.$eval('#goto-input',e=>e.value)==='4');
  await backLibrary();

  // Markdown avec titres : sommaire inchangé
  await openByBadge('Markdown');
  dlg=await clickOutline();
  check('v1.4.5 sommaire Markdown toujours listé', dlg.items>=2,JSON.stringify(dlg));
  await closeDialog();
  check('contexte13 zéro erreur console',errors.length===0,errors.join('|'));
  await ctx.close();
}


// ===== Contexte 14 : espace honnête + docMeta v1.4.6 =====
// Défaut réel (capture d'Issiaka, v1.4.5) : 55 Mo avant lecture,
// 93 Mo après reprise d'un livre de 39 Mo, libellé « Application et
// caches : 43 Mo ». Cause : goToPage réécrivait l'enregistrement
// document (Blob inclus) à chaque page ; LevelDB conservait
// l'ancienne copie. Correction : docMeta léger + usageDetails.
{
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  await page.evaluateOnNewDocument(()=>{
    const MB=1024*1024;
    Object.defineProperty(StorageManager.prototype,'estimate',{
      configurable:true,
      value:async()=>({usage:Math.round(105*MB),quota:10*1024*MB,
        usageDetails:{caches:Math.round(4.4*MB),
          indexedDB:Math.round(100*MB),serviceWorkerRegistrations:0}}),
    });
  });
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/livre-a.pdf');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===1);
  await page.waitForFunction(()=>
    document.querySelector('#storage-usage-detail').textContent
      .includes('Copie temporaire du navigateur'),{timeout:10000});
  const usage=await page.evaluate(()=>({
    total:document.querySelector('#storage-usage-total').textContent,
    detail:document.querySelector('#storage-usage-detail').textContent,
  }));
  console.log('espace v1.4.6:',JSON.stringify(usage));
  check('v1.4.6 total navigateur conservé (105 Mo)',
    usage.total.includes('environ 105 Mo'),usage.total);
  check('v1.4.6 application/caches = caches réels (4,4 Mo), pas le reste',
    usage.detail.includes('Application et caches : environ 4,4 Mo'),usage.detail);
  check('v1.4.6 copie temporaire annoncée comme telle',
    /Copie temporaire du navigateur : environ 100 Mo/.test(usage.detail)
    &&usage.detail.includes('disparaîtra'),usage.detail);
  // lecture : docMeta suit la page, l'enregistrement document n'est
  // pas réécrit (lastPage historique reste à 1, Blob intact)
  await page.$$eval('.doc-card [data-action="resume"]',els=>els[0].click());
  await sleep(1500);
  await page.click('#btn-mark-read'); await sleep(700);
  await page.click('#btn-mark-read'); await sleep(700);
  const idb=await page.evaluate(()=>new Promise((res,rej)=>{
    const r=indexedDB.open('lecture-page-par-page');
    r.onsuccess=()=>{const db=r.result;
      const tx=db.transaction(['documents','docMeta'],'readonly');
      const out={version:db.version};
      tx.objectStore('documents').getAll().onsuccess=e=>{
        out.doc=e.target.result.map(d=>({lastPage:d.lastPage,
          blobSize:d.blob?d.blob.size:0}));};
      tx.objectStore('docMeta').getAll().onsuccess=e=>{out.meta=e.target.result;};
      tx.oncomplete=()=>res(out);};
    r.onerror=()=>rej(r.error);}));
  console.log('docMeta v1.4.6:',JSON.stringify(idb));
  check('v1.4.6 base v4 avec docMeta', idb.version===4,JSON.stringify(idb));
  check('v1.4.6 dernière page dans docMeta (3), document non réécrit (1)',
    idb.meta.length===1&&idb.meta[0].lastPage===3
    &&idb.doc.length===1&&idb.doc[0].lastPage===1&&idb.doc[0].blobSize>0,
    JSON.stringify(idb));
  check('v1.4.6 dernière ouverture dans docMeta',
    Number.isFinite(idb.meta[0].lastOpenedAt),JSON.stringify(idb.meta));
  // rechargement : reprise et progression intactes
  await page.reload({waitUntil:'networkidle0'}); await sleep(1200);
  check('v1.4.6 bibliothèque après rechargement',
    await page.$$eval('.doc-card',els=>els.length)===1);
  await page.$$eval('.doc-card [data-action="resume"]',els=>els[0].click());
  await sleep(1500);
  check('v1.4.6 reprise page 3 après rechargement',
    await page.$eval('#goto-input',e=>e.value)==='3');
  await page.click('#btn-back-library'); await sleep(700);
  // suppression : docMeta part avec le document, aucun orphelin
  await page.evaluate(()=>document.querySelector('.doc-card [data-action="delete"]').click());
  await sleep(500);
  await page.$$eval('#dialog-delete button',els=>els.find(b=>b.value==='ok').click());
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===0);
  const metaLeft=await page.evaluate(()=>new Promise((res,rej)=>{
    const r=indexedDB.open('lecture-page-par-page');
    r.onsuccess=()=>{const tx=r.result.transaction('docMeta','readonly');
      tx.objectStore('docMeta').count().onsuccess=e=>res(e.target.result);};
    r.onerror=()=>rej(r.error);}));
  check('v1.4.6 suppression sans docMeta orphelin', metaLeft===0,String(metaLeft));
  check('contexte14 zéro erreur console',errors.length===0,errors.join('|'));
  await ctx.close();
}



// ===== Contexte 15 : lecteur ordinateur pleine largeur v1.4.7 =====
// Retour réel (photos PC Chrome/Firefox) : hors plein écran, la
// colonne de 780 px laissait l'écran à moitié vide. Vérifie la
// géométrie ordinateur, les thèmes, les dialogues, la
// bibliothèque/carte, la mesure texte et le mobile inchangé.
{
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  await page.setViewport({width:1440,height:900});
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/livre-a.pdf','tests/fixtures/livre.txt');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===2);
  const lib=await page.evaluate(()=>{const v=document.querySelector('#view-library').getBoundingClientRect();
    return {w:Math.round(v.width),overflow:document.documentElement.scrollWidth-innerWidth};});
  check('v1.4.7 bibliothèque ordinateur élargie sans débordement',
    lib.w>=1000&&lib.w<=1160&&lib.overflow<=0,JSON.stringify(lib));
  const openBadge=async badge=>{await page.evaluate(b=>{
      const card=[...document.querySelectorAll('.doc-card')]
        .find(e=>e.querySelector('.format-badge')?.textContent===b);
      card.querySelector('[data-action="resume"]').click();},badge);
    await page.waitForFunction(()=>!document.querySelector('#view-reader').hidden);
    await sleep(900);};
  const geo=()=>page.evaluate(()=>{
    const r=s=>{const e=document.querySelector(s);if(!e||e.hidden)return null;
      const b=e.getBoundingClientRect();
      return {w:Math.round(b.width),h:Math.round(b.height),y:Math.round(b.y)};};
    const targets=[...document.querySelectorAll('#view-reader button, #view-reader input')]
      .map(e=>e.getBoundingClientRect()).filter(b=>b.width>0&&b.height>0);
    const stage=r('.reader-stage');
    return {inner:[innerWidth,innerHeight],view:r('#view-reader'),
      tools:r('.reader-tools'),stage,scroll:r('#page-scroll'),
      canvas:r('#page-canvas'),article:r('#derived-page'),
      controls:r('.reader-controls'),
      overflow:document.documentElement.scrollWidth-innerWidth,
      minTarget:Math.min(...targets.map(b=>Math.round(b.height))),
      share:Math.round(stage.w*stage.h/(innerWidth*innerHeight)*1000)/10,
      labels:[...document.querySelectorAll('.options-label')]
        .map(e=>Math.round(e.getBoundingClientRect().width))};
  });
  await openBadge('PDF');
  for(const [w,h,minView,minPage] of [[1280,800,1180,440],[1440,900,1180,540],
      [1920,1080,1180,720],[1024,768,940,410]]){
    await page.setViewport({width:w,height:h}); await sleep(500);
    const m=await geo(); console.log(`desktop v1.4.7 ${w}x${h}:`,JSON.stringify(m));
    check(`v1.4.7 PDF ${w}x${h} pleine largeur, page haute, libellés, cibles`,
      m.view.w>=minView&&m.view.w<=1280&&m.scroll.h>=minPage
      &&m.tools.h<=125&&m.controls.h<=160&&m.overflow<=0
      &&m.minTarget>=40&&m.labels.every(x=>x>0),JSON.stringify(m));
  }
  await page.setViewport({width:1440,height:900}); await sleep(400);
  for(const theme of ['light','sepia','night']){
    await page.click(`.options-row [data-theme-choice="${theme}"]`); await sleep(200);
    const m=await geo();
    check(`v1.4.7 thème ${theme} ordinateur sans débordement`,
      m.overflow<=0&&m.view.w>=1180&&m.labels.every(x=>x>0),JSON.stringify(m));
  }
  // dialogues recherche / signets / sommaire à la mesure ordinateur
  await page.click('#btn-search'); await sleep(600);
  let dlg=await page.evaluate(()=>{const d=document.querySelector('#dialog-reference');
    const b=d.getBoundingClientRect();
    return {open:d.open,w:Math.round(b.width),overflow:document.documentElement.scrollWidth-innerWidth};});
  check('v1.4.7 dialogue recherche ordinateur élargi',
    dlg.open&&dlg.w>=640&&dlg.w<=760&&dlg.overflow<=0,JSON.stringify(dlg));
  await page.keyboard.press('Escape'); await sleep(300);
  await page.click('#btn-bookmarks'); await sleep(500);
  dlg=await page.evaluate(()=>{const d=document.querySelector('#dialog-reference');
    return {open:d.open,w:Math.round(d.getBoundingClientRect().width)};});
  check('v1.4.7 dialogue signets ordinateur élargi',dlg.open&&dlg.w>=640,JSON.stringify(dlg));
  await page.keyboard.press('Escape'); await sleep(300);
  await page.click('#btn-outline'); await sleep(500);
  dlg=await page.evaluate(()=>{const d=document.querySelector('#dialog-reference');
    return {open:d.open,w:Math.round(d.getBoundingClientRect().width)};});
  check('v1.4.7 dialogue sommaire ordinateur élargi',dlg.open&&dlg.w>=640,JSON.stringify(dlg));
  await page.keyboard.press('Escape'); await sleep(300);
  // carte ordinateur
  await page.click('#btn-open-map'); await sleep(700);
  const map=await page.evaluate(()=>{const v=document.querySelector('#view-map').getBoundingClientRect();
    return {w:Math.round(v.width),overflow:document.documentElement.scrollWidth-innerWidth};});
  check('v1.4.7 carte ordinateur sans régression',
    map.w>=1000&&map.w<=1160&&map.overflow<=0,JSON.stringify(map));
  await page.click('#btn-map-back'); await sleep(600);
  await page.click('#btn-back-library'); await sleep(600);
  // texte : mesure généreuse mais bornée, police adaptée
  await openBadge('Texte');
  const txt=await geo(); console.log('desktop v1.4.7 TXT:',JSON.stringify(txt));
  const font=await page.$eval('#derived-page',e=>parseFloat(getComputedStyle(e).fontSize));
  check('v1.4.7 texte ordinateur mesure 860-960px, police >=17px',
    txt.article.w>=860&&txt.article.w<=960&&font>=17&&txt.overflow<=0,
    JSON.stringify(txt)+'/'+font);
  // mobile strictement inchangé (valeurs v1.4.6)
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  await sleep(600);
  if(await page.evaluate(()=>document.querySelector('#view-reader').hidden)){
    await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length>=1);
    await openBadge('PDF');
  }
  const mob=await geo(); console.log('mobile v1.4.7 inchangé:',JSON.stringify(mob));
  // v1.6.1 : géométrie améliorée (outils ~174, page ~350, tout visible
  // sans chevauchement) — remplace les bornes exactes v1.4.7.
  check('v1.6.1 mobile 390 (outils ≤185, page ≥340, cibles ≥44)',
    mob.tools.h<=185&&mob.scroll.h>=340
    &&mob.minTarget>=44&&mob.overflow<=0,JSON.stringify(mob));
  check('contexte15 zéro erreur console',errors.length===0,errors.join('|'));
  await ctx.close();
}



// ===== Contexte 16 : bibliothèque plus lisible v1.4.8 =====
// Badges colorés par format (libellé toujours écrit), ordre
// existant inchangé, renommage sans réécriture du Blob.
{
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  await page.goto(BASE,{waitUntil:'networkidle0'});
  check('v1.4.8 bibliothèque vide : onboarding visible, aucune carte',
    await page.evaluate(()=>!document.querySelector('#onboarding').hidden
      &&document.querySelectorAll('.doc-card').length===0));
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/livre-a.pdf','tests/fixtures/livre.docx',
    'tests/fixtures/livre.txt','tests/fixtures/livre.md',
    'tests/fixtures/images/page-1.png','tests/fixtures/images/page-2.png',
    'tests/fixtures/images/page-10.png');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===5,{timeout:30000});
  const rgb=(v)=>v.match(/\d+(?:\.\d+)?/g).slice(0,3).map(Number);
  const lum=(v)=>{const c=rgb(v).map(x=>{x/=255;return x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4;});
    return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2];};
  const contrast=(a,b)=>{const x=lum(a),y=lum(b);
    return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);};
  const expected={pdf:'PDF',docx:'Word',txt:'Texte',md:'Markdown',images:'Images'};
  for(const theme of ['light','sepia','night']){
    await page.click(`#view-library [data-theme-choice="${theme}"]`); await sleep(250);
    const badges=await page.$$eval('.format-badge',els=>els.map(e=>({
      text:e.textContent.trim(),cls:e.className,
      bg:getComputedStyle(e).backgroundColor,
      color:getComputedStyle(e).color,
      border:getComputedStyle(e).borderColor,
      w:e.getBoundingClientRect().width,
    })));
    const byClass={};
    for(const b of badges){
      const key=Object.keys(expected).find(k=>b.cls.includes(`format-badge--${k}`));
      if(key)byClass[key]=b;
    }
    console.log(`badges v1.4.8 ${theme}:`,JSON.stringify(badges));
    check(`v1.4.8 badges ${theme} : 5 formats, libellés écrits, couleurs distinctes`,
      Object.keys(byClass).length===5
      &&Object.entries(expected).every(([k,label])=>byClass[k].text===label&&byClass[k].w>0)
      &&new Set(badges.map(b=>b.bg)).size===5
      &&new Set(badges.map(b=>b.color)).size===5,
      JSON.stringify(badges));
    check(`v1.4.8 badges ${theme} : contrastes texte/fond >= 4,5:1`,
      badges.every(b=>contrast(b.color,b.bg)>=4.5),
      badges.map(b=>`${b.text}:${contrast(b.color,b.bg).toFixed(2)}`).join(' '));
  }
  await page.click('#view-library [data-theme-choice="light"]'); await sleep(200);
  // Titres distincts (dont un très long) + ordre historique figé :
  // lastOpenedAt décroissant, comme avant v1.4.8.
  await page.evaluate(()=>new Promise((res,rej)=>{
    const r=indexedDB.open('lecture-page-par-page');
    r.onsuccess=()=>{const db=r.result;
      const tx=db.transaction(['documents','docMeta','pageStates'],'readwrite');
      const names={pdf:'Tafseer As Sadi Volume 1 Juz 1 3',
        docx:'Guide méthodologique pour la préparation et la présentation des travaux universitaires',
        txt:'Notes de cours',md:'Documentation Markdown',images:'Pages photographiées'};
      const order={pdf:5000,docx:4000,txt:3000,md:2000,images:1000};
      tx.objectStore('documents').getAll().onsuccess=e=>{
        for(const d of e.target.result){
          d.title=names[d.format||'pdf'];
          d.addedAt=order[d.format||'pdf'];
          d.lastOpenedAt=order[d.format||'pdf'];
          tx.objectStore('documents').put(d);
          tx.objectStore('docMeta').delete(d.id);
          if((d.format||'pdf')==='images'){
            for(let p=1;p<=d.numPages;p++)
              tx.objectStore('pageStates').put({docId:d.id,page:p,state:'read'});
          }
        }};
      tx.oncomplete=res;tx.onerror=()=>rej(tx.error);};
    r.onerror=()=>rej(r.error);}));
  await page.reload({waitUntil:'networkidle0'}); await sleep(1000);
  const titles=()=>page.$$eval('.doc-card h3',els=>els.map(e=>e.textContent));
  check('v1.4.8 ordre existant inchangé (récemment ouvert d\'abord)',
    JSON.stringify(await titles())===JSON.stringify([
      'Tafseer As Sadi Volume 1 Juz 1 3',
      'Guide méthodologique pour la préparation et la présentation des travaux universitaires',
      'Notes de cours','Documentation Markdown','Pages photographiées']),
    JSON.stringify(await titles()));
  check('v1.4.8 livre terminé : Relire depuis le début conservé',
    await page.evaluate(()=>{const c=[...document.querySelectorAll('.doc-card')]
      .find(e=>e.querySelector('.format-badge')?.textContent==='Images');
      return c.querySelector('[data-action="resume"]').textContent.includes('Relire depuis le début');}));
  // Ouvrir un document plus bas le replace en haut, comme avant.
  await page.evaluate(()=>{const c=[...document.querySelectorAll('.doc-card')]
    .find(e=>e.querySelector('h3').textContent==='Notes de cours');
    c.querySelector('[data-action="resume"]').click();});
  await page.waitForFunction(()=>!document.querySelector('#view-reader').hidden);
  await sleep(900);
  await page.click('#btn-back-library'); await sleep(800);
  check('v1.4.8 document lu récemment replacé en haut (inchangé)',
    (await titles())[0]==='Notes de cours',JSON.stringify(await titles()));
  // Petit écran + police 125 % : badges dans les cartes, aucun débordement.
  await page.setViewport({width:320,height:700,isMobile:true,hasTouch:true});
  await page.evaluate(()=>{document.documentElement.style.fontSize='20px';});
  await sleep(400);
  const small=await page.evaluate(()=>({
    overflow:document.documentElement.scrollWidth-innerWidth,
    badges:[...document.querySelectorAll('.format-badge')].map(e=>{
      const b=e.getBoundingClientRect(),c=e.closest('.doc-card').getBoundingClientRect();
      return {text:e.textContent.trim(),inside:b.left>=c.left&&b.right<=c.right+1,w:b.width};}),
  }));
  check('v1.4.8 320px police 125% : badges lisibles sans débordement',
    small.overflow<=0&&small.badges.length===5
    &&small.badges.every(b=>b.inside&&b.w>0),JSON.stringify(small));
  await page.evaluate(()=>{document.documentElement.style.fontSize='';});
  await page.setViewport({width:1440,height:900}); await sleep(500);
  const desk=await page.evaluate(()=>({
    overflow:document.documentElement.scrollWidth-innerWidth,
    cards:document.querySelectorAll('.doc-card').length,
    badges:[...document.querySelectorAll('.format-badge')].map(e=>e.textContent.trim()),
  }));
  check('v1.4.8 bibliothèque ordinateur : 5 badges, aucun débordement',
    desk.overflow<=0&&desk.cards===5&&desk.badges.length===5,JSON.stringify(desk));
  check('contexte16a zéro erreur console',errors.length===0,errors.join('|'));
  await ctx.close();
}
{
  // Renommage répété d'un gros document : estimate() stable,
  // titre dans docMeta, ancien champ document intact.
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/livre-a.pdf');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===1);
  await page.evaluate(()=>new Promise((res,rej)=>{
    const r=indexedDB.open('lecture-page-par-page');
    r.onsuccess=()=>{const db=r.result;
      const tx=db.transaction(['documents','docMeta'],'readwrite');
      tx.objectStore('documents').getAll().onsuccess=e=>{
        const d=e.target.result[0];
        d.title='Ancien titre';
        d.blob=new Blob([new Uint8Array(12*1024*1024)],{type:'application/pdf'});
        d.size=d.blob.size;
        tx.objectStore('documents').put(d);
        tx.objectStore('docMeta').delete(d.id);
      };
      tx.oncomplete=res;tx.onerror=()=>rej(tx.error);};
    r.onerror=()=>rej(r.error);}));
  await page.reload({waitUntil:'networkidle0'}); await sleep(1000);
  const estimate=()=>page.evaluate(async()=>{
    const e=await navigator.storage.estimate();
    return {usage:e.usage||0,idb:e.usageDetails?.indexedDB||null};});
  const before=await estimate();
  for(let i=1;i<=13;i++){
    await page.evaluate(()=>document.querySelector('.doc-card [data-action="rename"]').click());
    await sleep(250);
    await page.evaluate((title)=>{
      document.querySelector('#rename-input').value=title;
      document.querySelector('#dialog-rename button[value="ok"]').click();
    },i%2?'Titre renommé A':'Titre renommé B');
    await sleep(350);
  }
  await page.waitForFunction(()=>
    document.querySelector('.doc-card h3')?.textContent==='Titre renommé A');
  const after=await estimate();
  console.log('renommage v1.4.8 estimate:',JSON.stringify({before,after}));
  check('v1.4.8 renommage x13 gros document : estimate stable (< 1 Mo)',
    after.usage-before.usage<1024*1024,JSON.stringify({before,after}));
  const stored=await page.evaluate(()=>new Promise((res,rej)=>{
    const r=indexedDB.open('lecture-page-par-page');
    r.onsuccess=()=>{const db=r.result;
      const tx=db.transaction(['documents','docMeta'],'readonly');const out={};
      tx.objectStore('documents').getAll().onsuccess=e=>{
        out.doc=e.target.result.map(d=>({title:d.title,blobSize:d.blob?.size||0,sha256:d.sha256||null}));};
      tx.objectStore('docMeta').getAll().onsuccess=e=>{out.meta=e.target.result;};
      tx.oncomplete=()=>res(out);};
    r.onerror=()=>rej(r.error);}));
  check('v1.4.8 titre dans docMeta, document/Blob non réécrits',
    stored.doc.length===1&&stored.doc[0].title==='Ancien titre'
    &&stored.doc[0].blobSize===12*1024*1024
    &&stored.meta.length===1&&stored.meta[0].title==='Titre renommé A',
    JSON.stringify(stored));
  // Export : le nouveau titre part dans la sauvegarde.
  const client=await page.createCDPSession();
  fs.mkdirSync('tests/fixtures/dl-renommage',{recursive:true});
  for(const f of fs.readdirSync('tests/fixtures/dl-renommage'))
    fs.unlinkSync(path.join('tests/fixtures/dl-renommage',f));
  await client.send('Page.setDownloadBehavior',
    {behavior:'allow',downloadPath:'tests/fixtures/dl-renommage'});
  await page.evaluate(()=>document.querySelector('#btn-export-backup').click()); await sleep(1800);
  const files=fs.readdirSync('tests/fixtures/dl-renommage');
  const exported=files.length?JSON.parse(fs.readFileSync(
    path.join('tests/fixtures/dl-renommage',files[0]),'utf8')):null;
  check('v1.4.8 sauvegarde exporte le titre renommé',
    exported?.documents?.[0]?.title==='Titre renommé A',
    JSON.stringify(exported?.documents?.[0]||null));
  // Restauration ancienne sauvegarde sans empreinte, par nouveau titre.
  const oldBackup={app:'lecture-page-par-page',type:'progress-backup',version:2,
    documents:[{title:'Titre renommé A',numPages:12,lastPage:2,
      states:[{page:1,state:'read'}],bookmarks:[]}]};
  fs.writeFileSync('tests/fixtures/backup-renommage.json',JSON.stringify(oldBackup));
  const binput=await page.$('#backup-input');
  await binput.uploadFile('tests/fixtures/backup-renommage.json'); await sleep(1500);
  const data=await idbDocs(page);
  check('v1.4.8 restauration par titre renommé compatible',
    data.states.length===1&&data.states[0].page===1,JSON.stringify(data.states));
  await page.$$eval('#dialog-backup button',els=>els[0].click()); await sleep(300);
  // Suppression : aucun docMeta orphelin.
  await page.evaluate(()=>document.querySelector('.doc-card [data-action="delete"]').click());
  await sleep(400);
  await page.$$eval('#dialog-delete button',els=>els.find(b=>b.value==='ok').click());
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===0);
  const metaLeft=await page.evaluate(()=>new Promise((res,rej)=>{
    const r=indexedDB.open('lecture-page-par-page');
    r.onsuccess=()=>{const tx=r.result.transaction('docMeta','readonly');
      tx.objectStore('docMeta').count().onsuccess=e=>res(e.target.result);};
    r.onerror=()=>rej(r.error);}));
  check('v1.4.8 suppression sans docMeta orphelin',metaLeft===0,String(metaLeft));
  check('contexte16b zéro erreur console',errors.length===0,errors.join('|'));
  await ctx.close();
}


// ===== Contexte 17 : petits arrangements v1.4.9 =====
// Prompt de mise à jour mobile compact (+ toast générique),
// pages restantes / badge Terminé, rappel de sauvegarde par
// avancement (seuil 25, réarmé par l'export, anciens sans
// compteur sans faux rappel). Ordre bibliothèque inchangé.
{
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/livre-a.pdf',
    'tests/fixtures/images/page-1.png','tests/fixtures/images/page-2.png',
    'tests/fixtures/images/page-10.png','tests/fixtures/livre.txt');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===3,{timeout:30000});
  // Forme réelle : Tafseer 11/12 (1 page restante), images 3/3
  // terminé, texte 0/9. Ordre historique figé.
  await page.evaluate(()=>new Promise((res,rej)=>{
    const r=indexedDB.open('lecture-page-par-page');
    r.onsuccess=()=>{const db=r.result;
      const tx=db.transaction(['documents','docMeta','pageStates'],'readwrite');
      const names={pdf:'Tafseer As Sadi Volume 1 Juz 1 3',images:'Pages photographiées',txt:'Notes de cours très longues pour vérifier les petits écrans'};
      const order={pdf:3000,images:2000,txt:1000};
      tx.objectStore('documents').getAll().onsuccess=e=>{
        for(const d of e.target.result){
          const f=d.format||'pdf';
          d.title=names[f]; d.addedAt=order[f]; d.lastOpenedAt=order[f];
          tx.objectStore('documents').put(d);
          tx.objectStore('docMeta').delete(d.id);
          const readCount=f==='pdf'?11:(f==='images'?d.numPages:0);
          for(let pg=1;pg<=readCount;pg++)
            tx.objectStore('pageStates').put({docId:d.id,page:pg,state:'read'});
        }};
      tx.oncomplete=res;tx.onerror=()=>rej(tx.error);};
    r.onerror=()=>rej(r.error);}));
  await page.reload({waitUntil:'networkidle0'}); await sleep(1000);
  const cards=await page.$$eval('.doc-card',els=>els.map(e=>({
    title:e.querySelector('h3').textContent,
    meta:e.querySelector('.doc-meta').textContent.replace(/\s+/g,' ').trim(),
    finished:e.querySelector('.finished-badge')?.textContent.trim()||null,
    resume:e.querySelector('[data-action="resume"]').textContent.trim(),
  })));
  console.log('bibliothèque v1.4.9:',JSON.stringify(cards));
  check('v1.4.9 ordre inchangé + 1 page restante (singulier)',
    cards[0].title.startsWith('Tafseer')&&cards[0].meta.includes('11 pages lues sur 12')
    &&cards[0].meta.includes('1 page restante')&&!cards[0].meta.includes('restantes')
    &&cards[0].finished===null,JSON.stringify(cards));
  check('v1.4.9 badge Terminé en toutes lettres + Relire conservé',
    cards[1].finished==='✓ Terminé'&&cards[1].meta.includes('100 %')
    &&!cards[1].meta.includes('restante')
    &&cards[1].resume.includes('Relire depuis le début'),JSON.stringify(cards[1]));
  check('v1.4.9 pages restantes pluriel (9)',
    cards[2].meta.includes('9 pages restantes'),JSON.stringify(cards[2]));
  // Rappel sauvegarde : ancien utilisateur sans compteur = pas
  // de faux rappel ; seuil 25 ; export réarme.
  await page.evaluate(()=>{
    localStorage.setItem('lppp-last-backup-at',String(Date.now()-2*24*3600*1000));
    localStorage.removeItem('lppp-last-backup-progress');});
  await page.reload({waitUntil:'networkidle0'}); await sleep(800);
  let card=await page.$eval('#backup-last',e=>e.textContent);
  check('v1.4.9 ancien sans compteur : aucun faux rappel',
    card.includes('✓ Dernière sauvegarde')&&!card.includes('bien avancé'),card);
  // 14 pages marquées au total : compteur 14-24 <0 impossible,
  // on simule l'avancement en abaissant le compteur exporté.
  await page.evaluate(()=>localStorage.setItem('lppp-last-backup-progress','0'));
  await page.reload({waitUntil:'networkidle0'}); await sleep(800);
  card=await page.$eval('#backup-last',e=>e.textContent);
  check('v1.4.9 avancement 14 < seuil 25 : pas de rappel',
    !card.includes('bien avancé'),card);
  await page.evaluate(()=>new Promise((res,rej)=>{
    const r=indexedDB.open('lecture-page-par-page');
    r.onsuccess=()=>{const db=r.result;
      const tx=db.transaction(['documents','pageStates','bookmarks'],'readwrite');
      tx.objectStore('documents').getAll().onsuccess=e=>{
        const doc=e.target.result.find(d=>(d.format||'pdf')==='txt');
        for(let pg=1;pg<=9;pg++)
          tx.objectStore('pageStates').put({docId:doc.id,page:pg,state:'read'});
        for(let pg=1;pg<=2;pg++)
          tx.objectStore('bookmarks').put({docId:doc.id,page:pg,name:'Signet '+pg});
      };
      tx.oncomplete=res;tx.onerror=()=>rej(tx.error);};
    r.onerror=()=>rej(r.error);}));
  await page.reload({waitUntil:'networkidle0'}); await sleep(800);
  card=await page.$eval('#backup-last',e=>e.textContent);
  check('v1.4.9 avancement 25 (23 pages + 2 signets) : rappel doux',
    card.includes('bien avancé')&&card.includes('25 pages marquées ou signets'),card);
  const client=await page.createCDPSession();
  fs.mkdirSync('tests/fixtures/dl-v149',{recursive:true});
  await client.send('Page.setDownloadBehavior',
    {behavior:'allow',downloadPath:'tests/fixtures/dl-v149'});
  await page.evaluate(()=>document.querySelector('#btn-export-backup').click()); await sleep(1800);
  const rearmed=await page.evaluate(()=>({
    key:localStorage.getItem('lppp-last-backup-progress'),
    card:document.querySelector('#backup-last').textContent}));
  check('v1.4.9 export réarme le compteur (25) et éteint le rappel',
    rearmed.key==='25'&&!rearmed.card.includes('bien avancé'),
    JSON.stringify(rearmed));
  // Géométrie prompt + toast générique, thèmes et tailles.
  const showToasts=()=>page.evaluate(()=>{
    document.querySelector('#update-toast').hidden=false;
    const t=document.querySelector('#toast');
    t.textContent='Sauvegarde exportée. Garde-la précieusement !'; t.hidden=false;
    t.style.setProperty('display','block','important');});
  const measure=()=>page.evaluate(()=>{
    const u=document.querySelector('#update-toast').getBoundingClientRect();
    const t=document.querySelector('#toast').getBoundingClientRect();
    const r=document.querySelector('#btn-update-reload').getBoundingClientRect();
    const d=document.querySelector('#btn-update-dismiss').getBoundingClientRect();
    return {uw:u.width,uh:u.height,ubottom:innerHeight-u.bottom,
      tw:t.width,th:t.height,tbottom:innerHeight-t.bottom,
      rw:r.width,rh:r.height,dw:d.width,dh:d.height,
      overlap:!(t.bottom<=u.top||u.bottom<=t.top),
      overflow:document.documentElement.scrollWidth-innerWidth,
      text:document.querySelector('#update-toast span').textContent.trim()};});
  for(const theme of ['light','sepia','night']){
    await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
    await page.click(`#view-library [data-theme-choice="${theme}"]`); await sleep(250);
    await showToasts(); await sleep(200);
    const m=await measure(); console.log(`prompt v1.4.9 390 ${theme}:`,JSON.stringify(m));
    check(`v1.4.9 prompt mobile compact 390px thème ${theme}`,
      m.uh<=68&&m.ubottom>=8&&m.ubottom<=24&&m.rh>=44&&m.dw>=44&&m.dh>=44
      &&m.text.includes('Nouvelle version disponible')&&m.overflow<=0,
      JSON.stringify(m));
  }
  // v1.6.2 : la hauteur du prompt dépend de la police de
  // l'appareil (run GitHub n° 33 : 116 px à 360/police 20, contre
  // 91 en local, une ligne de plus) ; l'invariant utilisateur
  // n'est pas une hauteur exacte mais l'empilement sans
  // chevauchement, écart ≥ 8, cibles ≥ 44, sans débordement.
  // Les plafonds de hauteur restent un garde-fou anti-gros ovale,
  // dimensionnés pour une ligne de plus selon la police.
  for(const cfg of [{w:360,h:800,font:16},{w:320,h:700,font:16},{w:360,h:800,font:20},{w:360,h:800,font:24}]){
    await page.setViewport({width:cfg.w,height:cfg.h,isMobile:true,hasTouch:true});
    await page.evaluate((f)=>{document.documentElement.style.fontSize=f+'px';},cfg.font);
    await showToasts(); await sleep(250);
    const m=await measure(); console.log(`prompt v1.4.9 ${cfg.w}/${cfg.font}:`,JSON.stringify(m));
    check(`v1.4.9 prompt+toast ${cfg.w}px police ${cfg.font} : fins, cibles ≥44, sans chevauchement`,
      m.uh<=(cfg.font>=24?140:cfg.font>16?120:84)&&m.th<=(cfg.font>=24?100:92)&&!m.overlap
      &&m.tbottom-(m.ubottom+m.uh)>=8
      &&m.rw>=44&&m.rh>=44&&m.dw>=44&&m.dh>=44&&m.overflow<=0,
      JSON.stringify(m));
  }
  await page.evaluate(()=>{document.documentElement.style.fontSize='';});
  // Bibliothèque 320px police 125 % : restantes/Terminé lisibles.
  await page.setViewport({width:320,height:700,isMobile:true,hasTouch:true});
  await page.evaluate(()=>{document.documentElement.style.fontSize='20px';
    document.querySelector('#update-toast').hidden=true;
    document.querySelector('#toast').hidden=true;});
  await sleep(400);
  const small=await page.evaluate(()=>({
    overflow:document.documentElement.scrollWidth-innerWidth,
    metas:[...document.querySelectorAll('.doc-meta')].map(e=>e.textContent.replace(/\s+/g,' ').trim()),
    badges:[...document.querySelectorAll('.format-badge,.finished-badge')]
      .map(e=>{const b=e.getBoundingClientRect(),c=e.closest('.doc-card').getBoundingClientRect();
        return {text:e.textContent.trim(),inside:b.left>=c.left&&b.right<=c.right+1};}),
  }));
  check('v1.4.9 bibliothèque 320px police 125% sans débordement',
    small.overflow<=0&&small.badges.every(b=>b.inside)
    &&small.metas.some(x=>x.includes('Terminé')),
    JSON.stringify(small));
  await page.evaluate(()=>{document.documentElement.style.fontSize='';});
  // Ordinateur inchangé : même prompt qu'en v1.4.8.
  await page.setViewport({width:1440,height:900}); await sleep(400);
  await showToasts(); await sleep(200);
  const desk=await measure(); console.log('prompt v1.4.9 ordinateur:',JSON.stringify(desk));
  check('v1.4.9 ordinateur prompt inchangé (h 64, bas 176)',
    Math.abs(desk.uh-64)<=2&&Math.abs(desk.ubottom-176)<=2&&desk.overflow<=0,
    JSON.stringify(desk));
  check('contexte17 zéro erreur console',errors.length===0,errors.join('|'));
  await ctx.close();
}


// ===== Contexte 18 : lignes claires v1.4.10 =====
// Métadonnées de carte et détail d'espace en lignes structurées ;
// re-mesure différée de l'espace après stabilisation de
// l'estimation du navigateur (variation autour d'une mise à jour).
{
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  await page.evaluateOnNewDocument(()=>{
    let calls=0;
    const est=async()=>{ calls++;
      // 1er appel : estimation basse (caches en recréation) ;
      // ensuite : valeur stabilisée, copie temporaire incluse.
      return calls<2
        ? {usage:52*1024*1024,quota:1e12,usageDetails:{caches:2*1024*1024,indexedDB:50*1024*1024}}
        : {usage:58*1024*1024,quota:1e12,usageDetails:{caches:4.4*1024*1024,indexedDB:53.6*1024*1024}};
    };
    try{Object.defineProperty(navigator,'storage',{value:{estimate:est},configurable:true});}catch(e){}
  });
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/livre-a.pdf',
    'tests/fixtures/images/page-1.png','tests/fixtures/images/page-2.png');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===2,{timeout:30000});
  await page.evaluate(()=>new Promise((res,rej)=>{
    const r=indexedDB.open('lecture-page-par-page');
    r.onsuccess=()=>{const db=r.result;
      const tx=db.transaction(['documents','docMeta','pageStates'],'readwrite');
      tx.objectStore('documents').getAll().onsuccess=e=>{
        for(const d of e.target.result){
          const f=d.format||'pdf';
          d.title=f==='pdf'?'Tafseer As Sadi Volume 1 Juz 1 3':'Pages photographiées du cours';
          d.addedAt=f==='pdf'?2000:1000; d.lastOpenedAt=d.addedAt;
          tx.objectStore('documents').put(d);
          tx.objectStore('docMeta').delete(d.id);
          const readCount=f==='pdf'?11:d.numPages;
          for(let pg=1;pg<=readCount;pg++)
            tx.objectStore('pageStates').put({docId:d.id,page:pg,state:'read'});
        }};
      tx.oncomplete=res;tx.onerror=()=>rej(tx.error);};
    r.onerror=()=>rej(r.error);}));
  await page.reload({waitUntil:'networkidle0'}); await sleep(600);
  const first=await page.evaluate(()=>({
    total:document.querySelector('#storage-usage-total').textContent,
    lines:[...document.querySelectorAll('.storage-line')].map(e=>e.textContent)}));
  console.log('espace v1.4.10 initial:',JSON.stringify(first));
  await sleep(3200);
  const settled=await page.evaluate(()=>({
    total:document.querySelector('#storage-usage-total').textContent,
    lines:[...document.querySelectorAll('.storage-line')].map(e=>({text:e.textContent,
      top:e.getBoundingClientRect().top,display:getComputedStyle(e).display}))}));
  console.log('espace v1.4.10 stabilisé:',JSON.stringify(settled));
  check('v1.4.10 espace re-mesuré après stabilisation (52 → 58 Mo)',
    first.total.includes('52 Mo')&&settled.total.includes('58 Mo'),
    JSON.stringify({first,settled}));
  check('v1.4.10 détail espace en lignes séparées (documents / caches / copie)',
    settled.lines.length===3
    &&settled.lines[0].text.startsWith('Documents :')
    &&settled.lines[1].text.startsWith('Application et caches :')
    &&settled.lines[2].text.startsWith('Copie temporaire du navigateur :')
    &&settled.lines.every(l=>l.display==='block')
    &&settled.lines[1].top>settled.lines[0].top
    &&settled.lines[2].top>settled.lines[1].top,
    JSON.stringify(settled.lines));
  for(const cfg of [{w:390,h:844,font:16},{w:360,h:800,font:16},
      {w:320,h:700,font:16},{w:360,h:800,font:20},{w:1440,h:900,font:16}]){
    await page.setViewport(cfg.w>900?{width:cfg.w,height:cfg.h}
      :{width:cfg.w,height:cfg.h,isMobile:true,hasTouch:true});
    await page.evaluate((f)=>{document.documentElement.style.fontSize=f+'px';},cfg.font);
    await sleep(350);
    const m=await page.evaluate(()=>({
      overflow:document.documentElement.scrollWidth-innerWidth,
      cards:[...document.querySelectorAll('.doc-card')].map(c=>({
        title:c.querySelector('h3').textContent,
        lines:[...c.querySelectorAll('.doc-meta-line')].map(e=>({
          text:e.textContent.replace(/\s+/g,' ').trim(),
          top:e.getBoundingClientRect().top,
          display:getComputedStyle(e).display}))})),
    }));
    console.log(`lignes v1.4.10 ${cfg.w}/${cfg.font}:`,JSON.stringify(m));
    check(`v1.4.11 métadonnées en 3 lignes ${cfg.w}px police ${cfg.font}`,
      m.overflow<=0&&m.cards.length===2&&m.cards.every(c=>
        c.lines.length===3&&c.lines.every(l=>l.display==='block')
        &&c.lines[1].top>c.lines[0].top&&c.lines[2].top>c.lines[1].top
        &&c.lines[2].text.startsWith('Poids du document : environ ')
        &&!c.lines[1].text.includes('environ'))
      &&m.cards[0].lines[0].text.includes('11 pages lues sur 12')
      &&m.cards[0].lines[1].text.includes('1 page restante')
      &&m.cards[1].lines[0].text.includes('✓ Terminé')
      &&m.cards[1].lines[1].text.includes('Toutes les pages sont lues'),
      JSON.stringify(m));
  }
  await page.evaluate(()=>{document.documentElement.style.fontSize='';});
  for(const theme of ['light','sepia','night']){
    await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
    await page.click(`#view-library [data-theme-choice="${theme}"]`); await sleep(250);
    const ok=await page.evaluate(()=>
      document.querySelectorAll('.doc-meta-line').length===6
      &&document.querySelectorAll('.storage-line').length===3
      &&document.documentElement.scrollWidth<=innerWidth);
    check(`v1.4.10 lignes présentes thème ${theme}`,ok,'');
  }
  check('contexte18 zéro erreur console',errors.length===0,errors.join('|'));
  await ctx.close();
}


// ===== Contexte 19 : retrouver un signet v1.4.11 =====
// Recherche par mot-clé dans la liste des signets (60 signets,
// accents, arabe vocalisé, multi-mots, aucun résultat, effacement,
// saut, renommage/suppression) + poids du document sur sa ligne.
{
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  // Gros texte dérivé : ~70 pages de lecture, pour 60 signets réels.
  const words=[]; for(let i=0;i<32000;i++)words.push('mot'+(i%97));
  fs.writeFileSync('tests/fixtures/gros-texte.txt',
    'Gros livre de démonstration\n\n'+words.join(' '));
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/gros-texte.txt','tests/fixtures/protocole.pdf');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===2,{timeout:30000});
  // Poids sur sa propre ligne, libellé explicite (bibliothèque).
  const weight=await page.evaluate(()=>[...document.querySelectorAll('.doc-card')]
    .map(c=>[...c.querySelectorAll('.doc-meta-line')]
      .map(e=>e.textContent.replace(/\s+/g,' ').trim())));
  console.log('lignes carte v1.4.11:',JSON.stringify(weight));
  check('v1.4.11 poids du document sur sa propre ligne libellée',
    weight.every(lines=>lines.length===3
      &&lines[2].startsWith('Poids du document : environ ')
      &&!lines[1].includes('environ')),
    JSON.stringify(weight));
  let data=await idbDocs(page);
  const big=data.docs.find(d=>d.numPages>=60);
  check('v1.4.11 fixture gros texte >= 60 pages',!!big,JSON.stringify(data.docs));
  const names={1:'Jabari — le déterminisme théologique',
    2:'Qadari — libre arbitre et responsabilité',
    3:"Argument sur l'inimitabilité du Qur'an (i'jâz)",
    4:'Kharijites et mutazilites views',
    5:'بِسْمِ ٱللَّهِ — la Basmala commentée',
    6:'Élévation du cœur et purification (tazkiya)',
    10:'Protocole de dosage',20:"Protocole d'urgence",
    30:'Ancien protocole archivé'};
  await page.evaluate((docId,names)=>new Promise((res,rej)=>{
    const r=indexedDB.open('lecture-page-par-page');
    r.onsuccess=()=>{const db=r.result;
      const tx=db.transaction('bookmarks','readwrite');
      for(let pg=1;pg<=60;pg++)
        tx.objectStore('bookmarks').put({docId,page:pg,
          name:names[pg]||('Chapitre '+pg+' — thème de lecture numéro '+pg
            +' avec un nom assez long pour tester les retours à la ligne')});
      tx.oncomplete=res;tx.onerror=()=>rej(tx.error);};
    r.onerror=()=>rej(r.error);}),big.id,names);
  await page.reload({waitUntil:'networkidle0'}); await sleep(500);
  // Ouvrir le gros livre (première carte = récemment importé en haut
  // ou retrouver par titre) puis la liste des signets.
  await page.evaluate(()=>{const cards=[...document.querySelectorAll('.doc-card')];
    const card=cards.find(c=>c.textContent.includes('72 pages restantes'))
      ||cards[cards.length-1];
    card.querySelector('[data-action="resume"]').click();});
  await page.waitForFunction(()=>!document.querySelector('#view-reader').hidden);
  await sleep(600);
  await page.click('#btn-bookmarks'); await sleep(400);
  const listState=()=>page.evaluate(()=>({
    formHidden:document.querySelector('#bookmark-filter-form').hidden,
    label:document.querySelector('label[for="bookmark-filter-input"]').textContent,
    status:document.querySelector('#reference-status').textContent,
    items:[...document.querySelectorAll('#reference-list .reference-item')]
      .map(e=>e.textContent.replace(/\s+/g,' ').trim()),
    empty:document.querySelector('#reference-list .reference-empty')?.textContent||'',
    clearHidden:document.querySelector('#btn-bookmark-filter-clear').hidden,
    focused:document.activeElement.id,
  }));
  let st=await listState();
  check('v1.4.11 liste 60 signets + champ libellé + focus (beaucoup de signets)',
    !st.formHidden&&st.label==='Rechercher dans les signets'
    &&st.items.length===60&&st.status.includes('60 signets dans ce document')
    &&st.clearHidden&&st.focused==='bookmark-filter-input',
    JSON.stringify({n:st.items.length,status:st.status,focused:st.focused}));
  const typeFilter=async(q)=>{await page.evaluate(()=>{const i=document
    .querySelector('#bookmark-filter-input');i.value='';
    i.dispatchEvent(new Event('input',{bubbles:true}));});
    await page.type('#bookmark-filter-input',q); await sleep(250);
    return listState();};
  st=await typeFilter('inimitabilite');
  check('v1.4.11 filtre sans accent trouve « inimitabilité » (1/60)',
    st.items.length===1&&st.items[0].includes('inimitabilité')
    &&st.status.includes('1 signet sur 60 correspond')
    &&!st.clearHidden,JSON.stringify(st));
  st=await typeFilter('QADARI');
  check('v1.4.11 filtre insensible à la casse (QADARI)',
    st.items.length===1&&st.items[0].includes('Qadari'),JSON.stringify(st.items));
  st=await typeFilter('بسم');
  check('v1.4.11 filtre arabe sans diacritiques trouve la Basmala vocalisée',
    st.items.length===1&&st.items[0].includes('Basmala'),JSON.stringify(st.items));
  st=await typeFilter('protocole');
  check('v1.4.11 filtre protocole : 3 résultats + compteur en toutes lettres',
    st.items.length===3
    &&st.status.includes('3 signets sur 60 correspondent à « protocole »'),
    JSON.stringify({n:st.items.length,status:st.status}));
  st=await typeFilter('protocole urgence');
  check('v1.4.11 filtre multi-mots (tous les mots requis)',
    st.items.length===1&&st.items[0].includes("Protocole d'urgence"),
    JSON.stringify(st.items));
  st=await typeFilter('xyzzy-introuvable');
  check('v1.4.11 aucun résultat : message clair + compteur 0',
    st.items.length===0&&st.empty.includes('Aucun signet ne correspond')
    &&st.status.includes('0 signet sur 60 correspond'),
    JSON.stringify({empty:st.empty,status:st.status}));
  await page.click('#btn-bookmark-filter-clear'); await sleep(300);
  st=await listState();
  check('v1.4.11 effacement facile : retour aux 60 signets',
    st.items.length===60&&st.status.includes('60 signets dans ce document')
    &&st.clearHidden&&st.focused==='bookmark-filter-input',
    JSON.stringify({n:st.items.length,focused:st.focused}));
  // Saut à la page depuis un résultat filtré.
  st=await typeFilter('inimitabilite');
  await page.click('#reference-list .reference-item'); await sleep(700);
  const jumped=await page.evaluate(()=>({
    dialogOpen:document.querySelector('#dialog-reference').open,
    page:document.querySelector('#goto-input').value,
    indicator:document.querySelector('#bookmark-indicator').textContent}));
  check('v1.4.11 saut depuis un résultat filtré (page 3, signet affiché)',
    !jumped.dialogOpen&&jumped.page==='3'
    &&jumped.indicator.includes('inimitabilité'),JSON.stringify(jumped));
  // Renommage toujours fonctionnel, puis retrouvable par le nouveau nom.
  await page.click('#btn-bookmark-page'); await sleep(400);
  await page.evaluate(()=>{document.querySelector('#bookmark-name').value='';});
  await page.type('#bookmark-name',"I'jâz renommé pour le test");
  await page.$$eval('#dialog-bookmark button',
    els=>els.find(b=>b.value==='save').click());
  await sleep(500);
  await page.click('#btn-bookmarks'); await sleep(400);
  st=await typeFilter('renomme');
  check('v1.4.11 signet renommé retrouvable par son nouveau nom',
    st.items.length===1&&st.items[0].includes('renommé'),JSON.stringify(st.items));
  await page.evaluate(()=>document.querySelector('#dialog-reference').close());
  // Suppression toujours fonctionnelle (page 3, signet renommé).
  await page.click('#btn-bookmark-page'); await sleep(400);
  await page.click('#btn-bookmark-delete'); await sleep(600);
  await page.click('#btn-bookmarks'); await sleep(400);
  st=await listState();
  check('v1.4.11 suppression fonctionnelle (59 signets restants)',
    st.items.length===59&&st.status.includes('59 signets'),JSON.stringify(st.status));
  // Géométrie du filtre : 320/360/390, police 125 %, ordinateur, thèmes.
  // Requête en cours pour que « Effacer » soit visible et mesurable.
  st=await typeFilter('chapitre');
  for(const cfg of [{w:390,h:844,font:16},{w:360,h:800,font:16},
      {w:320,h:700,font:16},{w:360,h:800,font:20}]){
    await page.setViewport(cfg.w>900?{width:cfg.w,height:cfg.h}
      :{width:cfg.w,height:cfg.h,isMobile:true,hasTouch:true});
    await page.evaluate((f)=>{document.documentElement.style.fontSize=f+'px';},cfg.font);
    await sleep(350);
    const m=await page.evaluate(()=>{
      const input=document.querySelector('#bookmark-filter-input');
      const clear=document.querySelector('#btn-bookmark-filter-clear');
      const dlg=document.querySelector('#dialog-reference');
      return {overflow:document.documentElement.scrollWidth-innerWidth,
        dlgOverflow:dlg.scrollWidth-dlg.clientWidth,
        inputTop:input.getBoundingClientRect().top,
        clearTop:clear.getBoundingClientRect().top,
        clearH:clear.getBoundingClientRect().height,
        inputH:input.getBoundingClientRect().height,
        formHidden:document.querySelector('#bookmark-filter-form').hidden};});
    console.log(`filtre signets v1.4.11 ${cfg.w}/${cfg.font}:`,JSON.stringify(m));
    check(`v1.4.11 filtre en une rangée sans débordement ${cfg.w}px police ${cfg.font}`,
      !m.formHidden&&m.overflow<=0&&m.dlgOverflow<=1
      &&Math.abs(m.inputTop-m.clearTop)<=2&&m.clearH>=44&&m.inputH>=44,
      JSON.stringify(m));
  }
  await page.evaluate(()=>{document.documentElement.style.fontSize='';});
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  await sleep(300);
  for(const theme of ['sepia','night','light']){
    await page.evaluate((t)=>{document.querySelector(
      `#view-reader [data-theme-choice="${t}"]`)?.click()
      ||document.querySelector(`[data-theme-choice="${t}"]`)?.click();},theme);
    await sleep(300);
    const ok=await page.evaluate(()=>
      !document.querySelector('#bookmark-filter-form').hidden
      &&document.documentElement.scrollWidth<=innerWidth);
    check(`v1.4.11 filtre présent thème ${theme}`,ok,'');
  }
  // Ordinateur : le changement d'émulation peut recharger la page ;
  // rouvrir le livre et la liste si besoin, puis mesurer.
  await page.setViewport({width:1440,height:900}); await sleep(600);
  const deskState=await page.evaluate(()=>({
    reader:!document.querySelector('#view-reader').hidden,
    dialog:document.querySelector('#dialog-reference').open}));
  if(!deskState.reader){
    await page.evaluate(()=>{const cards=[...document.querySelectorAll('.doc-card')];
      const card=cards.find(c=>c.textContent.includes('72 pages restantes'))
        ||cards[cards.length-1];
      card.querySelector('[data-action="resume"]').click();});
    await page.waitForFunction(()=>!document.querySelector('#view-reader').hidden);
    await sleep(700);
  }
  if(!(await page.evaluate(()=>document.querySelector('#dialog-reference').open))){
    await page.click('#btn-bookmarks'); await sleep(400);
    st=await typeFilter('chapitre');
  }
  const desk=await page.evaluate(()=>{
    const input=document.querySelector('#bookmark-filter-input');
    const clear=document.querySelector('#btn-bookmark-filter-clear');
    const dlg=document.querySelector('#dialog-reference');
    return {overflow:document.documentElement.scrollWidth-innerWidth,
      dlgOverflow:dlg.scrollWidth-dlg.clientWidth,
      inputTop:input.getBoundingClientRect().top,
      clearTop:clear.getBoundingClientRect().top,
      clearH:clear.getBoundingClientRect().height,
      inputH:input.getBoundingClientRect().height,
      formHidden:document.querySelector('#bookmark-filter-form').hidden};});
  console.log('filtre signets v1.4.11 1440/16:',JSON.stringify(desk));
  check('v1.4.11 filtre en une rangée sans débordement 1440px police 16',
    !desk.formHidden&&desk.overflow<=0&&desk.dlgOverflow<=1
    &&Math.abs(desk.inputTop-desk.clearTop)<=2&&desk.clearH>=44&&desk.inputH>=44,
    JSON.stringify(desk));
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  await sleep(500);
  if(!(await page.evaluate(()=>!document.querySelector('#view-reader').hidden))){
    await page.evaluate(()=>{const cards=[...document.querySelectorAll('.doc-card')];
      const card=cards.find(c=>c.textContent.includes('72 pages restantes'))
        ||cards[cards.length-1];
      card.querySelector('[data-action="resume"]').click();});
    await page.waitForFunction(()=>!document.querySelector('#view-reader').hidden);
    await sleep(700);
  }
  // Les autres listes masquent le filtre des signets.
  await page.evaluate(()=>{const d=document.querySelector('#dialog-reference');
    if(d.open)d.close();});
  await page.click('#btn-reread-list'); await sleep(400);
  st=await listState();
  check('v1.4.11 liste « à relire » : filtre signets masqué',st.formHidden,'');
  await page.evaluate(()=>document.querySelector('#dialog-reference').close());
  await page.click('#btn-search'); await sleep(600);
  st=await listState();
  check('v1.4.11 recherche document : filtre signets masqué',st.formHidden,'');
  await page.evaluate(()=>document.querySelector('#dialog-reference').close());
  // Entrée depuis la carte du livre.
  await page.click('#btn-open-map'); await sleep(600);
  await page.click('#btn-map-bookmarks'); await sleep(400);
  st=await listState();
  check('v1.4.11 signets depuis la carte : filtre présent, 59 signets',
    !st.formHidden&&st.items.length===59,JSON.stringify(st.items.length));
  await page.evaluate(()=>document.querySelector('#dialog-reference').close());
  // Liste courte (4 signets) et état vide : protocole.pdf.
  await page.click('#btn-map-back'); await sleep(500);
  await page.click('#btn-back-library'); await sleep(600);
  await page.evaluate(()=>{const cards=[...document.querySelectorAll('.doc-card')];
    const card=cards.find(c=>c.querySelector('h3').textContent
      .toLowerCase().includes('protocole'))||cards[cards.length-1];
    card.querySelector('[data-action="resume"]').click();});
  await page.waitForFunction(()=>!document.querySelector('#view-reader').hidden);
  await sleep(800);
  await page.click('#btn-bookmarks'); await sleep(400);
  st=await listState();
  check('v1.4.11 état vide inchangé (aucun signet, message d\'aide)',
    st.items.length===0&&st.empty.includes('Aucun signet pour l\'instant')
    &&!st.formHidden,JSON.stringify(st.empty));
  st=await typeFilter('dosage');
  check('v1.4.11 état vide + frappe : message d\'aide conservé',
    st.items.length===0&&st.empty.includes('Aucun signet pour l\'instant'),
    JSON.stringify(st.empty));
  await page.evaluate(()=>document.querySelector('#dialog-reference').close());
  data=await idbDocs(page);
  const proto=data.docs.find(d=>d.id!==big.id);
  await page.evaluate((docId)=>new Promise((res,rej)=>{
    const r=indexedDB.open('lecture-page-par-page');
    r.onsuccess=()=>{const db=r.result;
      const tx=db.transaction('bookmarks','readwrite');
      const names=['Dosage adulte','Conduite à tenir','Surveillance','Sortie'];
      names.forEach((name,i)=>tx.objectStore('bookmarks')
        .put({docId,page:i+1,name}));
      tx.oncomplete=res;tx.onerror=()=>rej(tx.error);};
    r.onerror=()=>rej(r.error);}),proto.id);
  // Rouvrir le document pour recharger ses signets en mémoire.
  await page.click('#btn-back-library'); await sleep(600);
  await page.evaluate(()=>{const cards=[...document.querySelectorAll('.doc-card')];
    const card=cards.find(c=>c.querySelector('h3').textContent
      .toLowerCase().includes('protocole'))||cards[cards.length-1];
    card.querySelector('[data-action="resume"]').click();});
  await page.waitForFunction(()=>!document.querySelector('#view-reader').hidden);
  await sleep(800);
  await page.click('#btn-bookmarks'); await sleep(500);
  st=await listState();
  check('v1.4.11 liste courte (4 signets) sans focus forcé',
    st.items.length===4&&st.status.includes('4 signets dans ce document')
    &&st.focused!=='bookmark-filter-input',
    JSON.stringify({n:st.items.length,focused:st.focused}));
  st=await typeFilter('conduite');
  check('v1.4.11 liste courte filtrable (1/4)',
    st.items.length===1&&st.items[0].includes('Conduite à tenir'),
    JSON.stringify(st.items));
  check('contexte19 zéro erreur console',errors.length===0,errors.join('|'));
  await ctx.close();
}


// ===== Contexte 20 : révision + zoom aux doigts v1.5.0 =====
{
  const ctx=await browser.createBrowserContext(); const {page,errors}=await newPage(ctx);
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/livre-a.pdf','tests/fixtures/livre.txt');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===2);
  let data=await idbDocs(page);
  const pdfDoc=data.docs.find(d=>d.numPages===12);
  const txtDoc=data.docs.find(d=>d.id!==pdfDoc.id);
  const seedStates=(docId,map)=>page.evaluate((docId,map)=>new Promise((res,rej)=>{
    const r=indexedDB.open('lecture-page-par-page');
    r.onsuccess=()=>{const db=r.result;
      const tx=db.transaction('pageStates','readwrite');
      const store=tx.objectStore('pageStates');
      const keys=store.index('byDoc').getAllKeys(docId);
      keys.onsuccess=()=>{for(const k of keys.result)store.delete(k);
        for(const [pg,st] of Object.entries(map))
          store.put({docId,page:Number(pg),state:st});};
      tx.oncomplete=res;tx.onerror=()=>rej(tx.error);};
    r.onerror=()=>rej(r.error);}),docId,map);
  const openCard=async(badge)=>{await page.evaluate((badge)=>{
      const card=[...document.querySelectorAll('.doc-card')]
        .find(e=>e.querySelector('.format-badge')?.textContent===badge);
      card.querySelector('[data-action="resume"]').click();},badge);
    await page.waitForFunction(()=>!document.querySelector('#view-reader').hidden);
    await sleep(1100);};
  const readerState=()=>page.evaluate(()=>({
    page:Number(document.querySelector('#goto-input').value),
    barHidden:document.querySelector('#revision-bar').hidden,
    bar:document.querySelector('#revision-label').textContent,
    quitH:document.querySelector('#btn-revision-quit').getBoundingClientRect().height,
    sessionHidden:document.querySelector('#session-progress').hidden,
    zoom:document.querySelector('#zoom-label').textContent.trim(),
    canvasW:parseFloat(document.querySelector('#page-canvas').style.width)||0,
    transform:document.querySelector('#page-wrap').style.transform,
    touchAction:getComputedStyle(document.querySelector('#page-scroll')).touchAction,
    overflow:document.documentElement.scrollWidth-innerWidth,
    toast:document.querySelector('#toast').textContent,
  }));
  const pinch=async(d1,d2)=>{await page.evaluate((d1,d2)=>{
      const el=document.querySelector('#page-scroll');
      const r=el.getBoundingClientRect();
      const cx=r.left+r.width/2, cy=r.top+Math.min(200,r.height/2);
      const ev=(type,id,x,y)=>el.dispatchEvent(new PointerEvent(type,
        {pointerId:id,pointerType:'touch',isPrimary:id===1,
         clientX:x,clientY:y,bubbles:true,cancelable:true}));
      ev('pointerdown',1,cx-d1/2,cy); ev('pointerdown',2,cx+d1/2,cy);
      ev('pointermove',1,cx-(d1+d2)/4,cy); ev('pointermove',2,cx+(d1+d2)/4,cy);
      ev('pointermove',1,cx-d2/2,cy); ev('pointermove',2,cx+d2/2,cy);
      ev('pointerup',1,cx-d2/2,cy); ev('pointerup',2,cx+d2/2,cy);
    },d1,d2); await sleep(1100);};

  // --- Révision complète : 2 pages à relire non consécutives ---
  await seedStates(pdfDoc.id,{1:'read',2:'read',3:'read',4:'read',5:'read',
    6:'read',7:'read',8:'reread',9:'read',10:'reread'});
  await page.reload({waitUntil:'networkidle0'}); await sleep(700);
  await openCard('PDF');
  let st=await readerState();
  check('v1.5.0 reprise normale page 8 avant révision',st.page===8,JSON.stringify(st));
  await page.click('#btn-reread-list'); await sleep(400);
  st=await page.evaluate(()=>({
    btnHidden:document.querySelector('#btn-reference-reread').hidden,
    btn:document.querySelector('#btn-reference-reread').textContent,
    items:[...document.querySelectorAll('.reference-item')].map(e=>e.textContent)}));
  check('v1.5.0 bouton « Relire ces pages » dans la liste',
    !st.btnHidden&&st.btn.includes('Relire ces pages')&&st.items.length===2,
    JSON.stringify(st));
  await page.click('#btn-reference-reread'); await sleep(900);
  st=await readerState();
  check('v1.5.0 révision démarre page 8, repère 1 sur 2',
    st.page===8&&!st.barHidden&&st.bar.includes('Révision : page 1 sur 2')
    &&st.bar.includes('page 8'),JSON.stringify(st));
  await page.click('#btn-mark-read'); await sleep(900);
  st=await readerState();
  check('v1.5.0 enchaînement direct page 8 -> 10, repère 2 sur 2',
    st.page===10&&st.bar.includes('Révision : page 2 sur 2'),JSON.stringify(st));
  await page.click('#btn-mark-read'); await sleep(900);
  st=await page.evaluate(()=>({
    title:document.querySelector('#session-title').textContent,
    text:document.querySelector('#session-summary-text').textContent,
    open:document.querySelector('#dialog-session').open}));
  check('v1.5.0 résumé de fin de révision',
    st.open&&st.title.includes('Révision terminée')
    &&st.text.includes('2 pages relues sur 2')
    &&st.text.includes('aucune page « à relire »')
    &&st.text.includes('page 11'),JSON.stringify(st));
  await page.$$eval('#dialog-session button',
    els=>els.find(b=>b.value==='continue').click()); await sleep(800);
  st=await readerState();
  check('v1.5.0 après révision reprise normale page 11, bandeau fermé',
    st.page===11&&st.barHidden,JSON.stringify(st));
  data=await idbDocs(page);
  check('v1.5.0 pages révisées enregistrées lues',
    [8,10].every(pg=>data.states.some(s=>s.docId===pdfDoc.id&&s.page===pg&&s.state==='read')),
    JSON.stringify(data.states));

  // --- Conflit session, démarquage, quitter, reprise préservée ---
  await page.click('#btn-back-library'); await sleep(500);
  await seedStates(pdfDoc.id,{1:'read',3:'read',4:'read',5:'reread',
    6:'read',7:'reread'});
  await openCard('PDF'); // reprise normale = page 2
  await page.$$eval('[data-session="3"]',els=>els[0].click()); await sleep(500);
  await page.click('#btn-reread-list'); await sleep(400);
  await page.click('#btn-reference-reread'); await sleep(900);
  st=await readerState();
  check('v1.5.0 révision arrête la petite session (pas de conflit)',
    st.page===5&&st.sessionHidden&&st.bar.includes('page 1 sur 2')
    &&st.toast.includes('Petite session arrêtée'),JSON.stringify(st));
  await page.click('#btn-unmark'); await sleep(500);
  st=await readerState();
  check('v1.5.0 démarquer pendant la révision la conserve',
    st.page===5&&!st.barHidden,JSON.stringify(st));
  await page.click('#btn-reread'); await sleep(500);
  await page.click('#btn-mark-read'); await sleep(900);
  st=await readerState();
  check('v1.5.0 re-marquée à relire puis lue : enchaîne page 7',
    st.page===7&&st.bar.includes('page 2 sur 2'),JSON.stringify(st));
  await page.click('#btn-revision-quit'); await sleep(900);
  st=await readerState();
  check('v1.5.0 quitter ramène à la reprise normale page 2',
    st.page===2&&st.barHidden&&st.toast.includes('Révision arrêtée'),
    JSON.stringify(st));

  // --- Échec de stockage : révision inchangée ---
  await page.click('#btn-reread-list'); await sleep(400);
  await page.click('#btn-reference-reread'); await sleep(900);
  st=await readerState();
  check('v1.5.0 révision relancée sur la page restante (7)',
    st.page===7&&st.bar.includes('page 1 sur 1'),JSON.stringify(st));
  await page.evaluate(()=>{window.__origPut=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...a){
      if(this.name==='pageStates')
        throw new DOMException('quota simulé','QuotaExceededError');
      return window.__origPut.apply(this,a);};});
  await page.click('#btn-mark-read'); await sleep(700);
  st=await readerState();
  check('v1.5.0 échec stockage : ni avance ni fin de révision',
    st.page===7&&!st.barHidden&&st.toast.includes('Impossible d\'enregistrer'),
    JSON.stringify(st));
  await page.evaluate(()=>{IDBObjectStore.prototype.put=window.__origPut;});
  await page.click('#btn-mark-read'); await sleep(900);
  st=await page.evaluate(()=>({
    title:document.querySelector('#session-title').textContent,
    text:document.querySelector('#session-summary-text').textContent,
    open:document.querySelector('#dialog-session').open}));
  check('v1.5.0 révision 1 page : résumé singulier',
    st.open&&st.text.includes('1 page relue sur 1'),JSON.stringify(st));
  await page.$$eval('#dialog-session button',
    els=>els.find(b=>b.value==='continue').click()); await sleep(700);

  // --- Beaucoup de pages + géométrie 320px / police 125 % ---
  await page.click('#btn-back-library'); await sleep(500);
  await seedStates(pdfDoc.id,Object.fromEntries(
    Array.from({length:10},(_,i)=>[i+1,'reread'])));
  await openCard('PDF');
  await page.setViewport({width:320,height:700,isMobile:true,hasTouch:true});
  await page.evaluate(()=>{document.documentElement.style.fontSize='20px';});
  await page.click('#btn-reread-list'); await sleep(400);
  await page.click('#btn-reference-reread'); await sleep(900);
  for(let i=0;i<3;i++){await page.click('#btn-mark-read'); await sleep(800);}
  st=await readerState();
  check('v1.5.0 révision 10 pages : enchaînement et repère 4 sur 10',
    st.page===4&&st.bar.includes('page 4 sur 10'),JSON.stringify(st));
  check('v1.5.0 bandeau révision 320px/125% sans débordement, cible >=44',
    st.overflow<=0&&st.quitH>=44,JSON.stringify(st));
  await page.click('#btn-revision-quit'); await sleep(800);
  await page.evaluate(()=>{document.documentElement.style.fontSize='';});
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  await sleep(600);

  // --- Pincement PDF + surlignage aligné + boutons synchronisés ---
  await page.click('#btn-search'); await sleep(500);
  await page.type('#search-input','Alpha');
  await page.$$eval('#search-form button',els=>els[0].click());
  await page.waitForFunction(()=>document.querySelectorAll('.reference-item').length>=1,
    {timeout:20000});
  await page.$$eval('.reference-item',els=>els[0].click()); await sleep(1200);
  const hlBefore=await page.evaluate(()=>{
    const c=document.querySelector('#page-canvas').getBoundingClientRect();
    const h=document.querySelector('.search-highlight')?.getBoundingClientRect();
    return h?{relX:(h.left-c.left)/c.width,relW:h.width/c.width}:null;});
  st=await readerState();
  check('v1.5.0 avant pincement zoom 100%, touch-action pan-x pan-y',
    st.zoom==='100 %'&&st.touchAction==='pan-x pan-y'&&!!hlBefore,
    JSON.stringify({st,hlBefore}));
  const canvasBefore=st.canvasW;
  await pinch(100,180);
  st=await readerState();
  const hlAfter=await page.evaluate(()=>{
    const c=document.querySelector('#page-canvas').getBoundingClientRect();
    const h=document.querySelector('.search-highlight')?.getBoundingClientRect();
    return h?{relX:(h.left-c.left)/c.width,relW:h.width/c.width,
      inside:h.left>=c.left-2&&h.right<=c.right+2}:null;});
  check('v1.5.0 pincement avant : 180%, page re-rendue nette (largeur x1,8)',
    st.zoom==='180 %'&&Math.abs(st.canvasW/canvasBefore-1.8)<0.03
    &&st.transform==='',JSON.stringify(st));
  check('v1.5.0 surlignage toujours aligné après pincement',
    !!hlAfter&&hlAfter.inside
    &&Math.abs(hlAfter.relX-hlBefore.relX)<0.02
    &&Math.abs(hlAfter.relW-hlBefore.relW)<0.02,
    JSON.stringify({hlBefore,hlAfter}));
  await page.click('#btn-zoom-in'); await sleep(900);
  st=await readerState();
  check('v1.5.0 bouton + depuis 180% -> palier 200%',st.zoom==='200 %',st.zoom);
  await page.click('#btn-zoom-out'); await sleep(900);
  st=await readerState();
  check('v1.5.0 bouton - depuis 200% -> palier 150%',st.zoom==='150 %',st.zoom);
  await pinch(200,100);
  st=await readerState();
  check('v1.5.0 pincement arrière : 150% -> 75%',st.zoom==='75 %',st.zoom);
  await pinch(50,600);
  st=await page.evaluate(()=>({zoom:document.querySelector('#zoom-label').textContent.trim(),
    inDisabled:document.querySelector('#btn-zoom-in').disabled}));
  check('v1.5.0 pincement borné à 300%, bouton + désactivé',
    st.zoom==='300 %'&&st.inDisabled,JSON.stringify(st));
  await pinch(600,20);
  st=await page.evaluate(()=>({zoom:document.querySelector('#zoom-label').textContent.trim(),
    outDisabled:document.querySelector('#btn-zoom-out').disabled}));
  check('v1.5.0 pincement borné à 50%, bouton - désactivé',
    st.zoom==='50 %'&&st.outDisabled,JSON.stringify(st));
  // Un doigt : aucun zoom, aucun transform (défilement natif conservé).
  await page.evaluate(()=>{const el=document.querySelector('#page-scroll');
    const r=el.getBoundingClientRect();
    const ev=(type,y)=>el.dispatchEvent(new PointerEvent(type,
      {pointerId:7,pointerType:'touch',isPrimary:true,
       clientX:r.left+100,clientY:y,bubbles:true,cancelable:true}));
    ev('pointerdown',r.top+300); ev('pointermove',r.top+150); ev('pointerup',r.top+150);});
  await sleep(500);
  st=await readerState();
  check('v1.5.0 un doigt ne zoome pas',st.zoom==='50 %'&&st.transform==='',st.zoom);
  // Changement de page : zoom conservé, repart en haut.
  await page.click('#btn-zoom-in'); await sleep(800); // 75%
  await page.click('#btn-next'); await sleep(1100);
  st=await page.evaluate(()=>({zoom:document.querySelector('#zoom-label').textContent.trim(),
    scrollTop:document.querySelector('#page-scroll').scrollTop,
    page:Number(document.querySelector('#goto-input').value)}));
  check('v1.5.0 page suivante : zoom conservé, haut de page',
    st.zoom==='75 %'&&st.scrollTop===0,JSON.stringify(st));
  // Plein écran + nuit : pincement fonctionnel, filtre conservé.
  await page.click('#view-reader [data-theme-choice="night"]'); await sleep(400);
  await page.click('#btn-fullscreen'); await sleep(700);
  await pinch(100,200);
  st=await page.evaluate(()=>({zoom:document.querySelector('#zoom-label').textContent.trim(),
    filter:getComputedStyle(document.querySelector('#page-canvas')).filter,
    fs:!!document.fullscreenElement||document.body.classList.contains('immersive')}));
  check('v1.5.0 pincement en plein écran nuit : 75% -> 150%, page inversée',
    st.zoom==='150 %'&&st.filter.includes('invert'),JSON.stringify(st));
  await page.evaluate(()=>document.querySelector('#fs-exit').click());
  await sleep(600);
  await page.click('#view-reader [data-theme-choice="light"]'); await sleep(300);

  // --- Texte : pincement = taille de texte, révision aussi ---
  await page.click('#btn-back-library'); await sleep(500);
  await seedStates(txtDoc.id,{2:'reread',4:'reread'});
  await openCard('Texte');
  // Zoom global hérité du PDF (150%) : revenir à 100% par les boutons.
  await page.click('#btn-zoom-out'); await sleep(700);
  await page.click('#btn-zoom-out'); await sleep(700);
  const fontBefore=await page.$eval('#derived-page',
    e=>parseFloat(getComputedStyle(e).fontSize));
  await pinch(100,200);
  const fontAfter=await page.$eval('#derived-page',
    e=>parseFloat(getComputedStyle(e).fontSize));
  st=await readerState();
  check('v1.5.0 pincement texte : police x2, zoom 200%',
    st.zoom==='200 %'&&Math.abs(fontAfter/fontBefore-2)<0.05,
    JSON.stringify({fontBefore,fontAfter,zoom:st.zoom}));
  await page.click('#btn-reread-list'); await sleep(400);
  await page.click('#btn-reference-reread'); await sleep(900);
  st=await readerState();
  check('v1.5.0 révision texte démarre page 2',st.page===2&&!st.barHidden,
    JSON.stringify(st));
  await page.click('#btn-mark-read'); await sleep(900);
  st=await readerState();
  check('v1.5.0 révision texte enchaîne page 4',
    st.page===4&&st.bar.includes('page 2 sur 2'),JSON.stringify(st));
  await page.click('#btn-revision-quit'); await sleep(800);
  st=await readerState();
  check('v1.5.0 quitter révision texte : reprise page 1',
    st.page===1&&st.barHidden,JSON.stringify(st));
  // Changement de livre pendant révision : pas d'état fantôme.
  await page.click('#btn-reread-list'); await sleep(400);
  await page.click('#btn-reference-reread'); await sleep(900);
  await page.click('#btn-back-library'); await sleep(500);
  await openCard('PDF');
  st=await readerState();
  check('v1.5.0 changement de livre : bandeau révision absent',
    st.barHidden,JSON.stringify(st));
  const realErrors=errors.filter(e=>!/quota/i.test(e));
  check('contexte20 zéro erreur console (hors quota simulé)',
    realErrors.length===0,realErrors.join('|'));
  await ctx.close();
}



// ===== Contexte 21 : sauvegarde complète v1.6.0 =====
// Export sélectif ZIP (tous formats), restauration bibliothèque
// vierge, déjà présent garder/remplacer, sélection à l'import,
// fichiers hostiles, espace insuffisant, annulation, gros document.
{
  const zlib=await import('node:zlib');
  const crcTable=(()=>{const t=[];for(let n=0;n<256;n++){let c=n;
    for(let k=0;k<8;k++)c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1);t[n]=c;}return t;})();
  const crc32=(buf)=>{let c=0xFFFFFFFF;
    for(const b of buf)c=crcTable[(c^b)&0xFF]^(c>>>8);
    return (c^0xFFFFFFFF)>>>0;};
  const makeZip=(entries)=>{
    const parts=[],central=[];let offset=0;
    for(const e of entries){
      const name=Buffer.from(e.name);const data=e.data;
      const crc=crc32(data);
      const head=Buffer.alloc(30);
      head.writeUInt32LE(0x04034b50,0);head.writeUInt16LE(20,4);
      head.writeUInt16LE(0x0800,6);head.writeUInt16LE(0,8);
      head.writeUInt32LE(crc,14);head.writeUInt32LE(data.length,18);
      head.writeUInt32LE(e.declaredSize??data.length,22);
      head.writeUInt16LE(name.length,26);
      parts.push(head,name,data);
      const cen=Buffer.alloc(46);
      cen.writeUInt32LE(0x02014b50,0);cen.writeUInt16LE(20,4);
      cen.writeUInt16LE(20,6);cen.writeUInt16LE(0x0800,8);
      cen.writeUInt32LE(crc,16);cen.writeUInt32LE(data.length,20);
      cen.writeUInt32LE(e.declaredSize??data.length,24);
      cen.writeUInt16LE(name.length,28);cen.writeUInt32LE(offset,42);
      central.push(cen,name);
      offset+=30+name.length+data.length;
    }
    const centralBuf=Buffer.concat(central);
    const end=Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50,0);
    end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);
    end.writeUInt32LE(centralBuf.length,12);end.writeUInt32LE(offset,16);
    return Buffer.concat([...parts,centralBuf,end]);
  };
  const parseZip=(buf)=>{
    const entries=new Map();let pos=0;
    while(pos+30<=buf.length&&buf.readUInt32LE(pos)===0x04034b50){
      const method=buf.readUInt16LE(pos+8);
      const compressed=buf.readUInt32LE(pos+18);
      const nameLen=buf.readUInt16LE(pos+26);
      const extraLen=buf.readUInt16LE(pos+28);
      const name=buf.subarray(pos+30,pos+30+nameLen).toString();
      const start=pos+30+nameLen+extraLen;
      const raw=buf.subarray(start,start+compressed);
      entries.set(name,method===8?zlib.inflateRawSync(raw):Buffer.from(raw));
      pos=start+compressed;
    }
    return entries;
  };
  const dlDir='tests/fixtures/dl-v160';
  const cleanDl=()=>{fs.rmSync(dlDir,{recursive:true,force:true});
    fs.mkdirSync(dlDir,{recursive:true});};
  const waitDownload=async(timeoutMs=60000)=>{
    const start=Date.now();
    while(Date.now()-start<timeoutMs){
      const files=fs.existsSync(dlDir)?fs.readdirSync(dlDir)
        .filter(f=>f.endsWith('.zip')):[];
      if(files.length){
        const file=path.join(dlDir,files[0]);
        const size1=fs.statSync(file).size;await sleep(400);
        if(fs.existsSync(file)&&fs.statSync(file).size===size1&&size1>0)
          return {file,name:files[0],size:size1,ms:Date.now()-start};
      }
      await sleep(250);
    }
    return null;
  };
  const enableDownloads=async(page)=>{
    const client=await page.createCDPSession();
    await client.send('Page.setDownloadBehavior',
      {behavior:'allow',downloadPath:path.resolve(dlDir)});
  };
  const seedProgress=(page)=>page.evaluate(()=>new Promise((res,rej)=>{
    const r=indexedDB.open('lecture-page-par-page');
    r.onsuccess=()=>{const db=r.result;
      const tx=db.transaction(['documents','pageStates','bookmarks','docMeta'],'readwrite');
      tx.objectStore('documents').getAll().onsuccess=e=>{
        for(const d of e.target.result){
          const fmt=d.format||'pdf';
          const put=(page,state)=>tx.objectStore('pageStates')
            .put({docId:d.id,page,state});
          const bm=(page,name)=>tx.objectStore('bookmarks')
            .put({docId:d.id,page,name});
          if(fmt==='pdf'){put(1,'read');put(2,'read');put(3,'reread');
            bm(2,'Jabari sauvegarde');
            tx.objectStore('docMeta').put({docId:d.id,
              title:'Tafseer renommé sauvegarde',lastPage:3,
              lastOpenedAt:Date.now(),sha256:d.sha256});}
          else if(fmt==='images'){put(1,'read');put(2,'reread');}
          else{put(1,'read');bm(1,'Signet '+fmt);}
        }};
      tx.oncomplete=res;tx.onerror=()=>rej(tx.error);};
    r.onerror=()=>rej(r.error);}));

  // --- Export complet tous formats ---
  const ctxA=await browser.createBrowserContext();
  const a=await newPage(ctxA);const page=a.page;
  await page.goto(BASE,{waitUntil:'networkidle0'});
  const input=await page.$('#file-input');
  await input.uploadFile('tests/fixtures/livre-a.pdf','tests/fixtures/livre.txt',
    'tests/fixtures/livre.md','tests/fixtures/livre.docx',
    'tests/fixtures/images/page-1.png','tests/fixtures/images/page-2.png',
    'tests/fixtures/images/page-10.png');
  await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===5,
    {timeout:30000});
  await seedProgress(page);
  await page.evaluate(()=>{localStorage.setItem('lppp-last-backup-progress','0');
    localStorage.removeItem('lppp-last-complete-backup-at');
    localStorage.removeItem('lppp-last-complete-all-at');});
  await page.reload({waitUntil:'networkidle0'});await sleep(700);
  let dates=await page.evaluate(()=>({
    light:document.querySelector('#backup-last').textContent,
    complete:document.querySelector('#backup-complete-last').textContent,
    card:document.querySelector('.backup').textContent.replace(/\s+/g,' ')}));
  check('v1.6.0 dates séparées + aucune complète au départ',
    dates.complete.includes('Aucune sauvegarde complète')
    &&dates.card.includes('Exporter une sauvegarde complète (avec les documents)'),
    JSON.stringify(dates));
  await page.evaluate(()=>document.querySelector('#btn-export-complete').click());await sleep(600);
  let exportState=await page.evaluate(()=>({
    open:document.querySelector('#dialog-backup-export').open,
    items:[...document.querySelectorAll('#backup-export-list .backup-select-item')]
      .map(e=>e.textContent.replace(/\s+/g,' ').trim()),
    checked:[...document.querySelectorAll('#backup-export-list input:checked')].length,
    total:document.querySelector('#backup-export-total').textContent,
    warning:document.querySelector('.backup-warning').textContent
      .replace(/\s+/g,' ').trim(),
    create:document.querySelector('#btn-backup-export-create').textContent,
  }));
  console.log('export complet v1.6.0:',JSON.stringify(exportState));
  check('v1.6.0 sélection export : 5 documents cochés, poids, avertissement',
    exportState.open&&exportState.items.length===5&&exportState.checked===5
    &&exportState.items.every(t=>t.includes('Poids du document : environ'))
    &&exportState.total.includes('5 documents choisis')
    &&exportState.total.includes('Poids de la sauvegarde : environ')
    &&exportState.warning.includes('Ce fichier contient tes documents eux-mêmes')
    &&exportState.warning.includes('Garde-le en lieu sûr'),
    JSON.stringify(exportState));
  // Géométrie sélection : 320 police 125%, 390, ordinateur, thèmes.
  for(const cfg of [{w:320,h:700,font:20},{w:390,h:844,font:16}]){
    await page.setViewport({width:cfg.w,height:cfg.h,isMobile:true,hasTouch:true});
    await page.evaluate(f=>{document.documentElement.style.fontSize=f+'px';},cfg.font);
    await sleep(350);
    const m=await page.evaluate(()=>{
      const dlg=document.querySelector('#dialog-backup-export');
      const label=document.querySelector('#backup-export-list label.backup-check');
      return {overflow:document.documentElement.scrollWidth-innerWidth,
        dlgOverflow:dlg.scrollWidth-dlg.clientWidth,
        labelH:label.getBoundingClientRect().height,
        createH:document.querySelector('#btn-backup-export-create')
          .getBoundingClientRect().height};});
    console.log(`sélection export v1.6.0 ${cfg.w}/${cfg.font}:`,JSON.stringify(m));
    check(`v1.6.0 sélection sans débordement ${cfg.w}px police ${cfg.font}`,
      m.overflow<=0&&m.dlgOverflow<=1&&m.labelH>=44&&m.createH>=44,
      JSON.stringify(m));
  }
  await page.evaluate(()=>{document.documentElement.style.fontSize='';});
  for(const theme of ['night','sepia','light']){
    await page.evaluate(t=>document.querySelector(
      `#view-library [data-theme-choice="${t}"]`).click(),theme);
    await sleep(250);
    const ok=await page.evaluate(()=>
      document.querySelector('#dialog-backup-export').open
      &&document.documentElement.scrollWidth<=innerWidth);
    check(`v1.6.0 sélection export thème ${theme}`,ok,'');
  }
  await page.setViewport({width:1440,height:900});await sleep(500);
  if(!(await page.evaluate(()=>document.querySelector('#dialog-backup-export').open))){
    await page.evaluate(()=>document.querySelector('#btn-export-complete').click());
    await sleep(600);
  }
  let desk=await page.evaluate(()=>{
    const dlg=document.querySelector('#dialog-backup-export');
    return {open:dlg.open,overflow:document.documentElement.scrollWidth-innerWidth,
      dlgOverflow:dlg.scrollWidth-dlg.clientWidth,
      dlgW:dlg.getBoundingClientRect().width};});
  check('v1.6.0 sélection export ordinateur sans débordement',
    desk.open&&desk.overflow<=0&&desk.dlgOverflow<=1,JSON.stringify(desk));
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  await sleep(400);
  if(!(await page.evaluate(()=>document.querySelector('#dialog-backup-export').open))){
    await page.evaluate(()=>document.querySelector('#btn-export-complete').click());await sleep(500);
  }
  // Décocher Markdown : total recalculé, puis recocher.
  const totalBefore=await page.$eval('#backup-export-total',e=>e.textContent);
  await page.evaluate(()=>{const item=[...document.querySelectorAll(
    '#backup-export-list .backup-select-item')]
    .find(e=>e.textContent.includes('Markdown'));
    item.querySelector('input').click();});
  await sleep(250);
  const totalPartial=await page.$eval('#backup-export-total',e=>e.textContent);
  check('v1.6.0 décocher un document recalcule le total (4 choisis)',
    totalPartial.includes('4 documents choisis')&&totalPartial!==totalBefore,
    totalBefore+' -> '+totalPartial);
  await page.evaluate(()=>{const item=[...document.querySelectorAll(
    '#backup-export-list .backup-select-item')]
    .find(e=>e.textContent.includes('Markdown'));
    item.querySelector('input').click();});
  await sleep(250);
  const checkedBeforeCreate=await page.evaluate(()=>
    document.querySelectorAll('#backup-export-list input:checked').length);
  check('v1.6.0 5 documents recochés avant création',checkedBeforeCreate===5,
    String(checkedBeforeCreate));
  cleanDl();await enableDownloads(page);
  const exportStart=Date.now();
  await page.evaluate(()=>document.querySelector('#btn-backup-export-create').click());
  const dl=await waitDownload();
  const exportMs=Date.now()-exportStart;
  check('v1.6.0 sauvegarde complète téléchargée (ZIP daté)',
    !!dl&&/^lecture-page-par-page-sauvegarde-complete-\d{4}-\d{2}-\d{2}\.zip$/
      .test(dl.name),JSON.stringify(dl));
  console.log('export complet:',JSON.stringify({...dl,exportMs}));
  // Copie stable : les exports suivants réutilisent le même nom de
  // fichier dans le dossier de téléchargement.
  const completeZipPath='tests/fixtures/backup-complete-v160.zip';
  fs.copyFileSync(dl.file,completeZipPath);
  const zipBuf=fs.readFileSync(completeZipPath);
  const entries=parseZip(zipBuf);
  const manifest=JSON.parse(entries.get('manifest.json').toString());
  const formats=manifest.documents.map(d=>d.format).sort();
  check('v1.6.0 manifeste : 5 formats, progression et signets inclus',
    manifest.type==='complete-backup'&&manifest.version===1
    &&JSON.stringify(formats)===JSON.stringify(['docx','images','md','pdf','txt'])
    &&manifest.documents.every(d=>d.states.length>=1&&Array.isArray(d.files))
    &&manifest.documents.find(d=>d.format==='pdf').title==='Tafseer renommé sauvegarde'
    &&manifest.documents.find(d=>d.format==='pdf').bookmarks[0].name==='Jabari sauvegarde',
    JSON.stringify(formats));
  check('v1.6.0 ZIP : sources, pages dérivées et assets présents, noms neutres',
    [...entries.keys()].every(n=>n==='manifest.json'||/^documents\/doc-\d+\//.test(n))
    &&[...entries.keys()].some(n=>n.endsWith('/source.pdf'))
    &&[...entries.keys()].some(n=>n.endsWith('/source.docx'))
    &&[...entries.keys()].filter(n=>n.endsWith('/pages.json')).length===4
    &&[...entries.keys()].filter(n=>/\/asset-\d+\./.test(n)).length>=3,
    [...entries.keys()].join(','));
  await sleep(600);
  dates=await page.evaluate(()=>({
    complete:document.querySelector('#backup-complete-last').textContent,
    counter:localStorage.getItem('lppp-last-backup-progress'),
    completeAll:localStorage.getItem('lppp-last-complete-all-at'),
    toast:document.querySelector('#toast').textContent}));
  const expectedProgress=manifest.documents.reduce(
    (s,d)=>s+d.states.length+d.bookmarks.length,0);
  check('v1.6.0 complète totale : date affichée + rappel réarmé',
    dates.complete.includes('Dernière sauvegarde complète')
    &&dates.counter===String(expectedProgress)&&!!dates.completeAll,
    JSON.stringify({...dates,expectedProgress}));
  // Export partiel : compteur non réarmé.
  await page.evaluate(()=>{localStorage.setItem('lppp-last-backup-progress','0');
    localStorage.removeItem('lppp-last-complete-all-at');});
  await page.evaluate(()=>document.querySelector('#btn-export-complete').click());await sleep(500);
  await page.evaluate(()=>{const item=[...document.querySelectorAll(
    '#backup-export-list .backup-select-item')]
    .find(e=>e.textContent.includes('Markdown'));
    item.querySelector('input').click();});
  cleanDl();
  await page.evaluate(()=>document.querySelector('#btn-backup-export-create').click());
  const dlPartial=await waitDownload();
  await sleep(500);
  const partialState=await page.evaluate(()=>({
    counter:localStorage.getItem('lppp-last-backup-progress'),
    completeAll:localStorage.getItem('lppp-last-complete-all-at'),
    toast:document.querySelector('#toast').textContent}));
  check('v1.6.0 complète partielle : rappel NON réarmé',
    !!dlPartial&&partialState.counter==='0'&&!partialState.completeAll
    &&partialState.toast.includes('partielle'),
    JSON.stringify(partialState));
  check('contexte21a zéro erreur console',a.errors.length===0,a.errors.join('|'));
  await ctxA.close();

  // --- Restauration bibliothèque vierge + déjà présent ---
  const ctxB=await browser.createBrowserContext();
  const b=await newPage(ctxB);const pageB=b.page;
  await pageB.goto(BASE,{waitUntil:'networkidle0'});
  const binput=await pageB.$('#backup-input');
  await binput.uploadFile(completeZipPath);await sleep(900);
  let restoreState=await pageB.evaluate(()=>({
    open:document.querySelector('#dialog-backup-restore').open,
    intro:document.querySelector('#backup-restore-intro').textContent,
    items:[...document.querySelectorAll('#backup-restore-list .backup-select-item')]
      .map(e=>e.textContent.replace(/\s+/g,' ').trim()),
    checked:[...document.querySelectorAll('#backup-restore-list input[type="checkbox"]:checked')].length,
  }));
  console.log('restauration v1.6.0:',JSON.stringify(restoreState));
  check('v1.6.0 écran restauration : 5 nouveaux documents cochés',
    restoreState.open&&restoreState.items.length===5&&restoreState.checked===5
    &&restoreState.items.every(t=>t.includes('Nouveau dans ta bibliothèque'))
    &&restoreState.intro.includes('rien n\'est écrasé sans ton choix'),
    JSON.stringify(restoreState));
  await pageB.setViewport({width:320,height:700,isMobile:true,hasTouch:true});
  await pageB.evaluate(()=>{document.documentElement.style.fontSize='20px';});
  await sleep(350);
  let m=await pageB.evaluate(()=>{
    const dlg=document.querySelector('#dialog-backup-restore');
    return {overflow:document.documentElement.scrollWidth-innerWidth,
      dlgOverflow:dlg.scrollWidth-dlg.clientWidth,
      startH:document.querySelector('#btn-backup-restore-start')
        .getBoundingClientRect().height};});
  check('v1.6.0 restauration 320px police 125% sans débordement',
    m.overflow<=0&&m.dlgOverflow<=1&&m.startH>=44,JSON.stringify(m));
  await pageB.evaluate(()=>{document.documentElement.style.fontSize='';});
  await pageB.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  await sleep(300);
  await pageB.evaluate(()=>document.querySelector('#btn-backup-restore-start').click());await sleep(2500);
  let summary=await pageB.$eval('#backup-result-text',e=>e.textContent);
  let data=await idbDocs(pageB);
  check('v1.6.0 aller-retour : 5 documents restaurés, résumé en toutes lettres',
    summary.includes('Documents restaurés avec leur progression')
    &&data.docs.length===5
    &&data.docs.some(d=>d.title==='Tafseer renommé sauvegarde'),
    summary.slice(0,200)+' '+JSON.stringify(data.docs));
  check('v1.6.0 progression et signets restaurés à l\'identique',
    data.states.length===expectedProgress
      -manifest.documents.reduce((s,d)=>s+d.bookmarks.length,0)
    &&data.bookmarks.length===manifest.documents.reduce(
      (s,d)=>s+d.bookmarks.length,0)
    &&data.bookmarks.some(x=>x.name==='Jabari sauvegarde'),
    JSON.stringify({states:data.states.length,bookmarks:data.bookmarks.length}));
  await pageB.$$eval('#dialog-backup button',els=>els[0].click());await sleep(400);
  const cards=await pageB.evaluate(()=>[...document.querySelectorAll('.doc-card')]
    .map(c=>c.textContent.replace(/\s+/g,' ').trim()));
  check('v1.6.0 bibliothèque restaurée : reprise et pages lues visibles',
    cards.length===5&&cards.some(t=>t.includes('Tafseer renommé sauvegarde')
      &&t.includes('2 pages lues sur 12')),
    JSON.stringify(cards));
  // Ouvrir Word restauré (pages dérivées) et Images restauré (assets).
  const openCard=async(page,needle)=>{
    await page.evaluate((n)=>{const card=[...document.querySelectorAll('.doc-card')]
      .find(c=>c.textContent.includes(n));
      card.querySelector('[data-action="resume"]').click();},needle);
    await page.waitForFunction(()=>!document.querySelector('#view-reader').hidden);
    await sleep(900);
  };
  await openCard(pageB,'Word');
  let reader=await pageB.evaluate(()=>({
    derivedHidden:document.querySelector('#derived-page').hidden,
    text:document.querySelector('#derived-page').textContent.trim().slice(0,80)}));
  check('v1.6.0 Word restauré lisible (pages dérivées figées)',
    !reader.derivedHidden&&reader.text.length>10,JSON.stringify(reader));
  await pageB.click('#btn-back-library');await sleep(600);
  await openCard(pageB,'Images');
  reader=await pageB.evaluate(()=>({
    imageHidden:document.querySelector('#image-page').hidden,
    src:document.querySelector('#image-page').src.slice(0,30)}));
  check('v1.6.0 livre d\'images restauré lisible (assets ordonnés)',
    !reader.imageHidden&&reader.src.startsWith('blob:'),JSON.stringify(reader));
  await pageB.click('#btn-back-library');await sleep(600);
  // Déjà présent : garder par défaut (progression locale plus récente).
  await pageB.evaluate(()=>new Promise((res,rej)=>{
    const r=indexedDB.open('lecture-page-par-page');
    r.onsuccess=()=>{const db=r.result;
      const tx=db.transaction(['documents','pageStates'],'readwrite');
      tx.objectStore('documents').getAll().onsuccess=e=>{
        const pdf=e.target.result.find(d=>(d.format||'pdf')==='pdf');
        tx.objectStore('pageStates').put({docId:pdf.id,page:4,state:'read'});};
      tx.oncomplete=res;tx.onerror=()=>rej(tx.error);};
    r.onerror=()=>rej(r.error);}));
  await binput.uploadFile(completeZipPath);await sleep(900);
  restoreState=await pageB.evaluate(()=>({
    items:[...document.querySelectorAll('#backup-restore-list .backup-select-item')]
      .map(e=>e.textContent.replace(/\s+/g,' ').trim()),
    keepChecked:[...document.querySelectorAll(
      '#backup-restore-list input[value="keep"]:checked')].length,
    radios:[...document.querySelectorAll('#backup-restore-list input[type="radio"]')].length,
  }));
  check('v1.6.0 déjà présent : statut clair, « garder » par défaut, aucun doublon annoncé',
    restoreState.items.every(t=>t.includes('Déjà dans ta bibliothèque'))
    &&restoreState.keepChecked===5&&restoreState.radios===10,
    JSON.stringify(restoreState));
  await pageB.evaluate(()=>document.querySelector('#btn-backup-restore-start').click());await sleep(1800);
  summary=await pageB.$eval('#backup-result-text',e=>e.textContent);
  data=await idbDocs(pageB);
  const pdfDoc=data.docs.find(d=>d.title==='Tafseer renommé sauvegarde');
  check('v1.6.0 garder : progression locale intacte, toujours 5 documents',
    summary.includes('progression actuelle gardée')&&data.docs.length===5
    &&data.states.some(s=>s.docId===pdfDoc.id&&s.page===4),
    summary.slice(0,200));
  await pageB.$$eval('#dialog-backup button',els=>els[0].click());await sleep(400);
  // Remplacer explicitement le PDF seulement.
  await binput.uploadFile(completeZipPath);await sleep(900);
  await pageB.evaluate(()=>{for(const item of document.querySelectorAll(
    '#backup-restore-list .backup-select-item')){
      const isPdf=item.textContent.includes('Tafseer renommé');
      const box=item.querySelector('input[type="checkbox"]');
      if(!isPdf&&box.checked)box.click();
      if(isPdf)item.querySelector('input[value="replace"]').click();
    }});
  await pageB.evaluate(()=>document.querySelector('#btn-backup-restore-start').click());await sleep(1800);
  summary=await pageB.$eval('#backup-result-text',e=>e.textContent);
  data=await idbDocs(pageB);
  check('v1.6.0 remplacer sur choix explicite : page 4 locale effacée, signet revenu',
    summary.includes('Progression remplacée')
    &&!data.states.some(s=>s.docId===pdfDoc.id&&s.page===4)
    &&data.bookmarks.some(x=>x.docId===pdfDoc.id&&x.name==='Jabari sauvegarde')
    &&data.docs.length===5,
    summary.slice(0,200));
  await pageB.$$eval('#dialog-backup button',els=>els[0].click());await sleep(300);
  check('contexte21b zéro erreur console',b.errors.length===0,b.errors.join('|'));
  await ctxB.close();

  // --- Sélection à l'import + espace insuffisant + hostiles ---
  const ctxC=await browser.createBrowserContext();
  const c=await newPage(ctxC);const pageC=c.page;
  await pageC.goto(BASE,{waitUntil:'networkidle0'});
  const cinput=await pageC.$('#backup-input');
  await cinput.uploadFile(completeZipPath);await sleep(900);
  await pageC.evaluate(()=>{for(const item of document.querySelectorAll(
    '#backup-restore-list .backup-select-item')){
      const box=item.querySelector('input[type="checkbox"]');
      if(!item.textContent.includes('Tafseer renommé')&&box.checked)box.click();
    }});
  await pageC.evaluate(()=>document.querySelector('#btn-backup-restore-start').click());await sleep(1800);
  data=await idbDocs(pageC);
  check('v1.6.0 sélection à l\'import : seul le PDF restauré',
    data.docs.length===1&&data.docs[0].title==='Tafseer renommé sauvegarde',
    JSON.stringify(data.docs));
  await pageC.$$eval('#dialog-backup button',els=>els[0].click());await sleep(300);
  // Chemin dangereux : refus global, bibliothèque intacte.
  const evilPath='tests/fixtures/backup-evil-path.zip';
  fs.writeFileSync(evilPath,makeZip([
    {name:'manifest.json',data:Buffer.from('{}')},
    {name:'documents/../evil.txt',data:Buffer.from('x')}]));
  await cinput.uploadFile(evilPath);await sleep(700);
  let toastText=await pageC.$eval('#toast',e=>e.textContent);
  data=await idbDocs(pageC);
  check('v1.6.0 chemin dangereux refusé, bibliothèque intacte',
    toastText.includes('Sauvegarde complète invalide')&&data.docs.length===1,
    toastText);
  // Zip-bomb déclarée : refus global.
  const bombPath='tests/fixtures/backup-bomb.zip';
  fs.writeFileSync(bombPath,makeZip([
    {name:'manifest.json',data:Buffer.from('{}'),declaredSize:2000000000}]));
  await cinput.uploadFile(bombPath);await sleep(700);
  toastText=await pageC.$eval('#toast',e=>e.textContent);
  check('v1.6.0 zip-bomb déclarée refusée',
    toastText.includes('Sauvegarde complète invalide'),toastText);
  check('contexte21c zéro erreur console',c.errors.length===0,c.errors.join('|'));
  await ctxC.close();

  // Corrompu (CRC) : document refusé, les autres restaurés.
  const ctxD=await browser.createBrowserContext();
  const dctx=await newPage(ctxD);const pageD=dctx.page;
  const corrupt=Buffer.from(zipBuf);
  // Retourner un octet dans les données de la source PDF.
  let pos=0,flipped=false;
  while(pos+30<=corrupt.length&&corrupt.readUInt32LE(pos)===0x04034b50){
    const compressed=corrupt.readUInt32LE(pos+18);
    const nameLen=corrupt.readUInt16LE(pos+26);
    const extraLen=corrupt.readUInt16LE(pos+28);
    const name=corrupt.subarray(pos+30,pos+30+nameLen).toString();
    const start=pos+30+nameLen+extraLen;
    if(name.endsWith('/source.pdf')){corrupt[start+100]^=0xFF;flipped=true;}
    pos=start+compressed;
  }
  const corruptPath='tests/fixtures/backup-corrupt.zip';
  fs.writeFileSync(corruptPath,corrupt);
  await pageD.goto(BASE,{waitUntil:'networkidle0'});
  const dinput=await pageD.$('#backup-input');
  await dinput.uploadFile(corruptPath);await sleep(900);
  await pageD.evaluate(()=>document.querySelector('#btn-backup-restore-start').click());await sleep(2500);
  summary=await pageD.$eval('#backup-result-text',e=>e.textContent);
  data=await idbDocs(pageD);
  check('v1.6.0 document corrompu refusé sans dommage, autres restaurés',
    flipped&&summary.includes('Documents refusés')&&data.docs.length===4
    &&!data.docs.some(x=>x.title==='Tafseer renommé sauvegarde'),
    summary.slice(0,300)+' docs='+data.docs.length);
  await pageD.$$eval('#dialog-backup button',els=>els[0].click());await sleep(300);
  check('contexte21d zéro erreur console',dctx.errors.length===0,dctx.errors.join('|'));
  await ctxD.close();

  // HTML piégé dans les pages dérivées : ré-assaini à la restauration.
  const ctxE=await browser.createBrowserContext();
  const ectx=await newPage(ctxE);const pageE=ectx.page;
  const hostileEntries=[...entries.entries()].map(([name,data])=>({name,data}));
  const manifest2=JSON.parse(entries.get('manifest.json').toString());
  const txtDoc=manifest2.documents.find(x=>x.format==='txt');
  const pagesFile=txtDoc.files.find(f=>f.role==='derived-pages');
  const pagesJson=JSON.parse(entries.get(pagesFile.path).toString());
  pagesJson.pages[0].html='<p>Texte sain</p><script>alert(1)</script>'
    +'<img src="x" onerror="alert(2)"><a href="javascript:alert(3)">lien</a>';
  const newPages=Buffer.from(JSON.stringify(pagesJson));
  pagesFile.size=newPages.length;
  pagesFile.sha256=crypto.createHash('sha256').update(newPages).digest('hex');
  for(const e of hostileEntries){
    if(e.name===pagesFile.path)e.data=newPages;
    if(e.name==='manifest.json')e.data=Buffer.from(JSON.stringify(manifest2));
  }
  const hostilePath='tests/fixtures/backup-hostile-html.zip';
  fs.writeFileSync(hostilePath,makeZip(hostileEntries));
  await pageE.goto(BASE,{waitUntil:'networkidle0'});
  const einput=await pageE.$('#backup-input');
  await einput.uploadFile(hostilePath);await sleep(900);
  await pageE.evaluate(()=>{for(const item of document.querySelectorAll(
    '#backup-restore-list .backup-select-item')){
      const box=item.querySelector('input[type="checkbox"]');
      if(!item.textContent.includes('Texte')&&box.checked)box.click();
    }});
  await pageE.evaluate(()=>document.querySelector('#btn-backup-restore-start').click());await sleep(2000);
  const derivedHtml=await pageE.evaluate(()=>new Promise((res,rej)=>{
    const r=indexedDB.open('lecture-page-par-page');
    r.onsuccess=()=>{const db=r.result;
      db.transaction('derivedPages','readonly').objectStore('derivedPages')
        .getAll().onsuccess=e=>res(e.target.result.map(p=>p.html).join('\n'));};
    r.onerror=()=>rej(r.error);}));
  check('v1.6.0 HTML piégé ré-assaini : aucun script/onerror/javascript:',
    derivedHtml.includes('Texte sain')&&!/<script/i.test(derivedHtml)
    &&!/onerror/i.test(derivedHtml)&&!/javascript:/i.test(derivedHtml),
    derivedHtml.slice(0,200));
  await pageE.$$eval('#dialog-backup button',els=>els[0].click());await sleep(300);
  check('contexte21e zéro erreur console',ectx.errors.length===0,ectx.errors.join('|'));
  await ctxE.close();

  // Espace insuffisant annoncé, rien commencé.
  const ctxF=await browser.createBrowserContext();
  const fctx=await newPage(ctxF);const pageF=fctx.page;
  await pageF.goto(BASE,{waitUntil:'networkidle0'});
  await pageF.evaluate(()=>{
    navigator.storage.estimate=async()=>({usage:0,quota:1000});});
  const finput=await pageF.$('#backup-input');
  await finput.uploadFile(completeZipPath);await sleep(900);
  await pageF.evaluate(()=>document.querySelector('#btn-backup-restore-start').click());await sleep(2000);
  summary=await pageF.$eval('#backup-result-text',e=>e.textContent);
  data=await idbDocs(pageF);
  check('v1.6.0 espace insuffisant : annoncé, rien commencé',
    summary.includes('pas assez de place')&&data.docs.length===0,
    summary.slice(0,200));
  await pageF.$$eval('#dialog-backup button',els=>els[0].click());await sleep(300);
  check('contexte21f zéro erreur console',fctx.errors.length===0,fctx.errors.join('|'));
  await ctxF.close();

  // Gros document ~39 Mo : annulation, export mesuré, restauration mesurée.
  const ctxG=await browser.createBrowserContext();
  const g=await newPage(ctxG);const pageG=g.page;
  await pageG.goto(BASE,{waitUntil:'networkidle0'});
  await pageG.evaluate(async()=>{
    const size=39*1024*1024;const chunks=[];let left=size;
    while(left>0){const n=Math.min(left,1024*1024);
      const arr=new Uint8Array(n);for(let o=0;o<n;o+=65536)crypto.getRandomValues(arr.subarray(o,Math.min(n,o+65536)));
      chunks.push(arr);left-=n;}
    chunks[0].set(new TextEncoder().encode('%PDF-1.7\n'));
    const blob=new Blob(chunks,{type:'application/pdf'});
    await new Promise((res,rej)=>{const r=indexedDB.open('lecture-page-par-page');
      r.onsuccess=()=>{const db=r.result;
        const tx=db.transaction(['documents','pageStates','bookmarks'],'readwrite');
        tx.objectStore('documents').put({id:'gros-livre-test',
          title:'Gros livre de test 39 Mo',fileName:'gros.pdf',format:'pdf',
          size,numPages:480,blob,addedAt:Date.now(),sha256:null,
          lastPage:101,lastOpenedAt:Date.now()});
        for(let pg=1;pg<=100;pg++)
          tx.objectStore('pageStates').put({docId:'gros-livre-test',page:pg,state:'read'});
        tx.objectStore('bookmarks').put({docId:'gros-livre-test',page:32,name:'Jabari'});
        tx.oncomplete=res;tx.onerror=()=>rej(tx.error);};
      r.onerror=()=>rej(r.error);});
  });
  await pageG.reload({waitUntil:'networkidle0'});await sleep(800);
  cleanDl();await enableDownloads(pageG);
  await pageG.evaluate(()=>document.querySelector('#btn-export-complete').click());await sleep(500);
  await pageG.evaluate(()=>document.querySelector('#btn-backup-export-create').click());
  await pageG.evaluate(()=>document.querySelector('#btn-backup-export-cancel').click());
  await sleep(1500);
  toastText=await pageG.$eval('#toast',e=>e.textContent);
  const cancelledFiles=fs.readdirSync(dlDir).filter(f=>f.endsWith('.zip'));
  check('v1.6.0 annulation création : aucun fichier créé',
    toastText.includes('Création annulée')&&cancelledFiles.length===0,
    toastText+' files='+cancelledFiles.join(','));
  await pageG.evaluate(()=>document.querySelector('#btn-export-complete').click());await sleep(500);
  const bigStart=Date.now();
  await pageG.evaluate(()=>document.querySelector('#btn-backup-export-create').click());
  const bigDl=await waitDownload(120000);
  const bigExportMs=Date.now()-bigStart;
  const heap=await pageG.evaluate(()=>
    performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null);
  console.log('gros export v1.6.0:',JSON.stringify({bigDl,bigExportMs,heapMo:heap}));
  check('v1.6.0 gros document 39 Mo exporté (temps mesuré)',
    !!bigDl&&bigDl.size>39*1024*1024&&bigExportMs<60000,
    JSON.stringify({bigDl,bigExportMs}));
  check('contexte21g zéro erreur console',g.errors.length===0,g.errors.join('|'));
  await ctxG.close();
  const ctxH=await browser.createBrowserContext();
  const h=await newPage(ctxH);const pageH=h.page;
  await pageH.goto(BASE,{waitUntil:'networkidle0'});
  const hinput=await pageH.$('#backup-input');
  await hinput.uploadFile(bigDl.file);await sleep(900);
  const restoreStart=Date.now();
  await pageH.evaluate(()=>document.querySelector('#btn-backup-restore-start').click());
  await pageH.waitForFunction(()=>
    document.querySelector('#dialog-backup').open
    &&document.querySelector('#backup-result-text').textContent
      .includes('Documents restaurés'),{timeout:120000});
  const bigRestoreMs=Date.now()-restoreStart;
  data=await idbDocs(pageH);
  console.log('grosse restauration v1.6.0:',JSON.stringify({bigRestoreMs,
    docs:data.docs,states:data.states.length,bookmarks:data.bookmarks.length}));
  check('v1.6.0 gros document 39 Mo restauré (100 pages, signet, reprise)',
    data.docs.length===1&&data.docs[0].numPages===480
    &&data.states.length===100&&data.bookmarks.length===1
    &&data.docs[0].lastPage===101,
    JSON.stringify({docs:data.docs,states:data.states.length}));
  await pageH.$$eval('#dialog-backup button',els=>els[0].click());await sleep(300);
  check('contexte21h zéro erreur console',h.errors.length===0,h.errors.join('|'));
  await ctxH.close();
}


// ===== Contexte 22 : v1.6.1 affichage police agrandie (retour réel) =====
// Défaut 1 : « Exporter une sauvegarde complète (avec les documents) »
// débordait des deux côtés à 390 px (nowrap, correctif ≤380 px seulement).
// Défaut 2 : la barre d'action sticky recouvrait zoom/plein écran et le
// statut dès que le contenu dépassait l'écran (police agrandie, barre
// d'adresse). Mesures avant correction : bouton scrollWidth 493 > 322 px
// à 390/150 %, chevauchement action/page-bar dans tous les cas testés.
{
  for(const [w,h,fs_] of [[390,844,100],[390,740,125],[390,740,150],[360,700,150],[320,640,150]]){
    const ctx=await browser.createBrowserContext();
    const {page,errors}=await newPage(ctx);
    await page.setViewport({width:w,height:h,isMobile:true,hasTouch:true});
    await page.goto(BASE,{waitUntil:'networkidle0'});
    await page.evaluate(v=>{document.documentElement.style.fontSize=v+'%';
      document.documentElement.dataset.theme='night';},fs_);
    await sleep(250);
    const lib=await page.evaluate(()=>{
      const btns=[...document.querySelectorAll('.backup-actions .btn')];
      return {innerW:innerWidth,scrollW:document.documentElement.scrollWidth,
        btns:btns.map(b=>{const r=b.getBoundingClientRect();
          return {sw:b.scrollWidth,cw:b.clientWidth,left:r.left,right:r.right,h:r.height};})};
    });
    check(`v1.6.1 sauvegarde sans débordement ${w}px police ${fs_}%`,
      lib.scrollW<=lib.innerW&&lib.btns.every(b=>b.sw<=b.cw+1&&b.left>=-1&&b.right<=lib.innerW+1&&b.h>=44),
      JSON.stringify(lib));
    const input=await page.$('#file-input');
    await input.uploadFile('tests/fixtures/protocole.pdf');
    await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length>=1,{timeout:15000});
    const docBtns=await page.evaluate(()=>[...document.querySelectorAll('.doc-actions .btn')]
      .map(b=>({sw:b.scrollWidth,cw:b.clientWidth})));
    check(`v1.6.1 actions document sans débordement ${w}px police ${fs_}%`,
      docBtns.every(b=>b.sw<=b.cw+1),JSON.stringify(docBtns));
    await page.evaluate(()=>document.querySelector('.btn-resume').click());
    await page.waitForFunction(()=>!document.querySelector('#view-reader').hidden,{timeout:15000});
    await sleep(700);
    const rd=await page.evaluate(()=>{
      const g=s=>{const r=document.querySelector(s).getBoundingClientRect();
        return {top:r.top,bottom:r.bottom,left:r.left,right:r.right};};
      const overlap=(a,b)=>a.top<b.bottom-1&&b.top<a.bottom-1;
      const zi=document.querySelector('#btn-zoom-in');const zr=zi.getBoundingClientRect();
      zi.scrollIntoView({block:'center'});
      const zr2=zi.getBoundingClientRect();
      const hit=document.elementFromPoint(zr2.left+zr2.width/2,zr2.top+zr2.height/2);
      const mr=document.querySelector('#btn-mark-read');
      mr.scrollIntoView({block:'center'});const mrr=mr.getBoundingClientRect();
      return {innerW:innerWidth,scrollW:document.documentElement.scrollWidth,
        cover:overlap(g('.action-bar'),g('.page-bar')),
        zoomHit:hit===zi||zi.contains(hit),
        markVisible:mrr.top>=-1&&mrr.bottom<=innerHeight+1&&mrr.height>=44,
        toolBtns:[...document.querySelectorAll('.tool-btn')]
          .map(b=>({sw:b.scrollWidth,cw:b.clientWidth})),
        actionBtns:[...document.querySelectorAll('.action-row .btn')]
          .map(b=>({sw:b.scrollWidth,cw:b.clientWidth,h:b.getBoundingClientRect().height}))};
    });
    check(`v1.6.1 lecteur sans chevauchement ${w}x${h} police ${fs_}%`,
      !rd.cover&&rd.zoomHit&&rd.markVisible&&rd.scrollW<=rd.innerW
      &&rd.toolBtns.every(b=>b.sw<=b.cw+2)
      &&rd.actionBtns.every(b=>b.sw<=b.cw+2&&b.h>=44),
      JSON.stringify(rd));
    check(`contexte22 ${w}/${fs_}% zéro erreur console`,errors.length===0,errors.join('|'));
    await ctx.close();
  }
}


// ===== Contexte 23 : interface anglaise v1.7.0 =====
{
  const setNavLang = (page, lang, extra) => page.evaluateOnNewDocument((l, ex) => {
    Object.defineProperty(navigator, 'language', { get: () => l, configurable: true });
    Object.defineProperty(navigator, 'languages', { get: () => [l], configurable: true });
    if (ex) { try { localStorage.setItem(ex[0], ex[1]); } catch (e) {} }
  }, lang, extra || null);
  const langState = (page) => page.evaluate(() => ({
    htmlLang: document.documentElement.lang,
    dir: document.documentElement.dir,
    tagline: document.querySelector('.app-header p')?.textContent || '',
    title: document.title,
    active: document.querySelector('[data-lang-choice].active')?.dataset.langChoice,
    stored: localStorage.getItem('lppp-lang'),
    privacyHref: document.querySelector('#privacy-link')?.getAttribute('href'),
  }));

  // 23a. Premier lancement, navigateur anglais -> anglais
  {
    const ctx = await browser.createBrowserContext(); const { page, errors } = await newPage(ctx);
    await setNavLang(page, 'en-US');
    await page.goto(BASE, { waitUntil: 'networkidle0' }); await sleep(500);
    let st = await langState(page);
    check('v1.7.0 premier lancement navigateur en -> anglais',
      st.htmlLang === 'en' && st.dir === 'ltr' && st.active === 'en'
      && st.tagline.includes('one page at a time') && st.title.includes('one page at a time')
      && st.privacyHref === 'privacy-en.html', JSON.stringify(st));
    check('v1.7.0 détection non persistée comme choix manuel', st.stored === null, JSON.stringify(st));
    // choix manuel français prioritaire + persistance
    await page.evaluate(() => document.querySelector('[data-lang-choice="fr"]').click());
    await sleep(600); st = await langState(page);
    check('v1.7.0 bascule manuelle vers français',
      st.htmlLang === 'fr' && st.active === 'fr' && st.stored === 'fr'
      && st.tagline.includes('une page à la fois') && st.privacyHref === 'privacy.html',
      JSON.stringify(st));
    await page.reload({ waitUntil: 'networkidle0' }); await sleep(500); st = await langState(page);
    check('v1.7.0 choix français persisté malgré navigateur en',
      st.htmlLang === 'fr' && st.active === 'fr', JSON.stringify(st));
    await page.evaluate(() => document.querySelector('[data-lang-choice="en"]').click());
    await sleep(600);
    await page.reload({ waitUntil: 'networkidle0' }); await sleep(500); st = await langState(page);
    check('v1.7.0 choix anglais persisté après rechargement',
      st.htmlLang === 'en' && st.active === 'en' && st.stored === 'en', JSON.stringify(st));
    check('contexte23a zéro erreur console', errors.length === 0, errors.join('|'));
    await ctx.close();
  }
  // 23b. Premier lancement non-anglais -> français ; lecteur existant -> français
  for (const [nav, extra, label] of [
    ['fr-FR', null, 'navigateur fr'],
    ['de-DE', null, 'navigateur de (repli)'],
    ['en-US', ['lppp-theme', 'night'], 'lecteur existant navigateur en'],
  ]) {
    const ctx = await browser.createBrowserContext(); const { page, errors } = await newPage(ctx);
    await setNavLang(page, nav, extra);
    await page.goto(BASE, { waitUntil: 'networkidle0' }); await sleep(500);
    const st = await langState(page);
    check(`v1.7.0 premier lancement ${label} -> français`,
      st.htmlLang === 'fr' && st.active === 'fr', JSON.stringify(st));
    check(`contexte23b ${label} zéro erreur console`, errors.length === 0, errors.join('|'));
    await ctx.close();
  }

  // 23c. Bascule sans perdre document, progression, signets, position
  //      + libellés clés, dates/poids/pluriels en-US, audit anti-français
  {
    const ctx = await browser.createBrowserContext(); const { page, errors } = await newPage(ctx);
    await setNavLang(page, 'fr-FR');
    await page.goto(BASE, { waitUntil: 'networkidle0' });
    const input = await page.$('#file-input');
    await input.uploadFile('tests/fixtures/protocole.pdf');
    await page.waitForFunction(() => document.querySelectorAll('.doc-card').length === 1, { timeout: 15000 });
    await page.evaluate(() => document.querySelector('.btn-resume').click());
    await page.waitForFunction(() => !document.querySelector('#view-reader').hidden, { timeout: 15000 });
    await sleep(800);
    await page.click('#btn-mark-read'); await sleep(700);   // page 1 lue -> page 2
    await page.click('#btn-bookmark-page'); await sleep(400);
    await page.type('#bookmark-name', 'Repère');
    await page.$$eval('#dialog-bookmark button', els => els.find(b => b.value === 'save').click());
    await sleep(600);
    const before = await page.evaluate(() => ({
      page: document.querySelector('#goto-input').value,
      bookmarks: document.querySelector('#bookmark-count').textContent,
    }));
    await page.click('#btn-back-library'); await sleep(600);
    // date de sauvegarde connue pour le format en-US
    await page.evaluate(() => localStorage.setItem('lppp-last-backup-at',
      String(new Date('2026-12-25T10:00:00').getTime())));
    await page.evaluate(() => document.querySelector('[data-lang-choice="en"]').click());
    await sleep(900);
    const lib = await page.evaluate(() => ({
      text: document.querySelector('#view-library').innerText,
      card: document.querySelector('.doc-card')?.innerText || '',
      backupLast: document.querySelector('#backup-last').textContent,
      storage: document.querySelector('#storage-usage-total')?.textContent || '',
    }));
    check('v1.7.0 bibliothèque anglaise (libellés clés)',
      lib.text.includes('Language') && lib.text.includes('Display')
      && lib.text.includes('Add a document') && lib.text.includes('Backup')
      && lib.text.includes('Privacy'), lib.text.slice(0, 300));
    check('v1.7.0 carte document anglaise + progression conservée',
      /1 page read/.test(lib.card) && /Resume/.test(lib.card), lib.card);
    check('v1.7.0 date de sauvegarde au format en-US',
      /December 25, 2026/.test(lib.backupLast), lib.backupLast);
    check('v1.7.0 poids en KB/MB (pas Ko/Mo)',
      !/\b(Ko|Mo|Go)\b/.test(lib.storage), lib.storage);
    await page.evaluate(() => document.querySelector('.btn-resume').click());
    await page.waitForFunction(() => !document.querySelector('#view-reader').hidden, { timeout: 15000 });
    await sleep(800);
    const rd = await page.evaluate(() => ({
      text: document.querySelector('#view-reader').innerText,
      page: document.querySelector('#goto-input').value,
      bookmarks: document.querySelector('#bookmark-count').textContent,
      mark: document.querySelector('#btn-mark-read').textContent,
    }));
    check('v1.7.0 lecteur anglais, même page et même signet après bascule',
      rd.page === before.page && rd.bookmarks === before.bookmarks
      && rd.mark.includes('Mark as read') && rd.text.includes('Short session')
      && rd.text.includes('Contents') && rd.text.includes('Bookmarks'),
      JSON.stringify({ page: rd.page, before, mark: rd.mark }));
    // carte + dialogue signets en anglais
    await page.click('#btn-open-map'); await sleep(600);
    const mapText = await page.$eval('#view-map', e => e.innerText);
    check('v1.7.0 carte anglaise', /Read \(/.test(mapText) && /To reread/.test(mapText)
      && /To read/.test(mapText), mapText.slice(0, 200));
    await page.click('#btn-map-back'); await sleep(700);
    await page.click('#btn-bookmarks'); await sleep(600);
    const dlg = await page.$eval('#dialog-reference', e => e.innerText);
    check('v1.7.0 dialogue signets anglais + pluriel one',
      dlg.includes('Bookmarks') && /1 bookmark in this document/.test(dlg), dlg.slice(0, 200));
    await page.evaluate(() => document.querySelector('#dialog-reference').close());
    await sleep(300);
    // audit systématique : aucun marqueur français sur les écrans principaux
    const audit = await page.evaluate(() => {
      const fr = ['Bibliothèque', 'Reprendre', 'Marquer comme', 'Signets',
        'Sauvegarde', 'Confidentialité', 'Affichage', 'Petite session',
        'Sommaire', 'à relire', 'pages lues', 'Ajouter un document',
        'Partager', 'Fermer', 'Précédente', 'Suivante', 'Exporter',
        'Dernière sauvegarde', 'Aucune sauvegarde', 'pages restantes'];
      const found = [];
      for (const el of document.querySelectorAll('body *')) {
        if (el.children.length) continue;
        const txt = (el.textContent || '').trim();
        const aria = el.getAttribute && (el.getAttribute('aria-label') || '');
        for (const w of fr) {
          if (txt.includes(w) || aria.includes(w)) found.push(w + ' :: ' + (txt || aria).slice(0, 60));
        }
      }
      return found;
    });
    check('v1.7.0 aucun texte français résiduel (écrans principaux, EN)',
      audit.length === 0, audit.join(' ; '));
    // confidentialité anglaise servie par le lien
    const href = await page.$eval('#privacy-link', e => e.getAttribute('href'));
    await page.goto(BASE + href, { waitUntil: 'networkidle0' });
    const priv = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      text: document.body.innerText.slice(0, 400),
      footer: document.querySelector('footer').textContent,
    }));
    check('v1.7.0 confidentialité anglaise (lang, contenu, version, date)',
      priv.lang === 'en' && priv.text.includes('Privacy')
      && priv.text.includes('sends no data')
      && priv.footer.includes('v1.7.0') && priv.footer.includes('December 25, 2026'),
      JSON.stringify(priv));
    check('contexte23c zéro erreur console', errors.length === 0, errors.join('|'));
    await ctx.close();
  }

  // 23d. Matrice d'affichage anglaise mesurée :
  // 320/360/390/1440 px × polices 100/125/150 % × Clair/Sépia/Nuit,
  // bibliothèque + lecteur + avis empilés, débordement/chevauchement 0.
  {
    const ctx = await browser.createBrowserContext(); const { page, errors } = await newPage(ctx);
    await setNavLang(page, 'en-US', ['lppp-lang', 'en']);
    await page.goto(BASE, { waitUntil: 'networkidle0' });
    const input = await page.$('#file-input');
    await input.uploadFile('tests/fixtures/protocole.pdf');
    await page.waitForFunction(() => document.querySelectorAll('.doc-card').length === 1, { timeout: 15000 });
    const measure = () => page.evaluate(() => {
      const over = document.documentElement.scrollWidth - innerWidth;
      const bad = [...document.querySelectorAll('#view-library .btn, #view-library .chip, #view-reader .btn, #view-reader .chip, .tool-btn')]
        .filter(el => el.offsetParent !== null && el.scrollWidth > el.clientWidth + 2)
        .map(el => (el.textContent || '').trim().slice(0, 40));
      const toast = document.querySelector('#toast').getBoundingClientRect();
      const upd = document.querySelector('#update-toast').getBoundingClientRect();
      const overlap = toast.height > 0 && upd.height > 0
        && toast.top < upd.bottom - 1 && upd.top < toast.bottom - 1
        && toast.left < upd.right - 1 && upd.left < toast.right - 1;
      return { over, bad, overlap };
    });
    for (const w of [320, 360, 390, 1440]) {
      for (const fs_ of [100, 125, 150]) {
        for (const theme of ['light', 'sepia', 'night']) {
          await page.setViewport({ width: w, height: w > 900 ? 900 : 740, isMobile: w <= 900, hasTouch: w <= 900 });
          await page.evaluate((f, th) => {
            document.documentElement.style.fontSize = f + '%';
            document.documentElement.dataset.theme = th;
            const t = document.querySelector('#toast');
            t.textContent = 'Page 2 marked as read. Happy reading!';
            t.hidden = false;
            document.querySelector('#update-toast').hidden = false;
          }, fs_, theme);
          await sleep(160);
          const lib = await measure();
          check(`v1.7.0 matrice EN bibliothèque ${w}px police ${fs_}% ${theme}`,
            lib.over <= 1 && lib.bad.length === 0 && !lib.overlap, JSON.stringify(lib));
          await page.evaluate(() => document.querySelector('.btn-resume').click());
          await page.waitForFunction(() => !document.querySelector('#view-reader').hidden, { timeout: 15000 });
          await sleep(350);
          const rd = await measure();
          check(`v1.7.0 matrice EN lecteur ${w}px police ${fs_}% ${theme}`,
            rd.over <= 1 && rd.bad.length === 0 && !rd.overlap, JSON.stringify(rd));
          await page.evaluate(() => document.querySelector('#btn-back-library').click());
          await sleep(250);
        }
      }
    }
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
      document.querySelector('#toast').hidden = true;
      document.querySelector('#update-toast').hidden = true;
    });
    check('contexte23d zéro erreur console', errors.length === 0, errors.join('|'));
    await ctx.close();
  }
}

console.log(`\n[ciblés] ${pass} réussis, ${fail} échecs`);
if(failures.length)console.log('Échecs:',failures.join(' ; '));
await browser.close(); server.close(); process.exit(fail?1:0);
