// The Book (MD-123): looking things up in play: monsters with their stat block and a word about them, spells, conditions, weapons, armour, gear and magic items. A screen of its own over whatever asked for it.
// `full` false = a player at somebody else's table: of monsters the words only, as the house rule "What players read about a monster" says. What the SRD says of a monster in words is loaded when the first one is opened.
import { el, button } from './icons.js';
import { openBox, label } from './boxui.js';
import { loreOf } from '../lore.js';

const cap = s => { s = String(s ?? ''); return s ? s[0].toUpperCase() + s.slice(1) : s; }, sign = n => (n < 0 ? '−' : '+') + Math.abs(n);
const ABILITY = { str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA' }, SAVE2 = { con: 'Fortitude', dex: 'Reflex', wis: 'Will' };
export const KINDS = { monsters: 'Monsters', spells: 'Spells', conditions: 'Conditions', weapons: 'Weapons', armor: 'Armour', gear: 'Gear', magicItems: 'Magic items' };
const list = a => (a || []).join(', ');
let text = null;
const loadText = async () => { if (!text) text = (await import('../monster-text.js')).TEXT; return text; };

/** A stat block as rows: {line, facts: [[label, words]], abilities: [[label, words]], parts: [[title, [[name, words]]]]}. `words`: what the SRD says of it (monster-text.js). Pure. */
export function statBlock(m, words = null) {
  const two = m.system === 'pf2', w = words || {}, facts = [], parts = [], add = (l, v) => { if (v !== undefined && v !== null && v !== '') facts.push([l, String(v)]); };
  add('Armour Class', `${m.ac}${m.acNote ? ` (${m.acNote})` : ''}`); add('Hit points', `${m.hp}${m.hpDice ? ` (${m.hpDice})` : ''}`); add('Speed', m.speed); if (m.hard) add('Hardness', m.hard);
  add('Saves', two ? Object.entries(m.saves).map(([k, v]) => `${SAVE2[k]} ${sign(v)}`).join(', ') : w.saves); add('Skills', w.skills);
  const amount = l => (l || []).map(([t, n, ...past]) => `${t} ${n}${past.length ? ` (not ${past.join(', ')})` : ''}`).join(', ');
  add('Weak to', two ? amount(m.weak) : w.vulnerable || list(m.vulnerable)); add('Resists', two ? amount(m.soak) : w.resist || list(m.resist)); add('Immune to', w.immune || list(m.immune)); add('Conditions it ignores', w.unfazed);
  add('Senses', w.senses || [m.sight ? 'sees in the dark' : '', m.passive != null ? `passive Perception ${m.passive}` : ''].filter(Boolean).join(', ')); add('Languages', w.languages);
  const abilities = Object.keys(ABILITY).map(k => [ABILITY[k], two ? sign(m.mods[k]) : `${m.abilities[k]} (${sign(Math.floor(m.abilities[k] / 2 - 5))})`]);
  if (w.traits) parts.push(['Traits', w.traits]); else if (m.traits) parts.push(['Traits', (Array.isArray(m.traits) ? m.traits : [m.traits]).map(t => typeof t === 'string' ? ['', t] : [t.name || '', t.text || ''])]);
  const hit = a => `${sign(a.toHit)} to hit, ${/ranged/i.test(a.kind || '') && a.range ? `range ${a.range}${a.long ? '/' + a.long : ''} ft` : `reach ${a.reach || 5} ft`}. Hit: ${[a, ...(a.plus || [])].map(x => `${x.damage} ${x.type || ''}`.trim()).join(' plus ')} damage.${a.rider ? ' ' + a.rider : ''}`;
  if (w.actions) parts.push(['Actions', w.actions]); else if ((m.attacks || []).length) parts.push([two ? 'Strikes' : 'Actions', m.attacks.map(a => [a.name, hit(a)])]);
  if (w.reactions) parts.push(['Reactions', w.reactions]); if (w.legendary) parts.push(['Legendary actions', [...(w.legendaryIntro ? [['', w.legendaryIntro]] : []), ...w.legendary]]);
  return { line: `${m.size} ${m.type}${m.alignment ? ', ' + m.alignment : ''} · ${two ? `level ${m.cr}` : `CR ${m.cr ?? '0'}${m.xp ? ` (${m.xp} XP)` : ''}`}`, facts, abilities, parts };
}
const para = (name, words) => { const p = el('p'); if (name) p.append(el('b', '', name + '. ')); p.append(words); return p; };
const facts = l => { const d = el('dl', 'bookfacts'); for (const [k, v] of l) d.append(el('dt', '', k), el('dd', '', v)); return d; };
const level = s => s.level ? `Level ${s.level} ${s.school}` : `${cap(s.school)} cantrip`;

/** The page of one thing: an array of nodes. */
function page(kind, x, { full, words }) {
  const out = [], about = kind === 'monsters' ? loreOf(x.name) : '';
  if (about) out.push(el('p', 'booklore', about)); if (words && words.about) out.push(el('p', '', words.about));
  if (kind === 'monsters') {
    if (!full) return [...out, el('p', 'dim', `${x.size} ${x.type}. Its numbers are the DM’s to know.`)];
    const b = statBlock(x, words), ab = el('div', 'bookab'); for (const [k, v] of b.abilities) { const c = el('div'); c.append(el('small', '', k), el('b', '', v)); ab.append(c); }
    out.push(el('p', 'dim', b.line), facts(b.facts), ab); for (const [t, l] of b.parts) out.push(el('h2', '', t), ...l.map(([n, s]) => para(n, s)));
    out.push(el('p', 'dim', 'The game plays the attacks, the damage it resists and some of the traits by itself. The rest is for the DM to rule.'));
  } else if (kind === 'spells') out.push(el('p', 'dim', level(x)), facts([['Casting time', x.castingTime], ['Range', x.range], ['Components', x.components], ['Duration', x.duration]].filter(f => f[1])), ...String(x.text || '').split('\n').filter(Boolean).map(s => el('p', '', s)));
  else if (kind === 'conditions') out.push(...(x.rules || [x.text]).filter(Boolean).map(s => el('p', '', s)));
  else if (kind === 'weapons') out.push(facts([['Kind', cap(x.category)], ['Damage', `${x.damage} ${x.damageType}`], ['Properties', x.properties], ['Cost', x.cost], ['Weight', x.weight]].filter(f => f[1])));
  else if (kind === 'armor') out.push(facts([['Kind', cap(x.category)], ['Armour Class', x.ac], ['Strength', x.strength], ['Stealth', x.stealth], ['Cost', x.cost], ['Weight', x.weight]].filter(f => f[1])));
  else if (kind === 'gear') out.push(facts([['Cost', x.cost], ['Weight', x.weight]].filter(f => f[1])), ...(x.text ? [el('p', '', x.text)] : []));
  else out.push(el('p', 'dim', [x.type, x.rarity, x.attunement ? 'needs attunement' : ''].filter(Boolean).join(', ')), ...String(x.text || '').split('\n').filter(Boolean).map(s => el('p', '', s)));
  return out;
}
const under = { monsters: (m, full) => full ? (m.system === 'pf2' ? `Level ${m.cr} ${m.type}` : `CR ${m.cr ?? '0'} ${m.type}`) : cap(m.type), spells: level, conditions: () => 'Condition', weapons: w => `${w.damage} ${w.damageType}`, armor: a => `AC ${a.ac}`, gear: g => g.cost || 'Gear', magicItems: m => cap(m.rarity) };
const MOST = 60;

/** Show the Book. `packs()` = the loaded packs, `monsters()` = those of the rules at the table, `find(name)` = one of them by its name. `kind` and `name`: open at that page; "‹ Back" then closes, for the way back to the map. */
export function openBook({ kind = '', name = '', full = true, monsters, packs, find }) {
  return openBox('The Book', ({ body, title, done, back }) => {
    const all = k => { const seen = new Set(), out = []; for (const x of k === 'monsters' ? monsters() : packs().flatMap(p => p[k] || [])) { const n = x.name.toLowerCase(); if (!seen.has(n)) { seen.add(n); out.push(x); } } return out.sort((a, b) => a.name.localeCompare(b.name)); };
    let at = Object.hasOwn(KINDS, kind) ? kind : '', q = '';
    async function show(k, x, home) {
      back(home); title.textContent = x.name; body.dataset.page = k; body.replaceChildren(...page(k, x, { full, words: null })); body.scrollTop = 0;
      if (k !== 'monsters' || x.system === 'pf2') return;
      let t = null; try { t = await loadText(); } catch { return; }   // no net: the numbers are there all the same
      if (title.textContent === x.name && body.dataset.page === k) body.replaceChildren(...page(k, x, { full, words: Object.hasOwn(t, x.name) ? t[x.name] : null }));
    }
    function index() {
      back(); title.textContent = 'The Book'; delete body.dataset.page;
      const s = el('input'), pick = el('select'), rows = el('div', 'bookrows'), n = el('p', 'dim'); n.setAttribute('role', 'status');
      s.type = 'text'; s.value = q; s.autocomplete = 'off'; s.placeholder = 'zombie, bless, prone…'; pick.append(new Option('Everything', '')); for (const [k, v] of Object.entries(KINDS)) pick.append(new Option(v, k)); pick.value = at;
      const fill = () => {
        const t = q.trim().toLowerCase(), hit = (at ? [at] : Object.keys(KINDS)).flatMap(k => at || t ? all(k).filter(x => x.name.toLowerCase().includes(t)).map(x => [k, x]) : []); if (t) hit.sort((a, b) => b[1].name.toLowerCase().startsWith(t) - a[1].name.toLowerCase().startsWith(t));
        n.textContent = !at && !t ? 'Type a name, or pick a kind.' : !hit.length ? 'Nothing by that name.' : hit.length > MOST ? `${hit.length} found, the first ${MOST} shown.` : `${hit.length} found.`;
        rows.replaceChildren(...hit.slice(0, MOST).map(([k, x]) => { const b = button('bookrow', null, () => show(k, x, index)); b.dataset.entry = x.name; b.append(el('b', '', x.name), el('small', '', (at ? '' : KINDS[k] + ' · ') + under[k](x, full))); return b; }));
      };
      s.oninput = () => { q = s.value; fill(); }; pick.onchange = () => { at = pick.value; fill(); };
      const top = el('div', 'two'); top.append(label('Look up', s), label('Kind', pick)); body.replaceChildren(top, n, rows); fill();
    }
    if (!name) return index();
    const x = at === 'monsters' ? find(name) : all(at).find(y => y.name.toLowerCase() === name.toLowerCase());
    if (x) show(at, x, null); else { title.textContent = name; body.replaceChildren(el('p', '', loreOf(name) || 'The Book has nothing about this one.'), button('', 'Look up something else', index)); }
  });
}
