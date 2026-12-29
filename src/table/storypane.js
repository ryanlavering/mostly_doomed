/* MD-33: the journal: what the party has found of the story, for everybody to read again; what is still to come is in a closed fold on the DM's device only. */
import { titleOf, storyPlan, storyOn, tellClue, newStory } from './story.js';
import { host } from './host.js';
import { STORIES } from '../map/stories.js';
import { loadStories } from '../map/ownstories.js';

export const hasJournal = g => storyOn(g) || !!g.story;
const mem = { open: false, sure: false, pick: '' };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1), quote = s => /“/.test(s) ? s : `“${s}”`;
const from = n => `${n.how === 'who' ? n.from : n.how === 'dm' ? 'Word gets round' : cap(n.from)}${n.at ? ` · ${n.at}` : ''}`;
export function journalSheet({ t, g, isDM, $ }) {
  const list = (g.story || {}).list || [], now = list.at(-1), old = list.slice(0, -1).reverse(), p = isDM && storyOn(g) ? storyPlan(t, g) : null;
  const notes = s => s.notes.map(n => $('div', { class: 'jnote', 'data-note': '' }, $('p', {}, n.how === 'who' ? quote(n.text) : n.text), $('small', {}, from(n))));
  const last = s => s.end ? $('p', { class: 'jend', 'data-storyend': '' }, s.end) : $('p', { class: 'muted' }, s.foe ? `${cap(s.foe)} has shown up. This is not over.` : s.notes.length < s.of ? `Part ${s.notes.length} of ${s.of}. There is more to find.` : 'That is all there is to find. Somebody is waiting for you.');
  return [
    now ? $('div', { 'data-story': now.id }, $('h3', {}, titleOf(now)), ...notes(now), last(now)) : $('p', { class: 'muted' }, 'Nothing yet. Read what lies about and talk to people: some of them know a story.'),
    ...old.map(s => $('details', { class: 'jold' }, $('summary', {}, titleOf(s)), ...notes(s), last(s))),
    isDM && storyOn(g) ? dmFold({ t, $, p, going: !!(now && !now.end) }) : null,
  ].filter(Boolean);
}
function dmFold({ t, $, p, going }) {
  const own = loadStories(localStorage), group = (text, list) => list.length ? $('optgroup', { label: text }, ...list.map(x => $('option', { value: x.id, ...(x.id === mem.pick ? { selected: '' } : {}) }, x.title))) : null;
  if (![...own, ...STORIES].some(x => x.id === mem.pick)) mem.pick = '';
  const begin = () => { if (going && !mem.sure) { mem.sure = true; t.emit('state'); return; } mem.sure = false; newStory(t, t.view().game, host(), Math.random, mem.pick); mem.pick = ''; t.emit('state'); };
  return $('details', { class: 'jdm', 'data-storydm': '', ...(mem.open ? { open: '' } : {}), ontoggle: ev => { mem.open = ev.target.open; if (!mem.open) mem.sure = false; } }, $('summary', {}, 'What is still to come (only you)'),
    !p ? $('p', {}, 'No story is waiting. The next scene draws one.') : p.clue ? $('p', {}, `${p.plan.title}, part ${p.n + 1} of ${p.plan.clues.length}: ${p.clue.name}. ${quote(p.clue.text)}`) : $('p', {}, `${cap(p.plan.foe)} waits in one of the next places and leads the enemies there.`),
    p && p.clue ? $('div', { class: 'row' }, $('button', { type: 'button', 'data-tellclue': '', onclick: () => { tellClue(t, t.view().game); t.emit('state'); } }, 'Tell the party now')) : null,
    $('label', { class: 'jpick' }, $('span', {}, 'The next story'), $('select', { 'data-pickstory': '', onchange: ev => { mem.pick = ev.target.value; } }, $('option', { value: '' }, 'Any'), group('Yours', own), group('Ours', STORIES))),
    $('div', { class: 'row' }, $('button', { type: 'button', 'data-newstory': '', onclick: begin }, mem.sure ? 'Really drop this one' : p ? 'Another story' : 'Start a story'),
      $('button', { type: 'button', 'data-yourstories': '', onclick: () => { const shown = host()?.yourStories(); if (shown) shown.then(() => t.emit('state')); } }, 'Your stories')));
}
export const STORY_CSS = `
#tabledrawer .jnote{border-left:3px solid var(--gt-acc,#6ea8ff);padding:4px 0 4px 12px;margin:14px 0}#tabledrawer .jnote p{margin:0 0 4px;font-size:16px;line-height:1.45;overflow-wrap:anywhere}#tabledrawer .jnote small{font-size:14px;color:var(--gt-mut)}
#tabledrawer .jend{font-style:italic;font-size:16px}#tabledrawer .jold>summary,#tabledrawer .jdm>summary{min-height:44px;display:flex;align-items:center;cursor:pointer}#tabledrawer .jold>summary::before,#tabledrawer .jdm>summary::before{content:'▸';width:1.2em}#tabledrawer details[open].jold>summary::before,#tabledrawer details[open].jdm>summary::before{content:'▾'}#tabledrawer .jdm{margin-top:18px;border-top:1px solid var(--gt-line,#333)}#tabledrawer .jdm button{min-height:44px}#tabledrawer .jpick{display:flex;flex-direction:column;gap:4px;margin:12px 0 8px;font-size:14px}#tabledrawer .jpick select{width:100%;min-width:0;min-height:44px;font-size:16px}#tabledrawer .jdm .row{flex-wrap:wrap}
`;
