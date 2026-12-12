// Imova — article-page.js : article.html?slug=… — un article du magazine (lecture publique, partage, commentaires, recommandations).
import { whenReady } from './auth.js';
import { getArticle, fetchArticles, listComments, addComment, deleteComment, deleteArticle, moderateArticle, loadMagazineSettings, categoryLabel, articleMs } from './articles.js';
import { sanitizeArticle } from './article-rich.js';
import { loadAuthors } from './properties.js';
import { ready as visReady, staffRank } from './visibility.js';
import { guardAction } from './utils.js';
import { isConfigured } from './firebase.js';
import { pageHeader, bindBack, emptyState, skeletonCard } from './components.js';
import { icon, hydrateIcons } from './icons.js';
import { esc, toast, explainError, param, timeAgo } from './utils.js';
import { openModal } from './modal.js';
import { copyLink, shareLink } from './sharing.js';
import { optimized } from './viewer.js';
import { articleCard } from './article-card.js';

const main = document.getElementById('main');
document.getElementById('pageHeader').innerHTML = pageHeader('Magazine');
bindBack();
let me = null, a = null, au = null, cats = [];
const url = () => { const u = new URL('article.html', document.baseURI); u.searchParams.set('slug', a.id); return u.href; };

function setMeta() {
  document.title = `${a.title} — Imova`;
  const set = (sel, attr, v) => { let el = document.head.querySelector(sel); if (!el) { el = document.createElement('meta'); const [k, n] = sel.replace(/[\[\]"]/g, '').split('='); el.setAttribute(k.replace('meta', '').trim() || 'name', n); document.head.appendChild(el); } el.setAttribute(attr, v); };
  const d = (a.summary || '').slice(0, 160);
  set('meta[name="description"]', 'content', d); set('meta[property="og:title"]', 'content', a.title); set('meta[property="og:description"]', 'content', d); set('meta[property="og:type"]', 'content', 'article');
  if (a.coverUrl) set('meta[property="og:image"]', 'content', optimized(a.coverUrl, 1200));
  let l = document.head.querySelector('link[rel=canonical]'); if (!l) { l = document.createElement('link'); l.rel = 'canonical'; document.head.appendChild(l); } l.href = url();
}

async function renderComments() {
  const box = document.getElementById('cmList'); if (!box) return;
  let list = []; try { list = await listComments(a.id); } catch (e) { box.innerHTML = '<p class="muted">Commentaires indisponibles.</p>'; return; }
  const users = await loadAuthors([...new Set(list.map((c) => c.authorId))]);
  document.getElementById('cmCount').textContent = list.length ? ` (${list.length})` : '';
  box.innerHTML = list.length ? list.map((c) => { const u = users.get(c.authorId) || {}; const mine = me && c.authorId === me.uid; return `<div class="cm" data-id="${esc(c.id)}"><span class="av">${u.photoUrl ? `<img src="${esc(optimized(u.photoUrl, 80))}" alt="">` : esc((u.name || '?').charAt(0).toUpperCase())}</span><div style="flex:1;min-width:0"><b>${esc(u.name || 'Utilisateur')}</b> <small>${esc(timeAgo(c.createdAt))}</small><p>${esc(c.text)}</p></div>${mine || staffRank() >= 1 ? `<button class="del" data-del="${esc(c.id)}" aria-label="Supprimer le commentaire">${icon('trash', 16)}</button>` : ''}</div>`; }).join('') : '<p class="muted">Soyez le premier à commenter.</p>';
  hydrateIcons(box);
}

async function render() {
  const mine = me && a.authorId === me.uid;
  const staff = staffRank() >= 1;
  const html = sanitizeArticle(a.content);
  main.innerHTML = `<article class="mg">
    ${a.status && a.status !== 'published' ? `<div class="notice">${a.status === 'hidden' ? 'Cet article a été masqué par la modération.' : "Brouillon : seul vous le voyez."}</div>` : ''}
    ${a.coverUrl ? `<div class="ar-cover" style="background-image:url('${esc(optimized(a.coverUrl, 1200))}')" role="img" aria-label="${esc(a.title)}"></div>` : ''}
    <header class="ar-head"><span class="cat" style="position:static">${esc(categoryLabel(cats, a.category))}</span><h1>${esc(a.title)}</h1>
      <a class="ar-author" href="profile.html?id=${encodeURIComponent(a.authorId)}"><span class="av">${au && au.photoUrl ? `<img src="${esc(optimized(au.photoUrl, 80))}" alt="">` : esc(((au && au.name) || '?').charAt(0).toUpperCase())}</span><span><b>${esc((au && au.name) || 'Imova')}</b><div class="mg-meta"><span>${esc(timeAgo(a.createdAt))}</span><span>·</span><span>${a.readMin || 1} min de lecture</span></div></span></a></header>
    ${a.summary ? `<p class="muted" style="font-size:1.05rem;margin:0">${esc(a.summary)}</p>` : ''}
    <div class="ar-body">${html}</div>
    ${(a.tags || []).length ? `<div class="ar-tags">${a.tags.map((t) => `<span>#${esc(t)}</span>`).join('')}</div>` : ''}
    <div class="ar-share"><button class="btn btn-ghost" id="shNative">${icon('share', 16)} Partager</button><button class="btn btn-ghost" id="shCopy">${icon('link', 16)} Copier le lien</button><a class="btn btn-ghost" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(a.title + ' ' + url())}">${icon('message', 16)} WhatsApp</a><a class="btn btn-ghost" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url())}">${icon('users', 16)} Facebook</a></div>
    ${mine || staff ? `<div class="mg-actions">${mine ? `<a class="btn btn-primary" href="article-edit.html?slug=${encodeURIComponent(a.id)}">${icon('pencil', 16)} Modifier</a>` : ''}${mine ? `<button class="btn btn-ghost" id="arDel" style="color:var(--danger)">${icon('trash', 16)} Supprimer</button>` : ''}${staff && !mine ? `<button class="btn btn-ghost" id="arHide" style="color:var(--danger)">${a.status === 'hidden' ? 'Réafficher' : 'Masquer cet article'}</button>` : ''}</div>` : ''}
    <section class="card ar-comments" style="padding:14px"><h2>Commentaires<span id="cmCount"></span></h2>
      ${me ? `<div class="field"><textarea class="input" id="cmText" rows="2" maxlength="500" placeholder="Écrire un commentaire…" style="padding:10px 14px"></textarea></div><button class="btn btn-primary" id="cmSend">${icon('send', 16)} Publier</button>` : `<p class="muted">Pour commenter, <a href="${'login.html?next=' + encodeURIComponent('article.html?slug=' + a.id)}">connectez-vous</a>.</p>`}
      <div id="cmList" style="margin-top:8px"></div></section>
    <section id="reco"></section></article>`;
  hydrateIcons(main);
  setMeta();
  renderComments();
  const $ = (id) => document.getElementById(id);
  $('shNative').onclick = () => shareLink(a.title, url());
  $('shCopy').onclick = () => copyLink(url());
  if ($('cmSend')) $('cmSend').onclick = async () => {
    if (!guardAction('commenter')) return;
    const t = $('cmText').value.trim(); if (!t) return;
    $('cmSend').disabled = true;
    try { await addComment(a.id, t); $('cmText').value = ''; await renderComments(); toast('Commentaire publié'); } catch (e) { toast(explainError(e, 'commenter cet article')); }
    $('cmSend').disabled = false;
  };
  $('cmList').addEventListener('click', async (e) => { const b = e.target.closest('[data-del]'); if (!b) return; try { await deleteComment(b.dataset.del); await renderComments(); toast('Commentaire supprimé'); } catch (x) { toast(explainError(x, 'supprimer ce commentaire')); } });
  if ($('arDel')) $('arDel').onclick = () => openModal({ title: 'Supprimer cet article ?', html: '<p class="muted">Cette action est définitive.</p>', actions: [{ label: 'Annuler' }, { label: 'Supprimer', danger: true, onClick: async () => { try { await deleteArticle(a.id); location.replace('my-articles.html'); } catch (x) { toast(explainError(x, 'supprimer cet article')); return false; } } }] });
  if ($('arHide')) $('arHide').onclick = () => { if (a.status === 'hidden') { moderateArticle(a, 'show').then(() => location.reload()).catch((x) => toast(explainError(x, 'réafficher cet article'))); return; } openModal({ title: 'Masquer cet article ?', html: '<div class="field"><label for="hr">Motif (envoyé à l\'auteur) *</label><textarea class="input" id="hr" rows="2" maxlength="250" style="padding:10px 14px"></textarea></div><p class="error" id="he" hidden></p>', actions: [{ label: 'Annuler' }, { label: 'Masquer', danger: true, onClick: async (el) => { const r = el.querySelector('#hr').value.trim(); if (r.length < 3) { el.querySelector('#he').textContent = 'Le motif est obligatoire.'; el.querySelector('#he').hidden = false; return false; } try { await moderateArticle(a, 'hide', r); location.reload(); } catch (x) { toast(explainError(x, 'masquer cet article')); return false; } } }] }); };
  // à lire aussi : même catégorie d'abord
  try {
    const r = await fetchArticles({ size: 20 });
    const others = r.items.filter((x) => x.id !== a.id).sort((x, y) => (y.category === a.category) - (x.category === a.category) || (y.tags || []).filter((t) => (a.tags || []).includes(t)).length - (x.tags || []).filter((t) => (a.tags || []).includes(t)).length).slice(0, 3);
    if (others.length) { const users = await loadAuthors([...new Set(others.map((x) => x.authorId))]); $('reco').innerHTML = `<h2 style="font-size:1.1rem">À lire aussi</h2><div class="mg-list">${others.map((x) => articleCard(x, users.get(x.authorId), cats, true)).join('')}</div>`; hydrateIcons($('reco')); }
  } catch (e) { /* facultatif */ }
}

(async () => {
  if (!isConfigured) { main.innerHTML = emptyState({ iconName: 'newspaper', title: 'Firebase non configuré' }); hydrateIcons(); return; }
  main.innerHTML = skeletonCard() + skeletonCard();
  const slug = param('slug');
  const [u, set] = await Promise.all([whenReady(), loadMagazineSettings()]);
  me = u; cats = set.categories; await visReady();
  try { a = slug ? await getArticle(slug) : null; } catch (e) { a = null; }
  if (!a) { main.innerHTML = emptyState({ iconName: 'newspaper', title: 'Article introuvable', text: "Cet article n'existe pas, a été retiré ou n'est pas encore publié.", actionLabel: 'Voir le magazine', actionHref: 'articles.html' }); hydrateIcons(); return; }
  const map = await loadAuthors([a.authorId]); au = map.get(a.authorId);
  if (au && au.hidden && !(me && me.uid === a.authorId) && staffRank() < 1) { main.innerHTML = emptyState({ iconName: 'newspaper', title: 'Article introuvable', actionLabel: 'Voir le magazine', actionHref: 'articles.html' }); hydrateIcons(); return; }
  await render();
})();
