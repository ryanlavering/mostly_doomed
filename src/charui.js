// Characters tab of the bag panel (spike stage 3, docs/design/characters-spike.md, mock-ups 1 to 3): the store ops, the card list, the Sheet view and the edit form.
// Everything draws into one container; the bag, save and DOM helpers come in through mountCharacters so this file knows nothing about the rest of the app.
import { ABILITIES, ABILITY_NAMES, HIT_DICE, LIMITS, SHEETS, ALIGNMENT_NAMES, ALIGNMENT_LINES, normalizeCharacter, newCharacter, scoreOf, modOf, profOf, levelOf, levelUpReady, passivePerception, initiativeBonus,
  skillLevel, saveProficient, sheetRolls, signed, CLASS_RULES, classRules, proficiencyReport, BACKGROUND_EXTRA, SAVE_EXTRA } from './characters.js';
import { TRAITS } from './traits.js';

/* The store: every change to a character goes through here so it is validated, logged when it should be, and saved. */
export function makeCharOps({ getBag, save, slug, uniqueId, uniqueName }) {
  let seq = 0;
  const list = () => getBag().characters;
  const find = id => list().find(c => c.id === id) || null;
  const put = (id, next) => { const k = list().findIndex(c => c.id === id); list()[k] = next; save(); };
  return {
    list, find,
    create(name, system = '5e') {
      const c = newCharacter(uniqueName(list().map(x => x.name), String(name || '').trim().slice(0, LIMITS.name) || 'New character'), system);
      c.id = uniqueId(slug(c.name, 'character'), new Set(list().map(x => x.id)));
      list().push(c); save(); return c.id;
    },
    /** Apply a patch (a key set to undefined is removed). The result is validated as a whole; an invalid result changes nothing and returns the reasons. */
    edit(id, patch) {
      const cur = find(id); if (!cur) return { ok: false, errors: ['No such character'] };
      const next = { ...structuredClone(cur), ...structuredClone(patch) };
      for (const k of Object.keys(patch)) if (patch[k] === undefined) delete next[k];
      const r = normalizeCharacter(next);
      if (!r || r.dropped.length) return { ok: false, errors: r ? r.dropped : ['Not a valid character'] };
      put(id, r.character); return { ok: true };
    },
    rename(id, name) { name = String(name || '').trim().slice(0, LIMITS.name); const c = find(id); if (!c || !name) return false; return this.edit(id, { name: uniqueName(list().filter(x => x !== c).map(x => x.name), name) }).ok; },
    remove(id) { const k = list().findIndex(c => c.id === id); if (k < 0) return false; list().splice(k, 1); for (const st of getBag().sets) if (st.character === id) delete st.character; save(); return true; },
    move(id, to) { const a = list(), k = a.findIndex(c => c.id === id); if (k < 0) return false; to = Math.max(0, Math.min(a.length - 1, to)); const [x] = a.splice(k, 1); a.splice(to, 0, x); save(); return true; },
    /** The one writer of character log lines. Newest last; the oldest fall off past the cap. */
    event(id, type, text, data) {
      const c = find(id); if (!c) return null;
      const e = { id: 'e' + Date.now().toString(36) + (seq++).toString(36), t: Date.now(), type, text: String(text).slice(0, 500), ...(data !== undefined ? { data } : {}) };
      c.log = [...(c.log || []), e].slice(-LIMITS.log); save(); return e;
    },
  };
}

const initials = c => (c.class ? c.class[0] : c.name[0] || '?').toUpperCase();
const hue = id => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };

/** Mount the tab into `root`. Returns {render, ops, view}. */
export function mountCharacters({ root, getBag, save, el, slug, uniqueId, uniqueName, setTitle, rollRow = () => false, confirmDelete = n => confirm(`Delete ${n}?`) }) {
  const ops = makeCharOps({ getBag, save, slug, uniqueId, uniqueName });
  const view = { mode: 'list', id: null };
  const go = (mode, id = null) => { view.mode = mode; view.id = id; render(); };
  const btn = (txt, cls, fn) => { const b = el('button', 'btn ' + (cls || ''), txt); b.type = 'button'; b.onclick = fn; return b; };
  const pill = (label, value, extra) => { const p = el('span', 'ch-q' + (extra ? ' ' + extra : '')); if (label) p.append(el('b', '', label)); p.append(document.createTextNode(value)); return p; };

  function quickPills(c) {
    const l1 = el('div', 'ch-qs'), l2 = el('div', 'ch-qs');
    if (c.hp) { const p = pill('HP', `${c.hp.cur ?? c.hp.max}/${c.hp.max}`, 'hp'); const f = el('i'); f.style.width = Math.max(0, Math.min(100, 100 * (c.hp.cur ?? c.hp.max) / c.hp.max)) + '%'; p.prepend(f); l1.append(p); }
    if (typeof c.ac === 'number') l1.append(pill('AC', c.ac));
    l1.append(pill('Init', signed(initiativeBonus(c))));
    l2.append(pill('Prof', signed(profOf(c))), pill('Perc', passivePerception(c)));
    if (levelUpReady(c)) l2.append(pill('XP', `level ${levelOf(c) + 1} ready`, 'on'));
    return [l1, l2];
  }

  function list() {
    const cs = ops.list(); setTitle(`${cs.length} character${cs.length === 1 ? '' : 's'}`);
    const top = el('div', 'ch-top'); top.append(btn('+ Add character', 'pri', () => { const id = ops.create('New character'); go('edit', id); }));
    const cards = cs.map(c => {
      const card = el('div', 'ch-card'); card.dataset.id = c.id; card.tabIndex = 0; card.setAttribute('role', 'button');
      const d = el('div', 'ch-die', initials(c)); d.style.background = `radial-gradient(circle at 35% 30%, hsl(${hue(c.id)} 70% 75%), hsl(${hue(c.id)} 55% 40%) 70%)`;
      const body = el('div', 'ch-body'), nm = el('div', 'ch-nm', c.name);
      nm.append(el('small', '', [c.species, c.class, `lvl ${levelOf(c)}`].filter(Boolean).join(' · ')));
      body.append(nm, ...quickPills(c));
      card.append(d, body, el('span', 'ch-go', '›')); card.onclick = () => go('sheet', c.id);
      card.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go('sheet', c.id); } };
      return card;
    });
    root.replaceChildren(top, ...(cards.length ? cards : [el('p', 'ch-empty', 'No characters yet. Add one to keep stats, sheet rolls and traits in the bag.')]));
  }

  function bar(title, back, ...right) { const b = el('div', 'ch-bar'), bk = el('button', 'ch-back', '‹'); bk.type = 'button'; bk.setAttribute('aria-label', 'Back'); bk.onclick = back; b.append(bk, el('span', 'ch-t', title), ...right); return b; }

  function sheet(c) {
    setTitle(c.name);
    const wrap = el('div', 'ch-sheet');
    if (c.hp || typeof c.ac === 'number') { const r = el('div', 'ch-qs ch-top2'); if (c.hp) { const p = pill('HP', `${c.hp.cur ?? c.hp.max} / ${c.hp.max}`, 'hp wide'); const f = el('i'); f.style.width = Math.max(0, Math.min(100, 100 * (c.hp.cur ?? c.hp.max) / c.hp.max)) + '%'; p.prepend(f); r.append(p); } if (typeof c.ac === 'number') r.append(pill('AC', c.ac, 'wide2')); wrap.append(r); }
    const stats = el('div', 'ch-stats');
    for (const a of ABILITIES) { const t = el('div', 'ch-stat'); t.dataset.ab = a; const v = c.stats && c.stats[a], bonus = v && typeof v === 'object' ? (v.bonus || 0) : 0;
      t.append(el('small', '', a), el('b', '', scoreOf(c, a)), el('u', '', bonus ? `${v.base}${signed(bonus)}` : ' '), el('i', '', signed(modOf(c, a)))); stats.append(t); }
    const chips = el('div', 'ch-chips'); chips.append(el('span', 'ch-chip', `Prof ${signed(profOf(c))}`));
    if (c.alignment) { const a = el('span', 'ch-chip', ALIGNMENT_NAMES[c.alignment]); a.title = ALIGNMENT_LINES[c.alignment]; chips.append(a); }
    for (const id of c.traits || []) { const tr = TRAITS[id]; const t = el('span', 'ch-chip trait', tr ? tr.name : id); if (tr) t.title = tr.summary; chips.append(t); }
    wrap.append(stats, chips);
    const own = getBag().sets.filter(s => s.character === c.id);
    if (own.length) { wrap.append(el('div', 'ch-lbl', `${c.name}'s sets`)); for (const s of own) { const r = el('div', 'ch-row'); r.append(el('div', 'ch-grow', s.name)); wrap.append(r); } }
    wrap.append(el('div', 'ch-lbl', `From ${c.name}'s sheet`));
    for (const r of sheetRolls(c)) {
      const row = el('div', 'ch-row go'); row.dataset.key = r.key; row.tabIndex = 0; row.setAttribute('role', 'button'); row.title = 'Set the dice out on the mat';
      const zap = el('button', 'ch-zap', '⚡'); zap.type = 'button'; zap.title = 'Quick roll'; zap.setAttribute('aria-label', 'Quick roll ' + r.label);
      zap.onclick = e => { e.stopPropagation(); rollRow(c.id, r.key, 'quick'); };
      row.onclick = () => rollRow(c.id, r.key, 'mat'); row.onkeydown = e => { if (e.target === row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); rollRow(c.id, r.key, 'mat'); } };
      row.append(el('span', 'ch-tag ' + r.kind, r.kind), el('div', 'ch-grow', r.label), el('span', 'ch-bonus', signed(r.bonus)), zap); wrap.append(row); }
    root.replaceChildren(bar(c.name, () => go('list'), btn('Edit', '', () => go('edit', c.id))), wrap);
  }

  function edit(c) {
    setTitle('Edit ' + c.name);
    const f = el('div', 'ch-form'), errs = el('div', 'ch-errs'); errs.setAttribute('role', 'alert');
    const field = (label, input) => { const l = el('label', 'ch-field'); l.append(el('span', '', label), input); f.append(l); return input; };
    const num = (v, lo, hi, w) => { const i = el('input'); i.type = 'number'; i.min = lo; i.max = hi; i.inputMode = 'numeric'; if (v !== undefined && v !== null) i.value = v; if (w) i.className = w; return i; };
    const text = (v, max) => { const i = el('input'); i.type = 'text'; i.maxLength = max; i.value = v || ''; return i; };
    const name = field('Name', text(c.name, LIMITS.name)); name.id = 'chname';
    // Class: pick from the standard 5e list or write your own (a datalist); one class only for now (owner 2026-12-11)
    const CLASS_DIE = Object.fromEntries(Object.entries(CLASS_RULES).map(([k, r]) => [k, r.die]));
    const cls = field('Class', text(c.class, 40)); cls.id = 'chclass';
    // a styled list in the page's own look (a native datalist popup cannot be styled): the arrow opens it, a pick fills the field, typing still works
    // a styled list in the page's own look (a native datalist popup cannot be styled): the arrow opens it, a pick fills the field, typing still works
    const combo = (input, options, label) => { const cw = el('div', 'ch-combo'), pop = el('div', 'ch-pop'), arrow = el('button', 'ch-arrow', '\u25BE'); arrow.type = 'button'; arrow.setAttribute('aria-label', label); pop.hidden = true;
      input.parentNode.insertBefore(cw, input); cw.append(input, arrow, pop); input.placeholder = 'Pick or type'; input.autocomplete = 'off';
      for (const k of options) { const o = el('button', 'ch-opt', k); o.type = 'button'; o.onclick = () => { input.value = k; pop.hidden = true; input.dispatchEvent(new Event('change')); }; pop.append(o); }
      arrow.onclick = () => { pop.hidden = !pop.hidden; }; input.addEventListener('focus', () => { pop.hidden = true; }); };
    // "Species" is the 2024 Player's Handbook's word for what earlier editions called race; write-in is always allowed
    const SPECIES = ['Aasimar', 'Dragonborn', 'Dwarf', 'Elf', 'Gnome', 'Goliath', 'Halfling', 'Human', 'Orc', 'Tiefling', 'Half-Elf', 'Half-Orc'];
    const BACKGROUNDS = ['Acolyte', 'Artisan', 'Charlatan', 'Criminal', 'Entertainer', 'Farmer', 'Folk Hero', 'Guard', 'Guide', 'Hermit', 'Merchant', 'Noble', 'Outlander', 'Sage', 'Sailor', 'Scribe', 'Soldier', 'Urchin', 'Wayfarer'];
    const species = field('Species', text(c.species, 40)); species.id = 'chspecies'; combo(species, SPECIES, 'Standard species');
    const background = field('Background', text(c.background, 40)); background.id = 'chbackground'; combo(background, BACKGROUNDS, 'Standard backgrounds');
    combo(cls, Object.keys(CLASS_DIE), 'Standard classes');
    const lvl = field('Level', num(levelOf(c), 1, 20)); lvl.id = 'chlevel';
    const ac = field('Armor class', num(c.ac, 0, 40)); ac.id = 'chac';
    const hp = field('Max HP', num(c.hp && c.hp.max, 1, 9999)); hp.id = 'chhp';
    const hd = el('select'); hd.id = 'chhd'; hd.append(new Option('none', '')); for (const d of HIT_DICE) hd.append(new Option('d' + d, d)); hd.value = c.hitDie || ''; field('Hit die', hd);
    cls.addEventListener('change', () => { const d = CLASS_DIE[cls.value.trim()]; if (d) hd.value = String(d); });   // a standard class sets the hit die (owner 2026-12-11); a write-in class leaves it alone
    const grid = el('div', 'ch-statgrid'); const base = {}, bonus = {};
    for (const a of ABILITIES) { const v = c.stats && c.stats[a], b = typeof v === 'number' ? v : (v && v.base) || 10, x = v && typeof v === 'object' ? (v.bonus || 0) : 0;
      const cell = el('div', 'ch-sg'); cell.append(el('small', '', ABILITY_NAMES[a].slice(0, 3)));
      base[a] = num(b, 1, 40); base[a].id = 'chb-' + a; bonus[a] = num(x || '', -20, 20); bonus[a].id = 'chx-' + a; bonus[a].placeholder = '+0'; bonus[a].setAttribute('aria-label', a + ' bonus'); base[a].setAttribute('aria-label', a + ' base');
      cell.append(base[a], bonus[a]); grid.append(cell); }
    f.append(el('div', 'ch-lbl', 'Scores: base, then optional bonus'), grid);
    const skills = { ...((c.proficient && c.proficient.skills) || {}) }, saves = new Set((c.proficient && c.proficient.saves) || []), traits = new Set(c.traits || []);
    const repaints = []; const chipRow = (title, items, on, tap, cls2) => { f.append(el('div', 'ch-lbl', title)); const row = el('div', 'ch-chips'); for (const it of items) { const ch = el('button', 'ch-chip'); ch.type = 'button'; ch.dataset.k = it.k; const paint = () => { const s = on(it.k); ch.className = 'ch-chip' + (s ? ' trait' : '') + (cls2 && cls2(it.k) ? ' locked' : ''); ch.textContent = it.label + (s === 2 ? ' (expert)' : ''); ch.setAttribute('aria-pressed', !!s); }; ch.onclick = () => { const refused = tap(it.k) === false; repaints.forEach(r => r()); if (!refused) refreshRules(); }; paint(); repaints.push(paint); row.append(ch); } f.append(row); };
    const sh = SHEETS[c.system || '5e'];
    // Standard rules (owner 2026-12-11): for a standard class the saves come from the class and skills are limited (class picks plus background extras); the switch turns it all off for a free pick.
    const ruleRow = el('label', 'ch-field'); const ruleBox = el('input'); ruleBox.type = 'checkbox'; ruleBox.id = 'chrules'; ruleBox.checked = !c.freeform; ruleRow.append(el('span', '', 'Standard rules'), ruleBox);
    const ruleNote = el('div', 'ch-hint'); ruleNote.id = 'chrulenote'; f.append(ruleRow, ruleNote);
    const rules = () => (ruleBox.checked ? classRules(cls.value) : null);
    const refreshRules = () => { const r = rules(); ruleRow.hidden = !classRules(cls.value);
      if (!r) { ruleNote.textContent = classRules(cls.value) ? 'Off: pick any skills and saves.' : 'Write-in class: pick any skills and saves.'; return; }
      const rep = proficiencyReport(r, skills, [...saves]);
      ruleNote.textContent = `${cls.value.trim()}: ${rep.picked} of ${rep.limit} skills (${r.pick} from the class${r.skills ? ' list, shown bold' : ', any'}, ${BACKGROUND_EXTRA} from a background); saves ${r.saves.join(' and ')} come from the class, ${SAVE_EXTRA} more from a race or feat.`; };
    const classSkill = k => { const r = rules(); return !!r && !!r.skills && r.skills.includes(k); };
    const applyClass = () => { const r = rules(); if (r) { const keep = [...saves].filter(a => !r.saves.includes(a)).slice(0, SAVE_EXTRA); saves.clear(); r.saves.forEach(a => saves.add(a)); keep.forEach(a => saves.add(a)); } repaints.forEach(q => q()); refreshRules(); };
    cls.addEventListener('change', applyClass); ruleBox.onchange = applyClass;
    chipRow('Proficient skills (tap again for expertise)', Object.keys(sh.skills).map(k => ({ k, label: k })), k => skills[k] || 0, k => { const n = ((skills[k] || 0) + 1) % 3, before = skills[k]; if (n) skills[k] = n; else delete skills[k]; const r = rules();
      if (r && n === 1 && proficiencyReport(r, skills, [...saves]).problems.some(p => /skills/.test(p))) { if (before) skills[k] = before; else delete skills[k]; ruleNote.textContent = `Not allowed: ${k} would break the ${cls.value.trim()} limits. Switch Standard rules off to pick freely.`; ruleNote.classList.add('warn'); setTimeout(() => ruleNote.classList.remove('warn'), 2500); return false; } },
      k => classSkill(k));
    chipRow('Saving throws', ABILITIES.map(k => ({ k, label: k })), k => saves.has(k), k => { const r = rules(); if (r && r.saves.includes(k)) return; if (saves.has(k)) { saves.delete(k); return; } if (r && [...saves].filter(a => !r.saves.includes(a)).length >= SAVE_EXTRA) { ruleNote.textContent = `Only ${SAVE_EXTRA} save beyond the class pair; untick the extra one first.`; return; } saves.add(k); },
      k => { const r = rules(); return !!r && r.saves.includes(k); });
    chipRow('Traits', Object.entries(TRAITS).map(([k, t]) => ({ k, label: t.name })), k => traits.has(k), k => { traits.has(k) ? traits.delete(k) : traits.add(k); });
    refreshRules();
    const save1 = () => {
      const patch = { name: name.value.trim() || c.name, class: cls.value.trim() || undefined, species: species.value.trim() || undefined, background: background.value.trim() || undefined, level: +lvl.value || 1, ac: ac.value === '' ? undefined : +ac.value,
        hitDie: hd.value ? +hd.value : undefined, hp: hp.value === '' ? undefined : { max: +hp.value, cur: Math.min(c.hp && c.hp.cur !== undefined ? c.hp.cur : +hp.value, +hp.value) },
        stats: Object.fromEntries(ABILITIES.map(a => [a, +bonus[a].value ? { base: +base[a].value, bonus: +bonus[a].value } : { base: +base[a].value }])),
        proficient: { skills, saves: [...saves] }, traits: [...traits], freeform: ruleBox.checked ? undefined : true };
      const r = ops.edit(c.id, patch);
      if (!r.ok) { errs.replaceChildren(...r.errors.map(e => el('div', '', e))); return; }
      go('sheet', c.id);
    };
    const del = btn('Delete', 'danger', () => { if (confirmDelete(c.name)) { ops.remove(c.id); go('list'); } });
    const acts = el('div', 'ch-acts'); acts.append(del, btn('Cancel', '', () => go('sheet', c.id)), btn('Save', 'pri', save1));
    f.append(errs, acts);
    root.replaceChildren(bar('Edit ' + c.name, () => go('sheet', c.id)), f);
  }

  function render() {
    const c = view.id && ops.find(view.id);
    if (view.mode !== 'list' && !c) { view.mode = 'list'; view.id = null; }
    if (view.mode === 'list') list(); else if (view.mode === 'edit') edit(c); else sheet(c);
  }
  return { render, ops, view, go };
}
