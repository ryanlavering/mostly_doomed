/* PD-475: one table per device. The table session is stored, so a second page of this browser would pick it up too. A page that opens while another
   one holds the table lets go of it and offers to move it here. A BroadcastChannel carries it. */
const CHANNEL = 'md-table-page';
/** Under the tests' loopback net two tabs are two devices, unless ?onetable says otherwise. */
export const onePageOn = search => !/[?&]tablenet=loopback/.test(search) || /[?&]onetable/.test(search);
const mute = { getItem: () => null, setItem() {}, removeItem() {} };

export function watchPages(table, { away, back }) {
  if (typeof BroadcastChannel === 'undefined') return;
  const bc = new BroadcastChannel(CHANNEL), me = Math.random().toString(36).slice(2);
  let waiting = 0;
  /* out of the room without leaving the table: the stored session stays for the page that takes it */
  const letGo = async () => {
    for (let i = 0; i < 50 && table.active && !table.uid; i++) await new Promise(r => setTimeout(r, 100));   // a resume still connecting
    if (!table.active) return;
    table.persistNow();
    const kept = table.storage; table.storage = mute;
    try { await table.forget(); } finally { table.storage = kept; }
  };
  const resume = async () => { clearTimeout(waiting); waiting = 0; back(); try { await table.resume(); } catch (e) { console.error(e); } };
  const take = () => { bc.postMessage({ t: 'take', from: me }); waiting = setTimeout(resume, 1500); };   // nobody answers: that page is gone
  bc.onmessage = async ({ data: m }) => {
    if (!m || m.from === me || (m.to && m.to !== me)) return;
    if (m.t === 'who' && table.active) bc.postMessage({ t: 'held', from: me, to: m.from });
    else if (m.t === 'held') { away(take); await letGo(); }
    else if (m.t === 'take' && table.active) { away(take); await letGo(); bc.postMessage({ t: 'freed', from: me, to: m.from }); }
    else if (m.t === 'freed' && waiting) await resume();
  };
  bc.postMessage({ t: 'who', from: me });
}
