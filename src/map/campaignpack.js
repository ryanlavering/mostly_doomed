/* MD-254: a campaign travels as one file, a pack (docs/design/quests.md, "Where campaigns live"). Pure.
   Three lines: MDPACK1; the header in plain text as JSON {id, title, teaser, by, version}; the rest, scrambled.
   The scrambling keeps honest people from reading the plot by accident. It is no lock: whoever has this file can undo it. */
const MARK = 'MDPACK1', isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
export const PACK_MOST = 400000;
const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : '';
/** A stream of bytes from the campaign's id. */
function* stream(id) { let a = 2166136261; for (const c of id) a = Math.imul(a ^ c.codePointAt(0), 16777619); for (;;) { a = Math.imul(a ^ (a >>> 15), 2246822519) + 1831565813 | 0; yield (a >>> 11) & 255; } }
const scramble = (bytes, id) => { const s = stream(id); return bytes.map(b => b ^ s.next().value); };
export function cleanHead(h) { const id = isObj(h) && str(h.id, 40), title = isObj(h) && str(h.title, 60); return id && /^[a-z0-9-]+$/.test(id) && title ? { id, title, teaser: str(h.teaser, 160), by: str(h.by, 60), version: Math.max(1, h.version | 0) } : null; }
export function packCampaign(j) {
  const head = cleanHead(j); if (!head) return ''; const bytes = scramble(new TextEncoder().encode(JSON.stringify(j)), head.id); let s = ''; for (const b of bytes) s += String.fromCharCode(b);
  return [MARK, JSON.stringify(head), btoa(s).replace(/.{1,120}/g, '$&\n')].join('\n');
}
/** {head, data} of the text of a pack, or null when it is none. What is in `data` is still to be checked (storymap.js). */
export function unpackCampaign(text) {
  if (typeof text !== 'string' || text.length > PACK_MOST) return null; const [mark, head, ...rest] = text.split(/\r?\n/); if (mark !== MARK) return null;
  try { const h = cleanHead(JSON.parse(head)), data = JSON.parse(new TextDecoder().decode(scramble(Uint8Array.from(atob(rest.join('')), c => c.charCodeAt(0)), h.id))); return isObj(data) && data.id === h.id ? { head: h, data } : null; } catch { return null; }
}
