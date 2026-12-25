// Suite de non-régression Lecture page par page (puppeteer-core + Chrome système)
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = process.env.ROOT;               // dossier servi
const LABEL = process.env.LABEL || 'run';
const SHOT = process.env.SHOT || '';
const EXPECT_VERSION = process.env.EXPECT_VERSION || '';
const CHROME = process.env.CHROME || '/usr/bin/chromium';
let pass = 0, fail = 0; const failures = [];
const check = (name, cond, extra='') => { if (cond) { pass++; } else { fail++; failures.push(name+' '+extra); console.log('FAIL', name, extra); } };

const mime = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.ico':'image/x-icon','.bcmap':'application/octet-stream','.ttf':'font/ttf'};
const server = http.createServer((req,res)=>{
  let p = decodeURIComponent(new URL(req.url,'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, {'Content-Type': mime[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'});
  fs.createReadStream(f).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

const browser = await puppeteer.launch({executablePath:CHROME, headless:'new',
  args:['--no-sandbox','--disable-dev-shm-usage','--lang=fr-FR']});
const page = await browser.newPage();
// Suite gardée en français (v1.7.0) : navigateur fr-FR simulé.
await page.evaluateOnNewDocument(()=>{
  Object.defineProperty(navigator,'language',{get:()=>'fr-FR',configurable:true});
  Object.defineProperty(navigator,'languages',{get:()=>['fr-FR','fr'],configurable:true});
});
const errors = [];
page.on('console', m=>{ if (m.type()==='error') errors.push(m.text()); });
page.on('pageerror', e=>errors.push(String(e)));
const sleep = ms=>new Promise(r=>setTimeout(r,ms));
async function shot(name){ if (SHOT) await page.screenshot({path:`${SHOT}-${name}.png`}); }

// ---- Mobile 390x844 : parcours complet ----
await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
await page.goto(BASE,{waitUntil:'networkidle0'});
await page.waitForSelector('#library-list');
check('bibliothèque vide onboarding', await page.$eval('#onboarding',e=>!e.hidden));
const versionShown = await page.$eval('#app-version',e=>e.textContent.trim());
console.log('version affichée:', versionShown);
if (EXPECT_VERSION) check('version affichée = '+EXPECT_VERSION, versionShown===EXPECT_VERSION, versionShown);

// import 2 PDF même titre/pages (contenus différents) + 1 autre
const input = await page.$('#file-input');
await input.uploadFile('tests/fixtures/livre-a.pdf','tests/fixtures/livre-b.pdf','tests/fixtures/protocole.pdf');
await page.waitForFunction(()=>document.querySelectorAll('.doc-card').length===3,{timeout:20000});
check('import 3 PDF', true);
await shot('mobile-biblio');

// boutons de la bibliothèque : rangée régulière, icônes en coin
const libBtns = await page.evaluate(()=>[...document.querySelectorAll('.doc-card')].map(card=>{
  const r=card.querySelector('[data-action="resume"]').getBoundingClientRect();
  const m=card.querySelector('[data-action="map"]').getBoundingClientRect();
  const icons=[...card.querySelectorAll('.doc-icon-btn')].map(b=>{
    const bcr=b.getBoundingClientRect();
    return {w:Math.round(bcr.width),h:Math.round(bcr.height),
      label:b.getAttribute('aria-label')||'', inHead:!!b.closest('.doc-head')};
  });
  return {resumeH:Math.round(r.height), mapH:Math.round(m.height),
    sameTop:Math.abs(r.top-m.top)<=1, icons,
    resumeFits:card.querySelector('[data-action="resume"]').scrollWidth
      <=card.querySelector('[data-action="resume"]').clientWidth+1};
}));
console.log('boutons biblio:', JSON.stringify(libBtns[0]));
check('biblio Reprendre une ligne hauteur normale',
  libBtns.every(b=>b.resumeH<=54 && b.resumeFits));
check('biblio Carte même hauteur alignée',
  libBtns.every(b=>Math.abs(b.resumeH-b.mapH)<=1 && b.sameTop));
check('biblio icônes 44px en coin avec libellés',
  libBtns.every(b=>b.icons.length===2 && b.icons.every(i=>i.w>=44&&i.h>=44&&i.inHead&&i.label.length>3)));

// ouvrir le premier livre, marquer pages, signet, recherche
await page.$$eval('.doc-card [data-action="resume"]', els=>els[0].click());
await page.waitForSelector('#view-reader:not([hidden])');
await sleep(1200);
check('lecteur ouvert page rendue', await page.$eval('#page-canvas',c=>c.width>0));
await page.click('#btn-mark-read'); await sleep(700);
await page.click('#btn-mark-read'); await sleep(700);
const gotoVal = await page.$eval('#goto-input',e=>e.value);
check('marquage avance à la page 3', gotoVal==='3', gotoVal);
await page.click('#btn-reread'); await sleep(500);
check('statut à relire', (await page.$eval('#page-status',e=>e.textContent)).includes('relire'));
// signet
await page.click('#btn-bookmark-page'); await sleep(400);
await page.type('#bookmark-name','Jabari');
await page.$$eval('#dialog-bookmark button', els=>els.find(b=>b.value==='save').click());
await sleep(600);
check('signet créé compteur', (await page.$eval('#bookmark-count',e=>e.textContent)).includes('1'));
// recherche + surlignage
await page.click('#btn-search'); await sleep(400);
await page.type('#search-input','Deaf');
await page.$$eval('#search-form button', els=>els[0].click());
await page.waitForFunction(()=>document.querySelectorAll('.reference-item').length>0,{timeout:20000});
check('résultats recherche', true);
await page.$$eval('.reference-item', els=>els[0].click());
await sleep(1500);
const hl = await page.$$eval('.search-highlight', els=>els.length);
check('surlignage sur la page', hl>0, String(hl));
const hlStyle = await page.$eval('.search-highlight', e=>{const s=getComputedStyle(e);return s.backgroundColor+'|'+s.borderTopWidth;}).catch(()=>'');
console.log('style surlignage:', hlStyle);
await shot('mobile-lecteur');
// carte
await page.click('#btn-open-map'); await sleep(600);
check('carte cellules', await page.$$eval('.map-cell',els=>els.length)>=6);
await page.click('#btn-map-back'); await sleep(800);
await page.click('#btn-back-library'); await sleep(600);

// export sauvegarde (capture du téléchargement via CDP)
const client = await page.createCDPSession();
await client.send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:'tests/fixtures/dl'});
fs.mkdirSync('tests/fixtures/dl',{recursive:true});
for (const f of fs.readdirSync('tests/fixtures/dl')) fs.unlinkSync('tests/fixtures/dl/'+f);
// Clic évalué : le tap émulé est décalé d'une hauteur de bouton sur
// cette carte basse de page (constaté v1.6.0), l'export lui-même est réel.
await page.evaluate(()=>document.querySelector('#btn-export-backup').click()); await sleep(1500);
const dl = fs.readdirSync('tests/fixtures/dl');
check('export téléchargé', dl.length===1, dl.join(','));
let backup=null;
if (dl.length){ backup=JSON.parse(fs.readFileSync('tests/fixtures/dl/'+dl[0],'utf8'));
  console.log('backup version', backup.version, 'docs', backup.documents.length,
    'sha présents', backup.documents.filter(d=>d.sha256).length); }
if (process.env.EXPECT_SHA) check('empreintes SHA-256 dans sauvegarde',
  backup && backup.documents.every(d=>/^[0-9a-f]{64}$/.test(d.sha256||'')));

// date de dernière sauvegarde
const backupCardText = await page.$eval('.backup',e=>e.textContent);
console.log('carte sauvegarde:', backupCardText.replace(/\s+/g,' ').slice(0,220));
if (process.env.EXPECT_SHA) check('date dernière sauvegarde affichée', /Dernière sauvegarde/.test(backupCardText));

// ---- Desktop 1440x900 ----
await page.setViewport({width:1440,height:900});
await sleep(600);
const layout = await page.evaluate(()=>{
  const v=document.querySelector('#view-library').getBoundingClientRect();
  const card=document.querySelector('.doc-card')?.getBoundingClientRect();
  return {viewW:Math.round(v.width), viewX:Math.round(v.x), cardW:card?Math.round(card.width):0,
    scrollW:document.documentElement.scrollWidth, innerW:innerWidth};
});
console.log('desktop biblio:', JSON.stringify(layout));
check('desktop pas de débordement horizontal', layout.scrollW<=layout.innerW+1);
if (process.env.EXPECT_DESKTOP) {
  check('desktop largeur contenue <=1160', layout.viewW<=1160, String(layout.viewW));
  check('desktop centrée', layout.viewX>80, String(layout.viewX));
  check('desktop carte proportionnée <=520', layout.cardW>0 && layout.cardW<=520, String(layout.cardW));
}
await shot('desktop-biblio');
await page.$$eval('.doc-card [data-action="resume"]', els=>els[0].click());
await sleep(1500);
const rlayout = await page.evaluate(()=>{
  const v=document.querySelector('#view-reader').getBoundingClientRect();
  const c=document.querySelector('#page-canvas').getBoundingClientRect();
  const t=document.querySelector('.reader-tools').getBoundingClientRect();
  return {viewW:Math.round(v.width), canvasW:Math.round(c.width), toolsW:Math.round(t.width),
    scrollW:document.documentElement.scrollWidth, innerW:innerWidth};
});
console.log('desktop lecteur:', JSON.stringify(rlayout));
check('desktop lecteur pas de débordement', rlayout.scrollW<=rlayout.innerW+1);
if (process.env.EXPECT_DESKTOP) check('v1.4.7 desktop lecteur pleine largeur utile (1100-1280, page >=1000)', rlayout.viewW>=1100&&rlayout.viewW<=1280&&rlayout.canvasW>=1000, JSON.stringify(rlayout));
await shot('desktop-lecteur');

// tablette 1024x768 + mobile 360 police 125%
await page.setViewport({width:1024,height:768}); await sleep(500);
check('tablette pas de débordement', await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
await page.click('#btn-back-library'); await sleep(600);
await page.setViewport({width:360,height:800,isMobile:true,hasTouch:true});
await page.evaluate(()=>{document.documentElement.style.fontSize='125%';});
await sleep(500);
check('mobile 360 police125 pas de débordement', await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
const lib360 = await page.evaluate(()=>[...document.querySelectorAll('.doc-card')].map(card=>{
  const r=card.querySelector('[data-action="resume"]');
  const m=card.querySelector('[data-action="map"]').getBoundingClientRect();
  const rr=r.getBoundingClientRect();
  return {resumeH:Math.round(rr.height), sameTop:Math.abs(rr.top-m.top)<=1,
    fits:r.scrollWidth<=r.clientWidth+1,
    inCard:rr.right<=card.getBoundingClientRect().right+1 && m.right<=card.getBoundingClientRect().right+1};
}));
console.log('boutons biblio 360/125%:', JSON.stringify(lib360[0]));
check('biblio 360 police125 rangée régulière sans débordement',
  lib360.every(b=>b.resumeH<=56 && b.sameTop && b.fits && b.inCard));
await shot('mobile360-biblio');
await page.evaluate(()=>{document.documentElement.style.fontSize='';});

check('zéro erreur console', errors.length===0, errors.slice(0,3).join(' | '));
console.log(`\n[${LABEL}] ${pass} réussis, ${fail} échecs`);
if (failures.length) console.log('Échecs:', failures.join(' ; '));
await browser.close(); server.close();
process.exit(fail?1:0);
