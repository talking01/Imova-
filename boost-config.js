// Imova — boost-config.js : barème, calcul du prix, estimations et états d'un boost (promotion payante d'une annonce ou d'un profil).
// Le barème est AJUSTABLE par l'administration (Administration → Tarifs du boost) : il est lu dans platformSettings/boost.
import { firestore } from './firebase.js';

export const DEFAULT_PRICING = {
  enabled: true,
  currency: 'FC',
  fcPerUsd: 2800,                       // taux indicatif pour l'équivalent en dollars
  // Portée par jour (nombre de personnes visées chaque jour) et prix par jour. Ex. : 200 personnes → 3 000 FC par jour.
  reachTiers: [
    { reach: 200, perDay: 3000 }, { reach: 500, perDay: 6500 }, { reach: 1000, perDay: 12000 },
    { reach: 2500, perDay: 27000 }, { reach: 5000, perDay: 50000 }, { reach: 10000, perDay: 90000 }
  ],
  // Majoration (en %) quand l'annonceur cible plus précisément son audience
  targeting: { gender: 10, age: 10, interests: 10 },
  profileMultiplier: 1,                 // 1 = même prix pour un profil et pour une annonce
  durationDiscounts: [{ days: 7, percent: 5 }, { days: 14, percent: 10 }, { days: 30, percent: 15 }],
  minDays: 1, maxDays: 30, maxScheduleAheadDays: 30, maxActivePerUser: 5,
  requireVerified: false,               // true : seuls les comptes vérifiés peuvent booster
  paymentIntro: "Envoyez le montant exact par Mobile Money, puis indiquez la référence de la transaction. L'équipe Imova vérifie votre paiement avant de lancer le boost (en général sous 24 h).",
  paymentMethods: [
    { id: 'mpesa', label: 'M-Pesa (Vodacom)', number: '', holder: '' },
    { id: 'airtel', label: 'Airtel Money', number: '', holder: '' },
    { id: 'orange', label: 'Orange Money', number: '', holder: '' }
  ],
  coupons: []                           // { code, percent, until: 'AAAA-MM-JJ', active }
};

let cache = null;
export async function loadPricing(force = false) {
  if (cache && !force && Date.now() - cache.t < 2 * 60 * 1000) return cache.v;
  let stored = null;
  try {
    const fs = await firestore();
    if (fs) { const s = await fs.m.getDoc(fs.m.doc(fs.db, 'platformSettings', 'boost')); stored = s.exists() ? s.data() : null; }
  } catch (e) { /* barème par défaut */ }
  const v = { ...DEFAULT_PRICING, ...(stored || {}) };
  v.targeting = { ...DEFAULT_PRICING.targeting, ...((stored && stored.targeting) || {}) };
  v.reachTiers = (v.reachTiers && v.reachTiers.length ? v.reachTiers : DEFAULT_PRICING.reachTiers).slice().sort((a, b) => a.reach - b.reach);
  v.durationDiscounts = (v.durationDiscounts || []).slice().sort((a, b) => a.days - b.days);
  cache = { t: Date.now(), v };
  return v;
}
export const forgetPricing = () => { cache = null; };

export const fmtFc = (n) => `${Math.round(Number(n) || 0).toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ')} FC`;
export const fmtUsd = (fc, rate) => { const r = Number(rate) || 2800; const v = (Number(fc) || 0) / r; return `≈ ${v < 10 ? v.toFixed(2).replace('.', ',') : Math.round(v)} $`; };
export const fmtNum = (n) => Math.round(Number(n) || 0).toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ');

export const GENDER_LABEL = { all: 'Tout le monde', M: 'Hommes', F: 'Femmes' };
export const OBJECTIVES = {
  views: { label: 'Plus de vues', hint: 'Faites découvrir votre annonce au plus grand nombre.', icon: 'eye', for: ['property'] },
  messages: { label: 'Plus de messages', hint: 'Recevez davantage de demandes de personnes intéressées.', icon: 'message', for: ['property', 'profile'] },
  followers: { label: 'Plus d\'abonnés', hint: 'Faites grandir votre audience sur Imova.', icon: 'users', for: ['profile'] },
  visits: { label: 'Plus de visites du profil', hint: 'Faites connaître votre agence ou votre profil.', icon: 'user', for: ['profile'] }
};
export const INTEREST_OPTIONS = [
  ['type:maison', 'Maisons et villas'], ['type:appartement', 'Appartements et studios'], ['type:terrain', 'Terrains et parcelles'],
  ['type:bureau', 'Bureaux et commerces'], ['op:location', 'Location'], ['op:vente', 'Achat / vente']
];

const roundTo = (n, step = 100) => Math.round(n / step) * step;

// Prix d'un boost. o = { reach, days, gender, ageMin, ageMax, interests[], targetType, couponPct }
export function computePrice(pricing, o) {
  const tiers = pricing.reachTiers;
  const tier = tiers.find((t) => t.reach === o.reach) || tiers.reduce((best, t) => (Math.abs(t.reach - o.reach) < Math.abs(best.reach - o.reach) ? t : best), tiers[0]);
  const ageTargeted = (Number(o.ageMin) > 18) || (Number(o.ageMax) < 65);
  const extra = (o.gender && o.gender !== 'all' ? pricing.targeting.gender : 0) + (ageTargeted ? pricing.targeting.age : 0) + ((o.interests || []).length ? pricing.targeting.interests : 0);
  const typeFactor = o.targetType === 'profile' ? Number(pricing.profileMultiplier) || 1 : 1;
  const perDay = roundTo(tier.perDay * (1 + extra / 100) * typeFactor);
  const days = Math.max(1, Math.round(Number(o.days) || 1));
  const subtotal = perDay * days;
  let discountPct = 0;
  (pricing.durationDiscounts || []).forEach((d) => { if (days >= d.days) discountPct = Math.max(discountPct, Number(d.percent) || 0); });
  const afterDuration = subtotal * (1 - discountPct / 100);
  const couponPct = Math.max(0, Math.min(100, Number(o.couponPct) || 0));
  const total = roundTo(afterDuration * (1 - couponPct / 100));
  return { reach: tier.reach, basePerDay: tier.perDay, extraPct: extra, perDay, days, subtotal, discountPct, durationSaving: Math.round(subtotal - afterDuration), couponPct, total, usd: total / (Number(pricing.fcPerUsd) || 2800) };
}

// Résultats estimés (indicatifs) : personnes touchées sur toute la durée et clics
export function estimate(reach, days) {
  const people = reach * days;
  return { peopleMin: Math.round(people * 0.55), peopleMax: Math.round(people * 0.95), clicksMin: Math.round(people * 0.55 * 0.015), clicksMax: Math.round(people * 0.95 * 0.05) };
}

export const checkCoupon = (pricing, code) => {
  const c = String(code || '').trim().toUpperCase();
  if (!c) return { ok: false, reason: '' };
  const hit = (pricing.coupons || []).find((x) => String(x.code || '').toUpperCase() === c && x.active !== false);
  if (!hit) return { ok: false, reason: 'Code promo inconnu ou désactivé.' };
  if (hit.until && new Date(hit.until + 'T23:59:59') < new Date()) return { ok: false, reason: 'Ce code promo a expiré.' };
  return { ok: true, percent: Number(hit.percent) || 0, code: c };
};

const ms = (t) => (t && t.toDate ? t.toDate().getTime() : t ? new Date(t).getTime() : 0);
export const msOf = ms;

// État affiché d'un boost : pending | scheduled | running | paused | ended | completed | rejected | cancelled
export function stateOf(b, now = Date.now()) {
  if (!b) return 'pending';
  if (b.status === 'approved') {
    if (ms(b.endsAt) <= now) return 'ended';
    if (ms(b.startsAt) > now) return 'scheduled';
    return 'running';
  }
  return b.status || 'pending';
}
export const isRunning = (b, now = Date.now()) => stateOf(b, now) === 'running';
export const STATE_LABEL = { pending: 'En attente de validation', scheduled: 'Programmé', running: 'En cours', paused: 'En pause', ended: 'Terminé', completed: 'Terminé', rejected: 'Refusé', cancelled: 'Annulé' };
export const STATE_KIND = { pending: 'warn', scheduled: 'info', running: 'ok', paused: 'warn', ended: '', completed: '', rejected: 'bad', cancelled: '' };

export const daysLeft = (b, now = Date.now()) => Math.max(0, Math.ceil((ms(b.endsAt) - now) / 86400000));
export const progressOf = (b, now = Date.now()) => { const a = ms(b.startsAt), e = ms(b.endsAt); return e > a ? Math.max(0, Math.min(1, (now - a) / (e - a))) : 0; };
export const fmtDay = (t) => { const v = ms(t); return v ? new Date(v).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'; };
export const fmtShort = (t) => { const v = ms(t); return v ? new Date(v).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) : '—'; };
export const targetLabel = (b) => (b.targetType === 'profile' ? 'Profil' : 'Annonce');

export function audienceSummary(b) {
  const parts = [`${fmtNum(b.reach)} personnes par jour`, GENDER_LABEL[b.gender || 'all']];
  parts.push(b.ageMin > 18 || b.ageMax < 65 ? `${b.ageMin}–${b.ageMax >= 65 ? '65+' : b.ageMax} ans` : 'Tous âges (18+)');
  if ((b.interests || []).length) parts.push(b.interests.map((k) => (INTEREST_OPTIONS.find((o) => o[0] === k) || [k, k])[1]).join(', '));
  return parts;
}
