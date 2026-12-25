# Lecture page par page 📖

**One big book, one page at a time.**

*Lecture page par page* ("reading, page by page") is a free, installable
reading app that works 100% offline. Add a big document — a PDF, a Word
file, a text or Markdown file, or page images — and it serves it to you
**one page at a time**: mark each page as **read**, and the app always
brings you back to the **first unread page**, even weeks later. Named
bookmarks, full-text search on your device, small sessions of 1, 3 or
5 pages for journeys and free moments, and Light, Sepia and Night modes.
No account, no advertising, no tracking: your documents and your
progress stay only on your device. The interface is available in French
and English; the documentation below is in French.

👉 **Try it / install it: https://issiakanger.github.io/lecture-page-par-page/**

**Un gros livre, une page à la fois.**

Tu as un gros document — un Tafsir en PDF, un manuel, un cours Word, un roman de 800 pages — et tu
veux avancer pendant tes déplacements et tes moments libres, sans te
perdre entre ce qui est lu et ce qui ne l'est pas ?

**Lecture page par page** est une application gratuite, installable et
100 % hors ligne : tu ajoutes ton document, tu lis **une page à la fois**, tu
la marques comme **lue**, et l'application te ramène toujours à la
**première page non lue**. Impossible de perdre ta place.

👉 **Essayer / installer : https://issiakanger.github.io/lecture-page-par-page/**

| Bibliothèque | Lecteur | Carte du livre |
|---|---|---|
| ![Bibliothèque](https://issiakanger.github.io/lecture-page-par-page/screenshots/bibliotheque.png) | ![Lecteur](https://issiakanger.github.io/lecture-page-par-page/screenshots/lecteur.png) | ![Carte du livre](https://issiakanger.github.io/lecture-page-par-page/screenshots/carte.png) |

## Fonctionnalités

- **Bibliothèque** : importer PDF, Word (.docx), texte (.txt), Markdown (.md) et images de pages,
  renommer, supprimer, progression en % et pages restantes,
  badge « Terminé », bouton « Reprendre · page N ».
- **Lecteur page par page** : page ajustée à la largeur, zoom aux
  boutons ou au pincement à deux doigts,
  précédent/suivant, aller à une page, statut (à lire / lue / à relire),
  plein écran avec contrôles discrets.
- **Marquer comme lue** : un gros bouton qui marque et avance.
  Démarquer et « À relire » juste en dessous.
- **Petites sessions** de 1, 3 ou 5 pages, avec résumé de fin indiquant
  la page de reprise — parfait pour un trajet.
- **Carte du livre** : toutes les pages en grille colorée
  (lues / à relire / à lire), accès direct à chaque page.
- **Documents de référence** : signets nommés (« Dosage »,
  « Conduite à tenir »…) avec recherche par mot-clé dans la liste
  des signets, recherche plein texte 100 % locale
  (insensible aux accents et à la casse, index en mémoire seulement),
  liste des pages « à relire » avec révision enchaînée et bouton **Sommaire** toujours
  visible — pour retrouver un protocole ou un manuel en quelques
  secondes.
- **Marquer une plage** : restaurer d'un coup une progression déjà faite
  (par exemple les pages 1 à 18).
- **Sauvegardes** : exporter tes pages lues et tes signets en JSON et
  les réimporter sur un autre téléphone ou navigateur (chaque document est
  identifié par son empreinte SHA-256), ou exporter une **sauvegarde
  complète** ZIP avec les documents choisis, leur progression et leurs
  signets, pour tout retrouver d'un coup sur un nouvel appareil.
- **Modes Clair, Sépia et Nuit** : interface et page teintées en
  douceur pour lire le soir sans éblouissement ; préférence mémorisée
  sur l'appareil.
- **Langues** : interface en **français et en anglais**, choix
  explicite « Français / English » dans la bibliothèque, préférence
  mémorisée sur l'appareil.
- **Hors ligne complet** après la première visite, **aucun compte**,
  aucune publicité, aucun suivi.

## Interface en anglais v1.7.0

- **L'application parle anglais** : toute l'interface — bibliothèque,
  lecteur, carte, dialogues, avis, erreurs — est maintenant disponible
  en français et en anglais, à partir des deux dictionnaires dont la
  parité des clés est contrôlée automatiquement avant chaque
  déploiement. Les libellés français ne changent pas d'un mot.
- **Choix de langue explicite** : « Français / English » dans la
  bibliothèque, libellés en toutes lettres ; la préférence est
  mémorisée localement, sur l'appareil, comme le mode Clair / Sépia /
  Nuit. Au tout premier lancement, la langue du navigateur décide
  (anglais si elle est en anglais, français sinon) ; un lecteur
  existant reste en français, sans bascule surprise. Aucun envoi,
  aucun compte, aucun suivi : changer de langue ne fait rien sortir
  de l'appareil, et ne perd ni le document ouvert, ni la progression,
  ni les signets.
- **Page Confidentialité en anglais** : la page qui explique ce qui
  reste sur l'appareil existe maintenant dans les deux langues, avec
  la mention de la préférence de langue parmi les préférences
  mémorisées localement.
- **Aucun changement de données** : documents, progression, signets et
  sauvegardes sont inchangés ; une sauvegarde faite en français se
  restaure en anglais, et inversement.

## Textes en dictionnaire v1.6.3

- **Extraction invisible** : tous les textes de l'interface
  (bibliothèque, lecteur, carte, dialogues, avis, erreurs) vivent
  maintenant dans un dictionnaire français unique, avec un contrôle
  automatique de parité des clés avant chaque déploiement. Aucun
  changement visible : mêmes libellés, mot pour mot. C'est la
  préparation de l'anglais, qui arrivera comme une étape séparée
  avec un choix de langue explicite.

## Avis empilés v1.6.2

- **Toast et avis de mise à jour** : les deux avis du bas de
  l'écran sont maintenant empilés l'un au-dessus de l'autre,
  avec un écart constant, quelle que soit la taille de police
  du téléphone. Avant, leurs positions fixes pouvaient se
  chevaucher quand l'avis de mise à jour grandissait d'une
  ligne (police agrandie ou police un peu plus large selon
  l'appareil). Seul, chaque avis garde exactement sa position
  habituelle, sur mobile comme sur ordinateur.

## Correction d'affichage v1.6.1

- **Libellés longs** : les boutons à libellé long (par exemple
  « Exporter une sauvegarde complète (avec les documents) »)
  passent à la ligne proprement, en toutes lettres, quelle que
  soit la taille de police du téléphone — plus de texte coupé
  ni de débordement hors de l'écran.
- **Lecteur** : la zone de page absorbe la hauteur disponible
  (barre d'adresse du navigateur, police agrandie) ; les
  contrôles du bas ne recouvrent plus la rangée zoom/plein
  écran ni le statut de la page, et restent toujours
  atteignables.

## Sauvegarde complète v1.6.0

- **Sauvegarde complète en option** : à côté de la sauvegarde légère de
  la progression (inchangée), un fichier ZIP contenant les documents
  choisis par cases à cocher — poids par document et poids total
  affichés — avec leur progression, leurs signets et leur reprise.
  Avertissement en toutes lettres : le fichier contient les documents
  eux-mêmes, en clair, à garder en lieu sûr. Création 100 % locale,
  avec progression et annulation, sans bibliothèque supplémentaire.
- **Restauration sûre** : l'import accepte les deux formats (ZIP
  complet et JSON de progression, anciennes sauvegardes comprises),
  valide tout avant d'écrire (empreintes SHA-256, tailles, chemins,
  pages ré-assainies), permet de choisir les documents à restaurer,
  et ne crée jamais de doublon : pour un document déjà présent, la
  progression actuelle est gardée par défaut, le remplacement se
  choisit document par document. Résumé de restauration en toutes
  lettres.
- **Dates distinctes** pour la dernière sauvegarde de la progression
  et la dernière sauvegarde complète ; le rappel d'avancement est
  réarmé par une sauvegarde complète seulement si tous les documents
  y sont inclus.

## Révision et zoom aux doigts v1.5.0

- **Révision des pages « à relire »** : depuis la liste, le bouton
  « Relire ces pages » les enchaîne les unes après les autres.
  Marquer une page comme lue amène directement à la suivante,
  avec le repère « Révision : page X sur N », un résumé de fin,
  et la possibilité de quitter à tout moment pour revenir à la
  reprise normale sans perdre sa place.
- **Zoom au pincement** : écarter ou rapprocher deux doigts sur
  la page zoome et dézoome autour du point entre les doigts,
  avec re-rendu net à la fin du geste. Le défilement à un doigt
  et les boutons de zoom (paliers 50 % à 300 %) restent
  inchangés et synchronisés avec le niveau atteint aux doigts.
  Pour les formats texte, le pincement règle la taille du texte
  sans changer la pagination.

## Retrouver un signet v1.4.11

- **Recherche dans les signets** : un champ « Rechercher dans les
  signets » filtre la liste instantanément par mot-clé du nom,
  insensible à la casse et aux accents (diacritiques arabes
  ignorés), avec compteur de résultats et effacement facile —
  utile quand les signets se comptent par dizaines.
- **Poids du document sur sa propre ligne** dans la bibliothèque,
  avec libellé explicite, pour ne plus le confondre avec le poids
  des pages restantes.

## Informations en lignes claires v1.4.10

- **Cartes de documents en lignes structurées** : pages lues et
  pourcentage sur une ligne, pages restantes et poids sur la
  suivante — plus de retour à la ligne au milieu d'une
  information.
- **Détail de l'espace en lignes** : documents, application et
  caches, et copie temporaire éventuelle chacun sur leur ligne.
- **Espace re-mesuré après stabilisation** : l'estimation du
  navigateur bouge autour d'une mise à jour (purge et
  recréation des caches) ; une re-mesure différée affiche la
  valeur stabilisée sans attendre une lecture.

## Petits arrangements v1.4.9

- **Prompt de mise à jour compact sur mobile** : « Nouvelle
  version disponible » tient en une rangée fine en bas de
  l'écran, sans couvrir le contenu ; le toast générique est
  corrigé de la même façon. Ordinateur inchangé.
- **Pages restantes et badge « Terminé »** dans la bibliothèque :
  chaque carte dit combien de pages restent à lire, et un livre
  entièrement lu porte un badge « ✓ Terminé » en toutes lettres.
- **Rappel de sauvegarde plus juste** : en plus du rappel après
  un mois, la carte Sauvegarde signale doucement quand la
  progression a bien avancé depuis le dernier export (25 pages
  marquées ou signets de plus). Compteur 100 % local, aucun
  envoi ; les anciens utilisateurs sans compteur gardent le
  comportement précédent.

## Bibliothèque plus lisible v1.4.8

- **Badges de format colorés** : PDF, Word, Texte, Markdown et
  Images ont chacun une couleur stable et reconnaissable dans la
  bibliothèque, avec le libellé toujours écrit en toutes lettres —
  jamais la couleur seule. Contrastes vérifiés dans les modes
  Clair, Sépia et Nuit.
- **Renommage léger** : renommer un document n'écrit plus que son
  titre dans les métadonnées séparées (`docMeta`) ; le fichier du
  livre n'est plus réécrit, donc l'espace estimé ne gonfle plus
  après un renommage. Anciens titres, sauvegarde et restauration
  restent compatibles.
- L'ordre de la bibliothèque est inchangé : le document lu
  récemment reste en haut.

## Lecteur ordinateur pleine largeur utile v1.4.7

- **Retour réel sur PC (Chrome et Firefox)** : hors plein écran,
  la colonne de lecture de 780 px laissait l'écran à moitié vide.
  Sur ordinateur (≥ 900 px), le lecteur utilise maintenant la
  largeur utile, plafonnée à 1240 px pour rester lisible : page
  PDF/images aussi grande que la hauteur le permet, et pour
  Word/texte/Markdown une mesure de lecture plus généreuse
  (920 px, police adaptée) sans ligne interminable.
- **Outils compactés sur ordinateur** : en-tête, outils du haut
  et bas du lecteur (navigation/zoom et progression côte à côte)
  rendent leur hauteur à la page — à 1440×900, la page visible
  passe de 500 à 560 px et la part d'écran de lecture de 29 % à
  52 %. Libellés texte toujours visibles.
- Bibliothèque, carte et dialogues (recherche, signets, sommaire)
  élargis à la mesure de l'écran. **Mobile et plein écran
  inchangés**, aucun changement de données, zéro suivi.

## Espace honnête et métadonnées légères v1.4.6

- **Cause corrigée à la racine** : la dernière page lue et la
  dernière ouverture vivaient dans l'enregistrement du document,
  avec son fichier. Chaque page lue réécrivait donc tout le livre
  (des dizaines de Mo) dans IndexedDB, et le navigateur conservait
  l'ancienne copie jusqu'à sa compaction interne : l'espace estimé
  doublait pendant la lecture (constaté : 55 → 93 Mo après reprise
  d'un livre de 39 Mo, caches inchangés). Ces métadonnées vivent
  désormais dans un magasin séparé léger (`docMeta`, base v4,
  migration sans perte, repli sur les anciens champs) ; lire ne
  réécrit plus jamais le fichier du livre.
- **Affichage honnête** : quand le navigateur fournit le détail
  (`usageDetails`), la carte Sauvegarde distingue documents,
  application et caches, et — le cas échéant — la copie temporaire
  du navigateur, annoncée comme telle. Sans ce détail, le reste
  n'est plus attribué à la seule application.

## Bouton Sommaire toujours visible v1.4.5

- **Le bouton « ☰ Sommaire » est toujours présent** dans le lecteur,
  tous formats confondus, avec son libellé en toutes lettres. Quand
  le document contient un sommaire intégré (outline PDF, titres
  Word ou Markdown), la liste cliquable s'affiche comme avant.
  Quand il n'en contient pas — PDF scanné ou ancien, images, texte
  sans titres — le bouton l'explique clairement (« Ce document ne
  contient pas de sommaire intégré. Tes signets peuvent te servir
  de sommaire personnel. ») et propose l'accès direct aux signets.
  Une fonction ne doit pas être invisible sous prétexte qu'un
  document ne l'alimente pas.

## Lecteur compact v1.4.4

- **Plus de place pour la page** : les outils du lecteur sont
  resserrés — session et affichage en deux rangées compactes avec
  leurs libellés « Petite session » et « Affichage » et les noms
  Clair / Sépia / Nuit toujours visibles, boutons « retrouver » en
  grille régulière, navigation et actions du bas compactées. Sur
  mobile, la page visible grandit d'environ un quart en hauteur,
  sans perdre aucune fonction et avec des cibles tactiles toujours
  d'au moins 44 px.

## Espace utilisé v1.4.3

- **Ordre de grandeur dans la bibliothèque** : la carte Sauvegarde
  affiche l'espace utilisé sur l'appareil (environ), avec la part des
  documents et celle de l'application et de ses caches quand le
  navigateur permet de l'estimer. Chaque document affiche aussi sa
  taille approximative. Tout reste local : le navigateur compte ce
  poids dans ses propres données, d'où l'absence de l'application
  dans la liste Android.

## Relire depuis le début v1.4.2

- **Recommencer pour de vrai** : quand un document est terminé,
  « Relire depuis le début » (bibliothèque et carte) demande
  confirmation puis démarque toutes les pages — lues et à relire —
  et repart à la page 1, progression à 0 %. Les signets sont
  conservés. Écriture atomique : en cas d'échec de stockage, rien
  ne change.
- **Bravo en fin de lecture** : le message apparaît à l'achèvement
  du livre quel que soit le chemin (marquage page par page, session,
  plage), une seule fois, et à nouveau après un recommencement.

## Grand nettoyage v1.4.1

- **Libellés justes** : « document » quand c'est générique (suppression,
  sauvegarde, erreurs), format nommé quand c'est spécifique ; boutons
  « Pages à relire » / « Marquer à relire » et « Ajouter un signet »
  sans ambiguïté ; résumé unique des imports (ajoutés, doublons
  déjà présents, refus motivés).
- **Plein écran sûr** : les contrôles masqués ne sont plus cliquables
  ni focalisables.
- **Robustesse** : ouverture/suppression concurrentes et multi-onglets
  sans résurrection de document, nettoyage des orphelins, session
  cohérente après plage/démarquage, surlignage effacé proprement,
  sauvegarde importée bornée et versionnée.
- **Accessibilité** : import au clavier, focus déplacé entre vues,
  contrastes du thème nuit corrigés, petits écrans 320 px vérifiés.
- **Hors ligne** : modules Markdown/Word précachés, cache runtime
  persistant, purge limitée aux caches de l'application.

## Nouveaux formats v1.4.0

- **Images de pages** : sélectionne plusieurs photos/scans, ils
  deviennent un seul livre dans l'ordre naturel des noms
  (1, 2, 10…), une image = une page.
- **Texte (.txt) et Markdown (.md)** : convertis localement en
  pages de lecture stables d'environ 450 mots, titres, listes,
  tableaux, code et citations rendus dans l'identité de
  l'application ; sommaire depuis les titres Markdown.
- **Word (.docx)** : titres, listes, tableaux, images et notes
  convertis localement (mammoth). La mise en forme est simplifiée
  pour la lecture page par page : contenu fidèle, pas un fac-similé.
  Les anciens .doc, les macros et les fichiers chiffrés sont
  refusés avec un message clair.
- **Même lecteur pour tout** : carte, reprise, sessions, signets,
  pages « à relire », thèmes, recherche et surlignage (hors images,
  sans texte). Les modules Markdown/Word sont chargés seulement à
  l'import du format concerné, puis restent disponibles hors ligne.
- **Sauvegarde v4** : format et version de pagination inclus ;
  les anciennes sauvegardes restent acceptées.

## Recherche arabe robuste v1.3.1

- **Versets arabes retrouvés dans les livres traduits** : suites
  arabes en ordre visuel remises en ordre logique, ligature ﷽
  développée, formes de présentation et lam-alef décomposées,
  harakat et marques coraniques ignorés, variantes unifiées
  (ٱ أ إ آ، ة/ه، ى/ي, ؤ, ئ), contrôles directionnels écartés,
  lettres éclatées en fragments recollées. Chercher « بسم » sans
  voyelles retrouve « بِسْمِ » et la Basmala en ligature, avec
  surlignage sur la page.
- **Message honnête** quand l'arabe d'un document n'est pas du
  texte extractible (image ou glyphes spéciaux), au lieu d'un
  simple « aucun résultat ».

## Identité visuelle et modes nuit/sépia v1.3.0

- **Nouveau logo** : livre ouvert ivoire et chevron doré d'avancement
  sur fond vert profond, redessiné en vectoriel (`icons/logo.svg`) ;
  icônes PWA, maskable, Apple et favicon régénérés, lisibles dès 16 px.
- **Thèmes Clair / Sépia / Nuit** : sélecteur dans la bibliothèque et
  le lecteur, préférence mémorisée localement, réglage système respecté
  au premier lancement. La page PDF est teintée en sépia et inversée
  en douceur en nuit (pas de noir pur), surlignage de recherche
  toujours visible.

## Boutons de la bibliothèque v1.2.5

- **Cartes de livres réorganisées** : « Reprendre · page N » sur une
  seule ligne en action principale, « Carte » en secondaire de même
  hauteur, renommer et supprimer en icônes discrètes dans le coin de
  la carte. Fini le bouton ovale sur deux lignes et la corbeille
  orpheline ; la bibliothèque a la même hiérarchie calme que le
  lecteur. Aucune fonction retirée.

## Fiabilisation et visuel ordinateur v1.2.4

- **Version affichée corrigée** (elle était restée à v1.2.2) et source
  unique de vérité, vérifiée par un test automatisé.
- **Grand écran** : largeur contenue et centrée, bibliothèque en grille
  de cartes proportionnées, lecteur à taille humaine. Le mobile est
  inchangé.
- **Empreinte SHA-256 des PDF** : calculée à l'import, incluse dans la
  sauvegarde ; restauration exacte entre deux livres de même titre et
  même nombre de pages, anciennes sauvegardes toujours acceptées,
  ambiguïtés signalées plutôt que devinées.
- **Date de dernière sauvegarde** affichée, avec rappel doux si aucune
  sauvegarde ou si elle date de plus d'un mois.
- **Tests de non-régression** déposés dans `tests/` (voir
  `tests/README.md`), hors du site servi.

## Finition visuelle v1.2.3

- **Surlignage jaune pâle** : les occurrences trouvées sont surlignées
  comme au marqueur, sans bordure, pour rester lisibles même en petit
  corps dense ; la première occurrence est à peine plus soutenue.
- **Boutons du lecteur réorganisés** par usage : carte « retrouver »
  (rechercher, signet, signets, à relire) avec la petite session en
  contrôle segmenté discret, barre « page » (navigation, aller à,
  zoom, plein écran), puis groupe « progression » (statut calme,
  action principale, actions secondaires régulières). Aucune fonction
  retirée.

## Nouveautés v1.2.2

- **Surlignage sur la page** : en touchant un résultat de recherche,
  les occurrences du terme sont surlignées directement sur la page
  (première occurrence mise en évidence et amenée dans la vue, zoom
  conservé), avec un bandeau discret pour fermer le surlignage.
  Il s'efface dès qu'on change de page manuellement.

## Correction v1.2.1

- **Résultats de recherche lisibles** : les cartes contenant de longs
  extraits grandissent désormais avec leur contenu au lieu de se
  chevaucher dans la boîte de dialogue ; la liste défile proprement et
  le bouton « Fermer » reste accessible.

## Nouveautés v1.2.0

- **Signets nommés** : un signet par page, liste de saut direct,
  indicateur dans le lecteur et sur la carte du livre.
- **Recherche dans le document** : plein texte local via PDF.js,
  extraits de contexte, nombre d'occurrences, indexation paresseuse
  avec progression et annulation sur les gros livres. Les PDF scannés
  sans texte l'expliquent clairement. Normalisation arabe : les
  diacritiques sont ignorés et les variantes de lettres unifiées.
- **Accès rapide « à relire »** et **sommaire du PDF** cliquable
  quand le document en contient un.
- **Sauvegarde v2** : les signets voyagent avec la progression ;
  les anciennes sauvegardes sans signets restent acceptées.

## Nouveautés v1.1.0

- **Nouveau logo** : livre ouvert et marque-page doré, plus lisible
  sur l'écran d'accueil.
- **Zoom plus agréable** : en passant à la page suivante (ou
  précédente), on arrive en haut de la page, zoom conservé.
- **Sessions plus justes** : pas de session impossible sur un livre
  terminé, objectif plafonné aux pages restantes, et session de
  relecture quand il ne reste que des pages « à relire ».
- **Fiabilité** : si un enregistrement échoue (stockage plein), la
  progression n'avance pas faussement ; l'import d'une sauvegarde est
  atomique — en cas d'échec, l'ancienne progression reste intacte.
- **Avis de mise à jour** discret quand une nouvelle version est
  prête, avec bouton pour recharger sans perdre sa place.

## Installer

- **Android (Chrome)** : ouvre
  [l'adresse de l'application](https://issiakanger.github.io/lecture-page-par-page/),
  touche « Installer l'application » ou menu ⋮ → « Installer
  l'application ».
- **iPhone/iPad (Safari)** : ouvre l'adresse, bouton Partager →
  « Sur l'écran d'accueil ».
- **Ordinateur (Chrome/Edge)** : icône « Installer » dans la barre
  d'adresse.

Ensuite, tout fonctionne sans connexion, dans le train, le bus ou
l'avion.

## Confidentialité

Tout reste **sur ton appareil** : les documents importés, leurs pages converties, la progression et
les signets sont stockés dans la base locale du navigateur
(IndexedDB), jamais envoyés sur Internet. L'index de recherche reste
en mémoire et n'est pas enregistré. Il n'y a ni compte, ni serveur de données, ni
statistiques. Seul le code de l'application est hébergé (GitHub Pages).

Détails : [page Confidentialité](https://issiakanger.github.io/lecture-page-par-page/privacy.html).

Conséquence du 100 % local : effacer les données du site ou changer de
téléphone efface livres et progression — pense à **exporter ta
progression** avant, puis réimporte tes documents et la sauvegarde sur le
nouvel appareil.

## Limites connues

- PDF protégés par mot de passe, anciens .doc, macros et fichiers
  chiffrés : non pris en charge (message clair).
- La recherche exige du texte ; les PDF scannés et les livres
  d'images restent lisibles page par page, avec signets, mais sans
  recherche.
- Word : mise en forme simplifiée (pas un fac-similé) ; pour une mise
  en page exacte, le PDF reste la réponse. Excel, PowerPoint et EPUB
  ne sont pas pris en charge.
- Pas de synchronisation entre appareils (c'est le prix du 100 % local) ;
  la sauvegarde JSON fait le pont.
- La place disponible dépend du téléphone ; l'application vérifie le
  quota avant d'importer un gros fichier.

## Développement local

Aucun build : ce sont des fichiers statiques. Servir le dossier en HTTP
(l'ouverture directe du fichier ne permet ni service worker ni
installation) :

```bash
python3 -m http.server 8000
# puis ouvrir http://localhost:8000 dans Chrome
```

Structure :

```
├── index.html            # bibliothèque, lecteur, carte, onboarding
├── privacy.html          # page confidentialité
├── styles.css            # interface mobile, vert profond, accessible
├── app.js                # IndexedDB, lecteur, conversion des formats, sauvegarde
├── manifest.webmanifest  # identité de l'application installable
├── sw.js                 # service worker (hors ligne, cache versionné)
├── icons/                # icônes 192, 512, maskable, apple-touch, favicon
├── screenshots/          # captures pour le README et le manifeste
└── vendor/               # PDF.js, marked, DOMPurify, mammoth en local (aucun CDN)
```

PDF.js est distribué sous licence Apache 2.0
(voir `vendor/PDFJS-LICENSE.txt`). marked (MIT), DOMPurify
(MPL-2.0 ou Apache-2.0) et mammoth (BSD-2-Clause) sont dans
`vendor/formats/` avec leurs licences, chargés paresseusement.

## Retours et contributions

Un bug, une idée ? Ouvre un ticket :
https://github.com/IssiakaNGER/lecture-page-par-page/issues

## Licence

[MIT](LICENSE) — © 2026 Issiaka Mainassara. Utilise-la, partage-la,
améliore-la : qu'elle profite au plus grand nombre.
