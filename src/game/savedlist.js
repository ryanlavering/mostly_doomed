// MD-100: the Saved games screen. One row for each game: Play, and behind the three dots a name, a file and Delete.
import { el, button } from './icons.js';
import { all, load, rename, remove, fileOf, addFile, BIGGEST } from './saves.js';

const when = at => { const d = new Date(at), today = new Date().toDateString() === d.toDateString(); return today ? `today, ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }); };
const many = (n, u) => `${n} ${u}${n === 1 ? '' : 's'}`, titleOf = r => r.name || r.place || 'A game';
export function download(text, r) { const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.href = url; a.download = `mostly-doomed-${titleOf(r).normalize('NFKD').replace(/[^\w -]/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'game'}-${new Date(r.at).toISOString().slice(0, 10)}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000); }

export function savedList({ body, flow, count, playing }) {
  let open = '', sure = '', said = '';
  const act = async fn => { try { await fn(); } catch (e) { console.warn('saved games', e); said = 'That did not work. Try again.'; } draw(); };
  async function draw() {
    const list = await all(); if (!body.isConnected) return; count(list.length); const now = playing(), nodes = [];
    nodes.push(el('p', 'savehint', now ? `Playing now: ${now}. It is put aside here when you play another one.` : 'New game puts the game you are playing here.'));
    for (const r of list) {
      const row = el('div', 'saverow'), text = el('div', 'savetext'), acts = el('div', 'saveacts'); row.dataset.save = r.id;
      text.append(el('b', '', titleOf(r)), el('small', '', `${r.copy ? 'Saved copy, ' : ''}${when(r.at)}${r.name && r.place ? ` · ${r.place}` : ''}`), el('small', '', r.party.map(n => n.split(' ')[0]).join(', ') || 'No party yet'), el('small', '', `Level ${r.level} · ${many(r.maps, 'map')} · ${many(r.fights, 'fight')} won`));
      const play = button('gold', 'Play', async () => { play.disabled = true; play.textContent = 'Loading…'; const x = await load(flow.table(), r.id).catch(e => { console.warn('load game', e); return { error: 'That did not work. Try again.' }; }); if (x && x.error) { said = x.error; draw(); } });
      const more = button('', '⋯', () => { open = open === r.id ? '' : r.id; sure = ''; draw(); }); more.setAttribute('aria-label', `More for ${titleOf(r)}`); more.setAttribute('aria-expanded', String(open === r.id)); acts.append(play, more); row.append(text, acts);
      if (open === r.id) {
        const box = el('div', 'savemore'), name = el('input'); name.type = 'text'; name.maxLength = 60; name.value = r.name; name.placeholder = r.place || 'A name'; name.setAttribute('aria-label', 'Name of this game'); const keep = () => act(async () => { await rename(r.id, name.value.trim()); open = ''; }); name.onkeydown = e => { if (e.key === 'Enter') keep(); };
        box.append(name, button('', 'Save name', keep), button('', 'Save to a file', () => act(async () => { download(await fileOf(r.id), r); said = 'Keep that file to yourself: whoever has it can play this game as you.'; })),
          sure === r.id ? button('danger', 'Really delete', () => act(async () => { await remove(r.id); open = sure = ''; })) : button('', 'Delete', () => { sure = r.id; draw(); }));
        row.append(box);
      }
      nodes.push(row);
    }
    if (said) { const p = el('p', 'preason', said); p.setAttribute('role', 'status'); nodes.push(p); said = ''; }
    const file = el('input'); file.type = 'file'; file.accept = '.json,application/json'; file.hidden = true; file.onchange = () => act(async () => { const f = file.files[0]; if (!f) return; const x = f.size > BIGGEST ? { error: 'That file is too big for a saved game.' } : await addFile(await f.text()); said = x.error || `${titleOf(x.rec)} is in the list.`; });
    nodes.push(button('', 'Add from a file', () => file.click()), file); body.replaceChildren(...nodes);
  }
  draw();
}
