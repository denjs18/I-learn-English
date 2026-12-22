// Sauvegarde : IndexedDB sur le téléphone, et copie privée en ligne quand l'app est ouverte dans Claude.
import { newProfile } from './engine.js';
let dbp; const mem = new Map();
const idb = () => dbp ||= new Promise((ok, no) => { const r = indexedDB.open('aisance', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, f) => { const d = await idb(); return new Promise((ok, no) => { const t = d.transaction('kv', mode), q = f(t.objectStore('kv')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); };
const get = async k => { try { return await tx('readonly', s => s.get(k)); } catch { try { return JSON.parse(localStorage.getItem('aisance:' + k)) ?? mem.get(k); } catch { return mem.get(k); } } };
const set = async (k, v) => { try { await tx('readwrite', s => s.put(v, k)); } catch { mem.set(k, v); try { localStorage.setItem('aisance:' + k, JSON.stringify(v)); } catch { } } };

const M = 6e4, r2 = x => Math.round(x * 100) / 100;
export const pack = P => ({ ...P, cards: Object.fromEntries(Object.entries(P.cards).map(([k, c]) => [k, [r2(c.s), r2(c.d), Math.round(c.l / M), Math.round(c.u / M), c.n, c.x, ...(c.k ? [1] : [])]])) });
export const unpack = J => { const b = newProfile(J.name || 'Moi'); return { ...b, ...J, lv: { ...b.lv, ...J.lv }, strand: { ...b.strand, ...J.strand }, focus: { ...b.focus, ...J.focus }, cards: Object.fromEntries(Object.entries(J.cards || {}).map(([k, c]) => [k, Array.isArray(c) ? { s: c[0], d: c[1], l: c[2] * M, u: c[3] * M, n: c[4], x: c[5], ...(c[6] ? { k: 1 } : {}) } : c])) }; };

export const store = { P: null, list: [], cloud: null };
export async function open() {
  store.list = (await get('list')) || []; const cur = await get('current');
  const J = cur && await get('p:' + cur); if (J) store.P = unpack(J);
  try { navigator.storage?.persist?.(); } catch { }
  return store.P;
}
let timer, busy = Promise.resolve();
export function save(now = false) {
  if (!store.P) return busy; clearTimeout(timer);
  const run = () => busy = busy.then(async () => {
    const P = store.P; if (!P) return; P.saved = Date.now(); const J = pack(P);
    const i = store.list.findIndex(x => x.id === P.id), it = { id: P.id, name: P.name }; if (i < 0) store.list.push(it); else store.list[i] = it;
    await set('p:' + P.id, J); await set('list', store.list); await set('current', P.id); cloudSave(J);
  }).catch(() => { });
  if (now) return run(); timer = setTimeout(run, 600); return busy;
}
export async function use(id) { await save(true); const J = await get('p:' + id); if (J) { store.P = unpack(J); await set('current', id); } return store.P; }
export async function remove(id) { store.list = store.list.filter(x => x.id !== id); await set('list', store.list); await set('p:' + id, null); if (store.P?.id === id) { store.P = null; await set('current', null); } }
export const exportText = () => JSON.stringify({ aisance: 1, profile: pack(store.P) });
export async function importText(t) { const o = JSON.parse(t); if (!o?.profile?.cards || !o.profile.lv) throw new Error('Ce n\'est pas une sauvegarde Aisance.'); store.P = unpack(o.profile); await save(true); return store.P; }

// ---- Copie en ligne (uniquement dans la version ouverte dans Claude) ----
let cloudT, cloudBusy = false;
export async function connectCloud(onNewer) {
  try {
    const c = window.claude; if (!c?.use) return; const [db, user] = await Promise.all([c.use('db'), c.use('user')]); if (!db || !user) return;
    const id = await user.id(); if (!id) return; const col = db.collection('data/users/' + id); const snap = await col.get();
    if (snap.metadata?.fromCache) return; store.cloud = col;
    const all = snap.docs.map(d => d.data()).filter(d => d?.j).map(d => JSON.parse(d.j));
    for (const J of all) { if (!store.list.some(x => x.id === J.id)) { store.list.push({ id: J.id, name: J.name }); await set('p:' + J.id, J); await set('list', store.list); } }
    const newest = all.sort((a, b) => (b.saved || 0) - (a.saved || 0))[0];
    if (newest && (!store.P || (newest.id === store.P.id && (newest.saved || 0) > (store.P.saved || 0) + 2000))) { store.P = unpack(newest); await set('p:' + newest.id, newest); await set('current', newest.id); onNewer?.(); }
    else if (store.P) cloudSave(pack(store.P));
  } catch { /* hors ligne ou refusé : la copie locale suffit */ }
}
function cloudSave(J) {
  if (!store.cloud) return; clearTimeout(cloudT);
  cloudT = setTimeout(async () => { if (cloudBusy) return cloudSave(J); cloudBusy = true; try { await store.cloud.doc(J.id).set({ j: JSON.stringify(J), saved: J.saved }); } catch { } cloudBusy = false; }, 4000);
}
