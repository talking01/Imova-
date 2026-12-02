// Imova — deals.js : annonces vendues, louées ou acquises.
// L'auteur peut, à tout moment, marquer une annonce « Vendu », « Loué » ou « Déjà acquis » et choisir :
//   · de la GARDER visible, avec un badge bien visible partout où elle s'affiche ;
//   · ou de la RETIRER des listes (archivée : seul l'auteur la voit, avec son badge).
// La mention peut être retirée ou modifiée quand on veut. Les chiffres alimentent le tableau de bord.
import { firestore } from './firebase.js';
import { openModal } from './modal.js';
import { icon } from './icons.js';
import { toast, esc, explainError, guardAction } from './utils.js';

export const DEAL = {
  sold: { label: 'Vendu', hint: 'Le bien a été vendu' },
  rented: { label: 'Loué', hint: 'Le bien a été loué' },
  taken: { label: 'Déjà acquis', hint: 'Le bien est déjà acquis (autre cas)' }
};
export const dealLabel = (s) => (DEAL[s] ? DEAL[s].label : '');
export const dealRibbonHtml = (p) => (p && DEAL[p.dealState] ? `<span class="deal-ribbon ${esc(p.dealState)}">${icon('checkCircle', 14)} ${esc(DEAL[p.dealState].label)}</span>` : '');
export const dealTagsHtml = (p) => (p && DEAL[p.dealState] ? ` · <span class="deal-tag ${esc(p.dealState)}">${esc(DEAL[p.dealState].label)}</span>${p.dealHidden ? ' <span class="deal-tag archived">Archivée</span>' : ''}` : '');

async function env() {
  const fs = await firestore();
  if (!fs) throw new Error('Firebase non configuré');
  return fs;
}

export async function saveDeal(property, { state, hidden }) {
  const { m, db } = await env();
  await m.updateDoc(m.doc(db, 'properties', property.id), { dealState: state, dealAt: m.serverTimestamp(), dealHidden: !!hidden });
}
export async function clearDeal(property) {
  const { m, db } = await env();
  await m.updateDoc(m.doc(db, 'properties', property.id), { dealState: m.deleteField(), dealAt: m.deleteField(), dealHidden: m.deleteField() });
}

// Suggère « Loué » pour une annonce de location, « Vendu » sinon
const guess = (p) => ((p.tokens || []).some((t) => ['location', 'louer', 'loue', 'louez', 'bail', 'loyer', 'locatif'].includes(t)) ? 'rented' : 'sold');

// Fenêtre : état + garder visible ou retirer. onDone(changes) après l'enregistrement.
export function openDealModal(property, onDone = () => {}) {
  if (!guardAction('modifier votre annonce')) return;
  const cur = property.dealState || '';
  let state = cur || guess(property);
  let hidden = !!property.dealHidden;
  openModal({
    title: cur ? 'Annonce marquée comme conclue' : 'Marquer cette annonce comme conclue',
    html: `<p class="muted" style="margin-bottom:10px">Dites si le bien est vendu, loué ou acquis, et choisissez ce que devient l'annonce. Vous pourrez changer ou retirer cette mention à tout moment.</p>
      <div class="field"><label>Que s'est-il passé ?</label><div class="chips-wrap" id="dealState">${Object.entries(DEAL).map(([k, v]) => `<button type="button" class="pchip" data-s="${k}" aria-pressed="${k === state}" title="${esc(v.hint)}">${esc(v.label)}</button>`).join('')}</div></div>
      <div class="field" style="margin-top:12px"><label>Et l'annonce ?</label>
        <div class="plan-grid" role="radiogroup" id="dealVis" style="margin:0">
          <button type="button" class="plan-card" role="radio" aria-checked="${!hidden}" data-v="keep" style="padding:12px"><span class="plan-label">Garder visible</span><span class="plan-sub">Elle reste dans les listes avec le badge « ${esc(DEAL[state].label)} ».</span></button>
          <button type="button" class="plan-card" role="radio" aria-checked="${hidden}" data-v="hide" style="padding:12px"><span class="plan-label">Retirer des listes</span><span class="plan-sub">Archivée : seul vous la voyez, avec son badge.</span></button>
        </div></div>
      <p class="error" id="dealErr" hidden></p>`,
    actions: [
      { label: 'Annuler' },
      ...(cur ? [{ label: 'Retirer la mention', danger: true, onClick: async () => { try { await clearDeal(property); toast('Mention retirée : l\'annonce est de nouveau disponible'); onDone({ cleared: true }); } catch (e) { console.error(e); toast(explainError(e, 'modifier votre annonce')); return false; } } }] : []),
      { label: 'Enregistrer', primary: true, onClick: async (el) => {
        try { await saveDeal(property, { state, hidden }); toast(hidden ? 'Annonce marquée et retirée des listes' : 'Annonce marquée comme ' + DEAL[state].label.toLowerCase()); onDone({ state, hidden }); } catch (e) { console.error(e); const er = el.querySelector('#dealErr'); er.textContent = explainError(e, 'modifier votre annonce'); er.hidden = false; return false; }
      } }
    ],
    onOpen: (el) => {
      el.querySelector('#dealState').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (!b) return; state = b.dataset.s; el.querySelectorAll('#dealState [data-s]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); el.querySelector('[data-v=keep] .plan-sub').textContent = `Elle reste dans les listes avec le badge « ${DEAL[state].label} ».`; });
      el.querySelector('#dealVis').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; hidden = b.dataset.v === 'hide'; el.querySelectorAll('#dealVis [data-v]').forEach((x) => x.setAttribute('aria-checked', String(x === b))); });
    }
  });
}
