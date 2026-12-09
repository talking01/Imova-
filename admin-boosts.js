// Imova — admin-boosts.js : validation et suivi des boosts par l'administration (paiement vérifié à la main : pas de paiement intégré).
import { initAdmin, names, fmtDateTime, pill } from './admin.js';
import { adminListBoosts, adminPayment, approveBoost, rejectBoost, adminAction, sweepBoosts } from './boosts.js';
import { stateOf, STATE_LABEL, STATE_KIND, fmtFc, fmtNum, fmtDay, fmtShort, msOf, audienceSummary, targetLabel, OBJECTIVES, daysLeft } from './boost-config.js';
import { openModal } from './modal.js';
import { icon, hydrateIcons } from './icons.js';
import { esc, toast, explainError } from './utils.js';
import { emptyState } from './components.js';
import { optimized } from './viewer.js';

const main = document.getElementById('main');
let ctx, tab = 'pending', rows = [], owners = new Map(), revenue = null;
const TABS = [['pending', 'À valider', ['pending']], ['live', 'En cours', ['approved', 'paused']], ['done', 'Terminés', ['completed', 'rejected', 'cancelled']]];

async function loadRevenue() {
  try {
    const { m, db } = ctx;
    const s = await m.getDocs(m.query(m.collection(db, 'boostPayments'), m.where('paymentStatus', '==', 'confirmed'), m.limit(500)));
    const all = s.docs.map((d) => d.data());
    const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
    revenue = { total: all.reduce((a, p) => a + (p.amountConfirmed || p.amount || 0), 0), month: all.filter((p) => msOf(p.confirmedAt) >= month.getTime()).reduce((a, p) => a + (p.amountConfirmed || p.amount || 0), 0), count: all.length };
  } catch (e) { revenue = null; }
}

async function load() {
  const box = main.querySelector('#list');
  box.innerHTML = '<div class="skeleton"><div class="sk sk-line"></div><div class="sk sk-img"></div></div>';
  try {
    rows = await adminListBoosts(ctx, TABS.find((t) => t[0] === tab)[2]);
    owners = await names(rows.map((b) => b.ownerId));
  } catch (e) { console.error(e); box.innerHTML = emptyState({ iconName: 'trending', title: 'Chargement impossible', text: explainError(e, 'consulter les boosts') }); hydrateIcons(box); return; }
  if (!rows.length) { box.innerHTML = emptyState({ iconName: 'trending', title: 'Aucun boost', text: tab === 'pending' ? 'Aucune demande à valider.' : '' }); hydrateIcons(box); return; }
  box.innerHTML = rows.map((b) => {
    const st = stateOf(b); const o = owners.get(b.ownerId) || {};
    return `<article class="card bx-item" data-id="${esc(b.id)}"><div class="head"><span class="thumb" style="${b.image ? `background-image:url('${esc(optimized(b.image, 120))}')` : ''}">${b.image ? '' : icon(b.targetType === 'profile' ? 'user' : 'building', 22)}</span>
      <div class="ttl"><b>${esc(b.title)}</b><small>${targetLabel(b)} · ${esc(o.name || 'Utilisateur')}${o.verified ? ' ✓' : ''} · ${esc(fmtShort(b.createdAt))}</small></div><span class="bpill ${STATE_KIND[st] || ''}">${esc(STATE_LABEL[st])}</span></div>
      <div class="chips">${audienceSummary(b).map((x) => `<span class="bpill">${esc(x)}</span>`).join('')}<span class="bpill">${b.days} jour${b.days > 1 ? 's' : ''}</span></div>
      ${['approved', 'paused', 'completed'].includes(b.status) ? `<div class="mini"><div><b>${fmtNum(b.impTotal || 0)}</b><small>touchés</small></div><div><b>${fmtNum(b.clickTotal || 0)}</b><small>clics</small></div><div><b>${b.status === 'approved' ? daysLeft(b) : '—'}</b><small>jours restants</small></div></div>` : ''}
      <div class="bx-actions"><button class="btn btn-primary" data-open="${esc(b.id)}">${icon('shield', 16)} ${b.status === 'pending' ? 'Examiner' : 'Gérer'}</button></div></article>`;
  }).join('');
  hydrateIcons(box);
}

function ask({ title, text = '', label, danger = false, reason = false, number = null, onConfirm }) {
  openModal({
    title, html: `${text ? `<p class="muted" style="margin-bottom:10px">${esc(text)}</p>` : ''}${number ? `<div class="field"><label for="aNum">${esc(number.label)}</label><input class="input" id="aNum" type="number" min="${number.min}" max="${number.max}" value="${number.value}"></div>` : ''}${reason ? `<div class="field"><label for="aReason">${reason === 'optional' ? 'Message (facultatif)' : 'Motif (envoyé à l\'annonceur) *'}</label><textarea class="input" id="aReason" rows="3" maxlength="250" style="padding:10px 14px"></textarea></div>` : ''}<p class="error" id="aErr" hidden></p>`,
    actions: [{ label: 'Annuler' }, { label, danger, primary: !danger, onClick: async (el) => {
      const r = reason ? el.querySelector('#aReason').value.trim() : ''; const n = number ? Number(el.querySelector('#aNum').value) : 0; const err = el.querySelector('#aErr');
      if (reason === true && r.length < 3) { err.textContent = 'Le motif est obligatoire.'; err.hidden = false; return false; }
      if (number && (!n || n < number.min || n > number.max)) { err.textContent = 'Valeur incorrecte.'; err.hidden = false; return false; }
      try { await onConfirm({ reason: r, n }); } catch (e) { console.error(e); err.textContent = explainError(e, 'effectuer cette action sur le boost'); err.hidden = false; return false; }
    } }]
  });
}

async function openBoost(id) {
  const b = rows.find((x) => x.id === id); if (!b) return;
  const pay = await adminPayment(ctx, id).catch(() => null);
  const o = owners.get(b.ownerId) || {}; const st = stateOf(b);
  const after = async (msg) => { toast(msg); await load(); await loadRevenue(); paintKpis(); };
  openModal({
    title: b.status === 'pending' ? 'Examiner la demande' : 'Gérer le boost',
    html: `<div style="display:grid;gap:10px;max-height:62vh;overflow:auto">
      <div><b>${esc(b.title)}</b><br><small class="muted">${targetLabel(b)} · ${esc(o.name || '')} · <a href="${b.targetType === 'profile' ? 'profile.html?id=' + encodeURIComponent(b.ownerId) : 'property.html?id=' + encodeURIComponent(b.targetId)}" target="_blank" rel="noopener">voir</a> · <a href="admin-examinations.html?uid=${encodeURIComponent(b.ownerId)}">compte</a></small></div>
      <div class="chips">${audienceSummary(b).map((x) => `<span class="bpill">${esc(x)}</span>`).join('')}${(b.places || []).length ? `<span class="bpill">${esc(b.places.join(', '))}</span>` : ''}</div>
      <div class="price-box"><div class="price-row"><span>Objectif</span><span>${esc((OBJECTIVES[b.objective] || {}).label || b.objective)}</span></div><div class="price-row"><span>Durée</span><span>${b.days} jour(s)</span></div><div class="price-row"><span>Début demandé</span><span>${esc(fmtDay(b.startsAt))}</span></div>${b.endsAt ? `<div class="price-row"><span>Fin</span><span>${esc(fmtDay(b.endsAt))}</span></div>` : ''}
        ${pay ? `<div class="price-row"><span>Montant dû</span><b>${fmtFc(pay.amount)}</b></div><div class="price-row"><span>Remises</span><span>${pay.discountPct ? `durée −${pay.discountPct} %` : ''} ${pay.couponCode ? `code ${esc(pay.couponCode)} −${pay.couponPct} %` : ''}${!pay.discountPct && !pay.couponCode ? '—' : ''}</span></div><div class="price-row"><span>Moyen</span><span>${esc(pay.method)}</span></div><div class="price-row"><span>Numéro payeur</span><span>${esc(pay.phone)}</span></div><div class="price-row"><span>Référence</span><b>${esc(pay.reference)}</b></div><div class="price-row"><span>État du paiement</span><span>${esc(pay.paymentStatus)}</span></div>` : '<p class="muted">Données de paiement introuvables.</p>'}</div>
      ${pay && pay.proofUrl ? `<a href="${esc(pay.proofUrl)}" target="_blank" rel="noopener"><img src="${esc(optimized(pay.proofUrl, 500))}" alt="Preuve de paiement" style="max-width:100%;border-radius:12px"></a>` : ''}
      ${b.rejectReason ? `<div class="notice-box bad"><span>Motif : ${esc(b.rejectReason)}</span></div>` : ''}</div>`,
    actions: b.status === 'pending' ? [
      { label: 'Fermer' },
      { label: 'Refuser', danger: true, onClick: () => { setTimeout(() => ask({ title: 'Refuser la demande', label: 'Refuser', danger: true, reason: true, text: 'Le paiement est aussi marqué comme refusé. L\'annonceur reçoit le motif.', onConfirm: async ({ reason }) => { await rejectBoost(ctx, b, reason); await after('Demande refusée, annonceur prévenu'); } }), 250); } },
      { label: 'Valider et lancer', primary: true, onClick: () => { setTimeout(() => ask({ title: 'Valider le paiement et lancer', label: 'Valider', text: 'Confirmez que vous avez bien reçu le paiement. Le boost démarre à la date demandée (ou tout de suite si elle est passée) et s\'arrête tout seul à la fin.', number: { label: 'Montant reçu (FC)', min: 0, max: 100000000, value: pay ? pay.amount : 0 }, reason: 'optional', onConfirm: async ({ reason, n }) => { await approveBoost(ctx, b, { amountConfirmed: n, note: reason }); await after('Boost validé, annonceur prévenu'); } }), 250); } }
    ] : [
      { label: 'Fermer' },
      ...(b.status === 'approved' ? [
        { label: 'Prolonger', onClick: () => { setTimeout(() => ask({ title: 'Prolonger le boost', label: 'Prolonger', number: { label: 'Jours à ajouter', min: 1, max: 30, value: 1 }, onConfirm: async ({ n }) => { await adminAction(ctx, b, 'extend', { days: n }); await after('Boost prolongé'); } }), 250); } },
        { label: 'Pause', onClick: () => { setTimeout(() => ask({ title: 'Mettre en pause', label: 'Mettre en pause', reason: 'optional', onConfirm: async ({ reason }) => { await adminAction(ctx, b, 'pause', { reason }); await after('Boost en pause'); } }), 250); } },
        { label: 'Arrêter', danger: true, onClick: () => { setTimeout(() => ask({ title: 'Arrêter le boost', label: 'Arrêter', danger: true, reason: true, onConfirm: async ({ reason }) => { await adminAction(ctx, b, 'stop', { reason }); await after('Boost arrêté'); } }), 250); } }
      ] : []),
      ...(b.status === 'paused' ? [{ label: 'Reprendre', primary: true, onClick: async () => { try { await adminAction(ctx, b, 'resume'); await after('Boost repris'); } catch (e) { toast(explainError(e, 'modifier ce boost')); } } }] : [])
    ]
  });
}

function paintKpis() {
  const el = document.getElementById('kpis'); if (!el) return;
  el.innerHTML = revenue ? `<div class="kpi-box"><small>Encaissé ce mois</small><b style="font-size:1.2rem">${fmtFc(revenue.month)}</b></div><div class="kpi-box"><small>Encaissé au total</small><b style="font-size:1.2rem">${fmtFc(revenue.total)}</b></div><div class="kpi-box"><small>Boosts payés</small><b>${fmtNum(revenue.count)}</b></div>` : '';
}

function shell() {
  main.innerHTML = `<div class="adm-title"><h1>Boosts</h1><a class="btn btn-ghost btn-sm" href="admin-boost-settings.html">${icon('settings2', 16)} Tarifs</a></div>
    <p class="muted">Vérifiez le paiement (référence Mobile Money), puis validez : le boost démarre et s'arrête tout seul à la fin de la durée.</p>
    <div class="kpi-grid" id="kpis" style="grid-template-columns:repeat(3,1fr)"></div>
    <div class="bx-tabs" role="tablist" style="margin:12px 0">${TABS.map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div>
    <div id="list" style="display:grid;gap:12px"></div>`;
  paintKpis(); load();
}

main.addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; main.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-selected', String(x === t))); load(); return; }
  const o = e.target.closest('[data-open]'); if (o) openBoost(o.dataset.open);
});

(async () => {
  ctx = await initAdmin({ minRank: 2, active: 'admin-boosts.html' });
  if (!ctx) return;
  try { await sweepBoosts(ctx); } catch (e) { /* ignoré */ }
  await loadRevenue(); shell();
})();
