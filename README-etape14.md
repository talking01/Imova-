# Imova — étape 14 : le Magazine immobilier (articles) et les pages d'information

Dépose **tous** ces fichiers à la racine du dépôt en **remplaçant** les anciens, **y compris `sw.js`**. **Publie le nouveau `firestore.rules`** (obligatoire pour le magazine).

## Ce qui manquait par rapport au cahier des charges (état des lieux)
**Fait avant cette étape** : comptes, profils, annonces, recherche, favoris, J'aime, avis, messagerie complète, notifications, administration, badge de vérification, boost, modération, hors ligne, pages juridiques.
**Fait dans cette étape** : le **magazine** (articles, catégories, commentaires, modération), les pages **À propos, FAQ, Contact**, le **plan du site** et robots.txt.
**Reste à faire** (étapes suivantes, par ordre d'utilité) :
1. **Aperçus de partage** (WhatsApp, Facebook) : un site hébergé sans serveur ne peut pas afficher l'image et le titre d'une annonce dans l'aperçu d'un lien. Il faut une fonction côté serveur (Netlify) : à étudier avec toi, car elle impose un dossier de fonctions.
2. **Recherches enregistrées et alertes** (« prévenez-moi quand une annonce correspond »).
3. **Notifications push** (téléphone fermé) : aujourd'hui, les notifications arrivent quand l'application est ouverte.
4. **Page Paiements de l'administration** (journal unique des paiements de badges et de boosts, total par période, export).
5. **Agents d'une agence** (équipe autorisée à publier pour l'agence) et réseaux sociaux de l'agence.
6. **Vérification de l'e-mail** à l'inscription.
7. Suppression réelle des fichiers Cloudinary (impossible sans serveur : à documenter).

## Le magazine
- **`articles.html`** : liste continue des articles, **recherche**, **catégories** (conseils pour louer, achat d'une parcelle, documents à vérifier, prévention des arnaques, conseils aux propriétaires, démarches en RDC, gestion locative, entretien, tendances du marché), lisible **sans compte**.
- **`article.html?slug=…`** : image de couverture, catégorie, titre, auteur (lien vers son profil), date, temps de lecture, résumé, contenu mis en forme, mots-clés, **partage** (natif, copier le lien, WhatsApp, Facebook), **commentaires** (comptes connectés), **« À lire aussi »**, titre de page, description et lien canonique. Le lien ne change jamais (identifiant unique dérivé du titre).
- **Rédiger** (`article-edit.html`) : réservé aux **agences** et à l'**équipe**. Image de couverture **recadrée**, titre, résumé, catégorie, mots-clés, **éditeur** (titres, sous-titres, gras, italique, souligné, listes, citation, alignement, liens) avec compteur (20 000 caractères), **aperçu**, **brouillon** ou **publication**.
- **Mes articles** (`my-articles.html`) : publiés, brouillons, masqués ; modifier, publier/dépublier, supprimer.
- **Accueil** : section **« Magazine immobilier »** sous les annonces ; **profil d'agence** : onglet **Articles** ; **menu** : entrée Magazine.
- **Administration → Magazine** : tous les articles (masquer avec motif, réafficher, supprimer ; l'auteur est **notifié**), **commentaires** (suppression), **réglages** : autoriser ou fermer la publication aux agences, gérer les **catégories**.
- Un compte supprimé ou suspendu disparaît aussi du magazine.

## Pages d'information
`about.html` (À propos), `faq.html` (15 questions), `contact.html` ; elles figurent dans le **Centre juridique** (`policy.html`, désormais 12 documents).

## Plan du site
`sitemap.xml` et `robots.txt` sont fournis. **Remplace `https://VOTRE-SITE.netlify.app/` par l'adresse réelle de ton site** dans ces deux fichiers.

## À savoir honnêtement
- Les **aperçus de partage** d'un article (image et titre dans WhatsApp/Facebook) ne s'affichent pas encore pour les liens : voir le point 1 ci-dessus. Le lien, lui, fonctionne partout.
- La recherche du magazine filtre les articles déjà chargés (titre, résumé, mots-clés).
- Testé avec un faux Firebase (26 vérifications du parcours complet) ; non testé sur un vrai Firestore ni un téléphone. Les règles de sécurité du magazine sont à vérifier en réel.
