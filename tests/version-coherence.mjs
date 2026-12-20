// Cohérence des versions entre fichiers — Node seul, aucune dépendance.
// Lancer depuis la racine du projet : node tests/version-coherence.mjs
import fs from 'node:fs';
const read = (f) => fs.readFileSync(f, 'utf8');
const app = read('app.js');
const version = (app.match(/const APP_VERSION = '(v[\d.]+)'/) || [])[1];
let fail = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`);
  if (!cond) fail += 1;
};
check('APP_VERSION trouvée dans app.js', Boolean(version), version);
check('en-tête app.js', app.split('\n')[0].includes(version));
check('index.html #app-version',
  read('index.html').includes(`id="app-version">${version}<`));
check('privacy.html pied de page', read('privacy.html').includes(`· ${version} ·`));
const sw = read('sw.js');
check('sw.js commentaire CACHE_VERSION', sw.includes(`// ${version} `));
check('README section de version', read('README.md').includes(version));
const manifest = JSON.parse(read('manifest.webmanifest'));
if (manifest.version) {
  check('manifest.webmanifest version', `v${manifest.version}` === version);
}
console.log(fail ? `\n${fail} incohérence(s) de version` : `\nVersions cohérentes : ${version}`);
process.exit(fail ? 1 : 0);
