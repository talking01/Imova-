// Imova — article-rich.js : éditeur de texte enrichi pour les articles du magazine + nettoyage strict du HTML.
// Balises autorisées : titres, paragraphes (alignement), listes, citation, gras, italique, souligné, liens http(s). Aucun script, aucun attribut dangereux.
import { icon } from './icons.js';
import { openModal } from './modal.js';

export const ARTICLE_MAX = 20000; // caractères de texte
const INLINE = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u' };
const BLOCK = { H1: 'h2', H2: 'h2', H3: 'h3', H4: 'h3', BLOCKQUOTE: 'blockquote', UL: 'ul', OL: 'ol', LI: 'li' };
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'NOSCRIPT', 'TEMPLATE', 'LINK', 'META', 'SVG', 'FORM', 'INPUT', 'BUTTON']);
const alignOf = (el) => {
  const own = (el.getAttribute('class') || '').match(/^al-(left|center|right)$/); if (own) return own[1];
  const v = ((el.style && el.style.textAlign) || el.getAttribute('align') || '').toLowerCase(); return ['left', 'center', 'right'].includes(v) ? v : '';
};

export function sanitizeArticle(html) {
  const doc = new DOMParser().parseFromString('<body>' + String(html || '') + '</body>', 'text/html');
  const out = document.createElement('div');
  (function walk(node, target) {
    node.childNodes.forEach((n) => {
      if (n.nodeType === 3) { target.appendChild(document.createTextNode(n.nodeValue)); return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName;
      if (DROP.has(tag)) return;
      if (INLINE[tag]) { const el = document.createElement(INLINE[tag]); walk(n, el); target.appendChild(el); }
      else if (tag === 'BR') target.appendChild(document.createElement('br'));
      else if (BLOCK[tag]) { const el = document.createElement(BLOCK[tag]); walk(n, el); target.appendChild(el); }
      else if (tag === 'P' || tag === 'DIV') { const el = document.createElement('p'); const al = alignOf(n); if (al) el.className = 'al-' + al; walk(n, el); target.appendChild(el); }
      else if (tag === 'A') {
        const href = (n.getAttribute('href') || '').trim();
        if (/^https?:\/\//i.test(href) && href.length < 400) { const el = document.createElement('a'); el.setAttribute('href', href); el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer nofollow'); walk(n, el); target.appendChild(el); }
        else walk(n, target);
      } else walk(n, target);
    });
  })(doc.body, out);
  return out.innerHTML;
}
export const articleTextLength = (html) => { const t = document.createElement('div'); t.innerHTML = sanitizeArticle(html); return (t.textContent || '').length; };
export const plainText = (html) => { const t = document.createElement('div'); t.innerHTML = sanitizeArticle(html); return (t.textContent || '').replace(/\s+/g, ' ').trim(); };

const TOOLS = [
  ['bold', 'Gras', 'B', () => document.execCommand('bold')], ['italic', 'Italique', 'I', () => document.execCommand('italic')], ['underline', 'Souligné', 'U', () => document.execCommand('underline')],
  ['h2', 'Titre', 'H2', () => document.execCommand('formatBlock', false, 'h2')], ['h3', 'Sous-titre', 'H3', () => document.execCommand('formatBlock', false, 'h3')],
  ['p', 'Paragraphe', '¶', () => document.execCommand('formatBlock', false, 'p')],
  ['ul', 'Liste à puces', '•', () => document.execCommand('insertUnorderedList')], ['ol', 'Liste numérotée', '1.', () => document.execCommand('insertOrderedList')],
  ['quote', 'Citation', '“', () => document.execCommand('formatBlock', false, 'blockquote')],
  ['left', 'Aligner à gauche', '⇤', () => document.execCommand('justifyLeft')], ['center', 'Centrer', '↔', () => document.execCommand('justifyCenter')],
  ['link', 'Lien', '🔗', null], ['clear', 'Effacer la mise en forme', 'Tx', () => document.execCommand('removeFormat')]
];

// Monte l'éditeur dans `host`. Retourne { getHtml, setHtml, length }
export function mountArticleEditor(host, { html = '', onChange = () => {}, placeholder = 'Écrivez votre article…' } = {}) {
  host.innerHTML = `<div class="ae-bar" role="toolbar" aria-label="Mise en forme">${TOOLS.map(([k, l, t]) => `<button type="button" class="ae-btn" data-k="${k}" title="${l}" aria-label="${l}">${k === 'link' ? icon('link', 16) : `<span>${t}</span>`}</button>`).join('')}</div>
    <div class="ae-area" contenteditable="true" role="textbox" aria-multiline="true" data-ph="${placeholder}"></div>
    <div class="ae-count" id="aeCount"></div>`;
  const area = host.querySelector('.ae-area'); const count = host.querySelector('#aeCount');
  area.innerHTML = sanitizeArticle(html);
  const update = () => { const n = articleTextLength(area.innerHTML); count.textContent = `${n.toLocaleString('fr-FR')} / ${ARTICLE_MAX.toLocaleString('fr-FR')} caractères`; count.classList.toggle('over', n > ARTICLE_MAX); onChange(); };
  area.addEventListener('input', update);
  area.addEventListener('paste', (e) => { e.preventDefault(); const t = (e.clipboardData || window.clipboardData).getData('text/plain'); document.execCommand('insertText', false, t); }); // collage : texte brut seulement
  host.querySelector('.ae-bar').addEventListener('mousedown', (e) => e.preventDefault()); // garde la sélection
  host.querySelector('.ae-bar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    area.focus();
    if (b.dataset.k === 'link') {
      const sel = window.getSelection(); const saved = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
      openModal({ title: 'Ajouter un lien', html: '<div class="field"><label for="aeUrl">Adresse du lien (https://…)</label><input class="input" id="aeUrl" inputmode="url" placeholder="https://"></div><p class="error" id="aeErr" hidden></p>', actions: [{ label: 'Annuler' }, { label: 'Ajouter', primary: true, onClick: (el) => {
        const url = el.querySelector('#aeUrl').value.trim(); const err = el.querySelector('#aeErr');
        if (!/^https?:\/\/[^\s]+\.[^\s]+/i.test(url)) { err.textContent = "Saisissez une adresse commençant par https://"; err.hidden = false; return false; }
        area.focus(); if (saved) { sel.removeAllRanges(); sel.addRange(saved); } document.execCommand('createLink', false, url); update();
      } }] });
    } else { const t = TOOLS.find((x) => x[0] === b.dataset.k); t[3](); update(); }
  });
  update();
  return { getHtml: () => sanitizeArticle(area.innerHTML), setHtml: (h) => { area.innerHTML = sanitizeArticle(h); update(); }, length: () => articleTextLength(area.innerHTML), focus: () => area.focus() };
}
