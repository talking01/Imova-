// Imova — sw.js : service worker (à déposer à la racine du site, avec les autres fichiers à CHAQUE mise à jour).
//   · fonctionnement HORS LIGNE : les pages (sauf les pages sensibles), les scripts et les styles sont gardés (Cache API) ;
//   · en ligne, les pages et scripts viennent TOUJOURS du réseau (versions à jour), le cache ne sert qu'en secours ou si le réseau tarde ;
//   · images, vocaux et fichiers déjà vus (Cloudinary) : gardés sur l'appareil dans des limites raisonnables, lisibles hors ligne ;
//   · pages sensibles (inscription, confidentialité, connexion, badge, examen, administration...) : JAMAIS gardées, jamais lisibles hors ligne ;
//   · notifications du navigateur (clic → ouvre la bonne page).
const VERSION = '88a78937b6';
const SHELL = 'imova-shell-' + VERSION;
const FB = 'imova-firebase-v1';
const MEDIA = 'imova-media'; // survit aux mises à jour : médias des messages
const MEDIA_MAX = 260;       // nombre maximal de médias gardés (les plus anciens sont retirés)
const MEDIA_MAX_BYTES = 15 * 1024 * 1024;
const NET_TIMEOUT = 2500;
const PRECACHE = ["404.html", "about.html", "account-actions.js", "account-guard.js", "account-status.js", "account.js", "accounts.js", "admin-articles.js", "admin-boost-settings.js", "admin-boosts.js", "admin-dashboard.js", "admin-examinations.js", "admin-moderation.js", "admin-notifications.js", "admin-properties.js", "admin-reports.js", "admin-settings.js", "admin-stats.js", "admin-users.js", "admin-verifications.js", "admin.css", "admin.js", "agencies.html", "agencies.js", "app-config.js", "article-card.js", "article-edit.html", "article-edit.js", "article-page.js", "article-rich.js", "article.html", "articles-page.js", "articles.html", "articles.js", "auth.js", "badge-config.js", "badge-expiry.js", "badge-rules.js", "badge.js", "badges.js", "boost-config.js", "boost-detail.html", "boost-detail.js", "boost-page.js", "boost.css", "boost.html", "boosts-page.js", "boosts.html", "boosts.js", "broadcast-sync.js", "charts.js", "chat.html", "chat.js", "cloudinary.js", "components.css", "components.js", "concepts.js", "contact.html", "cropper.js", "dashboard.css", "dashboard.html", "dashboard.js", "deals.js", "doc-upload.js", "examination.js", "faq.html", "favorites.html", "favorites.js", "feed.js", "firebase-config.js", "firebase.js", "followers.html", "followers.js", "follows.js", "forms.css", "guards.js", "help.html", "help.js", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "icons.js", "identity.js", "index.html", "interests.js", "legal-badges.html", "legal-boost.html", "legal-conditions.html", "legal-confidentialite.html", "legal-content.js", "legal-cookies.html", "legal-page.js", "legal-publication.html", "legal-risques.html", "legal-signalement.html", "legal-suppression.html", "legal.css", "likes.js", "local-store.js", "login.js", "logo.svg", "magazine.css", "main.css", "manifest.json", "menu.html", "menu.js", "messages.css", "messages.html", "messages.js", "messaging.js", "modal.js", "moderation-menu.js", "my-articles.html", "my-articles.js", "navbar.js", "notifications.html", "notifications.js", "notifs.js", "notify.js", "offline.html", "offline.js", "page-guard.js", "pages.js", "personal.js", "policy.html", "postcard.js", "preferences.js", "prefs-ui.js", "presence.js", "privacy.css", "privacy.js", "profile.css", "profile.html", "profile.js", "properties.js", "property.html", "property.js", "publish.css", "publish.html", "publish.js", "qr-card.js", "qrcode.js", "rating-modal.js", "reco-store.js", "recommend.js", "register.css", "register.js", "reports.js", "reset.js", "responsive.css", "reviews-page.js", "reviews.html", "reviews.js", "richtext.js", "roles.js", "search-page.js", "search.html", "search.js", "settings.js", "sharing.js", "stats.js", "theme.js", "users.js", "utils.js", "validation.js", "verif-view.js", "verification.js", "viewer.js", "visibility.js", "voice.js", "welcome.js"];
const BASE = new URL(self.registration.scope).pathname;
const SENSITIVE = /^(register|welcome|privacy|reset|login|badge|examination|preferences)\.html$|^admin[^/]*\.html$/;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    await Promise.allSettled(PRECACHE.map((u) => cache.add(new Request(u, { cache: 'reload' }))));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keep = [SHELL, FB, MEDIA];
    for (const k of await caches.keys()) if (!keep.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

const rel = (url) => url.pathname.slice(BASE.length) || 'index.html';

async function offlinePage() { return (await caches.match('offline.html')) || new Response('Hors ligne', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); }

// Réseau d'abord (version à jour) ; si le réseau est absent ou trop lent, on prend la copie gardée
async function networkFirst(req, key, store) {
  const cache = await caches.open(SHELL);
  const cached = await cache.match(key, { ignoreSearch: true });
  const net = fetch(req).then((res) => { if (res && res.ok && store) cache.put(key, res.clone()); return res; });
  if (!cached) return net;
  const timer = new Promise((resolve) => setTimeout(() => resolve(null), NET_TIMEOUT));
  try { const first = await Promise.race([net, timer]); if (first) return first; } catch (e) { return cached; }
  net.catch(() => {});
  return cached;
}

async function trimMedia(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MEDIA_MAX; i++) await cache.delete(keys[i]);
}

// Médias (images, vocaux, fichiers) : copie gardée d'abord ; lecture par morceaux (Range) pour les vocaux
async function media(req) {
  const cache = await caches.open(MEDIA);
  const key = new Request(req.url);
  let res = await cache.match(key);
  if (!res) {
    try {
      const net = await fetch(req.url, { mode: 'cors', credentials: 'omit' });
      if (!net.ok) return net;
      const len = Number(net.headers.get('content-length') || 0);
      if (len && len > MEDIA_MAX_BYTES) return net;
      await cache.put(key, net.clone());
      trimMedia(cache);
      res = net;
    } catch (e) { return Response.error(); }
  }
  const range = req.headers.get('range');
  if (!range) return res;
  const buf = await res.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
  const start = m[1] ? Number(m[1]) : 0;
  const end = m[2] ? Math.min(Number(m[2]), buf.byteLength - 1) : buf.byteLength - 1;
  return new Response(buf.slice(start, end + 1), { status: 206, headers: { 'Content-Type': res.headers.get('Content-Type') || 'audio/webm', 'Content-Range': `bytes ${start}-${end}/${buf.byteLength}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    const r = rel(url);
    if (req.mode === 'navigate') {
      e.respondWith((async () => {
        if (SENSITIVE.test(r)) { try { return await fetch(req); } catch (err) { return offlinePage(); } }
        const key = new Request(url.origin + url.pathname);
        try { return await networkFirst(req, key, true); } catch (err) { return offlinePage(); }
      })());
      return;
    }
    if (/\.(js|css|json|svg|png|jpg|jpeg|webp|ico|woff2?)$/.test(r) && !SENSITIVE.test(r)) {
      e.respondWith(networkFirst(req, new Request(url.origin + url.pathname), true).catch(() => Response.error()));
    }
    return;
  }
  if (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) {
    e.respondWith((async () => {
      const cache = await caches.open(FB);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    })());
    return;
  }
  if (url.hostname === 'res.cloudinary.com') { e.respondWith(media(req)); }
});

self.addEventListener('message', (e) => {
  const t = e.data && e.data.type;
  if (t === 'wipe') e.waitUntil(caches.delete(MEDIA));
  if (t === 'skip') self.skipWaiting();
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './index.html';
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if ('focus' in c) { await c.focus(); if ('navigate' in c) { try { await c.navigate(url); } catch (err) { /* ignoré */ } } return; }
    }
    if (self.clients.openWindow) await self.clients.openWindow(url);
  })());
});
