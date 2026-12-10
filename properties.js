// Imova — properties.js : lecture des annonces (Firestore) et de leurs auteurs.
import { firestore } from './firebase.js';
import { isBadgeActive, untilMs } from './badge-rules.js';
import { ready as visReady, hiddenAuthors, isStaffViewer, viewerId } from './visibility.js';
import { isHiddenAccount } from './account-status.js';

// Une annonce stocke « images » (15 max) et « video » (1 max). Pour l'affichage on les rassemble dans media[].
// Seules les adresses Cloudinary sont affichées : une adresse venant d'ailleurs est ignorée (protection des lecteurs).
const CLOUDINARY = /^https:\/\/res\.cloudinary\.com\//;
const okUrl = (u) => typeof u === 'string' && CLOUDINARY.test(u);

export function normalizeProperty(p) {
  const media = [];
  (Array.isArray(p.images) ? p.images : []).forEach((i) => { if (i && okUrl(i.url)) media.push({ url: i.url, publicId: i.publicId || '', type: 'image', w: Number(i.w) || 0, h: Number(i.h) || 0 }); });
  if (p.video && okUrl(p.video.url)) media.push({ url: p.video.url, publicId: p.video.publicId || '', type: 'video' });
  if (!p.images && !p.video && Array.isArray(p.media)) {
    p.media.forEach((m) => { if (m && okUrl(m.url)) media.push({ url: m.url, publicId: m.publicId || '', type: m.type === 'video' ? 'video' : 'image' }); });
  }
  return { ...p, media };
}

// Lecture « serveur d'abord » : si le réseau est lent ou absent, Firebase renvoie sinon silencieusement ce que le
// téléphone a en mémoire (c'est-à-dire surtout VOS propres annonces). Ici on essaie le serveur, et seulement en cas
// d'échec on utilise la mémoire, en le signalant (fromCache) pour que l'écran puisse prévenir l'utilisateur.
async function runQuery(m, q) {
  try {
    return { snap: await m.getDocsFromServer(q), fromCache: false };
  } catch (e) {
    try {
      const snap = await m.getDocsFromCache(q);
      return { snap, fromCache: true };
    } catch (e2) {
      throw e;
    }
  }
}

// Les annonces masquées par la modération sont retirées, sauf si on les demande explicitement (auteur, équipe)
// Retire les annonces masquées par la modération et celles des personnes bloquées (dans les deux sens)
const mapDocs = (snap, includeHidden = false) => snap.docs.map((d) => normalizeProperty({ id: d.id, ...d.data() })).filter((p) => (includeHidden || (p.status !== 'hidden' && !p.dealHidden)) && !hiddenAuthors().has(p.authorId));

// Lit les annonces, les plus récentes d'abord, par lots (fil continu)
export async function fetchProperties({ after = null, size = 8 } = {}) {
  await visReady();
  const fs = await firestore();
  if (!fs) return { items: [], cursor: null, done: true, configured: false };
  const { m, db } = fs;
  const parts = [m.collection(db, 'properties'), m.orderBy('createdAt', 'desc')];
  if (after) parts.push(m.startAfter(after));
  parts.push(m.limit(size));
  const { snap, fromCache } = await runQuery(m, m.query(...parts));
  return {
    items: await dropHidden(mapDocs(snap)),
    cursor: snap.docs[snap.docs.length - 1] || after,
    done: snap.size < size,
    configured: true,
    fromCache
  };
}

export async function getProperty(id, { includeHidden = false } = {}) {
  await visReady();
  const fs = await firestore();
  if (!fs) return null;
  const { m, db } = fs;
  const snap = await m.getDoc(m.doc(db, 'properties', id));
  if (!snap.exists()) return null;
  const p = normalizeProperty({ id: snap.id, ...snap.data() });
  if (hiddenAuthors().has(p.authorId) && !includeHidden) return null;
  if (p.dealHidden && !includeHidden && viewerId() !== p.authorId) return null; // annonce archivée par son auteur
  if (!includeHidden && p.status !== 'hidden' && !isStaffViewer() && viewerId() !== p.authorId) {
    const a = (await loadAuthors([p.authorId])).get(p.authorId); // compte supprimé, suspendu ou bloqué : l'annonce disparaît partout
    if (a && a.hidden) return null;
  }
  return !includeHidden && p.status === 'hidden' ? null : p;
}

// Auteurs : on lit users/{id} une seule fois par auteur (mémoire de la page + 10 min en session)
const memory = new Map();
const TTL = 3 * 60 * 1000; // un badge accordé apparaît partout en moins de 3 minutes

function fromSession(id) {
  try {
    const raw = sessionStorage.getItem('imova-author-' + id);
    if (!raw) return null;
    const { t, v } = JSON.parse(raw);
    if (Date.now() - t >= TTL) return null;
    if (v && v.verifiedRaw !== undefined) v.verified = v.verifiedRaw && (!v.verifiedUntil || v.verifiedUntil > Date.now()); // la date de fin peut être passée depuis
    return v;
  } catch (e) { return null; }
}

export async function loadAuthors(ids, { raw = false } = {}) {
  await visReady();
  const fs = await firestore();
  const unique = [...new Set(ids.filter(Boolean))];
  await Promise.all(unique.map(async (id) => {
    if (memory.has(id)) return;
    const cached = fromSession(id);
    if (cached) { memory.set(id, cached); return; }
    if (!fs) return;
    try {
      const snap = await fs.m.getDoc(fs.m.doc(fs.db, 'users', id));
      if (snap.exists()) {
        const d = snap.data();
        const v = { name: d.name || '', photoUrl: d.photoUrl || '', type: d.type || '', verified: isBadgeActive(d), verifiedRaw: d.verified === true, verifiedUntil: untilMs(d), accountHidden: isHiddenAccount(d) };
        memory.set(id, v);
        try { sessionStorage.setItem('imova-author-' + id, JSON.stringify({ t: Date.now(), v })); } catch (e) { /* plein */ }
      }
    } catch (e) { /* auteur illisible : on affichera « Utilisateur » */ }
  }));
  // Personne bloquée (dans un sens ou dans l'autre), compte suspendu ou supprimé : seulement « Utilisateur », sans photo ni badge
  // (l'équipe d'administration voit les vraies informations ; raw = true pour les pages d'administration)
  const out = new Map();
  unique.forEach((id) => {
    const v = memory.get(id);
    const hide = !raw && !isStaffViewer() && (hiddenAuthors().has(id) || (v && v.accountHidden));
    if (hide) out.set(id, { name: 'Utilisateur', photoUrl: '', type: '', verified: false, hidden: true });
    else if (v) out.set(id, v);
  });
  return out;
}

// Publications épinglées d'un auteur (filtre simple, aucun index nécessaire)
export async function fetchPinned(authorId, { includeHidden = false } = {}) {
  await visReady();
  const fs = await firestore();
  if (!fs) return [];
  const { m, db } = fs;
  const snap = await m.getDocs(m.query(
    m.collection(db, 'properties'), m.where('authorId', '==', authorId), m.where('pinned', '==', true), m.limit(10)
  ));
  const list = snap.docs.map((d) => normalizeProperty({ id: d.id, ...d.data() })).filter((p) => includeHidden || p.status !== 'hidden');
  return includeHidden ? list : dropHidden(list);
}

// Publications d'un auteur, les plus récentes d'abord (demande l'index « authorId + createdAt », voir GUIDE-FIREBASE.md)
export async function fetchByAuthor(authorId, { after = null, size = 8, includeHidden = false } = {}) {
  await visReady();
  const fs = await firestore();
  if (!fs) return { items: [], cursor: null, done: true };
  const { m, db } = fs;
  const parts = [m.collection(db, 'properties'), m.where('authorId', '==', authorId), m.orderBy('createdAt', 'desc')];
  if (after) parts.push(m.startAfter(after));
  parts.push(m.limit(size));
  const { snap, fromCache } = await runQuery(m, m.query(...parts));
  return {
    items: includeHidden ? mapDocs(snap, includeHidden) : await dropHidden(mapDocs(snap)),
    cursor: snap.docs[snap.docs.length - 1] || after,
    done: snap.size < size,
    fromCache
  };
}

// À appeler après une modification de son propre profil, pour ne pas garder l'ancienne version en mémoire
export function forgetAuthor(id) {
  memory.delete(id);
  try { sessionStorage.removeItem('imova-author-' + id); } catch (e) { /* ignoré */ }
}

// ───────── Écriture (réservée à l'auteur : les règles Firestore l'imposent aussi)
async function need() {
  const fs = await firestore();
  if (!fs) throw new Error('Firebase non configuré');
  return fs;
}

// images : [{ url, publicId }] ; video : { url, publicId } ou null
export async function createProperty({ authorId, title, description, images, video, tokens }) {
  const { m, db } = await need();
  const ref = m.doc(m.collection(db, 'properties'));
  await m.setDoc(ref, {
    authorId, title, description, images, video: video || null,
    likesCount: 0, viewsCount: 0, pinned: false, status: 'active', tokens,
    createdAt: m.serverTimestamp(), updatedAt: m.serverTimestamp()
  });
  return ref.id;
}

export async function updateProperty(id, { title, description, images, video, tokens }) {
  const { m, db } = await need();
  await m.updateDoc(m.doc(db, 'properties', id), {
    title, description, images, video: video || null, tokens, updatedAt: m.serverTimestamp()
  });
}

export async function deleteProperty(id) {
  const { m, db } = await need();
  await m.deleteDoc(m.doc(db, 'properties', id));
}

export async function setPinned(id, pinned) {
  const { m, db } = await need();
  await m.updateDoc(m.doc(db, 'properties', id), { pinned });
}

// Nombre d'annonces d'un auteur (compté par Firestore : impossible à falsifier)
export async function countByAuthor(authorId) {
  const { m, db } = await need();
  const snap = await m.getCountFromServer(m.query(m.collection(db, 'properties'), m.where('authorId', '==', authorId)));
  return snap.data().count;
}

// ───────── Pour la recherche et les recommandations
// Annonces contenant au moins un des mots donnés (jusqu'à 10 mots) ; sans tri : on classe dans le navigateur
export async function fetchByTokens(tokens, size = 30) {
  await visReady();
  const list = [...new Set(tokens)].slice(0, 10);
  if (!list.length) return [];
  const { m, db } = await need();
  const { snap } = await runQuery(m, m.query(m.collection(db, 'properties'), m.where('tokens', 'array-contains-any', list), m.limit(size)));
  return dropHidden(mapDocs(snap));
}

// Dernières annonces de plusieurs auteurs (jusqu'à 10) — utilise l'index « authorId + createdAt »
export async function fetchFromAuthors(authorIds, size = 20) {
  await visReady();
  const list = [...new Set(authorIds)].slice(0, 10);
  if (!list.length) return [];
  const { m, db } = await need();
  const { snap } = await runQuery(m, m.query(m.collection(db, 'properties'), m.where('authorId', 'in', list), m.orderBy('createdAt', 'desc'), m.limit(size)));
  return dropHidden(mapDocs(snap));
}

// Annonces par identifiants (favoris)
export async function fetchByIds(ids) {
  await visReady();
  const { m, db } = await need();
  const out = await Promise.all(ids.map(async (id) => {
    try {
      const s = await m.getDoc(m.doc(db, 'properties', id));
      return s.exists() && s.data().status !== 'hidden' && !hiddenAuthors().has(s.data().authorId) && (!s.data().dealHidden || viewerId() === s.data().authorId) ? normalizeProperty({ id: s.id, ...s.data() }) : null;
    } catch (e) { return null; }
  }));
  return dropHidden(out.filter(Boolean));
}


// Retire les annonces dont l'auteur est supprimé, suspendu ou bloqué (sauf pour l'équipe d'administration) : elles ne doivent apparaître nulle part
async function dropHidden(items) {
  if (!items.length || isStaffViewer()) return items;
  const authors = await loadAuthors([...new Set(items.map((p) => p.authorId))]);
  return items.filter((p) => !((authors.get(p.authorId) || {}).hidden));
}
