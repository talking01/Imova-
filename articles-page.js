// Imova — articles-page.js : articles.html — le magazine immobilier (liste continue, catégories, recherche).
import { whenReady } from './auth.js';
import { fetchArticles, loadMagazineSettings, categoryLabel, articleMs } from './articles.js';
import { loadAuthors } from './properties.js';
import { getUserDoc } from './users.js';
import { ready as visReady, staffRank } from './visibility.js';
import { isConfigured } from './firebase.js';
import { pageHeader, bindBack, emptyState, skeletonCard } from './components.js';
import { icon, hydrateIcons } from './icons.js';
import { esc, timeAgo } from './utils.js';
import { articleCard } from './article-card.js';

const main = document.getElementById('main');
document.getElementById('pageHeader').innerHTML = pageHeader('Magazine');
bindBack();
let all = [], cursor = null, done = false, loading = false, cat = '', q = '', authors = new Map(), cats = [], canWrite = false, io = null;

const card = (a, au, small = false) => articleCard(a, au, cats, small);

function paint() {
  const needle = q.trim().toLowerCase();
  const list = all.filter((a) => (!cat || a.category === cat) && (!needle || `${a.title} ${a.summary} ${(a.tags || []).join(' ')}`.toLowerCase().includes(needle)));
  const box = document.getElementById('mgList');
  if (!list.length) { box.innerHTML = done || all.length ? emptyState({ iconName: 'newspaper', title: all.length ? 'Aucun article trouvé' : "Pas encore d'article", text: all.length ? 'Essayez une autre catégorie ou un autre mot.' : 'Les premiers articles arrivent bientôt.' }) : ''; hydrateIcons(box); return; }
  box.innerHTML = list.map((a, i) => card(a, authors.get(a.authorId), i > 0 && false)).join('') + (done ? '' : '<div id="mgMore" style="height:1px"></div>');
  hydrateIcons(box);
  if (io) io.disconnect();
  const more = document.getElementById('mgMore');
  if (more && 'IntersectionObserver' in window) { io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) loadMore(); }, { rootMargin: '300px' }); io.observe(more); }
}

async function loadMore() {
  if (loading || done) return;
  loading = true;
  try {
    const r = await fetchArticles({ after: cursor, size: 10 });
    cursor = r.cursor; done = r.done;
    const au = await loadAuthors([...new Set(r.items.map((a) => a.authorId))]);
    au.forEach((v, k) => authors.set(k, v));
    all.push(...r.items.filter((a) => !(authors.get(a.authorId) || {}).hidden && !all.some((x) => x.id === a.id)));
    // si une catégorie est choisie, on continue de charger tant qu'il n'y a presque rien à montrer
    paint();
    if (!done && (cat || q) && all.filter((a) => (!cat || a.category === cat)).length < 4) { loading = false; return loadMore(); }
  } catch (e) { console.error(e); document.getElementById('mgList').innerHTML = emptyState({ iconName: 'newspaper', title: 'Chargement impossible', text: 'Vérifiez votre connexion puis réessayez.' }); hydrateIcons(); done = true; }
  loading = false;
}

(async () => {
  if (!isConfigured) { main.innerHTML = emptyState({ iconName: 'newspaper', title: 'Firebase non configuré' }); hydrateIcons(); return; }
  main.innerHTML = skeletonCard() + skeletonCard();
  const [me, set] = await Promise.all([whenReady(), loadMagazineSettings()]);
  cats = set.categories;
  await visReady();
  if (me) { try { const u = await getUserDoc(me.uid); canWrite = (u && u.type === 'agence' && set.agenciesCanPublish) || staffRank() >= 2; } catch (e) { /* ignoré */ } }
  main.innerHTML = `<div class="mg">
    <section class="mg-hero"><span class="ic">${icon('newspaper', 28)}</span><div><h1>Magazine immobilier</h1><p>Conseils, démarches et actualités pour louer, acheter et gérer en toute sécurité en RDC.</p></div></section>
    <label class="mg-search">${icon('search', 20)}<input id="mgQ" type="search" placeholder="Rechercher un article" autocomplete="off" aria-label="Rechercher un article"></label>
    <div class="mg-cats" id="mgCats" role="group" aria-label="Catégories"><button data-c="" aria-pressed="true">Tout</button>${cats.map((c) => `<button data-c="${esc(c.id)}" aria-pressed="false">${esc(c.label)}</button>`).join('')}</div>
    ${canWrite ? `<div class="mg-actions"><a class="btn btn-primary" href="article-edit.html">${icon('plus', 16)} Rédiger un article</a><a class="btn btn-ghost" href="my-articles.html">Mes articles</a></div>` : ''}
    <div class="mg-list" id="mgList"></div></div>`;
  hydrateIcons(main);
  document.getElementById('mgCats').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; cat = b.dataset.c; main.querySelectorAll('#mgCats [data-c]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); paint(); if (!done && all.filter((a) => !cat || a.category === cat).length < 4) loadMore(); });
  document.getElementById('mgQ').addEventListener('input', (e) => { q = e.target.value; paint(); if (!done && q.trim().length > 1) loadMore(); });
  await loadMore();
})();
