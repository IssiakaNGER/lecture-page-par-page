// Cohérence des versions et parité des clés de langue — Node seul,
// aucune dépendance. Lancer depuis la racine du projet :
// node tests/version-coherence.mjs
// La CI GitHub exécute ce fichier avant tout déploiement : une clé
// de langue manquante, inutilisée ou incohérente bloque donc la
// publication, comme une version incohérente.
import fs from 'node:fs';
const read = (f) => fs.readFileSync(f, 'utf8');
const app = read('app.js');
const html = read('index.html');
const version = (app.match(/const APP_VERSION = '(v[\d.]+)'/) || [])[1];
let fail = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`);
  if (!cond) {
    fail += 1;
    // Ligne FAIL lisible dans les annotations GitHub.
    console.log(`FAIL ${name}${extra ? ' — ' + extra : ''}`);
  }
};
check('APP_VERSION trouvée dans app.js', Boolean(version), version);
check('en-tête app.js', app.split('\n')[0].includes(version));
check('index.html #app-version',
  html.includes(`id="app-version">${version}<`));
check('privacy.html pied de page', read('privacy.html').includes(`· ${version} ·`));
check('privacy-en.html pied de page', read('privacy-en.html').includes(`· ${version} ·`));
const sw = read('sw.js');
check('sw.js commentaire CACHE_VERSION', sw.includes(`// ${version} `));
check('README section de version', read('README.md').includes(version));
const manifest = JSON.parse(read('manifest.webmanifest'));
if (manifest.version) {
  check('manifest.webmanifest version', `v${manifest.version}` === version);
}

/* ---------- Parité et intégrité des clés de langue ----------
   Dictionnaires : const FR = { ... } (et const EN = { ... } le
   jour venu) dans app.js, en JSON strict pour être relus ici.
   Toute clé utilisée doit exister, toute clé du dictionnaire
   doit être utilisée (ou justifiée ci-dessous), les variables
   {nom} des gabarits doivent correspondre aux appels, et le
   texte français statique de index.html doit être identique au
   dictionnaire (pas de dérive entre les deux copies). Quand un
   deuxième dictionnaire existera, il devra avoir exactement les
   mêmes clés et les mêmes variables que le français : une
   traduction incomplète bloquera la publication. */
const I18N_UNUSED_OK = {
  // clé: 'justification' — aucune pour l'instant.
};
const dicts = {};
for (const m of app.matchAll(/const ([A-Z]{2}) = (\{[\s\S]*?\n\});/g)) {
  try { dicts[m[1]] = JSON.parse(m[2]); } catch { /* pas un dictionnaire */ }
}
const fr = dicts.FR || {};
check('dictionnaire français présent', Object.keys(fr).length > 0,
  `${Object.keys(fr).length} clés`);
const appNoDict = app.replace(/const [A-Z]{2} = \{[\s\S]*?\n\};/g, '');

const used = new Map();
const use = (key, where) => {
  if (!used.has(key)) used.set(key, where);
};
// Appels directs t('clé') et ternaires t(cond ? 'a' : 'b').
for (const m of appNoDict.matchAll(/\bt\('(\w+)'/g)) {
  if (m[1] !== 'plural') use(m[1], 'app.js t()');
}
for (const m of appNoDict.matchAll(/\bt\(\w+ \? '(\w+)' : '(\w+)'/g)) {
  use(m[1], 'app.js t() ternaire');
  use(m[2], 'app.js t() ternaire');
}
// Clés dynamiques via registres explicites : plural(n, 'mot'),
// FORMAT_KEYS, UNSUPPORTED_HINTS, erreurs lazyOnce, unités.
for (const m of appNoDict.matchAll(/\bplural\([^,]+, '(\w+)'\)/g)) {
  use('plural' + m[1][0].toUpperCase() + m[1].slice(1), 'plural()');
}
for (const m of appNoDict.matchAll(/'(format\w+|unsupported\w+|module\w+|unit\w+|installHelp\w+)'/g)) {
  use(m[1], 'registre app.js');
}
use('formatDocument', 'formatLabel() repli');
// HTML statique.
for (const m of html.matchAll(/data-i18n(?:-[a-z]+)?="(\w+)"/g)) {
  use(m[1], 'index.html data-i18n');
}
const missing = [...used.keys()].filter((k) => !(k in fr));
check('parité i18n : aucune clé utilisée absente du dictionnaire',
  missing.length === 0, missing.join(', '));
const unused = Object.keys(fr).filter((k) => !used.has(k) && !(k in I18N_UNUSED_OK));
check('parité i18n : aucune clé du dictionnaire inutilisée sans justification',
  unused.length === 0, unused.join(', '));

// Variables {nom} : gabarits contre appels t('clé', { ... }).
const placeholders = (entry) => {
  const set = new Set();
  const texts = typeof entry === 'object' ? Object.values(entry) : [entry];
  for (const text of texts) {
    for (const m of String(text).matchAll(/\{(\w+)\}/g)) set.add(m[1]);
  }
  if (typeof entry === 'object') set.add('count');
  return set;
};
// Noms de variables d'un objet littéral, virgules de premier niveau.
const varNames = (obj) => {
  const names = [];
  let depth = 0; let quote = null; let part = '';
  const parts = [];
  for (const ch of obj) {
    if (quote) { part += ch; if (ch === quote) quote = null; continue; }
    if (ch === "'" || ch === '"' || ch === '`') { quote = ch; part += ch; continue; }
    if ('({['.includes(ch)) depth += 1;
    if (')}]'.includes(ch)) depth -= 1;
    if (ch === ',' && depth === 0) { parts.push(part); part = ''; continue; }
    part += ch;
  }
  if (part.trim()) parts.push(part);
  for (const p of parts) {
    const name = p.trim().match(/^(\w+)\s*(:|$)/);
    if (name) names.push(name[1]);
  }
  return names;
};
const varProblems = [];
for (const m of appNoDict.matchAll(/\bt\('(\w+)'(?:, \{([\s\S]*?)\})?\)/g)) {
  const key = m[1];
  if (!(key in fr) || key === 'plural') continue;
  // Ne garder que les objets de variables équilibrés : si le
  // contenu contient une accolade fermante de trop, l'appel a des
  // objets imbriqués et la regex s'est arrêtée trop tôt ; on
  // revérifie alors par comptage.
  let obj = m[2] || '';
  if (obj) {
    let depth = 0; let balanced = true;
    for (const ch of obj) {
      if (ch === '{') depth += 1;
      if (ch === '}') depth -= 1;
      if (depth < 0) balanced = false;
    }
    if (!balanced || depth !== 0) continue; // appel imbriqué : vérifié à la main
  }
  const want = placeholders(fr[key]);
  const got = new Set(varNames(obj));
  if (want.size !== got.size || [...want].some((v) => !got.has(v))) {
    varProblems.push(`${key} (attendu: ${[...want].join(',') || '∅'} ; reçu: ${[...got].join(',') || '∅'})`);
  }
}
check('parité i18n : variables des gabarits conformes aux appels',
  varProblems.length === 0, varProblems.join(' ; '));

// Entrées plurielles : catégories one/other au minimum.
const pluralProblems = Object.entries(fr)
  .filter(([, v]) => typeof v === 'object')
  .filter(([, v]) => !('one' in v) || !('other' in v))
  .map(([k]) => k);
check('parité i18n : entrées plurielles complètes (one/other)',
  pluralProblems.length === 0, pluralProblems.join(', '));

// Identité du français statique : index.html contre dictionnaire.
const norm = (s) => s.replace(/\s+/g, ' ');
const identityProblems = [];
for (const m of html.matchAll(/<(\w+)[^>]*\bdata-i18n="(\w+)"[^>]*>([\s\S]*?)<\/\1>/g)) {
  const [, , key, inner] = m;
  if (key in fr && norm(inner) !== norm(String(fr[key]))) {
    identityProblems.push(`${key} (html: « ${norm(inner)} » ; dico: « ${norm(String(fr[key]))} »)`);
  }
}
for (const m of html.matchAll(/<(\w+)[^>]*\bdata-i18n-html="(\w+)"[^>]*>([\s\S]*?)<\/\1>/g)) {
  const [, , key, inner] = m;
  if (key in fr && norm(inner) !== norm(String(fr[key]))) {
    identityProblems.push(`${key} (html: « ${norm(inner)} » ; dico: « ${norm(String(fr[key]))} »)`);
  }
}
for (const m of html.matchAll(/data-i18n-(aria|placeholder|content)="(\w+)"[^>]*?\b(?:aria-label|placeholder|content)="([^"]*)"/g)) {
  const [, , key, value] = m;
  if (key in fr && value !== String(fr[key])) {
    identityProblems.push(`${key} (attribut: « ${value} » ; dico: « ${fr[key]} »)`);
  }
}
for (const m of html.matchAll(/\b(?:aria-label|placeholder|content)="([^"]*)"[^>]*?data-i18n-(aria|placeholder|content)="(\w+)"/g)) {
  const [, value, , key] = m;
  if (key in fr && value !== String(fr[key])) {
    identityProblems.push(`${key} (attribut: « ${value} » ; dico: « ${fr[key]} »)`);
  }
}
check('parité i18n : français statique identique au dictionnaire',
  identityProblems.length === 0, identityProblems.join(' ; '));

// Autres langues présentes : mêmes clés, mêmes variables que FR.
for (const [code, dict] of Object.entries(dicts)) {
  if (code === 'FR') continue;
  const problems = [];
  for (const key of Object.keys(fr)) {
    if (!(key in dict)) { problems.push(`${key} absente`); continue; }
    const a = placeholders(fr[key]);
    const b = placeholders(dict[key]);
    if (a.size !== b.size || [...a].some((v) => !b.has(v))) {
      problems.push(`${key} variables différentes`);
    }
    if (typeof fr[key] === 'object' && typeof dict[key] !== 'object') {
      problems.push(`${key} devrait être un objet pluriel`);
    }
  }
  for (const key of Object.keys(dict)) {
    if (!(key in fr)) problems.push(`${key} en trop`);
  }
  check(`parité i18n : dictionnaire ${code} aligné sur FR`,
    problems.length === 0, problems.join(' ; '));
}

console.log(fail ? `\n${fail} incohérence(s)` : `\nVersions cohérentes : ${version} · parité i18n OK (${Object.keys(fr).length} clés)`);
process.exit(fail ? 1 : 0);
