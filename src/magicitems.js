// v5.0 slice 10: magic items that change numbers and rolls, and attunement (SRD 5.1). Pure leaf module: no imports.
// An item counts when it is equipped, and, if it needs attunement, attuned (at most ATTUNE_MAX at once).
export const ATTUNE_MAX = 3;
const PROT = [{ kind: 'ac', bonus: '1' }, { kind: 'bonus', on: ['save'], value: '1' }];
/* effects use the same closed vocabulary as the features (src/effects.js); `floor` raises an ability score to at least v (Gauntlets of Ogre Power: Str 19). */
export const MAGIC = {
  'cloak of protection': { attune: true, note: '+1 AC and saving throws', effects: PROT },
  'ring of protection': { attune: true, note: '+1 AC and saving throws', effects: PROT },
  'stone of good luck': { attune: true, note: '+1 ability checks and saving throws', effects: [{ kind: 'bonus', on: ['check', 'save'], value: '1' }] },
  'bracers of defense': { attune: true, note: '+2 AC with no armor and no shield', effects: [{ kind: 'ac', bonus: '2', when: { armor: 'none', shield: 'none' } }] },
  'gauntlets of ogre power': { attune: true, note: 'Strength 19', floor: { ab: 'str', v: 19 }, effects: [] },
  'headband of intellect': { attune: true, note: 'Intelligence 19', floor: { ab: 'int', v: 19 }, effects: [] },
  'amulet of health': { attune: true, note: 'Constitution 19', floor: { ab: 'con', v: 19 }, effects: [] },
  'belt of hill giant strength': { attune: true, note: 'Strength 21', floor: { ab: 'str', v: 21 }, effects: [] },
  'belt of stone giant strength': { attune: true, note: 'Strength 23', floor: { ab: 'str', v: 23 }, effects: [] },
  'belt of frost giant strength': { attune: true, note: 'Strength 23', floor: { ab: 'str', v: 23 }, effects: [] },
  'belt of fire giant strength': { attune: true, note: 'Strength 25', floor: { ab: 'str', v: 25 }, effects: [] },
  'belt of cloud giant strength': { attune: true, note: 'Strength 27', floor: { ab: 'str', v: 27 }, effects: [] },
  'belt of storm giant strength': { attune: true, note: 'Strength 29', floor: { ab: 'str', v: 29 }, effects: [] },
  'cloak of elvenkind': { attune: true, note: 'advantage on Stealth', stealthAdv: true, effects: [] },
  'boots of elvenkind': { attune: false, note: 'advantage on Stealth (moving silently)', stealthAdv: true, effects: [] },
};
export const magicOf = name => MAGIC[String(name || '').replace(/\s*\+\s*\d\b/, '').trim().toLowerCase()] || null;
/** The equipped magic items that count right now: [{it, m}]. Needs attunement => attuned, and only the first ATTUNE_MAX attuned ones count. */
export function activeItems(ch) {
  const out = []; let attuned = 0;
  for (const it of (ch && ch.items) || []) {
    if (!it.equipped) continue; const m = magicOf(it.name); if (!m) continue;
    if (m.attune) { if (!it.attuned || attuned >= ATTUNE_MAX) continue; attuned++; }
    out.push({ it, m });
  }
  return out;
}
export const attunedCount = ch => ((ch && ch.items) || []).filter(i => i.attuned).length;
/** Roll effects that ride with one sheet row (Stealth advantage), in the shape resolveRoll takes. */
export function itemRollEffects(ch, key) {
  if (key !== 'skill:stealth') return [];
  return activeItems(ch).filter(x => x.m.stealthAdv).map(x => ({ kind: 'adv', on: ['skill'], src: x.it.name, featureId: 'item:' + x.it.id, note: `${x.it.name}: advantage on Stealth` }));
}
/** The ability score an item raises: the highest floor among the counted items for this ability, or 0. */
export const floorFor = (ch, ab) => activeItems(ch).reduce((v, x) => (x.m.floor && x.m.floor.ab === ab ? Math.max(v, x.m.floor.v) : v), 0);
/** An item's magic bonus: its own number, else the +N in its name. Kept in this leaf module because armor.js and weapons.js both need it and must not import each other in a circle. */
export const bonusOf = it => Number.isInteger(it.bonus) ? it.bonus : ((/\+\s*(\d)\b/.exec(it.name || '') || [])[1] | 0);
