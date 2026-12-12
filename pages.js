// Imova — pages.js : liste des pages déjà livrées.
// Ajoutez le nom d'une page ici dès qu'elle est terminée. Tant qu'une page n'est pas dans la liste,
// les liens qui y mènent affichent un message au lieu d'ouvrir une page inexistante.
import { toast } from './utils.js';

export const READY = ['index.html', '404.html', 'menu.html', 'property.html', 'login.html', 'register.html', 'reset.html', 'profile.html', 'followers.html', 'reviews.html', 'publish.html', 'search.html', 'favorites.html', 'agencies.html', 'messages.html', 'chat.html', 'help.html', 'badge.html', 'privacy.html', 'notifications.html', 'examination.html', 'boost.html', 'about.html', 'faq.html', 'contact.html', 'articles.html', 'article.html', 'article-edit.html', 'my-articles.html', 'admin-articles.html', 'policy.html', 'legal-confidentialite.html', 'legal-conditions.html', 'legal-badges.html', 'legal-cookies.html', 'legal-signalement.html', 'legal-publication.html', 'legal-risques.html', 'legal-suppression.html', 'legal-boost.html', 'boosts.html', 'boost-detail.html', 'admin-boosts.html', 'admin-boost-settings.html', 'admin-examinations.html', 'admin-notifications.html', 'welcome.html', 'policy.html', 'preferences.html', 'dashboard.html', 'admin.html', 'admin-users.html', 'admin-agencies.html', 'admin-properties.html', 'admin-reports.html', 'admin-moderation.html', 'admin-verifications.html', 'admin-stats.html', 'admin-settings.html'];

export const isReady = (href) => READY.includes(String(href).split('?')[0].split('#')[0]);

export function notReadyMessage() {
  toast('Cette page sera disponible à une prochaine étape.');
}

// Sur tous les liens <a> d'un bloc, bloque ceux qui mènent à une page pas encore livrée
export function guardLinks(root = document) {
  root.querySelectorAll('a[href]').forEach((a) => {
    const href = a.getAttribute('href');
    if (/^(https?:|mailto:|tel:|#)/.test(href) || isReady(href)) return;
    a.addEventListener('click', (e) => { e.preventDefault(); notReadyMessage(); });
  });
}
