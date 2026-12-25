/* MD-33: the journal: what the party has found of the story, for everybody to read again; what is still to come is in a closed fold on the DM's device only. */
import { storyPlan, storyOn, tellClue, newStory } from './story.js';
import { host } from './host.js';

export const hasJournal = g => storyOn(g) || !!g.story;
const mem = { open: false, sure: false };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1), quote = s => /“/.test(s) ? s : `“${s}”`;
const from = n => `${n.how === 'who' ? n.from : n.how === 'dm' ? 'Word gets round' : cap(n.from)}${n.at ? ` · ${n.at}` : ''}`;
export function journalSheet({ t, g, isDM, $ }) {
  const list = (g.story || {}).list || [], now = list.at(-1), old = list.slice(0, -1).reverse(), p = isDM && storyOn(g) ? storyPlan(t, g) : null;
  const notes = s => s.notes.map(n => $('div', { class: 'jnote', 'data-note': '' }, $('p', {}, n.how === 'who' ? quote(n.text) : n.text), $('small', {}, from(n))));
  const last = s => s.end ? $('p', { class: 'jend', 'data-storyend': '' }, s.end) : $('p', { class: 'muted' }, s.foe ? `${cap(s.foe)} has shown up. This is not over.` : s.notes.length < s.of ? `Part ${s.notes.length} of ${s.of}. There is more to find.` : 'That is all there is to find. Somebody is waiting for you.');
  return [
    now ? $('div', { 'data-story': now.id }, $('h3', {}, now.title), ...notes(now), last(now)) : $('p', { class: 'muted' }, 'Nothing yet. Read what lies about and talk to people: some of them know a story.'),
    ...old.map(s => $('details', { class: 'jold' }, $('summary', {}, s.title), ...notes(s), last(s))),
    p ? $('details', { class: 'jdm', 'data-storydm': '', ...(mem.open ? { open: '' } : {}), ontoggle: ev => { mem.open = ev.target.open; if (!mem.open) mem.sure = false; } }, $('summary', {}, 'What is still to come (only you)'),
      p.clue ? $('p', {}, `${p.plan.title}, part ${p.n + 1} of ${p.plan.clues.length}: ${p.clue.name}. ${quote(p.clue.text)}`) : $('p', {}, `${cap(p.plan.foe)} waits in one of the next places and leads the enemies there.`),
      $('div', { class: 'row' }, p.clue ? $('button', { type: 'button', 'data-tellclue': '', onclick: () => { tellClue(t, t.view().game); t.emit('state'); } }, 'Tell the party now') : null,
        $('button', { type: 'button', 'data-newstory': '', onclick: () => { if (now && !now.end && !mem.sure) { mem.sure = true; t.emit('state'); return; } mem.sure = false; newStory(t, t.view().game, host()); t.emit('state'); } }, mem.sure ? 'Really drop this one' : 'Another story'))) : null,
  ].filter(Boolean);
}
export const STORY_CSS = `
#tabledrawer .jnote{border-left:3px solid var(--gt-acc,#6ea8ff);padding:4px 0 4px 12px;margin:14px 0}#tabledrawer .jnote p{margin:0 0 4px;font-size:16px;line-height:1.45;overflow-wrap:anywhere}#tabledrawer .jnote small{font-size:14px;color:var(--gt-mut)}
#tabledrawer .jend{font-style:italic;font-size:16px}#tabledrawer .jold>summary,#tabledrawer .jdm>summary{min-height:44px;display:flex;align-items:center;cursor:pointer}#tabledrawer .jold>summary::before,#tabledrawer .jdm>summary::before{content:'▸';width:1.2em}#tabledrawer details[open].jold>summary::before,#tabledrawer details[open].jdm>summary::before{content:'▾'}#tabledrawer .jdm{margin-top:18px;border-top:1px solid var(--gt-line,#333)}#tabledrawer .jdm button{min-height:44px}
`;
