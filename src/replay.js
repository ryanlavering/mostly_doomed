// Step trail recorder and target grammar (docs/design/replay-and-audit.md, step 2). Off by default: no listeners and no buffer until start().
// A step is { t, k, tgt, v?, weak? }: k is tap | fill | select | key | scroll | resize | roll | cell (a map tap, v = [x, y] in cells). Targets are named, in order: #id, role:Name@scope, row:key.
const GENERATED = /\d{3,}|^[a-z]{1,2}\d+$/i;
export const RING = 500;

const authoredId = e => e && e.id && !GENERATED.test(e.id) ? e.id : '';
const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
/** Digits that are data ("HP 14/22", "3 / 4") are cut back to the label: the name stops at the first token containing a digit, unless that is the whole name. */
export function cleanName(s) {
  const t = norm(s); if (!t) return '';
  const words = t.split(' '), i = words.findIndex(w => /\d/.test(w));
  return i > 0 ? words.slice(0, i).join(' ').replace(/[:·,-]+$/, '').trim() || t : t;
}
export function roleOf(e) {
  const r = e.getAttribute && e.getAttribute('role'); if (r) return r;
  const tag = e.tagName.toLowerCase();
  if (tag === 'button') return 'button'; if (tag === 'a') return e.hasAttribute('href') ? 'link' : 'generic'; if (tag === 'select') return 'combobox'; if (tag === 'textarea') return 'textbox';
  if (tag === 'input') { const t = (e.type || 'text').toLowerCase(); return t === 'checkbox' ? 'checkbox' : t === 'radio' ? 'radio' : t === 'number' ? 'spinbutton' : t === 'range' ? 'slider' : t === 'button' || t === 'submit' ? 'button' : 'textbox'; }
  return 'generic';
}
export function nameOf(e) {
  const a = e.getAttribute('aria-label'); if (a) return cleanName(a);
  if (e.labels && e.labels.length) return cleanName(e.labels[0].textContent);
  const by = e.getAttribute('aria-labelledby'); if (by) { const l = document.getElementById(by.split(' ')[0]); if (l) return cleanName(l.textContent); }
  return cleanName(e.textContent) || cleanName(e.title) || cleanName(e.placeholder);
}
/** The nearest ancestor with an authored id or a data-key, as a scope string. */
export function scopeOf(e) {
  for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { if (p.dataset && p.dataset.key) return 'row:' + p.dataset.key; const id = authoredId(p); if (id) return '#' + id; }
  return '';
}
const INTERACTIVE = 'button,a[href],input,select,textarea,[role=button],[role=tab],[role=checkbox],[role=link],summary,label,[data-key]';
/** An element's stable target, or a weak CSS path when it has no usable name. Returns { tgt, weak? }. */
export function targetFor(el0) {
  let e = el0 && el0.closest ? el0.closest(INTERACTIVE) || el0 : el0; if (!e || !e.tagName) return null;
  if (e.tagName === 'LABEL' && e.control) e = e.control;
  const id = authoredId(e); if (id) return { tgt: '#' + id };
  if (e.dataset && e.dataset.key) return { tgt: 'row:' + e.dataset.key };
  const role = roleOf(e), name = nameOf(e), scope = scopeOf(e);
  if (name) { const t = `${role}:${name}${scope ? '@' + scope : ''}`, all = candidates(role, name, scope); const n = all.indexOf(e); return { tgt: all.length > 1 && n >= 0 ? `${t}[${n + 1}]` : t }; }
  const path = []; for (let p = e; p && p !== document.body && path.length < 6; p = p.parentElement) { const i = authoredId(p); if (i) { path.unshift('#' + i); break; } const sib = [...(p.parentElement ? p.parentElement.children : [])].filter(x => x.tagName === p.tagName); path.unshift(p.tagName.toLowerCase() + (sib.length > 1 ? `:nth-of-type(${sib.indexOf(p) + 1})` : '')); }
  return { tgt: 'css:' + path.join(' > '), weak: true };
}
function scopeRoot(scope) { if (!scope) return document; if (scope.startsWith('#')) return document.getElementById(scope.slice(1)); if (scope.startsWith('row:')) return document.querySelector(`[data-key="${CSS.escape(scope.slice(4))}"]`); return null; }
function candidates(role, name, scope) {
  const root = scopeRoot(scope); if (!root) return [];
  return [...root.querySelectorAll('*')].filter(e => e.tagName !== 'OPTION' && roleOf(e) === role && nameOf(e) === name && scopeOf(e) === scope);
}
/** The element a target names, or null: the player and the runner both use this. */
export function resolveTarget(tgt) {
  if (!tgt) return null;
  if (tgt.startsWith('#')) return document.getElementById(tgt.slice(1));
  if (tgt.startsWith('row:')) return document.querySelector(`[data-key="${CSS.escape(tgt.slice(4))}"]`);
  if (tgt.startsWith('css:')) { try { return document.querySelector(tgt.slice(4)); } catch { return null; } }
  const m = /^([a-z]+):(.*?)(?:@((?:#|row:).+?))?(?:\[(\d+)\])?$/.exec(tgt); if (!m) return null;
  const all = candidates(m[1], m[2], m[3] || ''); return all[(m[4] ? +m[4] : 1) - 1] || null;
}

/** The recorder. start() adds capture-phase listeners; stop() removes them. steps() is a copy of the ring. */
export function createRecorder() {
  let on = false, buf = [], t0 = 0, snapFn = null, startSnap = null; const timers = new Map(); const SHORTCUTS = new Set(['r', 'h', 'f1', 'g', '[', ']', '/']);
  const push = s => { buf.push({ t: Math.round(performance.now() - t0), ...s }); if (buf.length > RING) buf.shift(); };
  const fromEl = (k, e, extra) => { const r = targetFor(e); if (r) push({ k, tgt: r.tgt, ...(r.weak ? { weak: true } : {}), ...extra }); };
  const onChipTap = e => fromEl('tap', e.target);   // a tap on a Strip chip (the chip's pointer handlers leave no click)
  const onMapTap = e => { const c = e.target, d = e.detail || {}; if (!Number.isInteger(d.x) || !Number.isInteger(d.y)) return; const r = targetFor(c); if (r) push({ k: 'cell', tgt: r.tgt, ...(r.weak ? { weak: true } : {}), v: [d.x, d.y] }); };   // a tap on a map cell (v5.2e): the cell, not the pixel
  const onClick = e => { if (e.target && (e.target.id === 'stage' || (e.target.dataset && e.target.dataset.map))) return; fromEl('tap', e.target); };
  const onChange = e => { const t = e.target; if (!t || !t.tagName) return; if (t.tagName === 'SELECT') fromEl('select', t, { v: t.value }); else if (t.type === 'checkbox' || t.type === 'radio') fromEl('tap', t); else { const last = buf[buf.length - 2]; if (buf.length && last && last.k === 'fill' && last.enter && last.v === t.value && buf[buf.length - 1].k === 'key') return; fromEl('fill', t, { v: t.value }); } };
  const onKey = e => { const k = e.key.toLowerCase();
    if (k === 'enter' && e.target && /^(input)$/i.test(e.target.tagName) && e.target.type !== 'checkbox') {   // Enter commits a field (the quick roll box, tracker forms): the final value first, then the key
      const r = targetFor(e.target); if (r) { push({ k: 'fill', tgt: r.tgt, ...(r.weak ? { weak: true } : {}), v: e.target.value, enter: true }); push({ k: 'key', tgt: r.tgt, v: 'Enter' }); } return; } if ((SHORTCUTS.has(k) && !e.ctrlKey && !e.metaKey && !/^(input|textarea|select)$/i.test((e.target && e.target.tagName) || '')) || ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y'))) push({ k: 'key', v: (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + e.key }); };
  const onScroll = e => { const t = e.target; if (!t || t === document || !t.id) return; clearTimeout(timers.get(t)); timers.set(t, setTimeout(() => { const r = targetFor(t); if (r) push({ k: 'scroll', tgt: r.tgt, v: Math.round(t.scrollTop) }); }, 250)); };
  const onResize = () => push({ k: 'resize', v: [innerWidth, innerHeight] });
  const api = {
    get on() { return on; },
    start(fn) { if (on) return api; on = true; t0 = performance.now(); if (fn) { snapFn = fn; try { startSnap = fn(); } catch { startSnap = null; } } document.addEventListener('click', onClick, true); document.addEventListener('pd-chip-tap', onChipTap, true); document.addEventListener('pd-map-tap', onMapTap, true); document.addEventListener('change', onChange, true); document.addEventListener('keydown', onKey, true); document.addEventListener('scroll', onScroll, true); addEventListener('resize', onResize); return api; },
    stop() { if (!on) return api; on = false; document.removeEventListener('click', onClick, true); document.removeEventListener('pd-chip-tap', onChipTap, true); document.removeEventListener('pd-map-tap', onMapTap, true); document.removeEventListener('change', onChange, true); document.removeEventListener('keydown', onKey, true); document.removeEventListener('scroll', onScroll, true); removeEventListener('resize', onResize); for (const t of timers.values()) clearTimeout(t); timers.clear(); return api; },
    clear() { buf = []; t0 = performance.now(); if (snapFn) { try { startSnap = snapFn(); } catch { startSnap = null; } } return api; },
    /** The bag and screen as they were when the trail began, so the steps can be replayed from there. */
    startSnapshot() { return startSnap; },
    steps() { return buf.map(s => ({ ...s })); },
    weak() { return [...new Set(buf.filter(s => s.weak).map(s => s.tgt))]; },
    noteRoll(info) { if (on) push({ k: 'roll', ...info }); },
  };
  return api;
}
