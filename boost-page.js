// Imova — boost-page.js : boost.html — créer un boost (annonce ou profil) : cible, objectif, audience, durée, paiement.
import { whenReady } from './auth.js';
import { loginUrl } from './guards.js';
import { getUserDoc } from './users.js';
import { fetchByAuthor } from './properties.js';
import { loadPricing, computePrice, estimate, checkCoupon, fmtFc, fmtUsd, fmtNum, OBJECTIVES, INTEREST_OPTIONS, GENDER_LABEL } from './boost-config.js';
import { createBoost, listMyBoosts, getBoost, getPayment } from './boosts.js';
import { PREF_GROUPS } from './concepts.js';
import { isBadgeActive } from './badge-rules.js';
import { uploadImage, checkImageFile, cloudinaryReady } from './cloudinary.js';
import { readStatus } from './account-guard.js';
import { statusOf, setCurrent, blockedMessage } from './account-status.js';
import { isConfigured } from './firebase.js';
import { pageHeader, bindBack, emptyState, skeletonCard } from './components.js';
import { icon, hydrateIcons } from './icons.js';
import { esc, toast, explainError, param, offlineNotice } from './utils.js';
import { openModal } from './modal.js';
import { optimized } from './viewer.js';

const main = document.getElementById('main');
document.getElementById('pageHeader').innerHTML = pageHeader('Booster');
bindBack();

const PLACES = (PREF_GROUPS.find((g) => g.key === 'places') || { items: [] }).items;
const S = { targetType: 'property', targetId: '', objective: 'views', reach: 0, gender: 'all', ageMin: 18, ageMax: 65, interests: [], places: [], days: 7, startMode: 'approval', startDate: '', couponCode: '', couponPct: 0, method: '', phone: '', reference: '', proofUrl: '' };
let me, user, pricing, props = [], busy = false;

const thumbOf = (p) => { const m = (p.images && p.images[0]) || (p.media && p.media[0]) || null; return m ? m.url : ''; };
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const addDaysIso = (n) => { const d = new Date(Date.now() + n * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const targetProp = () => props.find((p) => p.id === S.targetId);
const targetTitle = () => (S.targetType === 'profile' ? (user.name || 'Mon profil') : (targetProp() || {}).title || '');
const targetImage = () => (S.targetType === 'profile' ? (user.photoUrl || '') : thumbOf(targetProp() || {}));
const price = () => computePrice(pricing, { reach: S.reach, days: S.days, gender: S.gender, ageMin: S.ageMin, ageMax: S.ageMax, interests: S.interests, targetType: S.targetType, couponPct: S.couponPct });
const startMs = () => (S.startMode === 'date' && S.startDate ? new Date(S.startDate + 'T08:00:00').getTime() : Date.now());
const endLabel = () => new Date(Math.max(startMs(), Date.now()) + S.days * 86400000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

const optHtml = (type, name, value, checked, ic, title, sub, disabled = false) => `
  <label class="opt"><input type="${type}" name="${name}" value="${esc(value)}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
    <span class="opt-box"><span class="opt-ic">${ic}</span><span class="opt-text"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="opt-check">${icon('check', 15)}</span></span></label>`;

function render() {
  const p = price();
  const est = estimate(p.reach, p.days);
  const objs = Object.entries(OBJECTIVES).filter(([, o]) => o.for.includes(S.targetType));
  if (!objs.find(([k]) => k === S.objective)) S.objective = objs[0][0];
  const ageMaxOpts = []; for (let a = 19; a <= 65; a++) ageMaxOpts.push(a);
  const ageMinOpts = []; for (let a = 18; a <= 64; a++) ageMinOpts.push(a);
  const minStart = todayIso(), maxStart = addDaysIso(pricing.maxScheduleAheadDays || 30);
  main.innerHTML = `
  <div class="bx">
    <section class="bx-hero"><span class="ic">${icon('trending', 28)}</span><div><h1>Boostez votre visibilité</h1><p>Montrez ${S.targetType === 'profile' ? 'votre profil' : 'votre annonce'} à plus de personnes, au bon public. Vous ne payez que la durée et l'audience choisies.</p></div></section>

    <section class="card bx-card"><h2><span class="bx-num">1</span> Que voulez-vous booster ?</h2>
      <div class="seg3" style="grid-template-columns:1fr 1fr" role="radiogroup" id="ttype">
        <label><input type="radio" name="ttype" value="property" ${S.targetType === 'property' ? 'checked' : ''}><span>Une annonce</span></label>
        <label><input type="radio" name="ttype" value="profile" ${S.targetType === 'profile' ? 'checked' : ''}><span>Mon profil</span></label>
      </div>
      ${S.targetType === 'property' ? (props.length ? `<div class="opt-grid" id="tprops">${props.map((x) => optHtml('radio', 'tprop', x.id, S.targetId === x.id, thumbOf(x) ? `<img src="${esc(optimized(thumbOf(x), 120))}" alt="">` : icon('building', 20), x.title, x.boostBlock || (x.dealState ? 'Déjà conclue : non boostable' : ''), !!x.boostBlock || !!x.dealState)).join('')}</div>`
        : emptyState({ iconName: 'building', title: 'Aucune annonce à booster', text: 'Publiez une annonce active pour pouvoir la booster.', actionLabel: 'Publier une annonce', actionHref: 'publish.html' }))
        : `<div class="opt-grid">${optHtml('radio', 'tprofile', 'me', true, user.photoUrl ? `<img src="${esc(optimized(user.photoUrl, 120))}" alt="">` : icon('user', 20), user.name || 'Mon profil', user.type === 'agence' ? 'Votre agence' : 'Votre profil public')}</div>`}
    </section>

    <section class="card bx-card"><h2><span class="bx-num">2</span> Quel est votre objectif ?</h2>
      <div class="opt-grid" id="tobj">${objs.map(([k, o]) => optHtml('radio', 'obj', k, S.objective === k, icon(o.icon, 20), o.label, o.hint)).join('')}</div>
    </section>

    <section class="card bx-card"><h2><span class="bx-num">3</span> Qui voulez-vous toucher ?</h2>
      <div><span class="bx-label">Personnes touchées par jour</span>
        <div class="tiers opt-grid" id="ttiers">${pricing.reachTiers.map((t) => `<label class="opt tier"><input type="radio" name="tier" value="${t.reach}" ${S.reach === t.reach ? 'checked' : ''}><span class="opt-box"><b>${fmtNum(t.reach)}</b><small>personnes / jour</small><span class="price">${fmtFc(t.perDay)} / jour</span></span></label>`).join('')}</div></div>
      <div><span class="bx-label">Sexe</span><div class="seg3" id="tgender" role="radiogroup">${Object.entries(GENDER_LABEL).map(([k, l]) => `<label><input type="radio" name="gender" value="${k}" ${S.gender === k ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div></div>
      <div><span class="bx-label">Tranche d'âge</span><div class="agebox"><select class="select" id="ageMin" aria-label="Âge minimum">${ageMinOpts.map((a) => `<option value="${a}" ${a === S.ageMin ? 'selected' : ''}>${a} ans</option>`).join('')}</select><span>à</span><select class="select" id="ageMax" aria-label="Âge maximum">${ageMaxOpts.map((a) => `<option value="${a}" ${a === S.ageMax ? 'selected' : ''}>${a === 65 ? '65 ans et +' : a + ' ans'}</option>`).join('')}</select></div></div>
      <div><span class="bx-label">Centres d'intérêt <small class="muted">(facultatif, ${INTEREST_OPTIONS.length} choix)</small></span><div class="chips" id="tint">${INTEREST_OPTIONS.map(([k, l]) => `<label class="chip"><input type="checkbox" value="${k}" ${S.interests.includes(k) ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div></div>
      <details ${S.places.length ? 'open' : ''}><summary class="bx-label" style="cursor:pointer">Zones qui intéressent les gens <small class="muted">(facultatif)</small></summary><div class="chips" id="tpl" style="margin-top:8px">${PLACES.map((l) => `<label class="chip"><input type="checkbox" value="${esc(l)}" ${S.places.includes(l) ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div></details>
      ${p.extraPct ? `<div class="notice-box">${icon('info', 18)}<span>Un ciblage plus précis ajoute <b>+${p.extraPct} %</b> au prix journalier.</span></div>` : ''}
      <div class="ad-preview"><p class="lbl">Aperçu de votre publicité</p><div class="ad-card"><div class="top"><span class="av">${user.photoUrl ? `<img src="${esc(optimized(user.photoUrl, 80))}" alt="">` : esc((user.name || '?').charAt(0).toUpperCase())}</span><div><b>${esc(user.name || 'Vous')}</b><div class="sponsored-bar" style="padding:0"><span class="tag">Sponsorisé</span></div></div></div>
        <div class="img" style="background-image:url('${esc(optimized(targetImage(), 600) || '')}')"></div><div class="bot"><b>${esc(targetTitle() || 'Votre annonce')}</b><small>${S.targetType === 'profile' ? 'Profil' : 'Annonce'} · Imova</small></div><div class="cta">${S.targetType === 'profile' ? 'Voir le profil' : 'Voir l\'annonce'}</div></div></div>
    </section>

    <section class="card bx-card"><h2><span class="bx-num">4</span> Pendant combien de temps ?</h2>
      <div class="stepper"><button type="button" id="dMinus" aria-label="Un jour de moins">−</button><div class="val"><b id="dVal">${S.days}</b><small>jour${S.days > 1 ? 's' : ''}</small></div><button type="button" id="dPlus" aria-label="Un jour de plus">+</button></div>
      <div class="chips" id="dQuick" style="justify-content:center">${[1, 3, 7, 14, 30].filter((d) => d >= pricing.minDays && d <= pricing.maxDays).map((d) => `<label class="chip"><input type="radio" name="dq" value="${d}" ${S.days === d ? 'checked' : ''}><span>${d} jour${d > 1 ? 's' : ''}</span></label>`).join('')}</div>
      ${(pricing.durationDiscounts || []).length ? `<p class="bx-sub" style="text-align:center">${pricing.durationDiscounts.map((d) => `${d.days} jours ou plus : −${d.percent} %`).join(' · ')}</p>` : ''}
      <div class="opt-grid">
        ${optHtml('radio', 'start', 'approval', S.startMode === 'approval', icon('clock', 20), 'Dès la validation', 'Le boost démarre dès que l\'équipe a validé votre paiement.')}
        ${optHtml('radio', 'start', 'date', S.startMode === 'date', icon('clipboard', 20), 'À une date précise', 'Programmez le début du boost.')}
      </div>
      ${S.startMode === 'date' ? `<div class="field"><label for="startDate">Date de début</label><input class="input" type="date" id="startDate" min="${minStart}" max="${maxStart}" value="${esc(S.startDate || minStart)}"></div>` : ''}
      <p class="bx-sub" style="text-align:center">Fin automatique : <b>${endLabel()}</b></p>
    </section>

    <section class="card bx-card"><h2><span class="bx-num">5</span> Résumé et paiement</h2>
      <div class="price-box">
        <div class="price-row"><span>${fmtNum(p.reach)} personnes / jour × ${p.days} jour${p.days > 1 ? 's' : ''}</span><span>${fmtFc(p.basePerDay * p.days)}</span></div>
        ${p.extraPct ? `<div class="price-row"><span>Ciblage précis (+${p.extraPct} %)</span><span>+${fmtFc(p.subtotal - p.basePerDay * p.days)}</span></div>` : ''}
        ${p.discountPct ? `<div class="price-row minus"><span>Remise durée (−${p.discountPct} %)</span><span>−${fmtFc(p.durationSaving)}</span></div>` : ''}
        ${p.couponPct ? `<div class="price-row minus"><span>Code promo ${esc(S.couponCode)} (−${p.couponPct} %)</span><span>−${fmtFc(Math.round((p.subtotal - p.durationSaving) * p.couponPct / 100))}</span></div>` : ''}
        <div class="price-total"><span>Total à payer</span><div><b>${fmtFc(p.total)}</b><small>${fmtUsd(p.total, pricing.fcPerUsd)}</small></div></div>
      </div>
      <div class="est"><div><b>${fmtNum(est.peopleMin)} – ${fmtNum(est.peopleMax)}</b><small>personnes touchées (estimation)</small></div><div><b>${fmtNum(est.clicksMin)} – ${fmtNum(est.clicksMax)}</b><small>clics estimés</small></div></div>
      <p class="bx-sub">Estimations indicatives : les résultats réels peuvent varier. Le prix est ferme.</p>
      ${(pricing.coupons || []).length || S.couponCode ? `<div class="field"><label for="coupon">Code promo (facultatif)</label><div style="display:flex;gap:8px"><input class="input" id="coupon" value="${esc(S.couponCode)}" placeholder="Ex. BIENVENUE" autocapitalize="characters"><button class="btn btn-ghost" type="button" id="couponBtn">Appliquer</button></div><p class="error" id="couponErr" hidden></p></div>` : ''}
      <div><span class="bx-label">Comment payer ?</span><p class="bx-sub" style="margin-top:0">${esc(pricing.paymentIntro)}</p>
        <div class="opt-grid" id="tpay">${pricing.paymentMethods.map((mth) => optHtml('radio', 'pm', mth.id, S.method === mth.id, icon('phone', 20), mth.label, mth.number ? `${mth.number}${mth.holder ? ' · ' + mth.holder : ''}` : 'Numéro communiqué par l\'assistance')).join('')}</div>
        ${S.method && (pricing.paymentMethods.find((x) => x.id === S.method) || {}).number ? `<div class="notice-box" style="margin-top:8px">${icon('info', 18)}<div class="pay-method">Envoyez <b>${fmtFc(p.total)}</b> au <span class="pay-num">${esc((pricing.paymentMethods.find((x) => x.id === S.method) || {}).number)} <button type="button" class="copy-btn" id="copyNum">Copier</button></span>${(pricing.paymentMethods.find((x) => x.id === S.method) || {}).holder ? `<small>au nom de ${esc((pricing.paymentMethods.find((x) => x.id === S.method) || {}).holder)}</small>` : ''}</div></div>` : ''}</div>
      <div class="field"><label for="payPhone">Numéro utilisé pour payer *</label><input class="input" id="payPhone" inputmode="tel" value="${esc(S.phone)}" placeholder="Ex. 0812345678"></div>
      <div class="field"><label for="payRef">Référence de la transaction *</label><input class="input" id="payRef" value="${esc(S.reference)}" placeholder="Ex. MP240612.1234.A56789" maxlength="60"></div>
      <div class="field"><label>Capture du paiement (facultatif, recommandé)</label>
        <div class="proof">${S.proofUrl ? `<img src="${esc(optimized(S.proofUrl, 160))}" alt="Preuve de paiement">` : ''}<label class="btn btn-ghost" style="cursor:pointer">${icon('camera', 18)} ${S.proofUrl ? 'Changer' : 'Ajouter une capture'}<input type="file" id="proofFile" accept="image/*" hidden></label></div></div>
      <div class="notice-box">${icon('shield', 18)}<span>Votre boost sera <b>examiné par l'équipe Imova</b> (contenu conforme, paiement reçu) avant d'être diffusé. Il s'arrête tout seul à la fin de la durée. Voir les <a href="legal-boost.html">conditions du boost</a>.</span></div>
      <p class="error" id="bxErr" role="alert" hidden></p>
    </section>
  </div>
  <div class="bx-bar"><div class="tot"><small>${p.days} jour${p.days > 1 ? 's' : ''} · ${fmtNum(p.reach)} pers. / jour</small><b>${fmtFc(p.total)}</b></div><button class="btn btn-primary" id="bxSend">${icon('send', 18)} Envoyer la demande</button></div>`;
  hydrateIcons(main);
}

function fail(text, focusSel) {
  const e = document.getElementById('bxErr');
  e.textContent = text; e.hidden = false;
  const f = focusSel && document.querySelector(focusSel); (f || e).scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function submit() {
  if (busy) return;
  if (!navigator.onLine) { offlineNotice('Pour envoyer une demande de boost, connectez-vous à Internet.'); return; }
  document.getElementById('bxErr').hidden = true;
  const p = price();
  if (S.targetType === 'property' && !S.targetId) return fail('Choisissez l\'annonce à booster.', '#tprops');
  if (!S.reach) return fail('Choisissez le nombre de personnes à toucher par jour.', '#ttiers');
  if (S.ageMin > S.ageMax) return fail('La tranche d\'âge est incorrecte : l\'âge minimum dépasse l\'âge maximum.', '#ageMin');
  if (S.startMode === 'date' && !S.startDate) return fail('Choisissez la date de début.', '#startDate');
  if (!S.method) return fail('Choisissez le moyen de paiement utilisé.', '#tpay');
  if (String(S.phone).replace(/\D/g, '').length < 9) return fail('Indiquez le numéro de téléphone utilisé pour le paiement.', '#payPhone');
  if (S.reference.trim().length < 4) return fail('Indiquez la référence de la transaction (reçue par SMS après le paiement).', '#payRef');
  const ok = await new Promise((resolve) => openModal({
    title: 'Envoyer la demande de boost ?',
    html: `<p class="muted">${esc(targetTitle())}<br>${fmtNum(p.reach)} personnes / jour · ${p.days} jour${p.days > 1 ? 's' : ''} · fin le ${endLabel()}</p><p style="font-size:1.3rem;margin:8px 0"><b>${fmtFc(p.total)}</b></p><p class="muted" style="font-size:.85rem">L'équipe vérifie votre paiement puis lance le boost. Vous êtes prévenu dans vos notifications.</p>`,
    actions: [{ label: 'Modifier', onClick: () => resolve(false) }, { label: 'Envoyer', primary: true, onClick: () => resolve(true) }]
  }));
  if (!ok) return;
  busy = true;
  const btn = document.getElementById('bxSend'); btn.disabled = true;
  try {
    const id = await createBoost({
      ownerType: user.type, targetType: S.targetType, targetId: S.targetType === 'profile' ? me.uid : S.targetId, title: targetTitle(), image: targetImage(), objective: S.objective,
      reach: p.reach, gender: S.gender, ageMin: S.ageMin, ageMax: S.ageMax, interests: S.interests, places: S.places, days: S.days,
      startsAt: new Date(startMs())
    }, { amount: p.total, currency: 'FC', perDay: p.perDay, subtotal: p.subtotal, discountPct: p.discountPct, extraPct: p.extraPct, couponCode: S.couponCode, couponPct: p.couponPct, method: S.method, phone: S.phone, reference: S.reference.trim(), proofUrl: S.proofUrl });
    location.href = `boost-detail.html?id=${encodeURIComponent(id)}&new=1`;
  } catch (e) {
    console.error(e); busy = false; btn.disabled = false;
    fail(e && e.code === 'permission-denied' ? 'Demande refusée : publiez la dernière version de firestore.rules (étape 12), puis réessayez.' : explainError(e, 'envoyer une demande de boost'));
  }
}

main.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.name === 'ttype') { S.targetType = t.value; S.targetId = ''; render(); return; }
  if (t.name === 'tprop') { S.targetId = t.value; render(); return; }
  if (t.name === 'obj') { S.objective = t.value; return; }
  if (t.name === 'tier') { S.reach = Number(t.value); render(); return; }
  if (t.name === 'gender') { S.gender = t.value; render(); return; }
  if (t.id === 'ageMin') { S.ageMin = Number(t.value); if (S.ageMax < S.ageMin) S.ageMax = Math.min(65, S.ageMin + 1); render(); return; }
  if (t.id === 'ageMax') { S.ageMax = Number(t.value); if (S.ageMin > S.ageMax) S.ageMin = Math.max(18, S.ageMax - 1); render(); return; }
  if (t.closest('#tint')) { const set = new Set(S.interests); t.checked ? set.add(t.value) : set.delete(t.value); S.interests = [...set].slice(0, 6); render(); return; }
  if (t.closest('#tpl')) { const set = new Set(S.places); t.checked ? set.add(t.value) : set.delete(t.value); S.places = [...set].slice(0, 8); render(); return; }
  if (t.name === 'dq') { S.days = Number(t.value); render(); return; }
  if (t.name === 'start') { S.startMode = t.value; if (t.value === 'date' && !S.startDate) S.startDate = todayIso(); render(); return; }
  if (t.id === 'startDate') { S.startDate = t.value; render(); return; }
  if (t.name === 'pm') { S.method = t.value; render(); return; }
  if (t.id === 'proofFile' && t.files[0]) {
    const f = t.files[0]; const er = checkImageFile(f);
    if (er) { toast(er); return; }
    if (!cloudinaryReady) { toast('Envoi de fichiers non configuré.'); return; }
    try { toast('Envoi de la capture…'); const r = await uploadImage(f, { maxSide: 1200 }); S.proofUrl = r.url; render(); } catch (x) { toast('Envoi impossible. Réessayez.'); }
  }
});
main.addEventListener('input', (e) => { if (e.target.id === 'payPhone') S.phone = e.target.value; if (e.target.id === 'payRef') S.reference = e.target.value; });
main.addEventListener('click', async (e) => {
  if (e.target.closest('#dMinus')) { S.days = Math.max(pricing.minDays, S.days - 1); render(); return; }
  if (e.target.closest('#dPlus')) { S.days = Math.min(pricing.maxDays, S.days + 1); render(); return; }
  if (e.target.closest('#bxSend')) { submit(); return; }
  if (e.target.closest('#copyNum')) { const n = (pricing.paymentMethods.find((x) => x.id === S.method) || {}).number || ''; try { await navigator.clipboard.writeText(n); toast('Numéro copié'); } catch (x) { toast(n); } return; }
  if (e.target.closest('#couponBtn')) {
    const r = checkCoupon(pricing, document.getElementById('coupon').value);
    const er = document.getElementById('couponErr');
    if (r.ok) { S.couponCode = r.code; S.couponPct = r.percent; toast(`Code appliqué : −${r.percent} %`); render(); } else { S.couponCode = ''; S.couponPct = 0; er.textContent = r.reason || 'Saisissez un code.'; er.hidden = false; }
  }
});

(async () => {
  if (!isConfigured) { main.innerHTML = emptyState({ iconName: 'trending', title: 'Firebase non configuré' }); hydrateIcons(); return; }
  main.innerHTML = skeletonCard() + skeletonCard();
  me = await whenReady();
  if (!me) { location.replace(loginUrl()); return; }
  pricing = await loadPricing();
  const stNow = statusOf(await readStatus(me.uid)); setCurrent(stNow);
  const blocked = blockedMessage('booster une annonce ou un profil');
  if (blocked) { main.innerHTML = emptyState({ iconName: 'lock', title: 'Boost impossible', text: blocked, actionLabel: 'Voir les détails', actionHref: 'examination.html' }); hydrateIcons(); return; }
  if (!pricing.enabled) { main.innerHTML = emptyState({ iconName: 'lock', title: 'Boosts momentanément indisponibles', text: 'Revenez bientôt.' }); hydrateIcons(); return; }
  user = (await getUserDoc(me.uid)) || {};
  if (pricing.requireVerified && !isBadgeActive(user)) { main.innerHTML = emptyState({ iconName: 'badge', title: 'Compte vérifié requis', text: 'Pour booster, votre compte doit d\'abord être vérifié.', actionLabel: 'Demander le badge', actionHref: 'badge.html' }); hydrateIcons(); return; }
  const [mine, page] = await Promise.all([listMyBoosts(me.uid).catch(() => []), fetchByAuthor(me.uid, { size: 60 }).catch(() => ({ items: [] }))]);
  const live = mine.filter((b) => ['pending', 'approved', 'paused'].includes(b.status));
  if (live.length >= pricing.maxActivePerUser) { main.innerHTML = emptyState({ iconName: 'trending', title: 'Limite atteinte', text: `Vous avez déjà ${live.length} boost${live.length > 1 ? 's' : ''} en cours ou en attente (maximum ${pricing.maxActivePerUser}).`, actionLabel: 'Voir mes boosts', actionHref: 'boosts.html' }); hydrateIcons(); return; }
  props = (page.items || []).filter((p) => p.status === 'active');
  props.forEach((p) => { if (live.some((b) => b.targetType === 'property' && b.targetId === p.id && ['pending', 'approved'].includes(b.status))) p.boostBlock = 'Déjà boostée ou en attente'; });
  // préremplissage : ?type=property&id=… ou ?type=profile ; ?from=… relance un ancien boost avec les mêmes réglages
  S.reach = (pricing.reachTiers.find((t) => t.reach === 1000) || pricing.reachTiers[Math.floor(pricing.reachTiers.length / 2)]).reach;
  S.days = Math.min(pricing.maxDays, Math.max(pricing.minDays, 7));
  const from = param('from');
  if (from) { const old = await getBoost(from).catch(() => null); if (old && old.ownerId === me.uid) Object.assign(S, { targetType: old.targetType, targetId: old.targetType === 'property' ? old.targetId : '', objective: old.objective, reach: old.reach, gender: old.gender, ageMin: old.ageMin, ageMax: old.ageMax, interests: old.interests || [], places: old.places || [], days: old.days }); }
  if (param('type') === 'profile') S.targetType = 'profile';
  if (param('type') === 'property' && param('id')) { S.targetType = 'property'; const p = props.find((x) => x.id === param('id')); if (p && !p.boostBlock && !p.dealState) S.targetId = p.id; }
  if (S.targetType === 'property' && S.targetId && !props.find((x) => x.id === S.targetId && !x.boostBlock)) S.targetId = '';
  render();
})();
