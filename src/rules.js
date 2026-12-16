// Rules from the bundled SRD pack (v5.0 slice 7): which features a character has by class, level, subclass, species, background and feats.
// Pure: reads the built pack once. No imports from effects.js or characters.js (they import this).
import { PACK_SRD51 } from './pack-srd51.js';
import { levelOf } from './sheetmath.js';

const byId = list => Object.fromEntries((list || []).map(x => [x.id, x]));
export const RULES = {
  classes: byId(PACK_SRD51.classes), subclasses: byId(PACK_SRD51.subclasses), species: byId(PACK_SRD51.species),
  backgrounds: byId(PACK_SRD51.backgrounds), feats: byId(PACK_SRD51.feats), features: byId(PACK_SRD51.features),
};
export const slugOf = s => String(s || '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/** A subclass id from what the player typed or picked ("Champion", "path of the berserker", "berserker"), for this class only. */
export function subclassOf(ch) {
  const cls = slugOf(ch && ch.class), want = slugOf(ch && ch.subclass); if (!cls || !want) return null;
  const has = (id, w) => ('-' + id + '-').includes('-' + w + '-');   // 'life' finds life-domain, 'open hand' finds way-of-the-open-hand
  return Object.values(RULES.subclasses).find(s => s.class === cls && (s.id === want || slugOf(s.name) === want)) || Object.values(RULES.subclasses).find(s => s.class === cls && (has(s.id, want) || has(slugOf(s.name), want))) || null;
}
export const subclassesFor = className => Object.values(RULES.subclasses).filter(s => s.class === slugOf(className));
/** Species and sub-race records for the character's species text ("Hill Dwarf" gives dwarf + hill-dwarf). */
export function speciesOf(ch) {
  const want = slugOf(ch && ch.species); if (!want) return { sp: null, sub: null };
  for (const sp of Object.values(RULES.species)) { if (sp.id === want) return { sp, sub: null }; const sub = (sp.sub || []).find(s => s.id === want || slugOf(s.name) === want); if (sub) return { sp, sub }; }
  return { sp: null, sub: null };
}
/** Feature ids the character has from the pack: class table rows up to its level, the picked subclass, species and sub-race, background, feats. */
export function featureIdsOf(ch) {
  if (!ch || (ch.system && ch.system !== '5e')) return [];
  const out = [], L = levelOf(ch), cl = RULES.classes[slugOf(ch.class)];
  if (cl) for (const row of cl.table) if (row.level <= L) out.push(...row.features);
  const sc = subclassOf(ch); if (sc) for (const row of sc.table) if (row.level <= L) out.push(...row.features);
  const { sp, sub } = speciesOf(ch); if (sp) out.push(...sp.features); if (sub) out.push(...sub.features);
  const bg = RULES.backgrounds[slugOf(ch.background)]; if (bg) out.push(...bg.features);
  for (const f of ch.feats || []) if (RULES.feats[f]) out.push(...RULES.feats[f].features);
  return [...new Set(out)].filter(id => RULES.features[id]);
}
/** The class table row for the character's level, as numbers a formula can read: {sneakAttack: 3 (the dice count of "3d6"), rages: 3, ...}. Dashes and words become 0. */
export function classColsOf(ch) {
  const cl = ch && RULES.classes[slugOf(ch.class)], L = levelOf(ch); if (!cl) return {};
  const row = [...cl.table].reverse().find(r => r.level <= L), out = {};
  for (const [k, v] of Object.entries((row && row.cols) || {})) { const m = /^\+?(\d+)/.exec(String(v)); out[k] = m ? +m[1] : 0; }
  return out;
}
/** Proficiencies the character's features and background hand out on their own: {skills:[names], saves:[abilities]}. A skill the player also ticked keeps its rank; this only lifts untrained skills to proficient. */
export function grantsOf(ch) {
  const out = { skills: [], saves: [] }; if (!ch || (ch.system && ch.system !== '5e') || ch.freeform) return out;
  const bg = RULES.backgrounds[slugOf(ch.background)]; if (bg) out.skills.push(...(bg.skills || []));
  for (const id of featureIdsOf(ch)) for (const e of (RULES.features[id].effects || [])) if (e.kind === 'set') {
    if (e.what === 'skill') out.skills.push(e.value); else if (e.what === 'save') out.saves.push(...(e.value === 'all' ? ['str', 'dex', 'con', 'int', 'wis', 'cha'] : [e.value])); }
  return out;
}
/** True when the character has the feature, either picked by hand (traits) or derived from class, level, species and so on. */
export const hasFeature = (ch, id) => !!ch && ((ch.traits || []).includes(id) || featureIdsOf(ch).includes(id));
/** Decisions the character still has to make for its class and level (slice 7c): subclass, fighting style, expertise. [{id, text}]; empty for a freeform sheet. Nothing here changes a roll until the player decides. */
export function choicesDue(ch) {
  if (!ch || (ch.system && ch.system !== '5e') || ch.freeform) return [];
  const cl = RULES.classes[slugOf(ch.class)]; if (!cl) return []; const L = levelOf(ch), out = [], ids = featureIdsOf(ch);
  const firstSub = Math.min(...subclassesFor(ch.class).flatMap(s => s.table.map(r => r.level)));
  if (Number.isFinite(firstSub) && L >= firstSub && !subclassOf(ch)) out.push({ id: 'subclass', text: `Choose your ${cl.subclassLabel || 'subclass'} (Edit, Subclass). Its features arrive once it is set.` });
  if (ids.some(i => /^fighting-style/.test(i)) && !(ch.traits || []).some(t => /^style-/.test(t))) out.push({ id: 'fighting-style', text: 'Pick a Fighting Style (Edit, Traits).' });
  const grants = cl.table.filter(r => r.level <= L).reduce((n, r) => n + r.features.filter(f => /^expertise/.test(f)).length * 2, 0);
  const skills = (ch.proficient && ch.proficient.skills) || {}, have = Object.values(skills).filter(v => v >= 2).length;
  if (grants > have) out.push({ id: 'expertise', text: `Expertise: double your proficiency on ${grants - have} more skill${grants - have > 1 ? 's' : ''} (Edit, Skills).` });
  return out;
}
/** The character's pack features with their names, source and SRD text, in the order they arrive (for the sheet's Features fold). */
export const featureListOf = ch => featureIdsOf(ch).map(id => RULES.features[id]).map(f => ({ id: f.id, name: f.name, source: f.source || '', text: f.text || '', applied: Array.isArray(f.effects) && f.effects.length > 0 && f.review === 'ok' }));
