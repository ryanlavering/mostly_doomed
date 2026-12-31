/* PD-458: the sheets of edit mode: Whole map (new, roll a scene's map, samples, saved maps, picture, light and dark, lock difficulty) and the names of the ways in and out.
   Every change goes through `ctx.change` (one step in the undo history) or `ctx.swap` (another map, taken back whole). */
import * as bgm from './bg.js';
import { makeMap, decode, encode } from './grid.js';
import { SAMPLES, CATEGORIES, sampleMap } from './samples.js';
import { sceneMap } from './scenemap.js';
import { rollAll, moodPart, entryFor } from './scenetables.js';
import { cleanDc, lockPart, lockStep, LOCK_STEP_KEY } from '../table/locks.js';
import { levelOfDc } from '../table/keys.js';
import { entryPart } from './entries.js';
import { featPart, featuresFor } from './features.js';
import { anyPrize } from './treasure.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { toughNow } from '../table/tough.js';
import { isGone } from '../table/dead.js';
import { host } from '../table/host.js';

const keep = { size: 10, sample: '', saved: '', askDelete: '', note: '' };
const blank = n => Object.assign(makeMap(n, n), { unrevealed: [], secret: [], label: '' });
/** A saved or rolled record as the DM's map: nothing hidden in it yet. */
const fromRecord = r => ({ ...decode(r.enc), ...featPart(r, decode(r.enc)), unrevealed: r.unrevealed || [], secret: r.secret || [], label: r.name || r.label || '', bg: null, staged: {}, loot: [], hiddenRows: [], ...lockPart(r), ...entryPart(r), ...moodPart(r) });
/** The party's levels and the danger set on the scene card: what a prize goes by. */
const rich = t => { const l = Object.values(t.view().game.cards || {}).filter(c => !c.away && !isGone(t.view().game, 'c:' + c.card.cid)).map(c => Number(c.card.level) || 1); return { coin: rulesetOfTable(t.view().game).reward.COIN, levels: l.length ? l : [1], tough: toughNow() }; };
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
      $('button', { onclick: () => { const rolls = rollAll(), r = sceneMap(rolls), mm = fromRecord(r); mm.feats = featuresFor({ map: mm, place: entryFor('place', rolls).id, ...rich(ctx.t) }); swap(r.start ? ctx.dark(mm, r.start) : mm); done(`Rolled: ${r.name}`); } }, 'Roll a scene’s map')),
    $('h3', {}, 'Samples'), $('div', { class: 'row' }, sp, $('button', { 'aria-label': 'Use sample map', onclick: () => { if (!smp) return (keep.note = 'Pick a sample map from the list first.', redo()); keep.note = ''; swap(ctx.dark(sampleMap(smp), smp.start)); done(`${smp.name.replace(/ \(.*\)$/, '')}: dark but for the way in`); } }, 'Use sample')),
    smp ? $('p', { class: 'muted' }, smp.note) : null,
    $('h3', {}, 'Saved'), $('div', { class: 'row' }, sm,
      $('button', { onclick: () => { const r = saved.find(x => x.id === keep.saved); if (!r || !decode(r.enc)) return; swap(fromRecord(r)); done(`Loaded ${r.name}.`); } }, 'Load'),
      $('button', { onclick: () => { keep.saved = pd.saveMap(m.label || `Map ${saved.length + 1}`, { enc: encode(m), unrevealed: m.unrevealed, secret: m.secret, label: m.label, ...lockPart(m), ...entryPart(m), ...featPart({ feats: (m.feats || []).map(({ out: _o, by: _b, told: _t, ...f }) => f) }, m), ...moodPart(m) }); done('Saved in your bag.'); } }, 'Save map'),
      keep.saved ? $('button', { onclick: () => { if (keep.askDelete !== keep.saved) { keep.askDelete = keep.saved; return redo(); } pd.deleteMap(keep.saved); keep.saved = keep.askDelete = ''; redo(); } }, keep.askDelete === keep.saved ? 'Delete for good?' : 'Delete') : null),
    $('h3', {}, 'Picture and light'), $('div', { class: 'row' }, pick, $('button', { onclick: () => pick.click() }, m.bg ? 'Change map picture' : 'Map picture'), m.bg ? $('button', { onclick: () => { change(() => { m.bg = null; }); done('Picture removed'); } }, 'Remove picture') : null,
      $('button', { onclick: () => { change(() => { m.unrevealed = []; m.losSeen = []; }); done('All light'); } }, 'All light'), $('button', { onclick: () => { change(() => { m.unrevealed = all(); }); done('All dark'); } }, 'All dark')),
    keep.note ? $('p', { class: 'warn' }, keep.note) : null,
    $('h3', {}, 'Lock difficulty'), locked ? null : $('p', { class: 'muted' }, 'No locked door on this map.'),
    ...(locked ? [$('div', { class: 'row' }, $('label', { class: 'muted' }, 'Lock DC (whole map) ', $('input', { type: 'number', inputmode: 'numeric', min: '1', max: '30', style: 'width:4.5em', 'aria-label': 'Lock DC', 'data-keep': 'lockdc', value: String(cleanDc(m.lockDc)), onchange: e => { const v = cleanDc(Number(e.target.value)); e.target.value = String(v); change(() => { m.lockDc = v; }); } })),
      $('label', { class: 'muted' }, 'Harder after a failed pick, by ', $('input', { type: 'number', inputmode: 'numeric', min: '0', max: '10', style: 'width:4.5em', 'aria-label': 'Lock DC rise after a failed pick', 'data-keep': 'lockstep', value: String(lockStep()), onchange: e => { try { localStorage.setItem(LOCK_STEP_KEY, e.target.value); } catch {} e.target.value = String(lockStep()); } }))),
      $('div', { class: 'row', 'data-locks': '' }, ...m.cells.flatMap((c, i) => { if (c !== 'L') return []; const at = (i % m.w) + ',' + Math.floor(i / m.w), own = (m.lockDcs || {})[at];   // each lock can have its own DC (owner, 2026-12-22); empty = the map's
        return [$('label', { class: 'muted' }, `Door ${at} (level ${levelOfDc(own || cleanDc(m.lockDc))}) DC `, $('input', { type: 'number', inputmode: 'numeric', min: '1', max: '30', style: 'width:4.5em', 'aria-label': `Lock DC of the door at ${at}`, 'data-keep': 'lock:' + at, placeholder: String(cleanDc(m.lockDc)), value: own ? String(own) : '', onchange: e => { setLock(ctx, at, e.target.value); e.target.value = String((m.lockDcs || {})[at] || ''); } }))]; }))] : []),
  ] };
}
/** One door's own lock DC; empty gives it the map's again. */
export function setLock({ m, change }, at, text) {
  const v = Number(text), { [at]: _old, ...rest } = m.lockDcs || {}; change(() => { m.lockDcs = text !== '' && Number.isInteger(v) && v >= 1 && v <= 30 ? { ...rest, [at]: v } : rest; });
}
/** The ways in and out by name, in order; the party starts at the first. */
export function waysSheet(ctx) {
  const { $, m, change } = ctx, list = m.entries || [];
  return { title: 'Ways in and out', body: list.length ? [$('p', { class: 'muted' }, 'The party starts at 1.'), ...list.map((e, i) => $('div', { class: 'row' }, $('b', {}, String(i + 1)), $('input', { type: 'text', maxlength: '30', 'aria-label': `Name of way ${i + 1}`, 'data-keep': 'way:' + e.x + ',' + e.y, value: e.name, onchange: ev => change(() => { m.entries = list.map((q, j) => j === i ? { ...q, name: ev.target.value.trim().slice(0, 30) || `Way ${i + 1}` } : q); }) }),
    $('select', { 'aria-label': `Way ${i + 1} leads`, onchange: ev => { const v = ev.target.value; change(() => { m.entries = list.map((q, j) => { if (j !== i) return q; const { dir, ...rest } = q; return v ? { ...rest, dir: v } : rest; }); }); } },
      ...[['', 'Off the map'], ['up', 'Up'], ['down', 'Down']].map(([v, n]) => $('option', { value: v, ...((e.dir || '') === v ? { selected: '' } : {}) }, n))),
    $('button', { 'aria-label': `Remove way ${i + 1}`, onclick: () => change(() => { m.entries = list.filter((_, j) => j !== i); }) }, 'Remove')))] : [$('p', { class: 'muted' }, 'None yet. Tap a floor square to add one.')] };
}
/** MD-24: the things on the map to look over: what anybody sees, and what a look finds (that part is the DM's alone). A change to what one hides makes it new: who has looked may look again. */
export function featsSheet(ctx) {
  const { $, m, change } = ctx, list = m.feats || [];
  const put = (f, p, anew) => change(() => { m.feats = (m.feats || []).map(q => { if (q.id !== f.id) return q; const n = { ...q, ...p }; if (anew) { delete n.by; delete n.told; delete n.hunch; } if (n.hides && !n.hides.text && !n.hides.loot && !n.hides.door) delete n.hides; return n; }); });
  const line = (f, label, value, max, set) => $('label', { class: 'row' }, $('span', { style: 'flex:0 0 5.2em' }, label), $('input', { type: 'text', maxlength: String(max), 'aria-label': `${label}: ${f.name}`, 'data-keep': `feat:${f.id}:${label}`, value, onchange: e => set(e.target.value.trim()) }));
  const now = f => ((m.feats || []).find(q => q.id === f.id) || f).hides || {};
  return { title: 'Things and people', body: list.length ? list.flatMap(f => { const h = f.hides || {}; return [$('h3', {}, `${f.name} · ${f.x},${f.y}`), line(f, 'Name', f.name, 40, v => put(f, { name: v || 'a thing' })), line(f, 'One sees', f.text, 140, v => put(f, { text: v })),
    f.who ? line(f, 'Wants', f.wants || '', 120, v => put(f, { wants: v })) : null, line(f, f.who ? 'Knows' : 'It hides', h.text || '', 160, v => put(f, { hides: { ...now(f), text: v } }, true)), line(f, 'Prize', h.loot || '', 60, v => { const { loot: _l, ...rest } = now(f); put(f, { hides: v ? { ...rest, loot: v } : rest }, true); }),
    $('div', { class: 'row' }, $('label', { class: 'muted' }, f.who ? 'DC to persuade ' : 'DC to find it ', $('input', { type: 'number', inputmode: 'numeric', min: '5', max: '25', style: 'width:4.5em;min-height:44px', 'aria-label': `DC: ${f.name}`, 'data-keep': `feat:${f.id}:dc`, value: String(f.dc), onchange: e => { const v = Math.max(5, Math.min(25, e.target.value | 0)); e.target.value = String(v); put(f, { dc: v }); } })),
      $('button', { 'aria-label': `Suggest a prize: ${f.name}`, title: 'By the party\'s level and the danger', onclick: () => { put(f, { hides: { ...now(f), loot: anyPrize({ ...rich(ctx.t), less: true }) } }, true); ctx.redo(); } }, 'Suggest a prize'),
      $('button', { 'aria-label': `Remove ${f.name}`, onclick: () => change(() => { m.feats = (m.feats || []).filter(q => q.id !== f.id); }) }, 'Remove'))]; }) : [$('p', { class: 'muted' }, 'None yet. Pick one, then tap a floor square.')] };
}
