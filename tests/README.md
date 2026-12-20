# Tests de non-régression

Ces tests vérifient que chaque nouvelle version ne dégrade rien :
parcours complet (import, lecture, marquage, signets, recherche et
surlignage, carte, export), mise en page mobile / tablette /
ordinateur, restauration de sauvegarde par empreinte SHA-256
(y compris anciennes sauvegardes et cas ambigus), date de dernière
sauvegarde, montée de version avec données existantes, et formats
v1.4.0 (images/TXT/Markdown/DOCX : import, pagination stable,
recherche et surlignage, signets/carte/sessions, thèmes, sauvegarde
v4, rejets et chargement paresseux des modules).

Ils ne font pas partie de l'application servie : le workflow de
déploiement n'assemble que les fichiers de l'app dans `_site`.

## Lancer

Prérequis : Node.js et un navigateur Chromium/Chrome.

```bash
# 1. Cohérence des versions (aucune dépendance)
node tests/version-coherence.mjs

# 2. Fixtures de démonstration (PDF, arabe, images, TXT, MD, DOCX)
python3 tests/gen-fixtures.py

# 3. Suite principale + tests ciblés (puppeteer-core)
npm install --no-save puppeteer-core
CHROME=/chemin/vers/chrome ROOT=$PWD LABEL="vX.Y.Z" \
  EXPECT_VERSION=vX.Y.Z EXPECT_SHA=1 EXPECT_DESKTOP=1 \
  node tests/e2e.mjs
CHROME=/chemin/vers/chrome ROOT=$PWD \
  OLD_ROOT=/chemin/vers/ancienne-version \
  node tests/targeted.mjs
```

`ROOT` est le dossier servi par le serveur de test intégré ;
`OLD_ROOT` (optionnel, pour le test de montée de version) est une
copie de la version précédente, servie sur la même origine avant
bascule vers `ROOT`.
