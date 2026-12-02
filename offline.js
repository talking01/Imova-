// Imova — offline.js : indicateur hors ligne, enregistrement du service worker, effacement des données locales à la déconnexion.
import { registerSW } from './notify.js';
import { wipeAll } from './local-store.js';

let bar = null;
function show(text, kind) {
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'offlineBar'; bar.setAttribute('role', 'status'); bar.setAttribute('aria-live', 'polite');
    bar.style.cssText = 'position:fixed;left:50%;bottom:calc(76px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:95;padding:8px 16px;border-radius:999px;font:600 .82rem/1.3 system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.35);max-width:92vw;text-align:center;transition:opacity .25s';
    document.body.appendChild(bar);
  }
  bar.textContent = text;
  bar.style.opacity = '1';
  bar.style.background = kind === 'ok' ? '#1e9e6a' : '#3a4558';
  bar.style.color = '#fff';
}
function hide() { if (bar) { bar.style.opacity = '0'; } }

function update() {
  if (!navigator.onLine) show('Hors ligne · les contenus déjà consultés restent disponibles', 'off');
  else if (bar && bar.style.opacity === '1' && bar.textContent.startsWith('Hors ligne')) { show('Connexion rétablie', 'ok'); setTimeout(hide, 2200); }
}
window.addEventListener('offline', update);
window.addEventListener('online', update);
if (document.body) update(); else document.addEventListener('DOMContentLoaded', update);

// Service worker : installé sur toutes les pages
registerSW().catch(() => {});

// À la déconnexion : on efface ce qui est gardé sur l'appareil (messages, médias, fichiers)
export async function wipeLocalData() {
  try { await wipeAll(); } catch (e) { /* ignoré */ }
  try { await caches.delete('imova-media'); } catch (e) { /* ignoré */ }
  try { const reg = await navigator.serviceWorker.getRegistration(); if (reg && reg.active) reg.active.postMessage({ type: 'wipe' }); } catch (e) { /* ignoré */ }
}
