// Imova — articles.js : magazine immobilier (articles, catégories, commentaires).
// Identifiant d'un article = son « slug » unique (ex. verifier-une-parcelle) : lien stable article.html?slug=verifier-une-parcelle.
// Publication : les agences et les administrateurs. Lecture publique (sans compte). Commentaires : comptes connectés.
import { firestore } from './firebase.js';
import { getUser } from './auth.js';
import { notify } from './notifs.js';
import { sanitizeArticle, plainText } from './article-rich.js';

export const DEFAULT_CATEGORIES = [
  ['conseils-location', 'Conseils pour louer'], ['achat-parcelle', "L'achat d'une parcelle"], ['documents', 'Les documents à vérifier'], ['arnaques', 'Prévention des arnaques'],
  ['proprietaires', 'Conseils aux propriétaires'], ['demarches-rdc', 'Démarches immobilières en RDC'], ['gestion-locative', 'Gestion locative'], ['entretien', 'Entretien des maisons'], ['marche', 'Tendances du marché']
].map(([id, label]) => ({ id, label }));

async function env() {
  const fs = await firestore();
  if (!fs) throw new Error('Firebase non configuré');
  return { ...fs, me: getUser() };
}
const clip = (s, n) => String(s || '').slice(0, n);
const ms = (t) => (t && t.toDate ? t.toDate().getTime() : t ? new Date(t).getTime() : 0);
export const articleMs = ms;

// ───────── Catégories (réglables par l'administration) et réglages
let settingsCache = null;
export async function loadMagazineSettings(force = false) {
  if (settingsCache && !force && Date.now() - settingsCache.t < 120000) return settingsCache.v;
  let s = null;
  try { const { m, db } = await env(); const d = await m.getDoc(m.doc(db, 'platformSettings', 'magazine')); s = d.exists() ? d.data() : null; } catch (e) { /* valeurs par défaut */ }
  const v = { agenciesCanPublish: s ? s.agenciesCanPublish !== false : true, categories: s && Array.isArray(s.categories) && s.categories.length ? s.categories : DEFAULT_CATEGORIES };
  settingsCache = { t: Date.now(), v };
  return v;
}
export const forgetMagazineSettings = () => { settingsCache = null; };
export const categoryLabel = (cats, id) => ((cats || DEFAULT_CATEGORIES).find((c) => c.id === id) || { label: 'Magazine' }).label;

// ───────── Slug unique à partir du titre
export function slugify(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '') || 'article';
}
export async function uniqueSlug(title) {
  const { m, db } = await env();
  const base = slugify(title);
  for (let i = 0; i < 30; i++) {
    const s = i ? `${base}-${i + 1}` : base;
    const d = await m.getDoc(m.doc(db, 'articles', s));
    if (!d.exists()) return s;
  }
  return `${base}-${Date.now().toString(36)}`;
}

const readTime = (html) => Math.max(1, Math.round(plainText(html).split(' ').length / 200));
export const readingTime = readTime;
const map = (d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) });

// ───────── Lecture
export async function fetchArticles({ after = null, size = 12 } = {}) {
  const { m, db } = await env();
  const c = [m.where('pubRank', '<', 0), m.orderBy('pubRank'), m.limit(size)];
  if (after) c.splice(2, 0, m.startAfter(after));
  const snap = await m.getDocs(m.query(m.collection(db, 'articles'), ...c));
  return { items: snap.docs.map(map), cursor: snap.docs.length ? snap.docs[snap.docs.length - 1] : null, done: snap.docs.length < size };
}
export async function getArticle(slug) {
  const { m, db } = await env();
  const d = await m.getDoc(m.doc(db, 'articles', String(slug || '')));
  return d.exists() ? map(d) : null;
}
export async function articlesOf(authorId, { onlyPublished = true } = {}) {
  const { m, db } = await env();
  const q = onlyPublished
    ? m.query(m.collection(db, 'articles'), m.where('authorId', '==', authorId), m.where('published', '==', true), m.limit(60))
    : m.query(m.collection(db, 'articles'), m.where('authorId', '==', authorId), m.limit(100));
  const s = await m.getDocs(q);
  return s.docs.map(map).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
}
export async function adminArticles() {
  const { m, db } = await env();
  const s = await m.getDocs(m.query(m.collection(db, 'articles'), m.orderBy('createdAt', 'desc'), m.limit(150)));
  return s.docs.map(map);
}

// ───────── Écriture
// spec : { title, summary, content, category, tags[], coverUrl, publish(bool) }
export async function createArticle(spec) {
  const { m, db, me } = await env();
  if (!me) throw new Error('Non connecté');
  const slug = await uniqueSlug(spec.title);
  const content = sanitizeArticle(spec.content);
  const pub = !!spec.publish;
  await m.setDoc(m.doc(db, 'articles', slug), {
    authorId: me.uid, title: clip(spec.title, 120), summary: clip(spec.summary, 240), content, category: clip(spec.category, 40), tags: (spec.tags || []).slice(0, 6).map((t) => clip(t, 24)),
    coverUrl: clip(spec.coverUrl, 400), published: pub, status: pub ? 'published' : 'draft', ...(pub ? { pubRank: -Date.now() } : {}),
    readMin: readTime(content), createdAt: m.serverTimestamp(), updatedAt: m.serverTimestamp()
  });
  return slug;
}
export async function updateArticle(slug, spec, wasPublished, rank) {
  const { m, db } = await env();
  const content = sanitizeArticle(spec.content);
  const pub = !!spec.publish;
  await m.updateDoc(m.doc(db, 'articles', slug), {
    title: clip(spec.title, 120), summary: clip(spec.summary, 240), content, category: clip(spec.category, 40), tags: (spec.tags || []).slice(0, 6).map((t) => clip(t, 24)),
    coverUrl: clip(spec.coverUrl, 400), published: pub, status: pub ? 'published' : 'draft', readMin: readTime(content),
    pubRank: pub ? (wasPublished && rank < 0 ? rank : -Date.now()) : m.deleteField(), updatedAt: m.serverTimestamp()
  });
}
export async function deleteArticle(slug) {
  const { m, db } = await env();
  await m.deleteDoc(m.doc(db, 'articles', slug));
}
// Modération (équipe) : masquer / réafficher, avec notification de l'auteur
export async function moderateArticle(a, action, reason = '') {
  const { m, db, me } = await env();
  const ref = m.doc(db, 'articles', a.id);
  if (action === 'hide') { await m.updateDoc(ref, { published: false, status: 'hidden', pubRank: m.deleteField(), moderationNote: clip(reason, 300), updatedAt: m.serverTimestamp() }); await notify(a.authorId, { type: 'moderation', id: `article_${a.id}_${Date.now()}`, title: 'Votre article a été masqué', body: clip(`« ${a.title} » : ${reason}`, 200), link: 'my-articles.html' }); }
  if (action === 'show') { await m.updateDoc(ref, { published: true, status: 'published', pubRank: -Date.now(), moderationNote: '', updatedAt: m.serverTimestamp() }); await notify(a.authorId, { type: 'moderation', id: `article_${a.id}_${Date.now()}`, title: 'Votre article est de nouveau visible', body: clip(`« ${a.title} »`, 200), link: `article.html?slug=${a.id}` }); }
  if (action === 'delete') { await m.deleteDoc(ref); await notify(a.authorId, { type: 'moderation', id: `article_${a.id}_${Date.now()}`, title: 'Votre article a été supprimé', body: clip(`« ${a.title} » : ${reason}`, 200), link: 'my-articles.html' }); }
  try { await m.setDoc(m.doc(m.collection(db, 'auditLog')), { actorId: me.uid, action: `article_${action}`, targetType: 'article', targetId: a.id, details: clip(`${a.title} — ${reason}`, 500), createdAt: m.serverTimestamp() }); } catch (e) { /* journal facultatif */ }
}

// ───────── Commentaires
export async function listComments(articleId) {
  const { m, db } = await env();
  const s = await m.getDocs(m.query(m.collection(db, 'articleComments'), m.where('articleId', '==', articleId), m.where('status', '==', 'visible'), m.limit(100)));
  return s.docs.map(map).sort((a, b) => ms(a.createdAt) - ms(b.createdAt));
}
export async function addComment(articleId, text) {
  const { m, db, me } = await env();
  const ref = m.doc(m.collection(db, 'articleComments'));
  await m.setDoc(ref, { articleId, authorId: me.uid, text: clip(text, 500), status: 'visible', createdAt: m.serverTimestamp() });
  return ref.id;
}
export async function deleteComment(id) { const { m, db } = await env(); await m.deleteDoc(m.doc(db, 'articleComments', id)); }
export async function adminComments() {
  const { m, db } = await env();
  const s = await m.getDocs(m.query(m.collection(db, 'articleComments'), m.orderBy('createdAt', 'desc'), m.limit(80)));
  return s.docs.map(map);
}
export async function saveMagazineSettings({ agenciesCanPublish, categories }) {
  const { m, db, me } = await env();
  await m.setDoc(m.doc(db, 'platformSettings', 'magazine'), { agenciesCanPublish: !!agenciesCanPublish, categories, updatedAt: m.serverTimestamp(), updatedBy: me.uid });
  forgetMagazineSettings();
}
