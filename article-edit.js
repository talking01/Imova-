// Imova — article-edit.js : article-edit.html[?slug=…] — rédiger, enregistrer en brouillon, aperçu, publier ou modifier un article.
import { whenReady } from './auth.js';
import { loginUrl } from './guards.js';
import { getUserDoc } from './users.js';
import { createArticle, updateArticle, deleteArticle, getArticle, loadMagazineSettings } from './articles.js';
import { mountArticleEditor, articleTextLength, ARTICLE_MAX, sanitizeArticle } from './article-rich.js';
import { cropImage } from './cropper.js';
import { uploadImage, checkImageFile, cloudinaryReady } from './cloudinary.js';
import { ready as visReady, staffRank } from './visibility.js';
import { readStatus } from './account-guard.js';
import { statusOf, setCurrent, blockedMessage } from './account-status.js';
import { isConfigured } from './firebase.js';
import { pageHeader, bindBack, emptyState, skeletonCard } from './components.js';
import { icon, hydrateIcons } from './icons.js';
import { esc, toast, explainError, param, offlineNotice } from './utils.js';
import { openModal } from './modal.js';
import { optimized } from './viewer.js';

const main = document.getElementById('main');
document.getElementById('pageHeader').innerHTML = pageHeader('Rédiger un article');
bindBack();
let me, cats = [], editor = null, art = null, cover = '', busy = false;

const pick = () => new Promise((resolve) => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/jpeg,image/png,image/webp'; i.onchange = () => resolve(i.files[0] || null); i.oncancel = () => resolve(null); i.click(); });

function form() {
  const wasPub = art && art.status === 'published';
  main.innerHTML = `<div class="mg" style="padding-bottom:110px">
    <div class="field"><label>Image de couverture</label><div class="cover-pick" id="coverBox" style="${cover ? `background-image:url('${esc(optimized(cover, 800))}')` : ''}">${cover ? '' : `${icon('camera', 22)} &nbsp;Ajouter une image (16:9)`}</div>${cover ? '<button class="btn btn-ghost btn-sm" id="coverRm" type="button" style="margin-top:6px">Retirer l\'image</button>' : ''}</div>
    <div class="field"><label for="aTitle">Titre *</label><input class="input" id="aTitle" maxlength="120" value="${esc(art ? art.title : '')}" placeholder="Ex. Comment vérifier une parcelle avant d'acheter ?"></div>
    <div class="field"><label for="aSum">Résumé <small class="muted">(240 caractères, affiché dans les listes)</small></label><textarea class="input" id="aSum" rows="2" maxlength="240" style="padding:10px 14px">${esc(art ? art.summary : '')}</textarea></div>
    <div class="field"><label for="aCat">Catégorie *</label><select class="select" id="aCat"><option value="">Choisir…</option>${cats.map((c) => `<option value="${esc(c.id)}" ${art && art.category === c.id ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select></div>
    <div class="field"><label for="aTags">Mots-clés <small class="muted">(séparés par des virgules, 6 maximum)</small></label><input class="input" id="aTags" value="${esc(art ? (art.tags || []).join(', ') : '')}" placeholder="parcelle, titre foncier, Kinshasa"></div>
    <div class="field"><label>Contenu *</label><div id="aEditor"></div></div>
    ${art ? `<p class="muted" style="font-size:.85rem">Lien de l'article : article.html?slug=${esc(art.id)} (ne change pas, même si vous modifiez le titre).</p>` : ''}
    <p class="error" id="aErr" role="alert" hidden></p>
    ${art && art.status === 'hidden' ? '<div class="notice">Cet article a été masqué par la modération : il ne peut plus être modifié.</div>' : ''}
  </div>
  <div class="mg-sticky"><button class="btn btn-ghost" id="aPrev" type="button">${icon('eye', 16)} Aperçu</button><button class="btn btn-ghost" id="aDraft" type="button">Brouillon</button><button class="btn btn-primary" id="aPub" type="button">${wasPub ? 'Mettre à jour' : 'Publier'}</button></div>`;
  hydrateIcons(main);
  editor = mountArticleEditor(document.getElementById('aEditor'), { html: art ? art.content : '' });
  const $ = (id) => document.getElementById(id);
  $('coverBox').onclick = async () => {
    const f = await pick(); if (!f) return; const er = checkImageFile(f); if (er) { toast(er); return; }
    const c = await cropImage(f, { title: 'Recadrer la couverture', aspects: [['16:9', 16 / 9], ['4:3', 4 / 3]], maxOut: 1600 }); if (!c) return;
    if (!navigator.onLine) { offlineNotice("Pour ajouter une image, connectez-vous à Internet."); return; }
    try { toast('Envoi de l\'image…'); cover = (await uploadImage(c, { maxSide: 1600 })).url; capture(); form(); restore(); } catch (e) { toast('Envoi impossible. Réessayez.'); }
  };
  if ($('coverRm')) $('coverRm').onclick = () => { capture(); cover = ''; form(); restore(); };
  $('aPrev').onclick = () => { const d = read(); openModal({ title: 'Aperçu', html: `<div class="ar-body" style="max-height:60vh;overflow:auto"><h2>${esc(d.title || 'Sans titre')}</h2>${sanitizeArticle(d.content)}</div>`, actions: [{ label: 'Fermer', primary: true }] }); };
  $('aDraft').onclick = () => save(false);
  $('aPub').onclick = () => save(true);
}
let kept = null;
const read = () => ({ title: document.getElementById('aTitle').value.trim(), summary: document.getElementById('aSum').value.trim(), category: document.getElementById('aCat').value, tags: document.getElementById('aTags').value.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean).slice(0, 6), content: editor.getHtml(), coverUrl: cover });
function capture() { kept = read(); }
function restore() { if (!kept) return; document.getElementById('aTitle').value = kept.title; document.getElementById('aSum').value = kept.summary; document.getElementById('aCat').value = kept.category; document.getElementById('aTags').value = kept.tags.join(', '); editor.setHtml(kept.content); }

async function save(publish) {
  if (busy) return;
  if (!navigator.onLine) { offlineNotice('Pour enregistrer un article, connectez-vous à Internet.'); return; }
  const err = document.getElementById('aErr'); err.hidden = true;
  const d = read();
  const bad = (t, sel) => { err.textContent = t; err.hidden = false; (document.querySelector(sel) || err).scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  if (d.title.length < 3) return bad('Le titre est obligatoire (3 caractères minimum).', '#aTitle');
  if (publish) {
    if (!d.category) return bad('Choisissez une catégorie pour publier.', '#aCat');
    if (articleTextLength(d.content) < 80) return bad("Le contenu est trop court pour être publié (80 caractères minimum).", '#aEditor');
  }
  if (articleTextLength(d.content) > ARTICLE_MAX) return bad(`Le contenu dépasse ${ARTICLE_MAX.toLocaleString('fr-FR')} caractères.`, '#aEditor');
  busy = true; document.querySelectorAll('.mg-sticky .btn').forEach((b) => { b.disabled = true; });
  try {
    let slug;
    if (art) { await updateArticle(art.id, { ...d, publish }, art.status === 'published', art.pubRank); slug = art.id; }
    else slug = await createArticle({ ...d, publish });
    toast(publish ? 'Article publié' : 'Brouillon enregistré');
    location.href = publish ? `article.html?slug=${encodeURIComponent(slug)}` : 'my-articles.html';
  } catch (e) {
    console.error(e); busy = false; document.querySelectorAll('.mg-sticky .btn').forEach((b) => { b.disabled = false; });
    bad(e && e.code === 'permission-denied' ? "Enregistrement refusé : seules les agences et les administrateurs peuvent publier, et firestore.rules doit être à jour (étape 14)." : explainError(e, 'enregistrer cet article'));
  }
}

(async () => {
  if (!isConfigured) { main.innerHTML = emptyState({ iconName: 'newspaper', title: 'Firebase non configuré' }); hydrateIcons(); return; }
  main.innerHTML = skeletonCard() + skeletonCard();
  me = await whenReady();
  if (!me) { location.replace(loginUrl()); return; }
  const set = await loadMagazineSettings(); cats = set.categories; await visReady();
  setCurrent(statusOf(await readStatus(me.uid)));
  const blocked = blockedMessage('publier un article');
  if (blocked) { main.innerHTML = emptyState({ iconName: 'lock', title: 'Publication impossible', text: blocked, actionLabel: 'Voir les détails', actionHref: 'examination.html' }); hydrateIcons(); return; }
  const u = await getUserDoc(me.uid).catch(() => null);
  const allowed = (u && u.type === 'agence' && set.agenciesCanPublish) || staffRank() >= 2;
  if (!allowed) { main.innerHTML = emptyState({ iconName: 'newspaper', title: 'Réservé aux agences', text: set.agenciesCanPublish ? "Seuls les comptes agence et l'équipe d'Imova peuvent publier des articles dans le magazine." : "La publication d'articles est momentanément fermée.", actionLabel: 'Lire le magazine', actionHref: 'articles.html' }); hydrateIcons(); return; }
  const slug = param('slug');
  if (slug) { art = await getArticle(slug).catch(() => null); if (!art || art.authorId !== me.uid) { main.innerHTML = emptyState({ iconName: 'newspaper', title: 'Article introuvable', actionLabel: 'Mes articles', actionHref: 'my-articles.html' }); hydrateIcons(); return; } cover = art.coverUrl || ''; document.getElementById('pageHeader').innerHTML = pageHeader("Modifier l'article"); bindBack(); }
  form();
})();
