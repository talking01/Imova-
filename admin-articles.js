// Imova — admin-articles.js : modération du magazine (articles, commentaires) et réglages (catégories, agences autorisées à publier).
import { initAdmin, names, fmtDate, pill, millis } from './admin.js';
import { adminArticles, moderateArticle, adminComments, deleteComment, loadMagazineSettings, saveMagazineSettings, slugify, DEFAULT_CATEGORIES, categoryLabel } from './articles.js';
import { openModal } from './modal.js';
import { icon, hydrateIcons } from './icons.js';
import { esc, toast, explainError } from './utils.js';
import { emptyState } from './components.js';

const main = document.getElementById('main');
let ctx, tab = 'articles', filter = 'all', arts = [], coms = [], owners = new Map(), set = null;
const ST = { published: ['Publié', 'ok'], draft: ['Brouillon', 'warn'], hidden: ['Masqué', 'bad'] };

async function load() {
  const box = main.querySelector('#body');
  box.innerHTML = '<div class="skeleton"><div class="sk sk-line"></div><div class="sk sk-img"></div></div>';
  try {
    if (tab === 'articles') { arts = await adminArticles(); owners = await names([...new Set(arts.map((a) => a.authorId))]); }
    if (tab === 'comments') { coms = await adminComments(); owners = await names([...new Set(coms.map((c) => c.authorId))]); }
    if (tab === 'settings') set = await loadMagazineSettings(true);
  } catch (e) { console.error(e); box.innerHTML = emptyState({ iconName: 'newspaper', title: 'Chargement impossible', text: explainError(e, 'consulter le magazine') }); hydrateIcons(box); return; }
  paint();
}

function ask(title, text, label, onConfirm) {
  openModal({ title, html: `<p class="muted" style="margin-bottom:8px">${esc(text)}</p><div class="field"><label for="mr">Motif (envoyé à l'auteur) *</label><textarea class="input" id="mr" rows="2" maxlength="250" style="padding:10px 14px"></textarea></div><p class="error" id="me" hidden></p>`, actions: [{ label: 'Annuler' }, { label, danger: true, onClick: async (el) => { const r = el.querySelector('#mr').value.trim(); if (r.length < 3) { el.querySelector('#me').textContent = 'Le motif est obligatoire.'; el.querySelector('#me').hidden = false; return false; } try { await onConfirm(r); } catch (e) { el.querySelector('#me').textContent = explainError(e, 'effectuer cette action'); el.querySelector('#me').hidden = false; return false; } } }] });
}

function paint() {
  const box = main.querySelector('#body');
  if (tab === 'articles') {
    const list = arts.filter((a) => filter === 'all' || a.status === filter);
    box.innerHTML = `<div class="chips" style="margin-bottom:10px">${[['all', 'Tous'], ['published', 'Publiés'], ['draft', 'Brouillons'], ['hidden', 'Masqués']].map(([k, l]) => `<label class="chip"><input type="radio" name="f" value="${k}" ${filter === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
      <div class="adm-list card">${list.length ? list.map((a) => { const o = owners.get(a.authorId) || {}; const [l, k] = ST[a.status] || ['—', '']; return `<div class="adm-row" data-id="${esc(a.id)}"><span class="grow"><strong>${esc(a.title)}</strong><small>${esc(o.name || 'Utilisateur')} · ${esc(categoryLabel(set && set.categories, a.category))} · ${esc(fmtDate(a.createdAt))}</small></span>${pill(l, k)}<a class="btn btn-ghost btn-sm" href="article.html?slug=${encodeURIComponent(a.id)}" target="_blank" rel="noopener">Voir</a>${a.status === 'hidden' ? '<button class="btn btn-ghost btn-sm" data-act="show">Réafficher</button>' : '<button class="btn btn-ghost btn-sm" data-act="hide" style="color:var(--danger)">Masquer</button>'}<button class="btn btn-ghost btn-sm" data-act="del" style="color:var(--danger)">Supprimer</button></div>`; }).join('') : '<p class="muted" style="padding:14px">Aucun article.</p>'}</div>`;
  } else if (tab === 'comments') {
    box.innerHTML = `<div class="adm-list card">${coms.length ? coms.map((c) => { const o = owners.get(c.authorId) || {}; return `<div class="adm-row" data-id="${esc(c.id)}"><span class="grow"><strong>${esc(o.name || 'Utilisateur')}</strong><small>${esc(c.text)}</small><small>${esc(fmtDate(c.createdAt))} · <a href="article.html?slug=${encodeURIComponent(c.articleId)}" target="_blank" rel="noopener">article</a></small></span><button class="btn btn-ghost btn-sm" data-cdel="${esc(c.id)}" style="color:var(--danger)">Supprimer</button></div>`; }).join('') : '<p class="muted" style="padding:14px">Aucun commentaire.</p>'}</div>`;
  } else {
    const rank = ctx.rank >= 2;
    box.innerHTML = `<section class="card" style="padding:14px;display:grid;gap:12px"><h3 style="margin:0">Réglages du magazine</h3>
      <label class="check-row"><input type="checkbox" id="sAg" ${set.agenciesCanPublish ? 'checked' : ''} ${rank ? '' : 'disabled'}> Les comptes agence peuvent publier des articles</label>
      <div><b>Catégories</b><div id="sCats" style="display:grid;gap:8px;margin-top:8px">${set.categories.map((c, i) => `<div style="display:flex;gap:8px"><input class="input" data-cl="${i}" value="${esc(c.label)}" ${rank ? '' : 'disabled'}>${rank ? `<button class="btn btn-ghost btn-sm" data-rmc="${i}" aria-label="Supprimer">✕</button>` : ''}</div>`).join('')}</div>${rank ? `<button class="btn btn-ghost" id="sAdd" style="margin-top:8px">${icon('plus', 16)} Ajouter une catégorie</button>` : ''}</div>
      <p class="error" id="sErr" hidden></p>${rank ? '<button class="btn btn-primary" id="sSave">Enregistrer</button><button class="btn btn-ghost" id="sReset">Rétablir les catégories par défaut</button>' : '<p class="muted">Seuls les administrateurs et le propriétaire peuvent modifier ces réglages.</p>'}</section>`;
  }
  hydrateIcons(box);
}

function readSettings() {
  const labels = [...main.querySelectorAll('[data-cl]')].map((el, i) => ({ id: (set.categories[i] && set.categories[i].id) || slugify(el.value) || 'cat-' + i, label: el.value.trim() })).filter((c) => c.label);
  return { agenciesCanPublish: main.querySelector('#sAg').checked, categories: labels };
}

main.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; main.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-selected', String(x === t))); load(); return; }
  const row = e.target.closest('[data-id]'); const act = e.target.closest('[data-act]');
  if (act && row) {
    const a = arts.find((x) => x.id === row.dataset.id);
    if (act.dataset.act === 'show') { try { await moderateArticle(a, 'show'); toast('Article réaffiché, auteur prévenu'); load(); } catch (x) { toast(explainError(x, 'réafficher cet article')); } }
    if (act.dataset.act === 'hide') ask('Masquer l\'article', 'Il ne sera plus visible. L\'auteur est prévenu avec le motif.', 'Masquer', async (r) => { await moderateArticle(a, 'hide', r); toast('Article masqué, auteur prévenu'); load(); });
    if (act.dataset.act === 'del') ask('Supprimer l\'article', 'Suppression définitive. L\'auteur est prévenu avec le motif.', 'Supprimer', async (r) => { await moderateArticle(a, 'delete', r); toast('Article supprimé, auteur prévenu'); load(); });
    return;
  }
  const cd = e.target.closest('[data-cdel]'); if (cd) { try { await deleteComment(cd.dataset.cdel); toast('Commentaire supprimé'); load(); } catch (x) { toast(explainError(x, 'supprimer ce commentaire')); } return; }
  if (e.target.closest('#sAdd')) { const s = readSettings(); set = { ...set, ...s, categories: [...set.categories.map((c, i) => ({ ...c, label: s.categories[i] ? s.categories[i].label : c.label })), { id: 'cat-' + Date.now().toString(36), label: 'Nouvelle catégorie' }] }; paint(); return; }
  const rm = e.target.closest('[data-rmc]'); if (rm) { set.categories.splice(Number(rm.dataset.rmc), 1); paint(); return; }
  if (e.target.closest('#sReset')) { set = { ...set, categories: JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)) }; paint(); return; }
  if (e.target.closest('#sSave')) {
    const s = readSettings(); const err = main.querySelector('#sErr'); err.hidden = true;
    if (!s.categories.length) { err.textContent = 'Gardez au moins une catégorie.'; err.hidden = false; return; }
    try { await saveMagazineSettings(s); toast('Réglages enregistrés'); load(); } catch (x) { err.textContent = explainError(x, 'enregistrer les réglages'); err.hidden = false; }
  }
});
main.addEventListener('change', (e) => { if (e.target.name === 'f') { filter = e.target.value; paint(); } });

(async () => {
  ctx = await initAdmin({ minRank: 1, active: 'admin-articles.html' });
  if (!ctx) return;
  set = await loadMagazineSettings(true).catch(() => ({ agenciesCanPublish: true, categories: DEFAULT_CATEGORIES }));
  main.innerHTML = `<div class="adm-title"><h1>Magazine</h1><a class="btn btn-ghost btn-sm" href="articles.html" target="_blank" rel="noopener">Voir le magazine</a></div>
    <div class="adm-tabs" role="tablist">${[['articles', 'Articles'], ['comments', 'Commentaires'], ['settings', 'Réglages']].map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div><div id="body"></div>`;
  load();
})();
