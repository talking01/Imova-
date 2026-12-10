// Imova — cropper.js : recadrage d'une image avant son envoi (photo de profil, couverture, annonce, discussion).
// cropImage(file, options) → Promise<File | null> (null = annulé). Glisser pour déplacer, pincer ou curseur pour zoomer, pivoter, choisir le format.
const el = (h) => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstChild; };

async function load(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { /* repli */ }
  return new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = URL.createObjectURL(file); });
}

export async function cropImage(file, opts = {}) {
  const { aspects = [['1:1', 1]], title = 'Recadrer', circle = false, maxOut = 1600, quality = 0.9, skipLabel = '', counter = '' } = opts;
  let img;
  try { img = await load(file); } catch (e) { return file; }
  return new Promise((resolve) => {
    const ov = el(`<div class="crop-ov" role="dialog" aria-modal="true" aria-label="${title}">
      <div class="crop-top"><button class="crop-btn" data-x="cancel">Annuler</button><div class="crop-title">${title}${counter ? `<small>${counter}</small>` : ''}</div><button class="crop-btn primary" data-x="ok">Valider</button></div>
      <div class="crop-stage" id="cStage"><canvas id="cCv"></canvas></div>
      <div class="crop-bar">
        <div class="crop-aspects" id="cAsp">${aspects.length > 1 ? aspects.map(([l], i) => `<button data-a="${i}" aria-pressed="${i === 0}">${l}</button>`).join('') : ''}</div>
        <div class="crop-zoomrow"><button class="crop-ic" data-x="rot" aria-label="Pivoter"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.7-6"/><path d="M20 4v5h-5"/></svg></button><input type="range" id="cZoom" min="0" max="100" value="0" aria-label="Zoom"><button class="crop-ic" data-x="reset" aria-label="Réinitialiser"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 0 1 14-5.3M20 4v5h-5M20 12a8 8 0 0 1-14 5.3M4 20v-5h5"/></svg></button></div>
        ${skipLabel ? `<button class="crop-skip" data-x="skip">${skipLabel}</button>` : ''}
      </div></div>`);
    document.body.appendChild(ov);
    document.body.classList.add('crop-open');
    const stage = ov.querySelector('#cStage'), cv = ov.querySelector('#cCv'), ctx = cv.getContext('2d'), zoom = ov.querySelector('#cZoom');
    let rot = 0, ai = 0, src, SW, SH, W, H, fr, s, minS, cx, cy;
    const makeSrc = () => {
      const odd = rot % 2 === 1; const iw = img.width, ih = img.height;
      src = document.createElement('canvas'); src.width = odd ? ih : iw; src.height = odd ? iw : ih;
      const c = src.getContext('2d'); c.translate(src.width / 2, src.height / 2); c.rotate((rot * Math.PI) / 2); c.drawImage(img, -iw / 2, -ih / 2);
      SW = src.width; SH = src.height;
    };
    const layout = () => {
      const r = stage.getBoundingClientRect(); const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const a = aspects[ai][1] || SW / SH; const mw = W - 28, mh = H - 28;
      let w, h; if (mw / mh > a) { h = mh; w = h * a; } else { w = mw; h = w / a; }
      fr = { x: (W - w) / 2, y: (H - h) / 2, w, h };
      minS = Math.max(fr.w / SW, fr.h / SH);
    };
    const clamp = () => { s = Math.max(minS, Math.min(minS * 5, s)); cx = Math.max(fr.w / 2 / s, Math.min(SW - fr.w / 2 / s, cx)); cy = Math.max(fr.h / 2 / s, Math.min(SH - fr.h / 2 / s, cy)); };
    const reset = () => { layout(); s = minS; cx = SW / 2; cy = SH / 2; clamp(); zoom.value = 0; draw(); };
    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      const ix = fr.x + fr.w / 2 - cx * s, iy = fr.y + fr.h / 2 - cy * s;
      ctx.drawImage(src, ix, iy, SW * s, SH * s);
      ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.62)'; ctx.beginPath(); ctx.rect(0, 0, W, H);
      if (circle) ctx.ellipse(fr.x + fr.w / 2, fr.y + fr.h / 2, fr.w / 2, fr.h / 2, 0, 0, Math.PI * 2); else ctx.rect(fr.x, fr.y, fr.w, fr.h);
      ctx.fill('evenodd'); ctx.restore();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); if (circle) ctx.ellipse(fr.x + fr.w / 2, fr.y + fr.h / 2, fr.w / 2, fr.h / 2, 0, 0, Math.PI * 2); else ctx.rect(fr.x, fr.y, fr.w, fr.h); ctx.stroke();
      if (!circle) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 1; i < 3; i++) { ctx.moveTo(fr.x + (fr.w * i) / 3, fr.y); ctx.lineTo(fr.x + (fr.w * i) / 3, fr.y + fr.h); ctx.moveTo(fr.x, fr.y + (fr.h * i) / 3); ctx.lineTo(fr.x + fr.w, fr.y + (fr.h * i) / 3); } ctx.stroke(); }
      zoom.value = Math.round(((s - minS) / (minS * 4)) * 100);
    };
    // gestes : un doigt déplace, deux doigts zooment
    const ptrs = new Map(); let lastDist = 0;
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); lastDist = 0; });
    cv.addEventListener('pointermove', (e) => {
      if (!ptrs.has(e.pointerId)) return;
      const p = ptrs.get(e.pointerId); const dx = e.clientX - p.x, dy = e.clientY - p.y; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) { cx -= dx / s; cy -= dy / s; }
      else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (lastDist) s *= d / lastDist; lastDist = d; }
      clamp(); draw();
    });
    const up = (e) => { ptrs.delete(e.pointerId); lastDist = 0; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); s *= Math.exp(-e.deltaY * 0.0015); clamp(); draw(); }, { passive: false });
    zoom.addEventListener('input', () => { s = minS + (Number(zoom.value) / 100) * minS * 4; clamp(); draw(); });
    const onResize = () => { const keep = { cx, cy }; layout(); clamp(); draw(); };
    window.addEventListener('resize', onResize);
    const finish = (v) => { window.removeEventListener('resize', onResize); ov.remove(); document.body.classList.remove('crop-open'); if (img.close) img.close(); resolve(v); };
    ov.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-a]');
      if (a) { ai = Number(a.dataset.a); ov.querySelectorAll('[data-a]').forEach((b) => b.setAttribute('aria-pressed', String(b === a))); reset(); return; }
      const x = e.target.closest('[data-x]'); if (!x) return;
      if (x.dataset.x === 'cancel') finish(null);
      else if (x.dataset.x === 'skip') finish(file);
      else if (x.dataset.x === 'rot') { rot = (rot + 1) % 4; makeSrc(); reset(); }
      else if (x.dataset.x === 'reset') reset();
      else if (x.dataset.x === 'ok') {
        const sw = fr.w / s, sh = fr.h / s, sx = cx - sw / 2, sy = cy - sh / 2;
        const k = Math.min(1, maxOut / Math.max(sw, sh));
        const out = document.createElement('canvas'); out.width = Math.max(1, Math.round(sw * k)); out.height = Math.max(1, Math.round(sh * k));
        out.getContext('2d').drawImage(src, sx, sy, sw, sh, 0, 0, out.width, out.height);
        out.toBlob((b) => finish(b ? new File([b], (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }) : file), 'image/jpeg', quality);
      }
    });
    makeSrc(); requestAnimationFrame(reset);
  });
}

// Recadre une liste de photos l'une après l'autre ; retourne les fichiers à envoyer (les photos annulées sont ignorées)
export async function cropMany(files, opts = {}) {
  const out = [];
  for (let i = 0; i < files.length; i++) {
    const r = await cropImage(files[i], { ...opts, counter: files.length > 1 ? `Photo ${i + 1} sur ${files.length}` : '' });
    if (r) out.push(r);
  }
  return out;
}
