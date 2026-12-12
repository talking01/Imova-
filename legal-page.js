// Imova — legal-page.js : pages des politiques (centre juridique + une page par document), lisibles sans compte.
import { LEGAL } from './legal-content.js';
import { SUPPORT_UID } from './app-config.js';
import { pageHeader, bindBack } from './components.js';
import { icon, hydrateIcons } from './icons.js';
import { esc } from './utils.js';

const main = document.getElementById('main');
const which = document.body.dataset.doc;
const byId = Object.fromEntries(LEGAL.docs.map((d) => [d.id, d]));
const GROUPS = [['essentiel', 'Les essentiels'], ['fonctionnalites', 'Les fonctionnalités'], ['confiance', 'Sécurité et confiance'], ['aide', 'Aide et informations']];
const card = (d) => `<a class="card lg-card" href="${d.file}"><span class="ic">${icon(d.icon, 22)}</span><span><b>${esc(d.title)}</b><small>${esc(d.short)}</small></span><span class="go">${icon('chevronRight', 18)}</span></a>`;

function support() {
  const ok = SUPPORT_UID && !String(SUPPORT_UID).startsWith('VOTRE');
  return ok ? `<a class="btn btn-primary btn-block" href="chat.html?with=${encodeURIComponent(SUPPORT_UID)}">${icon('message', 18)} Écrire au support Imova</a>` : '';
}

function hub() {
  // anciens liens : policy.html#conditions, #confidentialite
  const h = location.hash.replace('#', '');
  if (byId[h]) { location.replace(byId[h].file); return; }
  document.getElementById('pageHeader').innerHTML = pageHeader('Centre juridique');
  bindBack();
  main.innerHTML = `
    <section class="lg-hero"><span class="ic">${icon('shield', 28)}</span><div><h1>Politiques, conditions et règles</h1><p>Tout ce qu'il faut savoir sur vos données, vos droits et le fonctionnement d'Imova. Mis à jour le ${esc(LEGAL.date)}.</p></div></section>
    ${GROUPS.map(([g, label]) => `<h2 class="lg-group">${label}</h2><div class="lg-cards">${LEGAL.docs.filter((d) => d.group === g).map(card).join('')}</div>`).join('')}
    <div class="lg-note">${icon('info', 18)}<span>Une question sur vos données ou sur une règle ? L'équipe vous répond dans la messagerie de l'application.</span></div>
    ${support()}`;
  hydrateIcons(main);
}

function docPage(d) {
  document.getElementById('pageHeader').innerHTML = pageHeader(d.title);
  bindBack();
  let n = 0, s = 0, listOpen = '';
  const out = [];
  const toc = [];
  const close = () => { if (listOpen) { out.push(`</${listOpen}>`); listOpen = ''; } };
  d.blocks.forEach((b) => {
    if (b.k === 'li' || b.k === 'ol') { const tag = b.k === 'li' ? 'ul' : 'ol'; if (listOpen !== tag) { close(); out.push(`<${tag}>`); listOpen = tag; } out.push(`<li>${esc(b.t)}</li>`); return; }
    close();
    if (b.k === 'h2') { n++; s = 0; toc.push([n, b.t]); out.push(`<h2 id="s${n}"><span class="n">${n}</span>${esc(b.t)}</h2>`); }
    else if (b.k === 'h3') { s++; out.push(`<h3>${n}.${s} ${esc(b.t)}</h3>`); }
    else out.push(`<p>${esc(b.t)}</p>`);
  });
  close();
  const others = LEGAL.docs.filter((x) => x.id !== d.id);
  main.innerHTML = `
    <div class="lg-progress"><i id="lgBar"></i></div>
    <section class="lg-hero"><span class="ic">${icon(d.icon, 28)}</span><div><h1>${esc(d.title)}</h1><p>${esc(d.meta.length ? d.meta[d.meta.length - 1] : 'Dernière mise à jour : ' + LEGAL.date)}</p></div></section>
    <nav class="card lg-toc" aria-label="Sommaire"><h2>Sommaire</h2><ol>${toc.map(([i, t]) => `<li><a href="#s${i}">${esc(t)}</a></li>`).join('')}</ol></nav>
    <article class="card lg-doc">${out.join('\n')}</article>
    ${support()}
    <h2 class="lg-group">Voir aussi</h2><div class="lg-cards">${others.slice(0, 4).map(card).join('')}<a class="btn btn-ghost btn-block" href="policy.html">Tous les documents</a></div>
    <button class="lg-top" id="lgTop" aria-label="Retour en haut">${icon('chevronUp', 20)}</button>`;
  hydrateIcons(main);
  const bar = document.getElementById('lgBar'), top = document.getElementById('lgTop');
  const onScroll = () => { const h = document.documentElement.scrollHeight - innerHeight; bar.style.width = (h > 0 ? Math.min(100, (scrollY / h) * 100) : 0) + '%'; top.classList.toggle('show', scrollY > 700); };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  top.addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));
  document.title = `${d.title} — Imova`;
}

if (which === 'hub') addEventListener('hashchange', () => { const h = location.hash.replace('#', ''); if (byId[h]) location.replace(byId[h].file); });
if (which === 'hub') hub(); else if (byId[which]) docPage(byId[which]); else { main.innerHTML = '<p>Document introuvable.</p>'; }
