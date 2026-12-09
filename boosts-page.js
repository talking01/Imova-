// Imova — boosts-page.js : boosts.html — mes boosts (en cours, en attente, terminés) avec résultats et actions.
import { whenReady } from './auth.js';
import { loginUrl } from './guards.js';
import { listMyBoosts, pauseBoost, resumeBoost, cancelBoost, completeMyEnded } from './boosts.js';
import { loadPricing, stateOf, STATE_LABEL, STATE_KIND, daysLeft, progressOf, fmtNum, fmtDay, fmtShort, msOf, audienceSummary, targetLabel } from './boost-config.js';
import { isConfigured } from './firebase.js';
import { pageHeader, bindBack, emptyState, skeletonCard } from './components.js';
import { icon, hydrateIcons } from './icons.js';
import { esc, toast, explainError } from './utils.js';
import { openModal } from './modal.js';
import { optimized } from './viewer.js';

const main = document.getElementById('main');
document.getElementById('pageHeader').innerHTML = pageHeader('Mes boosts');
bindBack();
let me, list = [], tab = 'live';

const GROUPS = { live: ['running', 'scheduled', 'paused'], pending: ['pending'], done: ['ended', 'completed', 'rejected', 'cancelled'] };
const groupOf = (b) => Object.keys(GROUPS).find((g) => GROUPS[g].includes(stateOf(b)));

function item(b) {
  const st = stateOf(b);
  const done = GROUPS.done.includes(st);
  return `<article class="card bx-item" data-id="${esc(b.id)}">
    <div class="head"><span class="thumb" style="${b.image ? `background-image:url('${esc(optimized(b.image, 120))}')` : ''}">${b.image ? '' : icon(b.targetType === 'profile' ? 'user' : 'building', 22)}</span>
      <div class="ttl"><b>${esc(b.title)}</b><small>${targetLabel(b)} · ${st === 'pending' ? `demandé le ${fmtShort(b.createdAt)}` : `${fmtShort(b.startsAt)} → ${fmtShort(b.endsAt)}`}</small></div><span class="bpill ${STATE_KIND[st] || ''}">${esc(STATE_LABEL[st])}</span></div>
    ${st === 'running' || st === 'scheduled' || st === 'paused' ? `<div class="bx-bars" title="Avancement"><i style="width:${Math.round(progressOf(b) * 100)}%"></i></div>` : ''}
    ${st === 'rejected' && b.rejectReason ? `<div class="notice-box bad">${icon('info', 18)}<span><b>Motif du refus :</b> ${esc(b.rejectReason)}</span></div>` : ''}
    ${st === 'pending' ? `<div class="notice-box">${icon('hourglass', 18)}<span>L'équipe vérifie votre paiement. Vous serez prévenu dès la validation.</span></div>` : ''}
    <div class="mini"><div><b>${fmtNum(b.impTotal || 0)}</b><small>personnes touchées</small></div><div><b>${fmtNum(b.clickTotal || 0)}</b><small>clics</small></div><div><b>${done || st === 'pending' ? b.days : daysLeft(b)}</b><small>${done || st === 'pending' ? 'jours prévus' : 'jours restants'}</small></div></div>
    <div class="bx-actions"><a class="btn btn-ghost" href="boost-detail.html?id=${encodeURIComponent(b.id)}">${icon('chart', 16)} Résultats</a>
      ${st === 'running' ? `<button class="btn btn-ghost" data-act="pause">${icon('pause', 16)} Pause</button>` : ''}
      ${st === 'paused' ? `<button class="btn btn-primary" data-act="resume">${icon('play', 16)} Reprendre</button>` : ''}
      ${st === 'pending' ? `<button class="btn btn-ghost" data-act="cancel" style="color:var(--danger)">Annuler la demande</button>` : ''}
      ${done ? `<a class="btn btn-primary" href="boost.html?from=${encodeURIComponent(b.id)}">${icon('trending', 16)} Relancer</a>` : ''}</div>
  </article>`;
}

function render() {
  const counts = Object.fromEntries(Object.keys(GROUPS).map((g) => [g, list.filter((b) => groupOf(b) === g).length]));
  const shown = list.filter((b) => groupOf(b) === tab);
  const totalImp = list.reduce((s, b) => s + (b.impTotal || 0), 0), totalClk = list.reduce((s, b) => s + (b.clickTotal || 0), 0);
  main.innerHTML = `<div class="bx">
    <section class="bx-hero"><span class="ic">${icon('trending', 28)}</span><div><h1>Mes boosts</h1><p>${fmtNum(totalImp)} personnes touchées · ${fmtNum(totalClk)} clics au total</p></div><a class="btn btn-primary" href="boost.html" style="margin-left:auto">${icon('plus', 16)} Booster</a></section>
    <div class="bx-tabs" role="tablist">${[['live', 'En cours'], ['pending', 'En attente'], ['done', 'Terminés']].map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${tab === k}">${l}${counts[k] ? ` (${counts[k]})` : ''}</button>`).join('')}</div>
    <div class="bx-list">${shown.length ? shown.map(item).join('') : emptyState({ iconName: 'trending', title: tab === 'live' ? 'Aucun boost en cours' : tab === 'pending' ? 'Aucune demande en attente' : 'Aucun boost terminé', text: 'Boostez une annonce ou votre profil pour toucher plus de monde.', actionLabel: 'Créer un boost', actionHref: 'boost.html' })}</div>
  </div>`;
  hydrateIcons(main);
}

main.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-tab]');
  if (t) { tab = t.dataset.tab; render(); return; }
  const a = e.target.closest('[data-act]');
  if (!a) return;
  const b = list.find((x) => x.id === a.closest('[data-id]').dataset.id);
  if (!b) return;
  const run = async (fn, okMsg) => { a.disabled = true; try { await fn(b); toast(okMsg); list = await listMyBoosts(me.uid); render(); } catch (err) { console.error(err); toast(explainError(err, 'modifier ce boost')); a.disabled = false; } };
  if (a.dataset.act === 'pause') openModal({ title: 'Mettre en pause ?', html: '<p class="muted">La diffusion s\'arrête. Le temps passé en pause n\'est pas décompté : la fin du boost est repoussée d\'autant.</p>', actions: [{ label: 'Annuler' }, { label: 'Mettre en pause', primary: true, onClick: () => run(pauseBoost, 'Boost en pause') }] });
  if (a.dataset.act === 'resume') run(resumeBoost, 'Boost repris');
  if (a.dataset.act === 'cancel') openModal({ title: 'Annuler la demande ?', html: '<p class="muted">Votre demande ne sera pas examinée. Si vous avez déjà payé, contactez l\'assistance pour la suite.</p>', actions: [{ label: 'Garder' }, { label: 'Annuler la demande', danger: true, onClick: () => run(cancelBoost, 'Demande annulée') }] });
});

(async () => {
  if (!isConfigured) { main.innerHTML = emptyState({ iconName: 'trending', title: 'Firebase non configuré' }); hydrateIcons(); return; }
  main.innerHTML = skeletonCard() + skeletonCard();
  me = await whenReady();
  if (!me) { location.replace(loginUrl()); return; }
  try {
    list = await listMyBoosts(me.uid);
    if (await completeMyEnded(list)) list = await listMyBoosts(me.uid); // fin automatique des boosts dont la durée est écoulée
  } catch (e) { main.innerHTML = emptyState({ iconName: 'trending', title: 'Chargement impossible', text: explainError(e, 'consulter vos boosts') }); hydrateIcons(); return; }
  if (!list.some((b) => groupOf(b) === 'live') && list.some((b) => groupOf(b) === 'pending')) tab = 'pending';
  render();
})();
