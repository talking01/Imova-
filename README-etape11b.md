# Imova — étape 11 (correctifs) : marquage vendu/loué/acquis, barre du bas, messagerie

Dépose **tous** ces fichiers à la racine en remplaçant les anciens, **y compris `sw.js`**. Publie le nouveau `firestore.rules` (obligatoire pour « Enregistrer » dans le marquage).

## Marquage « vendu, loué, acquis » : corrigé
- **Cause du bouton « Enregistrer » qui ne répondait pas** : la fenêtre était trop haute pour l'écran, et ses boutons restaient hors de portée / sous d'autres éléments. Les fenêtres sont maintenant **défilables**, leurs boutons **restent toujours visibles** en bas, et elles passent **au-dessus** de la barre de navigation.
- **Vrais choix cochés** (avec encoche pleine visible) : **« Le bien a été… » Vendu / Loué / Déjà acquis** (cette réponse devient le **badge** affiché sur l'annonce, avec un aperçu), puis **Garder visible / Retirer des listes**.
- Enregistrement : la carte affiche **tout de suite** son badge, sans recharger la page. Si l'enregistrement est refusé par Firestore, la fenêtre l'explique (« publiez la dernière version de firestore.rules »).

## Barre du haut et barre du bas
- Sur l'accueil, **seule la barre du haut reste fixe** (logo, recherche, notifications, menu) : elle est beaucoup plus petite. Le **champ « Vous cherchez ? » défile** avec la page.
- **Accueil, Messages, Profil** sont dans une **barre fixe en bas** (icônes plus grandes, libellés, onglet actif en doré, pastille des messages non lus, marge pour les téléphones à barre de gestes).
- Elle n'apparaît **que sur l'accueil, la messagerie et MON profil** (pas sur le profil d'un autre, la recherche, etc.).
- **Nouvelle icône de menu** (trois traits) et **nouvelle icône de messagerie** (bulle arrondie).

## Messagerie : message « hors connexion » corrigé
Le bandeau « Hors connexion… » ne s'affiche **plus que lorsque l'appareil est réellement hors ligne**, et disparaît tout seul au retour du réseau.

## Vérifié
25 vérifications automatiques passées (barres fixes pendant le défilement, barre du bas, bandeau, marquage vendu/loué/acquis avec archivage et retrait, badge vu par les autres, annonces archivées, tableau de bord des annonces conclues, J'aime et favoris colorés, tableau de bord et statistiques d'administration). Non testé sur un vrai téléphone.
