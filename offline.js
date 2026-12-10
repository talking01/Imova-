// Imova — offline.js : indicateur hors ligne, enregistrement du service worker, effacement des données locales à la déconnexion.
import { registerSW } from './notify.js';
import { wipeAll } from './local-store.js';
import { offlineNotice } from './utils.js';

// Plus de barre permanente : le rappel « hors ligne » n'apparaît que lorsqu'une action nécessite la connexion (voir guardAction / offlineNotice)
// et un court « Connexion rétablie » au retour du réseau.
let wasOffline = !navigator.onLine;
window.addEventListener('offline', () => { wasOffline = true; });
window.addEventListener('online', () => { if (wasOffline) { wasOffline = false; offlineNotice('Vos messages en attente sont envoyés.', 'Connexion rétablie', 'ok'); } });

// Service worker : installé sur toutes les pages
registerSW().catch(() => {});

// À la déconnexion : on efface ce qui est gardé sur l'appareil (messages, médias, fichiers)
export async function wipeLocalData() {
  try { await wipeAll(); } catch (e) { /* ignoré */ }
  try { await caches.delete('imova-media'); } catch (e) { /* ignoré */ }
  try { const reg = await navigator.serviceWorker.getRegistration(); if (reg && reg.active) reg.active.postMessage({ type: 'wipe' }); } catch (e) { /* ignoré */ }
}
