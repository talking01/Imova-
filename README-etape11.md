# Imova — Phase 3, étape 11 : annonces conclues, hors ligne (PWA), messagerie instantanée, barres fixes, J'aime colorés

Dépose **tous** ces fichiers à la racine de ton dépôt GitHub en **remplaçant** les anciens (surtout **`sw.js`**, voir plus bas). Ne remplace pas `firebase-config.js` ni `app-config.js`. Publie le nouveau `firestore.rules`.

## Bug corrigé : Tableau de bord et Statistiques de l'administration (chargement infini)
Une fonction que ces deux pages utilisent avait été supprimée par erreur de `stats.js` à l'étape précédente : les pages ne pouvaient plus démarrer. C'est corrigé (et vérifié : toutes les pages du site se chargent sans erreur).

## Annonces vendues, louées ou acquises
- Dans le menu ⋮ de **chaque annonce**, l'auteur voit **« Marquer comme vendu, loué ou acquis »**. Il choisit : **Vendu / Loué / Déjà acquis**, puis ce que devient l'annonce :
  - **Garder visible** : l'annonce reste partout, avec un **bandeau coloré** sur la photo et une étiquette (fil, recherche, profil, favoris, page de l'annonce…) ;
  - **Retirer des listes** : elle est **archivée** (seul l'auteur la voit, avec son badge « Archivée »).
- Il peut **modifier ou retirer la mention à tout moment** (« Marquée … : modifier ou retirer »).
- **Tableau de bord** : nouvelles cartes **Annonces conclues** (sur la période, avec évolution, et répartition vendues / louées / acquises), **Taux de conclusion** et **Délai moyen** entre publication et conclusion, un **graphique** des annonces conclues et la liste des **dernières annonces conclues**. Une agence voit ainsi ce qu'elle a vendu ou loué sur n'importe quelle période.

## J'aime et favoris colorés
Quand on aime une annonce, le bouton devient **rouge** (et se remplit) ; les favoris deviennent **dorés**. L'état est retrouvé à chaque ouverture : on voit tout de suite ce qu'on a déjà aimé ou enregistré.

## Barres fixes
La barre de navigation de l'accueil, les en-têtes de page (recherche, messages, menu…), le **champ de recherche** et les **onglets** (Tout / Annonces / Agences / Particuliers) **restent accrochés en haut** pendant le défilement du fil (la cause : leurs conteneurs les empêchaient de rester collés).

## Application « native » : hors ligne
- **Service worker + Cache API** : les pages (sauf pages sensibles), scripts et styles sont gardés ; **en ligne, les versions à jour passent toujours en premier** ; le cache sert quand il n'y a pas de réseau ou s'il est lent.
- **Pages sensibles jamais lisibles hors ligne** : inscription, bienvenue, confidentialité, réinitialisation, connexion, badge, examen du compte, préférences, administration → une page « Vous êtes hors ligne » explique pourquoi.
- **Images, vocaux et fichiers déjà vus** : gardés sur l'appareil (jusqu'à 260 médias, 15 Mo maximum par fichier ; les plus anciens sont retirés), lisibles hors ligne, y compris la **lecture des vocaux**.
- **Annonces, profils, favoris déjà consultés** : disponibles hors ligne (copie locale de la base).
- **Indicateur « Hors ligne »** et message « Connexion rétablie ».
- **IndexedDB** : conversations et messages récents, et file d'attente des envois.
- **Manifeste** enrichi : raccourcis (Messages, Publier, Recherche, Notifications), catégories, id.
- **Déconnexion** : tous les messages et médias gardés sur l'appareil sont **effacés**.

## Messagerie « comme WhatsApp »
- **Ouverture instantanée** : la liste des conversations et chaque conversation s'affichent en quelques millisecondes depuis l'appareil, **avant même** que le réseau réponde, puis se mettent à jour en direct.
- **Entièrement lisible hors ligne** : messages échangés, **vocaux**, images, et documents déjà ouverts. Les photos et vocaux récents sont **téléchargés à l'avance** quand on ouvre une conversation en ligne.
- **Écrire hors ligne** : les textes partent dès le retour de la connexion (avec l'horloge « en attente ») ; les **photos, vocaux et documents** sont mis en attente sur l'appareil et **envoyés automatiquement** au retour du réseau.
- **Barre de saisie** : corrigée pour la PWA (plus cachée en bas) : la hauteur de l'écran est mesurée en direct, clavier compris.

## À savoir honnêtement
- **Dépose `sw.js` à chaque mise à jour**, avec tous les autres fichiers.
- Le hors ligne ne garde que ce qui a été **consulté en ligne au moins une fois** ; une annonce jamais ouverte n'est pas disponible. Les documents (PDF…) ne sont disponibles hors ligne que s'ils ont déjà été ouverts.
- Hors ligne, on **ne peut pas** : publier, se connecter, s'inscrire, changer ses informations (ces écrans sont volontairement bloqués).
- L'appareil garde les messages et médias jusqu'à la déconnexion : un téléphone prêté reste lisible tant que le compte est connecté.
- Je n'ai pas pu tester sur un vrai téléphone : testé avec un navigateur de test (toutes les pages se chargent sans erreur, hors ligne vérifié, pages sensibles bloquées). Si la barre de saisie du chat reste mal placée sur ton téléphone, dis-moi le modèle et la version d'Android.
