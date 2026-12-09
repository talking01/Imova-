# Imova — Phase 3, étape 12 : système de boost (promotion payante) et pages juridiques

Dépose **tous** ces fichiers à la racine de ton dépôt GitHub en **remplaçant** les anciens, **y compris `sw.js`**. Ne remplace pas `firebase-config.js` ni `app-config.js`. **Publie le nouveau `firestore.rules`** (obligatoire).

## Le boost, comme sur Facebook
Un annonceur peut **booster une annonce ou son profil** : menu ⋮ de l'annonce → « Booster cette annonce », menu du profil → « Booster mon profil », Menu → « Booster / Mes boosts », ou depuis son tableau de bord.

**Assistant de création en 5 étapes** (`boost.html`, une seule page avec barre de prix fixe en bas) :
1. **Cible** : une de ses annonces actives, ou son profil.
2. **Objectif** : plus de vues, plus de messages, plus d'abonnés, plus de visites du profil.
3. **Audience** : personnes touchées **par jour** (200, 500, 1 000, 2 500, 5 000, 10 000), **sexe**, **tranche d'âge** (18 à 65+), **centres d'intérêt** (maisons, appartements, terrains, bureaux, location, achat), **zones (communes)**, avec **aperçu** de la publicité « Sponsorisé ».
4. **Durée et calendrier** : 1 à 30 jours (boutons +/−, raccourcis), démarrage **dès la validation** ou **à une date programmée**, date de fin calculée.
5. **Résumé et paiement** : prix détaillé (portée × jours, majoration de ciblage, remise de durée, code promo), équivalent en dollars, **résultats estimés**, paiement **Mobile Money** (numéro copiable), numéro payeur, **référence de transaction**, capture facultative.

**Prix (réglable par l'administration)** : ex. 200 personnes/jour = 3 000 FC/jour × le nombre de jours. Majorations de ciblage (+10 % par type, réglable), remises de durée (7, 14, 30 jours), codes promo, multiplicateur profil, limites.

**Validation par l'administration** (pas de paiement intégré) : *Administration → Boosts*. La demande arrive « À valider » avec la référence, le montant, la capture et l'audience. L'administrateur **valide** (le paiement est confirmé, le boost démarre à sa date et la fin est calculée) ou **refuse avec motif**. Il peut aussi **mettre en pause, reprendre, prolonger ou arrêter** un boost. L'annonceur est **notifié** à chaque étape. Un résumé des **encaissements** (mois, total) est affiché.

**Arrêt automatique** : un boost n'est plus jamais diffusé après sa date de fin (ni quand le total de personnes à toucher est atteint). Il est ensuite marqué « Terminé » avec un **bilan** envoyé à l'annonceur.

**Diffusion** : les annonces sponsorisées s'insèrent dans le fil (après la 2e carte puis régulièrement) avec la mention **« Sponsorisé »** ; les profils sponsorisés apparaissent en tête des suggestions. Le ciblage est calculé **sur l'appareil du visiteur** à partir de son propre compte (sexe, âge) et de ses intérêts : **l'annonceur ne reçoit jamais ces données**. Chaque personne voit une même publicité au plus une fois par jour ; vous ne voyez jamais vos propres publicités. Le visiteur peut faire **« Pourquoi cette pub ? »**, **masquer** la publicité ou la signaler.

**Suivi pour l'annonceur** : *Mes boosts* (en cours / en attente / terminés, avec avancement, pause/reprise, annulation, **relancer**) et **page de résultats** : personnes touchées, clics, taux de clic, coût par clic, **courbes par jour**, audience, étapes (demande → paiement vérifié → diffusion → terminé), paiement (correction de la référence possible), et **reçu imprimable**.

Autres ajouts : notifications « boost » (demande envoyée, validé, refusé, en pause, prolongé, terminé), carte « Boosts à valider » sur le tableau de bord de l'administration, résumé des boosts sur le tableau de bord des comptes.

## Politiques et pages juridiques
- **Document Word mis à jour** : `Imova_Politiques_Confidentialite_et_Conditions_MAJ.docx` (9 pages, 39 pages Word) à partir de votre fichier : confidentialité (données réelles collectées, messagerie, hors ligne, boost, modération, 18 ans…), conditions générales (messagerie, annonces conclues, restrictions/suspensions, boost), badges (durées et tarifs), cookies (stockage local, hors ligne), signalement (mesures), règles de publication, risques (annonces sponsorisées), suppression, et **une nouvelle page : Conditions de la publicité et du boost**. Les informations à renseigner (nom légal, adresse, e-mail, durées de conservation) sont **surlignées en jaune** et listées en dernière page.
- **Sur le site** : `policy.html` devient un **centre juridique** (9 cartes) et chaque document a sa propre page (`legal-confidentialite.html`, `legal-conditions.html`, `legal-badges.html`, `legal-cookies.html`, `legal-signalement.html`, `legal-publication.html`, `legal-risques.html`, `legal-suppression.html`, `legal-boost.html`) avec sommaire cliquable, sections numérotées, barre de lecture, retour en haut et bouton « Écrire au support ». Les anciens liens `policy.html#conditions` fonctionnent toujours.

## À savoir honnêtement
- **Pas de paiement intégré** : tout passe par votre vérification manuelle. Renseignez vos numéros dans *Boosts → Tarifs*.
- **Les politiques doivent être relues par un juriste** avant publication ; les mentions légales ne sont pas inventées.
- Sans serveur, la **fin « Terminé »** et le bilan s'enregistrent quand l'annonceur ou un administrateur ouvre l'application ; la **diffusion**, elle, s'arrête exactement à l'heure.
- Le nombre de « personnes touchées » compte un visiteur une fois par jour (c'est une mesure d'audience, pas un décompte parfait).
- Les **codes promo** peuvent être lus techniquement par les comptes connectés : n'y mettez pas de codes confidentiels.
- Testé avec un faux Firebase (30 vérifications du parcours complet : création, calcul des prix, validation, diffusion ciblée, clic, masquage, pause/reprise, arrêt automatique, refus, tarifs, toutes les pages sans erreur). Je n'ai pas pu tester sur un vrai Firebase ni sur un téléphone ; les règles de sécurité des boosts sont à vérifier en réel.
