/* MD-279: the story so far as the party's diary: the record (chronicle.js) told in sentences, by "we", with the names marked. Pure: the same rows make the same words, so a page that is drawn again reads as it did.
   diaryOf(rows, {known}) = blocks in order, each with `i`, the number of the row it begins at:
     {t: 'day', i, title, sub, sum: [[kind, words]]}          a day or a night, and what it came to
     {t: 'p', i, first?, s: [{i, p: [text or [mark, name]]}]}  sentences; mark: who, place, foe, find
     {t: 'clue', i, text, from, at, end?}                      what was learnt of a story; its end
     {t: 'fight', i, fight, how: 'won'|'fled'|'lost'|'on', tail, rounds: [{r, s}]}       how a fight came out; its rounds to open
     {t: 'known', i, list: [clues]}                            what the others knew before this device came
     {t: 'death', i, name, is, when}
   Left out on purpose: spells, doors, walks, body loot, trade: the log has them. Docs: docs/design/chronicle.md. */
import { fateOf, fightOf } from './account.js';
import { tableOf } from '../map/scenetables.js';

const AWAY = / got away$|crept by, and nobody noticed/;
const DAY = 86400, H = 3600, DUSK = 18, DAWN = 5;
const SMALL = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], ONES = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth'], TENS = ['', '', 'twent', 'thirt', 'fort', 'fift', 'sixt', 'sevent', 'eight', 'ninet'];
export const count = n => SMALL[n] || String(n);
/** 21 → "twenty-first"; from a hundred on "day 104". */
export const ordinal = n => n < 20 ? ONES[n] : n > 99 ? '' : n % 10 ? `${TENS[Math.floor(n / 10)]}y-${ONES[n % 10]}` : `${TENS[n / 10]}ieth`;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1), low = s => s.charAt(0).toLowerCase() + s.slice(1);
const a = w => `${/^[aeiou]/i.test(w) ? 'an' : 'a'} ${w}`, dot = s => /[.!?…”]$/.test(s) ? s : s + '.';
const BY = { mummy: 'mummies', wolf: 'wolves', thief: 'thieves', elf: 'elves', dwarf: 'dwarves', man: 'men', woman: 'women', mouse: 'mice', ox: 'oxen', calf: 'calves', deer: 'deer', sheep: 'sheep', spawn: 'spawn', sahuagin: 'sahuagin', fish: 'fish' };
/** "Giant Rat" → "giant rats", "Swarm of Bats" → "swarms of bats". */
export function many(w) {
  const m = / of | with /.exec(w); if (m) return many(w.slice(0, m.index)) + w.slice(m.index);
  const at = w.search(/[^\s-]+$/), l = w.slice(at), k = l.toLowerCase(); if (Object.hasOwn(BY, k)) return w.slice(0, at) + BY[k]; for (const e of ['wolf', 'man', 'folk']) if (k.endsWith(e)) return w.slice(0, -e.length) + ({ wolf: 'wolves', man: 'men', folk: 'folk' })[e];
  return /[^aeiou]y$/i.test(w) ? w.slice(0, -1) + 'ies' : /(s|x|z|ch|sh)$/i.test(w) ? w + 'es' : w + 's';
}
/** A list of parts (each a list itself) with commas and "and". */
const and = l => l.flatMap((x, n) => [...(n ? [n === l.length - 1 ? ' and ' : ', '] : []), ...x]);
const TITLES = /^(the|old|young|sir|lady|lord|madam|master|mistress|captain|brother|sister|father|mother|aunt|uncle|dr\.?)$/i;
const SKY = { wind: 'A hard wind had come up.', rain: 'It had begun to rain.', storm: 'A storm broke.', fog: 'Fog came down.', 'thick fog': 'The fog was so thick that we saw little else.', snow: 'It had begun to snow.', heat: 'It had grown hot.', clear: 'The sky had cleared.' };
const sides = name => { const [what, ...r] = String(name || '').split(',').map(x => x.trim()); return { what, time: r[0] || '', sky: r[1] || '' }; };
/** "Crypt" → "a crypt" and "the crypt"; a place with a name of its own stays as it is. */
function placeWords(name) { const { what } = sides(name), p = tableOf('place').list.find(x => x.name.toLowerCase() === what.toLowerCase()); const at = /^(upper floor|coast)$/i.test(what) ? 'on' : /^(street market|farm)$/i.test(what) ? 'at' : 'in'; return p ? { own: false, in: `${at} the ${low(p.name)}`, a: low(p.the || a(p.name)), the: `the ${low(p.name)}`, many: many(low(p.name)) } : /^an? /i.test(what) ? { own: false, in: `in the ${what.replace(/^an? /i, '')}`, a: low(what), the: `the ${what.replace(/^an? /i, '')}`, many: many(what.replace(/^an? /i, '')) } : { own: true, in: what ? `in ${what}` : '', a: what || 'somewhere', the: what || 'somewhere', many: what }; }

export function diaryOf(rows, { known = () => true } = {}) {
  const out = [], names = new Map(), lvl = new Map(), first = new Map(), intro = new Set(), met = new Set();
  for (const r of rows) if (r.who) for (const [c, [n]] of Object.entries(r.who)) if (!names.has('c:' + c)) names.set('c:' + c, n);
  for (const n of names.values()) { const f = n.split(/\s+/)[0]; first.set(f, (first.get(f) || 0) + 1); }
  const full = k => names.get(k) || (k && k[0] !== 'c' ? k.slice(2) : 'Somebody'), short = k => { const n = full(k), f = n.split(/\s+/)[0]; return n.includes(' ') && !TITLES.test(f) && first.get(f) === 1 ? f : n; };
  const who = k => { const n = intro.has(k) ? short(k) : full(k); intro.add(k); return ['who', n]; }, some = n => ['who', n];
  const pick = (i, ...l) => l[i % l.length];
  const fights = new Map(); for (const r of rows) if (r.f) { const l = fights.get(r.f); if (l) l.push(r); else fights.set(r.f, [r]); }
  let was = null, far = 0; for (const r of rows) { if (r.f) { was = r.f; far = 0; } else if (r.k === 'event' && ++far < 30 && was && r.e.k === 'guard' && !r.e.a && AWAY.test(r.e.w || '')) fights.get(was).push(r); }   // who got away did so as the fight ended

  /* ---- days and paragraphs ---- */
  let day = null, para = null, here = null, sky = '', clock, wait = [], been = new Set(), chest = null, lastFight = null;
  const say = (i, ...p) => { flush(); add(i, p); }, add = (i, p) => { if (!para) { para = { t: 'p', i, s: [], ...(day && !day.begun ? { first: true } : {}) }; if (day) day.begun = true; out.push(para); } para.s.push({ i, p: p.flat(1).length && Array.isArray(p[0]) && Array.isArray(p[0][0]) ? p[0] : p }); };
  const block = b => { flush(); para = null; out.push(b); };
  const whenOf = (c = clock) => { if (c === undefined) return null; const s = c - DAWN * H, n = Math.floor(s / DAY) + 1, night = ((c % DAY) + DAY) % DAY >= DUSK * H || ((c % DAY) + DAY) % DAY < DAWN * H; return { n, night, id: n * 2 + (night ? 1 : 0), words: ordinal(n) ? `${ordinal(n)} ${night ? 'night' : 'day'}` : `${night ? 'night' : 'day'} ${n}` }; };
  function newDay(r) {
    const w = whenOf(); if (day && (!w || day.id === w.id)) return; flush(); para = null;
    day = { t: 'day', i: r.i, id: w ? w.id : 0, title: !w ? 'The beginning' : ordinal(w.n) ? `The ${w.words}` : cap(w.words), sub: '', tally: { places: new Map(), won: 0, fled: 0, beaten: 0, crept: 0, clues: 0, quests: 0, lost: [], level: 0 } }; out.push(day);
    if (r.k === 'place') { const s = sides(r.name); day.sub = cap([s.time, s.sky].filter(Boolean).join(', ')); sky = s.sky || sky; }
  }
  /* Places where nothing happened are told together, as soon as something does. */
  function flush() {
    if (!wait.length) return; const l = wait; wait = []; const i = l[0].r.i;
    const group = []; for (const v of l) { const g = group.find(x => x.w.the === v.w.the && x.again === v.again); if (g) g.n++; else group.push({ ...v, n: 1 }); }
    const part = g => [['place', g.w.own || g.again && g.n === 1 ? g.w.the : g.n > 1 ? `${count(g.n)} ${g.w.many}` : g.w.a]], all = and(group.map(part)), back = l.every(v => v.again), busy = l.some(v => v.w.own || /market|tavern|farm/.test(v.w.the));   // there are people there
    add(i, l.length === 1 ? back ? [pick(i, 'We went back through ', 'We crossed ', 'We passed through '), ...all, pick(i, '.', ' once more.', ' again.')] : [pick(i, 'We passed through ', 'We came through '), ...all, busy ? '.' : pick(i, ' and met nobody.', ', and nothing stirred.')]
      : back ? [pick(i, 'We went back the way we knew, through ', 'The way led back through '), ...all, '.'] : [pick(i, 'We went on through ', 'The way led through '), ...all, busy ? '.' : pick(i, ', and met nobody.', '. Nothing stirred.', ', and nobody stopped us.')]);
  }
  /** The party has come somewhere and something is about to be told of it. */
  function arrive() {
    if (!here || here.told) return; const v = here; v.told = true; wait = wait.filter(x => x !== v); flush(); const { r, w } = v, s = sides(r.name);
    if (!(para && para.first && para.s.length < 2)) para = null;   // a day does not begin with one short line
    add(r.i, v.again ? [pick(r.i, 'We came back to ', `We were ${w.in.split(' ')[0]} `, `So we stood ${w.in.split(' ')[0]} `), ['place', w.the], pick(r.i, '.', ' again.', ' once more.')] : [pick(r.i, 'We came to ', 'The way led to ', 'Next we found '), ['place', w.a], '.']);
    if (s.sky && sky && s.sky !== sky && SKY[s.sky.toLowerCase()] && v.out) add(r.i, [SKY[s.sky.toLowerCase()]]); if (s.sky) sky = s.sky;
  }
  const foes = f => f.foes.map(([w0, n]) => { const w = w0.replace(/^(.+?), ([^(]+?)(?: \(.+\))?$/, '$2 $1');   // "Gnome, Deep (Svirfneblin)"
    const own = n === 1 && !known(w0); return [['foe', own ? w : n === 1 ? a(w.toLowerCase()) : `${count(n)} ${many(w.toLowerCase())}`]]; });

  function fight(all) {
    const f = fightOf(all), i = f.i, ev = all.filter(r => r.k === 'event' && !r.e.gone).map(r => r.e), list = foes(f); arrive();
    const said = ev.filter(e => e.k === 'vote' && !e.a).map(e => e.w || ''), fled = ev.some(e => e.k === 'guard' && !e.a && / got away$/.test(e.w || '')) || said.filter(w => /^The party (flees|stands|attacks)/.test(w)).at(-1)?.startsWith('The party flees'), crept = ev.some(e => e.k === 'guard' && !e.a && /crept by, and nobody noticed/.test(e.w || '')), coin = said.some(w => /toss of a coin/.test(w)) ? 'We tossed a coin for it. ' : '';
    const more = lastFight && here && lastFight.at === here.r.i, n = f.all, teeth = bit && n === 1; bit = false;
    if (crept) { add(i, [...cap1(list, n), n === 1 ? ' had not noticed us. ' : ' had not noticed us. ', coin, pick(i, 'We crept by, and nobody heard us.', 'We went by on our toes, and they never looked up.')]); day.tally.crept++; return; }
    if (teeth) ; else if (!n) add(i, [pick(i, 'Something attacked us that nobody got to see.', 'We fought something in the dark.')]);
    else if (said.some(w => /^The enemies have not noticed/.test(w))) add(i, [...cap1(list, n), ' had not noticed us. ', coin, 'We struck first.']);
    else if (more) add(i, pick(i, 0, 1) ? ['Then there ', n === 1 ? 'was ' : 'were ', ...and(list), '.'] : [...cap1(list, n), ' came next.']);
    else add(i, pick(i, 0, 1, 2) === 0 ? ['There we met ', ...and(list), '.'] : pick(i, 0, 1, 2) === 1 ? [...cap1(list, n), n === 1 ? ' was waiting for us.' : ' were waiting for us.'] : [...cap1(list, n), ' stood in our way.']);
    if (said.some(w => /^Far more enemies/.test(w))) add(i, ['They were far more than we like. ', coin, fled ? 'We ran.' : said.some(w => /the party (attacks|stands)/i.test(w)) ? 'We stood our ground.' : 'We had to choose quickly.']);
    /* Who did what: the blow before each fall. */
    const felled = new Map(); let blow = null, big = null; for (const e of ev) {
      if (['hit', 'shot', 'crit', 'burn', 'save', 'hurt'].includes(e.k) && e.t) blow = e;
      if (e.k === 'down' && e.t && e.t[0] === 'm' && blow && blow.t === e.t && blow.a && blow.a[0] === 'c') { felled.set(blow.a, (felled.get(blow.a) || 0) + 1); if (['burn', 'save'].includes(blow.k)) { const sp = String(blow.x || '').split(':')[0], key = `${blow.a} ${blow.r}.${blow.tn} ${sp}`; if (big && big.key === key) { big.n++; if (!best || big.n > best.n) best = { ...big }; } else big = { key, a: blow.a, sp, n: 1 }; } }
    }
    const top = [...felled].sort((x, y) => y[1] - x[1])[0];
    if (best && best.n > 1 && best.sp) add(i, [who(best.a), pick(i, ` cast ${best.sp}, and ${count(best.n)} of them were gone.`, `’s ${best.sp} took ${count(best.n)} of them at once.`)]);
    else if (top && top[1] > 1 && n > 2) add(i, [who(top[0]), ` felled ${top[1] >= n ? 'every one of them' : count(top[1]) + ' of them'}${top[1] >= n ? ' alone.' : '.'}`]);
    else if (top && n === 1 && f.rounds > 1) add(i, [who(top[0]), pick(i, ' struck the last blow.', ' ended it.')]);
    if (ev.some(e => /have had enough, and leave/.test(e.w || ''))) add(i, [pick(i, 'The rest had seen enough, and left.', 'Those who still could ran off.')]);
    const dead = new Set(ev.filter(e => ['dead', 'left'].includes(fateOf(e))).map(e => e.t || e.a)), downs = f.lost.filter(k => !dead.has(k) && k[0] === 'c'); best = null;
    const there = new Set(all.flatMap(r => r.k === 'frame' ? Object.keys(r.pos).filter(k => k[0] === 'c') : [])), lost = there.size && [...there].every(k => f.lost.includes(k) || dead.has(k));
    const how = rows.at(-1).f === f.f ? 'on' : fled ? 'fled' : lost ? 'lost' : 'won', rn = `${count(f.rounds)} round${f.rounds === 1 ? '' : 's'}`, tail = [how === 'on' ? `after ${rn}. ` : `in ${rn}. `, ...(downs.length ? [...and(downs.map(k => [short(k)])), ' went down.'] : dead.size ? [`${cap(count(dead.size))} of us did not come back.`] : ['Nobody fell.'])].join('');
    const nr = { won: 'won', fled: 'fled', lost: 'beaten' }[how]; if (nr) day.tally[nr]++; block({ t: 'fight', i, fight: f, how, tail, rounds: roundsOf(all) }); lastFight = { at: here && here.r.i };
  }
  let best = null, bit = false;
  const cap1 = (l, n) => { const x = and(l); return x.length && Array.isArray(x[0]) ? [[x[0][0], cap(x[0][1])], ...x.slice(1)] : x; };
  /** A fight round by round, in the log's own facts: blows, falls, spells, flights. */
  function roundsOf(all) {
    const by = new Map(), nm = k => k[0] === 'm' ? ['foe', k.slice(2)] : ['who', short(k)];
    for (const r of all) {
      const e = r.e; if (r.k !== 'event' || e.gone || !r.r) continue; if (!by.has(r.r)) by.set(r.r, []); const l = by.get(r.r), put = (...p) => l.push({ i: r.i, p, e }), last = l.at(-1), w = e.w || '', dmg = e.n ? ` for ${e.n}` : '';
      if (['hit', 'shot', 'crit'].includes(e.k) && e.a && e.t) put(nm(e.a), e.k === 'crit' ? ' strikes hard at ' : e.k === 'shot' ? ' shoots ' : ' hits ', nm(e.t), dmg, '.');
      else if (e.k === 'miss' && e.a && e.t) { if (last && last.miss && last.e.a === e.a) last.p = [nm(e.a), ` misses ${count(++last.miss)} times.`]; else { put(nm(e.a), ' misses ', nm(e.t), '.'); l.at(-1).miss = 1; } }
      else if (e.k === 'spell' && e.a) put(nm(e.a), ` casts ${w}.`);
      else if (['burn', 'save'].includes(e.k) && e.t && e.n) { const sp = String(e.x || '').split(':')[0]; put(sp ? `${sp} ${/[^s]s$/.test(sp) ? 'strike' : 'strikes'} ` : 'It strikes ', nm(e.t), dmg, '.'); }
      else if (e.k === 'heal' && e.t) put(nm(e.t), ' is healed', dmg, '.');
      else if (e.k === 'down' && e.t) put(nm(e.t), e.t[0] === 'm' ? ' falls.' : w ? ` ${/^(is|was) /.test(w) ? w : 'is ' + w}.` : ' goes down.');
      else if (e.k === 'up' && e.t && /awake|back|stabilised/.test(w)) put(nm(e.t), ` ${w}.`);
      else if (e.k === 'guard' && e.a && /flees|is out/.test(w)) put(nm(e.a), ` ${w}.`); else if (e.k === 'join' && e.a && e.a[0] === 'm') put(nm(e.a), ' joins them.');
    }
    return [...by].map(([r, s]) => ({ r, s: s.map(({ i, p }) => ({ i, p })) })).filter(x => x.s.length);
  }

  /* ---- what is told of a line of the log outside a fight ---- */
  function line(r) {
    const e = r.e, i = r.i, w = e.w || ''; if (e.gone) return; const fate = fateOf(e); let m;
    if (fate === 'life') { arrive(); return say(i, who(e.t), ' was dead, and came back to life. Nobody asked how.'); }
    if (fate) { const k = e.t || e.a, l = lvl.get(k); arrive(); day.tally.lost.push(short(k)); const at = whenOf(); return block({ t: 'death', i, name: full(k), is: l ? `${a(low(l[0] || 'hero'))} of level ${l[1]}` : '', when: [fate === 'left' ? 'Left behind' : 'Died', at ? ` on the ${at.words}` : '', here && here.w.in ? `, ${here.w.in}` : '', '.'].join('') }); }
    if (e.k === 'join' && e.a && e.a[0] === 'c' && (m = /^comes to take the place of (.+)$/.exec(w)) && !intro.has(e.a)) { const old = [...names].find(([, n]) => n === m[1]); return say(i, who(e.a), ' came to take the place of ', old ? who(old[0]) : some(m[1]), '.'); }
    if (r.f) return;
    if (e.k === 'loot' && e.a && (m = /^frees ([^,]+)/.exec(w))) { arrive(); met.add(m[1]); return say(i, who(e.a), pick(i, ' cut ', ' freed '), some(m[1]), pick(i, ' loose.', '.')); }
    if (e.k === 'loot' && e.a && (m = /^takes the sack off (.+)'s head$/.exec(w))) { arrive(); return say(i, who(e.a), ' took a sack off somebody’s head, and under it was ', some(m[1]), '.'); }
    if (e.k === 'loot' && e.a && (m = /^opens a chest: (?!it is empty)(.+)$/.exec(w))) {
      arrive(); flush(); const x = ['find', m[1]]; if (chest && para && para.s.at(-1) === chest.s && chest.n < 3) { chest.n++; chest.s.p.splice(-1, 1, chest.a === e.a ? ', and then ' : ', and ', ...(chest.a === e.a ? [x] : [who(e.a), ' found ', x]), '.'); chest.a = e.a; return; }
      say(i, pick(i, 'In a chest ', 'There was a chest, and in it '), who(e.a), ' found ', x, '.'); chest = { s: para.s.at(-1), a: e.a, n: 1 }; return;
    }
    if (e.k === 'loot' && e.a && here && !here.trade && (m = /^(?:sells|buys) .+ (?:to|from) ([A-Z][^,]*?) for /.exec(w))) { here.trade = true; arrive(); return say(i, pick(i, 'We did some trade with ', 'We emptied our bags in front of '), some(m[1]), '.'); }
    if (e.k === 'loot' && e.a && (m = /^is given (.+)$/.exec(w))) { arrive(); return say(i, who(e.a), ' was given ', ['find', m[1]], '.'); }
    if (e.k === 'loot' && e.a && (m = /^is paid (.+) for the party: (.+)$/.exec(w))) { arrive(); return say(i, 'For ', ['find', low(m[2])], ' we were paid ', m[1], '.'); }
    if (e.k === 'loot' && e.a && (m = /^buys (.+) for (.+), and calls it (.+)$/.exec(w))) { arrive(); return say(i, who(e.a), ` bought ${m[1]} for ${m[2]}, and called it `, some(m[3]), '.'); }
    if (e.k === 'talk' && e.a && /^opens a chest, and it bites/.test(w)) { arrive(); bit = true; return say(i, who(e.a), ' opened a chest, and it bit: ', ['foe', 'a mimic'], '!'); }
    if (e.k === 'talk' && !e.a && (m = /^(.+?) tells the party: “(.+)”$/.exec(w))) { arrive(); return say(i, some(m[1]), pick(i, ' told us: “', ' said: “'), m[2], '”'); }
    if (e.k === 'talk' && e.a && /^(steps on|walks into) .+, and (the ground gives way|a bell rings)/.test(w)) { arrive(); return say(i, who(e.a), ` ${w.replace(/^steps/, 'stepped').replace(/^walks/, 'walked').replace('gives way', 'gave way').replace('a bell rings', 'a bell rang').replace('Somebody has heard it', 'Somebody heard it').replace('Nobody comes', 'Nobody came')}.`); }
    if (e.k === 'talk' && e.a && /^is alone when a snare closes/.test(w)) { arrive(); return say(i, who(e.a), ' was alone when a snare closed, and a sack came down.'); }
    if (e.k === 'join' && e.a && e.a[0] === 'c' && !intro.has(e.a)) { arrive(); return say(i, who(e.a), pick(i, ' joined us.', ' came with us from here on.')); }
    if (e.k === 'story' && (m = /^So this is (.+): (.+)$/.exec(w))) { arrive(); const b = m[2].replace(/ \d+$/, ''); return say(i, 'So this was ', ['foe', low(m[1])], ': ', ['foe', known(b) ? a(b.toLowerCase()) : b], '.'); }
    if (e.k === 'vote' && !e.a) {
      if ((m = /^A new quest: (.+?)\. (.+)$/.exec(w))) { arrive(); day.tally.quests++; return say(i, 'We took on a quest, ', ['find', m[1]], `: ${low(dot(m[2]))}`); }
      if ((m = /^Done there: (.+)\. Now back to (.+)$/.exec(w))) { arrive(); return say(i, 'That was ', ['find', m[1]], ' done. ', 'Now back to ', some(m[2]), '.'); }
      if ((m = /^Done: (.+)$/.exec(w))) { arrive(); return say(i, 'So ', ['find', m[1]], ' was done.'); }
      if ((m = /^Too late: (.+?)\. (.+)$/.exec(w))) { arrive(); return say(i, 'We were too late for ', ['find', m[1]], `. ${dot(m[2])}`); }
      if ((m = /^The party decides(, by a coin)?: (.+)$/.exec(w))) { arrive(); return say(i, m[1] ? 'We let a coin decide: ' : 'We talked it over and decided: ', dot(m[2])); }
    }
    if (e.k === 'sight' && !e.a && (m = /^(.+) would not leave (.+) fallen friend, and is dead$/.exec(w))) { arrive(); day.tally.lost.push(m[1]); return say(i, some(m[1]), ` would not leave ${m[2]} fallen friend, and died there.`); }
    if (e.k === 'rest' && !e.a && (m = /^The long rest ends (.+)$/.exec(w))) { if (here && !here.told) { here.told = true; wait.push(here); } return say(i, pick(i, `We slept, and woke ${m[1]}.`, `We made camp, slept, and were up again ${m[1]}.`)); }
  }

  /* ---- through the rows ---- */
  /* Three or more pieces of a story in one breath: this device came late, and was told what the others knew. */
  const before = new Set(); let run = []; for (const r of [...rows.filter(x => x.k !== 'walk' && x.k !== 'put'), {}]) { if (r.k === 'story' && r.how !== 'level' && (!run.length || run[0].c === r.c)) run.push(r); else { if (run.length > 2) run.forEach(x => before.add(x.i)); run = r.k === 'story' && r.how !== 'level' ? [r] : []; } }
  const fromWords = f => { const m = /^on (.+?)(?: \d+)?, (.+)$/.exec(f || ''); return m ? `${m[2]}, on ${known(m[1]) ? a(m[1].toLowerCase()) : m[1]}` : f || ''; };
  const done = new Set(); let opened = false, lastLevel = null;
  for (const r of rows) {
    if (r.c !== undefined) clock = r.c; if (r.k === 'walk' || r.k === 'put') continue;
    if (r.who) for (const [c, [, cls, l]] of Object.entries(r.who)) lvl.set('c:' + c, [cls, l]);
    if (r.k === 'place') {
      if (here && !here.told) wait.push(here); newDay(r); const w = placeWords(r.name), key = r.p || (w.own ? r.name : ''), t = tableOf('place').list.find(x => x.name.toLowerCase() === sides(r.name).what.toLowerCase());
      here = { r, w, again: !!key && been.has(key), out: !!(t && t.out) }; if (key) been.add(key); const pl = day.tally.places, nm = w.own ? w.the : cap(low(w.the.slice(4))); pl.set(nm, (pl.get(nm) || 0) + 1); lastLevel = null; continue;
    }
    if (!day) newDay(r);
    if (!opened && r.who && Object.keys(r.who).length) { opened = true; const l = Object.keys(r.who).map(c => who('c:' + c)); if (here) { here.told = true; para = null; add(r.i, [l.length > 1 ? `There were ${count(l.length)} of us: ` : 'There was only me: ', ...and(l.map(x => [x])), '. ', `It began ${here.w.in.split(' ')[0] || 'in'} `, ['place', here.w.a], '.']); if (l.length === 1) para.s[0].p.splice(0, 1, 'I was alone: '); } }
    if (r.f && !done.has(r.f)) { done.add(r.f); fight(fights.get(r.f)); }
    if (r.k === 'story') {
      arrive(); if (r.how === 'level') { const m = /^(.*) reaches level (\d+)/.exec(r.t); if (!m) continue; day.tally.level = Math.max(day.tally.level, +m[2]); const k = [...names].find(([, n]) => n === m[1]); if (lastLevel && para && para.s.at(-1) === lastLevel.s && lastLevel.to === m[2]) { lastLevel.l.push([k ? who(k[0]) : some(m[1])]); lastLevel.s.p = [...and(lastLevel.l), ` reached level ${m[2]}.`]; } else { const x = [k ? who(k[0]) : some(m[1])]; say(r.i, ...x, ` reached level ${m[2]}.`); lastLevel = { s: para.s.at(-1), l: [x], to: m[2] }; } continue; }
      const x = { text: r.t, from: fromWords(r.from), at: r.at ? placeWords(r.at).in : '', id: r.id, ...(r.how === 'end' ? { end: true } : {}) }, was = out.at(-1);
      if (before.has(r.i)) { if (was && was.t === 'known') was.list.push(x); else block({ t: 'known', i: r.i, list: [x] }); continue; }
      if (r.how !== 'end') day.tally.clues++; block({ t: 'clue', i: r.i, ...x }); continue;
    }
    if (r.k === 'event') line(r);
    if (opened && r.who) for (const c of Object.keys(r.who)) if (!intro.has('c:' + c)) { arrive(); say(r.i, who('c:' + c), pick(r.i, ' joined us.', ' came with us from here on.')); }   // who is there all at once
  }
  if (here && !here.told) wait.push(here); flush();
  for (const d of out) if (d.t === 'day') {
    const t = d.tally, pl = [...t.places].map(([n, c]) => c > 1 ? `${n} ×${c}` : n), sum = []; if (pl.length) sum.push(['place', pl.length > 3 ? `${pl.slice(0, 2).join(', ')} and ${pl.length - 2} more` : pl.join(', ')]);
    if (t.won) sum.push(['fight', `${t.won} won`]); if (t.fled) sum.push(['fight', `${t.fled} fled`]); if (t.beaten) sum.push(['fight', `${t.beaten} lost`]); if (t.crept) sum.push(['fight', `${t.crept} crept by`]); if (t.clues) sum.push(['clue', `${t.clues} clue${t.clues > 1 ? 's' : ''}`]); if (t.quests) sum.push(['clue', `${t.quests} quest${t.quests > 1 ? 's' : ''}`]); if (t.level) sum.push(['level', `level ${t.level}`]); if (t.lost.length) sum.push(['dead', t.lost.join(', ')]);
    d.sum = sum; delete d.tally; delete d.begun;
  }
  return out;
}
