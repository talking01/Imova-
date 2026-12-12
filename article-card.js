// Imova — article-card.js : carte d'un article (liste du magazine, recommandations, accueil, profil).
import { categoryLabel } from './articles.js';
import { esc, timeAgo } from './utils.js';
import { optimized } from './viewer.js';

export const articleCard = (a, au, cats, small = false) => `<a class="card mg-card${small ? ' small' : ''}" href="article.html?slug=${encodeURIComponent(a.id)}">
  <div class="cover" style="${a.coverUrl ? `background-image:url('${esc(optimized(a.coverUrl, small ? 300 : 700))}')` : ''}"><span class="cat">${esc(categoryLabel(cats, a.category))}</span></div>
  <div class="body"><h3>${esc(a.title)}</h3>${small ? '' : `<p>${esc(a.summary || '')}</p>`}<div class="mg-meta"><span>${esc((au && au.name) || 'Imova')}</span><span>·</span><span>${esc(timeAgo(a.createdAt))}</span><span>·</span><span>${a.readMin || 1} min</span></div></div></a>`;
