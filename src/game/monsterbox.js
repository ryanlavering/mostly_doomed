// "Your monsters" (MD-27): make, copy, change and delete monsters on the phone, without writing a file. The numbers and checks: src/monsters.js.
// A screen of its own over whatever asked for it (About, or the map editor's "Make a monster"), so a redraw of the table leaves it alone.
import { el, button } from './icons.js';
import { css } from './css.js';
import { normalizePack, loadUserPacks, PACK_LIMITS } from '../packs.js';
import { BUILTIN_PACKS, makePacks } from '../packref.js';
import { monsterInfo } from '../hooks.js';
import { byDanger } from '../map/newmon.js';
import * as M from '../monsters.js';

const ABILITY = { str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA' };
const MODE = { walk: 'Walk', fly: 'Fly', swim: 'Swim', climb: 'Climb', burrow: 'Burrow' };
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const others = () => [...BUILTIN_PACKS, ...loadUserPacks(localStorage).filter(p => p.id !== M.OWN_ID)].flatMap(p => (p.monsters || []).map(m => ({ m, pack: p.id })));
const taken = except => [...others().map(x => x.m.name), ...M.loadOwn(localStorage).map(m => m.name).filter(n => n !== except)];
const oneLine = m => `CR ${m.cr || '0'} · AC ${m.ac} · ${m.hp} HP`;

/* drafts: what was typed and not saved, one per monster being made or changed; it outlives a reload */
const KEY = M.DRAFT_KEY, MOST = 10;
const drafts = () => { try { const l = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(l) ? l.filter(d => d && d.id && d.form && Array.isArray(d.form.attacks) && d.form.speed && d.form.abilities) : []; } catch { return []; } };
const keepDrafts = l => { try { if (l.length) localStorage.setItem(KEY, JSON.stringify(l.slice(-MOST))); else localStorage.removeItem(KEY); } catch {} };
const putDraft = d => keepDrafts([...drafts().filter(x => x.id !== d.id), d]);
const dropDraft = id => keepDrafts(drafts().filter(x => x.id !== id));

let open = null;   // one screen at a time
/** Show the screen. `pick`: somebody wants a monster to use; resolves with its name, or null when the screen is just closed. */
export function openMonsters({ pick = false } = {}) {
  if (open) open(null);
  css(new URL('./monsterbox.css', import.meta.url));
  return new Promise(resolve => {
    const was = document.activeElement, root = el('div', 'monbox'), head = el('div', 'monhead'), body = el('div', 'monbody'), title = el('b');
    let back = () => done(null), said = null;   // said: {text, undo} shown once on the next draw of the list
    const done = name => { open = null; root.remove(); if (was && was.isConnected) was.focus(); resolve(name); };
    open = done;
    const backBtn = button('', '‹ Back', () => back()); head.append(backBtn, title); root.append(head, body);
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Your monsters'); root.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') back(); };
    document.body.append(root);

    const note = (text, undo) => { const p = el('div', 'monsaid'); p.setAttribute('role', 'status'); p.append(el('span', '', text)); if (undo) p.append(button('', 'Undo', undo)); return p; };
    const label = (text, ...kids) => { const l = el('label'); l.append(el('span', '', text), ...kids); return l; };

    function list() {
      back = () => done(null); title.textContent = 'Your monsters';
      const own = M.loadOwn(localStorage), top = el('div', 'monrow');
      top.append(button('gold', 'New monster', () => edit({ id: 'd' + Date.now(), editing: null, base: null, credit: '', form: M.blankForm() })));
      const from = el('select'); from.append(new Option('Copy a monster…', ''));
      const all = [...M.loadOwn(localStorage).map(m => ({ m, pack: M.OWN_ID })), ...others()];
      for (const [cr, names] of byDanger(all.map(x => x.m))) { const g = document.createElement('optgroup'); g.label = 'CR ' + cr; for (const n of names) g.append(new Option(n, n)); from.append(g); }
      from.setAttribute('aria-label', 'Copy a monster'); from.onchange = () => { const x = all.find(y => y.m.name === from.value); if (x) copy(x.m, x.pack); };
      top.append(from);
      const rows = drafts().map(d => {
        const r = el('div', 'monitem draft'), who = el('span', 'who'), name = d.form.name.trim() || 'New monster';
        who.append(el('b', '', name), el('small', '', d.editing ? 'Changes not saved' : 'Not finished'));
        const go = button('', 'Go on', () => edit(d)), x = button('', 'Discard', () => { dropDraft(d.id); said = { text: `${name}: what was typed is gone.`, undo: () => { putDraft(d); list(); } }; list(); });
        go.setAttribute('aria-label', `Go on with ${name}`); x.setAttribute('aria-label', `Discard ${name}`); r.append(who, go, x); return r;
      });
      const mine = own.map(m => {
        const r = el('div', 'monitem'), who = el('span', 'who'), acts = el('span', 'acts'); r.dataset.monster = m.name;
        who.append(el('b', '', m.name), el('small', '', oneLine(m)));
        const act = (text, fn) => { const b = button('', text, fn); b.setAttribute('aria-label', `${text} ${m.name}`); acts.append(b); };
        if (pick) act('Use', () => done(m.name));
        act('Edit', () => edit(drafts().find(d => d.editing === m.name) || { id: 'd' + Date.now(), editing: m.name, base: m, credit: '', form: formFor(m) }));
        act('Copy', () => copy(m, M.OWN_ID));
        act('Delete', () => {
          const before = M.loadOwn(localStorage), credit = M.ownCredit(localStorage); M.storeOwn(localStorage, before.filter(x => x.name !== m.name));
          said = { text: `${m.name} is deleted. Any on a map keep their HP and AC, and lose their attacks.`, undo: () => { const r_ = M.storeOwn(localStorage, before, credit); said = r_.error ? { text: r_.error } : { text: `${m.name} is back.` }; list(); } }; list();
        });
        r.append(who, acts); return r;
      });
      const file = el('input'); file.type = 'file'; file.accept = '.json,application/json'; file.hidden = true; file.setAttribute('aria-label', 'Monster file');
      file.onchange = async () => { const f = file.files[0]; if (!f) return; said = { text: f.size > PACK_LIMITS.store ? 'That file is too big.' : await f.text().then(takeFile, () => 'That file could not be read.') }; list(); };
      const files = el('div', 'monrow'); if (own.length) files.append(button('', 'Save to a file', save)); files.append(button('', 'Add from a file', () => file.click()), file);
      body.replaceChildren(el('p', '', 'They stay on this device, and can be put on a map like any monster.'), ...(said ? [note(said.text, said.undo)] : []), top, ...rows, ...mine,
        ...(own.length ? [] : [el('p', 'dim', 'None yet. Start blank, or copy one and change it.')]), files);
      said = null; body.scrollTop = 0;
    }
    const takeFile = text => {
      let o = null; try { o = JSON.parse(text); } catch { return 'That file is not a pack.'; }
      const r = normalizePack(o); if (r.error) return r.error; if (!r.pack.monsters) return 'There are no monsters in that file.';
      const s = M.mergeOwn(localStorage, r.pack.monsters, { taken: others().map(x => x.m.name), credit: r.pack.license.attribution || '' });
      return s.error || (s.added.length ? `Added: ${s.added.join(', ')}.` : 'Those are here already.');
    };
    function save() {
      const a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify(M.ownPack(M.loadOwn(localStorage), M.ownCredit(localStorage)), null, 1)], { type: 'application/json' }));
      a.href = url; a.download = `mostly-doomed-monsters-${new Date().toISOString().slice(0, 10)}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
    const formFor = m => { let r = []; try { r = monsterInfo(m, makePacks({ ops: () => null }).packRef()).attacks; } catch {} return M.formOf(m, r); };
    function copy(m, pack) {
      const form = { ...formFor(m), name: M.freeName(m.name, taken()) }, builtin = BUILTIN_PACKS.find(p => p.id === pack);
      edit({ id: 'd' + Date.now(), editing: null, base: m, credit: builtin ? builtin.license.attribution : '', form });   // a draft once something is changed
    }

    /* the form. Typing changes d.form in place; only what changes the form's shape draws it anew */
    function edit(d) {
      back = list; title.textContent = d.editing ? `Edit ${d.editing}` : 'New monster';
      let tried = false, undo = null;   // undo: {text, form}, the last thing that was written over or taken out
      const f = () => d.form, keep = () => { putDraft(d); if (tried) show(check()); };
      const check = () => M.recordOf(f(), { taken: taken(d.editing), base: d.base });
      const errs = () => [...body.querySelectorAll('[data-err]')];
      const show = r => {
        for (const e of errs()) { const t = r.errors[e.dataset.err] || ''; e.textContent = t; e.hidden = !t; const c = e.parentElement.querySelector('input,select,textarea'); if (c) c.setAttribute('aria-invalid', String(!!t)); }
      };
      const err = k => { const s = el('small', 'err'); s.dataset.err = k; s.hidden = true; return s; };
      const input = (key, text, obj, prop, { numbers = false, max = 40, hint = '' } = {}) => {
        const i = el('input'); i.type = 'text'; i.value = obj[prop] ?? ''; i.maxLength = max; i.dataset.f = key; i.autocomplete = 'off'; if (numbers) i.inputMode = 'numeric'; if (hint) i.placeholder = hint;
        i.oninput = () => { obj[prop] = i.value; keep(); }; return label(text, i, err(key));
      };
      const select = (key, text, value, options, set) => { const s = el('select'); s.dataset.f = key; for (const [v, t] of options) s.append(new Option(t, v)); s.value = value; s.onchange = () => { set(s.value); keep(); }; return label(text, s, err(key)); };
      const check_ = (text, on, set) => { const i = el('input'); i.type = 'checkbox'; i.checked = on; i.onchange = () => { set(i.checked); keep(); }; const l = el('label', 'tick'); l.append(i, el('span', '', text)); return l; };
      const grid = (cls, ...kids) => { const g = el('div', cls); g.append(...kids); return g; };
      const change = (text, fn) => { undo = { text, form: structuredClone(d.form) }; fn(); putDraft(d); draw(); };
      const dmg = (value, extra) => [['', 'No type'], ...M.DAMAGE.map(x => [x, cap(x)]), ...(extra && !M.DAMAGE.includes(extra) ? [[extra, cap(extra)]] : [])];

      function attack(a, i) {
        const box = el('fieldset'), k = x => `atk.${i}.${x}`; box.append(el('legend', '', `Attack ${i + 1}`));
        box.append(input(k('name'), 'Attack name', a, 'name', { max: 40 }),
          grid('two', select(k('mode'), 'Kind', a.mode, [['melee', 'Melee'], ['ranged', 'Ranged'], ['both', 'Melee or thrown']], v => { a.mode = v; if (v !== 'melee' && !a.range) { a.range = '30'; a.long = a.long || '120'; } if (v !== 'ranged' && !a.reach) a.reach = '5'; setTimeout(draw); }),
            input(k('toHit'), 'To hit (+)', a, 'toHit', { max: 3 })),
          grid('two', ...(a.mode !== 'ranged' ? [input(k('reach'), 'Reach (ft)', a, 'reach', { numbers: true, max: 3 })] : []), ...(a.mode !== 'melee' ? [input(k('range'), 'Range (ft)', a, 'range', { numbers: true, max: 4 }), input(k('long'), 'Long range (ft)', a, 'long', { numbers: true, max: 4 })] : [])),
          grid('two', input(k('damage'), 'Damage dice', a, 'damage', { max: 12 }), select(k('type'), 'Damage type', a.type, dmg(a.type, a.type), v => { a.type = v; })),
          check_('A hit also asks for a saving throw', a.save, v => { a.save = v; setTimeout(draw); }));
        if (a.save) box.append(grid('two', select(k('ability'), 'Save', a.ability, M.ABILITIES.map(x => [x, ABILITY[x]]), v => { a.ability = v; }), input(k('dc'), 'DC', a, 'dc', { numbers: true, max: 2 })),
          grid('two', input(k('sdamage'), 'Damage on a failed save', a, 'sdamage', { max: 12, hint: 'none' }), select(k('stype'), 'Its type', a.stype, dmg(a.stype, a.stype), v => { a.stype = v; })),
          check_('Half damage on a success', a.half, v => { a.half = v; }));
        const x = button('', 'Remove this attack', () => change(`${a.name || 'The attack'} is taken out.`, () => { f().attacks.splice(i, 1); })); box.append(x); return box;
      }
      const chips = (key, text) => {
        const box = el('fieldset', 'chips'); box.append(el('legend', '', text));
        for (const t of M.DAMAGE) { const b = button('', cap(t), () => { const l = f()[key], on = !l.includes(t); f()[key] = on ? [...l, t] : l.filter(x => x !== t); b.setAttribute('aria-pressed', String(on)); keep(); }); b.setAttribute('aria-pressed', String(f()[key].includes(t))); box.append(b); }
        return box;
      };
      function draw() {
        const top = body.scrollTop, x = f(), types = x.type && !M.TYPES.includes(x.type) ? [...M.TYPES, x.type] : M.TYPES;
        const quick = button('', `Fill in typical numbers for CR ${x.cr}`, () => change('AC, hit points and attack numbers are filled in.', () => { d.form = M.applyQuick(f()); }));
        const more = el('details'); more.append(el('summary', '', 'Resistances and immunities'), chips('resist', 'Resists (half damage)'), chips('immune', 'Immune to'), chips('vulnerable', 'Vulnerable to (double)'));
        more.open = !!(x.resist.length || x.immune.length || x.vulnerable.length);
        const tr = el('textarea'); tr.value = x.traits; tr.rows = 4; tr.maxLength = 2000; tr.dataset.f = 'traits'; tr.oninput = () => { x.traits = tr.value; keep(); };
        const acts = el('div', 'monacts'), discard = button('', 'Discard', () => { const had = drafts().find(y => y.id === d.id); dropDraft(d.id); if (had) said = { text: 'What was typed is gone.', undo: () => { putDraft(had); list(); } }; list(); });
        const ok = button('gold', 'Save', commit); ok.dataset.save = ''; acts.append(discard, ok);
        body.replaceChildren(
          input('name', 'Name', x, 'name'),
          grid('two', select('size', 'Size', x.size, M.SIZES.map(v => [v, v]), v => { x.size = v; }), select('type', 'Type', x.type, types.map(v => [v, cap(v)]), v => { x.type = v; })),
          select('cr', 'Challenge rating', x.cr, M.CRS.map(v => [v, `CR ${v} (${M.CR_XP[v]} XP)`]), v => { x.cr = v; setTimeout(draw); }), quick,
          ...(undo ? [note(undo.text, () => { d.form = undo.form; undo = null; putDraft(d); draw(); })] : []),
          grid('two', input('ac', 'Armor Class', x, 'ac', { numbers: true, max: 2 }), input('hp', 'Hit points (or dice)', x, 'hp', { max: 12 })),
          el('h2', '', 'Speed (feet)'), grid('three', ...M.MODES.map(k => input('speed.' + k, MODE[k], x.speed, k, { numbers: true, max: 3 }))),
          el('h2', '', 'Abilities'), grid('three', ...M.ABILITIES.map(k => input('ab.' + k, ABILITY[k], x.abilities, k, { numbers: true, max: 2 }))),
          el('h2', '', 'Attacks'), ...x.attacks.map(attack), err('atk'), button('', 'Add an attack', () => change('An attack is added.', () => { f().attacks.push(M.newAttack(x.cr)); })),
          ...(x.attacks.length ? [] : [el('p', 'dim', 'With no attack it cannot hit anyone.')]),
          more, label('Traits (notes for the DM; the game does not act on them)', tr),
          check_('May turn up in random scenes', x.random !== false, v => { x.random = v; }), acts);
        body.scrollTop = top; if (tried) show(check());
      }
      function commit() {
        const r = check(); tried = true; show(r);
        if (!r.monster) { const first = errs().find(e => !e.hidden); if (first) { const det = first.closest('details'); if (det) det.open = true; first.parentElement.scrollIntoView({ block: 'center' }); const c = first.parentElement.querySelector('input,select'); if (c) c.focus(); } return; }
        const now = M.loadOwn(localStorage), at = now.findIndex(m => m.name === d.editing); if (at >= 0) now[at] = r.monster; else now.push(r.monster);
        const s = M.storeOwn(localStorage, now, d.credit);
        if (s.error) { undo = null; body.querySelector('.monacts').before(note(s.error)); return; }
        dropDraft(d.id);
        if (pick) return done(r.monster.name);
        said = { text: `${r.monster.name} is saved.` }; list();
      }
      body.scrollTop = 0; draw();
    }
    list(); backBtn.focus();
  });
}
