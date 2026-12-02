// Imova — local-store.js : stockage sur l'appareil (IndexedDB) pour l'usage hors ligne et l'ouverture instantanée.
//   kv      : conversations, messages récents, etc. (par compte) — la messagerie s'affiche tout de suite, même sans connexion
//   outbox  : photos, vocaux et documents écrits hors ligne, envoyés dès que la connexion revient
// Tout est effacé à la déconnexion (wipeAll). Aucune erreur ne doit jamais gêner l'application : chaque fonction échoue en silence.
const NAME = 'imova-local';
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve) => {
    try {
      const rq = indexedDB.open(NAME, 1);
      rq.onupgradeneeded = () => { const db = rq.result; db.createObjectStore('kv'); db.createObjectStore('outbox', { keyPath: 'id' }); };
      rq.onsuccess = () => resolve(rq.result);
      rq.onerror = () => resolve(null);
      rq.onblocked = () => resolve(null);
    } catch (e) { resolve(null); }
  });
  return dbp;
}
async function run(store, mode, fn) {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, mode);
      const out = fn(tx.objectStore(store));
      tx.oncomplete = () => resolve(out && 'result' in out ? out.result : out);
      tx.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    } catch (e) { resolve(null); }
  });
}

export const kvGet = (k) => run('kv', 'readonly', (s) => s.get(k));
export const kvSet = (k, v) => run('kv', 'readwrite', (s) => s.put(v, k));
export const kvDel = (k) => run('kv', 'readwrite', (s) => s.delete(k));
export const outboxAll = async () => (await run('outbox', 'readonly', (s) => s.getAll())) || [];
export const outboxPut = (e) => run('outbox', 'readwrite', (s) => s.put(e));
export const outboxDel = (id) => run('outbox', 'readwrite', (s) => s.delete(id));
export async function wipeAll() { await Promise.all([run('kv', 'readwrite', (s) => s.clear()), run('outbox', 'readwrite', (s) => s.clear())]); }

// Identifiant du compte actif lu sur l'appareil (sans attendre Firebase) : permet d'afficher la messagerie en quelques millisecondes
export function cachedUid() {
  try {
    const slot = localStorage.getItem('imova-active-slot');
    const list = JSON.parse(localStorage.getItem('imova-accounts') || '[]');
    const a = list.find((x) => x.slot === slot) || list[0];
    return (a && a.uid) || '';
  } catch (e) { return ''; }
}
