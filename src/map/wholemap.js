/* PD-458: the sheets of edit mode: Whole map (new, roll a scene's map, samples, saved maps, picture, light and dark, lock difficulty) and the names of the ways in and out.
   Every change goes through `ctx.change` (one step in the undo history) or `ctx.swap` (another map, taken back whole). */
import * as bgm from './bg.js';
import { makeMap, decode, encode } from './grid.js';
import { SAMPLES, CATEGORIES, sampleMap } from './samples.js';
import { sceneMap } from './scenemap.js';
import { rollAll, moodPart } from './scenetables.js';
import { cleanDc, lockPart, lockStep, LOCK_STEP_KEY } from '../table/locks.js';
import { entryPart } from './entries.js';
import { host } from '../table/host.js';

const keep = { size: 10, sample: '', saved: '', askDelete: '', note: '' };
const blank = n => Object.assign(makeMap(n, n), { unrevealed: [], secret: [], label: '' });
/** A saved or rolled record as the DM's map: nothing hidden in it yet. */
const fromRecord = r => ({ ...decode(r.enc), unrevealed: r.unrevealed || [], secret: r.secret || [], label: r.name || r.label || '', bg: null, staged: {}, loot: [], hiddenRows: [], ...lockPart(r), ...entryPart(r), ...moodPart(r) });
export const blankMap = () => blank(10);

/** `ctx`: {$, t, m, redo, close(), say(text), change(fn), swap(next), dark(map, from): the map with only what is seen from there lit} */
export function wholeSheet(ctx) {
  const { $, m, redo, close, say, change, swap } = ctx, pd = host(), saved = pd && pd.savedMaps ? pd.savedMaps() : [];
  const done = (text) => { say(text); close(); };
  const size = $('select', { 'aria-label': 'New map size', onchange: () => { keep.size = +size.value; } }, ...[10, 15, 20, 30, 40].map(n => $('option', { value: n }, `${n}x${n}`))); size.value = String(keep.size);
  const sp = $('select', { 'aria-label': 'Sample map', onchange: () => { keep.sample = sp.value; redo(); } }, $('option', { value: '' }, 'Sample map…'), ...CATEGORIES.map(c => $('optgroup', { label: c }, ...SAMPLES.filter(x => x.category === c).map(x => $('option', { value: x.id }, x.name))))); sp.value = keep.sample;
  const smp = SAMPLES.find(x => x.id === keep.sample);
  const sm = $('select', { 'aria-label': 'Saved map', onchange: () => { keep.saved = sm.value; keep.askDelete = ''; redo(); } }, $('option', { value: '' }, saved.length ? 'Saved map…' : 'No saved maps'), ...saved.map(x => $('option', Object.assign({ value: x.id }, x.id === keep.saved ? { selected: '' } : {}), x.name)));
  const pick = $('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', 'aria-label': 'Map picture', style: 'display:none', onchange: async e => { const f = e.target.files[0]; if (!f) return;
    try { const r = await bgm.prepare(f); await bgm.saveBg(r.hash, r.url); keep.note = ''; change(() => { m.bg = { hash: r.hash, w: r.w, h: r.h }; }); ctx.pictured(r.hash); done('Picture added'); } catch { keep.note = 'That picture could not be used (2 MB limit).'; redo(); } } });
  const locked = m.cells.includes('L');
  const all = () => Array.from({ length: m.w * m.h }, (_, i) => (i % m.w) + ',' + Math.floor(i / m.w));
  return { title: 'Whole map', body: [
    $('h3', {}, 'New'), $('div', { class: 'row' }, size, $('button', { onclick: () => { swap(blank(+size.value)); done('New, empty map'); } }, 'New map'),
      $('button', { onclick: () => { const r = sceneMap(rollAll()), mm = fromRecord(r); swap(r.start ? ctx.dark(mm, r.start) : mm); done(`Rolled: ${r.name}`); } }, 'Roll a scene’s map')),
    $('h3', {}, 'Samples'), $('div', { class: 'row' }, sp, $('button', { 'aria-label': 'Use sample map', onclick: () => { if (!smp) return (keep.note = 'Pick a sample map from the list first.', redo()); keep.note = ''; swap(ctx.dark(sampleMap(smp), smp.start)); done(`${smp.name.replace(/ \(.*\)$/, '')}: dark but for the way in`); } }, 'Use sample')),
    smp ? $('p', { class: 'muted' }, smp.note) : null,
    $('h3', {}, 'Saved'), $('div', { class: 'row' }, sm,
      $('button', { onclick: () => { const r = saved.find(x => x.id === keep.saved); if (!r || !decode(r.enc)) return; swap(fromRecord(r)); done(`Loaded ${r.name}.`); } }, 'Load'),
      $('button', { onclick: () => { keep.saved = pd.saveMap(m.label || `Map ${saved.length + 1}`, { enc: encode(m), unrevealed: m.unrevealed, secret: m.secret, label: m.label, ...lockPart(m), ...entryPart(m), ...moodPart(m) }); done('Saved in your bag.'); } }, 'Save map'),
      keep.saved ? $('button', { onclick: () => { if (keep.askDelete !== keep.saved) { keep.askDelete = keep.saved; return redo(); } pd.deleteMap(keep.saved); keep.saved = keep.askDelete = ''; redo(); } }, keep.askDelete === keep.saved ? 'Delete for good?' : 'Delete') : null),
    $('h3', {}, 'Picture and light'), $('div', { class: 'row' }, pick, $('button', { onclick: () => pick.click() }, m.bg ? 'Change map picture' : 'Map picture'), m.bg ? $('button', { onclick: () => { change(() => { m.bg = null; }); done('Picture removed'); } }, 'Remove picture') : null,
      $('button', { onclick: () => { change(() => { m.unrevealed = []; m.losSeen = []; }); done('All light'); } }, 'All light'), $('button', { onclick: () => { change(() => { m.unrevealed = all(); }); done('All dark'); } }, 'All dark')),
    keep.note ? $('p', { class: 'warn' }, keep.note) : null,
    $('h3', {}, 'Lock difficulty'), locked ? null : $('p', { class: 'muted' }, 'No locked door on this map.'),
    ...(locked ? [$('div', { class: 'row' }, $('label', { class: 'muted' }, 'Lock DC (whole map) ', $('input', { type: 'number', inputmode: 'numeric', min: '1', max: '30', style: 'width:4.5em', 'aria-label': 'Lock DC', 'data-keep': 'lockdc', value: String(cleanDc(m.lockDc)), onchange: e => { const v = cleanDc(Number(e.target.value)); e.target.value = String(v); change(() => { m.lockDc = v; }); } })),
      $('label', { class: 'muted' }, 'Harder after a failed pick, by ', $('input', { type: 'number', inputmode: 'numeric', min: '0', max: '10', style: 'width:4.5em', 'aria-label': 'Lock DC rise after a failed pick', 'data-keep': 'lockstep', value: String(lockStep()), onchange: e => { try { localStorage.setItem(LOCK_STEP_KEY, e.target.value); } catch {} e.target.value = String(lockStep()); } }))),
      $('div', { class: 'row', 'data-locks': '' }, ...m.cells.flatMap((c, i) => { if (c !== 'L') return []; const at = (i % m.w) + ',' + Math.floor(i / m.w), own = (m.lockDcs || {})[at];   // each lock can have its own DC (owner, 2026-12-22); empty = the map's
        return [$('label', { class: 'muted' }, `Door ${at} DC `, $('input', { type: 'number', inputmode: 'numeric', min: '1', max: '30', style: 'width:4.5em', 'aria-label': `Lock DC of the door at ${at}`, 'data-keep': 'lock:' + at, placeholder: String(cleanDc(m.lockDc)), value: own ? String(own) : '', onchange: e => { setLock(ctx, at, e.target.value); e.target.value = String((m.lockDcs || {})[at] || ''); } }))]; }))] : []),
  ] };
}
/** One door's own lock DC; empty gives it the map's again. */
export function setLock({ m, change }, at, text) {
  const v = Number(text), { [at]: _old, ...rest } = m.lockDcs || {}; change(() => { m.lockDcs = text !== '' && Number.isInteger(v) && v >= 1 && v <= 30 ? { ...rest, [at]: v } : rest; });
}
/** The ways in and out by name, in order; the party starts at the first. */
export function waysSheet(ctx) {
  const { $, m, change } = ctx, list = m.entries || [];
  return { title: 'Ways in and out', body: list.length ? list.map((e, i) => $('div', { class: 'row' }, $('b', {}, String(i + 1)), $('input', { type: 'text', maxlength: '30', 'aria-label': `Name of way ${i + 1}`, 'data-keep': 'way:' + e.x + ',' + e.y, value: e.name, onchange: ev => change(() => { m.entries = list.map((q, j) => j === i ? { ...q, name: ev.target.value.trim().slice(0, 30) || `Way ${i + 1}` } : q); }) }),
    $('select', { 'aria-label': `Way ${i + 1} leads`, onchange: ev => { const v = ev.target.value; change(() => { m.entries = list.map((q, j) => { if (j !== i) return q; const { dir, ...rest } = q; return v ? { ...rest, dir: v } : rest; }); }); } },
      ...[['', 'Off the map'], ['up', 'Up'], ['down', 'Down']].map(([v, n]) => $('option', { value: v, ...((e.dir || '') === v ? { selected: '' } : {}) }, n))),
    $('button', { 'aria-label': `Remove way ${i + 1}`, onclick: () => change(() => { m.entries = list.filter((_, j) => j !== i); }) }, 'Remove'))) : [$('p', { class: 'muted' }, 'None yet. Tap a floor square to add one.')] };
}
