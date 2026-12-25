// MD-53 (owner, 2026-12-24): how a character played by a bot leans when the party votes to stand or flee: by alignment, class and species. Pure. Above 0 stands, below 0 runs; the dice still decide.
const CLASS = { barbarian: 3, fighter: 2, paladin: 2, monk: 1, bard: -1, sorcerer: -1, artificer: -1, wizard: -2, rogue: -2 };
const ALIGN = { lg: 2, ng: 1, cg: 1, ln: 1, cn: -1, ce: -1, ne: -2 };   // the good stay for others, the lawful for the line; neutral evil stays for nobody
const HEED = { l: 1, c: .67 };   // MD-59: a chaotic character goes their own way one time in three
const SPECIES = { halfling: 1, 'half-orc': 2, orc: 2, dwarf: 1, dragonborn: 1, goliath: 1, aasimar: 1, gnome: -1 };   // halflings are Brave (SRD), half-orcs do not fall easily
const low = v => String(v || '').trim().toLowerCase();
/** -5 to 7. */
export const nerveOf = c => (CLASS[low(c && c.class)] || 0) + (ALIGN[low(c && c.alignment)] || 0) + (SPECIES[low(c && c.species)] || 0);
/** MD-59: how likely a character is to do what the party is told, 0..1. */
export const heedOf = c => { const a = low(c && c.alignment); return !a ? 1 : HEED[a[0]] || .9; };
