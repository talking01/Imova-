// Imova — boosts.js : promotion payante des annonces et des profils (données, diffusion, statistiques, administration).
// Pas de paiement intégré : l'annonceur paie par Mobile Money puis saisit la référence ; l'administration vérifie le paiement et valide.
// Un boost validé démarre à sa date, s'arrête TOUT SEUL à la fin de la durée (plus jamais diffusé, puis marqué « terminé »).
import { firestore } from './firebase.js';
import { getUser } from './auth.js';
import { notify } from './notifs.js';
import { getProfile, personalizationOn } from './interests.js';
import { msOf, stateOf, isRunning, fmtDay, fmtNum, fmtFc, INTEREST_OPTIONS, GENDER_LABEL, audienceSummary } from './boost-config.js';
import { utcDay } from './stats.js';

const DAY = 86400000;
async function env() {
  const fs = await firestore();
  if (!fs) throw new Error('Firebase non configuré');
  const me = getUser();
  if (!me) throw new Error('Non connecté');
  return { ...fs, me };
}
const clip = (s, n) => String(s || '').slice(0, n);
const mapDoc = (d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) });

// ───────── Annonceur : création et suivi
// spec : { targetType, targetId, title, image, objective, reach, gender, ageMin, ageMax, interests, places, days, startsAt(Date), ownerType }
// pay : { amount, currency, perDay, subtotal, discountPct, extraPct, couponCode, couponPct, method, phone, reference, proofUrl }
export async function createBoost(spec, pay) {
  const e = await env();
  const { m, db, me } = e;
  const ref = m.doc(m.collection(db, 'boosts'));
  const batch = m.writeBatch(db);
  batch.set(ref, {
    ownerId: me.uid, ownerType: spec.ownerType === 'agence' ? 'agence' : 'particulier', targetType: spec.targetType, targetId: spec.targetId,
    title: clip(spec.title, 120), image: clip(spec.image, 400), objective: spec.objective, reach: Math.round(spec.reach), gender: spec.gender,
    ageMin: spec.ageMin, ageMax: spec.ageMax, interests: spec.interests || [], places: spec.places || [], days: spec.days,
    startsAt: spec.startsAt, status: 'pending', createdAt: m.serverTimestamp(), impTotal: 0, clickTotal: 0
  });
  batch.set(m.doc(db, 'boostPayments', ref.id), {
    ownerId: me.uid, boostId: ref.id, amount: pay.amount, currency: pay.currency || 'FC', perDay: pay.perDay, days: spec.days, subtotal: pay.subtotal,
    discountPct: pay.discountPct || 0, extraPct: pay.extraPct || 0, couponCode: clip(pay.couponCode, 30), couponPct: pay.couponPct || 0,
    method: clip(pay.method, 30), phone: clip(pay.phone, 30), reference: clip(pay.reference, 60), proofUrl: clip(pay.proofUrl, 400),
    paymentStatus: 'submitted', createdAt: m.serverTimestamp()
  });
  await batch.commit();
  await selfNotify(e, ref.id, 'Demande de boost envoyée', `« ${clip(spec.title, 60)} » : l'équipe Imova vérifie votre paiement (en général sous 24 h).`);
  return ref.id;
}

// Notification pour soi-même (confirmation, fin de diffusion)
async function selfNotify(e, boostId, title, body, tag = 'submitted') {
  try {
    await e.m.setDoc(e.m.doc(e.db, 'notifications', e.me.uid, 'items', `boost_${boostId}_${tag}`), {
      type: 'boost', actorId: e.me.uid, refId: boostId, title: clip(title, 120), body: clip(body, 200), link: `boost-detail.html?id=${boostId}`, read: false, createdAt: e.m.serverTimestamp()
    });
  } catch (x) { /* facultatif */ }
}

export async function listMyBoosts(uid) {
  const { m, db } = await env();
  const s = await m.getDocs(m.query(m.collection(db, 'boosts'), m.where('ownerId', '==', uid), m.limit(100)));
  return s.docs.map(mapDoc).sort((a, b) => msOf(b.createdAt) - msOf(a.createdAt));
}
export async function getBoost(id) {
  const { m, db } = await env();
  const s = await m.getDoc(m.doc(db, 'boosts', id));
  return s.exists() ? { id: s.id, ...s.data({ serverTimestamps: 'estimate' }) } : null;
}
export async function getPayment(id) {
  const { m, db } = await env();
  try { const s = await m.getDoc(m.doc(db, 'boostPayments', id)); return s.exists() ? { id: s.id, ...s.data({ serverTimestamps: 'estimate' }) } : null; } catch (e) { return null; }
}

export async function cancelBoost(b) {
  const { m, db } = await env();
  await m.updateDoc(m.doc(db, 'boosts', b.id), { status: 'cancelled', updatedAt: m.serverTimestamp() });
}
export async function pauseBoost(b) {
  const { m, db } = await env();
  await m.updateDoc(m.doc(db, 'boosts', b.id), { status: 'paused', pausedAt: m.serverTimestamp(), updatedAt: m.serverTimestamp() });
}
// Reprise : le temps passé en pause n'est pas décompté (la fin est repoussée d'autant)
export async function resumeBoost(b) {
  const { m, db } = await env();
  const paused = Date.now() - msOf(b.pausedAt);
  await m.updateDoc(m.doc(db, 'boosts', b.id), { status: 'approved', endsAt: new Date(msOf(b.endsAt) + Math.max(0, paused)), pausedAt: m.deleteField(), updatedAt: m.serverTimestamp() });
}
export async function updatePayment(id, { reference, phone, proofUrl }) {
  const { m, db } = await env();
  await m.updateDoc(m.doc(db, 'boostPayments', id), { reference: clip(reference, 60), phone: clip(phone, 30), proofUrl: clip(proofUrl, 400), paymentStatus: 'submitted', updatedAt: m.serverTimestamp() });
}

// Fin automatique des boosts de l'annonceur dont la durée est écoulée (+ notification de fin avec le bilan)
export async function completeMyEnded(list) {
  const e = await env();
  let n = 0;
  for (const b of list) {
    if (b.status === 'approved' && msOf(b.endsAt) <= Date.now()) {
      try {
        await e.m.updateDoc(e.m.doc(e.db, 'boosts', b.id), { status: 'completed', updatedAt: e.m.serverTimestamp() });
        b.status = 'completed';
        await selfNotify(e, b.id, 'Votre boost est terminé', `« ${clip(b.title, 50)} » : ${fmtNum(b.impTotal || 0)} personnes touchées, ${fmtNum(b.clickTotal || 0)} clics.`, 'ended');
        n++;
      } catch (x) { /* sera réessayé */ }
    }
  }
  return n;
}

// Résultats détaillés : totaux publics + courbe par jour (événements lisibles par l'annonceur)
export async function boostSeries(b) {
  const { m, db, me } = await env();
  const start = new Date(msOf(b.startsAt));
  const end = Math.min(msOf(b.endsAt), Date.now());
  const days = [];
  for (let t = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()); t <= end && days.length < 60; t += DAY) days.push(utcDay(new Date(t)));
  const count = async (kind, day) => {
    try { return (await m.getCountFromServer(m.query(m.collection(db, 'boostEvents'), m.where('boostId', '==', b.id), m.where('ownerId', '==', b.ownerId), m.where('kind', '==', kind), m.where('day', '==', day)))).data().count; } catch (x) { return 0; }
  };
  const [imp, click] = await Promise.all([Promise.all(days.map((d) => count('imp', d))), Promise.all(days.map((d) => count('click', d)))]);
  return { days, imp, click };
}

// ───────── Diffusion : quels boosts montrer à CE visiteur
const HIDE_KEY = 'imova-hidden-boosts';
export const hiddenBoosts = () => { try { return new Set(JSON.parse(localStorage.getItem(HIDE_KEY) || '[]')); } catch (e) { return new Set(); } };
export function hideBoost(id) { const s = hiddenBoosts(); s.add(id); try { localStorage.setItem(HIDE_KEY, JSON.stringify([...s].slice(-200))); } catch (e) { /* ignoré */ } }

// Âge, sexe et centres d'intérêt du visiteur : lus sur SON appareil / SON compte, jamais envoyés à l'annonceur
async function viewerContext() {
  const me = getUser();
  if (!me) return null;
  let ctx = null;
  try { ctx = JSON.parse(sessionStorage.getItem('imova-bctx-' + me.uid) || 'null'); } catch (x) { /* ignoré */ }
  if (!ctx || Date.now() - ctx.t > 10 * 60 * 1000) {
    ctx = { t: Date.now(), gender: '', age: null };
    try {
      const { m, db } = await env();
      const s = await m.getDoc(m.doc(db, 'userPrivate', me.uid));
      if (s.exists()) {
        const d = s.data(); ctx.gender = d.gender || '';
        const bd = String(d.birthDate || '');
        const iso = /^\d{2}\/\d{2}\/\d{4}$/.test(bd) ? `${bd.slice(6)}-${bd.slice(3, 5)}-${bd.slice(0, 2)}` : bd;
        const t = new Date(iso + 'T00:00:00');
        if (!isNaN(t)) ctx.age = Math.floor((Date.now() - t.getTime()) / (365.25 * DAY));
      }
    } catch (x) { /* données absentes */ }
    try { sessionStorage.setItem('imova-bctx-' + me.uid, JSON.stringify(ctx)); } catch (x) { /* ignoré */ }
  }
  const prof = personalizationOn() ? getProfile() : { concepts: {}, prefs: {} };
  const concepts = new Set(Object.keys(prof.concepts || {}).filter((k) => prof.concepts[k] > 0.3));
  [...((prof.prefs && prof.prefs.types) || []), ...((prof.prefs && prof.prefs.goals) || [])].forEach((k) => concepts.add(k));
  const places = new Set(((prof.prefs && prof.prefs.places) || []).map((p) => String(p).toLowerCase()));
  return { ...ctx, concepts, places };
}

export function matchesTarget(b, v) {
  if (!v) return false;
  if (b.gender && b.gender !== 'all' && v.gender !== b.gender) return false;
  const ageTargeted = b.ageMin > 18 || b.ageMax < 65;
  if (ageTargeted) { if (v.age == null || v.age < b.ageMin || (b.ageMax < 65 && v.age > b.ageMax)) return false; }
  if ((b.interests || []).length && !b.interests.some((k) => v.concepts.has(k))) return false;
  if ((b.places || []).length && !b.places.some((p) => v.places.has(String(p).toLowerCase()))) return false;
  return true;
}

let activeCache = null;
export async function activeBoosts() {
  if (activeCache && Date.now() - activeCache.t < 90 * 1000) return activeCache.v;
  const { m, db } = await env();
  const s = await m.getDocs(m.query(m.collection(db, 'boosts'), m.where('status', '==', 'approved'), m.limit(150)));
  const v = s.docs.map(mapDoc).filter((b) => isRunning(b));
  activeCache = { t: Date.now(), v };
  return v;
}

// kind : 'property' | 'profile'. Retourne les boosts à afficher (ciblage, budget non épuisé, pas masqués, pas les siens), les plus prioritaires d'abord.
export async function eligibleBoosts(kind, { limit = 3 } = {}) {
  const me = getUser();
  if (!me) return [];
  try {
    const [all, v] = await Promise.all([activeBoosts(), viewerContext()]);
    const hidden = hiddenBoosts();
    const list = all.filter((b) => b.targetType === kind && b.ownerId !== me.uid && !hidden.has(b.id)
      && (b.impTotal || 0) < b.reach * b.days && matchesTarget(b, v));
    // plus la portée est grande, plus le boost est prioritaire ; un peu de hasard pour répartir
    list.sort((a, b) => (b.reach * (0.7 + Math.random() * 0.6)) - (a.reach * (0.7 + Math.random() * 0.6)));
    return list.slice(0, limit);
  } catch (e) { return []; }
}

const sent = new Set();
export async function trackBoost(b, kind) {
  const me = getUser();
  if (!me || !b || b.ownerId === me.uid) return;
  const day = utcDay();
  const id = `${b.id}_${me.uid}_${day}_${kind}`;
  if (sent.has(id)) return;
  sent.add(id);
  try {
    const { m, db } = await env();
    const batch = m.writeBatch(db);
    batch.set(m.doc(db, 'boostEvents', id), { boostId: b.id, ownerId: b.ownerId, viewerId: me.uid, kind, day, createdAt: m.serverTimestamp() });
    if (kind === 'imp') batch.update(m.doc(db, 'boosts', b.id), { impTotal: m.increment(1) });
    if (kind === 'click') batch.update(m.doc(db, 'boosts', b.id), { clickTotal: m.increment(1) });
    await batch.commit();
  } catch (e) { /* déjà compté ou boost terminé */ }
}

// « Pourquoi je vois cette publicité ? » : critères de ciblage, sans aucune donnée personnelle de l'annonceur
export function whyHtml(b) {
  const lines = audienceSummary(b);
  return `<p>Cette publicité est un <strong>${b.targetType === 'profile' ? 'profil' : 'annonce'} sponsorisé</strong> : son auteur a payé pour la faire voir à un public précis.</p>
  <p>Elle vous est montrée parce que vous correspondez à ce public :</p><ul>${lines.map((x) => `<li>${x}</li>`).join('')}</ul>
  <p class="muted" style="font-size:.85rem">Votre âge, votre sexe et vos centres d'intérêt sont utilisés <strong>sur votre appareil</strong> pour faire cette correspondance : l'annonceur ne les reçoit jamais, il voit seulement des statistiques globales.</p>`;
}

// ───────── Administration
export async function adminListBoosts(ctx, statuses) {
  const { m, db } = ctx;
  const q = statuses.length === 1 ? m.where('status', '==', statuses[0]) : m.where('status', 'in', statuses);
  const s = await m.getDocs(m.query(m.collection(db, 'boosts'), q, m.limit(150)));
  return s.docs.map(mapDoc).sort((a, b) => msOf(b.createdAt) - msOf(a.createdAt));
}
export async function adminPayment(ctx, id) {
  const s = await ctx.m.getDoc(ctx.m.doc(ctx.db, 'boostPayments', id));
  return s.exists() ? { id: s.id, ...s.data({ serverTimestamps: 'estimate' }) } : null;
}
async function adminAudit(ctx, action, id, details) {
  try { await ctx.m.setDoc(ctx.m.doc(ctx.m.collection(ctx.db, 'auditLog')), { actorId: ctx.me.uid, action, targetType: 'boost', targetId: id, details: clip(details, 500), createdAt: ctx.m.serverTimestamp() }); } catch (e) { /* ignoré */ }
}
const tell = (b, title, body) => notify(b.ownerId, { type: 'boost', id: `boost_${b.id}_${Date.now()}`, title, body, link: `boost-detail.html?id=${b.id}`, refId: b.id });

// Validation : paiement confirmé, démarrage à la date demandée (ou immédiatement), fin automatique après `days` jours
export async function approveBoost(ctx, b, { startNow = false, amountConfirmed, note = '' }) {
  const { m, db } = ctx;
  const requested = msOf(b.startsAt);
  const start = startNow || requested < Date.now() ? Date.now() : requested;
  const end = start + b.days * DAY;
  const batch = m.writeBatch(db);
  batch.update(m.doc(db, 'boosts', b.id), { status: 'approved', startsAt: new Date(start), endsAt: new Date(end), approvedAt: m.serverTimestamp(), approvedBy: ctx.me.uid, rejectReason: m.deleteField(), updatedAt: m.serverTimestamp() });
  batch.update(m.doc(db, 'boostPayments', b.id), { paymentStatus: 'confirmed', confirmedAt: m.serverTimestamp(), confirmedBy: ctx.me.uid, amountConfirmed: Number(amountConfirmed) || 0, adminNote: clip(note, 300), updatedAt: m.serverTimestamp() });
  await batch.commit();
  await tell(b, 'Boost validé', start > Date.now() + 3600000 ? `« ${clip(b.title, 50)} » démarre le ${fmtDay(start)} et s'arrête le ${fmtDay(end)}.` : `« ${clip(b.title, 50)} » est en cours jusqu'au ${fmtDay(end)}.`);
  await adminAudit(ctx, 'boost_approve', b.id, `${b.title} — ${fmtFc(amountConfirmed)}`);
}
export async function rejectBoost(ctx, b, reason, paymentStatus = 'refused') {
  const { m, db } = ctx;
  const batch = m.writeBatch(db);
  batch.update(m.doc(db, 'boosts', b.id), { status: 'rejected', rejectReason: clip(reason, 300), updatedAt: m.serverTimestamp() });
  batch.update(m.doc(db, 'boostPayments', b.id), { paymentStatus, adminNote: clip(reason, 300), updatedAt: m.serverTimestamp() });
  await batch.commit();
  await tell(b, 'Boost refusé', `« ${clip(b.title, 50)} » : ${reason}`);
  await adminAudit(ctx, 'boost_reject', b.id, `${b.title} — ${reason}`);
}
export async function adminAction(ctx, b, action, { days = 0, reason = '' } = {}) {
  const { m, db } = ctx;
  const ref = m.doc(db, 'boosts', b.id);
  if (action === 'pause') { await m.updateDoc(ref, { status: 'paused', pausedAt: m.serverTimestamp(), note: clip(reason, 200), updatedAt: m.serverTimestamp() }); await tell(b, 'Boost mis en pause', `« ${clip(b.title, 50)} » : ${reason || 'mis en pause par l\'équipe'}`); }
  if (action === 'resume') { const paused = Date.now() - msOf(b.pausedAt); await m.updateDoc(ref, { status: 'approved', endsAt: new Date(msOf(b.endsAt) + Math.max(0, paused)), pausedAt: m.deleteField(), note: '', updatedAt: m.serverTimestamp() }); await tell(b, 'Boost repris', `« ${clip(b.title, 50)} » est de nouveau diffusé.`); }
  if (action === 'stop') { await m.updateDoc(ref, { status: 'completed', note: clip(reason, 200), updatedAt: m.serverTimestamp() }); await tell(b, 'Boost arrêté', `« ${clip(b.title, 50)} » a été arrêté${reason ? ' : ' + reason : '.'}`); }
  if (action === 'extend') { await m.updateDoc(ref, { endsAt: new Date(msOf(b.endsAt) + days * DAY), days: b.days + days, updatedAt: m.serverTimestamp() }); await tell(b, 'Boost prolongé', `« ${clip(b.title, 50)} » est prolongé de ${days} jour(s).`); }
  await adminAudit(ctx, `boost_${action}`, b.id, `${b.title}${reason ? ' — ' + reason : ''}`);
}

// Balayage : arrête les boosts dont la durée est écoulée (appelé à l'ouverture du tableau de bord de l'administration)
export async function sweepBoosts(ctx) {
  const { m, db } = ctx;
  const s = await m.getDocs(m.query(m.collection(db, 'boosts'), m.where('status', '==', 'approved'), m.limit(150)));
  let n = 0;
  for (const d of s.docs) {
    const b = mapDoc(d);
    if (msOf(b.endsAt) <= Date.now()) {
      try {
        await m.updateDoc(d.ref || m.doc(db, 'boosts', b.id), { status: 'completed', updatedAt: m.serverTimestamp() });
        await tell(b, 'Votre boost est terminé', `« ${clip(b.title, 50)} » : ${fmtNum(b.impTotal || 0)} personnes touchées, ${fmtNum(b.clickTotal || 0)} clics.`);
        n++;
      } catch (e) { /* réessayé plus tard */ }
    }
  }
  return n;
}
