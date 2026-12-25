// "Your stories" (MD-63): write, copy, change and delete stories on the phone. The checks and the file: src/map/ownstories.js.
// A screen of its own over whatever asked for it (About, or the DM's fold in the Journal), so a redraw of the table leaves it alone.
import { el, button } from './icons.js';
import { openBox, note, label, grid, tick, errSlot, showErrors, toFirstError, draftStore, saveFile } from './boxui.js';
import { STORIES } from '../map/stories.js';
import { PLACES } from '../map/scenetables.js';
import * as S from '../map/ownstories.js';

const drafts = draftStore(S.DRAFT_KEY, S.isForm);
const own = () => S.loadStories(localStorage);
const taken = except => [...STORIES, ...own()].filter(s => s.id !== except).map(s => s.title);
const oneLine = s => `${s.foe} · ${s.clues.length} clues${s.only ? ' · only when picked' : ''}`;

/** The way in from the About screen. */
export function storyBox() {
  const box = el('div', 'packbox'), draw = () => {
    const n = own().length, mine = button('gold', n ? `Your stories (${n})` : 'Your stories', () => openStories().then(draw)); mine.dataset.stories = '';
    box.replaceChildren(el('p', '', 'Write your own story: clues, a villain and an end. It stays on this device.'), mine);
  };
  draw(); return box;
}
export function openStories() {
  return openBox('Your stories', ({ body, title, back }) => {
    let said = null;   // {text, undo}, shown once on the next draw of the list

    function list() {
      back(); title.textContent = 'Your stories';
      const mine = own(), top = el('div', 'monrow');
      top.append(button('gold', 'New story', () => edit({ id: 'd' + Date.now(), editing: null, form: S.blankForm() })));
      const from = el('select'); from.append(new Option('Start from one of ours…', '')); for (const s of STORIES) from.append(new Option(s.title, s.id));
      from.setAttribute('aria-label', 'Start from one of ours'); from.onchange = () => { const s = STORIES.find(x => x.id === from.value); if (s) edit({ id: 'd' + Date.now(), editing: null, form: S.copyForm(s, taken()) }); };   // a draft once something is changed
      top.append(from);
      const rows = drafts.all().map(d => {
        const r = el('div', 'monitem draft'), who = el('span', 'who'), name = String(d.form.title || '').trim() || 'New story';
        who.append(el('b', '', name), el('small', '', d.editing ? 'Changes not saved' : 'Not finished'));
        const go = button('', 'Go on', () => edit(d)), x = button('', 'Discard', () => { drafts.drop(d.id); said = { text: `${name}: what was typed is gone.`, undo: () => { drafts.put(d); list(); } }; list(); });
        go.setAttribute('aria-label', `Go on with ${name}`); x.setAttribute('aria-label', `Discard ${name}`); r.append(who, go, x); return r;
      });
      const items = mine.map(s => {
        const r = el('div', 'monitem'), who = el('span', 'who'), acts = el('span', 'acts'); r.dataset.tale = s.title;
        who.append(el('b', '', s.title), el('small', '', oneLine(s)));
        const act = (text, fn) => { const b = button('', text, fn); b.setAttribute('aria-label', `${text} ${s.title}`); acts.append(b); };
        act('Edit', () => edit(drafts.all().find(d => d.editing === s.id) || { id: 'd' + Date.now(), editing: s.id, form: S.formOf(s) }));
        act('Copy', () => edit({ id: 'd' + Date.now(), editing: null, form: { ...S.formOf(s), title: S.copyForm(s, taken()).title } }));
        act('Delete', () => {
          const before = own(); S.storeStories(localStorage, before.filter(x => x.id !== s.id));
          said = { text: `${s.title} is deleted. A story already going goes on.`, undo: () => { const res = S.storeStories(localStorage, before); said = { text: res.error || `${s.title} is back.` }; list(); } }; list();
        });
        r.append(who, acts); return r;
      });
      const file = el('input'); file.type = 'file'; file.accept = '.json,application/json'; file.hidden = true; file.setAttribute('aria-label', 'Story file');
      file.onchange = async () => { const f = file.files[0]; if (!f) return; said = { text: f.size > S.FILE_MOST ? 'That file is too big.' : await f.text().then(takeFile, () => 'That file could not be read.') }; list(); };
      const files = el('div', 'monrow'); if (mine.length) files.append(button('', 'Save to a file', () => saveFile('mostly-doomed-stories', S.fileOf(own())))); files.append(button('', 'Add from a file', () => file.click()), file);
      body.replaceChildren(el('p', '', 'They stay on this device. When you run the game, they are told like ours.'), ...(said ? [note(said.text, said.undo)] : []), top, ...rows, ...items,
        ...(mine.length ? [] : [el('p', 'dim', 'None yet. Start blank, or from one of ours and change it.')]), files);
      said = null; body.scrollTop = 0;
    }
    const takeFile = text => {
      const r = S.mergeStories(localStorage, text); if (r.error) return r.error;
      return (r.added.length ? `Added: ${r.added.join(', ')}.` : 'Nothing new: they are here already.') + (r.bad ? ` ${r.bad} could not be read.` : '');
    };

    /* the form. Typing changes d.form in place; only what changes the form's shape draws it anew */
    function edit(d) {
      back(list); title.textContent = d.editing ? 'Edit story' : 'New story';
      let tried = false, undo = null;   // {text, form}: the last thing that was taken out
      const check = () => S.recordOf(d.form, { taken: taken(d.editing), id: d.editing || '' });
      const keep = () => { drafts.put(d); if (tried) showErrors(body, check().errors); };
      /* a text with its count; `lines` > 1 makes it a box of that height */
      function text(key, words, obj, prop, max, { lines = 1, hint = '' } = {}) {
        const i = el(lines > 1 ? 'textarea' : 'input'), count = el('small', 'count'); if (lines > 1) { i.rows = lines; i.className = 'tall'; } else i.type = 'text';
        i.value = obj[prop] || ''; i.maxLength = max; i.dataset.f = key; i.autocomplete = 'off'; if (hint) i.placeholder = hint;
        const tell = () => { count.textContent = `${i.value.length} of ${max}`; }; tell();
        i.oninput = () => { obj[prop] = i.value; tell(); keep(); };
        return label(words, i, count, errSlot(key));
      }
      const change = (words, fn) => { undo = { text: words, form: structuredClone(d.form) }; fn(); drafts.put(d); draw(); };
      function way(w, i, j, of) {
        const who = w.how === 'who', k = x => `c.${i}.${j}.${x}`, how = el('select'); how.dataset.f = k('how');
        how.append(new Option('A letter', 'note'), new Option('A person', 'who')); how.value = w.how; how.onchange = () => { w.how = how.value; drafts.put(d); setTimeout(draw); };
        return [...(of > 1 ? [el('p', 'dim', `Way ${j + 1} of ${of} to tell it. One is drawn.`)] : []), label('What it is', how),
          text(k('name'), who ? 'Who it is' : 'What lies there', w, 'name', who ? S.LIMITS.trade : S.LIMITS.name, { hint: who ? 'a miller' : 'a torn letter' }),
          text(k('look'), who ? 'What anybody sees (may be empty)' : 'What anybody sees', w, 'look', S.LIMITS.look, { lines: 3, hint: who ? 'one is made up' : 'The ink is still wet.' }),
          text(k('text'), who ? 'What they say' : 'What it says', w, 'text', S.LIMITS.text, { lines: 4 }),
          ...(of > 1 ? [button('', `Remove way ${j + 1}`, () => change('One way to tell it is taken out.', () => { d.form.clues[i].splice(j, 1); }))] : [])];
      }
      function clue(l, i) {
        const box = el('fieldset'); box.append(el('legend', '', `Clue ${i + 1}`), ...l.flatMap((w, j) => way(w, i, j, l.length)));
        if (d.form.clues.length > S.CLUES[0]) box.append(button('', `Remove clue ${i + 1}`, () => change(`Clue ${i + 1} is taken out.`, () => { d.form.clues.splice(i, 1); })));
        return box;
      }
      function places() {
        const box = el('fieldset', 'chips'); box.append(el('legend', '', 'Where the villain can be'));
        for (const p of PLACES) { const b = button('', p.name, () => { const l = d.form.lair, on = !l.includes(p.id); d.form.lair = on ? [...l, p.id] : l.filter(x => x !== p.id); b.setAttribute('aria-pressed', String(on)); keep(); }); b.setAttribute('aria-pressed', String(d.form.lair.includes(p.id))); box.append(b); }
        return box;
      }
      function draw() {
        const top = body.scrollTop, x = d.form, acts = el('div', 'monacts'), ok = button('gold', 'Save', commit); ok.dataset.save = '';
        acts.append(button('', 'Discard', () => { const had = drafts.all().find(y => y.id === d.id); drafts.drop(d.id); if (had) said = { text: 'What was typed is gone.', undo: () => { drafts.put(had); list(); } }; list(); }), ok);
        body.replaceChildren(
          text('title', 'Title', x, 'title', S.LIMITS.title),
          el('p', 'dim', 'The party finds the clues one by one, then meets the villain. Let the last clue say where to look.'),
          ...(undo ? [note(undo.text, () => { d.form = undo.form; undo = null; drafts.put(d); draw(); })] : []),
          ...x.clues.map(clue), errSlot('clues'),
          ...(x.clues.length < S.CLUES[1] ? [button('', 'Add a clue', () => change('A clue is added.', () => { d.form.clues.push([S.blankWay()]); }))] : []),
          text('foe', 'The villain\'s name', x, 'foe', S.LIMITS.foe, { hint: 'the Miller King' }),
          places(), el('p', 'dim', 'None picked: anywhere.'),
          text('end', 'The end', x, 'end', S.LIMITS.end, { lines: 4, hint: 'What happens when the villain falls.' }),
          text('thanks', 'Thanks (may be empty)', x, 'thanks', S.LIMITS.thanks, { lines: 4, hint: 'What somebody the party met says later.' }),
          grid('', tick('Only when I pick it', x.only === true, v => { x.only = v; keep(); })), acts);
        body.scrollTop = top; if (tried) showErrors(body, check().errors);
      }
      function commit() {
        const r = check(); tried = true; showErrors(body, r.errors);
        if (!r.story) return toFirstError(body);
        const now = own(), at = now.findIndex(s => s.id === d.editing); if (at >= 0) now[at] = r.story; else now.push(r.story);
        const res = S.storeStories(localStorage, now);
        if (res.error) { body.querySelector('.monacts').before(note(res.error)); return; }
        drafts.drop(d.id); said = { text: `${r.story.title} is saved.` }; list();
      }
      body.scrollTop = 0; draw();
    }
    list();
  });
}
