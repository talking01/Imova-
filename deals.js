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

// Fenêtre : « Le bien a été… » (vendu / loué / acquis) puis « Que devient l'annonce ? » (garder visible / retirer des listes).
// Les choix sont de vrais boutons radio (cochés visiblement) ; la réponse choisie devient le badge affiché sur l'annonce.
export function openDealModal(property, onDone = () => {}) {
  if (!guardAction('modifier votre annonce')) return;
  const cur = property.dealState || '';
  const start = cur || guess(property);
  const hiddenStart = !!property.dealHidden;
  const opt = (name, value, title, hint, checked, ic) => `
    <label class="deal-opt"><input type="radio" name="${name}" value="${value}" ${checked ? 'checked' : ''}>
      <span class="deal-opt-box"><span class="deal-opt-ic">${icon(ic, 22)}</span><span class="deal-opt-text"><b>${esc(title)}</b><small>${esc(hint)}</small></span><span class="deal-opt-check">${icon('check', 16)}</span></span></label>`;
  openModal({
    title: cur ? 'Annonce conclue' : 'Marquer comme conclue',
    html: `<div class="deal-group" id="dealStateBox"><div class="deal-q">Le bien a été… <small class="muted" style="font-weight:500">(ce choix devient le badge de l'annonce)</small></div>
        ${opt('dealState', 'sold', 'Vendu', 'Le bien a trouvé un acheteur', start === 'sold', 'tag')}
        ${opt('dealState', 'rented', 'Loué', 'Le bien a trouvé un locataire', start === 'rented', 'key')}
        ${opt('dealState', 'taken', 'Déjà acquis', 'Le bien n\'est plus disponible (autre cas)', start === 'taken', 'checkCircle')}
      </div>
      <div class="deal-group" id="dealVisBox"><div class="deal-q">Que devient l'annonce ?</div>
        ${opt('dealVis', 'keep', 'Garder visible', 'Elle reste dans les listes avec le badge', !hiddenStart, 'eyeOpen')}
        ${opt('dealVis', 'hide', 'Retirer des listes', 'Archivée : seul vous la voyez, avec son badge', hiddenStart, 'eyeOff')}
      </div>
      <div class="deal-preview">Aperçu du badge : <span class="deal-tag ${start}" id="dealPrev">${esc(DEAL[start].label)}</span></div>
      <p class="error" id="dealErr" hidden></p>`,
    actions: [
      { label: 'Annuler' },
      ...(cur ? [{ label: 'Retirer la mention', danger: true, onClick: async () => { try { await clearDeal(property); toast("Mention retirée : l'annonce est de nouveau disponible"); onDone({ cleared: true }); } catch (e) { console.error(e); toast(explainError(e, 'modifier votre annonce')); return false; } } }] : []),
      { label: 'Enregistrer', primary: true, onClick: async (el) => {
        const state = (el.querySelector('input[name=dealState]:checked') || {}).value || start;
        const hidden = ((el.querySelector('input[name=dealVis]:checked') || {}).value || 'keep') === 'hide';
        try {
          await saveDeal(property, { state, hidden });
          toast(hidden ? `Annonce marquée « ${DEAL[state].label} » et retirée des listes` : `Annonce marquée « ${DEAL[state].label} »`);
          onDone({ state, hidden });
        } catch (e) {
          console.error(e);
          const er = el.querySelector('#dealErr');
          er.textContent = e && e.code === 'permission-denied' ? "Enregistrement refusé : publiez la dernière version de firestore.rules (étape 11), puis réessayez." : explainError(e, 'modifier votre annonce');
          er.hidden = false;
          return false;
        }
      } }
    ],
    onOpen: (el) => {
      el.addEventListener('change', (ev) => {
        if (ev.target.name !== 'dealState') return;
        const p = el.querySelector('#dealPrev');
        p.className = `deal-tag ${ev.target.value}`;
        p.textContent = DEAL[ev.target.value].label;
      });
    }
  });
}
