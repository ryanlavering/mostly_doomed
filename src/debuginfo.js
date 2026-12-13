// Debug info blob (docs/design/replay-and-audit.md, step 1): a snapshot of the whole bag plus where the user is in the UI, optionally with names replaced.
// Pure: no DOM, no storage. main.js gathers the snapshot and the UI position and passes them in.
export const FMT = 'pd-replay/1';
export const Z_PREFIX = 'pd1z:';
export const SIZE_LIMIT = 60000;   // plain JSON up to here; gzip + base64 above (a GitHub issue body holds 65 536 characters)

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The user-typed names in a bag, in the order they get tokens: [from, token]. Monster names from the SRD pack are not personal and stay. */
export function nameTable(bag) {
  const rows = []; const seen = new Set(); const add = (from, token) => { const f = typeof from === 'string' ? from.trim() : ''; if (f.length < 2 || seen.has(f.toLowerCase())) return; seen.add(f.toLowerCase()); rows.push([f, token]); };
  add(bag.name, 'Bag');
  (bag.characters || []).forEach((c, i) => add(c && c.name, `Character ${i + 1}`));
  (bag.sets || []).forEach((s, i) => add(s && s.name, `Set ${i + 1}`));
  (bag.designs || []).forEach((d, i) => add(d && d.name, `Design ${i + 1}`));
  add(bag.roller, 'Roller');
  const pl = bag.hold && Array.isArray(bag.hold.players) ? bag.hold.players : [];
  pl.forEach((p, i) => add(typeof p === 'string' ? p : p && p.name, `Player ${i + 1}`));
  return rows;
}

/** Replace every name in every string of the bag (whole word, any case). Returns a copy and the table [[from, token], ...]; the table is for the user's screen only, never put it in a blob. */
export function anonymize(bag, tableIn) {
  const table = tableIn || nameTable(bag);
  if (!table.length) return { bag: structuredClone(bag), table };
  const parts = [...table].sort((a, b) => b[0].length - a[0].length).map(([f]) => esc(f));
  const re = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${parts.join('|')})(?![\\p{L}\\p{N}_])`, 'giu');
  const map = new Map(table.map(([f, t]) => [f.toLowerCase(), t]));
  const swap = s => s.replace(re, m => map.get(m.toLowerCase()) || m);
  const walk = v => Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'id' || k === 'format' ? x : walk(x)])) : typeof v === 'string' ? swap(v) : v;
  return { bag: walk(bag), table };
}

/** Wall-clock times (ts, at) become offsets from `created`, so the blob carries no dates. */
export function relativeTimes(v, created) {
  const walk = x => Array.isArray(x) ? x.map(walk) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, (k === 'ts' || k === 'at') && typeof y === 'number' && y > 1e12 ? y - created : walk(y)])) : x;
  return walk(v);
}

/** The reverse of relativeTimes for loading: small or negative ts/at values get `created` added back, so the log shows real clock times again. */
export function absoluteTimes(v, created) {
  const walk = x => Array.isArray(x) ? x.map(walk) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, (k === 'ts' || k === 'at') && typeof y === 'number' && y < 1e12 ? y + created : walk(y)])) : x;
  return walk(v);
}

/** ctx: { bag, ui, seed, viewport, build:{app,engine,sha}, anon, created? }. Returns { blob, table }. */
export function buildBlob(ctx) {
  const created = ctx.created || Date.now(); let bag = ctx.bag, table = [], cps = (ctx.checkpoints || []).map(c => ({ ...c, snapshot: { ...c.snapshot } }));
  if (ctx.anon) {   // one name table for the snapshot and every checkpoint, so a name gets the same token everywhere
    const uniq = (a, b) => [...a, ...b.filter(x => x && !a.some(y => y && y.id === x.id))], all = [bag, ...cps.map(c => c.snapshot.bag)];
    const merged = { ...bag, characters: all.reduce((a, b) => uniq(a, b.characters || []), []), sets: all.reduce((a, b) => uniq(a, b.sets || []), []), designs: all.reduce((a, b) => uniq(a, b.designs || []), []) };
    const t0 = nameTable(merged); const a = anonymize(bag, t0); bag = a.bag; table = a.table; cps.forEach(c => { c.snapshot.bag = anonymize(c.snapshot.bag, t0).bag; });
  }
  bag = relativeTimes(bag, created); cps.forEach(c => { c.snapshot.bag = relativeTimes(c.snapshot.bag, created); });
  const blob = { fmt: FMT, build: ctx.build, created, seed: ctx.seed ?? null, viewport: ctx.viewport, anon: !!ctx.anon, snapshot: { bag, ui: ctx.ui } };
  if (Array.isArray(ctx.steps) && ctx.steps.length) blob.steps = ctx.steps;
  if (cps.length) blob.checkpoints = cps;
  return { blob, table };
}

const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

/** Plain JSON up to SIZE_LIMIT characters, else `pd1z:` + base64 of the gzipped JSON. */
export async function encodeBlob(blob) {
  const json = JSON.stringify(blob);
  if (json.length <= SIZE_LIMIT || typeof CompressionStream === 'undefined') return { text: json, compressed: false, bytes: json.length };
  const text = Z_PREFIX + b64(await pipe(new TextEncoder().encode(json), new CompressionStream('gzip')));
  return { text, compressed: true, bytes: text.length, rawBytes: json.length };
}

/** The reverse of encodeBlob, with the format check: a different major version is refused. */
export async function decodeBlob(text) {
  let t = String(text || '').trim().replace(/^﻿/, ''); if (!t) throw new Error('Nothing to load');
  if (t.startsWith(Z_PREFIX)) t = new TextDecoder().decode(await pipe(unb64(t.slice(Z_PREFIX.length)), new DecompressionStream('gzip')));
  let blob; try { blob = JSON.parse(t); } catch { throw new Error('This is not debug info (it is not JSON)'); }
  const m = /^pd-replay\/(\d+)$/.exec(blob && blob.fmt || ''); if (!m) throw new Error('This is not Pretty Dice debug info');
  if (+m[1] !== +FMT.split('/')[1]) throw new Error(`This debug info is format ${blob.fmt}; this build reads ${FMT}`);
  return blob;
}
