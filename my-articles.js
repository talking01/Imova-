// Imova — my-articles.js : my-articles.html — gérer mes articles (brouillons, publiés, masqués).
import { whenReady } from './auth.js';
import { loginUrl } from './guards.js';
import { articlesOf, updateArticle, deleteArticle, loadMagazineSettings, categoryLabel } from './articles.js';
import { isConfigured } from './firebase.js';
import { pageHeader, bindBack, emptyState, skeletonCard } from './components.js';
import { icon, hydrateIcons } from './icons.js';
import { esc, toast, explainError, timeAgo } from './utils.js';
import { openModal } from './modal.js';
import { optimized } from './viewer.js';

const main = document.getElementById('main');
document.getElementById('pageHeader').innerHTML = pageHeader('Mes articles');
bindBack();
let me, list = [], cats = [], tab = 'all';
const ST = { published: ['Publié', 'ok'], draft: ['Brouillon', 'warn'], hidden: ['Masqué', 'bad'] };

function render() {
  const shown = list.filter((a) => tab === 'all' || a.status === tab);
  main.innerHTML = `<div class="mg">
    <section class="mg-hero"><span class="ic">${icon('pencil', 26)}</span><div><h1>Mes articles</h1><p>${list.filter((a) => a.status === 'published').length} publié(s) · ${list.filter((a) => a.status === 'draft').length} brouillon(s)</p></div><a class="btn btn-primary" href="article-edit.html" style="margin-left:auto">${icon('plus', 16)} Rédiger</a></section>
    <div class="bx-tabs" role="tablist" style="display:flex;gap:6px;padding:4px;border-radius:14px;background:var(--surface-2)">${[['all', 'Tous'], ['published', 'Publiés'], ['draft', 'Brouillons'], ['hidden', 'Masqués']].map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${tab === k}" style="flex:1;padding:9px 4px;border:0;border-radius:11px;background:${tab === k ? 'var(--surface)' : 'transparent'};font-weight:700;font-size:.82rem;cursor:pointer;color:var(--text)">${l}</button>`).join('')}</div>
    <div class="mg-list">${shown.length ? shown.map((a) => `<article class="card" style="padding:12px;display:grid;gap:10px" data-id="${esc(a.id)}"><div style="display:flex;gap:12px;align-items:center"><span style="flex:none;width:64px;height:64px;border-radius:12px;background:var(--surface-2) center/cover;${a.coverUrl ? `background-image:url('${esc(optimized(a.coverUrl, 120))}')` : ''}"></span><div style="flex:1;min-width:0"><b style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(a.title)}</b><small class="muted">${esc(categoryLabel(cats, a.category))} · ${esc(timeAgo(a.createdAt))}</small></div><span class="bpill ${ST[a.status] ? ST[a.status][1] : ''}" style="display:inline-flex;padding:3px 10px;border-radius:999px;font-size:.74rem;font-weight:800;background:var(--surface-2)">${esc((ST[a.status] || ['—'])[0])}</span></div>
      ${a.status === 'hidden' && a.moderationNote ? `<div class="notice">Motif : ${esc(a.moderationNote)}</div>` : ''}
      <div class="mg-actions"><a class="btn btn-ghost" href="article.html?slug=${encodeURIComponent(a.id)}">${icon('eye', 16)} Voir</a>${a.status !== 'hidden' ? `<a class="btn btn-ghost" href="article-edit.html?slug=${encodeURIComponent(a.id)}">${icon('pencil', 16)} Modifier</a><button class="btn btn-ghost" data-toggle="${esc(a.id)}">${a.status === 'published' ? 'Dépublier' : 'Publier'}</button>` : ''}<button class="btn btn-ghost" data-del="${esc(a.id)}" style="color:var(--danger)">${icon('trash', 16)}</button></div></article>`).join('') : emptyState({ iconName: 'newspaper', title: 'Aucun article', text: 'Rédigez votre premier article pour le magazine.', actionLabel: 'Rédiger un article', actionHref: 'article-edit.html' })}</div></div>`;
  hydrateIcons(main);
}
main.addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; render(); return; }
  const tg = e.target.closest('[data-toggle]');
  if (tg) { const a = list.find((x) => x.id === tg.dataset.toggle); const pub = a.status !== 'published'; tg.disabled = true; updateArticle(a.id, { title: a.title, summary: a.summary, content: a.content, category: a.category, tags: a.tags, coverUrl: a.coverUrl, publish: pub }, a.status === 'published', a.pubRank).then(async () => { toast(pub ? 'Article publié' : 'Article dépublié'); list = await articlesOf(me.uid, { onlyPublished: false }); render(); }).catch((x) => { toast(explainError(x, 'modifier cet article')); tg.disabled = false; }); return; }
  const d = e.target.closest('[data-del]');
  if (d) { const a = list.find((x) => x.id === d.dataset.del); openModal({ title: 'Supprimer cet article ?', html: `<p class="muted">« ${esc(a.title)} » sera supprimé définitivement.</p>`, actions: [{ label: 'Annuler' }, { label: 'Supprimer', danger: true, onClick: async () => { try { await deleteArticle(a.id); list = list.filter((x) => x.id !== a.id); render(); toast('Article supprimé'); } catch (x) { toast(explainError(x, 'supprimer cet article')); return false; } } }] }); }
});
(async () => {
  if (!isConfigured) { main.innerHTML = emptyState({ iconName: 'newspaper', title: 'Firebase non configuré' }); hydrateIcons(); return; }
  main.innerHTML = skeletonCard() + skeletonCard();
  me = await whenReady(); if (!me) { location.replace(loginUrl()); return; }
  try { const [l, s] = await Promise.all([articlesOf(me.uid, { onlyPublished: false }), loadMagazineSettings()]); list = l; cats = s.categories; } catch (e) { main.innerHTML = emptyState({ iconName: 'newspaper', title: 'Chargement impossible', text: explainError(e, 'consulter vos articles') }); hydrateIcons(); return; }
  render();
})();
