// Sheet pane stage 2b (phone Strip): four press-and-drag lists in place of the roll chips (docs/design/sheet-pane.md).
//   1 Attacks (attacks and their damage)   2 Spells and items (spell rows, slots, items with uses)   3 Checks (Initiative, saves, ability checks, death save; skills in a second column)
// A tap repeats the last row used in that list; a press that holds or moves opens the list above the finger, drag to a row and release to roll it.
// A release on the chip itself keeps the list open (tap a row), and so does Enter on the chip. Rows that cannot be used now stay in place, grayed, with a reason.
import { sheetRolls, slotMax, slotsLeft, slotFor, hasSlots, deathOf } from './characters.js';

export function stripBuckets(c, ref) {
  const rows = sheetRolls(c, ref), has = k => rows.filter(r => k.test(r.key));
  const hp = c.hp, atZero = !!hp && (hp.cur ?? hp.max) === 0;
  const row = (r, extra = {}) => ({ key: r.key, label: r.label, kind: r.kind, noRoll: !!r.noRoll, spell: r.spell, ...extra });
  const att = rows.filter(r => /^(atk|dmg):/.test(r.key)).map(r => row(r, { sub: r.kind === 'DAMAGE' }));
  const sp = rows.filter(r => /^(satk|sdc|sdmg):/.test(r.key)).map(r => row(r, r.spell && slotFor(c, r.spell.level) === null ? { off: 'No spell slot left' } : {}));
  const items = (c.items || []).filter(i => i.uses !== null && i.uses !== undefined).map(i => ({ key: 'item:' + i.id, kind: 'ITEM', label: `${i.name} (${i.uses})`, item: i.id, ...(i.uses === 0 ? { off: 'No uses left' } : {}) }));
  const checks = [
    ...rows.filter(r => r.kind === 'INIT').map(r => row(r)),
    ...rows.filter(r => r.kind === 'SAVE').map(r => row(r)),
    ...(atZero && rows.some(r => r.key === 'death') ? [] : [{ key: 'death', kind: 'SAVE', label: 'Death save', off: atZero ? (deathOf(c).dead ? 'Dead' : 'Stable') : 'Needs 0 HP' }]),   // the real row (sheetRolls) is there only at 0 HP and not stable or dead
    ...rows.filter(r => r.kind === 'CHECK').map(r => row(r)),
  ];
  const skills = rows.filter(r => r.kind === 'SKILL').map(r => row(r));
  return { attacks: { name: 'Attacks', cols: [att] }, spells: { name: hasSlots(c) || sp.length ? 'Spells' : 'Abilities', cols: [sp] }, items: { name: 'Items', cols: [items] }, checks: { name: 'Checks', cols: [checks, skills] } };
}

/** The last row of this list the character rolled (from the character log), else the first usable row. */
function lastOf(c, list) {
  const keys = new Set(list.map(r => r.key));
  for (const e of [...(c.log || [])].reverse()) if (e.type === 'roll' && e.data && keys.has(e.data.key)) { const r = list.find(x => x.key === e.data.key); if (r && !r.off) return r; }
  return list.find(r => !r.off) || null;
}
const usedMost = (c, list) => { const n = {}; for (const e of c.log || []) if (e.type === 'roll' && e.data && e.data.key) n[e.data.key] = (n[e.data.key] || 0) + 1; return list.filter(r => n[r.key] && !r.off).sort((a, b) => n[b.key] - n[a.key]).slice(0, 3); };

/** Build the four chips. deps: { el, ref, mode:{quick}, run(c,row,quick), ops, toast, adjust(c,'adv'|'dis') } */
export function buildStripChips(c, deps) {
  const { el, ref, run, toast, mode } = deps, B = stripBuckets(c, ref), box = el('div', 'ss-chips');
  let menu = null, hot = null, scrollTimer = 0;
  const close = () => { const was = !!menu; if (menu) { menu.remove(); menu = null; hot = null; } clearInterval(scrollTimer); document.removeEventListener('keydown', onKey, true); document.removeEventListener('pointerdown', onOutside, true); if (was && deps.closed) deps.closed(); };
  const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  const onOutside = e => { if (menu && !menu.contains(e.target) && !e.target.closest('.ss-chip')) close(); };
  const activate = (r) => { if (!r) return; if (r.off) { toast(r.off); return; } run(c, r, mode.quick); };
  function open(chip, bucket, pinned) {
    close(); const all = bucket.cols.flat();
    menu = el('div', 'ssmenu' + (bucket.cols.length > 1 ? ' two' : '')); menu.id = 'ssmenu'; menu.setAttribute('role', 'menu');
    const head = el('div', 'ssm-head'); for (const [k, t] of [['adv', 'Adv'], ['dis', 'Dis'], ['quick', '⚡ Quick']]) { const b = el('button', 'ssm-tog', t); b.type = 'button'; b.dataset.tog = k; b.setAttribute('role', 'menuitem'); const on = () => k === 'quick' ? mode.quick : !!(c.active && c.active[k]); b.setAttribute('aria-pressed', String(on())); b.classList.toggle('on', on()); b.onclick = () => { if (k === 'quick') mode.quick = !mode.quick; else deps.adjust(c, k); b.classList.toggle('on', on()); b.setAttribute('aria-pressed', String(on())); }; head.append(b); }
    menu.append(head);
    if (bucket === B.spells && hasSlots(c)) { const m = slotMax(c), l = slotsLeft(c); menu.append(el('div', 'ssm-slots', 'Slots ' + m.map((n, i) => n ? `L${i + 1} ${l[i]}/${n}` : '').filter(Boolean).join(' · '))); }
    const cols = el('div', 'ssm-cols');
    bucket.cols.forEach((list, ci) => {
      const col = el('div', 'ssm-col'); if (ci === 1) col.append(el('div', 'ssm-h', 'Skills'));
      if (ci === 0) { const top = usedMost(c, list); if (top.length) { col.append(el('div', 'ssm-h', 'Used most')); for (const r of top) col.append(item(r, true)); col.append(el('div', 'ssm-h', bucket.name)); } }
      if (!list.length) col.append(el('div', 'ssm-empty', 'Nothing here yet'));
      for (const r of list) col.append(item(r, false)); cols.append(col);
    });
    menu.append(cols); document.body.append(menu);
    const cb = chip.getBoundingClientRect(), w = Math.min(innerWidth - 12, bucket.cols.length > 1 ? 360 : 250); menu.style.width = w + 'px';
    menu.style.left = Math.max(6, Math.min(innerWidth - w - 6, cb.left + cb.width / 2 - w / 2)) + 'px'; menu.style.bottom = (innerHeight - box.getBoundingClientRect().top + 6) + 'px';
    menu.style.maxHeight = Math.max(160, box.getBoundingClientRect().top - 70) + 'px';
    if (pinned) { document.addEventListener('pointerdown', onOutside, true); } document.addEventListener('keydown', onKey, true);
  }
  function item(r, copy) {
    const b = el('button', 'ssm-item' + (r.sub ? ' sub' : '') + (r.off ? ' off' : '')); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.dataset.key = r.key; if (copy) b.dataset.copy = '1';
    b.append(el('span', '', r.label.replace(/\s*\(\d+d\d+[^)]*\)$/, ''))); if (r.off) { b.setAttribute('aria-disabled', 'true'); b.title = r.off; }
    b._row = r; b.onclick = () => { activate(r); close(); }; return b;
  }
  const under = (x, y) => { const e = document.elementFromPoint(x, y); return e && e.closest && e.closest('.ssm-item'); };
  const toggleAt = (x, y) => { const e = document.elementFromPoint(x, y); return e && e.closest && e.closest('.ssm-tog'); };
  for (const [id, bucket] of [['attacks', B.attacks], ['spells', B.spells], ['items', B.items], ['checks', B.checks]]) {
    const list = bucket.cols.flat(), last = lastOf(c, list);
    const chip = el('button', 'ss-chip'); chip.type = 'button'; chip.dataset.list = id; chip.setAttribute('aria-haspopup', 'menu');
    chip.append(el('small', '', bucket.name + ' ▴'), el('span', '', last ? last.label.replace(/\s*(attack|damage|save)?\s*\(.*\)$/i, '').replace(/\s*attack$/i, '') : 'None')); if (!list.length) chip.classList.add('off', 'empty');
    let down = null, timer = 0;
    chip.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); chip.setPointerCapture(e.pointerId); down = { x: e.clientX, y: e.clientY, opened: false, t: Date.now() }; clearTimeout(timer); timer = setTimeout(() => { if (down) { down.opened = true; open(chip, bucket, false); } }, 220); });
    chip.addEventListener('pointermove', e => { if (!down) return; if (!down.opened && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) { clearTimeout(timer); down.opened = true; open(chip, bucket, false); }
      if (!menu) return; const it = under(e.clientX, e.clientY); if (hot !== it) { if (hot) hot.classList.remove('hot'); hot = it; if (hot) hot.classList.add('hot'); }
      const col = it && it.closest('.ssm-col') || [...menu.querySelectorAll('.ssm-col')].find(cc => { const r = cc.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right; });
      clearInterval(scrollTimer); if (col) { const r = col.getBoundingClientRect(); const dy = e.clientY < r.top + 30 ? -8 : e.clientY > r.bottom - 30 ? 8 : 0; if (dy && e.clientY > r.top - 40 && e.clientY < r.bottom + 40) scrollTimer = setInterval(() => { col.scrollTop += dy; }, 30); } });
    const end = e => { clearTimeout(timer); clearInterval(scrollTimer); if (!down) return; const d = down; down = null;
      if (e.type === 'pointercancel') { close(); return; }
      if (!d.opened) { chip.dispatchEvent(new CustomEvent('pd-chip-tap', { bubbles: true })); const r = lastOf(c, list); if (r) activate(r); else toast('Nothing here yet'); return; }   /* pd-chip-tap: the pointer handlers swallow the click, so the replay recorder listens for this instead */   /* a tap: repeat the last row used from this list */
      const it = under(e.clientX, e.clientY), tg = toggleAt(e.clientX, e.clientY), onChip = chip.contains(document.elementFromPoint(e.clientX, e.clientY));
      if (tg) { tg.click(); if (menu) document.addEventListener('pointerdown', onOutside, true); return; }
      if (it) { activate(it._row); close(); return; }
      if (onChip) { document.addEventListener('pointerdown', onOutside, true); return; }   /* released where it began: the list stays open to tap a row */
      close(); };
    chip.addEventListener('pointerup', end); chip.addEventListener('pointercancel', end);
    chip.addEventListener('click', e => { if (e.detail === 0) { menu ? close() : open(chip, bucket, true); } });   /* keyboard: Enter or Space opens the list */
    box.append(chip);
  }
  box.cleanup = close; return box;
}
