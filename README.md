# Lecture page par page — PWA personnelle

Une petite application de lecture pour les gros livres PDF (un Tafsir, par
exemple) : tu ajoutes un PDF, tu lis **une page à la fois**, tu marques
chaque page comme **lue**, et l'application te ramène toujours à la
**première page non lue**. Impossible de se perdre entre ce qui est lu et
ce qui ne l'est pas.

C'est une **PWA** (application web installable) : une fois hébergée en
HTTPS et installée sur le téléphone, elle a son icône sur l'écran
d'accueil, s'ouvre en plein écran et fonctionne **sans connexion**,
parfait pour les déplacements.

## Fonctionnalités

- **Bibliothèque** : importer un ou plusieurs PDF (texte ou scannés en
  image), renommer, supprimer, progression en %, bouton
  « Reprendre · page N ».
- **Lecteur** : une seule page ajustée à la largeur, zoom +/−,
  précédent/suivant, aller à une page, statut de la page
  (à lire / lue / à relire).
- **Marquer comme lue** : un gros bouton qui marque la page et avance à
  la suivante. **Démarquer** et **À relire** sont juste en dessous.
- **Petites sessions** de 1, 3 ou 5 pages, avec un résumé de fin qui
  indique la page de reprise.
- **Carte du livre** : grille de toutes les pages (groupées par 50),
  colorées lues / à relire / à lire, accès direct à chaque page.
- **Plein écran** : la page occupe tout l'écran, contrôles flottants
  discrets qui se masquent tout seuls et réapparaissent d'un appui.
- **Marquer une plage** : marquer d'un coup les pages X à Y comme lues
  (ou les démarquer) — utile pour restaurer une progression déjà faite.
- **Hors ligne complet** après la première visite : l'application et
  PDF.js sont mis en cache sur l'appareil (service worker).

## Confidentialité

Tout reste **sur ton appareil** :

- les PDF importés et la progression sont stockés dans la base locale du
  navigateur (IndexedDB) ;
- aucun fichier n'est envoyé sur Internet, il n'y a ni compte, ni
  serveur, ni suivi ;
- l'application demande au navigateur de conserver ces données
  durablement (`navigator.storage.persist()`).

Conséquence : si tu changes de téléphone ou effaces les données du
navigateur, il faudra réimporter les PDF et restaurer la progression
avec « Marquer une plage ».

## Tester en local (sur l'ordinateur)

Il faut servir les fichiers en HTTP (l'ouverture directe du fichier
`index.html` ne permet ni le service worker ni l'installation) :

```bash
cd lecture-page-par-page-pwa
python3 -m http.server 8000
```

Puis ouvrir <http://localhost:8000> dans Chrome. `localhost` est
considéré comme un contexte sécurisé : le service worker et
l'installation y fonctionnent pour tester.

## Mettre en ligne en HTTPS (une seule fois)

L'installation sur Android exige une adresse **HTTPS**. Trois options
gratuites, au choix — le projet est un simple dossier de fichiers
statiques, aucun réglage spécial :

### Option A — Netlify Drop (le plus simple, sans compte Git)

1. Aller sur <https://app.netlify.com/drop>.
2. Glisser-déposer le dossier `lecture-page-par-page-pwa`
   (ou le fichier ZIP) dans la page.
3. Netlify donne une adresse du type `https://quelque-chose.netlify.app`.
   C'est l'adresse à ouvrir sur le téléphone.

### Option B — Vercel

1. Créer un compte sur <https://vercel.com> (connexion GitHub possible).
2. « Add New… → Project », importer le dépôt contenant ce dossier
   (ou utiliser la CLI : `npx vercel deploy --prod` dans le dossier).
3. Aucun réglage de build : c'est un site statique.
4. Vercel donne une adresse `https://….vercel.app`.

### Option C — GitHub Pages

1. Créer un dépôt GitHub et y pousser le contenu de ce dossier
   (à la racine du dépôt, ou dans un sous-dossier).
2. Dans le dépôt : **Settings → Pages → Build and deployment**,
   choisir la branche `main` et le dossier racine, puis enregistrer.
3. L'adresse sera `https://<utilisateur>.github.io/<dépôt>/`.

> Note : l'application elle-même ne contient aucun livre. Même si
> l'adresse est publique, tes PDF et ta progression ne quittent jamais
> ton téléphone.

## Installer sur Android

1. Ouvrir l'adresse HTTPS dans **Chrome** sur le téléphone.
2. Toucher le bouton **« Installer l'application »** dans la page,
   ou le menu **⋮ → Installer l'application**
   (ou « Ajouter à l'écran d'accueil »).
3. L'icône « Lecture » apparaît sur l'écran d'accueil. Au premier
   lancement, importer le PDF du Tafsir ; ensuite tout fonctionne
   hors ligne.

## Restaurer la progression du prototype Muse

Cette PWA est séparée du prototype dans Muse : le PDF doit être
**réimporté** ici. Pour retrouver la progression déjà faite
(par exemple 18 pages lues, reprise à la page 19) :

1. Importer le PDF dans la bibliothèque.
2. Ouvrir le document, toucher **« Plage… »** sous le lecteur.
3. De la page **1** à la page **18** → **« Marquer comme lues »**.
4. Le bouton « Reprendre » indiquera alors la page 19.

## Limites connues

- **Stockage du navigateur** : les PDF vivent dans IndexedDB. Un gros
  PDF scanné (plusieurs dizaines de Mo) est accepté, mais l'espace
  disponible dépend du téléphone. Effacer les données du site ou
  désinstaller l'application efface les livres et la progression.
- **Pas de synchronisation** entre appareils (c'est le prix du
  100 % local). La progression se restaure avec « Marquer une plage ».
- **PDF protégés par mot de passe** : non pris en charge.
- **Recherche dans le texte** : pas encore ; le rendu est en image
  (canvas), ce qui convient aussi aux PDF scannés.
- **Mises à jour** : après avoir modifié les fichiers et redéployé,
  augmenter `CACHE_VERSION` dans `sw.js` pour que les téléphones
  récupèrent la nouvelle version.

## Structure du projet

```
lecture-page-par-page-pwa/
├── index.html            # les trois écrans : bibliothèque, lecteur, carte
├── styles.css            # interface mobile, vert profond
├── app.js                # logique : IndexedDB, lecteur PDF.js, sessions…
├── manifest.webmanifest  # identité de l'application installable
├── sw.js                 # service worker (hors ligne)
├── icons/                # icônes 192, 512 et maskable
└── vendor/               # PDF.js 4.10.38 en local (aucun CDN)
    ├── pdf.min.mjs
    ├── pdf.worker.min.mjs
    ├── cmaps/            # encodages (arabe, CJK…) mis en cache à l'usage
    └── standard_fonts/   # polices de secours pour PDF texte
```

PDF.js est distribué sous licence Apache 2.0
(voir `vendor/PDFJS-LICENSE.txt`).

## Déploiement GitHub Pages (ce dépôt)

Ce dépôt est publié par le workflow `.github/workflows/pages.yml` :
à chaque push sur `main`, GitHub Actions assemble le site et le déploie
sur GitHub Pages. Une seule activation manuelle est nécessaire la
première fois : **Settings → Pages → Build and deployment → Source :
GitHub Actions**, puis relancer le workflow depuis l'onglet Actions.

Note technique : les fichiers binaires (icônes PNG, tables de
caractères et polices de PDF.js) sont regroupés dans
`binary-assets.zip.b64` ; le workflow les décode et les remet à leur
place avant publication. Le site publié contient donc exactement les
mêmes fichiers que le projet d'origine.
