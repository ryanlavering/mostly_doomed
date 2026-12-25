/* PD-355 step 1: the boundary between the D&D layer (src/table, src/map) and the dice app.
   Everything the table and map need from the dice app arrives through host(), which is window.__pd (still the object tests and the
   playtest harness use). Nothing under src/table or src/map other than this file may name window.__pd; tests/table-boundary.spec.mjs
   enforces that, enforces an import allowlist, and fails if code uses a host member not declared here.
   Groups: dice = the roll pipeline and roll UI; characters = the character store and sheet; storage = the saved bag;
   rules = D&D rules (monsters, spells, potions, attacks, tracker) that merely live in the dice app today.
   Members are called defensively (callers test presence); the host may be undefined before the dice app has booted. */

export const HOST_MEMBERS = {
  bag:             { group: 'storage',    doc: 'The live bag object (read and mutated in place): bag.characters, bag.init (tracker rows, round, turn), bag.maps.' },
  save:            { group: 'storage',    doc: 'Persist the bag after the table mutated it.' },
  savedMaps:       { group: 'storage',    doc: 'Copies of the maps saved in the bag: [{id, name, enc, unrevealed, secret}].' },
  saveMap:         { group: 'storage',    doc: 'Save or overwrite a map record in the bag by name; returns its id.' },
  deleteMap:       { group: 'storage',    doc: 'Remove a saved map from the bag by id.' },
  charOps:         { group: 'characters', doc: 'The character store operations (list, hp, find, hitDice, spendHitDie, editItem, setHandGuard, ...): HP changes, roster reads, drawing and stowing weapons, and the guard the table registers so the sheet follows the weapon rule.' },
  memberCard:      { group: 'characters', doc: 'The character card (src/game/charcard.js) for one of this device\'s characters, by id, with the card\'s options; null when the bag does not hold it.' },
  publicMemberCard: { group: 'characters', doc: 'The same card drawn from a public card, showing only what that holds (another player\'s character).' },
  showSheet:       { group: 'characters', doc: 'Open a character of this device\'s bag in the side pane, from its name anywhere on the table (PD-435); (id, \'levelup\') opens the level-up screen (PD-465), (id, \'choices\') the sheet at what is still to decide.' },
  newCharacter:    { group: 'characters', doc: 'Open the bag creator (system, later); resolves with the new character id when the sheet closes, or null while it is not made. `later(id)` is called once it is made, also when it was left half typed in between.' },
  leftForm:        { group: 'characters', doc: 'The form left last on this visit, {title, go} or null: the bar over the map leads back to it.' },
  randomCharacter: { group: 'characters', doc: 'Create a quick random 5e character in the bag, {class, level, temporary} as asked (PD-451); resolves with its id.' },
  playAs:          { group: 'characters', doc: 'Select a character of the bag by id, so the Sheet tab shows it (nothing happens while dice are out or the bag is open).' },
  setPublic:       { group: 'characters', doc: 'Set the bag flag that shares a character automatically when its owner joins a table.' },
  healChar:        { group: 'characters', doc: 'Heal a character by n HP through the character ops; returns true on success.' },
  dropUndo:        { group: 'dice',       doc: 'Drop the sheet roll Undo, because the table replaced the state under it.' },
  renderLog:       { group: 'dice',       doc: 'Redraw the roll log and tracker UI after the table changed the bag under it.' },
  rollAttack:      { group: 'dice',       doc: 'Roll a character attack or damage key through the normal roll pipeline ({dis, adv, why} = with disadvantage or advantage, and the reason for the log; both cancel; {offhand} = this damage is, or is not, for the off hand; {crit} = this damage is a critical hit); returns {ok, total, nat20, nat1, ...}.' },
  throwDice:       { group: 'dice',       doc: 'Throw loose dice ("1d12+3d6") on the mat for the table; resolves with {ok, faces: {sides: [values]}}, or {ok: false} where the mat is not free or not seen (PD-450).' },
  throwAttack:     { group: 'dice',       doc: 'Throw a bot character\'s attack or damage dice on the mat and resolve with the landed result; canThrow() says whether the mat is free (PD-436).' },
  rollSave:        { group: 'rules',      doc: 'Roll a saving throw for a target (character or monster) against a DC ({dc, adv, dis, why}).' },
  attacksOf:       { group: 'rules',      doc: 'A character\'s attacks: [{key, label, bonus, ranged, reach, range, long, thrown, spell, slot, damageKey, flat}] (flat = the damage of a hit that rolls no dice).' },
  refreshSheet:    { group: 'characters', doc: 'Redraw the open character sheet after the table changed the character under it (not while someone types in it).' },
  defenseOf:       { group: 'rules',      doc: 'What the sheet shows for a character id: {ac, speed}, with armor, shield and features counted.' },
  gearGain:        { group: 'rules',      doc: 'How much a found item would help a character over what it uses now; 0 = not at all.' },
  gearUp:          { group: 'characters', doc: 'Take a carried item into use when it is better than what is in use, and put that away; returns the words for the log, or an empty string.' },
  spent:           { group: 'characters', doc: 'Why only a long rest helps this character now (out of hit points, spell slots or the like), in words; an empty string when a short rest will do.' },
  bedPrice:        { group: 'rules',      doc: 'A night at an inn per head, in copper, by the rule set; 0 = no such thing.' },
  purseOf:         { group: 'characters', doc: 'What a character has in coins: {cp: all of it in copper, text: the coins in words}.' },
  sellable:        { group: 'characters', doc: 'What a character could sell now and what a trader gives: [{id, name, cp}]; things in use are left out.' },
  shopping:        { group: 'rules',      doc: 'The next thing a bot buys from or sells to a trader ({trade, wares, off}, price(cp)): {act, name, type, cp, item, wear}, or null when it is done there.' },
  payCoins:        { group: 'characters', doc: 'Take copper out of a purse, change made (below 0: put it in); false when it is short.' },
  trade:           { group: 'characters', doc: 'The side of the sheet of a deal the table took: {act: buy|sell|bed, name, type, cp, item}; {ok, item}.' },
  stock:           { group: 'rules',      doc: 'What a trader of a kind (inn, arms, goods, healer) keeps for a party of that level: [{name, type, cp, q}], by the rule set.' },
  xpLeft:          { group: 'characters', doc: 'The XP a character is missing to the next level; null when that is not known or there is none.' },
  handsOf:         { group: 'rules',      doc: 'What a character holds: [{id, name, state: held|carried|dropped|stowed, need, kind, key, ranged, reach, range, long, thrown, light}] (PD-365); {equip, unequip, undrop} asks what it would be.' },
  monsterInfo:     { group: 'rules',      doc: 'Stat summary for a monster name: size, speed, ability mods, attacks, AC.' },
  damageFor:       { group: 'rules',      doc: 'Damage of a type against {cid} ({cid, rage: true} = raging, whatever the sheet here says) or {monster}: {applied, why} after resistance, immunity or vulnerability.' },
  monsterPool:     { group: 'rules',      doc: 'Every monster record from the loaded packs, for scene population.' },
  nextTurn:        { group: 'rules',      doc: 'Advance the initiative tracker one turn; returns the tracker rows.' },
  healFor:         { group: 'rules',      doc: 'Where a support bot\'s heal comes from: {kind:"slot"|"standin"|"none"}.' },
  spellsOf:        { group: 'rules',      doc: 'What a character can cast with an action or bonus action now: [{id, name, level, time, range, kind, slots, conc, ...}] (src/spellcast.js).' },
  newName:         { group: 'characters', doc: 'A made-up name for somebody the party meets: (rng, names to stay away from) (MD-25).' },
  heed:            { group: 'rules',      doc: 'How likely a character is to follow an order to the party, 0 to 1, by alignment (MD-59).' },
  nerve:           { group: 'rules',      doc: 'How a character leans when the party votes to stand (above 0) or flee (below 0), by alignment, class and species (MD-53).' },
  settle:          { group: 'rules',      doc: 'Decide what a bot\'s sheet leaves open (subclass, fighting style, Expertise); the words for what was chosen, or an empty string.' },
  powersOf:        { group: 'rules',      doc: 'Class features a character can use at the table: [{id, kind: die|touch|heal|rage|again|quick, name, time, left, max, hint, range, die, dice, on}], by rule set (MD-28).' },
  usePower:        { group: 'rules',      doc: 'Spend n uses (or points) of a class feature on the sheet and switch a rage on; returns {ok}.' },
  endPower:        { group: 'rules',      doc: 'Switch a class feature that lasts (a rage) off on the sheet.' },
  castNow:         { group: 'rules',      doc: 'Cast a spell from the list by id, with a slot of the given level: spends the slot or innate use, sets concentration, logs it; returns {ok, level} or {ok: false, error}.' },
  castHeal:        { group: 'rules',      doc: 'Spend a level-1 slot on Cure Wounds; returns {ok, level}.' },
  castWord:        { group: 'rules',      doc: 'Spend a level-1 slot on Healing Word; returns {ok, level}.' },
  hasPotion:       { group: 'rules',      doc: 'Does the character carry a healing potion.' },
  drinkPotion:     { group: 'rules',      doc: 'Drink the character\'s healing potion; returns {ok, ...}.' },
  giveAwayPotion:  { group: 'rules',      doc: 'Hand the character\'s potion to an ally; returns {ok, dice}: what it heals.' },
};

/** The dice app's window.__pd, or undefined before it has booted (or under node). */
export const host = () => (typeof window !== 'undefined' ? window.__pd : undefined);
