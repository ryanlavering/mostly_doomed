/* MD-200 (owner, 2026-12-30): "Report a bug" in the menu, the same setup as Pretty Dice (PD-248, PD-480). A plain link opens the short form on GitHub in a new tab; nothing is sent from here.
   Debug info is optional: the state every device of this table has (so nothing hidden is in it: the DM's own map and monsters' secrets are not), without ids of people or the table. Typed names are replaced unless the person says otherwise. */
const FORM = 'https://github.com/ryanlavering/mostly_doomed/issues/new', FMT = 'md-debug/1', Z = 'md1z:';
/** Plain JSON up to here, gzip and base64 above: the text of a report on GitHub holds 65,536 characters. */
export const LIMIT = 60000;
const errors = [];
const note = m => { errors.push(String(m || 'unknown').slice(0, 300)); if (errors.length > 5) errors.shift(); };
if (typeof addEventListener === 'function') { addEventListener('error', e => note(e.message)); addEventListener('unhandledrejection', e => note(e.reason && e.reason.message || e.reason)); }

/** The names somebody typed: [[name, what stands for it]], whole names and first names. */
export function typedNames(view) {
  const g = view.game || {}, out = [], seen = new Set(), add = (n, as) => { const s = String(n || '').trim(); for (const x of [s, s.split(/\s+/)[0]]) if (x.length > 1 && !seen.has(x.toLowerCase())) { seen.add(x.toLowerCase()); out.push([x, as]); } };
  Object.values(g.cards || {}).forEach((c, i) => add(c.card && c.card.name, `Hero${i + 1}`)); (view.members || []).forEach((m, i) => add(m.name, `Player${i + 1}`)); return out.sort((a, b) => b[0].length - a[0].length);
}
/** What goes into the report. `hide`: ids that must not be in it, whatever happens (the table's own). Pure. */
export function debugState(view, { anon = true, app = {}, hide = [] } = {}) {
  const uids = [...new Set([...(view.members || []).map(m => m.uid), (view.game || {}).dm].filter(Boolean))], swaps = [...hide.filter(x => typeof x === 'string' && x.length > 3).map(x => [x, '(left out)']), ...uids.map((u, i) => [u, `P${i + 1}`])], names = anon ? typedNames(view) : [];
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), re = names.length ? new RegExp(`(?<![\\p{L}\\p{N}_])(?:${names.map(([n]) => esc(n)).join('|')})(?![\\p{L}\\p{N}_])`, 'giu') : null, by = new Map(names.map(([n, a]) => [n.toLowerCase(), a]));
  const text = s => { for (const [a, b] of swaps) if (s.includes(a)) s = s.split(a).join(b); return re ? s.replace(re, m => by.get(m.toLowerCase()) || m) : s; };
  const walk = v => typeof v === 'string' ? text(v) : Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [text(k), walk(x)])) : v;
  return walk({ fmt: FMT, app, anon, people: (view.members || []).length, state: view.game });
}
const pipe = async (bytes, s) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer());
export async function pack(x) {
  const json = JSON.stringify(x); if (json.length <= LIMIT || typeof CompressionStream === 'undefined') return json;
  const z = await pipe(new TextEncoder().encode(json), new CompressionStream('gzip')); let s = ''; for (let i = 0; i < z.length; i += 0x8000) s += String.fromCharCode(...z.subarray(i, i + 0x8000)); return Z + btoa(s);
}
/** For whoever reads the report. */
export async function unpack(text) {
  let s = String(text || '').trim(); if (s.startsWith(Z)) s = new TextDecoder().decode(await pipe(Uint8Array.from(atob(s.slice(Z.length)), c => c.charCodeAt(0)), new DecompressionStream('gzip')));
  const x = JSON.parse(s); if (!x || x.fmt !== FMT) throw new Error('This is not debug info of this game'); return x;
}
function appNow(t, isDM) {
  const g = t.view().game, ua = (navigator.userAgent.match(/(Firefox|Edg|CriOS|Chrome|Version)\/[\d.]+/) || ['unknown'])[0], touch = matchMedia('(pointer:coarse)').matches;
  return { version: window.__PD_BUILD || 'dev', rules: g.rules || 'standard', role: isDM ? 'runs the game' : 'player', where: g.enc ? `fight, round ${g.enc.round || 0}` : g.map ? 'on the map' : 'no map yet', screen: `${innerWidth}x${innerHeight}, ${touch ? 'touch' : 'mouse'}`, browser: ua, errors: [...errors] };
}
export const formLink = (app, copied) => FORM + '?' + new URLSearchParams({ template: 'bug.yml', context: [`Version: ${app.version}`, `Rules: ${app.rules}`, `Role: ${app.role}`, `Where: ${app.where}`, `Screen: ${app.screen}`, `Browser: ${app.browser}`, `Debug info: ${copied ? 'copied, paste it below' : 'not included'}`].join('\n') });

let box = null;
/** The sheet; one piece while it is open, so the game's redraws leave it alone. `open` false: forget it. */
export function bugSheet({ t, isDM, $, open }) {
  if (!open) { box = null; return []; } if (box) return [box];
  const app = appNow(t, isDM), said = $('p', { class: 'hint', role: 'status', 'data-bugsaid': '' }), go = $('a', { class: 'mi buggo', href: formLink(app, false), target: '_blank', rel: 'noopener', 'data-bugopen': '' }, 'Open the form on GitHub');
  const kb = s => Math.max(1, Math.round(s.length / 1024)) + ' KB', anon = $('input', { type: 'checkbox', checked: true }), copy = $('button', { type: 'button', class: 'mi', 'data-bugcopy': '' }, 'Copy debug info'), save = $('button', { type: 'button', class: 'mi', 'data-bugsave': '' }, 'Save as a file');
  const tell = x => { said.textContent = x; if (x) said.scrollIntoView({ block: 'nearest' }); };
  let text = '';   // made ahead: a phone only lets a page copy in the very moment of the tap
  const make = async () => { copy.disabled = save.disabled = true; const m = t.meta || {}; text = await pack(debugState(t.view(), { anon: anon.checked, app, hide: [m.roomId, m.password, m.tableId, m.founder, m.inviter] })); copy.disabled = save.disabled = false; };
  anon.checked = true; anon.onchange = () => { said.textContent = ''; go.href = formLink(app, false); make(); }; make();
  copy.onclick = async () => { try { await navigator.clipboard.writeText(text); go.href = formLink(app, true); tell(`Copied (${kb(text)}). Paste it into the form under Debug info.${text.length > 60000 ? ' It is too long for the form: save it as a file and attach that.' : ''}`); } catch { tell('Copying is blocked here. Save it as a file and attach that to the form.'); } };
  save.onclick = () => { const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.href = url; a.download = 'mostly-doomed-debug.txt'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); tell(`Saved (${kb(text)}). Attach it to the form.`); };
  box = $('div', { class: 'bugbox' }, $('p', {}, 'A short form opens in a new tab. Nothing is sent from here.'), go, $('h4', {}, 'Debug info (optional)'), $('p', {}, 'What is on the table right now, so the problem can be seen again. Reports on GitHub are public. Nothing hidden from the players is in it, and no invite.'),
    $('label', { class: 'bugrow' }, anon, 'Replace the names of characters and players'), $('div', { class: 'menulist' }, copy, save), said);
  return [box];
}
export const BUG_CSS = `
#tabledrawer .bugbox{display:flex;flex-direction:column;gap:10px;font-size:15px;line-height:21px}#tabledrawer .bugbox p,#tabledrawer .bugbox h4{margin:0}#tabledrawer .bugbox .buggo{box-sizing:border-box;justify-content:center;background:#6aa7ff;color:#0b1220;font-weight:700;text-decoration:none}
#tabledrawer .bugrow{display:flex;align-items:center;gap:10px;min-height:44px}#tabledrawer .bugrow input{width:22px;height:22px;flex:none}#tabledrawer .bugbox .mi{justify-content:center}`;
