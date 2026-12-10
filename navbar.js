// Imova — navbar.js : barre du haut (compacte, fixe), champ « Vous cherchez ? » et barre de navigation du BAS (Accueil, Messages, Profil).
// Chaque page contient <div id="navbar"></div> (barre du haut) et indique son onglet sur le <body> :
//   <body data-tab="home|messages|profile" data-search="true">
// La barre du bas n'apparaît que sur l'accueil, la messagerie et MON profil.
import { icon, hydrateIcons } from './icons.js';
import { isReady, guardLinks } from './pages.js';

const TABS = [
  { key: 'home', href: 'index.html', icon: 'home', label: 'Accueil' },
  { key: 'messages', href: 'messages.html', icon: 'message', label: 'Messages' },
  { key: 'publish', href: 'publish.html', icon: 'plus', label: 'Publier', special: true },
  { key: 'profile', href: 'profile.html', icon: 'user', label: 'Profil' }
];

export function renderNavbar() {
  const host = document.getElementById('navbar');
  const active = document.body.dataset.tab || '';
  const withSearch = document.body.dataset.search === 'true';

  if (host) {
    // Seule la barre du haut reste fixe au défilement ; le champ de recherche défile avec la page (il prenait trop de place).
    host.innerHTML = `
      <header class="navbar">
        <div class="topbar glass">
          <a class="brand" href="index.html" aria-label="Imova, accueil"><img src="logo.svg" width="32" height="32" alt=""><span>Imova</span></a>
          <div class="topbar-actions">
            <a class="icon-btn" href="search.html" aria-label="Rechercher">${icon('search')}</a>
            <a class="icon-btn" href="notifications.html" aria-label="Notifications">${icon('bell')}<span class="badge" data-badge="notifications" hidden></span></a>
            <a class="icon-btn" href="menu.html" aria-label="Menu">${icon('hamburger')}</a>
          </div>
        </div>
      </header>
      ${withSearch ? `<div class="searchrow"><a class="searchpill glass" id="searchPill" href="search.html?focus=1">${icon('search', 18)}<span>Vous cherchez ?</span></a></div>` : ''}`;
    guardLinks(host);
    const pill = host.querySelector('#searchPill');
    if (pill && isReady('search.html')) {
      // Le champ glisse vers le haut avant d'ouvrir la recherche
      pill.addEventListener('click', (e) => {
        e.preventDefault();
        pill.classList.add('opening');
        setTimeout(() => { location.href = 'search.html?focus=1'; }, 180);
      });
    }
  }
  import('./notify.js').then((n) => n.registerSW()).catch(() => {});
  if (active === 'home' || active === 'messages') renderBottomNav(active);
  // pastilles (messages non lus, notifications) : écoute en direct, chargée à part
  import('./badges.js').then((b) => b.initBadges()).catch(() => {});
}

// Barre du bas : renderBottomNav('home' | 'messages' | 'profile') ; renderBottomNav('') la retire
export function renderBottomNav(active) {
  document.getElementById('bottomNav')?.remove();
  if (!active) { document.body.classList.remove('has-bottomnav'); return; }
  const nav = document.createElement('nav');
  nav.id = 'bottomNav';
  nav.className = 'bottomnav';
  nav.setAttribute('aria-label', 'Navigation principale');
  nav.innerHTML = TABS.map((t) => `
    <a href="${t.href}" ${t.key === active ? 'aria-current="page"' : ''} ${t.special ? 'class="bn-publish"' : ''}>
      <span class="bn-ic">${icon(t.icon, 24)}<span class="badge" data-badge="${t.key}" hidden></span></span>
      <span class="bn-label">${t.label}</span>
    </a>`).join('');
  document.body.appendChild(nav);
  document.body.classList.add('has-bottomnav');
  guardLinks(nav);
  hydrateIcons(nav);
  try { setBadge('messages', Number(sessionStorage.getItem('imova-unread')) || 0); } catch (e) { /* ignoré */ }
}

// Profil : la barre du bas n'existe que sur MON profil
export function setActiveTab(key) { renderBottomNav(key === 'profile' || key === 'home' || key === 'messages' ? key : ''); }

// Affiche une pastille : setBadge('messages', 3) ; setBadge('messages', 0) la cache
export function setBadge(name, count) {
  document.querySelectorAll(`[data-badge="${name}"]`).forEach((el) => {
    el.hidden = !(count > 0);
    el.textContent = count > 99 ? '99+' : String(count);
  });
}

renderNavbar();
hydrateIcons();
