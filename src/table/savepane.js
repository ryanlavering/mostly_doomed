/* MD-281 (owner, 2027-01-01): "Add a 'Save game' button somewhere that doesn't need to quit the current one." In the foot of the DM's menu. The game page does the saving (src/game/saves.js) and hands it over as `flow`. */
const clock = at => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
let box = null;
/** The sheet; one piece while it is open, so the game's redraws leave it alone. */
export function saveSheet({ $, flow, open }) {
  if (!open || !flow) { box = null; return []; } if (box) return [box];
  const said = $('p', { class: 'hint', role: 'status', 'data-savesaid': '' }), all = [];
  const act = (label, attr, cls, run) => { const b = $('button', { type: 'button', class: 'mi ' + cls, [attr]: '', onclick: async () => { for (const x of all) x.disabled = true; said.textContent = 'Saving…'; try { said.textContent = await run(); } catch (e) { console.warn('save game', e); said.textContent = 'That did not work. The game goes on; nothing was changed.'; } for (const x of all) x.disabled = false; } }, label); all.push(b); return b; };
  const keep = act('Save game', 'data-savenow', 'primary', async () => { const { at, was } = await flow.save(); return `Saved at ${clock(at)}${was ? `, in place of the copy from ${clock(was)}` : ''}.`; });
  const file = act('Save to a file', 'data-savefile', '', async () => { await flow.saveFile(); return 'The file is made. Keep it to yourself: whoever has it can play this game as you.'; });
  box = $('div', { class: 'savebox' }, $('p', {}, 'The game goes on. The copy waits under Saved games on the start screen, and stays there when you play it.'), keep, $('p', {}, 'A file can be taken to another device, or kept somewhere safe.'), file, said);
  return [box];
}
export const SAVE_CSS = `
#tabledrawer .savebox{display:flex;flex-direction:column;gap:10px;font-size:15px;line-height:21px}#tabledrawer .savebox p{margin:0}#tabledrawer .savebox .mi{justify-content:center}`;
