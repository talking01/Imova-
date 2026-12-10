// Imova — viewer.js : visionneuse plein écran (on touche une image, on défile les autres)
import { toast } from './utils.js';
import { icon } from './icons.js';
import { esc, overlayRoot } from './utils.js';

// Adapte une image Cloudinary à la largeur voulue (les autres adresses restent inchangées)
export function optimized(url, width = 800) {
  if (!url || !url.includes('res.cloudinary.com') || !url.includes('/upload/')) return url;
  return url.replace('/upload/', `/upload/f_auto,q_auto,w_${width},c_limit/`);
}

export function openViewer(media, start = 0) {
  const el = document.createElement('div');
  el.className = 'viewer';
  el.innerHTML = `
    <div class="viewer-track">
      ${media.map((m) => `<div class="viewer-item">${
        m.type === 'video'
          ? `<video src="${esc(m.url)}" controls playsinline></video>`
          : `<img src="${esc(optimized(m.url, 1600))}" alt="">`
      }</div>`).join('')}
    </div>
    <button class="icon-btn viewer-close" aria-label="Fermer">${icon('close')}</button>
    <button class="icon-btn viewer-save" aria-label="Enregistrer l'image sur l'appareil">${icon('download')}</button>
    <div class="viewer-count">${start + 1} / ${media.length}</div>`;
  const track = el.querySelector('.viewer-track');
  const count = el.querySelector('.viewer-count');
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  function close() {
    el.classList.remove('show');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => el.remove(), 200);
  }
  el.querySelector('.viewer-close').onclick = close;
  // Enregistrer l'image affichée sur le téléphone (téléchargement, ou feuille de partage sur iPhone)
  const saveBtn = el.querySelector('.viewer-save');
  saveBtn.onclick = async () => {
    const i = Math.round(track.scrollLeft / track.clientWidth) || 0;
    const m = media[Math.min(i, media.length - 1)];
    if (!m || m.type === 'video') { toast('Seules les images peuvent être enregistrées.'); return; }
    saveBtn.disabled = true;
    try {
      const res = await fetch(m.url, { mode: 'cors' });
      const blob = await res.blob();
      const ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace('+xml', '');
      const name = `imova-${Date.now()}.${ext}`;
      const file = new File([blob], name, { type: blob.type });
      if (/iPhone|iPad|iPod/.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); }
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Image enregistrée sur votre appareil'); }
    } catch (e) { if (e && e.name !== 'AbortError') toast("Enregistrement impossible. Ouvrez l'image dans le navigateur et maintenez le doigt dessus."); }
    saveBtn.disabled = false;
  };
  track.addEventListener('scroll', () => {
    const i = Math.round(track.scrollLeft / track.clientWidth);
    count.textContent = `${i + 1} / ${media.length}`;
  }, { passive: true });
  document.addEventListener('keydown', onKey);
  overlayRoot().appendChild(el);
  requestAnimationFrame(() => { el.classList.add('show'); track.scrollLeft = start * track.clientWidth; });
}
