# Imova — étape 13 : correctifs et améliorations (messagerie, hors ligne, boost, comptes, recadrage)

Dépose **tous** ces fichiers à la racine du dépôt en **remplaçant** les anciens, **y compris `sw.js`**. Aucune nouvelle règle Firestore : ne republie `firestore.rules` que si tu ne l'as pas encore fait pour l'étape 12.

## Bugs corrigés
1. **Compte supprimé** : ses annonces ne s'affichent plus **nulle part** (fil, recherche, suggestions, favoris, page de l'annonce), même plus sous le nom « Utilisateur ». Seule l'administration les voit.
2. **Vocal / photo / document écrits hors ligne** : ils restent **affichés dans la discussion avec l'icône d'attente (horloge)** et partent tout seuls au retour de la connexion (ils ne disparaissent plus).
3. **Rappel « hors ligne »** : la barre permanente est **supprimée**. Un petit bandeau animé apparaît **en haut** seulement quand tu fais une action qui a besoin d'Internet (aimer, suivre, publier, booster, nouvelle discussion…), puis disparaît tout seul (« Connexion rétablie » s'affiche 2 secondes au retour du réseau). Même principe dans la messagerie ; le bandeau permanent de la liste des messages est retiré.
4. **Messagerie** : en-tête fixe comme l'accueil (**logo Imova + notifications + paramètres**, sans recherche ni menu), avec la **barre de recherche collée dessous**, comme sur WhatsApp. Le titre « Messages » est supprimé.
5. **Premier message après « Discuter »** : le message partait mais l'application affichait « Vous n'êtes pas autorisé » et laissait l'icône d'attente jusqu'au rafraîchissement. Cause : l'écoute de la conversation démarrait une seconde avant que le serveur ne la connaisse. L'écoute **réessaie maintenant en silence** : le message s'affiche et passe tout de suite.
6. **Liste des discussions** : un message pas encore envoyé affiche l'**horloge** (et non ✓) ; il passe à ✓ dès que le serveur confirme.
7. **Saisie** : sur téléphone et tablette, **Entrée = nouvelle ligne** (le bouton envoie) ; sur ordinateur, Entrée envoie et Maj+Entrée = nouvelle ligne. Le champ grandit jusqu'à 5-6 lignes.
8. **Enregistrer une image reçue** : bouton **Enregistrer** dans la visionneuse (téléchargement ; feuille de partage sur iPhone).
9. **Comptes du menu** : chaque compte n'apparaît **qu'une fois** (même reconnecté plusieurs fois) ; le **compte connecté est toujours en premier** ; les **noms et photos s'actualisent automatiquement** depuis le profil.
10. **Recadrage avant envoi** : photo de profil (cercle), couverture, photos d'annonce et photos de discussion. Glisser pour déplacer, pincer ou curseur pour zoomer, pivoter, formats (Original, 1:1, 4:3, 16:9), « envoyer sans recadrer ».
11. **Barre du bas** : bouton **Publier** (icône +, mis en avant) entre Messages et Profil.
12. **Sponsorisé** : la mention **« Sponsorisé »** remplace la date de l'annonce, avec un petit **« ? »** qui explique la publicité ; la barre « Sponsorisé » du haut et le menu « Pourquoi je vois cette annonce ? » sont retirés. L'auteur d'une annonce actuellement sponsorisée voit **« En cours de sponsorisation »** à la place de la date ; à la fin, l'annonce redevient normale.
13. **Résultats d'un boost (page blanche)** : je n'ai pas pu reproduire la page blanche (la page s'affiche pour une demande en attente, un boost en cours et un boost terminé avec de vraies dates Firestore). J'ai ajouté un **filet de sécurité** : si une page du boost reste vide ou plante, un message clair avec **« Recharger »** et le détail de l'erreur s'affiche. Si cela se reproduit, note le message affiché et envoie-le-moi.

## Vérifié (faux Firebase)
26 vérifications : annonces d'un compte supprimé masquées, barre du bas à 4 boutons, « Sponsorisé » / « ? » / « En cours de sponsorisation », bandeau hors ligne bref et animé, en-tête de messagerie fixe, horloge dans la liste, comptes sans doublons et noms actualisés, Entrée = nouvelle ligne sur tactile, bouton Enregistrer, vocal en attente affiché, recadrage, premier message d'une discussion, et chargement des 50 pages sans erreur JavaScript. Non testé sur un vrai téléphone ni sur un vrai Firestore.
