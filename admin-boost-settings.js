// Imova — admin-boost-settings.js : tarifs du boost, réglables par l'administration (barème par portée, ciblage, remises, paiement, codes promo).
import { initAdmin, audit } from './admin.js';
import { DEFAULT_PRICING, loadPricing, forgetPricing, fmtFc } from './boost-config.js';
import { icon, hydrateIcons } from './icons.js';
import { esc, toast, explainError } from './utils.js';

const main = document.getElementById('main');
let ctx, P;
const num = (v, d = 0) => { const n = Number(String(v).replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : d; };

function render() {
  main.innerHTML = `<div class="adm-title"><h1>Tarifs du boost</h1><a class="btn btn-ghost btn-sm" href="admin-boosts.html">← Boosts</a></div>
  <p class="muted">Ces réglages s'appliquent immédiatement aux nouveaux boosts. Les boosts déjà demandés gardent leur prix.</p>
  <div class="bx" style="padding-bottom:30px">
    <section class="card bx-card"><h2>${icon('settings2', 18)} Général</h2>
      <label class="opt"><input type="checkbox" id="sEnabled" ${P.enabled ? 'checked' : ''}><span class="opt-box"><span class="opt-ic">${icon('trending', 20)}</span><span class="opt-text"><b>Boosts activés</b><small>Désactivez pour fermer les nouvelles demandes.</small></span><span class="opt-check">${icon('check', 15)}</span></span></label>
      <label class="opt"><input type="checkbox" id="sVerified" ${P.requireVerified ? 'checked' : ''}><span class="opt-box"><span class="opt-ic">${icon('badge', 20)}</span><span class="opt-text"><b>Réserver aux comptes vérifiés</b><small>Seuls les comptes avec le badge peuvent booster.</small></span><span class="opt-check">${icon('check', 15)}</span></span></label>
      <div class="field"><label>Durée minimale (jours)</label><input class="input" id="sMinDays" inputmode="numeric" value="${P.minDays}"></div>
      <div class="field"><label>Durée maximale (jours)</label><input class="input" id="sMaxDays" inputmode="numeric" value="${P.maxDays}"></div>
      <div class="field"><label>Programmation : au plus … jours à l'avance</label><input class="input" id="sAhead" inputmode="numeric" value="${P.maxScheduleAheadDays}"></div>
      <div class="field"><label>Boosts en cours ou en attente par compte (maximum)</label><input class="input" id="sMaxActive" inputmode="numeric" value="${P.maxActivePerUser}"></div>
      <div class="field"><label>Taux indicatif (FC pour 1 $) — pour l'équivalent affiché</label><input class="input" id="sRate" inputmode="numeric" value="${P.fcPerUsd}"></div>
    </section>
    <section class="card bx-card"><h2>${icon('users', 18)} Prix par portée (FC par jour)</h2><p class="bx-sub">Exemple : 200 personnes par jour = 3 000 FC par jour, multiplié par le nombre de jours.</p>
      <div id="tiers" style="display:grid;gap:8px">${P.reachTiers.map((t, i) => `<div style="display:flex;gap:8px;align-items:center"><input class="input" data-tr="${i}" inputmode="numeric" value="${t.reach}" aria-label="Personnes par jour" style="flex:1"><span>pers. →</span><input class="input" data-tp="${i}" inputmode="numeric" value="${t.perDay}" aria-label="Prix par jour" style="flex:1"><button class="btn btn-ghost btn-sm" data-rmtier="${i}" aria-label="Supprimer">✕</button></div>`).join('')}</div>
      <button class="btn btn-ghost" id="addTier">${icon('plus', 16)} Ajouter un niveau</button></section>
    <section class="card bx-card"><h2>${icon('search', 18)} Majorations de ciblage (%)</h2>
      <div class="field"><label>Cibler un sexe</label><input class="input" id="tGender" inputmode="numeric" value="${P.targeting.gender}"></div>
      <div class="field"><label>Cibler une tranche d'âge</label><input class="input" id="tAge" inputmode="numeric" value="${P.targeting.age}"></div>
      <div class="field"><label>Cibler des centres d'intérêt ou des zones</label><input class="input" id="tInt" inputmode="numeric" value="${P.targeting.interests}"></div>
      <div class="field"><label>Boost d'un profil : multiplicateur (1 = même prix qu'une annonce)</label><input class="input" id="tProfile" inputmode="decimal" value="${P.profileMultiplier}"></div></section>
    <section class="card bx-card"><h2>${icon('clock', 18)} Remises selon la durée</h2>
      <div id="disc" style="display:grid;gap:8px">${P.durationDiscounts.map((d, i) => `<div style="display:flex;gap:8px;align-items:center"><input class="input" data-dd="${i}" inputmode="numeric" value="${d.days}" aria-label="Jours" style="flex:1"><span>jours ou + → −</span><input class="input" data-dp="${i}" inputmode="numeric" value="${d.percent}" aria-label="Pourcentage" style="flex:1"><span>%</span><button class="btn btn-ghost btn-sm" data-rmdisc="${i}" aria-label="Supprimer">✕</button></div>`).join('')}</div>
      <button class="btn btn-ghost" id="addDisc">${icon('plus', 16)} Ajouter une remise</button></section>
    <section class="card bx-card"><h2>${icon('phone', 18)} Paiement</h2>
      <div class="field"><label>Message affiché à l'annonceur</label><textarea class="input" id="pIntro" rows="3" maxlength="600" style="padding:10px 14px">${esc(P.paymentIntro)}</textarea></div>
      <div id="methods" style="display:grid;gap:10px">${P.paymentMethods.map((x, i) => `<div class="card" style="padding:12px;display:grid;gap:8px"><input class="input" data-mn="${i}" value="${esc(x.label)}" placeholder="Nom (ex. M-Pesa)"><input class="input" data-mt="${i}" value="${esc(x.number)}" placeholder="Numéro à payer"><input class="input" data-mh="${i}" value="${esc(x.holder)}" placeholder="Au nom de"><button class="btn btn-ghost btn-sm" data-rmmeth="${i}">Supprimer ce moyen</button></div>`).join('')}</div>
      <button class="btn btn-ghost" id="addMeth">${icon('plus', 16)} Ajouter un moyen de paiement</button></section>
    <section class="card bx-card"><h2>${icon('tag', 18)} Codes promo</h2><p class="bx-sub">Attention : les codes sont lisibles techniquement par les comptes connectés ; ne mettez pas de codes confidentiels.</p>
      <div id="coupons" style="display:grid;gap:8px">${P.coupons.map((c, i) => `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><input class="input" data-cc="${i}" value="${esc(c.code)}" placeholder="CODE" style="flex:2;min-width:110px"><input class="input" data-cp="${i}" inputmode="numeric" value="${c.percent}" style="flex:1;min-width:60px" aria-label="Pourcentage"><span>%</span><input class="input" type="date" data-cu="${i}" value="${esc(c.until || '')}" style="flex:2;min-width:130px"><label style="display:flex;gap:4px;align-items:center"><input type="checkbox" data-ca="${i}" ${c.active !== false ? 'checked' : ''}> actif</label><button class="btn btn-ghost btn-sm" data-rmcoup="${i}">✕</button></div>`).join('')}</div>
      <button class="btn btn-ghost" id="addCoup">${icon('plus', 16)} Ajouter un code</button></section>
    <p class="error" id="sErr" hidden></p>
    <button class="btn btn-primary btn-block" id="sSave">Enregistrer les tarifs</button>
    <button class="btn btn-ghost btn-block" id="sReset">Rétablir les tarifs par défaut</button>
  </div>`;
  hydrateIcons(main);
}

// relit le formulaire dans P (avant d'ajouter ou de retirer une ligne, ou d'enregistrer)
function read() {
  const q = (s) => main.querySelector(s);
  P.enabled = q('#sEnabled').checked; P.requireVerified = q('#sVerified').checked;
  P.minDays = Math.max(1, Math.round(num(q('#sMinDays').value, 1))); P.maxDays = Math.max(P.minDays, Math.round(num(q('#sMaxDays').value, 30)));
  P.maxScheduleAheadDays = Math.max(0, Math.round(num(q('#sAhead').value, 30))); P.maxActivePerUser = Math.max(1, Math.round(num(q('#sMaxActive').value, 5))); P.fcPerUsd = Math.max(1, num(q('#sRate').value, 2800));
  P.reachTiers = [...main.querySelectorAll('[data-tr]')].map((el) => ({ reach: Math.round(num(el.value)), perDay: Math.round(num(main.querySelector(`[data-tp="${el.dataset.tr}"]`).value)) }));
  P.targeting = { gender: num(q('#tGender').value), age: num(q('#tAge').value), interests: num(q('#tInt').value) };
  P.profileMultiplier = num(q('#tProfile').value, 1);
  P.durationDiscounts = [...main.querySelectorAll('[data-dd]')].map((el) => ({ days: Math.round(num(el.value)), percent: num(main.querySelector(`[data-dp="${el.dataset.dd}"]`).value) }));
  P.paymentIntro = q('#pIntro').value.trim();
  P.paymentMethods = [...main.querySelectorAll('[data-mn]')].map((el, i) => ({ id: P.paymentMethods[i] ? P.paymentMethods[i].id : 'm' + Date.now().toString(36) + i, label: el.value.trim(), number: main.querySelector(`[data-mt="${el.dataset.mn}"]`).value.trim(), holder: main.querySelector(`[data-mh="${el.dataset.mn}"]`).value.trim() }));
  P.coupons = [...main.querySelectorAll('[data-cc]')].map((el) => ({ code: el.value.trim().toUpperCase(), percent: num(main.querySelector(`[data-cp="${el.dataset.cc}"]`).value), until: main.querySelector(`[data-cu="${el.dataset.cc}"]`).value, active: main.querySelector(`[data-ca="${el.dataset.cc}"]`).checked }));
}

async function save() {
  read();
  const err = main.querySelector('#sErr'); err.hidden = true;
  const bad = (t) => { err.textContent = t; err.hidden = false; err.scrollIntoView({ block: 'center' }); };
  if (!P.reachTiers.length) return bad('Ajoutez au moins un niveau de portée.');
  if (P.reachTiers.some((t) => t.reach < 50 || t.perDay <= 0)) return bad('Chaque niveau doit avoir au moins 50 personnes et un prix supérieur à 0.');
  if (new Set(P.reachTiers.map((t) => t.reach)).size !== P.reachTiers.length) return bad('Deux niveaux ont la même portée.');
  if (P.paymentMethods.some((x) => !x.label)) return bad('Chaque moyen de paiement doit avoir un nom.');
  if (P.coupons.some((c) => !c.code || c.percent <= 0 || c.percent > 100)) return bad('Chaque code promo doit avoir un nom et un pourcentage entre 1 et 100.');
  const { m, db } = ctx;
  const data = { ...P, reachTiers: P.reachTiers.sort((a, b) => a.reach - b.reach), updatedAt: m.serverTimestamp(), updatedBy: ctx.me.uid };
  try { await m.setDoc(m.doc(db, 'platformSettings', 'boost'), data); forgetPricing(); await audit(ctx, 'boost_pricing', 'settings', 'boost', `${P.reachTiers.map((t) => t.reach + '=' + t.perDay).join(', ')}`); toast('Tarifs enregistrés'); P = await loadPricing(true); render(); } catch (e) { console.error(e); bad(explainError(e, 'enregistrer les tarifs')); }
}

main.addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.id === 'sSave') return save();
  if (t.id === 'sReset') { if (confirm('Rétablir les tarifs par défaut ? (Pas encore enregistré : vérifiez puis enregistrez.)')) { P = JSON.parse(JSON.stringify(DEFAULT_PRICING)); render(); } return; }
  read();
  if (t.id === 'addTier') P.reachTiers.push({ reach: (P.reachTiers.slice(-1)[0] || { reach: 0 }).reach * 2 || 200, perDay: 10000 });
  else if (t.dataset.rmtier != null) P.reachTiers.splice(Number(t.dataset.rmtier), 1);
  else if (t.id === 'addDisc') P.durationDiscounts.push({ days: 7, percent: 5 });
  else if (t.dataset.rmdisc != null) P.durationDiscounts.splice(Number(t.dataset.rmdisc), 1);
  else if (t.id === 'addMeth') P.paymentMethods.push({ id: 'm' + Date.now().toString(36), label: '', number: '', holder: '' });
  else if (t.dataset.rmmeth != null) P.paymentMethods.splice(Number(t.dataset.rmmeth), 1);
  else if (t.id === 'addCoup') P.coupons.push({ code: '', percent: 10, until: '', active: true });
  else if (t.dataset.rmcoup != null) P.coupons.splice(Number(t.dataset.rmcoup), 1);
  else return;
  render();
});

(async () => { ctx = await initAdmin({ minRank: 2, active: 'admin-boost-settings.html' }); if (!ctx) return; P = JSON.parse(JSON.stringify(await loadPricing(true))); render(); })();
