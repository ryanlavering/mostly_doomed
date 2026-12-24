// A character form left before it was done (MD-45): what was typed stays, and there is a way back to it (the bar over the map, the party screen, My characters).
// The form's own elements are kept, so nothing is drawn anew. A half-made character also outlives a reload, as values; changes to a finished one do not.
const KEY = 'md.halfmade', MOST = 20;
const typed = cr => ['name', 'species', 'cls', 'background', 'ac'].some(k => String(cr[k] ?? '').trim()) || Object.keys(cr.scores || {}).length > 0 || (cr.level || 1) > 1;
const plain = v => !!v && typeof v === 'object' && !Array.isArray(v);

/** `root`: where charui draws; `open()` shows the panel, `scroller()` is what scrolls. `use(chars)` hands over what mountCharacters gave. */
export function makeHalf({ root, open, setTitle, store = localStorage }) {
  const held = new Map();   // id -> {mode: 'create'|'edit', cr, nodes, title, top}
  const waits = new Map();   // id -> what to do once that character is made and the panel closes
  let chars = null, dirty = false, last = '';
  for (const ev of ['input', 'change']) root.addEventListener(ev, () => { dirty = true; });
  root.addEventListener('click', e => { if (e.target instanceof Element && e.target.closest('.ch-form button') && !e.target.closest('.ch-acts')) dirty = true; });   // a chip or a die on the form
  const find = id => chars.ops.find(id);
  const making = id => { const c = find(id); return !!c && !c.class; };
  const tidy = () => { for (const [id, h] of held) if (!find(id) || (h.mode === 'create' && find(id).class)) held.delete(id); };
  const write = more => {
    tidy(); const out = [...held, ...(more || [])].filter(([id]) => making(id)).slice(-MOST).map(([id, h]) => ({ id, mode: h.mode, ...(h.cr ? { cr: h.cr } : {}) }));
    try { if (out.length) store.setItem(KEY, JSON.stringify(out)); else store.removeItem(KEY); } catch {}
  };
  /** The form on screen as it would be held, or null when there is nothing to keep. */
  function now() {
    const v = chars.view, c = v.id && find(v.id); if (!c) return null;
    if (v.mode === 'create' && !c.class && v.cr && typed(v.cr)) return { mode: 'create', cr: v.cr };
    if (v.mode === 'edit' && (dirty || !c.class)) return { mode: 'edit' };
    return null;
  }
  /** The panel closes: hold the form, and tell who waits for a character that is now made. */
  function leave() {
    const v = chars.view, id = v.id, c = id && find(id), h = now();
    if (h) { let top = 0; for (let n = root; n; n = n.parentElement) top = Math.max(top, n.scrollTop); held.delete(id); held.set(id, { ...h, nodes: [...root.childNodes], title: h.mode === 'create' ? 'New character' : `Edit ${c.name}`, top }); last = id; }
    else if (c && v.mode === 'create' && !c.class) chars.ops.remove(id);   // nothing was typed: no empty character stays behind
    if (h || v.mode === 'create' || v.mode === 'edit') { v.cr = null; v.mode = 'list'; v.id = null; }
    dirty = false; write();
    for (const [w, fn] of [...waits]) { if (find(w) && (making(w) || held.has(w))) continue; waits.delete(w); if (find(w)) fn(w); }
  }
  /** charui is about to show `mode` of `id`: true when the form left there came back instead. */
  function resume(mode, id) {
    dirty = false; const h = held.get(id); if (!h || !find(id)) return false;
    if (mode !== h.mode && !(mode === 'sheet' && making(id))) return false;
    held.delete(id); const v = chars.view; v.cr = h.cr || null;
    if (!h.nodes) { chars.go(h.mode, id); dirty = true; return true; }
    v.mode = h.mode; v.id = id; v.sub = 'sheet'; v.panel = null; v.editItem = null; root.replaceChildren(...h.nodes); setTitle(h.title); dirty = true;
    for (let n = root; n; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && h.top) { n.scrollTop = h.top; break; }
    return true;
  }
  /** Back to the form of `id`. `then(id)` is called when it is finished and closed. */
  function goOn(id, then) { const h = held.get(id); if (!h || !find(id)) return false; if (then) waits.set(id, then); open(); return resume(h.mode, id); }
  const nameOf = (id, h) => (h.cr && String(h.cr.name || '').trim()) || (h.nodes && h.mode === 'edit' && (h.nodes.map(n => n.querySelector && n.querySelector('#chname')).find(Boolean) || {}).value) || find(id).name;
  /** What was left: [{id, name, making}]; `making`: the character is not made yet, else changes that are not saved. */
  const list = () => { tidy(); return [...held].map(([id, h]) => ({ id, name: nameOf(id, h), making: making(id) })); };
  /** The form left last on this visit, for the bar over the map. */
  const bar = () => { tidy(); const h = held.get(last); return h && h.nodes ? { title: making(last) ? (h.cr && String(h.cr.name || '').trim()) || 'New character' : `Edit ${nameOf(last, h)}`, go: () => goOn(last) } : null; };
  function use(x) {
    chars = x;
    try { const l = JSON.parse(store.getItem(KEY) || '[]'); if (Array.isArray(l)) for (const r of l.slice(-MOST)) if (plain(r) && ['create', 'edit'].includes(r.mode) && find(r.id) && !find(r.id).class && (r.mode === 'edit' || (plain(r.cr) && plain(r.cr.scores)))) held.set(r.id, { mode: r.mode, cr: r.mode === 'create' ? r.cr : undefined }); } catch {}
    const keep = () => { const h = now(); write(h ? [[chars.view.id, h]] : []); };   // the page may be gone after this
    addEventListener('pagehide', keep); document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });
  }
  return { use, leave, resume, goOn, list, bar, wait: (id, fn) => { waits.set(id, fn); } };
}
