/* MD-244: quests on the DM's device (docs/design/quests.md): who asks, what waits at the goal, when it is done and who pays. What everybody knows is g.quests (questlist.js); the rest stays here, md.table.quests.<room> =
   {had: [templates], laid?: {tpl, place, name, text, pay}: somebody here would ask, told: {quest id: {tpl, name}}, n: new places without anybody asking}. */
import { host } from './host.js';
import { coinK, houseRule } from './allow.js';
import { featsOn, capFirst } from './feats.js';
import { questsOf, openQuests, OPEN_MOST } from './questlist.js';
import { loadWorld, hearOf, sayHeard } from './journey.js';
import { factFrom } from './campaign.js';
import { remember } from './cast.js';   // MD-252
import { waits } from './decide.js';
import { readers } from './moments.js';
import { undoPending } from './undo.js';
import { isOut } from './encounter.js';
import { hiddenLeft } from '../map/mappane.js';
import { clueAt } from '../map/stories.js';
import { prizeOf } from '../map/treasure.js';
import { makeQuest, questOf, goesBack } from '../map/quests.js';
import { inThe } from '../map/people.js';
import { rulesetOfTable } from '../rulesets/table.js';

const KEY = t => 'md.table.quests.' + ((t.meta && t.meta.roomId) || 'x'), isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), s = (v, n) => String(v || '').slice(0, n);
const load = t => { try { const r = JSON.parse(localStorage.getItem(KEY(t))); if (isObj(r)) return { had: [], told: {}, n: 0, ...r }; } catch {} return { had: [], told: {}, n: 0 }; };
const keep = (t, r) => { try { localStorage.setItem(KEY(t), JSON.stringify(r)); } catch {} };
export const clearQuests = t => { try { localStorage.removeItem(KEY(t)); } catch {} };
export const exportQuests = t => load(t);
export function importQuests(t, r) {
  if (!isObj(r)) return; const ok = x => isObj(x) && questOf(x.tpl), l = r.laid;
  keep(t, { had: (Array.isArray(r.had) ? r.had : []).filter(questOf).slice(-20), n: r.n | 0, told: Object.fromEntries(Object.entries(isObj(r.told) ? r.told : {}).filter(([k, x]) => /^\w{1,12}$/.test(k) && ok(x)).slice(-30).map(([k, x]) => [k, { tpl: x.tpl, name: s(x.name, 40) }])), ...(ok(l) && questOf(l.tpl).place.includes(l.place) ? { laid: { tpl: l.tpl, place: l.place, name: s(l.name, 40), text: s(l.text, 200), pay: s(l.pay, 60) } } : {}) });
}
export const questsOn = g => houseRule(g, 'quests') === 'on' && featsOn(g);
/** What the quests put into a new place, for the DM's record: what waits at the goal, and somebody who asks. */
export function questScene(t, g, { map, taken = [], fight = true, levels = [1], rng = Math.random }) {
  const r = load(t); delete r.laid; if (!questsOn(g)) return []; const here = loadWorld(t).here, out = [], used = [...taken], pd = host(), namer = () => pd && pd.newName ? pd.newName(rng, Object.values(g.cards || {}).map(c => c.card.name)).split(' ')[0] : 'A stranger', lay = (id, clue) => { const f = clueAt({ map, clue, rng, taken: used }); if (f) { used.push(f); out.push({ ...f, id, dc: 1 }); } return f; };
  for (const q of openQuests(g).filter(x => x.st === 'open' && x.goal === here)) {
    const T = questOf((r.told[q.id] || {}).tpl); if (!T || !T.there) continue;
    lay('f6', q.kind === 'fetch' ? { how: 'note', name: T.there[0], look: T.there[1], text: T.there[2] } : { how: 'who', name: T.there[0], look: 'Looks up as you come in.', text: T.there[1] });
  }
  const many = openQuests(g).length; r.n = (r.n | 0) + 1; if (many >= OPEN_MOST || out.length || rng() >= (fight ? .2 : .7) + (many ? 0 : .1 * r.n)) { keep(t, r); return out; }
  const q = makeQuest(rng, { had: r.had, written: fight, newName: namer }), T = q && questOf(q.tpl); if (!T) { keep(t, r); return out; }
  const clue = fight ? { how: 'note', name: T.note[0], look: T.note[1], text: T.note[2] } : { how: 'who', name: q.name, look: 'Looks at you as if you could help.', text: T.ask };
  if (lay('f7', clue)) { r.laid = { ...q, text: clue.text, name: clue.name, pay: prizeOf('coins', { levels, coin: rulesetOfTable(g).reward.COIN * coinK(g), more: true }) }; r.n = 0; } keep(t, r); return out;
}
const upOnes = g => Object.keys(g.pos).filter(k => k[0] === 'c' && !(g.dying || {})[k] && !isOut(g, k));
const homeOf = (t, q) => ((loadWorld(t).nodes[q.home] || {}).name || '').split(',')[0].replace(/^the /i, '');
export const LATE = 12;   // new places until nobody waits any more
/** It is done: whoever pays says so, and may know something more (campaign.js). */
function finish(t, g, q, T, name) {
  const f = (g.feats || []).find(x => x.name === name), by = capFirst(name.split(',')[0]);
  if (T.thanks) { const said = `${by}: “${T.thanks}”`; t.submit('g/elog', { text: said, ev: { k: 'talk', w: said, ...(f ? { say: { x: f.x, y: f.y, by, t: T.thanks } } : {}) } }); }
  if (t.submit('g/quest', { id: q.id, st: 'done', key: upOnes(g)[0] || '' }) === false) return false; remember(t, t.view().game, (r => (r.told[q.id] || {}).name || name)(load(t)), 'helped', { at: homeOf(t, q) }); factFrom(t, t.view().game, name); return true;
}
let last = 0;
/** Every tick on the DM's device. True when something was done. */
export function tickQuests(t, g, now = Date.now()) {
  if (!questsOn(g) || g.halt || undoPending() || now - last < 300 || !g.map || !g.enc || g.enc.defeat) return false; last = now; const r = load(t), w = loadWorld(t), l = r.laid, here = w.here;
  if (l && here && (g.feats || []).some(f => f.told === l.text && f.name === l.name)) {
    const T = questOf(l.tpl), id = 'q' + (w.n + 1); if (!T || openQuests(g).length >= OPEN_MOST) { const { laid: _l, ...rest } = r; keep(t, rest); return false; }
    const goal = hearOf(t, g, { quest: id, heard: T.heard, place: l.place }); if (!goal) return false; const { laid: _l, ...rest } = r, home = w.nodes[here].name.split(',')[0].toLowerCase(), giver = goesBack(T.kind) && l.text !== T.ask ? T.who.replace(/^an? /, 'the ') : l.name;
    keep(t, { ...rest, had: [...r.had, T.id].slice(-20), told: { ...r.told, [id]: { tpl: T.id, name: giver } } }); return t.submit('g/quest', { add: { id, kind: T.kind, title: T.title, giver: `${giver} ${inThe(home)}`.slice(0, 60), todo: T.todo, where: T.heard, goal, home: here, pay: l.pay } }) !== false;
  }
  if (!openQuests(g).length || g.enc.phase !== 'free' || waits(t) || readers(t).size || !upOnes(g).length) return false;
  if (sayHeard(t, g)) return true;
  const calm = !hiddenLeft(t) && !Object.keys(g.pos).some(k => k[0] === 'm' && !isOut(g, k));
  for (const q of openQuests(g)) {
    const mine = r.told[q.id], T = mine && questOf(mine.tpl); if (!T) { t.submit('g/quest', { id: q.id, st: 'drop' }); return true; }   // nobody here knows any more what it was about
    if (q.st === 'back') { if (here === q.home && calm) return finish(t, g, q, T, mine.name); continue; }
    if (here === q.goal) {
      const met = T.there && (g.feats || []).some(f => f.name === T.there[0] && f.told);
      if (q.kind === 'clear' ? calm : q.kind === 'fetch' && met) return t.submit('g/quest', { id: q.id, st: 'back' }) !== false;
      if (q.kind === 'escort' ? calm : q.kind !== 'fetch' && met) return finish(t, g, q, T, T.there ? T.there[0] : mine.name);
    } else { const n = w.nodes[q.goal]; if (n && n.quest && w.n - (n.asof | 0) > LATE) { remember(t, g, mine.name, 'lied', { at: homeOf(t, q) }); t.submit('g/quest', { id: q.id, st: 'late', w: T.late }); return true; } }
  }
  return false;
}
/** MD-244: what is up at the goal of a quest: something to clear out, or a place among people. '' = as it comes. */
export function questTrouble(g, goal) { const q = openQuests(g).find(x => x.st === 'open' && x.goal === goal); return !q ? '' : q.kind === 'clear' ? 'nest' : ['deliver', 'escort'].includes(q.kind) ? 'welcome' : 'guards'; }
/** The sheet: what the party has been asked to do. */
export function questSheet({ t, g, $, isDM }) {
  const l = questsOf(g), open = openQuests(g), old = l.filter(q => !open.includes(q)).reverse(), ST = { done: 'Done', late: 'Too late', drop: 'Dropped' }, first = (g.quests || {}).hand, say = d => () => { t.submit('g/quest', d); t.emit('state'); };
  if (!l.length) return [$('p', { class: 'muted' }, questsOn(g) ? 'Nobody has asked the party for anything yet. People in taverns and markets do, and some leave a note.' : 'Quests are off in the house rules.')];
  return [...open.map(q => $('div', { class: 'card', 'data-quest': q.id }, $('h3', {}, q.title), $('p', {}, `${q.st === 'back' ? `Done there. Now back to ${q.giver}` : `${q.todo}: ${q.where}`}.`), $('p', { class: 'muted' }, `From ${q.giver}. Pays ${q.pay}.`),
    isDM ? $('div', { class: 'row' }, open.length > 1 ? $('button', { type: 'button', 'data-questfirst': '', 'aria-pressed': String(first === q.id), onclick: say({ hand: first === q.id ? '' : q.id }) }, first === q.id ? 'First of all ✓' : 'Do this first') : null, $('button', { type: 'button', 'data-questdrop': '', onclick: say({ id: q.id, st: 'drop' }) }, 'Drop it')) : null)),
    old.length ? $('div', { class: 'card' }, $('h3', {}, 'Before'), ...old.map(q => $('p', { 'data-questwas': q.st }, `${q.title}. `, $('span', { class: 'muted' }, ST[q.st])))) : null].filter(Boolean);
}
export const QUEST_CSS = '#tabledrawer [data-quest] .row{flex-wrap:wrap}#tabledrawer [data-quest] button{min-height:44px}#tabledrawer [data-quest] h3{margin:0 0 4px}';
