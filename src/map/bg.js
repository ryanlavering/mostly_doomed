/* v5.2e map background image. The image never enters the op log: g/map carries only {hash,w,h}; the bytes (a data URL) travel by private
   whisper from the DM in chunks, are verified against the hash, and are cached per device in IndexedDB (docs/design/v5.2-map.md section 6). */
export const CAP = 2 * 1024 * 1024;   // data-URL characters
export const CHUNK = 24000;
const MAX_SIDE = 1600;
export const ready = new Set();       // hashes whose bytes are on this device (tests and the pane read this)
const mem = new Map();                // hash -> data URL, in-memory fallback and hot cache
const asm = new Map();                // hash -> {n, parts[], got}
const asked = new Map();              // hash -> last request time

const dbName = () => (typeof window !== 'undefined' && window.__pdBgDb) || 'pd-table-bg';
const idb = () => new Promise((res, rej) => { try { const r = indexedDB.open(dbName(), 1); r.onupgradeneeded = () => r.result.createObjectStore('bg'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } });

/** Hash of the data URL: SHA-256 (first 32 hex) where available, else FNV-1a doubled. */
export async function hashOf(s) {
  try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join(''); }
  catch { let a = 0x811c9dc5, b = 0x01000193; for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619) >>> 0; b = Math.imul(b + s.charCodeAt(i), 2246822519) >>> 0; } return (a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0')).repeat(2); }
}
export const validHash = h => typeof h === 'string' && /^[0-9a-f]{32}$/.test(h);
export const isImageUrl = s => typeof s === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length <= CAP;

export async function saveBg(hash, url) {
  mem.set(hash, url); ready.add(hash);
  try { const db = await idb(); await new Promise((res, rej) => { const tx = db.transaction('bg', 'readwrite'); tx.objectStore('bg').put(url, hash); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); db.close(); } catch {}
}
export async function loadBg(hash) {
  if (mem.has(hash)) return mem.get(hash);
  try { const db = await idb(), url = await new Promise((res, rej) => { const r = db.transaction('bg').objectStore('bg').get(hash); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); db.close(); if (isImageUrl(url)) { mem.set(hash, url); ready.add(hash); return url; } } catch {}
  return null;
}
export const forget = hash => { mem.delete(hash); ready.delete(hash); asm.delete(hash); asked.delete(hash); };

export const chunks = (s, n = CHUNK) => { const out = []; for (let i = 0; i < s.length; i += n) out.push(s.slice(i, i + n)); return out; };

/** Take one chunk; returns the whole data URL once every piece is in and the hash matches, else null. */
export async function take({ hash, i, n, data }) {
  if (!validHash(hash) || !Number.isInteger(i) || !Number.isInteger(n) || n < 1 || n > Math.ceil(CAP / CHUNK) + 1 || i < 0 || i >= n || typeof data !== 'string' || data.length > CHUNK) return null;
  let a = asm.get(hash); if (!a || a.n !== n) asm.set(hash, a = { n, parts: new Array(n), got: 0 });
  if (a.parts[i] === undefined) { a.parts[i] = data; a.got++; }
  if (a.got < n) return null;
  asm.delete(hash); const url = a.parts.join('');
  if (!isImageUrl(url) || await hashOf(url) !== hash) return null;   // corrupt or forged: drop it
  await saveBg(hash, url); return url;
}

/** Player side: ask the DM for the bytes (at most every 4 s per hash). */
export function request(table, dm, hash) {
  if (!validHash(hash) || ready.has(hash) || !dm) return;
  const now = Date.now(); if (now - (asked.get(hash) || 0) < 4000) return; asked.set(hash, now);
  table.whisper(dm, { t: 'bgreq', hash });
}
/** DM side: answer a request from the cached bytes. */
export async function serve(table, to, hash) {
  const url = await loadBg(hash); if (!url) return;
  const parts = chunks(url); parts.forEach((data, i) => table.whisper(to, { t: 'bg', hash, i, n: parts.length, data }));
}

/** Pick a file, shrink to MAX_SIDE, JPEG until under the cap. Resolves {url, hash, w, h}. */
export async function prepare(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(bmp, 0, 0, w, h);
  let url = ''; for (const q of [0.85, 0.7, 0.55, 0.4, 0.3]) { url = cv.toDataURL('image/jpeg', q); if (url.length <= CAP) break; }
  if (url.length > CAP) throw new Error('image too large');
  return { url, hash: await hashOf(url), w, h };
}
