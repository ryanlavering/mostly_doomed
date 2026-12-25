// Monster files of your own (MD-45), on the About screen beside the licence of the built-in rules. The file format: docs/monster-packs.md. Kept on this device only.
import { el, button } from './icons.js';
import { normalizePack, loadUserPacks, saveUserPack, removeUserPack, PACK_LIMITS, REF_SECTIONS } from '../packs.js';
import { BUILTIN_PACKS } from '../packref.js';
import { OWN_ID, mergeOwn, loadOwn } from '../monsters.js';
import { openMonsters } from './monsterbox.js';

const LISTS = [['monsters', 'monster'], ...Object.keys(REF_SECTIONS).map(k => [k, REF_SECTIONS[k].label.toLowerCase()])];
const holds = p => LISTS.filter(([k]) => p[k]).map(([k, one]) => `${p[k].length} ${p[k].length === 1 ? one : k === 'monsters' ? 'monsters' : k === 'magicItems' ? 'magic items' : k}`).join(', ') || 'rules';
/** Read the text of a file and keep the pack. Returns {pack, dropped} or {error}. */
export function takePack(text, storage) {
  let o = null; try { o = JSON.parse(text); } catch { return { error: 'That file is not a pack.' }; }
  const r = normalizePack(o); if (r.error) return r;
  if (r.pack.id === OWN_ID) {   // MD-27: a saved copy of one's own never replaces them; its monsters come in beside
    const taken = [...BUILTIN_PACKS, ...loadUserPacks(storage).filter(p => p.id !== OWN_ID)].flatMap(p => (p.monsters || []).map(m => m.name));
    const s = mergeOwn(storage, r.pack.monsters || [], { taken, credit: r.pack.license.attribution || '' }); return s.error ? s : r;
  }
  const s = saveUserPack(storage, r.pack, BUILTIN_PACKS.map(p => p.id)); return s.error ? s : r;
}
export function packBox() {
  const box = el('div', 'packbox'); let said = '';
  const draw = () => {
    const pick = el('input'); pick.type = 'file'; pick.accept = '.json,application/json'; pick.hidden = true; pick.setAttribute('aria-label', 'Monster pack file');
    pick.onchange = async () => {
      const f = pick.files[0]; if (!f) return;
      const r = f.size > PACK_LIMITS.store ? { error: 'That file is too big.' } : await f.text().then(t => takePack(t, localStorage), () => ({ error: 'That file could not be read.' }));
      said = r.error ? r.error + (/[.)]$/.test(r.error) ? '' : '.') : `${r.pack.name} is in: ${holds(r.pack)}.${r.dropped.length ? ` ${r.dropped.length} entries could not be read.` : ''}`; draw();
    };
    const rows = loadUserPacks(localStorage).filter(p => p.id !== OWN_ID).map(p => {   // one's own have their screen
      const row = el('div', 'lbrow'), who = el('span'), b = button('', 'Remove', () => { removeUserPack(localStorage, p.id); said = `${p.name} is removed.`; draw(); }); b.setAttribute('aria-label', `Remove ${p.name}`);
      who.append(el('b', '', p.name), el('small', '', `${holds(p)} · ${p.license.name}`)); if (p.license.attribution) who.append(el('small', '', p.license.attribution)); row.append(who, b); return row;
    });
    const n = loadOwn(localStorage).length, mine = button('gold', n ? `Your monsters (${n})` : 'Your monsters', () => openMonsters().then(draw)); mine.dataset.mine = '';
    const note = el('p', '', said); note.setAttribute('role', 'status'); note.hidden = !said;
    box.replaceChildren(el('p', '', 'Make your own monsters here on the phone.'), mine, el('p', '', 'Add monsters of your own from a file. They turn up in new scenes and in the map editor, and stay on this device.'), ...rows, button('', 'Add a monster pack', () => pick.click()), pick, note);
  };
  draw(); return box;
}
