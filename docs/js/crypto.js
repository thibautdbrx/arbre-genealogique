// Déchiffrement dans le navigateur. Rien n'est envoyé : le mot de passe reste sur l'appareil.
export const normalizePassword = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().trim().replace(/[\s\-_.,'’]+/g, '-');

export async function deriveKey(password, meta) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(normalizePassword(password)), 'PBKDF2', false, ['deriveKey']);
  const salt = Uint8Array.from(atob(meta.salt), c => c.charCodeAt(0));
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: meta.iter }, raw, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
}
export async function open(key, buf) {
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12));
}
export async function fetchOpen(key, url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('Chargement impossible (' + r.status + ')');
  return open(key, await r.arrayBuffer());
}

/* Clé (non exportable) mémorisée sur l'appareil */
const db = () => new Promise((ok, ko) => {
  const r = indexedDB.open('arbre', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('k');
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
});
async function tx(mode, fn) {
  try {
    const d = await db();
    return await new Promise((ok, ko) => {
      const r = fn(d.transaction('k', mode).objectStore('k'));
      r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
    });
  } catch { return undefined; }
}
export const saveKey = k => tx('readwrite', s => s.put(k, 'key'));
export const loadKey = () => tx('readonly', s => s.get('key'));
export const forgetKey = () => tx('readwrite', s => s.clear()); // le brouillon de suggestion part avec la clé
export const store = (k, v) => tx('readwrite', s => v === undefined ? s.delete(k) : s.put(v, k));
export const fetchStore = k => tx('readonly', s => s.get(k));
