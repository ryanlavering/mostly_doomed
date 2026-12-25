/* MD-23, MD-22: what is said about connections, in New game → With friends and in Join. Every sentence is about lib/game_table as it is (Trystero over public Nostr meeting points, Google's and Cloudflare's STUN, direct WebRTC, no TURN): change the words when that changes. */
export const CONN_LINE = 'Your devices talk to each other directly.';
export const CONN_MORE = 'What others can see';
export const CONN_POINTS = [
  'Everyone at your table, and anyone you send an invite to, can see your internet address, as in any direct call.',
  'Public meeting points on the internet help the devices find each other. They see internet addresses and times, not the game.',
  'To open the direct line, your device also asks Google and Cloudflare what its internet address is.',
  'Your characters and the game are kept on the devices at the table, and go only between them. There is no account and no server of ours.',
  'Some networks (offices, some phone networks) do not allow direct connections. If nobody can connect, try another Wi-Fi or a hotspot.',
];

export function connNote() {
  const make = (tag, text, cls) => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
  const box = make('div', '', 'connsay'), more = make('details'), list = make('ul'); box.dataset.connsay = '';
  list.append(...CONN_POINTS.map(x => make('li', x))); more.append(make('summary', CONN_MORE), list); box.append(make('p', CONN_LINE), more);
  return box;
}
export const CONN_CSS = `.connsay{font-size:15px;line-height:1.4;text-align:left}.connsay p{margin:0}.connsay summary{display:flex;align-items:center;gap:6px;min-height:44px;cursor:pointer;text-decoration:underline;text-underline-offset:3px}.connsay summary::after{content:'▾'}.connsay details[open] summary::after{content:'▴'}.connsay ul{margin:0;padding:0 0 4px 20px}.connsay li{margin:0 0 6px;font-size:14px}`;
