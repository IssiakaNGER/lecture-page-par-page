import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import crypto from 'node:crypto';
let ROOT = process.env.ROOT;
const CHROME=process.env.CHROME||'/usr/bin/chromium';
let pass=0,fail=0; const failures=[];
const check=(n,c,x='')=>{c?pass++:(fail++,failures.push(n+' '+x),console.log('FAIL',n,x));};
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.ico':'image/x-icon'};
const server=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://x').pathname); if(p.endsWith('/'))p+='index.html';
 const f=path.join(ROOT,p); if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}
 res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(res);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const BASE=`http://127.0.0.1:${server.address().port}/`;
const browser=await puppeteer.launch({executablePath:CHROME,headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const shaA=crypto.createHash('sha256').update(fs.readFileSync('tests/fixtures/livre-a.pdf')).digest('hex');
const shaB=crypto.createHash('sha256').update(fs.readFileSync('tests/fixtures/livre-b.pdf')).digest('hex');
console.log('shaA',shaA.slice(0,12),'shaB',shaB.slice(0,12));

async function newPage(ctx){
  const page=await ctx.newPage(); const errors=[];
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  return {page,errors};
}
const idbDocs=(page)=>page.evaluate(()=>new Promise((res,rej)=>{
  const r=indexedDB.open('lecture-page-par-page'); r.onsuccess=()=>{const db=r.result;
    const tx=db.transaction(['documents','pageStates','bookmarks'],'readonly');
    const out={}; let n=0; const done=()=>{if(++n===3)res(out);};
    tx.objectStore('documents').getAll().onsuccess=e=>{out.docs=e.target.result.map(d=>({id:d.id,title:d.title,numPages:d.numPages,sha256:d.sha256||null}));done();};
    tx.objectStore('pageStates').getAll().onsuccess=e=>{out.states=e.target.result;done();};
    tx.objectStore('bookmarks').getAll().onsuccess=e=>{out.bookmarks=e.target.result;done();};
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
  check('message empreinte ne correspond pas', dlgX.includes('empreinte'), dlgX.slice(0,160));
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
  await page.click('#btn-export-backup'); await sleep(1500);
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
    empty.includes('aucun texte arabe extractible')||empty.includes('Aucun texte arabe extractible'),
    empty);
  check('contexte6 zéro erreur console', errors.length===0, errors.join('|'));
  await ctx.close();
}

console.log(`\n[ciblés] ${pass} réussis, ${fail} échecs`);
if(failures.length)console.log('Échecs:',failures.join(' ; '));
await browser.close(); server.close(); process.exit(fail?1:0);
