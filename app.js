// Lecture page par page — v1.7.0 publique, 100 % locale.
// Les documents et la progression vivent dans IndexedDB, sur l'appareil.
// Aucune donnée n'est envoyée sur le réseau.

import * as pdfjsLib from './vendor/pdf.min.mjs';

pdfjsLib.GlobalWorkerOptions.workerSrc =
  new URL('./vendor/pdf.worker.min.mjs', import.meta.url).href;

const CMAP_URL = new URL('./vendor/cmaps/', import.meta.url).href;
const STANDARD_FONT_URL = new URL('./vendor/standard_fonts/', import.meta.url).href;

/* ============================================================
   Langues (v1.6.3) : extraction mécanique de tous les textes
   d'interface dans un dictionnaire français unique, sans aucun
   changement visible. Le HTML statique porte les mêmes textes en
   français (premier rendu, sans JavaScript) avec des attributs
   data-i18n* ; applyI18n() les remplace par le dictionnaire.
   Le JavaScript dynamique passe par la fonction t(cle, variables).
   Une entrée peut être un objet pluriel { one, other, ... } :
   la catégorie vient de Intl.PluralRules, le compteur est la
   variable {count}. Repli : langue courante, puis français,
   puis la clé elle-même (le contrôle de parité des tests
   empêche toute clé manquante ou inutilisée).
   L'anglais (v1.7.0) ajoute son dictionnaire complet et un
   sélecteur explicite Français / English dans la bibliothèque ;
   l'arabe viendra ensuite, en projet RTL séparé.
   ============================================================ */

const FR = {
  "aLaPage": "à la page ",
  "aLire": "À lire",
  "aRelire": "🔖 À relire",
  "aRelireMeta": "à relire",
  "addHint": "PDF, Word, texte, Markdown, ou plusieurs images qui forment un seul livre, dans l'ordre naturel des noms (1, 2, 10…). Tout reste sur cet appareil, rien n'est envoyé sur Internet.",
  "affichage": "Affichage",
  "affichageClair": "Affichage clair",
  "affichageNuit": "Affichage nuit",
  "affichageSepia": "Affichage sépia",
  "agrandir": "Agrandir",
  "ajoutDe": "Ajout de « {label} »…",
  "ajouterDocument": "Ajouter un document",
  "ajouterDocumentBouton": "＋ Ajouter un document",
  "ajouterUnSignet": "📌 Ajouter un signet",
  "ajouterUnSignetTitre": "Ajouter un signet",
  "aller": "Aller",
  "allerALaPage": "{title}, aller à la page {page}.{excerptText}",
  "annuler": "Annuler",
  "annulerCreation": "Annuler la création",
  "annulerRecherche": "Annuler la recherche",
  "annulerRestauration": "Annuler la restauration",
  "appNameVersion": "Lecture page par page · ",
  "applicationCachesEtCopieTemporaireDuNavigateur": "Application, caches et copie temporaire du navigateur : environ {size}",
  "applicationEtCachesEnviron": "Application et caches : environ {size}",
  "applicationEtCachesInclusDansLEstimation": "Application et caches inclus dans l'estimation du navigateur.",
  "applicationEtCachesNonMesurablesDansCe": "Application et caches : non mesurables dans ce navigateur (quelques mégaoctets en général).",
  "applicationInstalleeBonneLecture": "Application installée. Bonne lecture !",
  "arabeEnImageNonRecherchable": "Ce document ne contient pas de texte arabe que l'application peut lire : son arabe est peut-être en image. La recherche couvre le reste du texte ; les signets et les pages « à relire » restent disponibles.",
  "arreterSession": "Arrêter la session",
  "aucunDocumentChoisiCocheAuMoinsUn": "Aucun document choisi : coche au moins un document.",
  "aucunDocumentChoisiRestauration": "Aucun document choisi : coche au moins un document à restaurer.",
  "aucunDocumentRestaure": "<p>Aucun document restauré.</p>",
  "aucunResultatPourDansCeDocument": "Aucun résultat pour « {query} » dans ce document.",
  "aucunSignetNeCorrespondAEssaieUn": "Aucun signet ne correspond à « {query} ». Essaie un autre mot-clé, ou efface la recherche pour voir tous les signets.",
  "aucunSignetPourLInstantOuvreUne": "Aucun signet pour l'instant. Ouvre une page importante, puis utilise « 📌 Ajouter un signet » pour la retrouver en un geste.",
  "aucunePageARelireMarqueUnePage": "Aucune page « à relire ». Marque une page avec le bouton « 🔖 Marquer à relire » pour la retrouver ici.",
  "aucunePageNeContientEssaieUnMot": "Aucune page ne contient « {query} ». Essaie un mot plus court ou sans accent.",
  "aucunePageNeContientEtUnePartie": "Aucune page ne contient « {query} », et une partie de l'arabe de ce document semble composée de glyphes sans correspondance Unicode, donc non recherchables. Les signets et les pages « à relire » restent disponibles.",
  "aucunePageNeContientLesVoyellesHarakat": "Aucune page ne contient « {query} ». Les voyelles (harakat) sont déjà ignorées : essaie un mot plus court, ou une autre forme du mot.",
  "aucuneSauvegardeCompleteExporteePourLeMoment": "Aucune sauvegarde complète exportée pour le moment.",
  "aucuneSauvegardeExporteePourLeMoment": "Aucune sauvegarde exportée pour le moment.",
  "aucuneSauvegardeExporteePourLeMomentSi": "⚠️ Aucune sauvegarde exportée pour le moment : si cet appareil est perdu ou réinitialisé, ta progression le sera aussi. Un export prend quelques secondes.",
  "backupCompleteText": "<strong>Sauvegarde complète</strong> : un fichier ZIP avec les documents que tu choisis, leur progression et leurs signets. Sur un nouvel appareil, tout revient d'un coup, sans réimporter les livres un par un.",
  "backupExportHint": "Coche les documents à inclure dans la sauvegarde.",
  "backupMetaPagesLues": {
    "one": "{count} page lue",
    "other": "{count} pages lues"
  },
  "backupMetaPagesLuesSauvegarde": {
    "one": "{count} page lue dans la sauvegarde",
    "other": "{count} pages lues dans la sauvegarde"
  },
  "backupProgressText": "<strong>Sauvegarde de la progression</strong> : un petit fichier avec tes pages lues et tes signets, à importer sur un autre téléphone ou navigateur pour retrouver ta place. Les documents eux-mêmes n'y sont pas : réimporte-les d'abord, la progression se rattache au document exact grâce à son empreinte.",
  "backupWarning": "⚠️ Ce fichier contient tes documents eux-mêmes, avec ta progression et tes signets. Garde-le en lieu sûr, comme les documents originaux. Il n'est envoyé nulle part : c'est toi qui choisis où le conserver.",
  "bibliothequeRetour": "‹ Bibliothèque",
  "bookmarkFilterPlaceholder": "Un mot-clé du nom du signet…",
  "bookmarkNamePlaceholder": "Ex. Dosage, Conduite à tenir…",
  "carteBouton": "▦ Carte",
  "ceDocumentNeContientPasDeSommaire": "Ce document ne contient pas de sommaire intégré. Tes signets peuvent te servir de sommaire personnel.",
  "ceDocumentNeContientPasDeTexte": "Ce document ne contient pas de texte recherchable. Les signets et les pages « à relire » restent disponibles pour retrouver tes endroits importants.",
  "ceDocumentVientDEtreSupprime": "Ce document vient d'être supprimé.",
  "ceDocumentWordContientTropDImages": "Ce document Word contient trop d'images pour être converti en toute sécurité. Convertis-le en PDF pour l'ajouter.",
  "ceFichierDocxEstIllisibleVerifieQu": "ce fichier .docx est illisible : vérifie qu'il s'ouvre dans Word, puis réexporte-le",
  "ceFichierEstTropGrosPourEtre": "Ce fichier est trop gros pour être une sauvegarde complète (maximum 1 Go).",
  "ceFichierNEstPasDuTexte": "ce fichier n'est pas du texte malgré son extension : vérifie l'extension ou réexporte-le au bon format",
  "ceFichierNEstPasUneSauvegarde": "ce fichier n'est pas une sauvegarde complète de Lecture page par page",
  "ceFichierPorteLExtensionPdfMais": "ce fichier porte l'extension .pdf mais n'est pas un vrai PDF : vérifie l'extension ou réexporte-le au bon format",
  "ceLivreEstComposeDImagesDe": "Ce livre est composé d'images de pages : il ne contient pas de texte recherchable. Les signets, la carte et les pages « à relire » restent disponibles pour retrouver tes endroits importants.",
  "ceLotDImages": "ce lot d'images",
  "ceLotDImagesEstTropGros": "Ce lot d'images est trop gros ({size}, maximum {maxSize}).",
  "ceNavigateurNeSaitPasDecompresserCette": "ce navigateur ne sait pas décompresser cette sauvegarde",
  "ceZipNeContientPasDeManifeste": "ce ZIP ne contient pas de manifeste : ce n'est pas une sauvegarde complète de Lecture page par page",
  "cesDocumentsDeLaSauvegardeNeSont": "<p>📚 Ces documents de la sauvegarde ne sont pas encore dans ta bibliothèque (ou pas dans une édition compatible : format, pagination ou nombre de pages différents). Importe d'abord le document exact, puis réimporte la sauvegarde :</p><ul>",
  "cetteImageSembleCorrompueOuSonExtension": "cette image semble corrompue ou son extension ne correspond pas à son contenu : vérifie le fichier ou réexporte-le",
  "cettePageImageEstIllisible": "<p dir=\"auto\">Cette page image est illisible.</p>",
  "cettePageNAPasPuS": "Cette page n'a pas pu s'afficher.",
  "cetteSauvegardeContientTropDeDocumentsPour": "Cette sauvegarde contient trop de documents pour être importée.",
  "cetteSauvegardeVientDUneVersionPlus": "cette sauvegarde vient d'une version plus récente de l'application. Mets l'application à jour puis réessaie",
  "chargementPage": "Chargement de la page…",
  "cheminDangereuxDansLaSauvegarde": "chemin dangereux dans la sauvegarde",
  "cheminInattenduDansLaSauvegarde": "chemin inattendu dans la sauvegarde : {path}",
  "codeSource": "Code source (open source, MIT)",
  "commentCaMarche": "Comment ça marche",
  "confidentialite": "Confidentialité",
  "consultation": "Consultation",
  "contientDesDonneesBinairesCeNEst": "« {name} » contient des données binaires : ce n'est pas du texte lisible.",
  "contientDesMacrosEnregistreUneCopieDocx": "« {fileName} » contient des macros : enregistre une copie .docx sans macros, ou un PDF.",
  "contientTropDElementsPourEtreConverti": "« {fileName} » contient trop d'éléments ({count}) pour être converti en toute sécurité.",
  "contientTropDeTexteAConvertirMillions": "« {fileName} » contient trop de texte à convertir ({chars} millions de caractères, maximum 12). Convertis-le en PDF pour l'ajouter.",
  "continuerLecture": "Continuer à lire",
  "copieCeLien": "Copie ce lien : {url}",
  "copieTemporaireDuNavigateurEnvironAncienneCopie": "Copie temporaire du navigateur : environ {size} (ancienne copie des documents, elle disparaîtra d'elle-même).",
  "creationAnnuleeAucunFichierDeSauvegardeCree": "Création annulée : aucun fichier de sauvegarde créé.",
  "creeeLe": ", créée le {date}",
  "creerSauvegardeComplete": "Créer la sauvegarde complète",
  "dAccord": "D'accord",
  "deLaPage": "De la page ",
  "dejaDansTaBibliothequeProgressionActuelleGardee": "<p>📚 Déjà dans ta bibliothèque, progression actuelle gardée :</p><ul>",
  "dejaPresentMaisEditionIncompatibleFormatPaginati": "Déjà présent mais édition incompatible (format, pagination ou pages différents) : il ne sera pas touché",
  "dejaPresentsNonReimportes": {
    "one": "déjà présent, non réimporté : {titles}",
    "other": "déjà présents, non réimportés : {titles}"
  },
  "deleteHint": "Le document, sa progression et ses signets seront effacés de cet appareil.",
  "demarquer": "↩ Démarquer",
  "demarquerPlage": "Démarquer la plage",
  "dernierePageBravo": "Dernière page du livre. Bravo ! ",
  "dernierePageDuLivreBravo": "Dernière page du livre. Bravo ! 🎉",
  "derniereSauvegardeComplete": "✓ Dernière sauvegarde complète : {date}.",
  "derniereSauvegardeDeLaProgression": "✓ Dernière sauvegarde de la progression : {date}.",
  "derniereSauvegardeElleDateDePlusD": "⚠️ Dernière sauvegarde : {date} — elle date de plus d'un mois. Pense à en exporter une nouvelle.",
  "derniereSauvegardeTaProgressionABienAvance": "💾 Dernière sauvegarde : {date}. Ta progression a bien avancé depuis ({progress} pages marquées ou signets de plus) : pense à exporter une nouvelle sauvegarde.",
  "docMetaARelire": " · {count} à relire",
  "docMetaPagesLues": {
    "one": "{count} page lue sur {total} · {percent}&nbsp;%",
    "other": "{count} pages lues sur {total} · {percent}&nbsp;%"
  },
  "docMetaPagesRestantes": {
    "one": "{count} page restante",
    "other": "{count} pages restantes"
  },
  "document": "Document",
  "documentEtPagesFerme": "« {title} » ({pluralText})",
  "documentEtPagesPoids": "« {title} » ({pluralText} · environ {size})",
  "documentIllisibleDansLaSauvegarde": "document illisible dans la sauvegarde",
  "documentIntrouvable": "Document introuvable",
  "documentIntrouvablePoint": "Document introuvable.",
  "documentRecommenceToutesLesPagesSontA": "Document recommencé : toutes les pages sont à lire. Bonne relecture !",
  "documentRenomme": "Document renommé.",
  "documentSupprime": "Document supprimé.",
  "documentsAjoutesBibliotheque": {
    "one": "{count} document ajouté à ta bibliothèque",
    "other": "{count} documents ajoutés à ta bibliothèque"
  },
  "documentsChoisisPoids": {
    "one": "{count} document choisi · Poids de la sauvegarde : environ {size}",
    "other": "{count} documents choisis · Poids de la sauvegarde : environ {size}"
  },
  "documentsEnviron": "Documents : environ {size}",
  "documentsNonRestaures": " Documents non restaurés :</p><ul>",
  "documentsRefusesSauvegardeCorrompueOuModifieeRie": "<p>⚠️ Documents refusés (sauvegarde corrompue ou modifiée), rien n'a été écrit pour eux :</p><ul>",
  "documentsRestauresAvecLeurProgression": "<p>✅ Documents restaurés avec leur progression :</p><ul>",
  "donneesTronqueesPour": "données tronquées pour {name}",
  "donnerRetour": "Donner un retour",
  "donneraitPagesDeLectureMaximumConvertisLe": "« {fileName} » donnerait {count} pages de lecture (maximum {MAX_DERIVED_PAGES}). Convertis-le en PDF pour l'ajouter.",
  "ecrisUnMotOuUneExpressionPar": "Écris un mot ou une expression, par exemple « dosage ».",
  "ecrisUnNumeroDePageValide": "Écris un numéro de page valide.",
  "effacer": "Effacer",
  "empreinteDEnsembleIncoherentePour": "empreinte d'ensemble incohérente pour « {title} »",
  "empreinteDuDocumentIncoherentePour": "empreinte du document incohérente pour « {title} »",
  "empreinteIncoherentePourUnFichierDeSauvegarde": "empreinte incohérente pour un fichier de « {title} » (sauvegarde corrompue ou modifiée)",
  "enTeteLocalIncoherentPour": "en-tête local incohérent pour {name}",
  "enregistrer": "Enregistrer",
  "enregistrerSignet": "📌 Enregistrer le signet",
  "entreesSommaire": {
    "one": "{count} entrée dans le sommaire du document.",
    "other": "{count} entrées dans le sommaire du document."
  },
  "espaceUtiliseCalcul": "Espace utilisé sur cet appareil : calcul…",
  "espaceUtiliseSurCetAppareilEnviron": "Espace utilisé sur cet appareil : environ {size}",
  "espaceUtiliseSurCetAppareilEnvironPour": "Espace utilisé sur cet appareil : environ {size} pour tes documents",
  "estChiffreOuProtegeParUnMot": "« {fileName} » est chiffré ou protégé par un mot de passe : enlève la protection puis réessaie.",
  "estIllisibleSurCetAppareilSauvegardeAnnulee": "« {title} » est illisible sur cet appareil : sauvegarde annulée.",
  "estProtegeParUnMotDePasse": "« {fileName} » est protégé par un mot de passe : enlève la protection puis réessaie.",
  "estTropComplexePourEtreConvertiEn": "« {fileName} » est trop complexe pour être converti en toute sécurité. Convertis-le en PDF pour l'ajouter.",
  "estTropGrandeEnPixelsPourEtre": "« {name} » est trop grande en pixels ({width}×{height}) pour être lue confortablement.",
  "estTropGrosMaximum": "« {name} » est trop gros ({size}, maximum {maxSize}).",
  "estTropGrosPourUnDocumentWord": "« {name} » est trop gros pour un document Word ({size}, maximum {maxSize}). Convertis-le en PDF pour l'ajouter.",
  "estTropGrosPourUnFichierTexte": "« {name} » est trop gros pour un fichier texte ({size}, maximum {maxSize}).",
  "estTropGrosPourUneSauvegardeComplete": "« {name} » est trop gros pour une sauvegarde complète.",
  "estTropGrosseMaximumParImage": "« {name} » est trop grosse ({size}, maximum {maxSize} par image).",
  "estTropVolumineuxUneFoisDecompressePour": "« {fileName} » est trop volumineux une fois décompressé pour être converti en toute sécurité.",
  "estUnDocxIllisibleVerifieQuIl": "« {fileName} » est un .docx illisible : vérifie qu'il s'ouvre dans Word, puis réexporte-le.",
  "estVideOctet": "« {name} » est vide (0 octet).",
  "etLeLivreEstTermineBravo": "Et le livre est terminé. Bravo !",
  "exporterProgression": "⬇ Exporter la progression",
  "exporterSauvegardeComplete": "⬇ Exporter une sauvegarde complète (avec les documents)",
  "fermer": "Fermer",
  "fermerSansCreer": "Fermer sans créer",
  "fermerSansRestaurer": "Fermer sans restaurer",
  "fermerSurlignage": "Fermer le surlignage de recherche",
  "fichierCorrompuDansLaSauvegarde": "fichier corrompu dans la sauvegarde : {name}",
  "fichierEnDoubleDansLaSauvegarde": "fichier en double dans la sauvegarde",
  "fichierTropGrosSauvegarde": "Ce fichier est trop gros pour être une sauvegarde (maximum 10 Mo).",
  "fichierTropPetitPourEtreUneSauvegarde": "fichier trop petit pour être une sauvegarde complète",
  "fichierVide": "« {name} » est vide (0 octet)",
  "fichiersIncoherentsPour": "fichiers incohérents pour « {title} »",
  "formatDocument": "Document",
  "formatDocx": "Word",
  "formatImages": "Images",
  "formatMd": "Markdown",
  "formatNonPrisEnChargeAcceptesPdf": "format non pris en charge (acceptés : PDF, images de pages, texte .txt, Markdown .md, Word .docx)",
  "formatPdf": "PDF",
  "formatTxt": "Texte",
  "garderProgressionActuelle": "Garder ma progression actuelle",
  "gotoSurTotal": "sur {total}",
  "ilNeResteAucunePageARelire": "Il ne reste aucune page « à relire ». ",
  "imageExterneNonChargee": "🖼 {alt} (image externe non chargée)",
  "imageExterneNonChargeeSansAlt": "🖼 (image externe non chargée)",
  "imagesIncoherentesPour": "images incohérentes pour « {title} »",
  "imagesRegroupeesEnUnSeulLivreDans": "{numPages} images regroupées en un seul livre, dans l'ordre naturel des noms",
  "imagesUnSeulLivre": "{count} images (un seul livre)",
  "importDeLaSauvegarde": "Import de la sauvegarde",
  "importerSauvegarde": "Importer une sauvegarde",
  "importerSauvegardeBouton": "⬆ Importer une sauvegarde",
  "impossibleDAjouter": "impossible d'ajouter « {label} »",
  "impossibleDAjouterReessaieOuVerifieQue": "Impossible d'ajouter « {fileName} ». Réessaie, ou vérifie que le fichier s'ouvre dans un autre lecteur PDF.",
  "impossibleDEnregistrerLaPlageLeStockage": "Impossible d'enregistrer la plage : le stockage de l'appareil est peut-être plein. Ta progression précédente est intacte.",
  "impossibleDEnregistrerLeSignetLeStockage": "Impossible d'enregistrer le signet : le stockage de l'appareil est peut-être plein. Rien n'a changé.",
  "impossibleDEnregistrerLeStockageDeL": "Impossible d'enregistrer : le stockage de l'appareil est peut-être plein. Ta progression précédente est intacte.",
  "impossibleDOuvrirReessaieSiLeProbleme": "Impossible d'ouvrir « {title} ». Réessaie ; si le problème persiste, supprime le document (progression et signets seront perdus) puis réimporte-le.",
  "impossibleDePreparerLaSauvegardeCompleteReessaie": "Impossible de préparer la sauvegarde complète. Réessaie.",
  "impossibleDeRecommencerLeStockageDeL": "Impossible de recommencer : le stockage de l'appareil est peut-être plein. Ta progression est intacte.",
  "impossibleDeSupprimerLeSignetRienN": "Impossible de supprimer le signet. Rien n'a changé.",
  "inclureDansSauvegarde": "Inclure {title} dans la sauvegarde complète",
  "installHelpAndroidAutre": "Pour installer l'application, ouvre cette adresse dans <strong>Chrome</strong>, puis menu <strong>⋮ → Installer l'application</strong>. Ensuite, elle fonctionne même sans connexion.",
  "installHelpDefault": "Dans Chrome Android, touche le menu <strong>⋮</strong> puis <strong>« Installer l'application »</strong> ou <strong>« Ajouter à l'écran d'accueil »</strong>. Ensuite, l'application fonctionne même sans connexion.",
  "installHelpDesktop": "Dans Chrome ou Edge, clique sur l'icône <strong>« Installer »</strong> dans la barre d'adresse, ou menu <strong>⋮ → Installer Lecture page par page</strong>. Sur ton téléphone, ouvre cette même adresse dans Chrome (Android) ou Safari (iPhone).",
  "installHelpIos": "Dans Safari, touche le bouton <strong>Partager</strong> puis <strong>« Sur l'écran d'accueil »</strong>. Ensuite, l'application fonctionne même sans connexion.",
  "installerApplication": "Installer l'application",
  "keyboardHint": "Clavier : ← → pour changer de page, Entrée pour marquer comme lue, F pour le plein écran, Ctrl+F pour rechercher.",
  "lArabeDeCeDocumentNEst": "L'arabe de ce document n'est pas du texte que l'application peut lire : il semble composé de glyphes spéciaux sans correspondance Unicode, donc non recherchables. Les signets et les pages « à relire » restent disponibles.",
  "lExportAEchoueReessaie": "L'export a échoué. Réessaie.",
  "lImportDeLaSauvegardeAEchoue": "L'import de la sauvegarde a échoué. Réessaie, ou vérifie le fichier.",
  "laBaseLocaleEstBloqueeParUn": "La base locale est bloquée par un autre onglet : ferme les autres onglets de l'application puis réessaie.",
  "laCreationDeLaSauvegardeCompleteA": "La création de la sauvegarde complète a échoué. Réessaie.",
  "laRechercheCouvreToutLeDocumentSans": "La recherche couvre tout le document, sans tenir compte des accents ni de la casse.",
  "laRestaurationAEchouePourCesDocuments": "<p>⚠️ La restauration a échoué pour ces documents (stockage peut-être plein) — leur progression actuelle est restée intacte. Libère de l'espace puis réimporte la sauvegarde :</p><ul>",
  "laRestaurationAEchoueTaBibliothequeEst": "La restauration a échoué. Ta bibliothèque est intacte.",
  "laSauvegardeNeContenaitAucunDocumentExploitable": "<p>La sauvegarde ne contenait aucun document exploitable.</p>",
  "laSuppressionAEchoueLeDocumentEst": "La suppression a échoué : le document est toujours là.",
  "langue": "Langue",
  "langueAnglais": "English",
  "langueChoix": "Choix de la langue",
  "langueFrancais": "Français",
  "leRenommageAEchoueRienNA": "Le renommage a échoué : rien n'a changé.",
  "lectureDuSommaireDuDocument": "Lecture du sommaire du document…",
  "lectureDuTexteEnCours": "Lecture du texte en cours…",
  "lectureDuTexteEnCoursLesResultats": "Lecture du texte en cours… les résultats arrivent dès qu'elle se termine.",
  "lecturePageParPage": "Lecture page par page",
  "lectureRetour": "‹ Lecture",
  "lectureTexteRecherche": "Lecture du texte pour la recherche",
  "legendALire": " À lire (",
  "legendARelire": " À relire (",
  "legendLues": " Lues (",
  "lesAnciensFormatsOfficeBinairesNeSont": "les anciens formats Office binaires ne sont pas pris en charge : convertis le fichier en PDF",
  "lienCopiePartageLeAQuiTu": "Lien copié : partage-le à qui tu veux !",
  "livreTermineToast": "Livre terminé 🎉 Toutes les pages sont lues. Marque une page « Marquer à relire » si tu veux la revoir.",
  "livreTermineToutesLesPagesSontLues": "Livre terminé 🎉 Toutes les pages sont lues. Bravo !",
  "lue": "✓ Lue",
  "manifesteDeLaSauvegarde": "manifeste de la sauvegarde",
  "manifesteDeSauvegardeIllisible": "manifeste de sauvegarde illisible",
  "manifesteDeSauvegardeIncoherent": "manifeste de sauvegarde incohérent",
  "manifesteDeSauvegardeTropGros": "manifeste de sauvegarde trop gros",
  "marquerARelire": "🔖 Marquer à relire",
  "marquerCommeLue": "✓ Marquer comme lue",
  "marquerCommeLues": "✓ Marquer comme lues",
  "marquerPlage": "Marquer une plage…",
  "marquerPlageTitre": "Marquer une plage de pages",
  "masquerAideInstallation": "Masquer l'aide d'installation",
  "metaDescription": "Lis tes gros livres page par page — PDF, Word, texte, Markdown, pages photographiées — marque chaque page comme lue, pose des signets nommés et recherche dans le document. Gratuit, sans compte, hors ligne : tout reste sur ton appareil.",
  "methodeDeCompressionZipNonPriseEn": "méthode de compression ZIP non prise en charge",
  "miseEnFormeWordSimplifieePourLa": "mise en forme Word simplifiée pour la lecture (contenu fidèle, pas un fac-similé)",
  "modifierLeSignet": "📌 Modifier le signet",
  "modifierLeSignetTitre": "Modifier le signet",
  "moduleLectureIndisponible": "Le module de lecture n'a pas pu se charger. Vérifie ta connexion (nécessaire à la première utilisation), puis réessaie.",
  "moduleMarkdownIndisponible": "Le module Markdown n'a pas pu se charger. Vérifie ta connexion (nécessaire à la première utilisation), puis réessaie.",
  "moduleWordIndisponible": "Le module Word n'a pas pu se charger. Vérifie ta connexion (nécessaire à la première utilisation), puis réessaie.",
  "nAPasPuEtreDecodeeComme": "« {name} » n'a pas pu être décodée comme image.",
  "nEstPasDuTexte": "« {title} » n'est pas du texte",
  "nEstPasUnDocumentWordDocx": "« {fileName} » n'est pas un document Word .docx valide.",
  "nEstPasUnPdfLisibleFichier": "« {fileName} » n'est pas un PDF lisible (fichier corrompu ou incomplet).",
  "nEstPasUnVraiDocumentWord": "« {title} » n'est pas un vrai document Word",
  "nEstPasUnVraiPdf": "« {title} » n'est pas un vrai PDF",
  "neContientAucunTexteALire": "« {name} » ne contient aucun texte à lire.",
  "nomDuSignet": "Nom du signet",
  "nouveauDansTaBibliotheque": "Nouveau dans ta bibliothèque",
  "nouveauTitre": "Nouveau titre",
  "nouvelleVersionDisponible": "✨ Nouvelle version disponible",
  "occurrencesMeta": {
    "one": "{count} occurrence",
    "other": "{count} occurrences"
  },
  "ogDescription": "Ajoute un gros document (PDF, Word, texte, Markdown, images de pages), lis une page à la fois, marque-la comme lue et reprends toujours au bon endroit. Gratuit, sans compte, hors ligne.",
  "ogLocale": "fr_FR",
  "onboardingPrivacy": "🔒 <strong>Aucun compte, aucun serveur.</strong> Tes documents, ta progression et tes signets restent sur cet appareil, et tout fonctionne <strong>hors ligne</strong>, dans le train, le bus ou l'avion.",
  "onboardingStep1": "<strong>Ajoute ton document</strong> — PDF, Word, texte, Markdown ou pages photographiées : un Tafsir, un manuel, un roman de 800 pages…",
  "onboardingStep2": "<strong>Lis une page à la fois</strong>, puis utilise « Marquer comme lue ». Petites sessions de 1, 3 ou 5 pages quand tu as un moment.",
  "onboardingStep3": "<strong>Reprends toujours au bon endroit</strong> : l'application te ramène à la première page non lue, et la carte du livre montre ton avancée.",
  "onboardingStep4": "<strong>Consulte tes documents de référence</strong> : signets nommés avec recherche par mot-clé, recherche dans le texte, pages « à relire » à enchaîner en révision, zoom aux deux doigts sur la page et bouton Sommaire toujours visible, pour retrouver un protocole ou un manuel en quelques secondes.",
  "onboardingTitle": "Un gros livre ne doit pas faire peur 📖",
  "ouvertureDuDocument": "Ouverture du document…",
  "page": "Page {page}",
  "pageARelire": "page {page} · à relire",
  "pageDejaARelire": "Page {page} déjà « à relire ».",
  "pageDemarquee": "Page {page} démarquée.",
  "pageDemarqueeArret": "Page {page} démarquée. Session et révision arrêtées (plage modifiée).",
  "pageDuDocument": "Page du document",
  "pageEtatAria": "Page {page}, {pageStatusLabel}",
  "pageIllisible": "<p dir=\"auto\">Page illisible.</p>",
  "pageImageManquantePour": "page image manquante pour « {title} »",
  "pageLabel": "Page",
  "pageMarqueeLue": "Page {page} marquée comme lue.",
  "pageMarqueeLueArret": "Page {page} marquée comme lue. Session et révision arrêtées (plage modifiée).",
  "pageMeta": "page {page}",
  "pageMiseARelire": "Page {page} mise « à relire ».",
  "pageNumero": "Page {start}",
  "pagePhotographiee": "Page photographiée",
  "pagePrecedente": "Page précédente",
  "pageSuivante": "Page suivante",
  "pageSur": "« {title} » — page {currentPage} sur {numPages}.",
  "pageSurDe": "Page {currentPage} sur {numPages} de {title}, {pageStatusLabel}",
  "pageSurTitre": "Page {currentPage} sur {numPages} — {title}",
  "pageSurTitreSignet": "Page {page} sur {numPages} — {title}",
  "pageSurlignageIndisponibleSurCettePage": " » — page {page} (surlignage indisponible sur cette page)",
  "pageTitle": "Lecture page par page — un gros livre, une page à la fois",
  "pageZoneDefilante": "Page du document, zone défilante",
  "pages": "Pages {start} – {end}",
  "pagesARelire": "🔖 Pages à relire",
  "pagesARelireBouton": "🔖 Pages à relire ",
  "pagesARelireCount": {
    "one": "{count} page à relire.",
    "other": "{count} pages à relire."
  },
  "pagesDeLectureIllisiblesPour": "pages de lecture illisibles pour « {title} »",
  "pagesDeLectureIncoherentesPour": "pages de lecture incohérentes pour « {title} »",
  "pagesDeLectureTropGrossesPour": "pages de lecture trop grosses pour « {title} »",
  "pagesDemarquees": "Pages {start} à {end} démarquées.",
  "pagesDemarqueesArret": "Pages {start} à {end} démarquées. Session et révision arrêtées (plage modifiée).",
  "pagesDeriveesAbsentesOuIncompletes": "pages dérivées absentes ou incomplètes",
  "pagesMarqueesLues": "Pages {start} à {end} marquées comme lues.",
  "pagesMarqueesLuesArret": "Pages {start} à {end} marquées comme lues. Session et révision arrêtées (plage modifiée).",
  "pagesPhotographiees": "Pages photographiées",
  "partager": "↗ Partager",
  "pasAssezDePlace": "Pas assez de place sur l'appareil pour {label} ({size}). Libère de l'espace puis réessaie.",
  "pasAssezDePlaceDetail": "pas assez de place sur l'appareil pour « {label} »",
  "pasAssezDePlaceSurCetAppareil": "pas assez de place sur cet appareil pour restaurer ces documents (environ {size} nécessaires). Libère de l'espace puis réimporte la sauvegarde : rien n'a été commencé.",
  "pasAssezDePlaceSurLAppareil": "Pas assez de place sur l'appareil pour « {fileName} ». Libère de l'espace ou supprime un livre, puis réessaie.",
  "pasDeSommaireIntegre": "Ce document ne contient pas de sommaire intégré.",
  "pasUneSauvegardeLecture": "Ce fichier n'est pas une sauvegarde de Lecture page par page.",
  "pasUneSauvegardeProgression": "Ce fichier n'est pas une sauvegarde de progression.",
  "petiteSession": "Petite session",
  "petiteSessionArretee": " Petite session arrêtée.",
  "petiteSessionLecture": "Petite session de lecture",
  "petiteSessionPages": {
    "one": "Petite session de {count} page. Bonne lecture !",
    "other": "Petite session de {count} pages. Bonne lecture !"
  },
  "pleinEcran": "⛶ Plein écran",
  "pluralDocument": {
    "one": "{count} document",
    "other": "{count} documents"
  },
  "pluralOctet": {
    "one": "{count} octet",
    "other": "{count} octets"
  },
  "pluralPage": {
    "one": "{count} page",
    "other": "{count} pages"
  },
  "pluralRefus": {
    "one": "{count} refus",
    "other": "{count} refus"
  },
  "pluralSignet": {
    "one": "{count} signet",
    "other": "{count} signets"
  },
  "plusTard": "Plus tard",
  "poidsDuDocument": "Poids du document : environ {size}",
  "premieresEntreesAffichees": " 500 premières entrées affichées.",
  "premieresPagesAffichees": " 200 premières pages affichées.",
  "preparationDeLaSauvegarde": "Préparation de la sauvegarde : {title}…",
  "preparationDeLaSauvegardeComplete": "Préparation de la sauvegarde complète…",
  "preparationSauvegardeComplete": "Préparation de la sauvegarde complète",
  "preparationSauvegardeProgres": "Préparation de la sauvegarde : {entryLabel}… {ratio} %",
  "progressionDe": "Progression de {title} : {percent} %",
  "progressionIncoherente": "progression incohérente",
  "progressionIncoherentePour": "progression incohérente pour « {title} »",
  "progressionPour": "Progression pour {title}",
  "progressionRemplaceeParCelleDeLaSauvegarde": "<p>✅ Progression remplacée par celle de la sauvegarde pour :</p><ul>",
  "progressionRestaureePour": "<p>✅ Progression restaurée pour :</p><ul>",
  "quitterPleinEcran": "✕ Quitter",
  "quitterRevision": "Quitter la révision",
  "rangeHint": "Utile pour restaurer une progression déjà faite ailleurs, par exemple les pages 1 à 18. Démarquer retire aussi les marques « à relire » de la plage.",
  "recharger": "Recharger",
  "rechercheInterrompueRelanceLaQuandTuVeux": "Recherche interrompue. Relance-la quand tu veux la refaire en entier.",
  "rechercher": "Rechercher",
  "rechercherBouton": "🔍 Rechercher",
  "rechercherDansDocument": "Rechercher dans ce document",
  "rechercherSignets": "Rechercher dans les signets",
  "recommencer": "Recommencer",
  "recommencerDocumentTitre": "Recommencer ce document ?",
  "reduire": "Réduire",
  "refusDetail": "{pluralText} : {failures}",
  "relireCesPages": "🔖 Relire ces pages",
  "relireCettePage": "🔖 Relire cette page",
  "relireDepuisLeDebut": "↺ Relire depuis le début",
  "remplacerParSauvegarde": "Remplacer par celle de la sauvegarde",
  "renommer": "Renommer",
  "renommerDocument": "Renommer {title}",
  "renommerDocumentTitre": "Renommer le document",
  "repertoireZipIncoherentFichierCorrompu": "répertoire ZIP incohérent (fichier corrompu)",
  "repertoireZipIntrouvableFichierCorrompuOuIncompl": "répertoire ZIP introuvable (fichier corrompu ou incomplet)",
  "reprendre": "Reprendre",
  "reprendrePage": "Reprendre · page {page}",
  "reprendrePageResume": "▶ Reprendre · page {page}",
  "restartHint": "Toutes les pages seront démarquées (lues et à relire) et tu reprendras à la page 1. Tes signets sont conservés.",
  "restauration": "Restauration : {title}…",
  "restaurationAnnulee": "<p>⏹ Restauration annulée.",
  "restaurationDeLaSauvegardeComplete": "Restauration de la sauvegarde complète",
  "restaurationEchoueeStockagePeutEtrePleinCes": "<p>⚠️ Restauration échouée (stockage peut-être plein), ces documents sont inchangés. Libère de l'espace puis réessaie :</p><ul>",
  "restaurationSauvegardeComplete": "Restauration de la sauvegarde complète",
  "restaurerDocument": "Restaurer {title}",
  "restaurerDocumentsChoisis": "Restaurer les documents choisis",
  "restaurerSauvegardeComplete": "Restaurer une sauvegarde complète",
  "restoreAmbiguousLine": "<li><strong>{title}</strong> ({count} pages)</li>",
  "restoreDejaBibliotheque": {
    "one": "Déjà dans ta bibliothèque : {count} page lue ici, {bookmarksText}",
    "other": "Déjà dans ta bibliothèque : {count} pages lues ici, {bookmarksText}"
  },
  "restoreDocLine": {
    "one": "<li><strong>{title}</strong> — {count} page marquée, {bookmarksText}</li>",
    "other": "<li><strong>{title}</strong> — {count} pages marquées, {bookmarksText}</li>"
  },
  "restoreIntroSuite": ". Coche les documents à restaurer. Pour un document déjà dans ta bibliothèque, ta progression actuelle est gardée par défaut : rien n'est écrasé sans ton choix.",
  "restoreProgressLine": {
    "one": "<li><strong>{title}</strong> — {count} page marquée",
    "other": "<li><strong>{title}</strong> — {count} pages marquées"
  },
  "restoreProgressSignets": {
    "one": ", {count} signet",
    "other": ", {count} signets"
  },
  "retourBibliotheque": "Retour à la bibliothèque",
  "retrouverDocument": "Retrouver dans le document",
  "revision": " · Révision {index}/{total}",
  "revisionArretee": " Révision arrêtée.",
  "revisionArreteeToutesLesPagesSontLues": "Révision arrêtée. Toutes les pages sont lues. Bravo !",
  "revisionArreteeTuReprendsTaLectureNormale": "Révision arrêtée. Tu reprends ta lecture normale à la page {page}.",
  "revisionPageSurPageDuDocument": "🔖 Révision : page {index} sur {total} (page {page} du document)",
  "revisionPagesARelire": {
    "one": "Révision : {count} page à relire, les unes après les autres. Marque chaque page comme lue pour passer à la suivante.",
    "other": "Révision : {count} pages à relire, les unes après les autres. Marque chaque page comme lue pour passer à la suivante."
  },
  "revisionPagesRelues": {
    "one": "{count} page relue sur {total}. ",
    "other": "{count} pages relues sur {total}. "
  },
  "revisionResteARelire": {
    "one": "Il reste {count} page « à relire » dans ce document. ",
    "other": "Il reste {count} pages « à relire » dans ce document. "
  },
  "revisionTerminee": "Révision terminée 🎉",
  "sauvegarde": "Sauvegarde",
  "sauvegardeAncienneSansEmpreinteEtPlusieursLivres": "<p>❓ Sauvegarde ancienne sans empreinte, et plusieurs livres portent le même titre et le même nombre de pages : impossible de savoir lequel restaurer sans risquer de se tromper. Renomme temporairement les autres exemplaires, puis réimporte la sauvegarde :</p><ul>",
  "sauvegardeComplete": "Sauvegarde complète",
  "sauvegardeCompleteDe": "Sauvegarde complète de {pluralText}",
  "sauvegardeCompleteExporteeGardeLaEnLieu": "Sauvegarde complète exportée ({size}). Garde-la en lieu sûr !",
  "sauvegardeCompleteInvalide": "Sauvegarde complète invalide : {message}.",
  "sauvegardeCompletePartielleExporteeGardeLaEn": "Sauvegarde complète partielle exportée ({size}). Garde-la en lieu sûr !",
  "sauvegardeCompleteSansDocumentExploitable": "sauvegarde complète sans document exploitable",
  "sauvegardeExporteeAttentionSansEmpreinteLaRestau": "Sauvegarde exportée. Attention : {pluralText} sans empreinte, la restauration se fera par titre.",
  "sauvegardeExporteeGardeLaPrecieusement": "Sauvegarde exportée. Garde-la précieusement !",
  "sauvegardeJsonIllisible": "Ce fichier n'est pas une sauvegarde valide (JSON illisible).",
  "sauvegardeProtegeeParMotDePasseNon": "sauvegarde protégée par mot de passe non prise en charge",
  "sauvegardeTropGrosseUneFoisDecompresseeMaximum": "sauvegarde trop grosse une fois décompressée (maximum 1 Go)",
  "sauvegardeVersionPlusRecente": "Cette sauvegarde vient d'une version plus récente de l'application. Mets l'application à jour puis réessaie.",
  "sauvegardeZip64TropGrosseNonPriseEn": "sauvegarde ZIP64 trop grosse non prise en charge",
  "searchAriaOccurrences": {
    "one": "{baseLabel}, recherche « {query} », {count} occurrence surlignée",
    "other": "{baseLabel}, recherche « {query} », {count} occurrences surlignées"
  },
  "searchBannerBefore": "🔍 « ",
  "searchBannerOccurrences": {
    "one": " » — {count} occurrence sur cette page",
    "other": " » — {count} occurrences sur cette page"
  },
  "searchFailedPages": {
    "one": " Attention : {count} page illisible n'a pas pu être cherchée.",
    "other": " Attention : {count} pages illisible n'a pas pu être cherchée."
  },
  "searchHint": "Recherche 100 % locale, insensible aux accents et à la casse. Pour un PDF, le texte extrait reste en mémoire ; pour les autres formats, les pages converties restent stockées sur cet appareil. Rien n'est envoyé.",
  "searchInterrupted": {
    "one": "Recherche interrompue après {count} page sur {total} : résultats partiels pour « {query} ». Relance la recherche pour la refaire en entier.",
    "other": "Recherche interrompue après {count} pages sur {total} : résultats partiels pour « {query} ». Relance la recherche pour la refaire en entier."
  },
  "searchOccurrences": {
    "one": "{count} occurrence",
    "other": "{count} occurrences"
  },
  "searchOccurrencesSurPages": {
    "one": " sur {count} page pour « {query} ».",
    "other": " sur {count} pages pour « {query} »."
  },
  "searchPlaceholder": "Un mot ou une expression…",
  "searchProgressPages": {
    "one": "Lecture du texte pour la recherche : {count} page sur {total}…",
    "other": "Lecture du texte pour la recherche : {count} pages sur {total}…"
  },
  "session": "Session : {done}/{target}",
  "sessionArreteeTaProgressionEstGardee": "Session arrêtée. Ta progression est gardée.",
  "sessionChip1": "1 page",
  "sessionChip3": "3 pages",
  "sessionChip5": "5 pages",
  "sessionDePages": {
    "one": "session de {count} page. Bonne lecture !",
    "other": "session de {count} pages. Bonne lecture !"
  },
  "sessionPagesLues": {
    "one": "{count} page lue. ",
    "other": "{count} pages lues. "
  },
  "sessionPagesLuesTermine": {
    "one": "{count} page lue, et le livre est terminé. Bravo !",
    "other": "{count} pages lues, et le livre est terminé. Bravo !"
  },
  "sessionRelecturePages": {
    "one": "Session de relecture : {count} page « à relire ». Bonne relecture !",
    "other": "Session de relecture : {count} pages « à relire ». Bonne relecture !"
  },
  "sessionRestePages": {
    "one": "Il ne reste que {count} page : ",
    "other": "Il ne reste que {count} pages : "
  },
  "sessionTerminee": "Session terminée 🎉",
  "signet": ", signet {bookmarkName}",
  "signetDeLaPageSupprime": "Signet de la page {page} supprimé.",
  "signetEnregistreALaPage": "📌 Signet « {name} » enregistré à la page {page}.",
  "signetTitre": "Signet",
  "signets": "📌 Signets",
  "signetsBouton": "Signets ",
  "signetsCarte": "📌 Signets (",
  "signetsCorrespondent": {
    "one": "{count} signet sur {total} correspond à « {query} ».",
    "other": "{count} signets sur {total} correspondent à « {query} »."
  },
  "signetsDansDocument": {
    "one": "{count} signet dans ce document.",
    "other": "{count} signets dans ce document."
  },
  "sommaireBouton": "☰ Sommaire",
  "sommaireDuDocument": "☰ Sommaire du document",
  "storageNoteDefault": "Documents, progression et signets sont sauvegardés automatiquement sur cet appareil.",
  "storageUsageNote": "Tout reste sur cet appareil. Le navigateur compte ce poids dans ses propres données, c'est pourquoi l'application n'apparaît pas séparément dans la liste Android.",
  "supprimer": "Supprimer",
  "supprimerCeSignet": "Supprimer ce signet",
  "supprimerDocument": "Supprimer {title}",
  "supprimerDocumentTitre": "Supprimer ce document ?",
  "taBibliothequeEstVideRienASauvegarder": "Ta bibliothèque est vide : rien à sauvegarder pour l'instant.",
  "taProgressionEstProtegeeParTaDerniere": "✓ Ta progression est protégée par ta dernière sauvegarde complète de tous tes documents.",
  "tagline": "Un gros livre, une page à la fois.",
  "tailleDecompresseeIncoherentePourZipBombPossible": "taille décompressée incohérente pour {name} (zip-bomb possible)",
  "tailleIncoherentePour": "taille incohérente pour {name}",
  "termineBadge": "✓ Terminé",
  "tesDocumentsTaProgressionEtTesSignets": "Tes documents, ta progression et tes signets sont gardés durablement sur cet appareil.",
  "texteDeLaPage": "Texte de la page",
  "themeAffichage": "Thème d'affichage",
  "themeClair": "☀ Clair",
  "themeNameClair": " Clair",
  "themeNameNuit": " Nuit",
  "themeNameSepia": " Sépia",
  "themeNuit": "🌙 Nuit",
  "themeSepia": "📜 Sépia",
  "titreVideLeDocumentNAPas": "Titre vide : le document n'a pas été renommé.",
  "toutesLesPagesSontLues": "Toutes les pages sont lues",
  "transactionIndexeddbAnnulee": "Transaction IndexedDB annulée",
  "transactionIndexeddbEchouee": "Transaction IndexedDB échouée",
  "tropDImagesEnUneFoisMaximum": "Trop d'images en une fois (maximum 1 000 images, une par page).",
  "tropDeFichiersDansLaSauvegardeMaximum": "trop de fichiers dans la sauvegarde (maximum {ZIP_MAX_ENTRIES})",
  "tuReprendrasALaPageReposeToi": "Tu reprendras à la page {page}. Repose-toi, le livre t'attend.",
  "tuReprendrasTaLectureNormaleALa": "Tu reprendras ta lecture normale à la page {page}.",
  "twitterDescription": "Un gros livre, une page à la fois. Marque, reprends, avance — hors ligne et sans compte.",
  "unFichierDeLaSauvegardeEstTrop": "un fichier de la sauvegarde est trop gros",
  "unGrosLivreUnePageALa": "Un gros livre, une page à la fois : PDF, Word, texte, Markdown ou pages photographiées — marque tes pages lues et reprends toujours au bon endroit. Gratuit, sans compte, hors ligne.",
  "unProblemeEstSurvenuAuDemarrage": "Un problème est survenu au démarrage.",
  "unProblemeEstSurvenuReessaieTaProgression": "Un problème est survenu. Réessaie ; ta progression est intacte.",
  "uneImageDeEstCorrompueOuD": "une image de « {title} » est corrompue ou d'un autre format",
  "unitGo": "Go",
  "unitKo": "Ko",
  "unitMo": "Mo",
  "unitTo": "To",
  "unsupportedCsv": "ce fichier CSV n'est pas pris en charge : convertis-le en texte .txt ou en PDF",
  "unsupportedDoc": "cet ancien fichier Word .doc n'est pas pris en charge : convertis-le en .docx ou en PDF",
  "unsupportedDocm": "ce document Word à macros n'est pas accepté : enregistre une copie .docx sans macros, ou un PDF",
  "unsupportedEpub": "ce livre EPUB n'est pas encore pris en charge : le PDF reste le format recommandé pour un livre",
  "unsupportedHeic": "cette photo HEIC n'est pas prise en charge : convertis-la en JPG",
  "unsupportedHeif": "cette photo HEIF n'est pas prise en charge : convertis-la en JPG",
  "unsupportedHtm": "ce fichier HTML n'est pas pris en charge : enregistre la page en PDF",
  "unsupportedHtml": "ce fichier HTML n'est pas pris en charge : enregistre la page en PDF",
  "unsupportedOdt": "ce document OpenDocument n'est pas encore pris en charge : exporte-le en PDF ou en .docx",
  "unsupportedPpt": "cette ancienne présentation .ppt n'est pas prise en charge : convertis-la en PDF",
  "unsupportedPptx": "cette présentation PowerPoint n'est pas prise en charge : exporte-la en PDF",
  "unsupportedRtf": "ce fichier RTF n'est pas encore pris en charge : convertis-le en PDF ou en texte",
  "unsupportedXls": "ce tableur Excel n'est pas pris en charge : exporte-le en PDF pour le lire page par page",
  "unsupportedXlsm": "ce tableur Excel à macros n'est pas accepté : exporte-le en PDF",
  "unsupportedXlsx": "ce tableur Excel n'est pas pris en charge : exporte-le en PDF pour le lire page par page",
  "verificationDeLaSauvegarde": "Vérification de la sauvegarde : {title}…",
  "voirCarte": "Voir la carte du livre",
  "voirMesSignets": "📌 Voir mes signets",
  "zoomInitial": "100&nbsp;%",
  "zoomPercent": "{percent} %"
};

const EN = {
  "aLaPage": "to page ",
  "aLire": "To read",
  "aRelire": "🔖 To reread",
  "aRelireMeta": "to reread",
  "addHint": "PDF, Word, text, Markdown, or several images that form a single book, in natural name order (1, 2, 10…). Everything stays on this device; nothing is sent to the Internet.",
  "affichage": "Display",
  "affichageClair": "Light display",
  "affichageNuit": "Night display",
  "affichageSepia": "Sepia display",
  "agrandir": "Zoom in",
  "ajoutDe": "Adding “{label}”…",
  "ajouterDocument": "Add a document",
  "ajouterDocumentBouton": "＋ Add a document",
  "ajouterUnSignet": "📌 Bookmark",
  "ajouterUnSignetTitre": "Add a bookmark",
  "aller": "Go",
  "allerALaPage": "{title}, go to page {page}.{excerptText}",
  "annuler": "Cancel",
  "annulerCreation": "Cancel creation",
  "annulerRecherche": "Cancel search",
  "annulerRestauration": "Cancel restore",
  "appNameVersion": "Lecture page par page · ",
  "applicationCachesEtCopieTemporaireDuNavigateur": "App, caches and temporary browser copy: about {size}",
  "applicationEtCachesEnviron": "App and caches: about {size}",
  "applicationEtCachesInclusDansLEstimation": "App and caches are included in the browser estimate.",
  "applicationEtCachesNonMesurablesDansCe": "App and caches: not measurable in this browser (a few megabytes in general).",
  "applicationInstalleeBonneLecture": "App installed. Happy reading!",
  "arabeEnImageNonRecherchable": "This document contains no Arabic text the app can read: its Arabic may be in images. Search covers the rest of the text; bookmarks and “to reread” pages remain available.",
  "arreterSession": "Stop the session",
  "aucunDocumentChoisiCocheAuMoinsUn": "No document chosen: tick at least one document.",
  "aucunDocumentChoisiRestauration": "No document chosen: tick at least one document to restore.",
  "aucunDocumentRestaure": "<p>No document restored.</p>",
  "aucunResultatPourDansCeDocument": "No results for “{query}” in this document.",
  "aucunSignetNeCorrespondAEssaieUn": "No bookmark matches “{query}”. Try another keyword, or clear the search to see all bookmarks.",
  "aucunSignetPourLInstantOuvreUne": "No bookmarks yet. Open an important page, then use “📌 Bookmark” to find it again in one tap.",
  "aucunePageARelireMarqueUnePage": "No “to reread” pages. Mark a page with the “🔖 Mark to reread” button to find it here.",
  "aucunePageNeContientEssaieUnMot": "No page contains “{query}”. Try a shorter word or one without accents.",
  "aucunePageNeContientEtUnePartie": "No page contains “{query}”, and some of this document's Arabic seems to be made of glyphs with no Unicode mapping, so it cannot be searched. Bookmarks and “to reread” pages remain available.",
  "aucunePageNeContientLesVoyellesHarakat": "No page contains “{query}”. Vowel marks (harakat) are already ignored: try a shorter word, or another form of the word.",
  "aucuneSauvegardeCompleteExporteePourLeMoment": "No full backup exported yet.",
  "aucuneSauvegardeExporteePourLeMoment": "No backup exported yet.",
  "aucuneSauvegardeExporteePourLeMomentSi": "⚠️ No backup exported yet: if this device is lost or reset, your progress will be too. Exporting takes a few seconds.",
  "backupCompleteText": "<strong>Full backup</strong>: a ZIP file with the documents you choose, their progress and their bookmarks. On a new device, everything comes back at once, without re-importing books one by one.",
  "backupExportHint": "Tick the documents to include in the backup.",
  "backupMetaPagesLues": {
    "one": "{count} page read",
    "other": "{count} pages read"
  },
  "backupMetaPagesLuesSauvegarde": {
    "one": "{count} page read in the backup",
    "other": "{count} pages read in the backup"
  },
  "backupProgressText": "<strong>Progress backup</strong>: a small file with your read pages and bookmarks, to import on another phone or browser and find your place again. The documents themselves are not in it: re-import them first, and the progress attaches to the exact document thanks to its fingerprint.",
  "backupWarning": "⚠️ This file contains your documents themselves, with your progress and bookmarks. Keep it somewhere safe, like the original documents. It is not sent anywhere: you choose where to keep it.",
  "bibliothequeRetour": "‹ Library",
  "bookmarkFilterPlaceholder": "A keyword from the bookmark name…",
  "bookmarkNamePlaceholder": "E.g. Dosage, What to do…",
  "carteBouton": "▦ Map",
  "ceDocumentNeContientPasDeSommaire": "This document has no built-in table of contents. Your bookmarks can serve as your personal contents.",
  "ceDocumentNeContientPasDeTexte": "This document contains no searchable text. Bookmarks and “to reread” pages remain available to find your important places.",
  "ceDocumentVientDEtreSupprime": "This document has just been deleted.",
  "ceDocumentWordContientTropDImages": "This Word document contains too many images to convert safely. Convert it to PDF to add it.",
  "ceFichierDocxEstIllisibleVerifieQu": "this .docx file is unreadable: check that it opens in Word, then export it again",
  "ceFichierEstTropGrosPourEtre": "This file is too big to be a full backup (maximum 1 GB).",
  "ceFichierNEstPasDuTexte": "this file is not text despite its extension: check the extension or export it again in the right format",
  "ceFichierNEstPasUneSauvegarde": "this file is not a Lecture page par page full backup",
  "ceFichierPorteLExtensionPdfMais": "this file has the .pdf extension but is not a real PDF: check the extension or export it again in the right format",
  "ceLivreEstComposeDImagesDe": "This book is made of page images: it contains no searchable text. Bookmarks, the map and “to reread” pages remain available to find your important places.",
  "ceLotDImages": "this set of images",
  "ceLotDImagesEstTropGros": "This set of images is too big ({size}, maximum {maxSize}).",
  "ceNavigateurNeSaitPasDecompresserCette": "this browser cannot decompress this backup",
  "ceZipNeContientPasDeManifeste": "this ZIP contains no manifest: it is not a Lecture page par page full backup",
  "cesDocumentsDeLaSauvegardeNeSont": "<p>📚 These backup documents are not in your library yet (or not in a compatible edition: different format, pagination or page count). Import the exact document first, then import the backup again:</p><ul>",
  "cetteImageSembleCorrompueOuSonExtension": "this image seems corrupted, or its extension does not match its content: check the file or export it again",
  "cettePageImageEstIllisible": "<p dir=\"auto\">This page image is unreadable.</p>",
  "cettePageNAPasPuS": "This page could not be displayed.",
  "cetteSauvegardeContientTropDeDocumentsPour": "This backup contains too many documents to import.",
  "cetteSauvegardeVientDUneVersionPlus": "this backup comes from a newer version of the app. Update the app, then try again",
  "chargementPage": "Loading the page…",
  "cheminDangereuxDansLaSauvegarde": "dangerous path in the backup",
  "cheminInattenduDansLaSauvegarde": "unexpected path in the backup: {path}",
  "codeSource": "Source code (open source, MIT)",
  "commentCaMarche": "How it works",
  "confidentialite": "Privacy",
  "consultation": "Reference",
  "contientDesDonneesBinairesCeNEst": "“{name}” contains binary data: it is not readable text.",
  "contientDesMacrosEnregistreUneCopieDocx": "“{fileName}” contains macros: save a .docx copy without macros, or a PDF.",
  "contientTropDElementsPourEtreConverti": "“{fileName}” contains too many elements ({count}) to convert safely.",
  "contientTropDeTexteAConvertirMillions": "“{fileName}” contains too much text to convert ({chars} million characters, maximum 12). Convert it to PDF to add it.",
  "continuerLecture": "Keep reading",
  "copieCeLien": "Copy this link: {url}",
  "copieTemporaireDuNavigateurEnvironAncienneCopie": "Temporary browser copy: about {size} (an old copy of the documents; it will disappear by itself).",
  "creationAnnuleeAucunFichierDeSauvegardeCree": "Creation cancelled: no backup file was created.",
  "creeeLe": ", created on {date}",
  "creerSauvegardeComplete": "Create the full backup",
  "dAccord": "OK",
  "deLaPage": "From page ",
  "dejaDansTaBibliothequeProgressionActuelleGardee": "<p>📚 Already in your library, current progress kept:</p><ul>",
  "dejaPresentMaisEditionIncompatibleFormatPaginati": "Already present but incompatible edition (different format, pagination or pages): it will not be touched",
  "dejaPresentsNonReimportes": {
    "one": "already present, not re-imported: {titles}",
    "other": "already present, not re-imported: {titles}"
  },
  "deleteHint": "The document, its progress and its bookmarks will be erased from this device.",
  "demarquer": "↩ Unmark",
  "demarquerPlage": "Unmark the range",
  "dernierePageBravo": "Last page of the book. Well done! ",
  "dernierePageDuLivreBravo": "Last page of the book. Well done! 🎉",
  "derniereSauvegardeComplete": "✓ Last full backup: {date}.",
  "derniereSauvegardeDeLaProgression": "✓ Last progress backup: {date}.",
  "derniereSauvegardeElleDateDePlusD": "⚠️ Last backup: {date} — it is more than a month old. Consider exporting a new one.",
  "derniereSauvegardeTaProgressionABienAvance": "💾 Last backup: {date}. Your progress has moved on a lot since then ({progress} more marked pages or bookmarks): consider exporting a new backup.",
  "docMetaARelire": " · {count} to reread",
  "docMetaPagesLues": {
    "one": "{count} page read of {total} · {percent}%",
    "other": "{count} pages read of {total} · {percent}%"
  },
  "docMetaPagesRestantes": {
    "one": "{count} page left",
    "other": "{count} pages left"
  },
  "document": "Document",
  "documentEtPagesFerme": "“{title}” ({pluralText})",
  "documentEtPagesPoids": "“{title}” ({pluralText} · about {size})",
  "documentIllisibleDansLaSauvegarde": "unreadable document in the backup",
  "documentIntrouvable": "Document not found",
  "documentIntrouvablePoint": "Document not found.",
  "documentRecommenceToutesLesPagesSontA": "Document restarted: every page is to read again. Happy rereading!",
  "documentRenomme": "Document renamed.",
  "documentSupprime": "Document deleted.",
  "documentsAjoutesBibliotheque": {
    "one": "{count} document added to your library",
    "other": "{count} documents added to your library"
  },
  "documentsChoisisPoids": {
    "one": "{count} document chosen · Backup size: about {size}",
    "other": "{count} documents chosen · Backup size: about {size}"
  },
  "documentsEnviron": "Documents: about {size}",
  "documentsNonRestaures": " Documents not restored:</p><ul>",
  "documentsRefusesSauvegardeCorrompueOuModifieeRie": "<p>⚠️ Documents refused (corrupted or modified backup); nothing was written for them:</p><ul>",
  "documentsRestauresAvecLeurProgression": "<p>✅ Documents restored with their progress:</p><ul>",
  "donneesTronqueesPour": "truncated data for {name}",
  "donnerRetour": "Give feedback",
  "donneraitPagesDeLectureMaximumConvertisLe": "“{fileName}” would make {count} reading pages (maximum {MAX_DERIVED_PAGES}). Convert it to PDF to add it.",
  "ecrisUnMotOuUneExpressionPar": "Write a word or a phrase, for example “dosage”.",
  "ecrisUnNumeroDePageValide": "Write a valid page number.",
  "effacer": "Clear",
  "empreinteDEnsembleIncoherentePour": "overall fingerprint mismatch for “{title}”",
  "empreinteDuDocumentIncoherentePour": "document fingerprint mismatch for “{title}”",
  "empreinteIncoherentePourUnFichierDeSauvegarde": "fingerprint mismatch for a file in “{title}” (corrupted or modified backup)",
  "enTeteLocalIncoherentPour": "inconsistent local header for {name}",
  "enregistrer": "Save",
  "enregistrerSignet": "📌 Save the bookmark",
  "entreesSommaire": {
    "one": "{count} entry in the document's table of contents.",
    "other": "{count} entries in the document's table of contents."
  },
  "espaceUtiliseCalcul": "Space used on this device: calculating…",
  "espaceUtiliseSurCetAppareilEnviron": "Space used on this device: about {size}",
  "espaceUtiliseSurCetAppareilEnvironPour": "Space used on this device: about {size} for your documents",
  "estChiffreOuProtegeParUnMot": "“{fileName}” is encrypted or password-protected: remove the protection, then try again.",
  "estIllisibleSurCetAppareilSauvegardeAnnulee": "“{title}” is unreadable on this device: backup cancelled.",
  "estProtegeParUnMotDePasse": "“{fileName}” is password-protected: remove the protection, then try again.",
  "estTropComplexePourEtreConvertiEn": "“{fileName}” is too complex to convert safely. Convert it to PDF to add it.",
  "estTropGrandeEnPixelsPourEtre": "“{name}” is too large in pixels ({width}×{height}) to read comfortably.",
  "estTropGrosMaximum": "“{name}” is too big ({size}, maximum {maxSize}).",
  "estTropGrosPourUnDocumentWord": "“{name}” is too big for a Word document ({size}, maximum {maxSize}). Convert it to PDF to add it.",
  "estTropGrosPourUnFichierTexte": "“{name}” is too big for a text file ({size}, maximum {maxSize}).",
  "estTropGrosPourUneSauvegardeComplete": "“{name}” is too big for a full backup.",
  "estTropGrosseMaximumParImage": "“{name}” is too big ({size}, maximum {maxSize} per image).",
  "estTropVolumineuxUneFoisDecompressePour": "“{fileName}” is too large once decompressed to convert safely.",
  "estUnDocxIllisibleVerifieQuIl": "“{fileName}” is an unreadable .docx: check that it opens in Word, then export it again.",
  "estVideOctet": "“{name}” is empty (0 bytes).",
  "etLeLivreEstTermineBravo": "And the book is finished. Well done!",
  "exporterProgression": "⬇ Export progress",
  "exporterSauvegardeComplete": "⬇ Export a full backup (with the documents)",
  "fermer": "Close",
  "fermerSansCreer": "Close without creating",
  "fermerSansRestaurer": "Close without restoring",
  "fermerSurlignage": "Close the search highlighting",
  "fichierCorrompuDansLaSauvegarde": "corrupted file in the backup: {name}",
  "fichierEnDoubleDansLaSauvegarde": "duplicate file in the backup",
  "fichierTropGrosSauvegarde": "This file is too big to be a backup (maximum 10 MB).",
  "fichierTropPetitPourEtreUneSauvegarde": "file too small to be a full backup",
  "fichierVide": "“{name}” is empty (0 bytes)",
  "fichiersIncoherentsPour": "inconsistent files for “{title}”",
  "formatDocument": "Document",
  "formatDocx": "Word",
  "formatImages": "Images",
  "formatMd": "Markdown",
  "formatNonPrisEnChargeAcceptesPdf": "unsupported format (accepted: PDF, page images, .txt text, .md Markdown, .docx Word)",
  "formatPdf": "PDF",
  "formatTxt": "Text",
  "garderProgressionActuelle": "Keep my current progress",
  "gotoSurTotal": "of {total}",
  "ilNeResteAucunePageARelire": "There are no “to reread” pages left. ",
  "imageExterneNonChargee": "🖼 {alt} (external image not loaded)",
  "imageExterneNonChargeeSansAlt": "🖼 (external image not loaded)",
  "imagesIncoherentesPour": "inconsistent images for “{title}”",
  "imagesRegroupeesEnUnSeulLivreDans": "{numPages} images grouped into a single book, in natural name order",
  "imagesUnSeulLivre": "{count} images (a single book)",
  "importDeLaSauvegarde": "Backup import",
  "importerSauvegarde": "Import a backup",
  "importerSauvegardeBouton": "⬆ Import a backup",
  "impossibleDAjouter": "could not add “{label}”",
  "impossibleDAjouterReessaieOuVerifieQue": "Could not add “{fileName}”. Try again, or check that the file opens in another PDF reader.",
  "impossibleDEnregistrerLaPlageLeStockage": "Could not save the range: the device storage may be full. Your previous progress is intact.",
  "impossibleDEnregistrerLeSignetLeStockage": "Could not save the bookmark: the device storage may be full. Nothing has changed.",
  "impossibleDEnregistrerLeStockageDeL": "Could not save: the device storage may be full. Your previous progress is intact.",
  "impossibleDOuvrirReessaieSiLeProbleme": "Could not open “{title}”. Try again; if the problem persists, delete the document (progress and bookmarks will be lost) and import it again.",
  "impossibleDePreparerLaSauvegardeCompleteReessaie": "Could not prepare the full backup. Try again.",
  "impossibleDeRecommencerLeStockageDeL": "Could not restart: the device storage may be full. Your progress is intact.",
  "impossibleDeSupprimerLeSignetRienN": "Could not delete the bookmark. Nothing has changed.",
  "inclureDansSauvegarde": "Include {title} in the full backup",
  "installHelpAndroidAutre": "To install the app, open this address in <strong>Chrome</strong>, then menu <strong>⋮ → Install app</strong>. After that, it works even without a connection.",
  "installHelpDefault": "In Chrome on Android, tap the <strong>⋮</strong> menu, then <strong>“Install app”</strong> or <strong>“Add to Home screen”</strong>. After that, the app works even without a connection.",
  "installHelpDesktop": "In Chrome or Edge, click the <strong>“Install”</strong> icon in the address bar, or menu <strong>⋮ → Install Lecture page par page</strong>. On your phone, open this same address in Chrome (Android) or Safari (iPhone).",
  "installHelpIos": "In Safari, tap the <strong>Share</strong> button, then <strong>“Add to Home Screen”</strong>. After that, the app works even without a connection.",
  "installerApplication": "Install the app",
  "keyboardHint": "Keyboard: ← → to change page, Enter to mark as read, F for full screen, Ctrl+F to search.",
  "lArabeDeCeDocumentNEst": "This document's Arabic is not text the app can read: it seems to be made of special glyphs with no Unicode mapping, so it cannot be searched. Bookmarks and “to reread” pages remain available.",
  "lExportAEchoueReessaie": "The export failed. Try again.",
  "lImportDeLaSauvegardeAEchoue": "The backup import failed. Try again, or check the file.",
  "laBaseLocaleEstBloqueeParUn": "The local database is blocked by another tab: close the app's other tabs, then try again.",
  "laCreationDeLaSauvegardeCompleteA": "Creating the full backup failed. Try again.",
  "laRechercheCouvreToutLeDocumentSans": "Search covers the whole document, ignoring accents and case.",
  "laRestaurationAEchouePourCesDocuments": "<p>⚠️ The restore failed for these documents (storage may be full) — their current progress is intact. Free up space, then import the backup again:</p><ul>",
  "laRestaurationAEchoueTaBibliothequeEst": "The restore failed. Your library is intact.",
  "laSauvegardeNeContenaitAucunDocumentExploitable": "<p>The backup contained no usable document.</p>",
  "laSuppressionAEchoueLeDocumentEst": "Deletion failed: the document is still there.",
  "langue": "Language",
  "langueAnglais": "English",
  "langueChoix": "Language choice",
  "langueFrancais": "Français",
  "leRenommageAEchoueRienNA": "Renaming failed: nothing has changed.",
  "lectureDuSommaireDuDocument": "Reading the document's table of contents…",
  "lectureDuTexteEnCours": "Reading the text…",
  "lectureDuTexteEnCoursLesResultats": "Reading the text… results will arrive as soon as it finishes.",
  "lecturePageParPage": "Lecture page par page",
  "lectureRetour": "‹ Reading",
  "lectureTexteRecherche": "Reading the text for search",
  "legendALire": " To read (",
  "legendARelire": " To reread (",
  "legendLues": " Read (",
  "lesAnciensFormatsOfficeBinairesNeSont": "old binary Office formats are not supported: convert the file to PDF",
  "lienCopiePartageLeAQuiTu": "Link copied: share it with anyone you like!",
  "livreTermineToast": "Book finished 🎉 Every page is read. Mark a page “Mark to reread” if you want to see it again.",
  "livreTermineToutesLesPagesSontLues": "Book finished 🎉 Every page is read. Well done!",
  "lue": "✓ Read",
  "manifesteDeLaSauvegarde": "backup manifest",
  "manifesteDeSauvegardeIllisible": "unreadable backup manifest",
  "manifesteDeSauvegardeIncoherent": "inconsistent backup manifest",
  "manifesteDeSauvegardeTropGros": "backup manifest too big",
  "marquerARelire": "🔖 Mark to reread",
  "marquerCommeLue": "✓ Mark as read",
  "marquerCommeLues": "✓ Mark as read",
  "marquerPlage": "Mark a range…",
  "marquerPlageTitre": "Mark a range of pages",
  "masquerAideInstallation": "Hide the install help",
  "metaDescription": "Read your big books page by page — PDF, Word, text, Markdown, photographed pages — mark each page as read, add named bookmarks and search the document. Free, no account, offline: everything stays on your device.",
  "methodeDeCompressionZipNonPriseEn": "unsupported ZIP compression method",
  "miseEnFormeWordSimplifieePourLa": "Word formatting simplified for reading (faithful content, not a facsimile)",
  "modifierLeSignet": "📌 Edit the bookmark",
  "modifierLeSignetTitre": "Edit the bookmark",
  "moduleLectureIndisponible": "The reading module could not load. Check your connection (needed the first time), then try again.",
  "moduleMarkdownIndisponible": "The Markdown module could not load. Check your connection (needed the first time), then try again.",
  "moduleWordIndisponible": "The Word module could not load. Check your connection (needed the first time), then try again.",
  "nAPasPuEtreDecodeeComme": "“{name}” could not be decoded as an image.",
  "nEstPasDuTexte": "“{title}” is not text",
  "nEstPasUnDocumentWordDocx": "“{fileName}” is not a valid Word .docx document.",
  "nEstPasUnPdfLisibleFichier": "“{fileName}” is not a readable PDF (corrupted or incomplete file).",
  "nEstPasUnVraiDocumentWord": "“{title}” is not a real Word document",
  "nEstPasUnVraiPdf": "“{title}” is not a real PDF",
  "neContientAucunTexteALire": "“{name}” contains no text to read.",
  "nomDuSignet": "Bookmark name",
  "nouveauDansTaBibliotheque": "New in your library",
  "nouveauTitre": "New title",
  "nouvelleVersionDisponible": "✨ New version available",
  "occurrencesMeta": {
    "one": "{count} occurrence",
    "other": "{count} occurrences"
  },
  "ogDescription": "Add a big document (PDF, Word, text, Markdown, page images), read one page at a time, mark it as read and always pick up in the right place. Free, no account, offline.",
  "ogLocale": "en_US",
  "onboardingPrivacy": "🔒 <strong>No account, no server.</strong> Your documents, progress and bookmarks stay on this device, and everything works <strong>offline</strong>, on the train, the bus or the plane.",
  "onboardingStep1": "<strong>Add your document</strong> — PDF, Word, text, Markdown or photographed pages: a Tafsir, a manual, an 800-page novel…",
  "onboardingStep2": "<strong>Read one page at a time</strong>, then use “Mark as read”. Short sessions of 1, 3 or 5 pages when you have a moment.",
  "onboardingStep3": "<strong>Always pick up in the right place</strong>: the app takes you back to the first unread page, and the book map shows your progress.",
  "onboardingStep4": "<strong>Look things up in your reference documents</strong>: named bookmarks with keyword search, full-text search, “to reread” pages chained into a revision, two-finger pinch zoom on the page and an always-visible Contents button, to find a protocol or a manual in a few seconds.",
  "onboardingTitle": "A big book should not be scary 📖",
  "ouvertureDuDocument": "Opening the document…",
  "page": "Page {page}",
  "pageARelire": "page {page} · to reread",
  "pageDejaARelire": "Page {page} is already marked “to reread”.",
  "pageDemarquee": "Page {page} unmarked.",
  "pageDemarqueeArret": "Page {page} unmarked. Session and revision stopped (range changed).",
  "pageDuDocument": "Document page",
  "pageEtatAria": "Page {page}, {pageStatusLabel}",
  "pageIllisible": "<p dir=\"auto\">Unreadable page.</p>",
  "pageImageManquantePour": "missing page image for “{title}”",
  "pageLabel": "Page",
  "pageMarqueeLue": "Page {page} marked as read.",
  "pageMarqueeLueArret": "Page {page} marked as read. Session and revision stopped (range changed).",
  "pageMeta": "page {page}",
  "pageMiseARelire": "Page {page} marked “to reread”.",
  "pageNumero": "Page {start}",
  "pagePhotographiee": "Photographed page",
  "pagePrecedente": "Previous page",
  "pageSuivante": "Next page",
  "pageSur": "“{title}” — page {currentPage} of {numPages}.",
  "pageSurDe": "Page {currentPage} of {numPages} of {title}, {pageStatusLabel}",
  "pageSurTitre": "Page {currentPage} of {numPages} — {title}",
  "pageSurTitreSignet": "Page {page} of {numPages} — {title}",
  "pageSurlignageIndisponibleSurCettePage": "” — page {page} (highlighting unavailable on this page)",
  "pageTitle": "Lecture page par page — a big book, one page at a time",
  "pageZoneDefilante": "Document page, scrollable area",
  "pages": "Pages {start} – {end}",
  "pagesARelire": "🔖 Pages to reread",
  "pagesARelireBouton": "🔖 To reread ",
  "pagesARelireCount": {
    "one": "{count} page to reread.",
    "other": "{count} pages to reread."
  },
  "pagesDeLectureIllisiblesPour": "unreadable reading pages for “{title}”",
  "pagesDeLectureIncoherentesPour": "inconsistent reading pages for “{title}”",
  "pagesDeLectureTropGrossesPour": "reading pages too big for “{title}”",
  "pagesDemarquees": "Pages {start} to {end} unmarked.",
  "pagesDemarqueesArret": "Pages {start} to {end} unmarked. Session and revision stopped (range changed).",
  "pagesDeriveesAbsentesOuIncompletes": "derived pages missing or incomplete",
  "pagesMarqueesLues": "Pages {start} to {end} marked as read.",
  "pagesMarqueesLuesArret": "Pages {start} to {end} marked as read. Session and revision stopped (range changed).",
  "pagesPhotographiees": "Photographed pages",
  "partager": "↗ Share",
  "pasAssezDePlace": "Not enough space on the device for {label} ({size}). Free up space, then try again.",
  "pasAssezDePlaceDetail": "not enough space on the device for “{label}”",
  "pasAssezDePlaceSurCetAppareil": "not enough space on this device to restore these documents (about {size} needed). Free up space, then import the backup again: nothing was started.",
  "pasAssezDePlaceSurLAppareil": "Not enough space on the device for “{fileName}”. Free up space or delete a book, then try again.",
  "pasDeSommaireIntegre": "This document has no built-in table of contents.",
  "pasUneSauvegardeLecture": "This file is not a Lecture page par page backup.",
  "pasUneSauvegardeProgression": "This file is not a progress backup.",
  "petiteSession": "Short session",
  "petiteSessionArretee": " Short session stopped.",
  "petiteSessionLecture": "Short reading session",
  "petiteSessionPages": {
    "one": "Short session of {count} page. Happy reading!",
    "other": "Short session of {count} pages. Happy reading!"
  },
  "pleinEcran": "⛶ Full screen",
  "pluralDocument": {
    "one": "{count} document",
    "other": "{count} documents"
  },
  "pluralOctet": {
    "one": "{count} byte",
    "other": "{count} bytes"
  },
  "pluralPage": {
    "one": "{count} page",
    "other": "{count} pages"
  },
  "pluralRefus": {
    "one": "{count} refusal",
    "other": "{count} refusals"
  },
  "pluralSignet": {
    "one": "{count} bookmark",
    "other": "{count} bookmarks"
  },
  "plusTard": "Later",
  "poidsDuDocument": "Document size: about {size}",
  "premieresEntreesAffichees": " First 500 entries shown.",
  "premieresPagesAffichees": " First 200 pages shown.",
  "preparationDeLaSauvegarde": "Preparing the backup: {title}…",
  "preparationDeLaSauvegardeComplete": "Preparing the full backup…",
  "preparationSauvegardeComplete": "Preparing the full backup",
  "preparationSauvegardeProgres": "Preparing the backup: {entryLabel}… {ratio}%",
  "progressionDe": "Progress of {title}: {percent}%",
  "progressionIncoherente": "inconsistent progress",
  "progressionIncoherentePour": "inconsistent progress for “{title}”",
  "progressionPour": "Progress for {title}",
  "progressionRemplaceeParCelleDeLaSauvegarde": "<p>✅ Progress replaced by the backup's for:</p><ul>",
  "progressionRestaureePour": "<p>✅ Progress restored for:</p><ul>",
  "quitterPleinEcran": "✕ Exit",
  "quitterRevision": "Quit the revision",
  "rangeHint": "Useful to restore progress already made elsewhere, for example pages 1 to 18. Unmarking also removes the “to reread” marks in the range.",
  "recharger": "Reload",
  "rechercheInterrompueRelanceLaQuandTuVeux": "Search interrupted. Run it again when you want to redo it in full.",
  "rechercher": "Search",
  "rechercherBouton": "🔍 Search",
  "rechercherDansDocument": "Search this document",
  "rechercherSignets": "Search bookmarks",
  "recommencer": "Restart",
  "recommencerDocumentTitre": "Restart this document?",
  "reduire": "Zoom out",
  "refusDetail": "{pluralText}: {failures}",
  "relireCesPages": "🔖 Reread these pages",
  "relireCettePage": "🔖 Reread this page",
  "relireDepuisLeDebut": "↺ Reread from the start",
  "remplacerParSauvegarde": "Replace with the backup's",
  "renommer": "Rename",
  "renommerDocument": "Rename {title}",
  "renommerDocumentTitre": "Rename the document",
  "repertoireZipIncoherentFichierCorrompu": "inconsistent ZIP directory (corrupted file)",
  "repertoireZipIntrouvableFichierCorrompuOuIncompl": "ZIP directory not found (corrupted or incomplete file)",
  "reprendre": "Resume",
  "reprendrePage": "Resume · page {page}",
  "reprendrePageResume": "▶ Resume · page {page}",
  "restartHint": "Every page will be unmarked (read and to reread) and you will start again at page 1. Your bookmarks are kept.",
  "restauration": "Restoring: {title}…",
  "restaurationAnnulee": "<p>⏹ Restore cancelled.",
  "restaurationDeLaSauvegardeComplete": "Full backup restore",
  "restaurationEchoueeStockagePeutEtrePleinCes": "<p>⚠️ Restore failed (storage may be full); these documents are unchanged. Free up space, then try again:</p><ul>",
  "restaurationSauvegardeComplete": "Full backup restore",
  "restaurerDocument": "Restore {title}",
  "restaurerDocumentsChoisis": "Restore the chosen documents",
  "restaurerSauvegardeComplete": "Restore a full backup",
  "restoreAmbiguousLine": {
    "one": "<li><strong>{title}</strong> ({count} page)</li>",
    "other": "<li><strong>{title}</strong> ({count} pages)</li>"
  },
  "restoreDejaBibliotheque": {
    "one": "Already in your library: {count} page read here, {bookmarksText}",
    "other": "Already in your library: {count} pages read here, {bookmarksText}"
  },
  "restoreDocLine": {
    "one": "<li><strong>{title}</strong> — {count} page marked, {bookmarksText}</li>",
    "other": "<li><strong>{title}</strong> — {count} pages marked, {bookmarksText}</li>"
  },
  "restoreIntroSuite": ". Tick the documents to restore. For a document already in your library, your current progress is kept by default: nothing is overwritten without your choice.",
  "restoreProgressLine": {
    "one": "<li><strong>{title}</strong> — {count} page marked",
    "other": "<li><strong>{title}</strong> — {count} pages marked"
  },
  "restoreProgressSignets": {
    "one": ", {count} bookmark",
    "other": ", {count} bookmarks"
  },
  "retourBibliotheque": "Back to the library",
  "retrouverDocument": "Find in the document",
  "revision": " · Revision {index}/{total}",
  "revisionArretee": " Revision stopped.",
  "revisionArreteeToutesLesPagesSontLues": "Revision stopped. Every page is read. Well done!",
  "revisionArreteeTuReprendsTaLectureNormale": "Revision stopped. You resume your normal reading at page {page}.",
  "revisionPageSurPageDuDocument": "🔖 Revision: page {index} of {total} (page {page} of the document)",
  "revisionPagesARelire": {
    "one": "Revision: {count} page to reread, one after another. Mark each page as read to move to the next.",
    "other": "Revision: {count} pages to reread, one after another. Mark each page as read to move to the next."
  },
  "revisionPagesRelues": {
    "one": "{count} page reread of {total}. ",
    "other": "{count} pages reread of {total}. "
  },
  "revisionResteARelire": {
    "one": "There is still {count} “to reread” page in this document. ",
    "other": "There are still {count} “to reread” pages in this document. "
  },
  "revisionTerminee": "Revision finished 🎉",
  "sauvegarde": "Backup",
  "sauvegardeAncienneSansEmpreinteEtPlusieursLivres": "<p>❓ Old backup with no fingerprint, and several books share the same title and page count: there is no way to know which one to restore without risking a mistake. Temporarily rename the other copies, then import the backup again:</p><ul>",
  "sauvegardeComplete": "Full backup",
  "sauvegardeCompleteDe": "Full backup of {pluralText}",
  "sauvegardeCompleteExporteeGardeLaEnLieu": "Full backup exported ({size}). Keep it somewhere safe!",
  "sauvegardeCompleteInvalide": "Invalid full backup: {message}.",
  "sauvegardeCompletePartielleExporteeGardeLaEn": "Partial full backup exported ({size}). Keep it somewhere safe!",
  "sauvegardeCompleteSansDocumentExploitable": "full backup with no usable document",
  "sauvegardeExporteeAttentionSansEmpreinteLaRestau": "Backup exported. Careful: {pluralText} with no fingerprint; restoring will match by title.",
  "sauvegardeExporteeGardeLaPrecieusement": "Backup exported. Keep it safe!",
  "sauvegardeJsonIllisible": "This file is not a valid backup (unreadable JSON).",
  "sauvegardeProtegeeParMotDePasseNon": "password-protected backup not supported",
  "sauvegardeTropGrosseUneFoisDecompresseeMaximum": "backup too big once decompressed (maximum 1 GB)",
  "sauvegardeVersionPlusRecente": "This backup comes from a newer version of the app. Update the app, then try again.",
  "sauvegardeZip64TropGrosseNonPriseEn": "ZIP64 backup too big, not supported",
  "searchAriaOccurrences": {
    "one": "{baseLabel}, search “{query}”, {count} highlighted occurrence",
    "other": "{baseLabel}, search “{query}”, {count} highlighted occurrences"
  },
  "searchBannerBefore": "🔍 “",
  "searchBannerOccurrences": {
    "one": "” — {count} occurrence on this page",
    "other": "” — {count} occurrences on this page"
  },
  "searchFailedPages": {
    "one": " Careful: {count} unreadable page could not be searched.",
    "other": " Careful: {count} unreadable pages could not be searched."
  },
  "searchHint": "100% local search, ignoring accents and case. For a PDF, the extracted text stays in memory; for other formats, the converted pages stay stored on this device. Nothing is sent.",
  "searchInterrupted": {
    "one": "Search interrupted after {count} page of {total}: partial results for “{query}”. Run the search again to redo it in full.",
    "other": "Search interrupted after {count} pages of {total}: partial results for “{query}”. Run the search again to redo it in full."
  },
  "searchOccurrences": {
    "one": "{count} occurrence",
    "other": "{count} occurrences"
  },
  "searchOccurrencesSurPages": {
    "one": " on {count} page for “{query}”.",
    "other": " on {count} pages for “{query}”."
  },
  "searchPlaceholder": "A word or a phrase…",
  "searchProgressPages": {
    "one": "Reading the text for search: {count} page of {total}…",
    "other": "Reading the text for search: {count} pages of {total}…"
  },
  "session": "Session: {done}/{target}",
  "sessionArreteeTaProgressionEstGardee": "Session stopped. Your progress is kept.",
  "sessionChip1": "1 page",
  "sessionChip3": "3 pages",
  "sessionChip5": "5 pages",
  "sessionDePages": {
    "one": "session of {count} page. Happy reading!",
    "other": "session of {count} pages. Happy reading!"
  },
  "sessionPagesLues": {
    "one": "{count} page read. ",
    "other": "{count} pages read. "
  },
  "sessionPagesLuesTermine": {
    "one": "{count} page read, and the book is finished. Well done!",
    "other": "{count} pages read, and the book is finished. Well done!"
  },
  "sessionRelecturePages": {
    "one": "Rereading session: {count} “to reread” page. Happy rereading!",
    "other": "Rereading session: {count} “to reread” pages. Happy rereading!"
  },
  "sessionRestePages": {
    "one": "Only {count} page left: ",
    "other": "Only {count} pages left: "
  },
  "sessionTerminee": "Session finished 🎉",
  "signet": ", bookmark {bookmarkName}",
  "signetDeLaPageSupprime": "Bookmark on page {page} deleted.",
  "signetEnregistreALaPage": "📌 Bookmark “{name}” saved on page {page}.",
  "signetTitre": "Bookmark",
  "signets": "📌 Bookmarks",
  "signetsBouton": "Bookmarks ",
  "signetsCarte": "📌 Bookmarks (",
  "signetsCorrespondent": {
    "one": "{count} bookmark of {total} matches “{query}”.",
    "other": "{count} bookmarks of {total} match “{query}”."
  },
  "signetsDansDocument": {
    "one": "{count} bookmark in this document.",
    "other": "{count} bookmarks in this document."
  },
  "sommaireBouton": "☰ Contents",
  "sommaireDuDocument": "☰ Document contents",
  "storageNoteDefault": "Documents, progress and bookmarks are saved automatically on this device.",
  "storageUsageNote": "Everything stays on this device. The browser counts this size within its own data, which is why the app does not appear separately in the Android list.",
  "supprimer": "Delete",
  "supprimerCeSignet": "Delete this bookmark",
  "supprimerDocument": "Delete {title}",
  "supprimerDocumentTitre": "Delete this document?",
  "taBibliothequeEstVideRienASauvegarder": "Your library is empty: nothing to back up yet.",
  "taProgressionEstProtegeeParTaDerniere": "✓ Your progress is protected by your last full backup of all your documents.",
  "tagline": "A big book, one page at a time.",
  "tailleDecompresseeIncoherentePourZipBombPossible": "inconsistent decompressed size for {name} (possible zip bomb)",
  "tailleIncoherentePour": "inconsistent size for {name}",
  "termineBadge": "✓ Finished",
  "tesDocumentsTaProgressionEtTesSignets": "Your documents, progress and bookmarks are kept safely on this device.",
  "texteDeLaPage": "Page text",
  "themeAffichage": "Display theme",
  "themeClair": "☀ Light",
  "themeNameClair": " Light",
  "themeNameNuit": " Night",
  "themeNameSepia": " Sepia",
  "themeNuit": "🌙 Night",
  "themeSepia": "📜 Sepia",
  "titreVideLeDocumentNAPas": "Empty title: the document was not renamed.",
  "toutesLesPagesSontLues": "Every page is read",
  "transactionIndexeddbAnnulee": "IndexedDB transaction cancelled",
  "transactionIndexeddbEchouee": "IndexedDB transaction failed",
  "tropDImagesEnUneFoisMaximum": "Too many images at once (maximum 1,000 images, one per page).",
  "tropDeFichiersDansLaSauvegardeMaximum": "too many files in the backup (maximum {ZIP_MAX_ENTRIES})",
  "tuReprendrasALaPageReposeToi": "You will pick up at page {page}. Rest well; the book is waiting for you.",
  "tuReprendrasTaLectureNormaleALa": "You will resume your normal reading at page {page}.",
  "twitterDescription": "A big book, one page at a time. Mark, resume, move forward — offline and with no account.",
  "unFichierDeLaSauvegardeEstTrop": "a file in the backup is too big",
  "unGrosLivreUnePageALa": "A big book, one page at a time: PDF, Word, text, Markdown or photographed pages — mark your pages as read and always pick up in the right place. Free, no account, offline.",
  "unProblemeEstSurvenuAuDemarrage": "A problem occurred while starting.",
  "unProblemeEstSurvenuReessaieTaProgression": "A problem occurred. Try again; your progress is intact.",
  "uneImageDeEstCorrompueOuD": "an image in “{title}” is corrupted or in another format",
  "unitGo": "GB",
  "unitKo": "KB",
  "unitMo": "MB",
  "unitTo": "TB",
  "unsupportedCsv": "this CSV file is not supported: convert it to .txt text or PDF",
  "unsupportedDoc": "this old Word .doc file is not supported: convert it to .docx or PDF",
  "unsupportedDocm": "this macro-enabled Word document is not accepted: save a .docx copy without macros, or a PDF",
  "unsupportedEpub": "this EPUB book is not supported yet: PDF remains the recommended format for a book",
  "unsupportedHeic": "this HEIC photo is not supported: convert it to JPG",
  "unsupportedHeif": "this HEIF photo is not supported: convert it to JPG",
  "unsupportedHtm": "this HTML file is not supported: save the page as PDF",
  "unsupportedHtml": "this HTML file is not supported: save the page as PDF",
  "unsupportedOdt": "this OpenDocument document is not supported yet: export it as PDF or .docx",
  "unsupportedPpt": "this old .ppt presentation is not supported: convert it to PDF",
  "unsupportedPptx": "this PowerPoint presentation is not supported: export it as PDF",
  "unsupportedRtf": "this RTF file is not supported yet: convert it to PDF or text",
  "unsupportedXls": "this Excel spreadsheet is not supported: export it as PDF to read it page by page",
  "unsupportedXlsm": "this macro-enabled Excel spreadsheet is not accepted: export it as PDF",
  "unsupportedXlsx": "this Excel spreadsheet is not supported: export it as PDF to read it page by page",
  "verificationDeLaSauvegarde": "Checking the backup: {title}…",
  "voirCarte": "See the book map",
  "voirMesSignets": "📌 See my bookmarks",
  "zoomInitial": "100%",
  "zoomPercent": "{percent}%"
};

const LOCALES = {
  fr: { tag: 'fr-FR', dict: FR },
  en: { tag: 'en-US', dict: EN },
};
/* Langue (v1.7.0) : choix manuel prioritaire, mémorisé en
   lppp-lang. Au tout premier lancement seulement, la langue du
   navigateur décide (en… → anglais, sinon français). Un lecteur
   existant (trace d'usage antérieure sans choix de langue)
   reste en français : pas de bascule surprise à la mise à jour.
   Le script inline de index.html pose lang/dir avant le premier
   rendu avec la même règle. Zéro suivi : rien n'est envoyé. */
function initialLocale() {
  try {
    const stored = localStorage.getItem('lppp-lang');
    if (stored === 'fr' || stored === 'en') return stored;
    const priorUse = ['lppp-theme', 'lppp-install-help-dismissed',
      'lppp-last-backup-at', 'lppp-last-complete-backup-at']
      .some((key) => localStorage.getItem(key) !== null);
    if (priorUse) return 'fr';
  } catch (e) { /* stockage indisponible : détection seule */ }
  const nav = (navigator.language || '').toLowerCase();
  return nav.startsWith('en') ? 'en' : 'fr';
}
let currentLocale = initialLocale();
let LOCALE_TAG = LOCALES[currentLocale].tag;

function t(key, vars = {}) {
  let entry = LOCALES[currentLocale].dict[key];
  if (entry === undefined) entry = FR[key];
  if (entry === undefined) return key;
  if (typeof entry === 'object') {
    const category = new Intl.PluralRules(LOCALE_TAG).select(vars.count ?? 0);
    entry = entry[category] ?? entry.other ?? key;
  }
  return entry.replace(/\{(\w+)\}/g,
    (match, name) => (name in vars ? String(vars[name]) : match));
}

function applyI18n(root = document) {
  document.documentElement.lang = currentLocale;
  document.documentElement.dir = 'ltr';
  const privacyLink = document.getElementById('privacy-link');
  if (privacyLink) {
    privacyLink.href = currentLocale === 'en' ? 'privacy-en.html' : 'privacy.html';
  }
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  root.querySelectorAll('[data-i18n-html]').forEach((el) => {
    el.innerHTML = t(el.dataset.i18nHtml);
  });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nAria));
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.setAttribute('placeholder', t(el.dataset.i18nPlaceholder));
  });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    el.setAttribute('title', t(el.dataset.i18nTitle));
  });
  root.querySelectorAll('[data-i18n-content]').forEach((el) => {
    el.setAttribute('content', t(el.dataset.i18nContent));
  });
}


/* ============================================================
   IndexedDB
   - documents  : { id, title, fileName, size, numPages, blob,
                    addedAt, lastPage, lastOpenedAt, sha256?,
                    format?, paginationVersion?, outline? }
                    (format absent = 'pdf', documents d'avant v1.4)
   - derivedPages : { docId, page, html, text, assetId? }
                    pages figées à l'import (TXT/MD/DOCX/images)
   - derivedAssets : { docId, assetId, blob, mime, name? }
                    images de pages et images extraites d'un DOCX
   - pageStates : { docId, page, state: 'read' | 'reread' }
                  (absence d'enregistrement = page à lire)
   - bookmarks  : { docId, page, name } (un signet par page et livre)
   - docMeta    : { docId, title?, lastPage, lastOpenedAt, sha256? }
                  métadonnées légères, séparées du document
                  (v1.4.6, titre en v1.4.8) : les mettre à jour
                  ne réécrit jamais le Blob du livre.
                  Absent = repli sur les champs du document.
   ============================================================ */

const DB_NAME = 'lecture-page-par-page';
const DB_VERSION = 4; // v4 : docMeta séparé (v1.4.6) ; v3 : pages/assets dérivés ; données préservées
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
        if (!db.objectStoreNames.contains('bookmarks')) {
          const store = db.createObjectStore('bookmarks', { keyPath: ['docId', 'page'] });
          store.createIndex('byDoc', 'docId', { unique: false });
        }
        if (!db.objectStoreNames.contains('derivedPages')) {
          const store = db.createObjectStore('derivedPages', { keyPath: ['docId', 'page'] });
          store.createIndex('byDoc', 'docId', { unique: false });
        }
        if (!db.objectStoreNames.contains('derivedAssets')) {
          const store = db.createObjectStore('derivedAssets', { keyPath: ['docId', 'assetId'] });
          store.createIndex('byDoc', 'docId', { unique: false });
        }
        if (!db.objectStoreNames.contains('docMeta')) {
          db.createObjectStore('docMeta', { keyPath: 'docId' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => { db.close(); dbPromise = null; };
        resolve(db);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error(
        t('laBaseLocaleEstBloqueeParUn')));
    }).catch((err) => { dbPromise = null; throw err; });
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
const dbGetStates = (docId) =>
  idb('pageStates', 'readonly', (s) => s.index('byDoc').getAll(docId));
const dbGetAllStates = () => idb('pageStates', 'readonly', (s) => s.getAll());
const dbPutState = (docId, page, state) =>
  idb('pageStates', 'readwrite', (s) => s.put({ docId, page, state }));
const dbDeleteState = (docId, page) =>
  idb('pageStates', 'readwrite', (s) => s.delete([docId, page]));
const dbGetBookmarks = (docId) =>
  idb('bookmarks', 'readonly', (s) => s.index('byDoc').getAll(docId));
const dbGetAllBookmarks = () => idb('bookmarks', 'readonly', (s) => s.getAll());
const dbPutBookmark = (docId, page, name) =>
  idb('bookmarks', 'readwrite', (s) => s.put({ docId, page, name }));
const dbDeleteBookmark = (docId, page) =>
  idb('bookmarks', 'readwrite', (s) => s.delete([docId, page]));
const dbGetDerivedPages = (docId) =>
  idb('derivedPages', 'readonly', (s) => s.index('byDoc').getAll(docId));
const dbGetDerivedAsset = (docId, assetId) =>
  idb('derivedAssets', 'readonly', (s) => s.get([docId, assetId]));
const dbGetDerivedAssets = (docId) =>
  idb('derivedAssets', 'readonly', (s) => s.index('byDoc').getAll(docId));
const dbGetAllDocMeta = () => idb('docMeta', 'readonly', (s) => s.getAll());
const dbGetDocMeta = (docId) => idb('docMeta', 'readonly', (s) => s.get(docId));
// Métadonnées légères (dernière page, dernière ouverture) : écrites
// dans docMeta, JAMAIS en réécrivant l'enregistrement document.
// Réécrire le document recopierait son Blob (des dizaines de Mo)
// dans IndexedDB à chaque page lue, et le navigateur conserverait
// l'ancienne copie jusqu'à compaction : l'espace estimé doublait
// pendant la lecture (constaté en v1.4.5 : 55 → 93 Mo).
function dbPutDocMeta(docId, patch) {
  return idbTx(['docMeta'], 'readwrite', (tx) => {
    const store = tx.objectStore('docMeta');
    const req = store.get(docId);
    req.onsuccess = () => {
      store.put({ ...(req.result || { docId }), ...patch, docId });
    };
  });
}
// Renommage léger (v1.4.8) : le titre vit dans docMeta. La
// transaction vérifie l'existence du document puis n'écrit que
// docMeta ; l'enregistrement contenant le Blob n'est jamais réécrit
// (sinon le navigateur conserverait une copie temporaire du livre).
function dbRenameDocument(docId, title) {
  return idbTx(['documents', 'docMeta'], 'readwrite', (tx) => {
    const docReq = tx.objectStore('documents').get(docId);
    docReq.onsuccess = () => {
      try {
        if (!docReq.result) throw new Error(t('documentIntrouvable'));
        const metaStore = tx.objectStore('docMeta');
        const metaReq = metaStore.get(docId);
        metaReq.onsuccess = () => {
          metaStore.put({ ...(metaReq.result || { docId }), docId, title });
        };
      } catch (err) {
        tx.__lpppError = err;
        try { tx.abort(); } catch { /* déjà terminée */ }
      }
    };
  });
}
// Applique les métadonnées docMeta par-dessus les champs historiques
// du document (documents d'avant v1.4.6 sans docMeta : inchangés).
function mergeDocMeta(docs, metas) {
  const byId = new Map((metas || []).map((m) => [m.docId, m]));
  for (const doc of docs) {
    const meta = byId.get(doc.id);
    if (!meta) continue;
    if (Number.isInteger(meta.lastPage)) doc.lastPage = meta.lastPage;
    if (Number.isFinite(meta.lastOpenedAt)) doc.lastOpenedAt = meta.lastOpenedAt;
    if (typeof meta.sha256 === 'string') doc.sha256 = meta.sha256;
    if (typeof meta.title === 'string' && meta.title.trim()) doc.title = meta.title;
  }
  return docs;
}

// Import atomique d'un livre converti : document, pages dérivées et
// assets dans UNE transaction. Échec = rien n'est ajouté.
async function dbPutDocumentBundle(doc, pages = [], assets = []) {
  await idbTx(['documents', 'derivedPages', 'derivedAssets'], 'readwrite', (tx) => {
    tx.objectStore('documents').put(doc);
    const pagesStore = tx.objectStore('derivedPages');
    for (const page of pages) pagesStore.put({ docId: doc.id, ...page });
    const assetsStore = tx.objectStore('derivedAssets');
    for (const asset of assets) assetsStore.put({ docId: doc.id, ...asset });
  });
}

// Transaction multi-magasins : tout réussit ou tout est annulé
// (rollback IndexedDB), jamais d'état intermédiaire.
function idbTx(storeNames, mode, run) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, mode);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.__lpppError || tx.error
      || new Error(t('transactionIndexeddbEchouee')));
    tx.onabort = () => reject(tx.__lpppError || tx.error
      || new Error(t('transactionIndexeddbAnnulee')));
    try {
      run(tx);
    } catch (err) {
      tx.__lpppError = err;
      try { tx.abort(); } catch { /* déjà terminée */ }
      reject(err);
    }
  }));
}

// Remplace atomiquement la progression d'un livre (restauration de
// sauvegarde) : suppression des anciens états, écriture des nouveaux
// et dernière page dans UNE transaction. En cas d'échec, l'ancienne
// progression reste intacte.
async function dbReplaceDocProgress(doc, validStates, validBookmarks = null) {
  // validBookmarks === null : ancienne sauvegarde sans signets,
  // on préserve les signets actuels. Sinon remplacement atomique.
  const stores = validBookmarks === null
    ? ['docMeta', 'pageStates']
    : ['docMeta', 'pageStates', 'bookmarks'];
  await idbTx(stores, 'readwrite', (tx) => {
    const statesStore = tx.objectStore('pageStates');
    const req = statesStore.index('byDoc').getAllKeys(doc.id);
    req.onsuccess = () => {
      try {
        for (const key of req.result) statesStore.delete(key);
        for (const st of validStates) {
          statesStore.put({ docId: doc.id, page: st.page, state: st.state });
        }
        // Dernière page restaurée dans docMeta : ne pas réécrire le
        // document (et son Blob) pour une métadonnée.
        const metaStore = tx.objectStore('docMeta');
        const metaReq = metaStore.get(doc.id);
        metaReq.onsuccess = () => {
          metaStore.put({
            ...(metaReq.result || { docId: doc.id }),
            docId: doc.id,
            lastPage: doc.lastPage || 1,
          });
        };
      } catch (err) {
        tx.__lpppError = err;
        try { tx.abort(); } catch { /* déjà terminée */ }
      }
    };
    if (validBookmarks !== null) {
      const bookmarksStore = tx.objectStore('bookmarks');
      const bReq = bookmarksStore.index('byDoc').getAllKeys(doc.id);
      bReq.onsuccess = () => {
        try {
          for (const key of bReq.result) bookmarksStore.delete(key);
          for (const bm of validBookmarks) {
            bookmarksStore.put({ docId: doc.id, page: bm.page, name: bm.name });
          }
        } catch (err) {
          tx.__lpppError = err;
          try { tx.abort(); } catch { /* déjà terminée */ }
        }
      };
    }
  });
}

// Suppression atomique d'un livre : document, progression, signets,
// pages dérivées et assets.
async function dbDeleteDocument(docId) {
  await idbTx(
    ['documents', 'pageStates', 'bookmarks', 'derivedPages', 'derivedAssets', 'docMeta'],
    'readwrite', (tx) => {
    tx.objectStore('documents').delete(docId);
    tx.objectStore('docMeta').delete(docId);
    for (const storeName of ['pageStates', 'bookmarks', 'derivedPages', 'derivedAssets']) {
      const store = tx.objectStore(storeName);
      const req = store.index('byDoc').getAllKeys(docId);
      req.onsuccess = () => {
        try {
          for (const key of req.result) store.delete(key);
        } catch (err) {
          tx.__lpppError = err;
          try { tx.abort(); } catch { /* déjà terminée */ }
        }
      };
    }
  });
}

// Recommencer un document : effacer tous les états de pages
// (lues ET à relire) et remettre la reprise à la page 1, dans UNE
// transaction. Les signets sont conservés. Échec = rien ne change.
async function dbResetProgress(docId) {
  await idbTx(['documents', 'pageStates', 'docMeta'], 'readwrite', (tx) => {
    const docsStore = tx.objectStore('documents');
    const getReq = docsStore.get(docId);
    getReq.onsuccess = () => {
      try {
        if (!getReq.result) throw new Error(t('documentIntrouvable'));
        const metaStore = tx.objectStore('docMeta');
        const metaReq = metaStore.get(docId);
        metaReq.onsuccess = () => {
          metaStore.put({
            ...(metaReq.result || { docId }), docId, lastPage: 1,
          });
        };
      } catch (err) {
        tx.__lpppError = err;
        try { tx.abort(); } catch { /* déjà terminée */ }
      }
    };
    const statesStore = tx.objectStore('pageStates');
    const keysReq = statesStore.index('byDoc').getAllKeys(docId);
    keysReq.onsuccess = () => {
      try {
        for (const key of keysReq.result) statesStore.delete(key);
      } catch (err) {
        tx.__lpppError = err;
        try { tx.abort(); } catch { /* déjà terminée */ }
      }
    };
  });
}

async function dbPutStatesRange(docId, from, to, state) {
  // state === null : démarquer la plage. Une seule transaction :
  // la plage entière est appliquée ou rien ne l'est.
  await idbTx(['pageStates'], 'readwrite', (tx) => {
    const store = tx.objectStore('pageStates');
    for (let page = from; page <= to; page += 1) {
      if (state) store.put({ docId, page, state });
      else store.delete([docId, page]);
    }
  });
}

/* ============================================================
   État de l'application
   ============================================================ */

const $ = (id) => document.getElementById(id);

const app = {
  doc: null,            // métadonnées du document ouvert
  pdf: null,            // PDFDocumentProxy PDF.js (format pdf)
  derivedPages: [],     // pages figées (TXT/MD/DOCX/images)
  assetUrls: new Map(),
  assetUrlPromises: new Map(),
  openToken: 0,
  orphansCleaned: false, // assetId -> object URL (session du livre)
  imageUrl: null,       // object URL de l'image de page affichée
  states: new Map(),    // page -> 'read' | 'reread'
  bookmarks: new Map(), // page -> nom du signet
  outline: [],          // sommaire PDF aplati [{title,page,depth}]
  searchIndex: null,    // index texte en mémoire seulement
  highlight: null,      // surlignage recherche {docId,page,query,count,scrollPending}
  currentPage: 1,
  zoomValue: 1,         // zoom continu (boutons = paliers, pincement = libre)
  session: null,
  revision: null,       // { docId, queue, index, total, done } ou null        // { target, done, requested } ou null
  marking: false,       // anti double-appui sur « Marquer comme lue »
  renderTask: null,
  renderToken: 0,
  deferredInstall: null,
  fsHideTimer: null,
  storageSizes: null,   // cache mémoire des tailles par document
  storageSizesKey: '',
  documentsBytes: null, // dernier total documents calculé
  storageToken: 0,
};

/* SOURCE UNIQUE DE VÉRITÉ pour la version affichée.
   Procédure de release — mettre à jour ENSEMBLE, puis lancer
   tests/version-coherence.mjs qui vérifie la cohérence :
   1. app.js      : APP_VERSION ci-dessous + commentaire d'en-tête
   2. index.html  : <span id="app-version">
   3. privacy.html: pied de page
   4. sw.js       : CACHE_VERSION (incrémenter) + commentaire
   5. README.md   : section de la nouvelle version
   6. manifest.webmanifest : champ "version" s'il est présent */
const APP_VERSION = 'v1.7.0';
const MAX_PDF_BYTES = 300 * 1024 * 1024; // au-delà, le navigateur risque de refuser le stockage
const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
const ZOOM_MIN = ZOOM_STEPS[0];
const ZOOM_MAX = ZOOM_STEPS[ZOOM_STEPS.length - 1];
const zoom = () => app.zoomValue;
const clampZoom = (value) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, value));

/* Thème Clair / Sépia / Nuit (v1.3.0) : préférence locale
   uniquement (localStorage), aucun envoi. Le thème initial est
   posé par le script inline de index.html avant le premier rendu. */
const THEME_COLORS = { light: '#075e54', sepia: '#75601f', night: '#0d1f1c' };
function applyTheme(theme, { persist = true } = {}) {
  if (!THEME_COLORS[theme]) theme = 'light';
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
    const active = btn.dataset.themeChoice === theme;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_COLORS[theme]);
  if (persist) {
    try { localStorage.setItem('lppp-theme', theme); } catch (e) { /* stockage indisponible */ }
  }
}
function initTheme() {
  applyTheme(document.documentElement.dataset.theme || 'light', { persist: false });
  document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
    btn.addEventListener('click', () => applyTheme(btn.dataset.themeChoice));
  });
}

/* Bascule de langue (v1.7.0) : re-rend toutes les vues sans
   toucher aux données — document ouvert, page courante,
   progression, signets, session et révision sont conservés. */
function installHelpKey() {
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isChromeAndroid = isAndroid && /Chrome\//.test(ua) && !/EdgA|SamsungBrowser/.test(ua);
  if (isIos) return 'installHelpIos';
  if (isAndroid && !isChromeAndroid) return 'installHelpAndroidAutre';
  if (!isAndroid) return 'installHelpDesktop';
  return 'installHelpDefault';
}
function applyLanguage(lang, { persist = true, refresh = true } = {}) {
  if (!LOCALES[lang]) lang = 'fr';
  currentLocale = lang;
  LOCALE_TAG = LOCALES[lang].tag;
  document.documentElement.dataset.lang = lang;
  applyI18n();
  document.querySelectorAll('[data-lang-choice]').forEach((btn) => {
    const active = btn.dataset.langChoice === lang;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  const helpText = $('install-help-text');
  if (helpText) helpText.innerHTML = t(installHelpKey());
  if (app.storagePersisted) {
    $('storage-note').textContent = t('tesDocumentsTaProgressionEtTesSignets');
  }
  if (persist) {
    try { localStorage.setItem('lppp-lang', lang); } catch (e) { /* stockage indisponible */ }
  }
  if (!refresh) return;
  if (app.doc) {
    $('goto-total').textContent = t('gotoSurTotal', { total: app.doc.numPages });
    updateReaderUi();
    updateSessionUi();
    updateRevisionUi();
    if (app.highlight) updateSearchBanner(app.highlight.count || 0);
    if (!$('view-map').hidden) renderMap();
  }
  renderLibrary().catch(() => {});
}
function initLanguage() {
  applyLanguage(currentLocale, { persist: false, refresh: false });
  document.querySelectorAll('[data-lang-choice]').forEach((btn) => {
    btn.addEventListener('click', () => applyLanguage(btn.dataset.langChoice));
  });
}

function toast(message, ms = 3200) {
  const el = $('toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { el.hidden = true; }, ms);
}

function formatMo(bytes) {
  const mo = bytes / 1048576;
  const text = new Intl.NumberFormat(LOCALE_TAG, {
    minimumFractionDigits: 0,
    maximumFractionDigits: mo >= 10 ? 0 : 1,
    useGrouping: false,
  }).format(mo);
  return `${text} ${t('unitMo')}`;
}

// Ordre de grandeur lisible, décimale française : octets, Ko, Mo, Go.
// Une décimale sous 10, entier au-delà : pas de fausse précision.
function formatBytes(bytes) {
  const value = Math.max(0, Number(bytes) || 0);
  if (value < 1024) return plural(Math.round(value), 'octet');
  const units = ['unitKo', 'unitMo', 'unitGo', 'unitTo'];
  let size = value / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  const text = new Intl.NumberFormat(LOCALE_TAG, {
    minimumFractionDigits: 0,
    maximumFractionDigits: size >= 10 ? 0 : 1,
    useGrouping: false,
  }).format(size);
  return `${text} ${t(units[unit])}`;
}
// « 1 page » / « 3 pages » : la forme vient du dictionnaire
// (catégories Intl.PluralRules, prêtes pour l'anglais et l'arabe).
const plural = (n, word) => t('plural' + word[0].toUpperCase() + word.slice(1),
  { count: n });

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

function showView(name, { focus = true } = {}) {
  for (const view of ['library', 'reader', 'map']) {
    $(`view-${view}`).hidden = view !== name;
  }
  window.scrollTo(0, 0);
  if (focus) {
    const heading = { library: 'library-title', reader: 'reader-title', map: 'map-title' }[name];
    const el = heading && $(heading);
    if (el) el.focus({ preventScroll: true });
  }
}

/* ============================================================
   Formats v1.4.0 : images, TXT, Markdown, Word .docx
   Conversion 100 % locale à l'import vers des pages stables
   (~450 mots, figées) : le lecteur, la carte, les signets et la
   recherche restent les mêmes que pour le PDF. Les bibliothèques
   (marked, DOMPurify, mammoth) sont vendorées et chargées
   paresseusement, seulement à l'import du format concerné.
   ============================================================ */

const PAGINATION_VERSION = 1;
const FORMAT_KEYS = {
  pdf: 'formatPdf', images: 'formatImages', txt: 'formatTxt',
  md: 'formatMd', docx: 'formatDocx',
};
const formatLabel = (format) => t(FORMAT_KEYS[format] || 'formatDocument');
const docFormat = (doc) => (doc && doc.format) || 'pdf';
const MAX_TEXT_BYTES = 20 * 1024 * 1024;
const MAX_DOCX_BYTES = 50 * 1024 * 1024;
const MAX_IMAGE_BYTES = 30 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 40 * 1000 * 1000;
const MAX_DERIVED_PAGES = 5000;
const MAX_DERIVED_CHARS = 12 * 1000 * 1000;

const newDocId = () => (crypto.randomUUID
  ? crypto.randomUUID() : `doc-${Date.now()}-${Math.random()}`);
const titleFromFileName = (name) => String(name || '')
  .replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ')
  .trim() || t('document');
const fileExtension = (name) => {
  const match = String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
  return match ? match[1] : '';
};

async function fileSignature(file) {
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const starts = (...vals) => vals.every((v, i) => bytes[i] === v);
  const ascii = (from, len) => String.fromCharCode(...bytes.slice(from, from + len));
  if (starts(0x25, 0x50, 0x44, 0x46)) return 'pdf'; // %PDF
  if (starts(0xFF, 0xD8, 0xFF)) return 'jpeg';
  if (starts(0x89, 0x50, 0x4E, 0x47)) return 'png';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'webp';
  if (ascii(0, 4) === 'GIF8') return 'gif';
  if (ascii(0, 2) === 'BM') return 'bmp';
  if (starts(0x50, 0x4B, 0x03, 0x04) || starts(0x50, 0x4B, 0x05, 0x06)) return 'zip';
  if (starts(0xD0, 0xCF, 0x11, 0xE0)) return 'ole'; // .doc/.xls anciens
  return 'unknown';
}

const IMAGE_EXTENSIONS = {
  jpg: 'jpeg', jpeg: 'jpeg', png: 'png', webp: 'webp', gif: 'gif', bmp: 'bmp',
};
const UNSUPPORTED_HINTS = {
  doc: 'unsupportedDoc',
  docm: 'unsupportedDocm',
  xls: 'unsupportedXls',
  xlsx: 'unsupportedXlsx',
  xlsm: 'unsupportedXlsm',
  ppt: 'unsupportedPpt',
  pptx: 'unsupportedPptx',
  epub: 'unsupportedEpub',
  odt: 'unsupportedOdt',
  rtf: 'unsupportedRtf',
  html: 'unsupportedHtml',
  htm: 'unsupportedHtm',
  heic: 'unsupportedHeic',
  heif: 'unsupportedHeif',
  csv: 'unsupportedCsv',
};

// Classe un fichier : format reconnu, ou raison claire du refus.
// Extension d'abord (le type MIME est peu fiable sur Android),
// signature ensuite quand le format en possède une.
async function classifyFile(file) {
  const ext = fileExtension(file.name);
  if (UNSUPPORTED_HINTS[ext]) return { error: t(UNSUPPORTED_HINTS[ext]) };
  const signature = await fileSignature(file).catch(() => 'unknown');
  if (ext === 'pdf' || signature === 'pdf') {
    if (signature !== 'pdf') {
      return { error: t('ceFichierPorteLExtensionPdfMais') };
    }
    return { format: 'pdf' };
  }
  if (IMAGE_EXTENSIONS[ext]) {
    if (signature !== IMAGE_EXTENSIONS[ext]) {
      return { error: t('cetteImageSembleCorrompueOuSonExtension') };
    }
    return { format: 'images' };
  }
  if (ext === 'docx') {
    if (signature !== 'zip') {
      return { error: t('ceFichierDocxEstIllisibleVerifieQu') };
    }
    return { format: 'docx' };
  }
  if (ext === 'txt' || ext === 'md' || ext === 'markdown') {
    if (['pdf', 'zip', 'ole', 'jpeg', 'png', 'webp', 'gif', 'bmp'].includes(signature)) {
      return { error: t('ceFichierNEstPasDuTexte') };
    }
    return { format: ext === 'txt' ? 'txt' : 'md' };
  }
  if (!ext && Object.values(IMAGE_EXTENSIONS).includes(signature)) {
    return { format: 'images' };
  }
  if (!ext && signature === 'zip') return { format: 'docx' };
  if (signature === 'ole') {
    return { error: t('lesAnciensFormatsOfficeBinairesNeSont') };
  }
  return {
    error: t('formatNonPrisEnChargeAcceptesPdf'),
  };
}

/* ---------- Chargement paresseux des bibliothèques ---------- */

const lazyLibs = {};
function lazyOnce(key, loader, errorKey) {
  if (!lazyLibs[key]) {
    lazyLibs[key] = loader().catch((err) => {
      delete lazyLibs[key]; // un échec (hors ligne) ne condamne pas la session
      throw new Error(t(errorKey));
    });
  }
  return lazyLibs[key];
}
function loadDomPurify() {
  return lazyOnce('dompurify',
    () => import('./vendor/formats/dompurify.mjs').then((mod) => mod.default),
    'moduleLectureIndisponible');
}
function loadMarked() {
  return lazyOnce('marked',
    () => import('./vendor/formats/marked.mjs').then((mod) => mod.marked || mod.default),
    'moduleMarkdownIndisponible');
}
function loadMammoth() {
  if (!lazyLibs.mammoth) {
    lazyLibs.mammoth = new Promise((resolve, reject) => {
      if (window.mammoth) { resolve(window.mammoth); return; }
      const script = document.createElement('script');
      script.src = new URL('./vendor/formats/mammoth.js', import.meta.url).href;
      script.onload = () => (window.mammoth
        ? resolve(window.mammoth)
        : reject(new Error('mammoth indisponible')));
      script.onerror = () => reject(new Error(t('moduleWordIndisponible')));
      document.head.appendChild(script);
    }).catch((err) => { delete lazyLibs.mammoth; throw err; });
  }
  return lazyLibs.mammoth;
}

// Assainissement strict : aucun script, aucun formulaire, aucune
// ressource externe. Les liens http(s) restent cliquables mais ne
// sont jamais préchargés ; les images externes sont retirées
// (hors ligne et zéro suivi), seules les images extraites d'un
// DOCX (data-asset-id) survivent.
async function sanitizeHtml(html) {
  const DOMPurify = await loadDomPurify();
  const clean = DOMPurify.sanitize(String(html || ''), {
    ALLOWED_TAGS: ['p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'em', 'strong', 'b',
      'i', 'u', 's', 'sub', 'sup', 'a', 'img', 'table', 'thead', 'tbody',
      'tfoot', 'tr', 'th', 'td', 'caption', 'figure', 'figcaption',
      'span', 'div', 'section', 'article', 'dl', 'dt', 'dd'],
    ALLOWED_ATTR: ['href', 'title', 'alt', 'colspan', 'rowspan',
      'dir', 'lang', 'data-asset-id'],
    FORBID_TAGS: ['script', 'style', 'iframe', 'form', 'object', 'embed',
      'link', 'meta', 'base', 'svg', 'math', 'video', 'audio', 'source'],
    FORBID_ATTR: ['style', 'class', 'id', 'srcset'],
  });
  const template = document.createElement('template');
  template.innerHTML = clean;
  template.content.querySelectorAll('a').forEach((a) => {
    const href = a.getAttribute('href') || '';
    if (/^https?:\/\//i.test(href)) {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    } else {
      a.removeAttribute('href'); // ancres internes et schémas exotiques
    }
  });
  template.content.querySelectorAll('img').forEach((img) => {
    if (!img.dataset.assetId) {
      const alt = img.getAttribute('alt');
      const note = document.createElement('span');
      note.className = 'derived-image-note';
      note.textContent = alt ? t('imageExterneNonChargee', { alt: alt }) : t('imageExterneNonChargeeSansAlt');
      img.replaceWith(note);
    } else {
      img.removeAttribute('src');
      img.setAttribute('loading', 'lazy');
    }
  });
  return template.innerHTML;
}

/* ---------- Pagination stable (~450 mots) ---------- */

const countWords = (text) => (String(text || '').match(/\S+/g) || []).length;

function splitSentences(text) {
  const parts = String(text).match(/[^.!?…。！？]+[.!?…。！？]+["»”’)]*\s*|[^.!?…。！？]+$/g);
  return (parts || [text]).map((part) => part.trim()).filter(Boolean);
}

// Découpe un bloc trop long aux phrases, puis aux mots si une
// phrase elle-même dépasse la cible. Jamais au milieu d'un mot.
function splitLongText(text, target = 450) {
  const chunks = [];
  let current = '';
  let currentWords = 0;
  const push = () => {
    if (current.trim()) chunks.push(current.trim());
    current = '';
    currentWords = 0;
  };
  for (const sentence of splitSentences(text)) {
    const words = sentence.split(/\s+/).filter(Boolean);
    if (words.length > target) {
      push();
      for (let i = 0; i < words.length; i += target) {
        chunks.push(words.slice(i, i + target).join(' '));
      }
      continue;
    }
    if (currentWords && currentWords + words.length > target) push();
    current += (current ? ' ' : '') + sentence;
    currentWords += words.length;
  }
  push();
  return chunks.length ? chunks : [String(text || '')];
}

function blocksFromHtml(html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const blocks = [];
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent.trim();
        if (text) blocks.push({ tag: 'p', html: `<p dir="auto">${escapeHtml(text)}</p>`, text });
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const tag = child.tagName.toLowerCase();
      if (['div', 'section', 'article', 'main', 'figure'].includes(tag)
          && child.querySelector('p,h1,h2,h3,h4,h5,h6,ul,ol,table,blockquote,pre')) {
        walk(child);
        continue;
      }
      const text = (child.textContent || '').replace(/\s+/g, ' ').trim();
      const hasImage = Boolean(child.querySelector && child.querySelector('img'));
      if (!text && !hasImage && tag !== 'hr') continue;
      if (!child.hasAttribute('dir')) child.setAttribute('dir', 'auto');
      blocks.push({
        tag,
        html: child.outerHTML,
        text,
        heading: /^h[1-6]$/.test(tag) ? Number(tag[1]) : 0,
        heavy: hasImage || tag === 'table' || tag === 'pre',
      });
    }
  };
  walk(template.content);
  return blocks;
}

// Un bloc énorme (paragraphe de plusieurs milliers de mots, très
// grand tableau) est découpé proprement ; la mise en forme inline
// d'un paragraphe découpé est simplifiée, le texte est intact.
function expandLargeBlocks(blocks) {
  const out = [];
  for (const block of blocks) {
    const words = countWords(block.text);
    if (block.tag === 'table' && words > 700) {
      const template = document.createElement('template');
      template.innerHTML = block.html;
      const table = template.content.querySelector('table');
      const rows = table ? [...table.querySelectorAll('tr')] : [];
      const header = rows.length && rows[0].querySelector('th') ? rows[0] : null;
      const bodyRows = header ? rows.slice(1) : rows;
      for (let i = 0; i < bodyRows.length; i += 40) {
        const chunk = bodyRows.slice(i, i + 40);
        const caption = table.querySelector(':scope > caption');
        const tfoot = table.querySelector(':scope > tfoot');
        const html = '<div class="derived-table-wrap"><table dir="auto">'
          + (caption && i === 0 ? caption.outerHTML : '')
          + (header ? `<thead>${header.outerHTML}</thead>` : '')
          + `<tbody>${chunk.map((r) => r.outerHTML).join('')}</tbody>`
          + (tfoot && i + 40 >= bodyRows.length ? tfoot.outerHTML : '')
          + '</table></div>';
        out.push({
          tag: 'table', html, heavy: true,
          text: chunk.map((r) => r.textContent.replace(/\s+/g, ' ').trim()).join('\n'),
        });
      }
      continue;
    }
    if (words > 700 && ['p', 'li', 'blockquote', 'pre', 'ul', 'ol', 'dl', 'div'].includes(block.tag)) {
      for (const chunk of splitLongText(block.text)) {
        const tag = block.tag === 'li' ? 'p' : block.tag;
        out.push({
          tag,
          html: `<${tag} dir="auto">${escapeHtml(chunk)}</${tag}>`,
          text: chunk,
        });
      }
      continue;
    }
    out.push(block);
  }
  return out;
}

// Pages figées : cible ~450 mots, un titre reste avec la suite,
// un bloc lourd (image/tableau) ne s'entasse pas sur une page déjà
// pleine. Le sommaire pointe sur la page où chaque titre tombe.
function paginateBlocks(rawBlocks) {
  const blocks = expandLargeBlocks(rawBlocks);
  const pages = [];
  const outline = [];
  let current = [];
  let currentWords = 0;
  const flush = () => {
    if (!current.length) return;
    pages.push({
      page: pages.length + 1,
      html: current.map((b) => b.html).join('\n'),
      text: current.map((b) => b.text).filter(Boolean).join('\n'),
    });
    current = [];
    currentWords = 0;
  };
  blocks.forEach((block, index) => {
    const words = Math.max(countWords(block.text), block.heavy ? 60 : 0);
    const next = blocks[index + 1];
    if (current.length && block.heading && currentWords > 320) flush();
    else if (current.length && currentWords >= 450) flush();
    else if (current.length && currentWords + words > 620 && currentWords > 240) flush();
    else if (current.length && block.heavy && currentWords > 380) flush();
    if (block.heading) {
      outline.push({
        title: block.text.slice(0, 120) || t('page', { page: pages.length + 1 }),
        page: pages.length + 1,
        depth: Math.min(block.heading - 1, 4),
      });
    }
    current.push(block);
    currentWords += words;
    if (block.heavy && currentWords > 520 && next && !next.heading) flush();
  });
  flush();
  if (!pages.length) pages.push({ page: 1, html: '<p dir="auto"></p>', text: '' });
  return { pages, outline: outline.slice(0, 500) };
}

function checkDerivedLimits(pages, fileName) {
  const chars = pages.reduce((sum, p) => sum + p.text.length, 0);
  if (pages.length > MAX_DERIVED_PAGES) {
    throw new Error(t('donneraitPagesDeLectureMaximumConvertisLe', { fileName: fileName, count: pages.length, MAX_DERIVED_PAGES: MAX_DERIVED_PAGES }));
  }
  if (chars > MAX_DERIVED_CHARS) {
    throw new Error(t('contientTropDeTexteAConvertirMillions', { fileName: fileName, chars: Math.round(chars / 1000000) }));
  }
}

/* ---------- TXT / Markdown ---------- */

function decodeTextBuffer(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
    return new TextDecoder('utf-8').decode(bytes);
  }
  if (bytes[0] === 0xFF && bytes[1] === 0xFE) {
    return new TextDecoder('utf-16le').decode(bytes);
  }
  if (bytes[0] === 0xFE && bytes[1] === 0xFF) {
    return new TextDecoder('utf-16be').decode(bytes);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

async function convertTextFile(file, format) {
  if (file.size > MAX_TEXT_BYTES) {
    throw new Error(t('estTropGrosPourUnFichierTexte', { name: file.name, size: formatMo(file.size), maxSize: formatMo(MAX_TEXT_BYTES) }));
  }
  const buffer = await file.arrayBuffer();
  const raw = decodeTextBuffer(buffer);
  if (raw.includes('\u0000')) {
    throw new Error(t('contientDesDonneesBinairesCeNEst', { name: file.name }));
  }
  const text = raw.replace(/\r\n?/g, '\n');
  let blocks;
  if (format === 'md') {
    const marked = await loadMarked();
    const html = await sanitizeHtml(marked.parse(text, { gfm: true, breaks: false }));
    blocks = blocksFromHtml(html);
  } else {
    blocks = text.split(/\n[ \t]*\n/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean)
      .map((paragraph) => {
        const lines = paragraph.split('\n').map((line) => line.trim()).filter(Boolean);
        return {
          tag: 'p',
          html: `<p dir="auto">${lines.map(escapeHtml).join('<br>')}</p>`,
          text: lines.join(' '),
        };
      });
  }
  if (!blocks.length) {
    throw new Error(t('neContientAucunTexteALire', { name: file.name }));
  }
  const { pages, outline } = paginateBlocks(blocks);
  checkDerivedLimits(pages, file.name);
  return { pages, outline, assets: [], buffer };
}

/* ---------- Word .docx ---------- */

// Lecture du répertoire central ZIP sans décompression : limites
// anti-zip-bomb, rejet macros/chiffré, présence des pièces DOCX.
function inspectDocxArchive(buffer, fileName) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let eocd = -1;
  const min = Math.max(0, bytes.length - 22 - 65536);
  for (let i = bytes.length - 22; i >= min; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error(t('estUnDocxIllisibleVerifieQuIl', { fileName: fileName }));
  const count = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  if (count > 2000) {
    throw new Error(t('contientTropDElementsPourEtreConverti', { fileName: fileName, count: count }));
  }
  const names = new Set();
  let totalUncompressed = 0;
  for (let i = 0; i < count; i += 1) {
    if (offset + 46 > bytes.length || view.getUint32(offset, true) !== 0x02014b50) {
      throw new Error(t('estUnDocxIllisibleVerifieQuIl', { fileName: fileName }));
    }
    const flags = view.getUint16(offset + 8, true);
    const compressed = view.getUint32(offset + 20, true);
    const uncompressed = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const name = new TextDecoder().decode(
      bytes.slice(offset + 46, offset + 46 + nameLength));
    names.add(name);
    if (flags & 0x1) {
      throw new Error(t('estChiffreOuProtegeParUnMot', { fileName: fileName }));
    }
    if (/vbaProject|vbaData|\.bin$/i.test(name) && /macro|vba/i.test(name)) {
      throw new Error(t('contientDesMacrosEnregistreUneCopieDocx', { fileName: fileName }));
    }
    totalUncompressed += uncompressed;
    if (uncompressed > 80 * 1024 * 1024
        || (compressed > 0 && uncompressed / compressed > 120
          && uncompressed > 10 * 1024 * 1024)) {
      throw new Error(t('estTropComplexePourEtreConvertiEn', { fileName: fileName }));
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  if (totalUncompressed > 250 * 1024 * 1024) {
    throw new Error(t('estTropVolumineuxUneFoisDecompressePour', { fileName: fileName }));
  }
  if (!names.has('[Content_Types].xml') || !names.has('word/document.xml')) {
    throw new Error(t('nEstPasUnDocumentWordDocx', { fileName: fileName }));
  }
}

async function convertDocxFile(file) {
  if (file.size > MAX_DOCX_BYTES) {
    throw new Error(t('estTropGrosPourUnDocumentWord', { name: file.name, size: formatMo(file.size), maxSize: formatMo(MAX_DOCX_BYTES) }));
  }
  const buffer = await file.arrayBuffer();
  inspectDocxArchive(buffer, file.name);
  const mammoth = await loadMammoth();
  const assets = [];
  let assetCounter = 0;
  const result = await mammoth.convertToHtml(
    { arrayBuffer: buffer.slice(0) },
    {
      styleMap: [
        "p[style-name='Title'] => h1:fresh",
        "p[style-name='Titre'] => h1:fresh",
        "p[style-name='Subtitle'] => h2:fresh",
        "p[style-name='Sous-titre'] => h2:fresh",
      ],
      convertImage: mammoth.images.imgElement(async (image) => {
        const base64 = await image.readAsBase64String();
        const binary = atob(base64);
        const data = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) data[i] = binary.charCodeAt(i);
        assetCounter += 1;
        if (assetCounter > 500 || assets.reduce((sum, a) => sum + a.blob.size, 0) + data.length > 150 * 1024 * 1024) {
          throw new Error(t('ceDocumentWordContientTropDImages'));
        }
        const assetId = `img-${assetCounter}`;
        assets.push({
          assetId,
          blob: new Blob([data], { type: image.contentType || 'image/png' }),
          mime: image.contentType || 'image/png',
        });
        return { src: '', 'data-asset-id': assetId };
      }),
    });
  const html = await sanitizeHtml(result.value || '');
  const blocks = blocksFromHtml(html);
  if (!blocks.length) {
    throw new Error(t('neContientAucunTexteALire', { name: file.name }));
  }
  const { pages, outline } = paginateBlocks(blocks);
  checkDerivedLimits(pages, file.name);
  return { pages, outline, assets, buffer };
}

/* ---------- Images de pages ---------- */

const naturalCompare = (a, b) => a.name.localeCompare(
  b.name, 'fr', { numeric: true, sensitivity: 'base' });

function imagesBookTitle(files) {
  const first = titleFromFileName(files[0].name)
    .replace(/\b(page|img|image|scan|photo)?\s*\d+\s*$/i, '').trim();
  if (first && first.length > 2 && !/^(page|img|image|scan|photo)$/i.test(first)) {
    return first;
  }
  return files.length > 1 ? t('pagesPhotographiees') : t('pagePhotographiee');
}

async function convertImageFiles(files) {
  const sorted = [...files].sort(naturalCompare);
  if (sorted.length > 1000) {
    throw new Error(t('tropDImagesEnUneFoisMaximum'));
  }
  const pages = [];
  const assets = [];
  const hashes = [];
  let totalSize = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const file = sorted[i];
    if (file.size === 0) throw new Error(t('estVideOctet', { name: file.name }));
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error(t('estTropGrosseMaximumParImage', { name: file.name, size: formatMo(file.size), maxSize: formatMo(MAX_IMAGE_BYTES) }));
    }
    totalSize += file.size;
    let bitmap = null;
    try {
      bitmap = await createImageBitmap(file);
      if (bitmap.width * bitmap.height > MAX_IMAGE_PIXELS) {
        throw new Error(t('estTropGrandeEnPixelsPourEtre', { name: file.name, width: bitmap.width, height: bitmap.height }));
      }
    } catch (err) {
      if (err && /trop grande/.test(err.message)) throw err;
      throw new Error(t('nAPasPuEtreDecodeeComme', { name: file.name }));
    } finally {
      if (bitmap && bitmap.close) bitmap.close();
    }
    const assetId = `page-${i + 1}`;
    assets.push({ assetId, blob: file, mime: file.type || 'image/jpeg', name: file.name });
    pages.push({ page: i + 1, html: '', text: '', assetId });
    hashes.push(await sha256Hex(await file.arrayBuffer()).catch(() => null));
  }
  // Empreinte de l'ensemble ordonné : l'ordre fait partie de
  // l'identité du livre (sauvegarde/restauration).
  const fingerprintSource = hashes.every(Boolean)
    ? hashes.join('\n')
    : sorted.map((f) => `${f.name}:${f.size}`).join('\n');
  const sha256 = await sha256Hex(
    new TextEncoder().encode(fingerprintSource).buffer).catch(() => null);
  return { pages, outline: [], assets, sha256, totalSize, sorted };
}


/* ============================================================
   Bibliothèque
   ============================================================ */

function reportUnexpected(err) {
  console.error(err);
  toast(t('unProblemeEstSurvenuReessaieTaProgression'), 6000);
}

async function cleanupOrphans() {
  if (app.orphansCleaned) return;
  app.orphansCleaned = true;
  try {
    const docs = await dbGetAllDocs();
    const ids = new Set(docs.map((d) => d.id));
    await idbTx(['pageStates', 'bookmarks', 'derivedPages', 'derivedAssets', 'docMeta'],
      'readwrite', (tx) => {
        const metaStore = tx.objectStore('docMeta');
        const metaReq = metaStore.getAllKeys();
        metaReq.onsuccess = () => {
          for (const key of metaReq.result) {
            if (!ids.has(key)) metaStore.delete(key);
          }
        };
        for (const storeName of ['pageStates', 'bookmarks', 'derivedPages', 'derivedAssets']) {
          const store = tx.objectStore(storeName);
          const req = store.getAllKeys();
          req.onsuccess = () => {
            for (const key of req.result) {
              if (Array.isArray(key) && !ids.has(key[0])) store.delete(key);
            }
          };
        }
      });
  } catch (err) { console.warn('Nettoyage des orphelins impossible :', err); }
}

/* ============================================================
   Espace utilisé sur l'appareil (v1.4.3)
   Ordre de grandeur honnête, 100 % local :
   - documents : somme des tailles réelles stockées (fichier source,
     pages de lecture dérivées, images/assets), lues via Blob.size
     et la longueur UTF-8 des textes, sans charger les fichiers ;
   - total : navigator.storage.estimate() quand le navigateur le
     fournit (application + caches + documents, pour cette origine) ;
   - détail : usageDetails sépare caches et IndexedDB ; un excédent
     IndexedDB est une copie temporaire du navigateur, jamais
     attribuée à l'application (v1.4.6) ;
   - sans cette API : on affiche la part documents seule et on le dit.
   Le résultat par document est mis en cache mémoire : le curseur
   IndexedDB ne repasse que si la bibliothèque change.
   ============================================================ */

function dbCursorEach(storeName, onValue) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      try { onValue(cursor.value); } catch (err) { reject(err); return; }
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

const utf8Bytes = (text) => (text ? new Blob([text]).size : 0);

async function documentStoredSizes(docs) {
  const key = docs.map((d) => `${d.id}:${d.numPages}:${d.blob ? d.blob.size : 0}`).join('|');
  if (app.storageSizes && app.storageSizesKey === key) return app.storageSizes;
  const sizes = new Map();
  for (const doc of docs) {
    // Images : pas de blob source, les assets comptent ci-dessous.
    // Autres formats : le fichier source est conservé tel quel.
    const source = doc.blob && typeof doc.blob.size === 'number'
      ? doc.blob.size
      : (docFormat(doc) === 'images' ? 0 : (Number(doc.size) || 0));
    sizes.set(doc.id, source);
  }
  const add = (docId, bytes) => {
    if (sizes.has(docId) && bytes > 0) sizes.set(docId, sizes.get(docId) + bytes);
  };
  await Promise.all([
    dbCursorEach('derivedPages', (page) => {
      add(page.docId, utf8Bytes(page.html) + utf8Bytes(page.text));
    }).catch(() => {}),
    dbCursorEach('derivedAssets', (asset) => {
      add(asset.docId, asset.blob && typeof asset.blob.size === 'number'
        ? asset.blob.size : 0);
    }).catch(() => {}),
  ]);
  app.storageSizes = sizes;
  app.storageSizesKey = key;
  return sizes;
}

function setStorageDetail(lines) {
  const detailEl = $('storage-usage-detail');
  if (!detailEl) return;
  detailEl.innerHTML = lines
    .map((line) => `<span class="storage-line">${escapeHtml(line)}</span>`)
    .join('');
}

async function refreshStorageUsage(documentsBytes = app.documentsBytes) {
  const totalEl = $('storage-usage-total');
  const detailEl = $('storage-usage-detail');
  if (!totalEl || !detailEl || documentsBytes === null) return;
  const token = ++app.storageToken;
  let usage = null;
  let usageDetails = null;
  if (navigator.storage && typeof navigator.storage.estimate === 'function') {
    try {
      const estimate = await Promise.race([
        navigator.storage.estimate(),
        new Promise((resolve) => { setTimeout(() => resolve(null), 1500); }),
      ]);
      if (estimate && Number.isFinite(estimate.usage)) {
        usage = estimate.usage;
        if (estimate.usageDetails
          && typeof estimate.usageDetails === 'object') {
          usageDetails = estimate.usageDetails;
        }
      }
    } catch { usage = null; }
  }
  if (token !== app.storageToken) return; // un calcul plus récent a gagné
  const documentsText = t('documentsEnviron', { size: formatBytes(documentsBytes) });
  if (usage === null) {
    totalEl.textContent = t('espaceUtiliseSurCetAppareilEnvironPour', { size: formatBytes(documentsBytes) });
    setStorageDetail([documentsText,
      t('applicationEtCachesNonMesurablesDansCe')]);
    return;
  }
  // L'estimation du navigateur peut être inférieure à la somme des
  // fichiers (compression, arrondis) : ne jamais afficher un reste
  // négatif ni un total inférieur aux documents connus.
  const total = Math.max(usage, documentsBytes);
  totalEl.textContent = t('espaceUtiliseSurCetAppareilEnviron', { size: formatBytes(total) });
  // Détail honnête (v1.4.6) : le reste de l'estimation n'est pas
  // forcément l'application. Pendant la lecture, le navigateur peut
  // conserver temporairement une ancienne copie des documents dans
  // IndexedDB (jusqu'à sa compaction interne) : constaté en v1.4.5,
  // 55 → 93 Mo après reprise d'un livre de 39 Mo, caches inchangés.
  // usageDetails, quand il existe, sépare caches et IndexedDB.
  const cachesBytes = usageDetails
    && Number.isFinite(usageDetails.caches) ? usageDetails.caches : null;
  const idbBytes = usageDetails
    && Number.isFinite(usageDetails.indexedDB) ? usageDetails.indexedDB : null;
  if (cachesBytes !== null && idbBytes !== null) {
    const tempBytes = Math.max(0, idbBytes - documentsBytes);
    // Seuil : progression/signets et arrondis restent sous quelques
    // centaines de Ko ; au-delà, c'est une copie temporaire réelle.
    const tempThreshold = Math.max(2 * 1024 * 1024, documentsBytes * 0.1);
    const lines = [documentsText,
      t('applicationEtCachesEnviron', { size: formatBytes(cachesBytes) })];
    if (tempBytes > tempThreshold) {
      lines.push(t('copieTemporaireDuNavigateurEnvironAncienneCopie', { size: formatBytes(tempBytes) }));
    }
    setStorageDetail(lines);
    return;
  }
  setStorageDetail(usage > documentsBytes
    ? [documentsText,
      t('applicationCachesEtCopieTemporaireDuNavigateur', { size: formatBytes(usage - documentsBytes) })]
    : [documentsText,
      t('applicationEtCachesInclusDansLEstimation')]);
}

async function renderLibrary() {
  await cleanupOrphans();
  const [docs, allStates, allBookmarks, allMeta] = await Promise.all([
    dbGetAllDocs(), dbGetAllStates(), dbGetAllBookmarks(),
    dbGetAllDocMeta().catch(() => []),
  ]);
  mergeDocMeta(docs, allMeta);
  const statesByDoc = new Map();
  for (const st of allStates) {
    if (!statesByDoc.has(st.docId)) statesByDoc.set(st.docId, new Map());
    statesByDoc.get(st.docId).set(st.page, st.state);
  }

  docs.sort((a, b) => (b.lastOpenedAt || b.addedAt) - (a.lastOpenedAt || a.addedAt));
  updateBackupCard(allStates.length > 0 || allBookmarks.length > 0,
    allStates.length + allBookmarks.length);
  const storedSizes = await documentStoredSizes(docs).catch(() => new Map());
  app.documentsBytes = docs.reduce(
    (sum, doc) => sum + (storedSizes.get(doc.id) || 0), 0);
  refreshStorageUsage(app.documentsBytes).catch(() => {});
  // L'estimation du navigateur bouge autour d'une mise à jour
  // (purge/recréation des caches, comptabilité différée) : mesuré
  // en v1.4.9, caches 4,2 → 7,6 → 4,2 Mo sans que les documents
  // changent. Une re-mesure différée affiche la valeur stabilisée
  // sans attendre une lecture ; aucune variation n'est masquée,
  // le premier chiffre reste affiché entre-temps.
  clearTimeout(app.storageRecheckTimer);
  app.storageRecheckTimer = setTimeout(() => {
    if (!$('view-library').hidden) refreshStorageUsage().catch(() => {});
  }, 2500);

  const list = $('library-list');
  list.innerHTML = '';
  $('onboarding').hidden = docs.length > 0;

  for (const doc of docs) {
    const states = statesByDoc.get(doc.id) || new Map();
    const { read, reread } = countStates(states);
    const percent = doc.numPages ? Math.min(100, Math.round((read / doc.numPages) * 100)) : 0;
    const remaining = Math.max(0, doc.numPages - read);
    const finished = doc.numPages > 0 && remaining === 0;
    const resume = firstUnreadPage(doc.numPages, states);

    const card = document.createElement('article');
    card.className = 'doc-card';
    card.innerHTML = `
      <div class="doc-head">
        <h3 title="${escapeHtml(doc.title)}">${escapeHtml(doc.title)}</h3>
        <span class="doc-icon-actions">
          <button class="doc-icon-btn" data-action="rename" title="${t('renommer')}"
                  aria-label="${t('renommerDocument', { title: escapeHtml(doc.title) })}">✎</button>
          <button class="doc-icon-btn doc-icon-danger" data-action="delete" title="${t('supprimer')}"
                  aria-label="${t('supprimerDocument', { title: escapeHtml(doc.title) })}">🗑</button>
        </span>
      </div>
      <p class="doc-meta"><span class="doc-meta-line"><span class="format-badge format-badge--${FORMAT_KEYS[docFormat(doc)] ? docFormat(doc) : 'document'}">${formatLabel(docFormat(doc))}</span>${finished ? `<span class="finished-badge">${t('termineBadge')}</span>` : ''}${t('docMetaPagesLues', { count: read, total: doc.numPages, percent })}</span><span class="doc-meta-line">${finished ? t('toutesLesPagesSontLues') : t('docMetaPagesRestantes', { count: remaining })}${reread ? t('docMetaARelire', { count: reread }) : ''}</span><span class="doc-meta-line">${t('poidsDuDocument', { size: formatBytes(storedSizes.get(doc.id) || 0) })}</span></p>
      <div class="progress-track" role="progressbar" aria-valuenow="${percent}"
           aria-valuemin="0" aria-valuemax="100"
           aria-label="${t('progressionDe', { title: escapeHtml(doc.title), percent })}">
        <div class="progress-fill" style="width:${percent}%"></div>
      </div>
      <div class="doc-actions">
        <button class="btn btn-primary btn-resume" data-action="resume">
          ${resume ? t('reprendrePageResume', { page: resume }) : t('relireDepuisLeDebut')}
        </button>
        <button class="btn btn-outline btn-map" data-action="map">${t('carteBouton')}</button>
      </div>`;

    card.querySelector('[data-action="resume"]').addEventListener('click', () => {
      if (resume) openDocument(doc.id, resume).catch(reportUnexpected);
      else restartDocument(doc, () => openDocument(doc.id, 1).catch(reportUnexpected));
    });
    card.querySelector('[data-action="map"]').addEventListener('click', async () => {
      await openDocument(doc.id, resume || 1, { showMap: true }).catch(reportUnexpected);
    });
    card.querySelector('[data-action="rename"]').addEventListener('click', () =>
      renameDocument(doc));
    card.querySelector('[data-action="delete"]').addEventListener('click', () =>
      deleteDocument(doc, storedSizes.get(doc.id)));

    list.appendChild(card);
  }
}

function pdfErrorMessage(err, fileName) {
  const name = err && err.name;
  const message = String((err && err.message) || '');
  if (name === 'PasswordException' || /password/i.test(message)) {
    return t('estProtegeParUnMotDePasse', { fileName: fileName });
  }
  if (name === 'InvalidPDFException' || /invalid pdf|corrupt|missing pdf/i.test(message)) {
    return t('nEstPasUnPdfLisibleFichier', { fileName: fileName });
  }
  if (name === 'QuotaExceededError' || /quota/i.test(message)) {
    return t('pasAssezDePlaceSurLAppareil', { fileName: fileName });
  }
  return t('impossibleDAjouterReessaieOuVerifieQue', { fileName: fileName });
}

async function checkStorageRoom(bytes, label) {
  if (navigator.storage && navigator.storage.estimate) {
    const { quota = 0, usage = 0 } = await navigator.storage.estimate().catch(() => ({}));
    if (quota && bytes > (quota - usage) * 0.95) {
      throw new Error(t('pasAssezDePlace', { label: label, size: formatMo(bytes) }));
    }
  }
}

async function findDuplicate(sha256) {
  if (!sha256) return null;
  const docs = mergeDocMeta(await dbGetAllDocs(),
    await dbGetAllDocMeta().catch(() => []));
  return docs.find((d) => d.sha256 === sha256) || null;
}

async function importPdfFile(file) {
  if (file.size > MAX_PDF_BYTES) {
    throw new Error(t('estTropGrosMaximum', { name: file.name, size: formatMo(file.size), maxSize: formatMo(MAX_PDF_BYTES) }));
  }
  await checkStorageRoom(file.size, `« ${file.name} »`);
  let pdf = null;
  try {
    const buffer = await file.arrayBuffer();
    pdf = await pdfjsLib.getDocument({
      data: new Uint8Array(buffer.slice(0)),
      cMapUrl: CMAP_URL, cMapPacked: true, standardFontDataUrl: STANDARD_FONT_URL,
    }).promise;
    const doc = {
      id: newDocId(),
      title: titleFromFileName(file.name),
      fileName: file.name,
      format: 'pdf',
      size: file.size,
      numPages: pdf.numPages,
      blob: file,
      addedAt: Date.now(),
      sha256: await sha256Hex(buffer).catch(() => null),
      lastPage: 1,
      lastOpenedAt: Date.now(),
    };
    const duplicate = await findDuplicate(doc.sha256);
    if (duplicate) return { ...duplicate, duplicate: true };
    await dbPutDoc(doc);
    return doc;
  } catch (err) {
    if (err && /trop gros|Pas assez de place/.test(err.message || '')) throw err;
    throw new Error(pdfErrorMessage(err, file.name));
  } finally {
    if (pdf) await pdf.destroy().catch(() => {});
  }
}

async function importDerivedFile(file, format) {
  await checkStorageRoom(file.size * 2, `« ${file.name} »`);
  const converted = format === 'docx'
    ? await convertDocxFile(file)
    : await convertTextFile(file, format);
  const doc = {
    id: newDocId(),
    title: titleFromFileName(file.name),
    fileName: file.name,
    format,
    paginationVersion: PAGINATION_VERSION,
    outline: converted.outline,
    size: file.size,
    numPages: converted.pages.length,
    blob: file,
    addedAt: Date.now(),
    sha256: await sha256Hex(converted.buffer).catch(() => null),
    lastPage: 1,
    lastOpenedAt: Date.now(),
  };
  const duplicate = await findDuplicate(doc.sha256);
  if (duplicate) return { ...duplicate, duplicate: true };
  await dbPutDocumentBundle(doc, converted.pages, converted.assets);
  return doc;
}

async function importImageBook(files) {
  const total = files.reduce((sum, f) => sum + f.size, 0);
  if (total > MAX_PDF_BYTES) {
    throw new Error(t('ceLotDImagesEstTropGros', { size: formatMo(total), maxSize: formatMo(MAX_PDF_BYTES) }));
  }
  await checkStorageRoom(total, t('ceLotDImages'));
  const converted = await convertImageFiles(files);
  const doc = {
    id: newDocId(),
    title: imagesBookTitle(converted.sorted),
    fileName: converted.sorted[0].name,
    format: 'images',
    paginationVersion: PAGINATION_VERSION,
    outline: [],
    size: converted.totalSize,
    numPages: converted.pages.length,
    blob: null,
    addedAt: Date.now(),
    sha256: converted.sha256,
    lastPage: 1,
    lastOpenedAt: Date.now(),
  };
  const duplicate = await findDuplicate(doc.sha256);
  if (duplicate) return { ...duplicate, duplicate: true };
  await dbPutDocumentBundle(doc, converted.pages, converted.assets);
  return doc;
}

async function importFiles(fileList) {
  const all = [...fileList];
  if (!all.length) return;
  const failures = [];
  const classified = [];
  for (const file of all) {
    if (file.size === 0) {
      failures.push(t('fichierVide', { name: file.name }));
      continue;
    }
    const result = await classifyFile(file);
    if (result.error) {
      failures.push(`« ${file.name} » : ${result.error}`);
      continue;
    }
    classified.push({ file, format: result.format });
  }

  const imageFiles = classified.filter((c) => c.format === 'images').map((c) => c.file);
  const others = classified.filter((c) => c.format !== 'images');
  let imported = 0;
  const duplicates = [];
  const notes = [];
  const jobs = others.map(({ file, format }) => ({
    label: file.name,
    run: () => (format === 'pdf' ? importPdfFile(file) : importDerivedFile(file, format)),
  }));
  if (imageFiles.length) {
    jobs.push({
      label: imageFiles.length > 1
        ? t('imagesUnSeulLivre', { count: imageFiles.length }) : imageFiles[0].name,
      run: () => importImageBook(imageFiles),
    });
  }
  for (const job of jobs) {
    try {
      toast(t('ajoutDe', { label: job.label }), 20000);
      const doc = await job.run();
      if (doc.duplicate) {
        duplicates.push(doc.title);
        continue;
      }
      imported += 1;
      if (doc.format === 'docx') {
        notes.push(t('miseEnFormeWordSimplifieePourLa'));
      } else if (doc.format === 'images' && doc.numPages > 1) {
        notes.push(t('imagesRegroupeesEnUnSeulLivreDans', { numPages: doc.numPages }));
      }
    } catch (err) {
      console.warn(err);
      const message = err && err.message ? err.message : '';
      failures.push(/quota|place/i.test(message)
        ? t('pasAssezDePlaceDetail', { label: job.label })
        : (message.replace(/\.$/, '') || t('impossibleDAjouter', { label: job.label })));
    }
  }
  if (imported) await renderLibrary();
  const parts = [];
  if (imported) parts.push(t('documentsAjoutesBibliotheque', { count: imported }));
  if (duplicates.length) {
    parts.push(t('dejaPresentsNonReimportes',
      { count: duplicates.length, titles: duplicates.map((x) => `« ${x} »`).join(', ') }));
  }
  if (notes.length) parts.push(notes.join(' ; '));
  if (failures.length) {
    parts.push(t('refusDetail', { pluralText: plural(failures.length, 'refus'), failures: failures.join(' ; ') }));
  }
  if (parts.length) {
    toast(`${parts.join('. ')}.`, failures.length || duplicates.length ? 9000 : 5000);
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
    const title = input.value.trim().slice(0, 120);
    if (!title) {
      toast(t('titreVideLeDocumentNAPas'), 5000);
      return;
    }
    const previous = doc.title;
    doc.title = title;
    try {
      await dbRenameDocument(doc.id, title);
    } catch (err) {
      doc.title = previous;
      console.error(err);
      toast(t('leRenommageAEchoueRienNA'), 6000);
      return;
    }
    if (app.doc && app.doc.id === doc.id) {
      app.doc.title = title;
      $('reader-title').textContent = title;
      $('map-title').textContent = title;
    }
    await renderLibrary();
    toast(t('documentRenomme'));
  };
}

function deleteDocument(doc, storedBytes) {
  const dialog = $('dialog-delete');
  $('delete-text').textContent = Number.isFinite(storedBytes)
    ? t('documentEtPagesPoids', { title: doc.title, pluralText: plural(doc.numPages, 'page'), size: formatBytes(storedBytes) })
    : t('documentEtPagesFerme', { title: doc.title, pluralText: plural(doc.numPages, 'page') });
  dialog.returnValue = '';
  dialog.showModal();
  dialog.onclose = async () => {
    if (dialog.returnValue !== 'ok') return;
    try {
      await dbDeleteDocument(doc.id);
    } catch (err) {
      console.error(err);
      toast(t('laSuppressionAEchoueLeDocumentEst'), 6000);
      return;
    }
    if (app.doc && app.doc.id === doc.id) {
      cancelSearchIndex();
      clearSearchHighlight();
      closeCurrentDocument();
      app.doc = null;
      app.states = new Map();
      app.bookmarks = new Map();
      app.outline = [];
      app.searchIndex = null;
      app.session = null;
      updateSessionUi();
      stopRevision();
    }
    await renderLibrary();
    toast(t('documentSupprime'));
  };
}

// « Relire depuis le début » : recommencer réellement la lecture.
// Confirmation d'abord ; les signets sont conservés, seule la
// progression (lues et à relire) est démarquée, atomiquement.
function restartDocument(doc, onDone) {
  const dialog = $('dialog-restart');
  $('restart-text').textContent = t('documentEtPagesFerme',
    { title: doc.title, pluralText: plural(doc.numPages, 'page') });
  dialog.returnValue = '';
  dialog.showModal();
  dialog.onclose = async () => {
    if (dialog.returnValue !== 'ok') return;
    try {
      await dbResetProgress(doc.id);
    } catch (err) {
      console.error(err);
      toast(t('impossibleDeRecommencerLeStockageDeL'), 6000);
      return;
    }
    if (app.doc && app.doc.id === doc.id) {
      app.states = new Map();
      app.session = null;
      updateSessionUi();
      stopRevision();
      app.doc.lastPage = 1;
      clearSearchHighlight();
      updateReaderUi();
    }
    refreshStorageUsage().catch(() => {});
    toast(t('documentRecommenceToutesLesPagesSontA'), 4500);
    if (onDone) await onDone();
  };
}

/* ============================================================
   Lecteur
   ============================================================ */

function closeCurrentDocument() {
  if (app.renderTask) {
    app.renderTask.cancel();
    app.renderTask = null;
  }
  if (app.pdf) app.pdf.destroy().catch(() => {});
  app.pdf = null;
  app.derivedPages = [];
  for (const url of app.assetUrls.values()) URL.revokeObjectURL(url);
  app.assetUrls = new Map();
  app.assetUrlPromises = new Map();
  app.lastRendered = null;
  const image = $('image-page');
  if (image) image.removeAttribute('src');
  const article = $('derived-page');
  if (article) article.innerHTML = '';
}

async function openDocument(docId, startPage, { showMap = false } = {}) {
  const token = ++app.openToken;
  const [doc, meta] = await Promise.all([
    dbGetDoc(docId),
    dbGetDocMeta(docId).catch(() => null),
  ]);
  if (token !== app.openToken) return;
  if (!doc) {
    toast(t('documentIntrouvablePoint'));
    return;
  }
  if (meta) mergeDocMeta([doc], [meta]);
  const format = docFormat(doc);
  toast(t('ouvertureDuDocument'), 15000);
  cancelSearchIndex();
  clearSearchHighlight();
  closeCurrentDocument();
  app.doc = null;
  app.session = null;
  updateSessionUi();
  stopRevision();
  $('search-input').value = '';
  let pdf = null;
  let derivedPages = [];
  try {
    if (format === 'pdf') {
      const buffer = await doc.blob.arrayBuffer();
      pdf = await pdfjsLib.getDocument({
        data: new Uint8Array(buffer),
        cMapUrl: CMAP_URL, cMapPacked: true, standardFontDataUrl: STANDARD_FONT_URL,
      }).promise;
    } else {
      derivedPages = (await dbGetDerivedPages(docId))
        .sort((a, b) => a.page - b.page);
      if (derivedPages.length !== doc.numPages) {
        throw new Error(t('pagesDeriveesAbsentesOuIncompletes'));
      }
    }
    if (token !== app.openToken) {
      if (pdf) await pdf.destroy().catch(() => {});
      return;
    }
    const [states, bookmarks, stillThere, meta] = await Promise.all([
      dbGetStates(docId), dbGetBookmarks(docId), dbGetDoc(docId),
      dbGetDocMeta(docId).catch(() => null),
    ]);
    if (token !== app.openToken) {
      if (pdf) await pdf.destroy().catch(() => {});
      return;
    }
    if (!stillThere) {
      if (pdf) await pdf.destroy().catch(() => {});
      toast(t('ceDocumentVientDEtreSupprime'));
      await renderLibrary();
      showView('library');
      return;
    }
    app.pdf = pdf;
    app.derivedPages = derivedPages;
    app.doc = stillThere;
    app.states = new Map(states.map((st) => [st.page, st.state]));
    app.bookmarks = new Map(bookmarks.map((bm) => [bm.page, bm.name]));
    app.outline = format === 'pdf' ? [] : (Array.isArray(stillThere.outline) ? stillThere.outline : []);
    app.searchIndex = null;
    if (format === 'pdf') app.outlinePromise = loadOutline();
    if (meta) mergeDocMeta([stillThere], [meta]);
    stillThere.lastOpenedAt = Date.now();
    await dbPutDocMeta(docId, { lastOpenedAt: stillThere.lastOpenedAt })
      .catch(() => {});
    if (token !== app.openToken) return;
    $('reader-title').textContent = stillThere.title;
    $('reader-title').title = stillThere.title;
    $('map-title').textContent = stillThere.title;
    $('map-title').title = stillThere.title;
    $('goto-total').textContent = t('gotoSurTotal', { total: stillThere.numPages });
    $('goto-input').max = stillThere.numPages;
    if (showMap) {
      app.currentPage = Math.min(Math.max(1, Math.round(startPage) || 1), stillThere.numPages);
      updateReaderUi();
      renderMap();
      showView('map');
    } else {
      showView('reader');
      await goToPage(startPage || firstUnreadPage(stillThere.numPages, app.states) || 1);
    }
    toast(t('pageSur', { title: stillThere.title, currentPage: app.currentPage, numPages: stillThere.numPages }), 2200);
  } catch (err) {
    if (token !== app.openToken) return;
    console.warn(err);
    if (pdf) await pdf.destroy().catch(() => {});
    closeCurrentDocument();
    app.doc = null;
    toast(t('impossibleDOuvrirReessaieSiLeProbleme', { title: doc.title }), 8000);
    await renderLibrary().catch(() => {});
    showView('library');
  }
}

async function goToPage(page, { highlight = null } = {}) {
  if (!app.doc) return;
  // Le surlignage ne vit que pour le saut depuis un résultat de
  // recherche : tout autre changement de page l'efface.
  if (highlight) {
    app.highlight = { ...highlight, scrollPending: true };
  } else {
    clearSearchHighlight();
  }
  const target = Math.min(Math.max(1, Math.round(Number(page)) || 1), app.doc.numPages);
  if (target === app.currentPage && !highlight && !$('view-reader').hidden
      && app.lastRendered === `${app.doc.id}:${target}`) return;
  app.currentPage = target;
  app.doc.lastPage = app.currentPage;
  dbPutDocMeta(app.doc.id, { lastPage: app.currentPage }).catch(() => {});
  updateReaderUi();
  // Tout changement de page repart en haut de la page (zoom conservé).
  await renderCurrentPage({ resetScroll: true });
}

async function assetObjectUrl(assetId) {
  if (app.assetUrls.has(assetId)) return app.assetUrls.get(assetId);
  if (app.assetUrlPromises.has(assetId)) return app.assetUrlPromises.get(assetId);
  const docId = app.doc.id;
  const promise = (async () => {
    const asset = await dbGetDerivedAsset(docId, assetId);
    if (!asset || !asset.blob) return null;
    const url = URL.createObjectURL(asset.blob);
    if (!app.doc || app.doc.id !== docId) {
      URL.revokeObjectURL(url);
      return null;
    }
    app.assetUrls.set(assetId, url);
    // Borne mémoire : au-delà de 60 images, révoquer les plus anciennes.
    while (app.assetUrls.size > 60) {
      const [oldId, oldUrl] = app.assetUrls.entries().next().value;
      if (oldId === assetId) break;
      app.assetUrls.delete(oldId);
      URL.revokeObjectURL(oldUrl);
    }
    return url;
  })().finally(() => app.assetUrlPromises.delete(assetId));
  app.assetUrlPromises.set(assetId, promise);
  return promise;
}

// Rendu d'une page dérivée : article HTML (TXT/MD/DOCX) ou image
// pleine page. Mêmes navigation, thèmes, plein écran et zoom que
// le PDF ; le zoom règle la taille du texte ou la largeur d'image.
async function renderDerivedPage({ resetScroll = false } = {}) {
  const token = ++app.renderToken;
  const format = docFormat(app.doc);
  const page = app.derivedPages[app.currentPage - 1];
  const scroll = $('page-scroll');
  const wrap = $('page-wrap');
  const canvas = $('page-canvas');
  const article = $('derived-page');
  const image = $('image-page');
  const loading = $('page-loading');
  canvas.hidden = true;
  $('highlight-layer').innerHTML = '';
  loading.hidden = true;
  const keepRatio = !resetScroll && scroll.scrollHeight > 0
    ? (scroll.scrollTop + scroll.clientHeight / 2) / scroll.scrollHeight : null;
  if (!page) {
    article.hidden = false;
    image.hidden = true;
    article.innerHTML = t('pageIllisible');
    return;
  }
  const fitWidth = Math.max(280, scroll.clientWidth || window.innerWidth - 32);
  if (format === 'images') {
    article.hidden = true;
    image.hidden = false;
    image.alt = t('pageSurTitre', { currentPage: app.currentPage, numPages: app.doc.numPages, title: app.doc.title });
    image.removeAttribute('src');
    const url = await assetObjectUrl(page.assetId);
    if (token !== app.renderToken) return;
    if (url) image.src = url;
    else {
      article.hidden = false;
      image.hidden = true;
      article.innerHTML = t('cettePageImageEstIllisible');
      return;
    }
    const width = Math.floor(fitWidth * zoom());
    image.style.width = `${width}px`;
    wrap.style.width = `${width}px`;
    wrap.style.height = '';
  } else {
    image.hidden = true;
    article.hidden = false;
    article.innerHTML = page.html || '';
    // Ordinateur (v1.4.7) : mesure de lecture plus généreuse
    // (920 px, police un peu plus grande) sans ligne interminable ;
    // mobile strictement inchangé (720 px, 1.06rem).
    const desktop = window.innerWidth >= 900;
    article.style.fontSize = `${((desktop ? 1.14 : 1.06) * zoom()).toFixed(3)}rem`;
    article.style.width = `${Math.floor(Math.min(fitWidth, desktop ? 920 : 720))}px`;
    wrap.style.width = article.style.width;
    wrap.style.height = '';
    // Images extraites d'un DOCX : object URLs locaux, jamais de réseau.
    const imgs = [...article.querySelectorAll('img[data-asset-id]')];
    await Promise.all(imgs.map(async (img) => {
      const url = await assetObjectUrl(img.dataset.assetId);
      if (url) img.src = url;
    }));
    if (token !== app.renderToken) return;
  }
  const highlightJump = Boolean(app.highlight && app.highlight.scrollPending
    && app.highlight.page === app.currentPage);
  if (resetScroll && !highlightJump) {
    scroll.scrollTop = 0;
    scroll.scrollLeft = Math.max(0, (scroll.scrollWidth - scroll.clientWidth) / 2);
  } else if (keepRatio !== null) {
    scroll.scrollTop = Math.max(0,
      keepRatio * scroll.scrollHeight - scroll.clientHeight / 2);
  }
  if (format !== 'images') drawDerivedHighlights(token);
}

async function renderCurrentPage({ resetScroll = false } = {}) {
  if (!app.doc) return;
  app.lastRendered = `${app.doc.id}:${app.currentPage}`;
  if (docFormat(app.doc) !== 'pdf') {
    await renderDerivedPage({ resetScroll });
    return;
  }
  if (!app.pdf) return;
  $('derived-page').hidden = true;
  $('image-page').hidden = true;
  $('page-canvas').hidden = false;
  const token = ++app.renderToken;
  const canvas = $('page-canvas');
  const scroll = $('page-scroll');
  const loading = $('page-loading');

  // Position relative avant re-rendu (zoom, redimensionnement) :
  // on la restaure proportionnellement pour ne pas perdre sa ligne.
  const keepRatio = !resetScroll && scroll.scrollHeight > 0
    ? (scroll.scrollTop + scroll.clientHeight / 2) / scroll.scrollHeight
    : null;
  const keepRatioX = !resetScroll && scroll.scrollWidth > 0
    ? (scroll.scrollLeft + scroll.clientWidth / 2) / scroll.scrollWidth
    : null;

  // Navigation rapide : annuler le rendu en cours et attendre son
  // arrêt avant de réutiliser le canvas, sinon page fantôme.
  if (app.renderTask) {
    const previousTask = app.renderTask;
    app.renderTask = null;
    previousTask.cancel();
    await previousTask.promise.catch(() => {});
    if (token !== app.renderToken) return; // un rendu plus récent a pris la main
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
    const wrap = $('page-wrap');
    wrap.style.width = canvas.style.width;
    wrap.style.height = canvas.style.height;
    loading.hidden = true;

    const highlightJump = Boolean(app.highlight && app.highlight.scrollPending
      && app.highlight.page === app.currentPage);
    if (resetScroll && !highlightJump) {
      // Nouvelle page : haut de la page, centrée horizontalement.
      scroll.scrollTop = 0;
      scroll.scrollLeft = Math.max(0, (scroll.scrollWidth - scroll.clientWidth) / 2);
    } else if (keepRatio !== null) {
      scroll.scrollTop = Math.max(0,
        keepRatio * scroll.scrollHeight - scroll.clientHeight / 2);
      if (keepRatioX !== null) {
        scroll.scrollLeft = Math.max(0,
          keepRatioX * scroll.scrollWidth - scroll.clientWidth / 2);
      }
    }

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    app.renderTask = page.render({ canvasContext: ctx, viewport });
    await app.renderTask.promise;
    if (token === app.renderToken) {
      app.renderTask = null;
      if (resetScroll && !highlightJump) scroll.scrollTop = 0;
      // Surlignage recalculé à chaque rendu (zoom, plein écran,
      // redimensionnement) pour rester aligné sur les mots.
      await drawSearchHighlights(page, cssWidth / baseViewport.width, token);
    }
  } catch (err) {
    if (err && err.name === 'RenderingCancelledException') return;
    if (token !== app.renderToken) return;
    console.error(err);
    loading.hidden = false;
    loading.textContent = t('cettePageNAPasPuS');
    const ctx2 = canvas.getContext('2d');
    ctx2.clearRect(0, 0, canvas.width, canvas.height);
  }
}

function pageStatusLabel(state) {
  if (state === 'read') return t('lue');
  if (state === 'reread') return t('aRelire');
  return t('aLire');
}

function updateReaderUi() {
  if (!app.doc) return;
  const state = app.states.get(app.currentPage);
  $('goto-input').value = app.currentPage;
  $('zoom-label').textContent = t('zoomPercent', { percent: Math.round(zoom() * 100) });
  $('btn-prev').disabled = app.currentPage <= 1;
  $('btn-next').disabled = app.currentPage >= app.doc.numPages;
  $('btn-unmark').disabled = !state;

  const pill = $('page-status');
  pill.textContent = pageStatusLabel(state);
  pill.className = `status-pill${state === 'read' ? ' is-read' : state === 'reread' ? ' is-reread' : ''}`;

  const bookmarkName = app.bookmarks.get(app.currentPage);
  const indicator = $('bookmark-indicator');
  indicator.hidden = !bookmarkName;
  indicator.textContent = bookmarkName ? `📌 ${bookmarkName}` : '';
  $('btn-bookmark-page').setAttribute('aria-pressed', bookmarkName ? 'true' : 'false');
  $('btn-bookmark-page').textContent = bookmarkName ? t('modifierLeSignet') : t('ajouterUnSignet');
  $('bookmark-count').textContent = app.bookmarks.size ? `(${app.bookmarks.size})` : '';
  const { reread } = countStates(app.states);
  $('reread-count').textContent = reread ? `(${reread})` : '';
  $('fs-page-label').textContent = `${app.currentPage} / ${app.doc.numPages}`
    + (bookmarkName ? ' 📌' : '')
    + (app.revision && app.revision.docId === app.doc.id
      ? t('revision', { index: app.revision.index + 1, total: app.revision.total }) : '');
  const canvasLabel = t('pageSurDe', { currentPage: app.currentPage, numPages: app.doc.numPages, title: app.doc.title, pageStatusLabel: pageStatusLabel(state) })
    + (bookmarkName ? t('signet', { bookmarkName: bookmarkName }) : '');
  $('page-canvas').dataset.baseLabel = canvasLabel;
  $('page-canvas').setAttribute('aria-label', canvasLabel);
  $('btn-zoom-in').disabled = zoom() >= ZOOM_MAX - 1e-9;
  $('btn-zoom-out').disabled = zoom() <= ZOOM_MIN + 1e-9;
  $('fs-zoom-in').disabled = zoom() >= ZOOM_MAX - 1e-9;
  $('fs-zoom-out').disabled = zoom() <= ZOOM_MIN + 1e-9;
  $('fs-prev').disabled = app.currentPage <= 1;
  $('fs-next').disabled = app.currentPage >= app.doc.numPages;
  updateRevisionUi();
}

// Écrit d'abord en base, puis en mémoire. Retourne true seulement
// si l'enregistrement a réellement réussi : les appelants ne doivent
// ni compter la page ni avancer en cas d'échec.
async function setPageState(page, state) {
  try {
    if (state) {
      await dbPutState(app.doc.id, page, state);
      app.states.set(page, state);
    } else {
      await dbDeleteState(app.doc.id, page);
      app.states.delete(page);
    }
  } catch (err) {
    console.error(err);
    toast(t('impossibleDEnregistrerLeStockageDeL'), 6000);
    updateReaderUi();
    return false;
  }
  updateReaderUi();
  return true;
}

async function markCurrentAsRead() {
  if (!app.doc || app.marking) return;
  app.marking = true;
  try {
    await markCurrentAsReadInner();
  } finally {
    app.marking = false;
  }
}

async function markCurrentAsReadInner() {
  const page = app.currentPage;
  const wasRead = app.states.get(page) === 'read';
  const wasComplete = firstUnreadPage(app.doc.numPages, app.states) === null;
  const saved = await setPageState(page, 'read');
  if (!saved) return; // ni comptage, ni avance (révision inchangée)

  // Révision des pages « à relire » : enchaîner directement sur la
  // suivante encore « à relire », sans repasser par la liste.
  if (app.revision && app.revision.docId === app.doc.id
      && app.revision.queue[app.revision.index] === page) {
    app.revision.done += 1;
    let nextIndex = app.revision.index + 1;
    while (nextIndex < app.revision.queue.length
        && app.states.get(app.revision.queue[nextIndex]) !== 'reread') {
      nextIndex += 1; // page déjà traitée entre-temps (plage, etc.)
    }
    if (nextIndex < app.revision.queue.length) {
      app.revision.index = nextIndex;
      updateRevisionUi();
      updateReaderUi();
      await goToPage(app.revision.queue[nextIndex]);
      return;
    }
    const { done, total } = app.revision;
    stopRevision();
    updateReaderUi();
    showRevisionSummary(done, total);
    return;
  }

  if (app.session && !wasRead) {
    app.session.done += 1;
    updateSessionUi();
  }

  const sessionDone = app.session && app.session.done >= app.session.target;
  const isLast = page >= app.doc.numPages;

  const nowComplete = firstUnreadPage(app.doc.numPages, app.states) === null;
  if (!isLast && app.currentPage === page) {
    await goToPage(page + 1);
    if (nowComplete && !wasComplete && !sessionDone) {
      toast(t('livreTermineToutesLesPagesSontLues'), 5000);
    }
  } else if (isLast) {
    updateReaderUi();
    if (!sessionDone && !wasRead) toast(t('dernierePageDuLivreBravo'), 4500);
  }

  if (sessionDone) {
    const { target } = app.session;
    app.session = null;
    updateSessionUi();
    const resume = firstUnreadPage(app.doc.numPages, app.states);
    $('session-title').textContent = t('sessionTerminee');
    $('session-summary-text').textContent = resume
      ? t('sessionPagesLues', { count: target }) +
        (isLast ? t('dernierePageBravo') : '') +
        t('tuReprendrasALaPageReposeToi', { page: resume })
      : t('sessionPagesLuesTermine', { count: target });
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
    const active = Boolean(app.session)
      && Number(chip.dataset.session) === (app.session.requested || app.session.target);
    chip.classList.toggle('active', active);
    chip.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  if (app.session) {
    progress.hidden = false;
    cancel.hidden = false;
    progress.textContent = t('session', { done: app.session.done, target: app.session.target });
  } else {
    progress.hidden = true;
    cancel.hidden = true;
  }
}

/* ---------- Révision des pages « à relire » (v1.5.0) ----------
   File figée au départ ; marquer une page comme lue enchaîne sur
   la suivante. Quitter ramène à la reprise normale (première page
   non lue) : la place de lecture linéaire n'est jamais perdue. */
function updateRevisionUi() {
  const bar = $('revision-bar');
  if (!bar) return;
  const active = Boolean(app.revision && app.doc
    && app.revision.docId === app.doc.id);
  bar.hidden = !active;
  if (active) {
    $('revision-label').textContent =
      t('revisionPageSurPageDuDocument', { index: app.revision.index + 1, total: app.revision.total, page: app.revision.queue[app.revision.index] });
  }
}

function stopRevision() {
  app.revision = null;
  updateRevisionUi();
}

async function startRevision(pages) {
  if (!app.doc || !pages.length) return;
  const hadSession = Boolean(app.session);
  if (hadSession) { app.session = null; updateSessionUi(); }
  app.revision = {
    docId: app.doc.id, queue: [...pages], index: 0,
    total: pages.length, done: 0,
  };
  updateRevisionUi();
  showView('reader');
  await goToPage(pages[0]);
  updateReaderUi();
  toast(t('revisionPagesARelire', { count: pages.length })
    + (hadSession ? t('petiteSessionArretee') : ''), 5500);
}

async function quitRevision() {
  if (!app.revision || !app.doc) return;
  stopRevision();
  const resume = firstUnreadPage(app.doc.numPages, app.states);
  if (resume && resume !== app.currentPage) await goToPage(resume);
  updateReaderUi();
  toast(resume
    ? t('revisionArreteeTuReprendsTaLectureNormale', { page: resume })
    : t('revisionArreteeToutesLesPagesSontLues'), 4500);
}

function showRevisionSummary(done, total) {
  const resume = firstUnreadPage(app.doc.numPages, app.states);
  const remaining = countStates(app.states).reread;
  $('session-title').textContent = t('revisionTerminee');
  $('session-summary-text').textContent =
    t('revisionPagesRelues', { count: done, total })
    + (remaining
      ? t('revisionResteARelire', { count: remaining })
      : t('ilNeResteAucunePageARelire'))
    + (resume
      ? t('tuReprendrasTaLectureNormaleALa', { page: resume })
      : t('etLeLivreEstTermineBravo'));
  const dialog = $('dialog-session');
  dialog.returnValue = '';
  dialog.showModal();
  dialog.onclose = async () => {
    if (dialog.returnValue === 'map') {
      renderMap();
      showView('map');
    } else if (dialog.returnValue === 'library') {
      exitFullscreen();
      renderLibrary();
      showView('library');
    } else if (resume && resume !== app.currentPage) {
      await goToPage(resume);
    }
  };
}

async function startSession(requested) {
  if (!app.doc) return;
  const hadRevision = Boolean(app.revision);
  if (hadRevision) stopRevision();
  if (app.session && (app.session.requested || app.session.target) === requested) {
    app.session = null;
    updateSessionUi();
    toast(t('sessionArreteeTaProgressionEstGardee'));
    return;
  }
  const { read, reread } = countStates(app.states);
  const unread = app.doc.numPages - read - reread;
  const remaining = unread + reread; // pages pouvant encore être marquées lues

  if (remaining <= 0) {
    app.session = null;
    updateSessionUi();
    toast(t('livreTermineToast'), 5500);
    return;
  }

  const target = Math.min(requested, remaining);
  const revisionNote = hadRevision ? t('revisionArretee') : '';
  app.session = { target, done: 0, requested };
  updateSessionUi();
  const resume = firstUnreadPage(app.doc.numPages, app.states);
  if (resume && resume !== app.currentPage) {
    await goToPage(resume);
  }

  if (unread === 0 && reread > 0) {
    toast(t('sessionRelecturePages', { count: target }), 5000);
  } else if (target < requested) {
    toast(t('sessionRestePages', { count: remaining })
      + t('sessionDePages', { count: target }) + revisionNote, 5000);
  } else {
    toast(t('petiteSessionPages', { count: target }) + revisionNote);
  }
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
    let start = Math.min(Math.max(1, Math.round(Number(from.value)) || 1), app.doc.numPages);
    let end = Math.min(Math.max(1, Math.round(Number(to.value)) || start), app.doc.numPages);
    if (end < start) [start, end] = [end, start];
    const state = dialog.returnValue === 'read' ? 'read' : null;
    const wasComplete = firstUnreadPage(app.doc.numPages, app.states) === null;
    try {
      await dbPutStatesRange(app.doc.id, start, end, state);
    } catch (err) {
      console.error(err);
      toast(t('impossibleDEnregistrerLaPlageLeStockage'), 6000);
      return;
    }
    for (let page = start; page <= end; page += 1) {
      if (state) app.states.set(page, state);
      else app.states.delete(page);
    }
    const nowComplete = state === 'read' && !wasComplete
      && firstUnreadPage(app.doc.numPages, app.states) === null;
    if (nowComplete) {
      if (app.session) { app.session = null; updateSessionUi(); }
      stopRevision();
      toast(t('livreTermineToutesLesPagesSontLues'), 5000);
    } else if (app.session || app.revision) {
      app.session = null;
      updateSessionUi();
      stopRevision();
      toast(start === end
        ? t(state ? 'pageMarqueeLueArret' : 'pageDemarqueeArret', { page: start })
        : t(state ? 'pagesMarqueesLuesArret' : 'pagesDemarqueesArret', { start, end }), 6000);
    } else {
      toast(start === end
        ? t(state ? 'pageMarqueeLue' : 'pageDemarquee', { page: start })
        : t(state ? 'pagesMarqueesLues' : 'pagesDemarquees', { start, end }));
    }
    updateReaderUi();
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
  $('count-unread').textContent = Math.max(0, app.doc.numPages - read - reread);
  $('count-bookmarks').textContent = app.bookmarks.size;
  const resume = firstUnreadPage(app.doc.numPages, app.states);
  $('btn-map-resume').textContent = resume ? t('reprendrePage', { page: resume }) : t('relireDepuisLeDebut');
  $('btn-map-resume').disabled = false;

  const container = $('map-groups');
  container.innerHTML = '';
  const GROUP = 50;
  for (let start = 1; start <= app.doc.numPages; start += GROUP) {
    const end = Math.min(start + GROUP - 1, app.doc.numPages);
    const heading = document.createElement('h3');
    heading.textContent = start === end ? t('pageNumero', { start: start }) : t('pages', { start: start, end: end });
    container.appendChild(heading);

    const grid = document.createElement('div');
    grid.className = 'map-grid';
    for (let page = start; page <= end; page += 1) {
      const state = app.states.get(page);
      const cell = document.createElement('button');
      const bookmarkName = app.bookmarks.get(page);
      cell.className = 'map-cell'
        + (state === 'read' ? ' is-read' : state === 'reread' ? ' is-reread' : '')
        + (page === app.currentPage ? ' is-current' : '')
        + (bookmarkName ? ' has-bookmark' : '');
      cell.textContent = page;
      if (page === app.currentPage) cell.setAttribute('aria-current', 'page');
      cell.setAttribute('aria-label',
        t('pageEtatAria', { page: page, pageStatusLabel: pageStatusLabel(state).replace(/^[✓🔖] /, '') })
        + (bookmarkName ? t('signet', { bookmarkName: bookmarkName }) : ''));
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
   Documents de référence : signets, recherche, à relire, sommaire
   Tout est local. L'index de recherche vit uniquement en mémoire,
   pour le livre ouvert, et disparaît à la fermeture/changement.
   ============================================================ */

let searchToken = 0;

function openReferenceDialog(title, { searchMode = false, bookmarkMode = false } = {}) {
  $('reference-title').textContent = title;
  $('search-form').hidden = !searchMode;
  $('bookmark-filter-form').hidden = !bookmarkMode;
  if (!bookmarkMode) $('bookmark-filter-input').value = '';
  $('reference-status').textContent = '';
  $('reference-list').innerHTML = '';
  $('btn-reference-bookmarks').hidden = true;
  $('btn-reference-reread').hidden = true;
  const dialog = $('dialog-reference');
  if (!dialog.open) dialog.showModal();
  if (searchMode) setTimeout(() => $('search-input').focus(), 50);
  return dialog;
}

function renderReferenceItems(items, emptyText) {
  const list = $('reference-list');
  list.innerHTML = '';
  if (!items.length) {
    const empty = document.createElement('p');
    empty.className = 'reference-empty';
    empty.textContent = emptyText;
    list.appendChild(empty);
    return;
  }
  for (const item of items) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'reference-item';
    if (item.depth) button.style.paddingLeft = `${14 + item.depth * 18}px`;
    const strong = document.createElement('strong');
    strong.textContent = item.title;
    strong.dir = 'auto';
    button.appendChild(strong);
    if (item.meta) {
      const meta = document.createElement('span');
      meta.className = 'ref-meta';
      meta.textContent = ` — ${item.meta}`;
      button.appendChild(meta);
    }
    if (item.excerpt) {
      const excerpt = document.createElement('span');
      excerpt.className = 'ref-excerpt';
      excerpt.dir = 'auto';
      excerpt.append(document.createTextNode(item.excerpt.before));
      const mark = document.createElement('mark');
      mark.textContent = item.excerpt.match;
      excerpt.appendChild(mark);
      excerpt.append(document.createTextNode(item.excerpt.after));
      button.appendChild(excerpt);
    }
    const excerptText = item.excerpt
      ? ` ${item.excerpt.before}${item.excerpt.match}${item.excerpt.after}` : '';
    button.setAttribute('aria-label',
      t('allerALaPage', { title: item.title, page: item.page, excerptText: excerptText }).slice(0, 400));
    button.addEventListener('click', async () => {
      $('dialog-reference').close();
      exitFullscreen();
      showView('reader');
      await goToPage(item.page, item.highlightQuery ? {
        highlight: {
          docId: app.doc.id,
          page: item.page,
          query: item.highlightQuery,
          count: item.count || 0,
        },
      } : {});
    });
    list.appendChild(button);
  }
}

// Filtre instantané de la liste des signets, par mot-clé du nom.
// Même normalisation que la recherche plein texte : casse et
// accents ignorés, diacritiques arabes ignorés. Plusieurs mots =
// tous doivent se retrouver dans le nom.
function renderBookmarksList() {
  const all = [...app.bookmarks.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([page, name]) => ({ title: name, meta: t('pageMeta', { page }), page }));
  const query = $('bookmark-filter-input').value.trim();
  const terms = normalizeForSearch(query).text.split(' ').filter(Boolean);
  const items = terms.length
    ? all.filter((item) => {
        const name = normalizeForSearch(item.title).text;
        return terms.every((term) => name.includes(term));
      })
    : all;
  $('btn-bookmark-filter-clear').hidden = !query;
  if (!all.length) {
    $('reference-status').textContent = '';
    renderReferenceItems([],
      t('aucunSignetPourLInstantOuvreUne'));
    return;
  }
  $('reference-status').textContent = terms.length
    ? t('signetsCorrespondent', { count: items.length, total: all.length, query })
    : t('signetsDansDocument', { count: all.length });
  renderReferenceItems(items,
    t('aucunSignetNeCorrespondAEssaieUn', { query: query }));
}

function openBookmarksList() {
  if (!app.doc) return;
  $('bookmark-filter-input').value = '';
  openReferenceDialog(t('signets'), { bookmarkMode: true });
  renderBookmarksList();
  // Avec beaucoup de signets, le champ est l'outil principal :
  // focus direct. Avec quelques signets, ne pas ouvrir le clavier :
  // showModal focaliserait le champ (premier élément focalisable),
  // on déplace donc le focus sur « Fermer ».
  if (app.bookmarks.size > 8) {
    setTimeout(() => $('bookmark-filter-input').focus(), 50);
  } else {
    setTimeout(() => $('btn-reference-close').focus(), 50);
  }
}

function openRereadList() {
  if (!app.doc) return;
  openReferenceDialog(t('pagesARelire'));
  const items = [...app.states.entries()]
    .filter(([, state]) => state === 'reread')
    .sort((a, b) => a[0] - b[0])
    .map(([page]) => {
      const bookmark = app.bookmarks.get(page);
      return {
        title: bookmark ? `📌 ${bookmark}` : t('page', { page: page }),
        meta: bookmark ? t('pageARelire', { page: page }) : t('aRelireMeta'),
        page,
      };
    });
  $('reference-status').textContent = items.length
    ? t('pagesARelireCount', { count: items.length })
    : '';
  const rereadBtn = $('btn-reference-reread');
  rereadBtn.hidden = !items.length;
  rereadBtn.textContent = items.length > 1
    ? t('relireCesPages') : t('relireCettePage');
  renderReferenceItems(items,
    t('aucunePageARelireMarqueUnePage'));
}

function openBookmarkDialog() {
  if (!app.doc) return;
  const page = app.currentPage;
  const existing = app.bookmarks.get(page);
  const dialog = $('dialog-bookmark');
  $('bookmark-dialog-title').textContent = existing ? t('modifierLeSignetTitre') : t('ajouterUnSignetTitre');
  $('bookmark-page-label').textContent = t('pageSurTitreSignet', { page: page, numPages: app.doc.numPages, title: app.doc.title });
  $('bookmark-name').value = existing || '';
  $('btn-bookmark-delete').hidden = !existing;
  dialog.returnValue = '';
  dialog.showModal();
  setTimeout(() => $('bookmark-name').select(), 50);
  dialog.onclose = async () => {
    if (!app.doc) return;
    if (dialog.returnValue === 'save') {
      const name = $('bookmark-name').value.trim().slice(0, 80) || t('page', { page: page });
      try {
        await dbPutBookmark(app.doc.id, page, name);
      } catch (err) {
        console.error(err);
        toast(t('impossibleDEnregistrerLeSignetLeStockage'), 6000);
        return;
      }
      app.bookmarks.set(page, name);
      updateReaderUi();
      if (!$('view-map').hidden) renderMap();
      toast(t('signetEnregistreALaPage', { name: name, page: page }));
    } else if (dialog.returnValue === 'delete') {
      try {
        await dbDeleteBookmark(app.doc.id, page);
      } catch (err) {
        console.error(err);
        toast(t('impossibleDeSupprimerLeSignetRienN'), 6000);
        return;
      }
      app.bookmarks.delete(page);
      updateReaderUi();
      if (!$('view-map').hidden) renderMap();
      toast(t('signetDeLaPageSupprime', { page: page }));
    }
  };
}

/* ---------- Sommaire intégré au document (outline) ---------- */

async function resolveOutlinePage(dest) {
  try {
    let explicit = dest;
    if (typeof dest === 'string') explicit = await app.pdf.getDestination(dest);
    if (!Array.isArray(explicit) || !explicit.length) return null;
    const ref = explicit[0];
    if (Number.isInteger(ref)) return ref + 1;
    const index = await app.pdf.getPageIndex(ref);
    return index + 1;
  } catch {
    return null;
  }
}

async function loadOutline() {
  const pdf = app.pdf;
  const docId = app.doc && app.doc.id;
  if (!pdf) return;
  try {
    const outline = await pdf.getOutline();
    if (!outline || !outline.length || app.pdf !== pdf) return;
    const flat = [];
    const walk = async (items, depth) => {
      for (const item of items || []) {
        if (flat.length >= 500) return;
        const page = await resolveOutlinePage(item.dest);
        if (page && page >= 1 && page <= app.doc.numPages) {
          flat.push({
            title: String(item.title || t('page', { page: page })).trim() || t('page', { page: page }),
            page,
            depth: Math.min(depth, 4),
          });
        }
        if (item.items && item.items.length) await walk(item.items, depth + 1);
      }
    };
    await walk(outline, 0);
    if (app.pdf !== pdf || !app.doc || app.doc.id !== docId) return;
    app.outline = flat;
  } catch (err) {
    console.warn('Sommaire PDF illisible :', err);
    if (app.pdf === pdf) app.outline = [];
  }
}

async function openOutlineList() {
  if (!app.doc) return;
  const docId = app.doc.id;
  // Le sommaire PDF se charge en arrière-plan : attendre sa fin
  // pour ne jamais annoncer à tort qu'il n'y en a pas.
  if (app.outlinePromise) {
    openReferenceDialog(t('sommaireDuDocument'));
    $('reference-status').textContent = t('lectureDuSommaireDuDocument');
    try { await app.outlinePromise; } catch { /* déjà journalisé */ }
    if (!app.doc || app.doc.id !== docId) return;
    if (!$('dialog-reference').open) return;
  }
  if (!app.outline.length) {
    openReferenceDialog(t('sommaireDuDocument'));
    renderReferenceItems([],
      t('ceDocumentNeContientPasDeSommaire'));
    $('btn-reference-bookmarks').hidden = false;
    return;
  }
  openReferenceDialog(t('sommaireDuDocument'));
  $('reference-status').textContent = t('entreesSommaire', { count: app.outline.length })
    + (app.outline.length >= 500 ? t('premieresEntreesAffichees') : '');
  renderReferenceItems(
    app.outline.map((item) => ({ ...item, meta: t('pageMeta', { page: item.page }) })),
    t('pasDeSommaireIntegre'));
}

/* ---------- Recherche plein texte locale ---------- */

// Normalisation insensible à la casse et aux accents, avec une
// correspondance vers les positions du texte original pour les
// extraits. Arabe : suppression des diacritiques (harakat, marques
// coraniques, tatweel, contrôles directionnels) et unification des
// variantes de lettres (إ أ آ ٱ → ا, ى → ي, ة → ه, ؤ → و, ئ → ي,
// hamza isolée ignorée). Les formes de présentation (U+FB50–FDFF,
// U+FE70–FEFF, dont les lam-alef) se décomposent en NFKD ; les
// ligatures religieuses sans décomposition Unicode (﷽ surtout,
// fréquent dans les versets cités) sont développées à la main.
const ARABIC_VARIANTS = {
  'إ': 'ا', 'أ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ٲ': 'ا', 'ٳ': 'ا',
  'ٵ': 'ا', 'ى': 'ي', 'ی': 'ي', 'ې': 'ي', 'ة': 'ه', 'ھ': 'ه',
  'ؤ': 'و', 'ئ': 'ي', 'ک': 'ك', 'ء': '',
};
const ARABIC_LIGATURES = {
  '﷽': 'بسم الله الرحمن الرحيم',
  'ﷲ': 'الله',
  'ﷺ': 'صلى الله عليه وسلم',
  'ﷻ': 'جل جلاله',
  'ﷴ': 'محمد',
};

function normalizeForSearch(text) {
  let normalized = '';
  const map = [];
  let originalIndex = 0;
  const chars = [...String(text || '')];
  const isArabic = (char) => char
    && /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(char);
  for (let i = 0; i < chars.length; i += 1) {
    const char = chars[i];
    const start = originalIndex;
    originalIndex += char.length;
    // Certains PDF arabes vocalisés livrent un espace entre chaque
    // lettre : entre deux caractères arabes, l'espace est ignoré
    // (la requête subit la même normalisation).
    if (/\s/u.test(char) && isArabic(normalized.slice(-1))) {
      let next = '';
      for (let j = i + 1; j < chars.length; j += 1) {
        if (!/\s/u.test(chars[j])) { next = chars[j]; break; }
      }
      if (isArabic(next)) continue;
    }
    const code = char.codePointAt(0);
    // Contrôles directionnels et marques invisibles (RLM/LRM,
    // embeddings, BOM, trait d'union conditionnel) : certains PDF
    // les insèrent dans les mots arabes, ils casseraient la
    // correspondance sans rien apporter.
    if ((code >= 0x200B && code <= 0x200F)
        || (code >= 0x202A && code <= 0x202E)
        || (code >= 0x2066 && code <= 0x2069)
        || code === 0xFEFF || code === 0x00AD) continue;
    if (ARABIC_LIGATURES[char]) {
      // Expansion d'un seul glyphe en plusieurs mots : chaque
      // caractère normalisé pointe sur le glyphe d'origine, pour
      // que l'extrait et le surlignage couvrent la ligature.
      for (const piece of ARABIC_LIGATURES[char]) {
        if (piece === ' ') continue; // espaces ignorés entre mots arabes
        normalized += ARABIC_VARIANTS[piece] ?? piece;
        map.push(start);
      }
      continue;
    }
    if (code < 128) { // chemin rapide ASCII, le cas le plus fréquent
      if (code === 32 || (code >= 9 && code <= 13)) {
        if (normalized && !normalized.endsWith(' ')) {
          normalized += ' ';
          map.push(start);
        }
      } else {
        normalized += char.toLowerCase();
        map.push(start);
      }
      continue;
    }
    if (char === 'ـ' // tatweel
        || (code >= 0x0610 && code <= 0x061A) // marques coraniques
        || (code >= 0x064B && code <= 0x065F) // harakat
        || code === 0x0670 // alef suscrit
        || code === 0x0674
        || (code >= 0x06D6 && code <= 0x06DC)
        || (code >= 0x06DF && code <= 0x06E4)
        || (code >= 0x06E7 && code <= 0x06E8)
        || (code >= 0x06EA && code <= 0x06ED)) continue;
    if (/\s/u.test(char)) {
      if (normalized && !normalized.endsWith(' ')) {
        normalized += ' ';
        map.push(start);
      }
      continue;
    }
    if (char in ARABIC_VARIANTS) {
      if (ARABIC_VARIANTS[char]) {
        normalized += ARABIC_VARIANTS[char];
        map.push(start);
      }
      continue;
    }
    const decomposed = char.normalize('NFKD').replace(/\p{M}/gu, '');
    for (const piece of decomposed) {
      // Certaines formes de présentation arabes se décomposent avec
      // un espace parasite (ex. shadda) : l'ignorer entre lettres arabes.
      if (/\s/u.test(piece) && isArabic(normalized.slice(-1))) continue;
      if (piece in ARABIC_VARIANTS && !ARABIC_VARIANTS[piece]) continue;
      const mapped = (ARABIC_VARIANTS[piece] || piece).toLowerCase();
      for (const out of mapped) {
        normalized += out;
        map.push(start);
      }
    }
  }
  if (normalized.endsWith(' ')) {
    normalized = normalized.slice(0, -1);
    map.pop();
  }
  return { text: normalized, map };
}

const ARABIC_CHAR_RE = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const hasArabic = (text) => ARABIC_CHAR_RE.test(text || '');

// Dans une ligne majoritairement latine (verset arabe cité dans un
// texte anglais, le cas d'un Tafsir traduit), les fragments arabes
// triés de gauche à droite sont en ordre VISUEL : le premier mot
// arabe est le plus à droite. On inverse chaque suite contiguë de
// fragments arabes (espaces intercalés admis) pour retrouver
// l'ordre logique. Sans cela, « بسم » extrait en glyphes séparés
// devient « مسب » et la recherche ne trouve rien.
function reorderArabicRuns(sortedItems) {
  const isArabicItem = (item) => {
    if (item.dir === 'rtl') return true;
    const str = item.str || '';
    const arabic = (str.match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
    const visible = str.replace(/\s/g, '').length;
    return arabic > 0 && arabic >= visible * 0.5;
  };
  const isSpaceItem = (item) => !/\S/.test(item.str || '');
  const out = [];
  let i = 0;
  while (i < sortedItems.length) {
    if (!isArabicItem(sortedItems[i])) {
      out.push(sortedItems[i]);
      i += 1;
      continue;
    }
    let j = i;
    let lastArabic = i;
    while (j < sortedItems.length
        && (isArabicItem(sortedItems[j]) || isSpaceItem(sortedItems[j]))) {
      if (isArabicItem(sortedItems[j])) lastArabic = j;
      j += 1;
    }
    out.push(...sortedItems.slice(i, lastArabic + 1).reverse());
    i = lastArabic + 1;
  }
  return out;
}

// Positions des occurrences du terme normalisé dans un texte
// normalisé. Repli arabe : certains PDF livrent l'arabe en ordre
// visuel inversé jusque dans un même fragment (« مسب » pour
// « بسم ») ; si la forme directe ne donne rien sur la page et que
// la requête contient de l'arabe, on cherche la requête inversée.
// Jamais pour le latin, et jamais en plus des résultats directs
// de la même page : pas d'occurrences inventées.
function findOccurrences(normalizedText, needle) {
  const scan = (term) => {
    const positions = [];
    let from = 0;
    while (true) {
      const at = normalizedText.indexOf(term, from);
      if (at < 0) break;
      positions.push(at);
      from = at + Math.max(1, term.length);
    }
    return positions;
  };
  const direct = scan(needle);
  if (direct.length || !hasArabic(needle) || needle.length < 2) {
    return { positions: direct, reversed: false };
  }
  const reversedNeedle = [...needle].reverse().join('');
  if (reversedNeedle === needle) return { positions: [], reversed: false };
  return { positions: scan(reversedNeedle), reversed: true };
}

function extractPageText(textContent) {
  const items = (textContent.items || [])
    .filter((item) => item && typeof item.str === 'string');
  if (!items.length) return '';
  // Sans géométrie exploitable : concaténation simple.
  if (!items.some((item) => Array.isArray(item.transform))) {
    return items.map((item) => item.str).join(' ')
      .replace(/[ \t]+/g, ' ').trim();
  }
  // Regrouper par ligne (coordonnée y), puis remettre chaque ligne
  // dans l'ordre logique : croissant en LTR, décroissant en RTL
  // (arabe), car PDF.js livre souvent les glyphes en ordre visuel.
  const lines = [];
  for (const item of items) {
    const y = item.transform[5] || 0;
    const height = Math.abs(item.height || item.transform[3] || 10) || 10;
    let line = lines.find((candidate) =>
      Math.abs(candidate.y - y) <= Math.max(2, height * 0.5));
    if (!line) {
      line = { y, items: [] };
      lines.push(line);
    }
    line.items.push(item);
  }
  lines.sort((a, b) => b.y - a.y);
  const renderedLines = lines.map((line) => {
    const arabicChars = line.items.reduce((sum, item) =>
      sum + (item.str.match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length, 0);
    const totalChars = line.items.reduce((sum, item) => sum + item.str.length, 0);
    const rtl = arabicChars > totalChars * 0.35;
    let sorted = [...line.items].sort((a, b) => rtl
      ? (b.transform[4] || 0) - (a.transform[4] || 0)
      : (a.transform[4] || 0) - (b.transform[4] || 0));
    // Ligne latine : les suites arabes y sont en ordre visuel.
    if (!rtl) sorted = reorderArabicRuns(sorted);
    let text = '';
    let previous = null;
    for (const item of sorted) {
      if (previous && text && !/\s$/.test(text) && !/^\s/.test(item.str)) {
        const height = Math.abs(item.height || item.transform[3] || 10) || 10;
        const gap = rtl
          ? (previous.transform[4] || 0)
            - ((item.transform[4] || 0) + (item.width || 0))
          : (item.transform[4] || 0)
            - ((previous.transform[4] || 0) + (previous.width || 0));
        if (gap > Math.max(2, height * 0.28)) text += ' ';
      }
      text += item.str;
      previous = item;
    }
    return text.replace(/[ \t]+/g, ' ').trim();
  }).filter(Boolean);
  return renderedLines.join('\n').trim();
}

/* ---------- Surlignage des occurrences sur la page ----------
   Même reconstruction de texte que extractPageText, mais en gardant
   la provenance de chaque caractère (fragment PDF.js + position
   dans le fragment) pour retrouver la géométrie des occurrences
   et les surligner sur la page elle-même. Tout reste local. */

function buildPageGeometry(textContent) {
  const items = (textContent.items || [])
    .filter((item) => item && typeof item.str === 'string');
  const tokensOf = (item) => {
    const tokens = [];
    for (let idx = 0; idx < item.str.length; idx += 1) {
      tokens.push({ ch: item.str[idx], item, idx });
    }
    return tokens;
  };
  const collapseAndTrim = (tokens) => {
    const collapsed = [];
    for (const token of tokens) {
      if ((token.ch === ' ' || token.ch === '\t')
          && collapsed.length
          && (collapsed[collapsed.length - 1].ch === ' '
            || collapsed[collapsed.length - 1].ch === '\t')) continue;
      collapsed.push(token);
    }
    let start = 0;
    let end = collapsed.length;
    while (start < end && /\s/.test(collapsed[start].ch)) start += 1;
    while (end > start && /\s/.test(collapsed[end - 1].ch)) end -= 1;
    return collapsed.slice(start, end);
  };

  let tokens;
  if (!items.some((item) => Array.isArray(item.transform))) {
    tokens = [];
    items.forEach((item, i) => {
      if (i) tokens.push({ ch: ' ', item: null, idx: -1 });
      tokens.push(...tokensOf(item));
    });
    tokens = collapseAndTrim(tokens);
  } else {
    const lines = [];
    for (const item of items) {
      const y = item.transform[5] || 0;
      const height = Math.abs(item.height || item.transform[3] || 10) || 10;
      let line = lines.find((candidate) =>
        Math.abs(candidate.y - y) <= Math.max(2, height * 0.5));
      if (!line) {
        line = { y, items: [] };
        lines.push(line);
      }
      line.items.push(item);
    }
    lines.sort((a, b) => b.y - a.y);
    tokens = [];
    for (const line of lines) {
      const arabicChars = line.items.reduce((sum, item) =>
        sum + (item.str.match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length, 0);
      const totalChars = line.items.reduce((sum, item) => sum + item.str.length, 0);
      const rtl = arabicChars > totalChars * 0.35;
      let sorted = [...line.items].sort((a, b) => rtl
        ? (b.transform[4] || 0) - (a.transform[4] || 0)
        : (a.transform[4] || 0) - (b.transform[4] || 0));
      // Ligne latine : les suites arabes y sont en ordre visuel.
      if (!rtl) sorted = reorderArabicRuns(sorted);
      const lineTokens = [];
      let previous = null;
      for (const item of sorted) {
        if (previous && lineTokens.length
            && !/\s$/.test(lineTokens[lineTokens.length - 1].ch)
            && !/^\s/.test(item.str)) {
          const height = Math.abs(item.height || item.transform[3] || 10) || 10;
          const gap = rtl
            ? (previous.transform[4] || 0)
              - ((item.transform[4] || 0) + (item.width || 0))
            : (item.transform[4] || 0)
              - ((previous.transform[4] || 0) + (previous.width || 0));
          if (gap > Math.max(2, height * 0.28)) {
            lineTokens.push({ ch: ' ', item: null, idx: -1 });
          }
        }
        lineTokens.push(...tokensOf(item));
        previous = item;
      }
      const cleaned = collapseAndTrim(lineTokens);
      if (!cleaned.length) continue;
      if (tokens.length) tokens.push({ ch: '\n', item: null, idx: -1 });
      tokens.push(...cleaned);
    }
    tokens = collapseAndTrim(tokens);
  }

  const text = tokens.map((token) => token.ch).join('');
  const segments = [];
  tokens.forEach((token, position) => {
    if (!token.item) return;
    const last = segments[segments.length - 1];
    if (last && last.item === token.item
        && last.end === position
        && last.itemEnd === token.idx) {
      last.end = position + 1;
      last.itemEnd = token.idx + 1;
    } else {
      segments.push({
        start: position, end: position + 1,
        item: token.item, itemStart: token.idx, itemEnd: token.idx + 1,
      });
    }
  });
  return { text, segments, styles: textContent.styles || {} };
}

let measureCtx = null;
function measureRatio(text, whole, font) {
  if (!whole) return 0;
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  measureCtx.font = font;
  const total = measureCtx.measureText(whole).width;
  if (!total) return whole.length ? text.length / whole.length : 0;
  return measureCtx.measureText(text).width / total;
}

// Rectangle (pixels CSS, relatif au coin haut-gauche de la page)
// d'un morceau [charStart, charEnd) d'un fragment de texte.
function fragmentRect(item, charStart, charEnd, viewport, styles) {
  if (!Array.isArray(item.transform)) return null;
  const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
  const fontHeight = Math.hypot(tx[2], tx[3])
    || Math.abs(item.height || 10) * viewport.scale;
  if (!fontHeight) return null;
  const style = styles[item.fontName] || {};
  const ascent = Math.min(Math.max(style.ascent ?? 0.8, 0.5), 1.0);
  const descent = Math.max(Math.min(style.descent ?? -0.25, -0.05), -0.35);
  const itemWidth = Math.abs(item.width || 0) * viewport.scale;
  const font = `${fontHeight}px ${style.fontFamily || 'sans-serif'}`;
  const rtl = item.dir === 'rtl';
  let leftRatio = measureRatio(item.str.slice(0, charStart), item.str, font);
  let rightRatio = measureRatio(item.str.slice(0, charEnd), item.str, font);
  if (rtl) {
    const mirroredLeft = 1 - rightRatio;
    rightRatio = 1 - leftRatio;
    leftRatio = mirroredLeft;
  }
  const alongStart = leftRatio * itemWidth;
  const alongEnd = Math.max(alongStart + 2, rightRatio * itemWidth);
  // Directions du texte dans le viewport (gère les pages pivotées).
  const ux = tx[0] / fontHeight;
  const uy = tx[1] / fontHeight;
  const vx = tx[2] / fontHeight;
  const vy = tx[3] / fontHeight;
  const corner = (along, up) => [
    tx[4] + ux * along + vx * up,
    tx[5] + uy * along + vy * up,
  ];
  const corners = [
    corner(alongStart, ascent * fontHeight),
    corner(alongEnd, ascent * fontHeight),
    corner(alongStart, descent * fontHeight),
    corner(alongEnd, descent * fontHeight),
  ];
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return {
    left, top,
    width: Math.max(2, Math.max(...xs) - left),
    height: Math.max(2, Math.max(...ys) - top),
  };
}

// Rectangles de toutes les occurrences du terme sur la page,
// groupés par occurrence (un terme peut couvrir plusieurs
// fragments, surtout en arabe où chaque glyphe est un fragment).
async function computeHighlightRects(page, query, cssScale) {
  const needle = normalizeForSearch(query).text;
  if (!needle) return [];
  const textContent = await page.getTextContent();
  const geometry = buildPageGeometry(textContent);
  const normalized = normalizeForSearch(geometry.text);
  const viewport = page.getViewport({ scale: cssScale });
  const occurrences = [];
  const found = findOccurrences(normalized.text, needle);
  for (const at of found.positions) {
    const start = normalized.map[at] ?? 0;
    let end = (normalized.map[at + needle.length - 1] ?? start) + 1;
    // Inclure les diacritiques finaux du dernier caractère
    // (arabe vocalisé : la voyelle fait partie du mot affiché).
    while (end < geometry.text.length
        && !/\s/.test(geometry.text[end])
        && normalizeForSearch(geometry.text[end]).text === '') end += 1;
    const rects = [];
    for (const segment of geometry.segments) {
      if (segment.end <= start || segment.start >= end) continue;
      const pieceStart = Math.max(start, segment.start);
      const pieceEnd = Math.min(end, segment.end);
      const rect = fragmentRect(
        segment.item,
        segment.itemStart + (pieceStart - segment.start),
        segment.itemStart + (pieceEnd - segment.start),
        viewport, geometry.styles);
      if (rect) rects.push(rect);
    }
    if (rects.length) occurrences.push(mergeRects(rects));
  }
  return occurrences;
}

// Fusionne les rectangles voisins d'une même ligne (fragments
// adjacents d'un même mot) en un seul surlignage lisible.
function mergeRects(rects) {
  const sorted = [...rects].sort((a, b) =>
    (a.top - b.top) || (a.left - b.left));
  const merged = [];
  for (const rect of sorted) {
    const last = merged[merged.length - 1];
    const sameLine = last
      && Math.abs((last.top + last.height / 2) - (rect.top + rect.height / 2))
        < Math.max(last.height, rect.height) * 0.6;
    const gap = last ? rect.left - (last.left + last.width) : Infinity;
    if (sameLine && gap < Math.max(8, rect.height * 0.7)
        && rect.left + rect.width > last.left - Math.max(8, rect.height * 0.7)) {
      const left = Math.min(last.left, rect.left);
      const top = Math.min(last.top, rect.top);
      last.width = Math.max(last.left + last.width, rect.left + rect.width) - left;
      last.height = Math.max(last.top + last.height, rect.top + rect.height) - top;
      last.left = left;
      last.top = top;
    } else {
      merged.push({ ...rect });
    }
  }
  return merged;
}

function clearSearchHighlight() {
  app.highlight = null;
  const layer = $('highlight-layer');
  if (layer) layer.innerHTML = '';
  document.querySelectorAll('.derived-highlight').forEach((mark) => {
    mark.replaceWith(document.createTextNode(mark.textContent));
  });
  const banner = $('search-banner');
  if (banner) banner.hidden = true;
}

function updateSearchBanner(count) {
  const banner = $('search-banner');
  if (!app.highlight) {
    banner.hidden = true;
    return;
  }
  banner.hidden = false;
  const label = $('search-banner-text');
  label.textContent = '';
  const query = document.createElement('bdi');
  query.textContent = app.highlight.query;
  label.append(t('searchBannerBefore'), query, count > 0
    ? t('searchBannerOccurrences', { count })
    : t('pageSurlignageIndisponibleSurCettePage', { page: app.highlight.page }));
}

async function drawSearchHighlights(page, cssScale, token) {
  const layer = $('highlight-layer');
  layer.innerHTML = '';
  if (!app.highlight || !app.doc
      || app.highlight.docId !== app.doc.id
      || app.highlight.page !== app.currentPage) {
    updateSearchBanner(0);
    return;
  }
  let occurrences = [];
  try {
    occurrences = await computeHighlightRects(page, app.highlight.query, cssScale);
  } catch (err) {
    // Texte dégradé : saut à la page sans surlignage, sans erreur.
    console.warn('Surlignage indisponible sur cette page :', err);
    occurrences = [];
  }
  if (token !== app.renderToken || !app.highlight) return;
  occurrences.forEach((rects, occurrenceIndex) => {
    for (const rect of rects) {
      const el = document.createElement('div');
      el.className = 'search-highlight'
        + (occurrenceIndex === 0 ? ' is-first' : '');
      el.style.left = `${Math.max(0, rect.left - 2)}px`;
      el.style.top = `${rect.top}px`;
      el.style.width = `${rect.width + 4}px`;
      el.style.height = `${rect.height}px`;
      layer.appendChild(el);
    }
  });
  app.highlight.count = occurrences.length;
  updateSearchBanner(occurrences.length);
  const canvas = $('page-canvas');
  const baseLabel = canvas.dataset.baseLabel
    || (canvas.getAttribute('aria-label') || '')
      .replace(/, recherche «[^»]*», \d+ occurrences? surlignées?$/, '');
  if (occurrences.length) {
    canvas.setAttribute('aria-label',
      t('searchAriaOccurrences',
        { baseLabel, query: app.highlight.query, count: occurrences.length }));
  }
  if (app.highlight.scrollPending && occurrences.length
      && occurrences[0].length) {
    const first = occurrences[0][0];
    const scroll = $('page-scroll');
    const wrap = $('page-wrap');
    const targetTop = wrap.offsetTop + first.top
      - scroll.clientHeight * 0.35;
    const targetLeft = wrap.offsetLeft + first.left + first.width / 2
      - scroll.clientWidth / 2;
    scroll.scrollTop = Math.max(0, targetTop);
    scroll.scrollLeft = Math.max(0, targetLeft);
  }
  app.highlight.scrollPending = false;
}

// Surlignage dans une page HTML dérivée : mêmes normalisation et
// occurrences que le PDF, <mark> dans les nœuds texte.
function drawDerivedHighlights(token) {
  const article = $('derived-page');
  if (!app.highlight || !app.doc
      || app.highlight.docId !== app.doc.id
      || app.highlight.page !== app.currentPage) {
    updateSearchBanner(0);
    return;
  }
  const needle = normalizeForSearch(app.highlight.query).text;
  if (!needle) { updateSearchBanner(0); return; }
  // Texte concaténé avec provenance par nœud ; un saut de ligne
  // virtuel sépare les blocs pour ne pas coller deux paragraphes.
  const segments = [];
  let text = '';
  const blockTags = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'LI', 'BLOCKQUOTE', 'PRE', 'TR', 'DT', 'DD', 'FIGCAPTION']);
  const walk = (node) => {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        if (child.textContent) {
          segments.push({ node: child, start: text.length });
          text += child.textContent;
        }
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        if (child.tagName === 'BR') { text += '\n'; continue; }
        walk(child);
        if (blockTags.has(child.tagName) && !text.endsWith('\n')) text += '\n';
      }
    }
  };
  walk(article);
  const normalized = normalizeForSearch(text);
  const found = findOccurrences(normalized.text, needle);
  const ranges = found.positions.map((at) => ({
    start: normalized.map[at] ?? 0,
    end: (normalized.map[at + needle.length - 1] ?? 0) + 1,
  }));
  // Envelopper de la fin vers le début pour ne pas décaler les positions.
  [...ranges].reverse().forEach((range, reverseIndex) => {
    const occurrenceIndex = ranges.length - 1 - reverseIndex;
    const overlapping = segments.filter((seg) =>
      seg.start < range.end
      && seg.start + seg.node.textContent.length > range.start);
    [...overlapping].reverse().forEach((seg) => {
      const nodeText = seg.node.textContent;
      const from = Math.max(0, range.start - seg.start);
      const to = Math.min(nodeText.length, range.end - seg.start);
      if (to <= from) return;
      let target = seg.node;
      if (to < nodeText.length) target.splitText(to);
      if (from > 0) target = target.splitText(from);
      const mark = document.createElement('mark');
      mark.className = 'search-highlight derived-highlight'
        + (occurrenceIndex === 0 ? ' is-first' : '');
      target.parentNode.insertBefore(mark, target);
      mark.appendChild(target);
    });
  });
  if (token !== app.renderToken) return;
  app.highlight.count = ranges.length;
  updateSearchBanner(ranges.length);
  if (app.highlight.scrollPending && ranges.length) {
    const first = article.querySelector('.derived-highlight.is-first')
      || article.querySelector('.derived-highlight');
    if (first) {
      const scroll = $('page-scroll');
      const top = first.offsetTop - scroll.clientHeight * 0.35;
      scroll.scrollTop = Math.max(0, top);
    }
  }
  app.highlight.scrollPending = false;
}

function cancelSearchIndex() {
  searchToken += 1;
  if (app.searchIndex && !app.searchIndex.complete) {
    app.searchIndex.cancelled = true;
  }
  const wrap = $('search-progress-wrap');
  if (wrap) wrap.hidden = true;
}

function updateSearchProgress(index) {
  if (!index || !app.doc || index.docId !== app.doc.id) return;
  const wrap = $('search-progress-wrap');
  if (index.complete || index.cancelled) {
    wrap.hidden = true;
    return;
  }
  wrap.hidden = false;
  const percent = app.doc.numPages
    ? Math.round((index.indexed / app.doc.numPages) * 100) : 100;
  $('search-progress').setAttribute('aria-valuenow', String(percent));
  $('search-progress-fill').style.width = `${percent}%`;
  $('search-progress-label').textContent =
    t('searchProgressPages', { count: index.indexed, total: app.doc.numPages });
}

function ensureSearchIndex() {
  if (app.searchIndex && app.doc && app.searchIndex.docId === app.doc.id
      && !app.searchIndex.cancelled) {
    return app.searchIndex;
  }
  const pdf = app.pdf;
  const doc = app.doc;
  const derived = docFormat(doc) !== 'pdf' ? app.derivedPages : null;
  const token = ++searchToken;
  const index = {
    docId: doc.id,
    pages: new Map(),
    indexed: 0,
    totalChars: 0,
    arabicChars: 0,
    puaChars: 0,
    complete: false,
    cancelled: false,
    failedPages: 0,
    promise: null,
  };
  app.searchIndex = index;
  if (derived) {
    // Pages dérivées : le texte est déjà là, index immédiat.
    for (const page of derived) {
      const normalized = normalizeForSearch(page.text || '');
      index.pages.set(page.page, {
        original: page.text || '', normalized: normalized.text, map: normalized.map,
      });
      index.totalChars += (page.text || '').replace(/\s/g, '').length;
      index.arabicChars +=
        ((page.text || '').match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
      index.indexed += 1;
    }
    index.complete = true;
    index.promise = Promise.resolve(index);
    return index;
  }
  index.promise = (async () => {
    let nextPage = 1;
    const worker = async () => {
      while (true) {
        if (index.cancelled || token !== searchToken || app.pdf !== pdf) {
          index.cancelled = true;
          return;
        }
        const pageNumber = nextPage;
        nextPage += 1;
        if (pageNumber > doc.numPages) return;
        try {
          const page = await pdf.getPage(pageNumber);
          const textContent = await page.getTextContent();
          const text = extractPageText(textContent);
          const normalized = normalizeForSearch(text);
          index.pages.set(pageNumber, {
            original: text, normalized: normalized.text, map: normalized.map,
          });
          index.totalChars += text.replace(/\s/g, '').length;
          index.arabicChars +=
            (text.match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
          // Glyphes sans correspondance Unicode : zone à usage privé,
          // NUL ou caractère de remplacement (police arabe sans table
          // ToUnicode exploitable pour ces glyphes).
          index.puaChars +=
            (text.match(/[\uE000-\uF8FF\u0000\uFFFD]/g) || []).length;
          if (page.cleanup) page.cleanup();
        } catch (err) {
          if (index.cancelled || token !== searchToken) return;
          console.warn(`Texte page ${pageNumber} illisible :`, err);
          index.failedPages += 1;
          index.pages.set(pageNumber, { original: '', normalized: '', map: [] });
        }
        index.indexed += 1;
        updateSearchProgress(index);
        // Respirer régulièrement : la lecture ne doit jamais bloquer.
        if (index.indexed % 6 === 0) {
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      }
    };
    // Trois pages en parallèle : PDF.js travaille dans son worker,
    // l'interface reste fluide et l'annulation reste immédiate.
    await Promise.all([worker(), worker(), worker()]);
    index.complete = !index.cancelled && index.indexed >= doc.numPages;
    updateSearchProgress(index);
    return index;
  })();
  return index;
}

function searchInIndex(index, query) {
  const needle = normalizeForSearch(query).text;
  if (!needle) return [];
  const results = [];
  for (const [page, entry] of [...index.pages.entries()].sort((a, b) => a[0] - b[0])) {
    const found = findOccurrences(entry.normalized, needle);
    const count = found.positions.length;
    if (!count) continue;
    const firstAt = found.positions[0];
    const start = entry.map[firstAt] ?? 0;
    const end = (entry.map[firstAt + needle.length - 1] ?? start) + 1;
    const contextStart = Math.max(0, start - 70);
    const contextEnd = Math.min(entry.original.length, end + 90);
    const rawMatch = entry.original.slice(start, end);
    results.push({
      title: t('page', { page: page }),
      meta: t('occurrencesMeta', { count }),
      page,
      count,
      excerpt: {
        before: (contextStart > 0 ? '…' : '') + entry.original.slice(contextStart, start),
        // Arabe extrait en ordre visuel : remettre le mot en ordre
        // logique dans l'extrait pour qu'il se lise normalement.
        match: found.reversed ? [...rawMatch].reverse().join('') : rawMatch,
        after: entry.original.slice(end, contextEnd)
          + (contextEnd < entry.original.length ? '…' : ''),
      },
    });
  }
  return results;
}

async function runSearch(query) {
  if (!app.doc) return;
  const clean = String(query || '').trim();
  if (docFormat(app.doc) === 'images') {
    openReferenceDialog('🔍 Rechercher');
    $('reference-status').textContent = '';
    renderReferenceItems([],
      t('ceLivreEstComposeDImagesDe'));
    return;
  }
  openReferenceDialog('🔍 Rechercher', { searchMode: true });
  if (!clean) {
    $('reference-status').textContent =
      t('ecrisUnMotOuUneExpressionPar');
    renderReferenceItems([], t('laRechercheCouvreToutLeDocumentSans'));
    return;
  }
  const index = ensureSearchIndex();
  updateSearchProgress(index);
  if (!index.complete) {
    $('reference-status').textContent =
      t('lectureDuTexteEnCoursLesResultats');
    renderReferenceItems([], t('lectureDuTexteEnCours'));
  }
  await index.promise;
  if (!app.doc || index.docId !== app.doc.id) return;
  updateSearchProgress(index);

  if (index.complete && index.totalChars < 20) {
    $('reference-status').textContent = '';
    renderReferenceItems([],
      t('ceDocumentNeContientPasDeTexte'));
    return;
  }

  const results = searchInIndex(index, clean);
  const total = results.reduce((sum, r) => sum + r.count, 0);
  if (index.cancelled) {
    $('reference-status').textContent =
      t('searchInterrupted', { count: index.indexed, total: app.doc.numPages, query: clean });
  } else {
    $('reference-status').textContent = results.length
      ? t('searchOccurrences', { count: total })
        + t('searchOccurrencesSurPages', { count: results.length, query: clean })
      : t('aucunResultatPourDansCeDocument', { query: clean });
  }
  let emptyMessage =
    t('aucunePageNeContientEssaieUnMot', { query: clean });
  if (!results.length && hasArabic(clean)) {
    if (index.complete && index.arabicChars === 0 && index.puaChars > 10) {
      emptyMessage = t('lArabeDeCeDocumentNEst');
    } else if (index.complete && index.puaChars > 10) {
      emptyMessage = t('aucunePageNeContientEtUnePartie', { query: clean });
    } else if (index.complete && index.arabicChars === 0) {
      emptyMessage = t('arabeEnImageNonRecherchable');
    } else {
      emptyMessage = t('aucunePageNeContientLesVoyellesHarakat', { query: clean });
    }
  }
  renderReferenceItems(
    results.slice(0, 200).map((r) => ({ ...r, highlightQuery: clean })),
    emptyMessage);
  if (results.length > 200) {
    $('reference-status').textContent += t('premieresPagesAffichees');
  }
  if (index.failedPages > 0) {
    $('reference-status').textContent +=
      t('searchFailedPages', { count: index.failedPages });
  }
}

function openSearch() {
  if (!app.doc) return;
  const query = $('search-input').value;
  if (query.trim() && app.searchIndex && app.searchIndex.complete) {
    runSearch(query);
  } else {
    openReferenceDialog('🔍 Rechercher', { searchMode: true });
    $('reference-status').textContent =
      t('ecrisUnMotOuUneExpressionPar');
    renderReferenceItems([], t('laRechercheCouvreToutLeDocumentSans'));
  }
}


/* ============================================================
   Plein écran (natif si possible, sinon immersif)
   ============================================================ */

const stage = () => $('reader-stage');
const isNativeFullscreen = () => Boolean(document.fullscreenElement);
const isImmersive = () => document.body.classList.contains('immersive');
const isFullscreenLike = () => isNativeFullscreen() || isImmersive();

function hideFsControls() {
  const controls = $('fs-controls');
  controls.classList.add('hidden');
  controls.inert = true;
  clearTimeout(app.fsHideTimer);
}
function showFsControls(autoHide = true) {
  const controls = $('fs-controls');
  controls.hidden = false;
  controls.inert = false;
  controls.classList.remove('hidden');
  clearTimeout(app.fsHideTimer);
  if (autoHide) {
    app.fsHideTimer = setTimeout(hideFsControls, 2800);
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
  setTimeout(() => renderCurrentPage(), 120);
}

async function exitFullscreen() {
  document.body.classList.remove('immersive');
  $('fs-controls').hidden = true;
  clearTimeout(app.fsHideTimer);
  if (isNativeFullscreen()) {
    await document.exitFullscreen().catch(() => {});
  }
  setTimeout(() => renderCurrentPage(), 120);
}

document.addEventListener('fullscreenchange', () => {
  if (isNativeFullscreen()) {
    showFsControls();
  } else if (!isImmersive()) {
    $('fs-controls').hidden = true;
  }
  setTimeout(() => renderCurrentPage(), 120);
});


/* ============================================================
   Sauvegarde et restauration de la progression
   Format JSON : aucun document, seulement titres, nombres de pages,
   empreintes SHA-256, états de pages, signets et dernière page.
   Réassociation prioritaire par empreinte exacte, repli titre
   normalisé + nombre de pages pour les anciennes sauvegardes.
   ============================================================ */

const normalizeTitle = (title) => String(title || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/\s+/g, ' ').trim();

// Empreinte SHA-256 du document : identifie le document à coup sûr lors
// d'une restauration, même si deux livres portent le même titre et
// le même nombre de pages. Calculée localement, jamais envoyée.
const SHA256_RE = /^[0-9a-f]{64}$/;
async function sha256Hex(buffer) {
  if (!crypto.subtle) return null;
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
}
// Documents importés avant la v1.2.4 : empreinte calculée paresseusement
// au premier besoin (export ou restauration), puis mémorisée.
async function ensureDocSha(doc) {
  if (doc.sha256 && SHA256_RE.test(doc.sha256)) return doc.sha256;
  if (!doc.blob) return null; // livre d'images : empreinte d'ensemble déjà calculée
  try {
    const buffer = await doc.blob.arrayBuffer();
    const sha = await sha256Hex(buffer);
    if (sha) {
      doc.sha256 = sha;
      // Empreinte mémorisée dans docMeta : ne pas réécrire le Blob.
      await dbPutDocMeta(doc.id, { sha256: sha }).catch(() => {});
    }
    return sha;
  } catch {
    return null;
  }
}

const LAST_BACKUP_KEY = 'lppp-last-backup-at';
// Compteur local au moment du dernier export (pages marquées +
// signets) : sert uniquement au rappel doux ci-dessous, sur cet
// appareil, sans aucun envoi. Absent (anciens utilisateurs) =
// pas de rappel d'avancement, comportement historique conservé.
const LAST_BACKUP_PROGRESS_KEY = 'lppp-last-backup-progress';
const BACKUP_REMINDER_THRESHOLD = 25;
function lastBackupAt() {
  try {
    const v = Number(localStorage.getItem(LAST_BACKUP_KEY));
    return v > 0 ? v : null;
  } catch { return null; }
}
function lastBackupProgress() {
  try {
    const raw = localStorage.getItem(LAST_BACKUP_PROGRESS_KEY);
    if (raw === null) return null;
    const v = Number(raw);
    return Number.isFinite(v) && v >= 0 ? v : null;
  } catch { return null; }
}
function updateBackupCard(hasProgress, progressCount = null) {
  const el = $('backup-last');
  const completeEl = $('backup-complete-last');
  const fmt = (ts) => new Intl.DateTimeFormat(LOCALE_TAG,
    { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(ts));
  const completeAt = lastCompleteBackupAt();
  if (completeEl) {
    completeEl.textContent = completeAt
      ? t('derniereSauvegardeComplete', { date: fmt(completeAt) })
      : t('aucuneSauvegardeCompleteExporteePourLeMoment');
  }
  if (!el) return;
  const at = lastBackupAt();
  // Une sauvegarde complète de TOUS les documents protège aussi la
  // progression : le rappel tient compte de la plus récente des deux.
  const effectiveAt = Math.max(at || 0, lastCompleteAllAt() || 0) || null;
  if (!effectiveAt) {
    el.textContent = hasProgress
      ? t('aucuneSauvegardeExporteePourLeMomentSi')
      : t('aucuneSauvegardeExporteePourLeMoment');
  } else if (hasProgress && Date.now() - effectiveAt > 30 * 24 * 3600 * 1000) {
    el.textContent = t('derniereSauvegardeElleDateDePlusD', { date: fmt(effectiveAt) });
  } else if (hasProgress && progressCount !== null
      && lastBackupProgress() !== null
      && progressCount - lastBackupProgress() >= BACKUP_REMINDER_THRESHOLD) {
    const advanced = progressCount - lastBackupProgress();
    el.textContent = t('derniereSauvegardeTaProgressionABienAvance', { date: fmt(effectiveAt), progress: advanced });
  } else if (at) {
    el.textContent = t('derniereSauvegardeDeLaProgression', { date: fmt(at) });
  } else {
    el.textContent = t('taProgressionEstProtegeeParTaDerniere');
  }
}

async function exportBackup() {
  const [docs, allStates, allBookmarks, allMeta] = await Promise.all([
    dbGetAllDocs(), dbGetAllStates(), dbGetAllBookmarks(),
    dbGetAllDocMeta().catch(() => []),
  ]);
  mergeDocMeta(docs, allMeta);
  if (!docs.length) {
    toast(t('taBibliothequeEstVideRienASauvegarder'), 5000);
    return;
  }
  const statesByDoc = new Map();
  for (const st of allStates) {
    if (!statesByDoc.has(st.docId)) statesByDoc.set(st.docId, []);
    statesByDoc.get(st.docId).push({ page: st.page, state: st.state });
  }
  const bookmarksByDoc = new Map();
  for (const bm of allBookmarks) {
    if (!bookmarksByDoc.has(bm.docId)) bookmarksByDoc.set(bm.docId, []);
    bookmarksByDoc.get(bm.docId).push({ page: bm.page, name: bm.name });
  }
  // Empreintes à jour avant export (documents anciens inclus).
  for (const doc of docs) await ensureDocSha(doc);
  const missingSha = docs.filter((d) => !d.sha256).length;
  const backup = {
    app: 'lecture-page-par-page',
    type: 'progress-backup',
    version: 4, // v4 : format + pagination ; v1/v2/v3 restent acceptées
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    documents: docs.map((doc) => ({
      title: doc.title,
      format: docFormat(doc),
      paginationVersion: doc.paginationVersion || null,
      numPages: doc.numPages,
      sha256: doc.sha256 || null,
      lastPage: doc.lastPage || 1,
      states: (statesByDoc.get(doc.id) || []).sort((a, b) => a.page - b.page),
      bookmarks: (bookmarksByDoc.get(doc.id) || []).sort((a, b) => a.page - b.page),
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
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  try {
    localStorage.setItem(LAST_BACKUP_KEY, String(Date.now()));
    localStorage.setItem(LAST_BACKUP_PROGRESS_KEY,
      String(allStates.length + allBookmarks.length));
  } catch { /* stockage refusé */ }
  updateBackupCard(true, allStates.length + allBookmarks.length);
  toast(missingSha
    ? t('sauvegardeExporteeAttentionSansEmpreinteLaRestau', { pluralText: plural(missingSha, 'document') })
    : t('sauvegardeExporteeGardeLaPrecieusement'), missingSha ? 8000 : 4000);
}


/* ============================================================
   Sauvegarde complète v1.6.0 : documents + progression + signets
   Un fichier ZIP (écrit/lu à la main, mode « stocké » pour les
   documents, deflate natif pour le manifeste et les pages
   dérivées texte) contenant manifest.json + documents/.
   Aucune bibliothèque supplémentaire, aucun envoi : création et
   restauration 100 % locales. La sauvegarde légère ci-dessus
   reste inchangée et toujours acceptée à l'import.
   ============================================================ */

const LAST_COMPLETE_BACKUP_KEY = 'lppp-last-complete-backup-at';
const LAST_COMPLETE_ALL_KEY = 'lppp-last-complete-all-at';
const COMPLETE_BACKUP_VERSION = 1;
const ZIP_MAX_ENTRIES = 5000;
const ZIP_MAX_TOTAL_BYTES = 1024 * 1024 * 1024; // 1 Go décompressé
const ZIP_MAX_ENTRY_BYTES = 512 * 1024 * 1024;
const ZIP_MAX_MANIFEST_BYTES = 20 * 1024 * 1024;

function lastCompleteBackupAt() {
  try {
    const v = Number(localStorage.getItem(LAST_COMPLETE_BACKUP_KEY));
    return v > 0 ? v : null;
  } catch { return null; }
}
function lastCompleteAllAt() {
  try {
    const v = Number(localStorage.getItem(LAST_COMPLETE_ALL_KEY));
    return v > 0 ? v : null;
  } catch { return null; }
}

/* ---------- CRC32 et ZIP maison ---------- */

const CRC32_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c;
  }
  return table;
})();
function crc32Update(crc, bytes) {
  let c = crc;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  }
  return c;
}
const crc32Finish = (crc) => (crc ^ 0xFFFFFFFF) >>> 0;

// CRC32 en flux par morceaux : progression et annulation entre
// morceaux, sans charger tout le document en mémoire.
async function crc32OfBlob(blob, { onBytes = null, cancel = null } = {}) {
  let crc = 0xFFFFFFFF;
  const CHUNK = 1024 * 1024;
  for (let offset = 0; offset < blob.size; offset += CHUNK) {
    if (cancel && cancel.cancelled) throw new Error('__cancelled__');
    const slice = blob.slice(offset, Math.min(blob.size, offset + CHUNK));
    crc = crc32Update(crc, new Uint8Array(await slice.arrayBuffer()));
    if (onBytes) onBytes(slice.size);
    // Laisser respirer l'interface entre gros morceaux.
    if (blob.size > CHUNK) await new Promise((r) => { setTimeout(r, 0); });
  }
  return crc32Finish(crc);
}

async function deflateBlob(blob) {
  if (typeof CompressionStream !== 'function') return null;
  try {
    const stream = blob.stream().pipeThrough(new CompressionStream('deflate-raw'));
    const out = await new Response(stream).blob();
    return out.size < blob.size ? out : null;
  } catch { return null; }
}

// Écrit un ZIP : entrées documents en mode stocké (les Blobs
// d'origine sont référencés, pas copiés), manifeste et pages
// dérivées en deflate quand ça sert. Retourne un Blob.
async function buildZip(entries, { onProgress = null, cancel = null } = {}) {
  const encoder = new TextEncoder();
  const totalBytes = entries.reduce((sum, e) => sum + e.blob.size, 0);
  let doneBytes = 0;
  const parts = [];
  const central = [];
  let offset = 0;
  const now = new Date();
  const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5)
    | Math.floor(now.getSeconds() / 2)) & 0xFFFF;
  const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) << 9)
    | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;
  for (const entry of entries) {
    if (cancel && cancel.cancelled) throw new Error('__cancelled__');
    if (entry.blob.size > 0xFFFFFFFF) {
      throw new Error(t('estTropGrosPourUneSauvegardeComplete', { name: entry.label || entry.name }));
    }
    let method = 0;
    let stored = entry.blob;
    if (entry.compress) {
      const deflated = await deflateBlob(entry.blob);
      if (deflated) { method = 8; stored = deflated; }
    }
    const crc = await crc32OfBlob(entry.blob, {
      cancel,
      onBytes: (n) => {
        doneBytes += n;
        if (onProgress) {
          onProgress(totalBytes ? doneBytes / totalBytes : 1, entry.label || entry.name);
        }
      },
    });
    const nameBytes = encoder.encode(entry.name);
    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0, 0x04034b50, true);
    header.setUint16(4, 20, true); // version nécessaire
    header.setUint16(6, 0x0800, true); // noms en UTF-8
    header.setUint16(8, method, true);
    header.setUint16(10, dosTime, true);
    header.setUint16(12, dosDate, true);
    header.setUint32(14, crc, true);
    header.setUint32(18, stored.size, true);
    header.setUint32(22, entry.blob.size, true);
    header.setUint16(26, nameBytes.length, true);
    header.setUint16(28, 0, true);
    parts.push(header.buffer, nameBytes, stored);
    central.push({
      nameBytes, method, crc, compressed: stored.size,
      size: entry.blob.size, offset,
    });
    offset += 30 + nameBytes.length + stored.size;
  }
  const centralStart = offset;
  for (const item of central) {
    const header = new DataView(new ArrayBuffer(46));
    header.setUint32(0, 0x02014b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(6, 20, true);
    header.setUint16(8, 0x0800, true);
    header.setUint16(10, item.method, true);
    header.setUint16(12, dosTime, true);
    header.setUint16(14, dosDate, true);
    header.setUint32(16, item.crc, true);
    header.setUint32(20, item.compressed, true);
    header.setUint32(24, item.size, true);
    header.setUint16(28, item.nameBytes.length, true);
    header.setUint32(42, item.offset, true);
    parts.push(header.buffer, item.nameBytes);
    offset += 46 + item.nameBytes.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, central.length, true);
  end.setUint16(10, central.length, true);
  end.setUint32(12, offset - centralStart, true);
  end.setUint32(16, centralStart, true);
  parts.push(end.buffer);
  return new Blob(parts, { type: 'application/zip' });
}

class CompleteBackupError extends Error {}

// Lit le répertoire central d'un ZIP et valide sa structure
// AVANT toute extraction : nombre d'entrées, chemins sûrs,
// méthodes connues, tailles bornées (anti-zip-bomb).
async function readZipDirectory(file) {
  if (file.size < 22) {
    throw new CompleteBackupError(t('fichierTropPetitPourEtreUneSauvegarde'));
  }
  const tailSize = Math.min(file.size, 22 + 65536);
  const tail = new DataView(
    await file.slice(file.size - tailSize).arrayBuffer());
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i -= 1) {
    if (tail.getUint32(i, true) === 0x06054b50
        && i + 22 + tail.getUint16(i + 20, true) === tail.byteLength) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) {
    throw new CompleteBackupError(t('repertoireZipIntrouvableFichierCorrompuOuIncompl'));
  }
  const count = tail.getUint16(eocd + 10, true);
  const centralSize = tail.getUint32(eocd + 12, true);
  const centralOffset = tail.getUint32(eocd + 16, true);
  if (count > ZIP_MAX_ENTRIES) {
    throw new CompleteBackupError(t('tropDeFichiersDansLaSauvegardeMaximum', { ZIP_MAX_ENTRIES: ZIP_MAX_ENTRIES }));
  }
  if (centralOffset + centralSize > file.size) {
    throw new CompleteBackupError(t('repertoireZipIncoherentFichierCorrompu'));
  }
  const central = new DataView(
    await file.slice(centralOffset, centralOffset + centralSize).arrayBuffer());
  const decoder = new TextDecoder();
  const entries = [];
  const seen = new Set();
  let totalUncompressed = 0;
  let pos = 0;
  for (let i = 0; i < count; i += 1) {
    if (pos + 46 > central.byteLength
        || central.getUint32(pos, true) !== 0x02014b50) {
      throw new CompleteBackupError(t('repertoireZipIncoherentFichierCorrompu'));
    }
    const flags = central.getUint16(pos + 8, true);
    const method = central.getUint16(pos + 10, true);
    const crc = central.getUint32(pos + 16, true);
    const compressed = central.getUint32(pos + 20, true);
    const size = central.getUint32(pos + 24, true);
    const nameLen = central.getUint16(pos + 28, true);
    const extraLen = central.getUint16(pos + 30, true);
    const commentLen = central.getUint16(pos + 32, true);
    const localOffset = central.getUint32(pos + 42, true);
    if (pos + 46 + nameLen + extraLen + commentLen > central.byteLength) {
      throw new CompleteBackupError(t('repertoireZipIncoherentFichierCorrompu'));
    }
    const name = decoder.decode(
      new Uint8Array(central.buffer, central.byteOffset + pos + 46, nameLen));
    pos += 46 + nameLen + extraLen + commentLen;
    if (flags & 0x0001) {
      throw new CompleteBackupError(t('sauvegardeProtegeeParMotDePasseNon'));
    }
    if (method !== 0 && method !== 8) {
      throw new CompleteBackupError(t('methodeDeCompressionZipNonPriseEn'));
    }
    if (size === 0xFFFFFFFF || compressed === 0xFFFFFFFF
        || localOffset === 0xFFFFFFFF) {
      throw new CompleteBackupError(t('sauvegardeZip64TropGrosseNonPriseEn'));
    }
    // Chemins sûrs uniquement : le manifeste et documents/…,
    // jamais de ../ ni de chemin absolu (zip-slip).
    if (name !== 'manifest.json'
        && !/^documents\/[A-Za-z0-9._/-]+$/.test(name)) {
      throw new CompleteBackupError(t('cheminInattenduDansLaSauvegarde', { path: name.slice(0, 60) }));
    }
    if (name.includes('..') || name.startsWith('/') || name.includes('\\')) {
      throw new CompleteBackupError(t('cheminDangereuxDansLaSauvegarde'));
    }
    if (seen.has(name)) {
      throw new CompleteBackupError(t('fichierEnDoubleDansLaSauvegarde'));
    }
    seen.add(name);
    if (size > ZIP_MAX_ENTRY_BYTES) {
      throw new CompleteBackupError(t('unFichierDeLaSauvegardeEstTrop'));
    }
    totalUncompressed += size;
    if (totalUncompressed > ZIP_MAX_TOTAL_BYTES) {
      throw new CompleteBackupError(t('sauvegardeTropGrosseUneFoisDecompresseeMaximum'));
    }
    if (localOffset + 30 > file.size) {
      throw new CompleteBackupError(t('repertoireZipIncoherentFichierCorrompu'));
    }
    entries.push({
      name, method, crc, compressed, size, localOffset,
    });
  }
  return entries;
}

// Extrait une entrée en vérifiant taille et CRC32. La
// décompression est plafonnée à la taille déclarée + 1 octet :
// une zip-bomb ne peut pas se matérialiser en mémoire.
async function extractZipEntry(file, entry, { cancel = null } = {}) {
  const local = new DataView(
    await file.slice(entry.localOffset, entry.localOffset + 30).arrayBuffer());
  if (local.byteLength < 30 || local.getUint32(0, true) !== 0x04034b50) {
    throw new CompleteBackupError(t('enTeteLocalIncoherentPour', { name: entry.name }));
  }
  const nameLen = local.getUint16(26, true);
  const extraLen = local.getUint16(28, true);
  const dataStart = entry.localOffset + 30 + nameLen + extraLen;
  const dataEnd = dataStart + entry.compressed;
  if (dataEnd > file.size) {
    throw new CompleteBackupError(t('donneesTronqueesPour', { name: entry.name }));
  }
  const raw = file.slice(dataStart, dataEnd);
  let blob;
  if (entry.method === 0) {
    if (entry.compressed !== entry.size) {
      throw new CompleteBackupError(t('tailleIncoherentePour', { name: entry.name }));
    }
    blob = raw;
  } else {
    if (typeof DecompressionStream !== 'function') {
      throw new CompleteBackupError(
        t('ceNavigateurNeSaitPasDecompresserCette'));
    }
    const stream = raw.stream()
      .pipeThrough(new DecompressionStream('deflate-raw'));
    const reader = stream.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      if (cancel && cancel.cancelled) throw new Error('__cancelled__');
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > entry.size) {
        try { await reader.cancel(); } catch { /* déjà fermé */ }
        throw new CompleteBackupError(
          t('tailleDecompresseeIncoherentePourZipBombPossible', { name: entry.name }));
      }
      chunks.push(value);
    }
    blob = new Blob(chunks);
  }
  if (blob.size !== entry.size) {
    throw new CompleteBackupError(t('tailleIncoherentePour', { name: entry.name }));
  }
  const crc = await crc32OfBlob(blob, { cancel });
  if (crc !== entry.crc) {
    throw new CompleteBackupError(t('fichierCorrompuDansLaSauvegarde', { name: entry.name }));
  }
  return blob;
}

const sha256OfBlob = async (blob) => sha256Hex(await blob.arrayBuffer())
  .catch(() => null);

/* ---------- Validation partagée états / signets / sommaire ---------- */

function validStatesAndBookmarks(saved, numPages) {
  if (!Array.isArray(saved.states) || saved.states.length > 100000) return null;
  const byPage = new Map();
  for (const st of saved.states) {
    if (st && Number.isInteger(st.page) && st.page >= 1
        && st.page <= numPages && (st.state === 'read' || st.state === 'reread')) {
      byPage.set(st.page, st.state);
    }
  }
  const states = [...byPage.entries()]
    .map(([page, state]) => ({ page, state }))
    .sort((a, b) => a.page - b.page);
  let bookmarks = [];
  if (saved.bookmarks !== undefined) {
    if (!Array.isArray(saved.bookmarks) || saved.bookmarks.length > 100000) return null;
    const byBookmarkPage = new Map();
    for (const bm of saved.bookmarks) {
      if (bm && Number.isInteger(bm.page) && bm.page >= 1
          && bm.page <= numPages && typeof bm.name === 'string' && bm.name.trim()) {
        byBookmarkPage.set(bm.page, bm.name.trim().slice(0, 80));
      }
    }
    bookmarks = [...byBookmarkPage.entries()]
      .map(([page, name]) => ({ page, name }))
      .sort((a, b) => a.page - b.page);
  }
  return { states, bookmarks };
}

function validOutline(outline, numPages) {
  if (!Array.isArray(outline)) return [];
  return outline.slice(0, 5000)
    .filter((item) => item && typeof item.title === 'string'
      && Number.isInteger(item.page) && item.page >= 1 && item.page <= numPages)
    .map((item) => ({
      title: item.title.slice(0, 200),
      page: item.page,
      depth: Number.isInteger(item.depth)
        ? Math.min(10, Math.max(0, item.depth)) : 0,
    }));
}

/* ---------- Export complet : sélection ---------- */

async function gatherLibrary() {
  const [docs, allStates, allBookmarks, allMeta] = await Promise.all([
    dbGetAllDocs(), dbGetAllStates(), dbGetAllBookmarks(),
    dbGetAllDocMeta().catch(() => []),
  ]);
  mergeDocMeta(docs, allMeta);
  docs.sort((a, b) => (b.lastOpenedAt || b.addedAt) - (a.lastOpenedAt || a.addedAt));
  const statesByDoc = new Map();
  for (const st of allStates) {
    if (!statesByDoc.has(st.docId)) statesByDoc.set(st.docId, []);
    statesByDoc.get(st.docId).push({ page: st.page, state: st.state });
  }
  const bookmarksByDoc = new Map();
  for (const bm of allBookmarks) {
    if (!bookmarksByDoc.has(bm.docId)) bookmarksByDoc.set(bm.docId, []);
    bookmarksByDoc.get(bm.docId).push({ page: bm.page, name: bm.name });
  }
  return {
    docs, statesByDoc, bookmarksByDoc,
    totalProgress: allStates.length + allBookmarks.length,
  };
}

const SOURCE_EXTENSIONS = { pdf: 'pdf', txt: 'txt', md: 'md', docx: 'docx' };
const SOURCE_MIME = {
  pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
const ASSET_EXTENSIONS = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  'image/gif': 'gif', 'image/bmp': 'bmp',
};

async function openCompleteExport() {
  const { docs, statesByDoc, bookmarksByDoc, totalProgress } =
    await gatherLibrary();
  if (!docs.length) {
    toast(t('taBibliothequeEstVideRienASauvegarder'), 5000);
    return;
  }
  const sizes = await documentStoredSizes(docs).catch(() => new Map());
  app.completeExport = {
    docs, statesByDoc, bookmarksByDoc, totalProgress, sizes,
    cancel: null, creating: false,
  };
  const list = $('backup-export-list');
  list.innerHTML = '';
  docs.forEach((doc, index) => {
    const states = statesByDoc.get(doc.id) || [];
    const read = states.filter((s) => s.state === 'read').length;
    const bookmarks = (bookmarksByDoc.get(doc.id) || []).length;
    const item = document.createElement('div');
    item.className = 'backup-select-item';
    item.innerHTML = `<label class="backup-check">
        <input type="checkbox" data-export-index="${index}" checked
               aria-label="${t('inclureDansSauvegarde', { title: escapeHtml(doc.title) })}">
        <span><span class="backup-doc-title">${escapeHtml(doc.title)}</span>
        <span class="backup-doc-meta">${formatLabel(docFormat(doc))} · ${plural(doc.numPages, 'page')} · ${t('backupMetaPagesLues', { count: read })} · ${plural(bookmarks, 'signet')}</span>
        <span class="backup-doc-meta">${t('poidsDuDocument', { size: formatBytes(sizes.get(doc.id) || 0) })}</span></span>
      </label>`;
    item.querySelector('input').addEventListener('change', updateCompleteExportTotal);
    list.appendChild(item);
  });
  $('backup-export-progress-wrap').hidden = true;
  $('btn-backup-export-create').hidden = false;
  $('btn-backup-export-create').disabled = false;
  $('btn-backup-export-cancel').hidden = true;
  $('btn-backup-export-close').hidden = false;
  updateCompleteExportTotal();
  const dialog = $('dialog-backup-export');
  dialog.returnValue = '';
  dialog.showModal();
}

function selectedExportIndexes() {
  return [...document.querySelectorAll('#backup-export-list input[type="checkbox"]:checked')]
    .map((input) => Number(input.dataset.exportIndex));
}

function updateCompleteExportTotal() {
  const state = app.completeExport;
  if (!state) return;
  const indexes = selectedExportIndexes();
  const total = indexes.reduce(
    (sum, i) => sum + (state.sizes.get(state.docs[i].id) || 0), 0);
  $('backup-export-total').textContent = indexes.length
    ? t('documentsChoisisPoids', { count: indexes.length, size: formatBytes(total) })
    : t('aucunDocumentChoisiCocheAuMoinsUn');
  $('btn-backup-export-create').disabled = !indexes.length || state.creating;
}

async function createCompleteBackup() {
  const state = app.completeExport;
  if (!state || state.creating) return;
  const indexes = selectedExportIndexes();
  if (!indexes.length) return;
  state.creating = true;
  state.cancel = { cancelled: false };
  const cancel = state.cancel;
  $('btn-backup-export-create').hidden = true;
  $('btn-backup-export-close').hidden = true;
  $('btn-backup-export-cancel').hidden = false;
  document.querySelectorAll('#backup-export-list input')
    .forEach((input) => { input.disabled = true; });
  const wrap = $('backup-export-progress-wrap');
  const bar = $('backup-export-progress');
  const fill = $('backup-export-progress-fill');
  const label = $('backup-export-progress-label');
  wrap.hidden = false;
  const setProgress = (ratio, text) => {
    const pct = Math.round(Math.min(1, Math.max(0, ratio)) * 100);
    bar.setAttribute('aria-valuenow', String(pct));
    fill.style.width = `${pct}%`;
    label.textContent = text;
  };
  setProgress(0, t('preparationDeLaSauvegardeComplete'));
  try {
    const entries = [];
    const manifestDocs = [];
    for (let n = 0; n < indexes.length; n += 1) {
      if (cancel.cancelled) throw new Error('__cancelled__');
      const doc = state.docs[indexes[n]];
      const format = docFormat(doc);
      setProgress(0, t('preparationDeLaSauvegarde', { title: doc.title }));
      await ensureDocSha(doc);
      const dir = `documents/doc-${n + 1}`;
      const files = [];
      if (format !== 'images') {
        if (!doc.blob) {
          throw new Error(t('estIllisibleSurCetAppareilSauvegardeAnnulee', { title: doc.title }));
        }
        const path = `${dir}/source.${SOURCE_EXTENSIONS[format] || 'bin'}`;
        files.push({
          path, role: 'source', size: doc.blob.size,
          sha256: doc.sha256 || await sha256OfBlob(doc.blob),
        });
        entries.push({ name: path, blob: doc.blob, label: doc.title });
      }
      if (format !== 'pdf') {
        const pages = (await dbGetDerivedPages(doc.id))
          .sort((a, b) => a.page - b.page)
          .map((page) => ({
            page: page.page, html: page.html || '', text: page.text || '',
            ...(page.assetId ? { assetId: page.assetId } : {}),
          }));
        const pagesBlob = new Blob(
          [JSON.stringify({ pages })], { type: 'application/json' });
        const pagesPath = `${dir}/pages.json`;
        files.push({
          path: pagesPath, role: 'derived-pages', size: pagesBlob.size,
          sha256: await sha256OfBlob(pagesBlob),
        });
        entries.push({
          name: pagesPath, blob: pagesBlob, compress: true, label: doc.title,
        });
        const assets = (await dbGetDerivedAssets(doc.id))
          .sort((a, b) => String(a.assetId).localeCompare(String(b.assetId),
            'fr', { numeric: true }));
        for (let k = 0; k < assets.length; k += 1) {
          if (cancel.cancelled) throw new Error('__cancelled__');
          const asset = assets[k];
          const ext = ASSET_EXTENSIONS[asset.mime] || 'bin';
          const path = `${dir}/asset-${k + 1}.${ext}`;
          files.push({
            path, role: 'asset', assetId: asset.assetId,
            mime: asset.mime || 'application/octet-stream',
            name: asset.name || null, size: asset.blob.size,
            sha256: await sha256OfBlob(asset.blob),
          });
          entries.push({ name: path, blob: asset.blob, label: doc.title });
        }
      }
      manifestDocs.push({
        title: doc.title,
        fileName: doc.fileName || null,
        format,
        paginationVersion: doc.paginationVersion || null,
        numPages: doc.numPages,
        size: doc.size || 0,
        addedAt: doc.addedAt || null,
        lastOpenedAt: doc.lastOpenedAt || null,
        lastPage: doc.lastPage || 1,
        sha256: doc.sha256 || null,
        outline: Array.isArray(doc.outline) ? doc.outline : [],
        states: (state.statesByDoc.get(doc.id) || [])
          .sort((a, b) => a.page - b.page),
        bookmarks: (state.bookmarksByDoc.get(doc.id) || [])
          .sort((a, b) => a.page - b.page),
        files,
      });
    }
    const manifest = {
      app: 'lecture-page-par-page',
      type: 'complete-backup',
      version: COMPLETE_BACKUP_VERSION,
      appVersion: APP_VERSION,
      exportedAt: new Date().toISOString(),
      documents: manifestDocs,
    };
    const manifestBlob = new Blob([JSON.stringify(manifest, null, 2)],
      { type: 'application/json' });
    entries.push({
      name: 'manifest.json', blob: manifestBlob, compress: true,
      label: t('manifesteDeLaSauvegarde'),
    });
    const zip = await buildZip(entries, {
      cancel,
      onProgress: (ratio, entryLabel) => setProgress(ratio,
        t('preparationSauvegardeProgres', { entryLabel: entryLabel, ratio: Math.round(ratio * 100) })),
    });
    if (cancel.cancelled) throw new Error('__cancelled__');
    const url = URL.createObjectURL(zip);
    const link = document.createElement('a');
    const date = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `lecture-page-par-page-sauvegarde-complete-${date}.zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    const allIncluded = indexes.length === state.docs.length;
    try {
      localStorage.setItem(LAST_COMPLETE_BACKUP_KEY, String(Date.now()));
      if (allIncluded) {
        // Tous les documents inclus : le rappel d'avancement est
        // réarmé, comme après une sauvegarde de la progression.
        localStorage.setItem(LAST_COMPLETE_ALL_KEY, String(Date.now()));
        localStorage.setItem(LAST_BACKUP_PROGRESS_KEY,
          String(state.totalProgress));
      }
    } catch { /* stockage refusé */ }
    $('dialog-backup-export').close();
    await renderLibrary();
    toast(allIncluded
      ? t('sauvegardeCompleteExporteeGardeLaEnLieu', { size: formatBytes(zip.size) })
      : t('sauvegardeCompletePartielleExporteeGardeLaEn', { size: formatBytes(zip.size) }),
    7000);
  } catch (err) {
    $('dialog-backup-export').close();
    if (err && err.message === '__cancelled__') {
      toast(t('creationAnnuleeAucunFichierDeSauvegardeCree'), 5000);
    } else {
      console.error(err);
      toast(err && err.message
        ? err.message
        : t('laCreationDeLaSauvegardeCompleteA'), 7000);
    }
  } finally {
    state.creating = false;
    state.cancel = null;
  }
}

/* ---------- Import complet : validation puis restauration ---------- */

async function parseCompleteBackup(file) {
  const entries = await readZipDirectory(file);
  const byPath = new Map(entries.map((e) => [e.name, e]));
  const manifestEntry = byPath.get('manifest.json');
  if (!manifestEntry) {
    throw new CompleteBackupError(
      t('ceZipNeContientPasDeManifeste'));
  }
  if (manifestEntry.size > ZIP_MAX_MANIFEST_BYTES) {
    throw new CompleteBackupError(t('manifesteDeSauvegardeTropGros'));
  }
  let manifest;
  try {
    manifest = JSON.parse(await (await extractZipEntry(file, manifestEntry)).text());
  } catch (err) {
    if (err instanceof CompleteBackupError) throw err;
    throw new CompleteBackupError(t('manifesteDeSauvegardeIllisible'));
  }
  if (!manifest || manifest.app !== 'lecture-page-par-page'
      || manifest.type !== 'complete-backup'
      || !Array.isArray(manifest.documents)) {
    throw new CompleteBackupError(
      t('ceFichierNEstPasUneSauvegarde'));
  }
  if (Number.isInteger(manifest.version)
      && manifest.version > COMPLETE_BACKUP_VERSION) {
    throw new CompleteBackupError(
      t('cetteSauvegardeVientDUneVersionPlus'));
  }
  if (!manifest.documents.length || manifest.documents.length > 2000) {
    throw new CompleteBackupError(t('sauvegardeCompleteSansDocumentExploitable'));
  }
  // Structure de chaque document et de ses fichiers, avant tout
  // affichage : chemins présents, tailles confrontées au ZIP.
  for (const saved of manifest.documents) {
    if (!saved || typeof saved.title !== 'string' || !saved.title.trim()
        || !FORMAT_KEYS[saved.format]
        || !Number.isInteger(saved.numPages) || saved.numPages < 1
        || saved.numPages > (saved.format === 'pdf' ? 100000 : MAX_DERIVED_PAGES)
        || !Array.isArray(saved.files) || !saved.files.length
        || saved.files.length > 2000) {
      throw new CompleteBackupError(t('manifesteDeSauvegardeIncoherent'));
    }
    if (!validStatesAndBookmarks(saved, saved.numPages)) {
      throw new CompleteBackupError(
        t('progressionIncoherentePour', { title: saved.title.slice(0, 60) }));
    }
    for (const f of saved.files) {
      const entry = f && byPath.get(f.path);
      if (!entry || !['source', 'derived-pages', 'asset'].includes(f.role)
          || f.size !== entry.size
          || (f.sha256 !== null && f.sha256 !== undefined
            && !SHA256_RE.test(f.sha256))) {
        throw new CompleteBackupError(
          t('fichiersIncoherentsPour', { title: saved.title.slice(0, 60) }));
      }
    }
    const roles = saved.files.map((f) => f.role);
    if (saved.format === 'images') {
      if (roles.includes('source') || !roles.includes('derived-pages')
          || !roles.includes('asset')) {
        throw new CompleteBackupError(
          t('fichiersIncoherentsPour', { title: saved.title.slice(0, 60) }));
      }
    } else if (roles.filter((r) => r === 'source').length !== 1
        || (saved.format !== 'pdf' && !roles.includes('derived-pages'))) {
      throw new CompleteBackupError(
        t('fichiersIncoherentsPour', { title: saved.title.slice(0, 60) }));
    }
  }
  return { manifest, byPath };
}

async function openCompleteRestore(file, parsed) {
  const { docs, statesByDoc, bookmarksByDoc } = await gatherLibrary();
  for (const doc of docs) await ensureDocSha(doc);
  const items = parsed.manifest.documents.map((saved) => {
    const savedSha = (typeof saved.sha256 === 'string'
      && SHA256_RE.test(saved.sha256)) ? saved.sha256 : null;
    const existing = savedSha
      ? docs.find((doc) => doc.sha256 === savedSha) || null
      : null;
    const compatible = existing
      && docFormat(existing) === saved.format
      && existing.numPages === saved.numPages
      && (saved.paginationVersion === null
        || saved.paginationVersion === undefined
        || (existing.paginationVersion || null) === saved.paginationVersion);
    const valid = validStatesAndBookmarks(saved, saved.numPages);
    return {
      saved, existing, compatible: Boolean(compatible),
      savedRead: valid.states.filter((s) => s.state === 'read').length,
      savedBookmarks: valid.bookmarks.length,
      currentRead: existing
        ? (statesByDoc.get(existing.id) || [])
          .filter((s) => s.state === 'read').length : 0,
      currentBookmarks: existing
        ? (bookmarksByDoc.get(existing.id) || []).length : 0,
      weight: saved.files.reduce((sum, f) => sum + f.size, 0),
    };
  });
  app.completeRestore = {
    file, parsed, items, cancel: null, restoring: false,
  };
  const exported = parsed.manifest.exportedAt
    ? new Date(parsed.manifest.exportedAt) : null;
  $('backup-restore-intro').textContent =
    t('sauvegardeCompleteDe', { pluralText: plural(items.length, 'document') })
    + (exported && !Number.isNaN(exported.getTime())
      ? t('creeeLe', { date: new Intl.DateTimeFormat(LOCALE_TAG, { day: 'numeric', month: 'long', year: 'numeric' }).format(exported) })
      : '')
    + t('restoreIntroSuite');
  const list = $('backup-restore-list');
  list.innerHTML = '';
  items.forEach((item, index) => {
    const el = document.createElement('div');
    el.className = 'backup-select-item';
    const status = !item.existing
      ? t('nouveauDansTaBibliotheque')
      : item.compatible
        ? t('restoreDejaBibliotheque', { count: item.currentRead, bookmarksText: plural(item.currentBookmarks, 'signet') })
        : t('dejaPresentMaisEditionIncompatibleFormatPaginati');
    el.innerHTML = `<label class="backup-check">
        <input type="checkbox" data-restore-index="${index}" checked
               ${item.existing && !item.compatible ? 'disabled' : ''}
               aria-label="${t('restaurerDocument', { title: escapeHtml(item.saved.title) })}">
        <span><span class="backup-doc-title">${escapeHtml(item.saved.title)}</span>
        <span class="backup-doc-meta">${formatLabel(item.saved.format)} · ${plural(item.saved.numPages, 'page')} · ${t('backupMetaPagesLuesSauvegarde', { count: item.savedRead })} · ${plural(item.savedBookmarks, 'signet')}</span>
        <span class="backup-doc-meta">${t('poidsDuDocument', { size: formatBytes(item.weight) })}</span>
        <span class="backup-doc-meta">${escapeHtml(status)}</span></span>
      </label>`
      + (item.existing && item.compatible ? `<div class="backup-choice"
          role="radiogroup" aria-label="${t('progressionPour', { title: escapeHtml(item.saved.title) })}">
          <label><input type="radio" name="restore-choice-${index}" value="keep" checked>
            ${t('garderProgressionActuelle')}</label>
          <label><input type="radio" name="restore-choice-${index}" value="replace">
            ${t('remplacerParSauvegarde')}</label>
        </div>` : '');
    list.appendChild(el);
  });
  $('backup-restore-progress-wrap').hidden = true;
  $('btn-backup-restore-start').hidden = false;
  $('btn-backup-restore-cancel').hidden = true;
  $('btn-backup-restore-close').hidden = false;
  const dialog = $('dialog-backup-restore');
  dialog.returnValue = '';
  dialog.showModal();
}

// Prépare et valide ENTIÈREMENT un document nouveau avant toute
// écriture : extraction, CRC, empreintes, signatures, pages
// dérivées ré-assainies. Échec = document refusé, rien d'écrit.
async function prepareRestoredDocument(file, byPath, saved, cancel) {
  const valid = validStatesAndBookmarks(saved, saved.numPages);
  if (!valid) throw new CompleteBackupError(t('progressionIncoherente'));
  const extracted = new Map();
  for (const f of saved.files) {
    if (cancel && cancel.cancelled) throw new Error('__cancelled__');
    const blob = await extractZipEntry(file, byPath.get(f.path), { cancel });
    if (f.sha256) {
      const sha = await sha256OfBlob(blob);
      if (sha !== f.sha256) {
        throw new CompleteBackupError(
          t('empreinteIncoherentePourUnFichierDeSauvegarde', { title: saved.title }));
      }
    }
    extracted.set(f.path, blob);
  }
  const sourceFile = saved.files.find((f) => f.role === 'source');
  let sourceBlob = null;
  if (sourceFile) {
    const raw = extracted.get(sourceFile.path);
    sourceBlob = new Blob([raw],
      { type: SOURCE_MIME[saved.format] || 'application/octet-stream' });
    const signature = await fileSignature(
      new File([raw], 'source')).catch(() => 'unknown');
    if (saved.format === 'pdf' && signature !== 'pdf') {
      throw new CompleteBackupError(t('nEstPasUnVraiPdf', { title: saved.title }));
    }
    if (saved.format === 'docx' && signature !== 'zip') {
      throw new CompleteBackupError(t('nEstPasUnVraiDocumentWord', { title: saved.title }));
    }
    if ((saved.format === 'txt' || saved.format === 'md')
        && ['pdf', 'zip', 'ole', 'jpeg', 'png', 'webp', 'gif', 'bmp']
          .includes(signature)) {
      throw new CompleteBackupError(t('nEstPasDuTexte', { title: saved.title }));
    }
    if (saved.sha256 && SHA256_RE.test(saved.sha256)) {
      const sha = await sha256OfBlob(raw);
      if (sha && sha !== saved.sha256) {
        throw new CompleteBackupError(
          t('empreinteDuDocumentIncoherentePour', { title: saved.title }));
      }
    }
  }
  const assets = [];
  const assetIds = new Set();
  for (const f of saved.files.filter((x) => x.role === 'asset')) {
    if (typeof f.assetId !== 'string' || !f.assetId || f.assetId.length > 80
        || assetIds.has(f.assetId) || !ASSET_EXTENSIONS[f.mime]) {
      throw new CompleteBackupError(
        t('imagesIncoherentesPour', { title: saved.title }));
    }
    assetIds.add(f.assetId);
    const raw = extracted.get(f.path);
    const signature = await fileSignature(new File([raw], 'asset'))
      .catch(() => 'unknown');
    const expected = { 'image/jpeg': 'jpeg', 'image/png': 'png',
      'image/webp': 'webp', 'image/gif': 'gif', 'image/bmp': 'bmp' }[f.mime];
    if (signature !== expected) {
      throw new CompleteBackupError(
        t('uneImageDeEstCorrompueOuD', { title: saved.title }));
    }
    assets.push({
      assetId: f.assetId,
      blob: new Blob([raw], { type: f.mime }),
      mime: f.mime,
      name: typeof f.name === 'string' ? f.name.slice(0, 200) : null,
    });
  }
  let pages = [];
  const pagesFile = saved.files.find((f) => f.role === 'derived-pages');
  if (pagesFile) {
    let parsedPages;
    try {
      parsedPages = JSON.parse(await extracted.get(pagesFile.path).text());
    } catch {
      throw new CompleteBackupError(
        t('pagesDeLectureIllisiblesPour', { title: saved.title }));
    }
    const rawPages = parsedPages && parsedPages.pages;
    if (!Array.isArray(rawPages) || rawPages.length !== saved.numPages) {
      throw new CompleteBackupError(
        t('pagesDeLectureIncoherentesPour', { title: saved.title }));
    }
    let totalChars = 0;
    const seenPages = new Set();
    for (const page of rawPages) {
      if (!page || !Number.isInteger(page.page) || page.page < 1
          || page.page > saved.numPages || seenPages.has(page.page)
          || typeof page.html !== 'string' || typeof page.text !== 'string'
          || (page.assetId !== undefined && !assetIds.has(page.assetId))) {
        throw new CompleteBackupError(
          t('pagesDeLectureIncoherentesPour', { title: saved.title }));
      }
      seenPages.add(page.page);
      totalChars += page.html.length + page.text.length;
      if (totalChars > MAX_DERIVED_CHARS) {
        throw new CompleteBackupError(
          t('pagesDeLectureTropGrossesPour', { title: saved.title }));
      }
    }
    // Ré-assainissement systématique : une sauvegarde modifiée à
    // la main ne doit jamais injecter de script dans le lecteur.
    pages = [];
    for (const page of [...rawPages].sort((a, b) => a.page - b.page)) {
      pages.push({
        page: page.page,
        html: page.html ? await sanitizeHtml(page.html) : '',
        text: page.text,
        ...(page.assetId ? { assetId: page.assetId } : {}),
      });
    }
    if (saved.format === 'images') {
      // Empreinte d'ensemble vérifiée comme à l'import d'images.
      const byAssetId = new Map(assets.map((a) => [a.assetId, a]));
      const hashes = [];
      for (const page of pages) {
        const asset = byAssetId.get(page.assetId);
        if (!asset) {
          throw new CompleteBackupError(
            t('pageImageManquantePour', { title: saved.title }));
        }
        hashes.push(await sha256OfBlob(asset.blob));
      }
      if (saved.sha256 && SHA256_RE.test(saved.sha256)
          && hashes.every(Boolean)) {
        const ensemble = await sha256Hex(
          new TextEncoder().encode(hashes.join('\n')).buffer)
          .catch(() => null);
        if (ensemble && ensemble !== saved.sha256) {
          throw new CompleteBackupError(
            t('empreinteDEnsembleIncoherentePour', { title: saved.title }));
        }
      }
    }
  }
  const now = Date.now();
  const doc = {
    id: newDocId(),
    title: saved.title.trim().slice(0, 120),
    fileName: typeof saved.fileName === 'string'
      ? saved.fileName.slice(0, 200) : null,
    format: saved.format,
    ...(saved.format !== 'pdf'
      ? { paginationVersion: Number.isInteger(saved.paginationVersion)
        ? saved.paginationVersion : PAGINATION_VERSION } : {}),
    outline: validOutline(saved.outline, saved.numPages),
    size: sourceBlob ? sourceBlob.size
      : assets.reduce((sum, a) => sum + a.blob.size, 0),
    numPages: saved.numPages,
    blob: sourceBlob,
    addedAt: Number.isFinite(saved.addedAt) ? saved.addedAt : now,
    sha256: (typeof saved.sha256 === 'string' && SHA256_RE.test(saved.sha256))
      ? saved.sha256 : null,
    lastPage: Number.isInteger(saved.lastPage)
      ? Math.min(Math.max(1, saved.lastPage), saved.numPages) : 1,
    lastOpenedAt: Number.isFinite(saved.lastOpenedAt)
      ? saved.lastOpenedAt : now,
  };
  return { doc, pages, assets, states: valid.states, bookmarks: valid.bookmarks };
}

// Écriture atomique d'un document restauré : document, pages
// dérivées, assets, progression, signets et métadonnées dans
// UNE transaction. Échec = ce document inchangé/absent.
async function dbRestoreDocumentBundle(prepared) {
  const { doc, pages, assets, states, bookmarks } = prepared;
  await idbTx(
    ['documents', 'derivedPages', 'derivedAssets', 'pageStates',
      'bookmarks', 'docMeta'],
    'readwrite', (tx) => {
      tx.objectStore('documents').put(doc);
      const pagesStore = tx.objectStore('derivedPages');
      for (const page of pages) pagesStore.put({ docId: doc.id, ...page });
      const assetsStore = tx.objectStore('derivedAssets');
      for (const asset of assets) assetsStore.put({ docId: doc.id, ...asset });
      const statesStore = tx.objectStore('pageStates');
      for (const st of states) {
        statesStore.put({ docId: doc.id, page: st.page, state: st.state });
      }
      const bookmarksStore = tx.objectStore('bookmarks');
      for (const bm of bookmarks) {
        bookmarksStore.put({ docId: doc.id, page: bm.page, name: bm.name });
      }
      tx.objectStore('docMeta').put({
        docId: doc.id, title: doc.title, lastPage: doc.lastPage,
        lastOpenedAt: doc.lastOpenedAt, sha256: doc.sha256,
      });
    });
}

async function runCompleteRestore() {
  const state = app.completeRestore;
  if (!state || state.restoring) return;
  const chosen = [...document.querySelectorAll(
    '#backup-restore-list input[type="checkbox"]:checked:not(:disabled)')]
    .map((input) => Number(input.dataset.restoreIndex));
  if (!chosen.length) {
    toast(t('aucunDocumentChoisiRestauration'), 5000);
    return;
  }
  state.restoring = true;
  state.cancel = { cancelled: false };
  const cancel = state.cancel;
  $('btn-backup-restore-start').hidden = true;
  $('btn-backup-restore-close').hidden = true;
  $('btn-backup-restore-cancel').hidden = false;
  document.querySelectorAll('#backup-restore-list input')
    .forEach((input) => { input.disabled = true; });
  const wrap = $('backup-restore-progress-wrap');
  const bar = $('backup-restore-progress');
  const fill = $('backup-restore-progress-fill');
  const label = $('backup-restore-progress-label');
  wrap.hidden = false;
  const setProgress = (ratio, text) => {
    const pct = Math.round(Math.min(1, Math.max(0, ratio)) * 100);
    bar.setAttribute('aria-valuenow', String(pct));
    fill.style.width = `${pct}%`;
    label.textContent = text;
  };
  const summary = { added: [], replaced: [], kept: [], refused: [],
    failed: [], skipped: [], cancelled: false };
  try {
    // 1) Valider et préparer TOUS les documents choisis avant la
    //    première écriture.
    const prepared = new Map();
    for (let n = 0; n < chosen.length; n += 1) {
      const item = state.items[chosen[n]];
      if (cancel.cancelled) { summary.cancelled = true; break; }
      setProgress(n / chosen.length,
        t('verificationDeLaSauvegarde', { title: item.saved.title }));
      if (item.existing) {
        const choice = document.querySelector(
          `input[name="restore-choice-${chosen[n]}"]:checked`);
        if (!choice || choice.value === 'keep') {
          summary.kept.push(item.saved.title);
          continue;
        }
        prepared.set(chosen[n], { kind: 'replace', item });
        continue;
      }
      try {
        const bundle = await prepareRestoredDocument(
          state.file, state.parsed.byPath, item.saved, cancel);
        prepared.set(chosen[n], { kind: 'new', item, bundle });
      } catch (err) {
        if (err && err.message === '__cancelled__') {
          summary.cancelled = true;
          break;
        }
        summary.refused.push({
          title: item.saved.title,
          reason: err instanceof CompleteBackupError
            ? err.message : t('documentIllisibleDansLaSauvegarde'),
        });
      }
    }
    // 2) Espace nécessaire pour les nouveaux documents, annoncé
    //    honnêtement avant de commencer à écrire.
    const newBytes = [...prepared.values()]
      .filter((p) => p.kind === 'new')
      .reduce((sum, p) => sum + p.item.weight, 0);
    if (!summary.cancelled && newBytes > 0
        && navigator.storage && navigator.storage.estimate) {
      const estimate = await navigator.storage.estimate().catch(() => null);
      if (estimate && Number.isFinite(estimate.quota)
          && Number.isFinite(estimate.usage)
          && newBytes > (estimate.quota - estimate.usage) * 0.95) {
        throw new CompleteBackupError(
          t('pasAssezDePlaceSurCetAppareil', { size: formatBytes(newBytes) }));
      }
    }
    // 3) Écritures, atomiques par document.
    const toWrite = [...prepared.entries()];
    for (let n = 0; n < toWrite.length; n += 1) {
      const [, plan] = toWrite[n];
      if (cancel.cancelled) { summary.cancelled = true; break; }
      setProgress((n + 1) / Math.max(1, toWrite.length),
        t('restauration', { title: plan.item.saved.title }));
      try {
        if (plan.kind === 'new') {
          await dbRestoreDocumentBundle(plan.bundle);
          summary.added.push({
            title: plan.bundle.doc.title,
            count: plan.bundle.states.length,
            bookmarks: plan.bundle.bookmarks.length,
          });
        } else {
          const valid = validStatesAndBookmarks(
            plan.item.saved, plan.item.saved.numPages);
          const updatedDoc = { ...plan.item.existing };
          if (Number.isInteger(plan.item.saved.lastPage)) {
            updatedDoc.lastPage = Math.min(
              Math.max(1, plan.item.saved.lastPage),
              plan.item.existing.numPages);
          }
          await dbReplaceDocProgress(updatedDoc, valid.states, valid.bookmarks);
          await dbPutDocMeta(plan.item.existing.id,
            { title: plan.item.saved.title.trim().slice(0, 120) })
            .catch(() => {});
          if (app.doc && app.doc.id === plan.item.existing.id) {
            app.session = null; updateSessionUi(); stopRevision();
            app.doc.title = plan.item.saved.title;
            app.doc.lastPage = updatedDoc.lastPage;
            app.states = new Map(valid.states.map((st) => [st.page, st.state]));
            app.bookmarks = new Map(
              valid.bookmarks.map((bm) => [bm.page, bm.name]));
            updateReaderUi();
          }
          summary.replaced.push({
            title: plan.item.saved.title,
            count: valid.states.length,
            bookmarks: valid.bookmarks.length,
          });
        }
      } catch (err) {
        console.error(err);
        summary.failed.push({ title: plan.item.saved.title });
      }
    }
    if (summary.cancelled) {
      const doneTitles = new Set([
        ...summary.added.map((x) => x.title),
        ...summary.replaced.map((x) => x.title),
        ...summary.kept, ...summary.refused.map((x) => x.title),
        ...summary.failed.map((x) => x.title),
      ]);
      for (const index of chosen) {
        const title = state.items[index].saved.title;
        if (!doneTitles.has(title)) summary.skipped.push(title);
      }
    }
  } catch (err) {
    $('dialog-backup-restore').close();
    if (err instanceof CompleteBackupError) {
      showBackupResult(t('restaurationDeLaSauvegardeComplete'),
        `<p>⚠️ ${escapeHtml(err.message)}</p>`);
    } else {
      console.error(err);
      toast(t('laRestaurationAEchoueTaBibliothequeEst'), 7000);
    }
    state.restoring = false;
    state.cancel = null;
    await renderLibrary();
    return;
  }
  state.restoring = false;
  state.cancel = null;
  $('dialog-backup-restore').close();
  app.storageSizes = null; // les poids par document ont changé
  await renderLibrary();
  const lines = [];
  const docLine = (r) => t('restoreDocLine',
    { title: escapeHtml(r.title), count: r.count, bookmarksText: plural(r.bookmarks, 'signet') });
  if (summary.added.length) {
    lines.push(t('documentsRestauresAvecLeurProgression')
      + summary.added.map(docLine).join('') + '</ul>');
  }
  if (summary.replaced.length) {
    lines.push(t('progressionRemplaceeParCelleDeLaSauvegarde')
      + summary.replaced.map(docLine).join('') + '</ul>');
  }
  if (summary.kept.length) {
    lines.push(t('dejaDansTaBibliothequeProgressionActuelleGardee')
      + summary.kept.map((t) => `<li><strong>${escapeHtml(t)}</strong></li>`).join('')
      + '</ul>');
  }
  if (summary.refused.length) {
    lines.push(t('documentsRefusesSauvegardeCorrompueOuModifieeRie')
      + summary.refused.map((r) => `<li><strong>${escapeHtml(r.title)}</strong> — ${escapeHtml(r.reason)}</li>`).join('')
      + '</ul>');
  }
  if (summary.failed.length) {
    lines.push(t('restaurationEchoueeStockagePeutEtrePleinCes')
      + summary.failed.map((f) => `<li><strong>${escapeHtml(f.title)}</strong></li>`).join('')
      + '</ul>');
  }
  if (summary.cancelled) {
    lines.push(t('restaurationAnnulee')
      + (summary.skipped.length
        ? t('documentsNonRestaures')
          + summary.skipped.map((t) => `<li><strong>${escapeHtml(t)}</strong></li>`).join('')
          + '</ul>'
        : '</p>'));
  }
  if (!lines.length) lines.push(t('aucunDocumentRestaure'));
  showBackupResult(t('restaurationDeLaSauvegardeComplete'), lines.join(''));
}

async function importCompleteBackup(file) {
  if (file.size > ZIP_MAX_TOTAL_BYTES) {
    toast(t('ceFichierEstTropGrosPourEtre'), 7000);
    return;
  }
  let parsed;
  try {
    parsed = await parseCompleteBackup(file);
  } catch (err) {
    if (err instanceof CompleteBackupError) {
      toast(t('sauvegardeCompleteInvalide', { message: err.message }), 9000);
      return;
    }
    throw err;
  }
  await openCompleteRestore(file, parsed);
}

function showBackupResult(title, html) {
  $('backup-result-title').textContent = title;
  $('backup-result-text').innerHTML = html;
  const dialog = $('dialog-backup');
  dialog.returnValue = '';
  dialog.showModal();
}

async function importBackup(file) {
  // Distinction par signature, pas par extension : ZIP = sauvegarde
  // complète, sinon JSON = sauvegarde de la progression (v1 à v4).
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer()
    .catch(() => new ArrayBuffer(0)));
  const isZip = head[0] === 0x50 && head[1] === 0x4B
    && ((head[2] === 0x03 && head[3] === 0x04)
      || (head[2] === 0x05 && head[3] === 0x06));
  if (isZip) {
    await importCompleteBackup(file);
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    toast(t('fichierTropGrosSauvegarde'), 6000);
    return;
  }
  let backup;
  try {
    backup = JSON.parse(await file.text());
  } catch {
    toast(t('sauvegardeJsonIllisible'), 6000);
    return;
  }
  if (!backup || backup.app !== 'lecture-page-par-page'
      || !Array.isArray(backup.documents)) {
    toast(t('pasUneSauvegardeLecture'), 6000);
    return;
  }
  if (backup.type !== undefined && backup.type !== 'progress-backup') {
    toast(t('pasUneSauvegardeProgression'), 6000);
    return;
  }
  if (Number.isInteger(backup.version) && backup.version > 4) {
    toast(t('sauvegardeVersionPlusRecente'), 7000);
    return;
  }
  if (backup.documents.length > 2000) {
    toast(t('cetteSauvegardeContientTropDeDocumentsPour'), 6000);
    return;
  }

  const docs = mergeDocMeta(await dbGetAllDocs(),
    await dbGetAllDocMeta().catch(() => []));
  // Empreintes des documents présents (anciens inclus) pour un
  // rapprochement exact quand la sauvegarde en contient une.
  for (const doc of docs) await ensureDocSha(doc);
  const used = new Set();
  const restored = [];
  const missing = [];
  const ambiguous = [];
  const failed = [];

  for (const saved of backup.documents) {
    if (!saved || typeof saved.title !== 'string'
        || !Number.isInteger(saved.numPages) || saved.numPages < 1
        || saved.numPages > 100000 || !Array.isArray(saved.states)
        || saved.states.length > 100000) {
      continue;
    }
    const savedSha = (typeof saved.sha256 === 'string'
      && SHA256_RE.test(saved.sha256)) ? saved.sha256 : null;
    const savedFormat = typeof saved.format === 'string' ? saved.format : 'pdf';
    const savedPagination = Number.isInteger(saved.paginationVersion)
      ? saved.paginationVersion : null;
    const compatible = (doc) => docFormat(doc) === savedFormat
      && (savedPagination === null
        || (doc.paginationVersion || null) === savedPagination)
      && doc.numPages === saved.numPages;
    let match = null;
    if (savedSha) {
      // Empreinte présente : correspondance exacte exigée. Si aucun
      // document ne la porte, on ne devine pas par le titre — ce
      // pourrait être une autre édition du même livre.
      match = docs.find((doc) => !used.has(doc.id) && doc.sha256 === savedSha && compatible(doc));
      if (!match) {
        missing.push({ ...saved, shaMismatch: true });
        continue;
      }
    } else {
      // Ancienne sauvegarde sans empreinte : titre + pages, mais
      // seulement si un seul document correspond (sinon ambigu).
      const candidates = docs.filter((doc) => !used.has(doc.id)
        && compatible(doc)
        && normalizeTitle(doc.title) === normalizeTitle(saved.title));
      if (!candidates.length) {
        missing.push(saved);
        continue;
      }
      if (candidates.length > 1) {
        ambiguous.push(saved);
        continue;
      }
      [match] = candidates;
    }
    used.add(match.id);

    // 1) Valider et dédupliquer TOUS les états avant de toucher
    //    à quoi que ce soit (dernière occurrence gagne).
    const byPage = new Map();
    for (const st of saved.states) {
      if (st && Number.isInteger(st.page)
          && st.page >= 1 && st.page <= match.numPages
          && (st.state === 'read' || st.state === 'reread')) {
        byPage.set(st.page, st.state);
      }
    }
    const validStates = [...byPage.entries()]
      .map(([page, state]) => ({ page, state }))
      .sort((a, b) => a.page - b.page);
    // Signets : absents (ancienne sauvegarde) = préserver les actuels ;
    // présents = valider/dédupliquer avant remplacement atomique.
    let validBookmarks = null;
    if (Array.isArray(saved.bookmarks)) {
      const byBookmarkPage = new Map();
      for (const bm of saved.bookmarks) {
        if (bm && Number.isInteger(bm.page)
            && bm.page >= 1 && bm.page <= match.numPages
            && typeof bm.name === 'string' && bm.name.trim()) {
          byBookmarkPage.set(bm.page, bm.name.trim().slice(0, 80));
        }
      }
      validBookmarks = [...byBookmarkPage.entries()]
        .map(([page, name]) => ({ page, name }))
        .sort((a, b) => a.page - b.page);
    }
    const updatedDoc = { ...match };
    if (Number.isInteger(saved.lastPage)) {
      updatedDoc.lastPage = Math.min(Math.max(1, saved.lastPage), match.numPages);
    }

    // 2) Remplacement atomique en une transaction : en cas d'échec,
    //    l'ancienne progression de ce livre reste réellement intacte.
    try {
      await dbReplaceDocProgress(updatedDoc, validStates, validBookmarks);
    } catch (err) {
      console.error(err);
      failed.push({ title: match.title });
      continue;
    }
    Object.assign(match, updatedDoc);
    if (app.doc && app.doc.id === match.id) { app.session = null; updateSessionUi(); stopRevision(); }
    if (app.doc && app.doc.id === match.id) {
      app.doc.lastPage = updatedDoc.lastPage;
      app.states = new Map(validStates.map((st) => [st.page, st.state]));
      if (validBookmarks !== null) {
        app.bookmarks = new Map(validBookmarks.map((bm) => [bm.page, bm.name]));
      }
      updateReaderUi();
    }
    restored.push({
      title: match.title,
      count: validStates.length,
      bookmarks: validBookmarks === null ? null : validBookmarks.length,
    });
  }

  await renderLibrary();

  let html = '';
  if (restored.length) {
    html += t('progressionRestaureePour')
      + restored.map((r) => t('restoreProgressLine', { title: escapeHtml(r.title), count: r.count })
        + (r.bookmarks === null ? '' : t('restoreProgressSignets', { count: r.bookmarks }))
        + '</li>').join('')
      + '</ul>';
  }
  if (failed.length) {
    html += t('laRestaurationAEchouePourCesDocuments')
      + failed.map((f) => `<li><strong>${escapeHtml(f.title)}</strong></li>`).join('')
      + '</ul>';
  }
  if (missing.length) {
    html += t('cesDocumentsDeLaSauvegardeNeSont')
      + missing.map((m) => `<li><strong>${escapeHtml(m.title)}</strong> (${plural(m.numPages, 'page')})</li>`).join('')
      + '</ul>';
  }
  if (ambiguous.length) {
    html += t('sauvegardeAncienneSansEmpreinteEtPlusieursLivres')
      + ambiguous.map((m) => t('restoreAmbiguousLine', { title: escapeHtml(m.title), count: m.numPages })).join('')
      + '</ul>';
  }
  if (!restored.length && !missing.length && !failed.length && !ambiguous.length) {
    html = t('laSauvegardeNeContenaitAucunDocumentExploitable');
  }
  showBackupResult(t('importDeLaSauvegarde'), html);
}

async function shareApp() {
  const url = window.location.href.split('#')[0];
  const data = {
    title: t('lecturePageParPage'),
    text: t('unGrosLivreUnePageALa'),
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
    toast(t('lienCopiePartageLeAQuiTu'));
  } catch {
    toast(t('copieCeLien', { url: url }), 8000);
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
  toast(t('applicationInstalleeBonneLecture'));
});

function initInstallUi() {
  const standalone = window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true;
  if (standalone) return;
  $('install-help-text').innerHTML = t(installHelpKey());
  let dismissed = false;
  try { dismissed = localStorage.getItem('lppp-install-help-dismissed') === '1'; } catch { /* ignore */ }
  if (!app.deferredInstall && !dismissed) {
    $('install-help').hidden = false;
  }
}

/* ============================================================
   Événements
   ============================================================ */

function bindEvents() {
  $('file-input').addEventListener('change', async (event) => {
    try {
      await importFiles(event.target.files);
    } catch (err) {
      reportUnexpected(err);
    } finally {
      event.target.value = '';
    }
  });
  $('btn-install-help-close').addEventListener('click', () => {
    $('install-help').hidden = true;
    try { localStorage.setItem('lppp-install-help-dismissed', '1'); } catch { /* ignore */ }
  });
  // Glisser-déposer : importer au lieu de quitter l'application.
  window.addEventListener('dragover', (event) => event.preventDefault());
  window.addEventListener('drop', (event) => {
    event.preventDefault();
    const files = event.dataTransfer && event.dataTransfer.files;
    if (files && files.length) importFiles(files).catch(reportUnexpected);
  });

  $('btn-export-backup').addEventListener('click', () => {
    exportBackup().catch((err) => {
      console.error(err);
      toast(t('lExportAEchoueReessaie'), 5000);
    });
  });
  $('btn-export-complete').addEventListener('click', () => {
    openCompleteExport().catch((err) => {
      console.error(err);
      toast(t('impossibleDePreparerLaSauvegardeCompleteReessaie'), 6000);
    });
  });
  $('btn-backup-export-create').addEventListener('click', () => {
    createCompleteBackup().catch(reportUnexpected);
  });
  $('btn-backup-export-cancel').addEventListener('click', () => {
    if (app.completeExport && app.completeExport.cancel) {
      app.completeExport.cancel.cancelled = true;
    }
  });
  $('btn-backup-export-close').addEventListener('click', () => {
    $('dialog-backup-export').close();
  });
  $('dialog-backup-export').addEventListener('cancel', (event) => {
    if (app.completeExport && app.completeExport.creating) {
      event.preventDefault();
      if (app.completeExport.cancel) app.completeExport.cancel.cancelled = true;
    }
  });
  $('btn-backup-restore-start').addEventListener('click', () => {
    runCompleteRestore().catch(reportUnexpected);
  });
  $('btn-backup-restore-cancel').addEventListener('click', () => {
    if (app.completeRestore && app.completeRestore.cancel) {
      app.completeRestore.cancel.cancelled = true;
    }
  });
  $('btn-backup-restore-close').addEventListener('click', () => {
    $('dialog-backup-restore').close();
  });
  $('dialog-backup-restore').addEventListener('cancel', (event) => {
    if (app.completeRestore && app.completeRestore.restoring) {
      event.preventDefault();
      if (app.completeRestore.cancel) app.completeRestore.cancel.cancelled = true;
    }
  });
  $('backup-input').addEventListener('change', async (event) => {
    const [file] = event.target.files;
    event.target.value = '';
    if (file) {
      await importBackup(file).catch((err) => {
        console.error(err);
        toast(t('lImportDeLaSauvegardeAEchoue'), 6000);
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
    app.session = null;
    updateSessionUi();
    stopRevision();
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
    if (resume) {
      showView('reader');
      await goToPage(resume);
    } else {
      restartDocument(app.doc, async () => {
        renderMap();
        showView('reader');
        app.lastRendered = null; // forcer le rendu même si déjà page 1
        await goToPage(1);
      });
    }
  });

  document.querySelectorAll('[data-session]').forEach((chip) => {
    chip.addEventListener('click', () => startSession(Number(chip.dataset.session)).catch(reportUnexpected));
  });
  $('btn-session-cancel').addEventListener('click', () => {
    app.session = null;
    updateSessionUi();
    toast(t('sessionArreteeTaProgressionEstGardee'));
  });

  $('btn-prev').addEventListener('click', () => goToPage(app.currentPage - 1).catch(reportUnexpected));
  $('btn-next').addEventListener('click', () => goToPage(app.currentPage + 1).catch(reportUnexpected));
  $('fs-prev').addEventListener('click', () => { goToPage(app.currentPage - 1); showFsControls(); });
  $('fs-next').addEventListener('click', () => { goToPage(app.currentPage + 1); showFsControls(); });

  $('goto-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const page = Math.round(Number($('goto-input').value));
    if (page >= 1 && app.doc) goToPage(Math.min(page, app.doc.numPages)).catch(reportUnexpected);
    else toast(t('ecrisUnNumeroDePageValide'), 4000);
    $('goto-input').blur();
  });

  // Boutons : palier suivant/précédent depuis le zoom courant,
  // y compris un niveau libre atteint au pincement.
  const zoomBy = (delta) => {
    const current = zoom();
    const next = delta > 0
      ? ZOOM_STEPS.find((step) => step > current + 1e-9)
      : [...ZOOM_STEPS].reverse().find((step) => step < current - 1e-9);
    if (next === undefined) return;
    app.zoomValue = next;
    updateReaderUi();
    renderCurrentPage().catch(reportUnexpected);
  };
  $('btn-zoom-in').addEventListener('click', () => zoomBy(1));
  $('btn-zoom-out').addEventListener('click', () => zoomBy(-1));
  $('fs-zoom-in').addEventListener('click', () => { zoomBy(1); showFsControls(); });
  $('fs-zoom-out').addEventListener('click', () => { zoomBy(-1); showFsControls(); });

  /* Pincement à deux doigts (v1.5.0) : aperçu transformé centré
     entre les doigts pendant le geste, puis re-rendu net à
     l'échelle finale (PDF/images) ou taille de texte finale
     (TXT/MD/DOCX, pagination stable inchangée). Le défilement à
     un doigt reste natif (touch-action: pan-x pan-y). */
  const pageScroll = $('page-scroll');
  const touchPointers = new Map();
  let pinch = null;
  let suppressPageClickUntil = 0;
  const pinchGeometry = () => {
    const [a, b] = [...touchPointers.values()];
    return {
      dist: Math.hypot(a.x - b.x, a.y - b.y),
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
    };
  };
  pageScroll.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch' || !app.doc) return;
    touchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (touchPointers.size === 2 && !pinch) {
      const geo = pinchGeometry();
      if (geo.dist < 10) return;
      const rect = pageScroll.getBoundingClientRect();
      const wrap = $('page-wrap');
      const wrapRect = wrap.getBoundingClientRect();
      pinch = {
        startDist: geo.dist,
        startZoom: zoom(),
        targetZoom: zoom(),
        midOffsetX: geo.midX - rect.left,
        midOffsetY: geo.midY - rect.top,
        fracX: pageScroll.scrollWidth
          ? (pageScroll.scrollLeft + geo.midX - rect.left) / pageScroll.scrollWidth : 0.5,
        fracY: pageScroll.scrollHeight
          ? (pageScroll.scrollTop + geo.midY - rect.top) / pageScroll.scrollHeight : 0,
      };
      wrap.style.transformOrigin =
        `${geo.midX - wrapRect.left}px ${geo.midY - wrapRect.top}px`;
      pageScroll.classList.add('is-pinching');
    }
  });
  pageScroll.addEventListener('pointermove', (event) => {
    if (!touchPointers.has(event.pointerId)) return;
    touchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (!pinch || touchPointers.size < 2) return;
    event.preventDefault();
    const geo = pinchGeometry();
    pinch.targetZoom = clampZoom(pinch.startZoom * (geo.dist / pinch.startDist));
    $('page-wrap').style.transform =
      `scale(${pinch.targetZoom / pinch.startZoom})`;
    $('zoom-label').textContent = t('zoomPercent', { percent: Math.round(pinch.targetZoom * 100) });
  });
  const endPinchPointer = (event) => {
    if (!touchPointers.has(event.pointerId)) return;
    touchPointers.delete(event.pointerId);
    if (!pinch || touchPointers.size >= 2) return;
    const { targetZoom, fracX, fracY, midOffsetX, midOffsetY } = pinch;
    pinch = null;
    const wrap = $('page-wrap');
    wrap.style.transform = '';
    wrap.style.transformOrigin = '';
    pageScroll.classList.remove('is-pinching');
    suppressPageClickUntil = Date.now() + 350;
    if (Math.abs(targetZoom - zoom()) <= 1e-9) {
      updateReaderUi();
      return;
    }
    app.zoomValue = targetZoom;
    updateReaderUi();
    // Re-rendu net, puis le point entre les doigts reste sous les doigts.
    renderCurrentPage().then(() => {
      pageScroll.scrollLeft = Math.max(0,
        fracX * pageScroll.scrollWidth - midOffsetX);
      pageScroll.scrollTop = Math.max(0,
        fracY * pageScroll.scrollHeight - midOffsetY);
    }).catch(reportUnexpected);
  };
  pageScroll.addEventListener('pointerup', endPinchPointer);
  pageScroll.addEventListener('pointercancel', endPinchPointer);
  // Safari iOS : empêcher le zoom navigateur de la page entière.
  pageScroll.addEventListener('gesturestart', (event) => event.preventDefault());

  $('btn-mark-read').addEventListener('click', markCurrentAsRead);
  $('fs-mark-read').addEventListener('click', async () => {
    await markCurrentAsRead();
    if (isFullscreenLike()) showFsControls();
  });
  $('btn-unmark').addEventListener('click', async () => {
    const page = app.currentPage;
    if (await setPageState(page, null)) {
      if (app.session) { app.session = null; updateSessionUi(); }
      toast(t('pageDemarquee', { page: page }));
    }
  });
  $('btn-reread').addEventListener('click', async () => {
    const page = app.currentPage;
    if (app.states.get(page) === 'reread') {
      toast(t('pageDejaARelire', { page: page }));
      return;
    }
    if (await setPageState(page, 'reread')) {
      toast(t('pageMiseARelire', { page: page }));
    }
  });
  $('btn-range').addEventListener('click', markRangeDialog);

  $('btn-search').addEventListener('click', openSearch);
  $('btn-bookmark-page').addEventListener('click', openBookmarkDialog);
  $('btn-bookmarks').addEventListener('click', openBookmarksList);
  $('btn-map-bookmarks').addEventListener('click', openBookmarksList);
  $('btn-reread-list').addEventListener('click', openRereadList);
  $('btn-reference-reread').addEventListener('click', async () => {
    const pages = [...app.states.entries()]
      .filter(([, state]) => state === 'reread')
      .map(([page]) => page).sort((a, b) => a - b);
    $('dialog-reference').close();
    await exitFullscreen();
    await startRevision(pages);
  });
  $('btn-revision-quit').addEventListener('click', () => {
    quitRevision().catch(reportUnexpected);
  });
  $('btn-outline').addEventListener('click', openOutlineList);
  $('btn-reference-bookmarks').addEventListener('click', openBookmarksList);
  $('bookmark-filter-form').addEventListener('submit', (event) => {
    event.preventDefault();
  });
  $('bookmark-filter-input').addEventListener('input', renderBookmarksList);
  $('btn-bookmark-filter-clear').addEventListener('click', () => {
    $('bookmark-filter-input').value = '';
    renderBookmarksList();
    $('bookmark-filter-input').focus();
  });
  $('btn-reference-close').addEventListener('click', () => {
    $('dialog-reference').close();
  });
  $('search-form').addEventListener('submit', (event) => {
    event.preventDefault();
    runSearch($('search-input').value).catch(reportUnexpected);
  });
  $('btn-search-banner-close').addEventListener('click', clearSearchHighlight);
  $('btn-search-cancel').addEventListener('click', () => {
    cancelSearchIndex();
    $('reference-status').textContent =
      t('rechercheInterrompueRelanceLaQuandTuVeux');
  });

  $('btn-fullscreen').addEventListener('click', enterFullscreen);
  $('fs-exit').addEventListener('click', exitFullscreen);

  // Un appui sur la page affiche/masque les contrôles en plein écran.
  $('fs-controls').addEventListener('focusin', () => showFsControls());
  $('page-scroll').addEventListener('click', (event) => {
    if (Date.now() < suppressPageClickUntil) return; // fin de pincement
    if (event.target.closest('a')) return;
    if (!isFullscreenLike()) return;
    const controls = $('fs-controls');
    if (controls.classList.contains('hidden')) showFsControls();
    else hideFsControls();
  });

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!$('view-reader').hidden) renderCurrentPage().catch(() => {});
    }, 200);
  });

  document.addEventListener('keydown', (event) => {
    if ($('view-reader').hidden) return;
    if ((event.ctrlKey || event.metaKey) && (event.key === 'f' || event.key === 'F')) {
      event.preventDefault();
      openSearch();
      return;
    }
    if (event.target.matches('input, textarea, select')) return;
    if (document.querySelector('dialog[open]')) return;
    const onControl = event.target.matches('button, a, label, [role="button"]');
    if (event.key === 'ArrowRight' && !onControl) {
      event.preventDefault();
      goToPage(app.currentPage + 1).catch(reportUnexpected);
    } else if (event.key === 'ArrowLeft' && !onControl) {
      event.preventDefault();
      goToPage(app.currentPage - 1).catch(reportUnexpected);
    } else if (event.key === 'Enter' && !onControl) {
      event.preventDefault();
      markCurrentAsRead();
    } else if ((event.key === 'f' || event.key === 'F') && !onControl) {
      if (isFullscreenLike()) exitFullscreen();
      else enterFullscreen();
    }
  });
}

/* ============================================================
   Démarrage
   ============================================================ */

async function init() {
  initLanguage();
  $('app-version').textContent = APP_VERSION;
  initTheme();
  bindEvents();
  $('image-page').addEventListener('error', () => {
    if ($('image-page').hidden) return;
    $('image-page').hidden = true;
    const article = $('derived-page');
    article.hidden = false;
    article.innerHTML = t('cettePageImageEstIllisible');
  });
  initInstallUi();
  await renderLibrary();

  if ('serviceWorker' in navigator) {
    // Avis de mise à jour : si un nouveau service worker prend la
    // main alors qu'un ancien contrôlait déjà la page, proposer de
    // recharger (la progression, dans IndexedDB, n'est pas touchée).
    const hadController = Boolean(navigator.serviceWorker.controller);
    let updateShown = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || updateShown) return;
      updateShown = true;
      $('update-toast').hidden = false;
    });
    $('btn-update-reload').addEventListener('click', () => window.location.reload());
    $('btn-update-dismiss').addEventListener('click', () => {
      $('update-toast').hidden = true;
    });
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
      app.storagePersisted = true;
      $('storage-note').textContent =
        t('tesDocumentsTaProgressionEtTesSignets');
    }
  }
}

init().catch((err) => {
  console.error(err);
  toast(t('unProblemeEstSurvenuAuDemarrage'), 6000);
});
