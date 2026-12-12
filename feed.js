// Imova — feed.js : le fil d'annonces de index.html (défilement continu)
// Un seul fil : les annonces de tous les utilisateurs, classées selon vos centres d'intérêt (et par fraîcheur au début).
import { fetchArticles, loadMagazineSettings } from './articles.js';
import { articleCard } from './article-card.js';
import { eligibleBoosts, trackBoost } from './boosts.js';
import { fetchProperties, loadAuthors, fetchByIds, getProperty } from './properties.js';
import { buildForYou, suggestProfiles, ensureRecommendations } from './recommend.js';
import { getLikedSet, getFavoriteIds } from './likes.js';
import { markSeen, getProfile, personalizationOn } from './interests.js';
import { follow } from './follows.js';
import { whenReady } from './auth.js';
import { requireAuth } from './guards.js';
import { createPostCard } from './postcard.js';
import { skeletonCard, emptyState, verifiedMark } from './components.js';
import { isConfigured } from './firebase.js';
import { hydrateIcons, icon } from './icons.js';
import { esc, toast, explainError } from './utils.js';
import { optimized } from './viewer.js';
import { getSettings } from './verification.js';

const feed = document.getElementById('feed');
const end = document.getElementById('feedEnd');
const notice = document.getElementById('setupNotice');
const cacheNotice = document.getElementById('cacheNotice');
let me = null;
let run = 0;                    // change à chaque redémarrage du fil : les chargements anciens sont abandonnés
let loading = false, done = false, first = true;
let ranked = [], idx = 0, recentCursor = null, recentDone = false, seen = new Set(); // fil « Pour vous »
const states = { liked: new Set(), faved: new Set() };
let favLoaded = false;

async function loadStates(ids) {
  if (!me) return;
  try {
    if (!favLoaded) { (await getFavoriteIds(me.uid)).forEach((id) => states.faved.add(id)); favLoaded = true; }
  } catch (e) { favLoaded = true; }
  try { (await getLikedSet(me.uid, ids)).forEach((id) => states.liked.add(id)); } catch (e) { /* ignoré */ }
}

async function appendCards(entries, my) {
  entries = entries.filter((e) => !adProps.has(e.p && e.p.id ? e.p.id : e.id));
  const ids = entries.map((e) => e.p.id);
  const [authors] = await Promise.all([loadAuthors(entries.map((e) => e.p.authorId)), loadStates(ids)]);
  if (my !== run) return;
  entries.forEach((e) => feed.appendChild(createPostCard(e.p, authors.get(e.p.authorId), { state: states, reason: e.reason })));
  markSeen(ids);
  await insertAds(entries, my);
  hydrateIcons(feed);
}

// Annonces sponsorisées (boosts) : une après la 2e carte du premier lot, puis une toutes les 3-4 cartes, étiquetées « Sponsorisé »
const adShown = new Set(), adProps = new Set();
async function insertAds(entries, my) {
  if (!me) return;
  try {
    const ads = (await eligibleBoosts('property', { limit: first ? 2 : 1 })).filter((b) => !adShown.has(b.id));
    if (!ads.length || my !== run) return;
    const cards = [...feed.querySelectorAll(':scope > article.post')].slice(-entries.length);
    for (let i = 0; i < ads.length; i++) {
      const b = ads[i];
      const p = await getProperty(b.targetId).catch(() => null);
      if (!p || p.status !== 'active' || my !== run) continue;
      const authors = await loadAuthors([p.authorId]);
      adShown.add(b.id); adProps.add(p.id);
      // l'annonce sponsorisée remplace sa version normale : elle ne s'affiche pas deux fois
      feed.querySelectorAll(`article.post[data-pid="${p.id}"]:not(.sponsored)`).forEach((x) => x.remove());
      const anchor = cards[Math.min(first ? 1 + i * 4 : 2, cards.length - 1)];
      if (anchor) anchor.after(createPostCard(p, authors.get(p.authorId), { state: states, sponsored: b }));
    }
  } catch (e) { /* les publicités sont facultatives */ }
}

function showCache(on) { cacheNotice.hidden = !on; }

async function nextBatch() {
  if (first) {
    // connecté : recommandations enregistrées dans la base (calculées à partir de vos actions, préférences, abonnements...)
    const stored = me ? await ensureRecommendations(me).catch(() => null) : null;
    const hidden = personalizationOn() ? getProfile().hidden : new Set();
    if (stored && stored.properties && stored.properties.length) {
      ranked = stored.properties.filter((e) => !hidden.has(e.id)).map((e) => ({ id: e.id, p: null, reason: e.reason }));
      ranked.forEach((r) => seen.add(r.id));
      recentCursor = null; recentDone = false;
      showCache(false);
    } else {
      const built = await buildForYou({ me });
      ranked = built.ranked.map((r) => ({ id: r.p.id, p: r.p, reason: r.reason }));
      ranked.forEach((r) => seen.add(r.id));
      recentCursor = built.recentCursor; recentDone = built.recentDone;
      showCache(built.fromCache);
    }
  }
  let batch = ranked.slice(idx, idx + 8);
  idx += batch.length;
  // les recommandations enregistrées ne contiennent que les identifiants : on charge les annonces de cette page
  const missing = batch.filter((e) => !e.p).map((e) => e.id);
  if (missing.length) {
    const got = await fetchByIds(missing);
    const byId = new Map(got.map((p) => [p.id, p]));
    batch.forEach((e) => { if (!e.p) e.p = byId.get(e.id) || null; });
    batch = batch.filter((e) => e.p);
  }
  if (batch.length < 8 && !recentDone) {
    const res = await fetchProperties({ after: recentCursor });
    recentCursor = res.cursor; recentDone = res.done;
    res.items.filter((p) => !seen.has(p.id)).forEach((p) => { seen.add(p.id); batch.push({ id: p.id, p, reason: '' }); });
  }
  done = idx >= ranked.length && recentDone;
  return batch;
}

async function loadMore() {
  if (loading || done || !isConfigured) return;
  loading = true;
  const my = run;
  const holder = document.createElement('div');
  holder.className = 'feed';
  holder.innerHTML = skeletonCard() + (first ? skeletonCard() : '');
  feed.appendChild(holder);
  try {
    const batch = await nextBatch();
    if (my !== run) return;
    holder.remove();
    await appendCards(batch, my);
    if (my !== run) return;
    if (first && batch.length === 0) {
      feed.innerHTML = emptyState({ iconName: 'building', title: 'Aucune annonce pour le moment', text: 'Les nouvelles annonces apparaîtront ici.' });
    }
    if (first && batch.length) { insertSuggestions(my); insertMagazine(my); }
    first = false;
  } catch (e) {
    console.error(e);
    if (my !== run) return;
    holder.innerHTML = `<div class="empty"><h2>Chargement impossible</h2><p>${esc(explainError(e))}</p><button class="btn btn-primary" id="retry">Réessayer</button></div>`;
    holder.querySelector('#retry').onclick = () => { holder.remove(); loading = false; loadMore(); };
    return;
  } finally {
    if (my === run) loading = false;
  }
}

// « Profils à suivre » : une rangée glissée après la 4e annonce
// Section « Derniers articles » du magazine (sous les annonces)
async function insertMagazine(my) {
  try {
    const [{ items }, set] = await Promise.all([fetchArticles({ size: 5 }), loadMagazineSettings()]);
    if (my !== run || !items.length) return;
    const authors = await loadAuthors([...new Set(items.map((a) => a.authorId))]);
    const list = items.filter((a) => !(authors.get(a.authorId) || {}).hidden);
    if (!list.length) return;
    const cards = feed.querySelectorAll(':scope > article.post');
    const anchor = cards[Math.min(6, cards.length - 1)];
    if (!anchor) return;
    const sec = document.createElement('section');
    sec.className = 'mg-home';
    sec.innerHTML = `<h3 class="sec">Magazine immobilier <a href="articles.html">Tout voir</a></h3><div class="row">${list.map((a) => articleCard(a, authors.get(a.authorId), set.categories)).join('')}</div>`;
    anchor.after(sec);
    hydrateIcons(sec);
  } catch (e) { /* le magazine est facultatif */ }
}

async function insertSuggestions(my) {
  try {
    const list = await suggestProfiles({ me, limit: 8 });
    const [ad] = me ? await eligibleBoosts('profile', { limit: 1 }) : [];
    let adUser = null;
    if (ad && !list.some(({ u }) => u.id === ad.targetId)) { try { const au = await getUserDoc(ad.targetId); if (au && au.name) adUser = { u: { ...au, id: ad.targetId }, reason: 'Sponsorisé' }; } catch (e) { /* ignoré */ } }
    if (my !== run || (!list.length && !adUser)) return;
    const cards = feed.querySelectorAll(':scope > article.post');
    const anchor = cards[Math.min(3, cards.length - 1)];
    if (!anchor) return;
    const sec = document.createElement('section');
    sec.className = 'suggest';
    sec.innerHTML = `<h3>Profils à suivre</h3><div class="suggest-row">${[...(adUser ? [adUser] : []), ...list].map(({ u, reason }) => `
      <div class="card suggest-card${adUser && u.id === adUser.u.id ? ' sponsored' : ''}" ${adUser && u.id === adUser.u.id ? `data-boost="${esc(ad.id)}"` : ''}>${adUser && u.id === adUser.u.id ? '<span class="sp-tag">Sponsorisé</span>' : ''}
        <a href="profile.html?id=${encodeURIComponent(u.id)}" class="avatar">${u.photoUrl ? `<img src="${esc(optimized(u.photoUrl, 120))}" alt="">` : esc((u.name || '?').trim().charAt(0).toUpperCase())}</a>
        <strong>${esc(u.name)}${verifiedMark(u.verified, 14)}</strong>
        <small>${esc(reason)}</small>
        <button class="btn btn-primary" data-follow="${esc(u.id)}">Suivre</button>
      </div>`).join('')}</div>`;
    anchor.after(sec);
    if (adUser) {
      const card = sec.querySelector('[data-boost]');
      if ('IntersectionObserver' in window && card) { const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { setTimeout(() => trackBoost(ad, 'imp'), 800); io.disconnect(); } }, { threshold: 0.6 }); io.observe(card); }
      if (card) card.addEventListener('click', (e) => { if (e.target.closest('a')) trackBoost(ad, 'click'); if (e.target.closest('[data-follow]')) trackBoost(ad, 'follow'); });
    }
    sec.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-follow]');
      if (!b || !requireAuth('suivre ce profil')) return;
      b.disabled = true;
      try { await follow(me.uid, b.dataset.follow); try { sessionStorage.removeItem('imova-suggest'); } catch (x) { /* ignoré */ } b.textContent = 'Abonné'; b.classList.replace('btn-primary', 'btn-ghost'); toast('Vous suivez ce profil'); }
      catch (err) { console.error(err); toast(explainError(err)); b.disabled = false; }
    });
  } catch (e) { /* les suggestions sont facultatives */ }
}

async function start() {
  run++;
  loading = false; done = false; first = true; ranked = []; idx = 0; recentCursor = null; recentDone = false; seen = new Set();
  feed.innerHTML = '';
  showCache(false);
  if (!isConfigured) return;
  me = await whenReady();
  loadMore();
}

document.getElementById('cacheRetry').addEventListener('click', start);

// Bandeau d'annonce défini par l'administration (réglages de la plateforme)
if (isConfigured) {
  getSettings().then((s) => {
    const a = s && s.announcement;
    if (!a || !a.enabled || !a.text) return;
    const key = 'imova-ann-' + a.text.length + a.text.slice(0, 12);
    try { if (sessionStorage.getItem(key)) return; } catch (e) { /* ignoré */ }
    const el = document.getElementById('announce');
    el.innerHTML = `${icon('info', 18)}<span>${esc(a.text)}</span><button type="button" aria-label="Fermer">${icon('close', 16)}</button>`;
    el.hidden = false;
    el.querySelector('button').onclick = () => { el.hidden = true; try { sessionStorage.setItem(key, '1'); } catch (e) { /* ignoré */ } };
  }).catch(() => {});
}

if (!isConfigured) {
  notice.hidden = false;
  feed.innerHTML = emptyState({ iconName: 'building', title: 'Aucune annonce à afficher', text: 'Connectez Firebase pour voir les annonces.' });
} else {
  start();
}

// Fil continu : on charge la suite quand le bas de la liste approche
new IntersectionObserver((entries) => { if (entries[0].isIntersecting && !first) loadMore(); }, { rootMargin: '600px' }).observe(end);
