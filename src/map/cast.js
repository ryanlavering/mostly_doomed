/* MD-252: people who come back (docs/design/quests.md). Pure: what a campaign's cast is, checked, and what somebody says when the party meets them again.
   A cast member: {id, name, trade: 'a postman', look, lines: [{t, knows?: [facts the party has], feels?}], safe?: nobody can kill them, heir?: {name, trade, look, says}: who takes their part when they die}.
   They remember one of three things: the party helped them, left them in trouble, or promised something and did not do it. */
import { inThe } from './people.js';
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : '', list = v => Array.isArray(v) ? v : [];
export const FEELS = ['helped', 'harmed', 'lied'], CAST_ID = /^[a-z0-9-]{1,16}$/, CAST_MOST = 12, LINES_MOST = 12;
/** {cast: [...]} when it is sound, else {why}. `facts`: the ids of the campaign's facts. */
export function cleanCast(l, facts = []) {
  const out = [], bad = why => ({ why }); if (list(l).length > CAST_MOST) return bad('too many people in the cast');
  for (const p of list(l)) {
    const id = isObj(p) && CAST_ID.test(p.id) ? p.id : ''; if (!id) return bad('somebody in the cast without an id'); if (out.some(x => x.id === id)) return bad(`two people called ${id}`);
    const who = o => ({ name: str(o.name, 20), trade: str(o.trade, 24), look: str(o.look, 140) }), me = who(p); if (!me.name || !me.trade) return bad(`${id}: without a name or a trade`);
    const lines = []; for (const x of list(p.lines).slice(0, LINES_MOST)) { const t = str(isObj(x) && x.t, 200), knows = list(x && x.knows); if (!t) return bad(`${id}: a line without words`); if (knows.some(k => !facts.includes(k))) return bad(`${id}: a line that waits for a fact there is not`); if (x.feels !== undefined && !FEELS.includes(x.feels)) return bad(`${id}: a feeling nobody knows`); lines.push({ t, ...(knows.length ? { knows } : {}), ...(x.feels ? { feels: x.feels } : {}) }); }
    const h = isObj(p.heir) ? { ...who(p.heir), says: str(p.heir.says, 200) } : null; if (h && (!h.name || !h.trade || !h.says)) return bad(`${id}: an heir without a name, a trade or a word to say`);
    if (!h && p.safe !== true) return bad(`${id}: can die, and nobody takes the part`);
    out.push({ id, ...me, lines, ...(p.safe === true ? { safe: true } : {}), ...(h ? { heir: h } : {}) });
  }
  return { cast: out };
}
export const fullName = p => `${p.name}, ${p.trade}`.slice(0, 40);
/** The next thing a cast member has to say: {t, i}, or null. `said`: the lines heard already. One about what the party did comes before any other; else the first new one of the latest stage they have reached, and never one from a stage that is past. */
export function nextLine(p, { known = new Set(), feels = '', said = [] } = {}) {
  const all = list(p.lines).map((x, i) => ({ ...x, i })), past = Math.max(-1, ...said.filter(i => all[i] && !all[i].feels)), key = x => (x.knows || []).join(), fit = all.filter(x => !said.includes(x.i) && (x.feels ? x.feels === feels : x.i > past) && (x.knows || []).every(k => known.has(k)));
  const plain = fit.filter(x => !x.feels), x = fit.filter(y => y.feels).at(-1) || plain.find(y => key(y) === key(plain.at(-1))); return x ? { t: x.t, i: x.i } : null;
}
/* What the small ones say: people the party has freed, left behind, or had a quest from. {in} = where that was, 'in the cave'. */
export const SMALL = {
  helped: ['It is you! I still tell everybody about that day {in}. In my version I am much braver. Please do not correct me. Here, this is for you.', 'I have named my dog after you. All of you. Calling him in takes a while. Take this, I owe you that much.', 'Since that night {in} I sleep with the lamp on, but I do sleep. I kept this for you, in case you were alive. And you are!',
    'You again! I bet my cousin that you would last a month. I have won, so this half is yours.', 'They asked me who got me out of trouble {in}. I drew them a picture. It is not a good likeness, but you have lovely hats. Take this.', 'I said I would pay you back, and everybody laughed. Who is laughing now? Well, they are. But here you go.'],
  harmed: ['You looked right at me {in}. Then you left. I got out with a spoon. It took a while. I still have the spoon.', 'Oh, now you have time for me? Back then, {in}, you were in such a hurry.', 'I am not angry about that day {in}. I have only told everyone I know, and written a song about it. It has a chorus.'],
  lied: ['You said you would do it. I stood at the window for days. People thought I was a painting.', 'I told everybody that you would come. “They are heroes,” I said. I had to move house.', 'A promise is a promise, they say. They have not met you, then. Good day.'],
};
/** What one of the small ones says now: {t, i}, or null when it has all been said. Thanks twice at most, a grudge once. */
export function smallLine(feels, at, said = [], rng = Math.random) {
  const l = SMALL[feels]; if (!l || said.length >= (feels === 'helped' ? 2 : 1)) return null; const left = l.map((_, i) => i).filter(i => !said.includes(i)), i = left[Math.floor(rng() * left.length)]; return { t: l[i].replaceAll('{in}', inThe(at)), i };
}
/** What somebody the party knows says when they are in trouble (again). */
export const TROUBLE = ['Not a word, please. I know how this looks. I also know how it looked last time.', 'We have to stop meeting like this. Could you start with my left hand? It itches.', 'I told them that you would come. They laughed, and then they doubled the guard. Sorry about that.'];
/** A story map with its people as they are now: whoever has died is played by the heir. `now(castId)`: {name, look} or null. */
export function withCast(m, now) {
  const as = f => { const p = f.cast && now(f.cast); return p ? { ...f, name: p.name, look: p.look || f.look } : f; }; return { ...m, folk: m.folk.map(as), beats: m.beats.map(b => ({ ...b, do: b.do.map(s => s.come ? { ...s, come: as(s.come) } : s) })) };
}
