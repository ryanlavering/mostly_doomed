/* sheet-pane stage 4: the DM look-up view in the Sheet tab. A small read-mostly stat block for one tracker creature (or a find box).
   Pure DOM: main.js passes the row, what it knows about it, and the callbacks. */
export function trackerLine(init, name) {
  const rows = (init && init.rows) || []; if (!rows.length) return '';
  const turn = rows[init.turn] || rows[0], next = rows[(rows.indexOf(turn) + 1) % rows.length];
  const here = rows.findIndex(r => r.name === name);
  return `Round ${init.round} · ${turn.name}'s turn` + (next && next !== turn ? ` · next: ${next.name}` : '') + (here >= 0 ? ` · #${here + 1} of ${rows.length}` : '');
}

/** Chooser shared by the look-up view: groups "Play as" (bag characters) and "Look up" (tracker creatures). */
export function chooserSelect(el, { chars, creatures, current, onChar, onCreature }) {
  const sel = el('select', 'ch-pick lk-pick'); sel.id = 'lkchooser'; sel.setAttribute('aria-label', 'Switch character or look-up');
  const g = (label, items, key) => { if (!items.length) return; const og = document.createElement('optgroup'); og.label = label; for (const x of items) { const o = el('option', '', x.name); o.value = key + ':' + x.id; if (key === 'k' && x.name === current) o.selected = true; og.append(o); } sel.append(og); };
  g('Play as', chars, 'c'); g('Look up', creatures.map(n => ({ id: n, name: n })), 'k');
  sel.onchange = () => { const [k, ...r] = sel.value.split(':'), v = r.join(':'); (k === 'c' ? onChar : onCreature)(v); };
  return sel;
}

export function renderLookup(root, el, d) {
  root.replaceChildren(); root.dataset.name = d.row ? d.row.name : '';
  const bar = el('div', 'ch-bar lk-bar'), back = el('button', 'ch-back', '‹'); back.type = 'button'; back.id = 'lkback'; back.setAttribute('aria-label', 'Back to the tracker'); back.onclick = d.onBack;
  const t = el('span', 'ch-t ch-switch', d.row ? d.row.name : 'Look up'); t.append(el('span', 'ch-caret', ' ▾'), d.chooser); bar.append(back, t); root.append(bar);
  if (d.find !== undefined) { return drawFind(root, el, d); }
  if (!d.row) { root.append(el('div', 'ch-hint', 'Nothing to look up. Add creatures to the tracker in the Log tab.')); return; }
  const r = d.row, facts = el('div', 'lk-facts'); facts.id = 'lkfacts';
  if (d.hp) facts.append(el('span', 'lk-fact' + (d.hp.cur <= d.hp.max / 4 ? ' low' : ''), `HP ${d.hp.cur}/${d.hp.max}`));
  if (d.ac !== undefined) facts.append(el('span', 'lk-fact', 'AC ' + d.ac));
  if (r.dead) facts.append(el('span', 'lk-fact low', 'Down'));
  for (const c of d.conds || []) facts.append(el('span', 'lk-fact cond', c));
  if (d.cover) facts.append(el('span', 'lk-fact cond', d.cover));
  if (d.mon) { const m = d.mon, bits = [[m.size, m.type].filter(Boolean).join(' '), m.cr ? 'CR ' + m.cr : '', m.speed].filter(Boolean).join(' · '); if (bits) facts.append(el('span', 'lk-fact dim', bits)); }
  root.append(facts);
  const pos = el('div', 'ch-hint lk-pos'); pos.id = 'lkpos'; pos.textContent = trackerLine(d.init, r.name); root.append(pos);
  const links = el('div', 'ch-acts lk-links');
  const tr = el('button', 'linkbtn', '‹ Tracker'); tr.type = 'button'; tr.id = 'lktracker'; tr.onclick = d.onBack; links.append(tr);
  if (d.charName) { const pl = el('button', 'linkbtn', 'Play as ' + d.charName); pl.type = 'button'; pl.id = 'lkplay'; pl.onclick = d.onPlayAs; links.append(pl); }
  { const mk = (t, id, label, fn) => { const b = el('button', 'linkbtn', t); b.type = 'button'; b.id = id; b.setAttribute('aria-label', label); b.onclick = fn; return b; };   // touch has no [ ] keys: step buttons, and the turn button so a round never leaves this view
    links.append(mk('‹ Prev', 'lkprev', 'Previous creature in the tracker', () => d.onStep(-1)), mk('Next ›', 'lknext', 'Next creature in the tracker', () => d.onStep(1)), mk('Next turn ▸', 'lknextturn', 'End this turn and look up whose turn is next', d.onNextTurn)); }
  root.append(links);
  if (d.mon && d.attacks && d.attacks.length) {
    root.append(el('div', 'ch-lbl', 'Actions'));
    for (const a of d.attacks) {
      const row = el('div', 'ch-roll lk-act'); row.dataset.key = 'lk/' + a.label;
      const nm = el('span', 'ch-rl', a.label), hit = el('button', 'btn lk-hit', `${a.hit.replace('d20', '')} to hit`), dmg = el('button', 'btn lk-dmg', a.dmg + (a.type ? ' ' + a.type : ''));
      hit.type = dmg.type = 'button'; hit.onclick = () => d.onRoll(a.label + ' to hit', a.hit); dmg.onclick = () => d.onRoll(a.label + ' damage', a.dmg); hit.setAttribute('aria-label', `Roll ${a.label} to hit`); dmg.setAttribute('aria-label', `Roll ${a.label} damage`);
      row.append(nm, hit, dmg); root.append(row);
    }
    if (d.mon.abilities) {   // DM ease: a monster's saves and checks are one tap (no proficiency data in the pack, so a save is the ability modifier)
      root.append(el('div', 'ch-lbl', 'Saves and checks')); const ab = el('div', 'lk-abil'); ab.id = 'lkabil';
      for (const k of ['str', 'dex', 'con', 'int', 'wis', 'cha']) { const sc = d.mon.abilities[k]; if (sc === undefined) continue; const m = Math.floor(sc / 2 - 5), t = (m >= 0 ? '+' : '') + m, b = el('button', 'btn lk-ab', ''); b.type = 'button'; b.dataset.ab = k; b.append(el('small', '', k.toUpperCase()), document.createTextNode(' ' + t)); b.setAttribute('aria-label', `Roll ${k.toUpperCase()} ${t} (check or save)`); b.onclick = () => d.onRoll(k.toUpperCase() + ' check or save', 'd20' + (m ? t : '')); ab.append(b); }
      root.append(ab);
    }
  } else if (d.pcActions && d.pcActions.length) {   // a player character: its weapon attacks, rolled through the sheet (every switch and feature counts)
    root.append(el('div', 'ch-lbl', 'Actions'));
    for (const a of d.pcActions) {
      const row = el('div', 'ch-roll lk-act'); row.dataset.key = 'pc/' + a.hitKey;
      const nm = el('span', 'ch-rl', a.label), hit = el('button', 'btn lk-hit', a.dc !== undefined ? `Save DC ${a.dc}` : `${a.bonus >= 0 ? '+' : ''}${a.bonus} to hit`); hit.type = 'button'; hit.onclick = () => d.onSheetRoll(a.hitKey); hit.setAttribute('aria-label', a.dc !== undefined ? `Cast ${a.label}: save DC ${a.dc}` : `Roll ${a.label} to hit`); row.append(nm, hit);
      if (a.dmgKey) { const dmg = el('button', 'btn lk-dmg', a.dmg); dmg.type = 'button'; dmg.onclick = () => d.onSheetRoll(a.dmgKey); dmg.setAttribute('aria-label', `Roll ${a.label} damage`); row.append(dmg); }
      root.append(row);
    }
  } else if (!d.charName) root.append(el('div', 'ch-hint', 'No stat block for this one. Add a monster from a pack in the Log tab to get its actions here.'));
  if (d.hist && d.hist.length) { root.append(el('div', 'ch-lbl', 'Recent')); const h = el('div', 'ch-chips'); h.id = 'lkhist'; for (const n of d.hist) { const b = el('button', 'ch-chip', n); b.type = 'button'; b.onclick = () => d.onCreature(n); h.append(b); } root.append(h); }
}

function drawFind(root, el, d) {
  const q = el('input'); q.type = 'text'; q.id = 'lkfind'; q.placeholder = 'Find a creature or character'; q.setAttribute('aria-label', 'Find a creature or character'); q.value = d.find; q.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { const f = list()[0]; if (f) f.go(); } if (e.key === 'Escape') d.onBack(); };
  const res = el('div', 'lk-res'); res.id = 'lkres';
  const list = () => { const t = q.value.trim().toLowerCase(); return d.names.filter(n => !t || n.name.toLowerCase().includes(t)).slice(0, 12); };
  const show = () => { res.replaceChildren(); for (const n of list()) { const b = el('button', 'ch-chip', n.name + (n.kind === 'c' ? ' (character)' : '')); b.type = 'button'; b.onclick = n.go; res.append(b); } if (!res.children.length) res.append(el('small', '', 'Nothing found')); };
  q.oninput = show; root.append(q, res); show(); setTimeout(() => q.focus(), 0);
}
