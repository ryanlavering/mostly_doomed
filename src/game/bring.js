// Characters made in Pretty Dice on this address, brought into this game. Pretty Dice's storage is only ever read.
// Pretty Dice keeps its bag under 'prettydice.bag.v1', and each published preview under 'pd@<version>:prettydice.bag.v1'.
import { normalizeCharacter, levelOf } from '../characters.js';
import { BAG_KEY } from '../bagsync.js';
import { emptyBag, uniqueId, uniqueName } from '../bagcore.js';
import { DEFAULT_RULES } from '../rulesets/default.js';

const THEIRS = /^(?:pd@([^:]+):)?prettydice\.bag\.v1$/;

const parse = raw => { try { const o = JSON.parse(raw); return o && typeof o === 'object' ? o : null; } catch { return null; } };
/* who a character is, whatever level it has reached and whatever id it was given here */
const who = c => [c.system || DEFAULT_RULES, c.name, c.species, c.class].map(x => String(x || '').trim().toLowerCase()).join('|');
const mark = c => c.id + '|' + who(c);   // kept on a copy as `broughtFrom`, so that renaming it here does not offer theirs again

/** Every Pretty Dice bag on this address, the one played most recently first (the plain one first among equals). */
function theirBags(storage) {
  const out = [];
  let keys = []; try { keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)); } catch { return out; }
  for (const key of keys) {
    const m = THEIRS.exec(key || ''); if (!m) continue;
    const bag = parse(storage.getItem(key)); if (!bag || !Array.isArray(bag.characters)) continue;
    const last = Array.isArray(bag.log) && bag.log.length ? +bag.log[bag.log.length - 1].ts || 0 : 0;
    out.push({ version: m[1] || '', characters: bag.characters, last });
  }
  return out.sort((a, b) => b.last - a.last || (a.version ? 1 : 0) - (b.version ? 1 : 0) || a.version.localeCompare(b.version));
}

/** Theirs, one per character, each with a `key` of its own for bring(). */
function theirs(storage) {
  const out = [], seen = new Set(), keys = new Set();
  for (const bag of theirBags(storage)) for (const raw of bag.characters) {
    const r = normalizeCharacter(raw); if (!r) continue;
    const c = r.character, m = mark(c); if (seen.has(m)) continue; seen.add(m);
    const from = bag.version ? `Pretty Dice ${bag.version}` : 'Pretty Dice', key = keys.has(c.id) ? `${c.id}@${bag.version}` : c.id;
    keys.add(key); out.push({ key, from, character: c });
  }
  return out;
}

/* Ours: the running game's bag when there is one (its next save would undo a write behind its back), else the stored one. */
function ours(storage, host) {
  if (host && host.bag) return { bag: host.bag, save: () => host.save() };
  const raw = storage.getItem(BAG_KEY), bag = raw === null ? emptyBag() : parse(raw);
  if (!bag) return null;   // unreadable: leave it as it is
  if (!Array.isArray(bag.characters)) bag.characters = [];
  return { bag, save: () => storage.setItem(BAG_KEY, JSON.stringify(bag)) };
}

const isHere = (mine, t) => mine.some(m => m.broughtFrom === mark(t.character) || mark(m) === mark(t.character));
const defaults = env => ({ storage: env.storage || globalThis.localStorage, host: 'host' in env ? env.host : globalThis.window && window.__pd });

/** [{id, name, species, cls, level, system, from}] of the characters in Pretty Dice that are not here yet. `env` ({storage, host}) is for tests. */
export function found(env = {}) {
  const { storage, host } = defaults(env);
  try {
    const me = ours(storage, host); if (!me) return [];
    return theirs(storage).filter(t => !isHere(me.bag.characters, t)).map(({ key, from, character: c }) =>
      ({ id: key, name: c.name, species: c.species || '', cls: c.class || '', level: Number.isInteger(c.level) ? c.level : levelOf(c),   // other rules may count past 20
       system: c.system || DEFAULT_RULES, from }));
  } catch { return []; }
}

/** Copy the characters with these ids (as found() gave them) into this game. Returns the ids they have here. */
export function bring(ids, env = {}) {
  const { storage, host } = defaults(env), want = new Set(ids), me = ours(storage, host), added = [];
  if (!me) return added;
  for (const t of theirs(storage)) {
    if (!want.has(t.key) || isHere(me.bag.characters, t)) continue;
    const list = me.bag.characters, c = structuredClone(t.character);
    c.id = uniqueId(c.id, new Set(list.map(x => x.id)));
    c.name = uniqueName(list.map(x => x.name), c.name);
    c.broughtFrom = mark(t.character);
    list.push(c); added.push(c.id);
  }
  if (added.length) me.save();
  return added;
}