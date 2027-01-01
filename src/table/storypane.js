/* Stories to come: the DM's page of what is waiting, the next story to tell, and the story maps to go to. What the party has found is in the story so far (storyline.js). */
import { storyPlan, storyOn, tellClue, newStory } from './story.js';
import { host } from './host.js';
import { beginStoryMap } from './scenepane.js';
import { homeSheets } from './sheets.js';
import { campaigns } from '../map/campaigns.js';
import { STORIES } from '../map/stories.js';
import { loadStories } from '../map/ownstories.js';

const mem = { open: false, maps: false, sure: false, pick: '', place: '' };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1), quote = s => /“/.test(s) ? s : `“${s}”`;
export function talesSheet({ t, g, $ }) {
  const now = ((g.story || {}).list || []).at(-1), on = storyOn(g), l = [on ? dmFold({ t, $, p: storyPlan(t, g), going: !!(now && !now.end) }) : null, mapFold({ t, g, $ })].filter(Boolean);
  return [$('p', { class: 'muted' }, 'Only you see this page. What the party has found is in the story so far.'), ...(l.length ? l : [$('p', {}, 'Nothing here: stories are off in the house rules.')])];
}
/** MD-251: the story maps that come with the game, to be tried by hand. A map is listed by the name the party reads there, which gives nothing away. */
function mapFold({ t, g, $ }) {
  const list = campaigns(() => t.emit('state')).flatMap(c => c.maps.map(m => ({ key: `${c.id}/${m.id}`, title: c.title, m }))); if (!list.length) return null;
  const pick = list.find(x => x.key === mem.place) || list[0], busy = !!(g.enc && g.enc.phase !== 'free'), free = Object.values(g.cards || {}).some(c => !c.away) && !busy;
  return $('details', { class: 'jdm', 'data-storymaps': '', ...(mem.maps ? { open: '' } : {}), ontoggle: ev => { mem.maps = ev.target.open; } }, $('summary', {}, 'Story maps (a first try)'), $('p', {}, 'Places made by hand, where a story goes on. The party leaves where it is now and can come back.'),
    $('label', { class: 'jpick' }, $('span', {}, 'Where to'), $('select', { 'data-pickmap': '', onchange: ev => { mem.place = ev.target.value; } }, ...list.map(x => $('option', { value: x.key, ...(x === pick ? { selected: '' } : {}) }, x.m.label)))),
    $('div', { class: 'row' }, $('button', { type: 'button', 'data-gomap': '', ...(free ? {} : { disabled: '' }), onclick: () => { const x = list.find(y => y.key === mem.place) || pick; if (beginStoryMap(t, t.view().game, x.m)) homeSheets(); t.emit('state'); } }, 'Go there')),
    free ? null : $('p', { class: 'muted' }, busy ? 'Not in the middle of a fight.' : 'Somebody has to be at the table first.'));
}
function dmFold({ t, $, p, going }) {
  const own = loadStories(localStorage), group = (text, list) => list.length ? $('optgroup', { label: text }, ...list.map(x => $('option', { value: x.id, ...(x.id === mem.pick ? { selected: '' } : {}) }, x.title))) : null;
  if (![...own, ...STORIES].some(x => x.id === mem.pick)) mem.pick = '';
  const begin = () => { if (going && !mem.sure) { mem.sure = true; t.emit('state'); return; } mem.sure = false; newStory(t, t.view().game, host(), Math.random, mem.pick); mem.pick = ''; t.emit('state'); };
  return $('details', { class: 'jdm', 'data-storydm': '', ...(mem.open ? { open: '' } : {}), ontoggle: ev => { mem.open = ev.target.open; if (!mem.open) mem.sure = false; } }, $('summary', {}, 'What is still to come'),
    !p ? $('p', {}, 'No story is waiting. The next scene draws one.') : p.clue ? $('p', {}, `${p.plan.title}, part ${p.n + 1} of ${p.plan.clues.length}: ${p.clue.name}. ${quote(p.clue.text)}`) : $('p', {}, `${cap(p.plan.foe)} waits in one of the next places and leads the enemies there.`),
    p && p.clue ? $('div', { class: 'row' }, $('button', { type: 'button', 'data-tellclue': '', onclick: () => { tellClue(t, t.view().game); t.emit('state'); } }, 'Tell the party now')) : null,
    $('label', { class: 'jpick' }, $('span', {}, 'The next story'), $('select', { 'data-pickstory': '', onchange: ev => { mem.pick = ev.target.value; } }, $('option', { value: '' }, 'Any'), group('Yours', own), group('Ours', STORIES))),
    $('div', { class: 'row' }, $('button', { type: 'button', 'data-newstory': '', onclick: begin }, mem.sure ? 'Really drop this one' : p ? 'Another story' : 'Start a story'),
      $('button', { type: 'button', 'data-yourstories': '', onclick: () => { const shown = host()?.yourStories(); if (shown) shown.then(() => t.emit('state')); } }, 'Your stories')));
}
export const STORY_CSS = `
#tabledrawer .jnote{border-left:3px solid var(--gt-acc,#6ea8ff);padding:4px 0 4px 12px;margin:14px 0}#tabledrawer .jnote p{margin:0 0 4px;font-size:16px;line-height:1.45;overflow-wrap:anywhere}#tabledrawer .jnote small{font-size:14px;color:var(--gt-mut)}
#tabledrawer .jend{font-style:italic;font-size:16px}#tabledrawer .jdm>summary{min-height:44px;display:flex;align-items:center;cursor:pointer}#tabledrawer .jdm>summary::before{content:'▸';width:1.2em}#tabledrawer details[open].jdm>summary::before{content:'▾'}#tabledrawer .jdm{margin-top:18px;border-top:1px solid var(--gt-line,#333)}#tabledrawer .jdm button{min-height:44px}#tabledrawer .jpick{display:flex;flex-direction:column;gap:4px;margin:12px 0 8px;font-size:14px}#tabledrawer .jpick select{width:100%;min-width:0;min-height:44px;font-size:16px}#tabledrawer .jdm .row{flex-wrap:wrap}
`;
