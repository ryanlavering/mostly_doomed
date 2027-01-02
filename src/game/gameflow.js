// New game, New scene and the party (docs/design/first-settling.md, lane B): the steps and the ways between them. The table pane binds it to the table; nothing here is shared game state.
// A new game has three steps: Who plays? (start.js), Party (the Party sheet), Scene (the Roll the scene sheet). That one is under way is kept in this tab, so a reload keeps the step.
import { el } from './icons.js';
import { partyScreen, picking, pickTitle, closePick } from './partyscreen.js';
import { partyOf, fighting, isDM, others, remember, markDead, settle, freshen, resetTable, seatLast, seat, sheets, sheetOf, living, tableRules, lastGame, ruleSets, rulesName, rulesTrial } from './roster.js';
import { sheet, sheetId, sheetDepth, openSheet, pushSheet, backSheet, homeSheets } from '../table/sheets.js';
import { keepCharacter } from '../table/party.js';
import { clearScene, setRolls, beginScene } from '../table/scenepane.js';
import { setTough } from '../table/tough.js';
import { partyOver } from '../table/over.js';
import { rng as mapDice } from './scenelook.js';
import { rulesOf } from '../characters.js';
import { host } from '../table/host.js';
import { viewByMode } from '../map/layers.js';
import { bringHabits } from '../table/habits.js';
import { setDecide } from '../table/decide.js';
import { saveCopy, copyText } from './saves.js';
import { download } from './savedlist.js';

const NEW = 'md.play.newgame';
const get = () => { try { return sessionStorage.getItem(NEW) === '1'; } catch { return false; } };
const set = on => { try { if (on) sessionStorage.setItem(NEW, '1'); else sessionStorage.removeItem(NEW); } catch {} };
const until = (test, ms = 8000) => new Promise((res, rej) => { const end = Date.now() + ms, look = () => test() ? res() : Date.now() > end ? rej(new Error('timed out')) : setTimeout(look, 60); look(); });

export function makeFlow({ packRef }) {
  let c = null;   // the pane: {table(), drawer, setStart(bool), startSolo(), startHost(name), invite(), play(cid), tokenImage}
  let restored = false, moving = false;
  const view = () => c.table().view();
  /** A new game whose scene has not begun. */
  const setting = () => { const t = c.table(), v = t.active && view(); return get() && !!v && v.ready && isDM(v) && !v.game.map; };

  function toParty() { closePick(); openSheet('party'); }
  function editParty() { closePick(); if (setting() && sheetDepth() > 1) backSheet(); else pushSheet('party'); }

  /* ---- what the start screen asks ---- */
  /** The stored game in a few words, or null. */
  function game() {
    const t = c.table(); if (!t.active) return null;
    const v = view(), g = v.ready ? v.game : null;
    return { ready: !!g, place: (g && g.map && g.map.label) || '', title: (v.ready && v.title) || 'your table', dm: !!g && isDM(v), friends: g ? others(v).map(m => m.name) : [], over: !!g && !!partyOver(g), setting: setting(),
      round: g && g.enc && g.enc.phase === 'combat' && !g.enc.defeat ? g.enc.round : 0, party: g ? partyOf(g).map(({ c: e }) => e.card.name) : [] };
  }
  /** The rules to choose from, and the last game's. */
  const rules = () => { const list = ruleSets(), was = lastGame().rules; return { list: list.map(id => ({ id, name: rulesName(id), trial: rulesTrial(id) })), last: list.includes(was) ? was : list[0] }; };
  /** Temporary heroes still standing in the game that is about to end: they can be kept first. */
  function survivors() {
    const t = c.table(), v = t.active && view(); if (!v || !v.ready || !isDM(v)) return [];
    return partyOf(v.game).map(({ c: e }) => sheetOf(e.card.cid)).filter(ch => ch && ch.temporary && !ch.temporary.visit && !ch.temporary.lent && living(v.game, ch));
  }
  const keep = id => keepCharacter(c.table(), id);

  /** End what is stored: note the party, rest the living, then leave it (a table with friends is closed for them). */
  async function end() {
    const t = c.table(); if (!t.active) return;
    const v = view();
    if (v.ready && isDM(v)) { remember(v.game); settle(v.game); if (v.iAmHost && others(v).length) t.submit('close'); }
    set(false); homeSheets(); await t.leave();
  }
  /** Step 1 is answered. `mode`: 'solo' | 'friends'; `ruleId`: the rule set of the new game. */
  async function begin(mode, name, ruleId = rules().last, whole = false) {
    if (moving) return false; moving = true;
    try {
      const t = c.table(); closePick(); homeSheets();
      let again = false, invite = false;
      if (t.active && view().ready) {
        const v = view(), mine = isDM(v), friends = others(v).length > 0, same = tableRules(v.game) === ruleId;
        if (mine && setting()) {   // the same new game, an answer changed: a table's rules are fixed, and playing alone means nobody else is at it
          if (!same || (mode === 'solo' && friends)) { remember(v.game); again = same; if (v.iAmHost && friends) t.submit('close'); await t.leave(); }
          else invite = mode === 'friends' && !friends;
        } else if (mine && mode === 'friends' && friends && same) { remember(v.game); settle(v.game); if (!resetTable(t)) return false; }
        else await end();
      } else if (t.active) await end();
      c.drawer.solo = mode === 'solo';
      const fresh = !t.active;
      if (fresh) { try { localStorage.removeItem('md.table.cid'); } catch {} if (mode === 'solo') await c.startSolo(); else c.startHost(name); }
      await until(() => t.active && view().ready && isDM(view()));
      try { if (mode === 'friends') localStorage.removeItem('md.party.solo.' + t.meta.roomId); else localStorage.setItem('md.party.solo.' + t.meta.roomId, '1'); } catch {}
      if (mode === 'solo') viewByMode(t.meta.roomId); else try { localStorage.removeItem('md.table.eyes.' + t.meta.roomId); } catch {}   // MD-79
      if (!view().game.rules && t.submit('g/rules', { id: ruleId }) === false) return false;
      bringHabits(t, mode === 'solo' && !whole ? v => setDecide(t, v) : null);   // MD-178; "Get doomed already!" always runs by itself
      if (whole) return true;   // MD-128: the party and the place come with it
      set(true); c.setStart(false);
      await until(() => c.drawer.querySelector('[data-home]'));
      if (again) seatLast(t);
      toParty();
      if (invite) c.invite();
      return true;
    } catch (e) { console.warn('new game', e); return false; }
    finally { moving = false; }
  }
  /** MD-128: what the card offered, for real: a new table for one, its four heroes, its danger, its place, and in. */
  async function doom(offer) {
    if (offer.heroes.some(h => h.own && !sheetOf(h.own))) return false;
    if (!await begin('solo', undefined, offer.rules, true)) return false;
    try {
      const t = c.table(), room = t.meta.roomId; setTough(offer.danger);
      for (const made of offer.heroes) { if (made.own) { freshen(made.own); if (!seat(t, sheetOf(made.own), true)) return false; continue; } const id = await host().randomCharacter({ system: offer.rules, made, temporary: { room, at: Date.now(), since: 0 } }); if (!seat(t, sheetOf(id), true)) return false; }
      setRolls(t, offer.rolls); homeSheets(); c.setStart(false);   // the map is measured when it comes: not behind the start screen
      if (beginScene(t, view().game, offer.rolls, mapDice(offer.rolls))) return true; c.setStart(true); return false;
    } catch (e) { console.warn('doom', e); return false; }
  }
  /** MD-135: the player's own characters who could be on the card: of these rules and alive, also in the game on the table. */
  function mine(ruleId) { const t = c.table(), v = t.active && view(), g = v && v.ready ? v.game : null; return sheets().filter(ch => !ch.temporary && rulesOf(ch) === ruleId && living(g, ch)); }
  /** Continue, and Continue's party button. */
  async function resume(party) {
    c.setStart(false);
    try { await until(() => view().ready && c.drawer.querySelector('[data-home]')); } catch { return; }
    const v = view();
    if (party) toParty(); else if (isDM(v) && !v.game.map) { if (partyOf(v.game).length) openSheet('roll'); else toParty(); }
  }
  /** Same party, another place. Nothing changes until Begin. */
  function newScene() { clearScene(c.table()); closePick(); openSheet('roll'); }

  /* ---- what the table pane asks ---- */
  /** After every redraw: keep the note of who is playing; a begun scene ends the new game's steps; a reload in the steps comes back to them. */
  function watch() {
    const t = c.table(); if (!t.active) { restored = false; return; }
    const v = view(); if (!v.ready) return;
    if (v.game.map) { restored = true; if (isDM(v)) remember(v.game); if (get()) set(false); }
    else if (!restored && !c.drawer.atStart && c.drawer.querySelector('[data-home]')) {
      if (!get()) restored = true;
      else if (setting()) { restored = true; if (!sheet()) toParty(); }   // just after a reload the table does not yet say who the DM is: wait for that
    }
    if (sheetId() !== 'party' && picking()) closePick();
  }
  /** The head of the two full screens, or null for an ordinary sheet. `back`: the button's word; `stay`: it leaves the sheet open. */
  function head(id, g) {
    const t = c.table(), step = setting();
    if (id === 'party') {
      if (picking()) return { title: pickTitle(), sub: 'Party', back: 'Party', stay: true, leave: () => { closePick(); t.emit('state'); } };
      if (step) return { title: 'Party', sub: 'New game, step 2 of 3', back: 'Back', leave: () => c.setStart(true, 'who') };
      return { title: 'Party', sub: `${partyOf(g).length} at the table`, back: sheetDepth() > 1 ? 'Back' : 'Table' };
    }
    if (id === 'roll') {
      if (step) return { title: 'Set the scene', sub: 'New game, step 3 of 3', back: 'Back', leave: () => toParty() };
      return { title: g.map ? 'New scene' : 'Set the scene', sub: others(view()).length ? 'Your table' : 'Just me', back: g.map ? 'Table' : 'Start', leave: g.map ? null : () => c.setStart(true) };
    }
    return null;
  }
  /** The Party sheet's content. */
  function party({ t, g, view: v, me }) {
    const next = setting() ? { label: 'Next: set the scene', needs: true, run: () => { closePick(); if (sheetDepth() > 1) backSheet(); else pushSheet('roll'); } }
      : { label: 'Done', run: () => { closePick(); if (sheetDepth() > 1) backSheet(); else homeSheets(); } };
    return partyScreen({ t, g, view: v, me, isDM: isDM(v), packRef: packRef(), play: c.play, tokenImage: c.tokenImage, next });
  }
  /** "Roll the scene" as scenelook drew it: the warning, what the dead do, and the maps to choose by hand. */
  let mapsOpen = false;   // the sheet is drawn again on every change of the table: the list stays open
  function scene(card, { t, g, maps }) {
    if (!card.matches('[data-key="sceneroll"]')) return card;
    const foot = card.querySelector('.sfoot'), begin = card.querySelector('[data-begin]');
    const standing = partyOf(g).filter(({ c: e }) => ((g.dying || {})['c:' + e.card.cid] || {}).st !== 'dead').length;
    if (g.map) {
      const h = card.querySelector('h1'); if (h.textContent === 'Next adventure' || h.textContent === 'Roll the scene') h.textContent = 'Somewhere new';
      const words = fighting(g) ? `Begin ends this fight and leaves ${g.map.label || 'this place'}.` : `Begin leaves ${g.map.label || 'this place'}. The party comes along.`;
      card.querySelector('.sbox').before(el('p', 'preason', words));
    }
    if (partyOf(g).length && !standing) { begin.disabled = true; card.querySelector('.spicks').before(el('p', 'preason', 'Everyone has fallen. Edit the party first.')); }
    begin.addEventListener('click', () => {   // before the card's own handler (capture): the dead stay behind
      const now = t.view().game; markDead(now);
      if (now.halt) t.submit('g/pause', { on: false });
      for (const { uid, c: e } of partyOf(now)) if (e.seat && ((now.dying || {})['c:' + e.card.cid] || {}).st === 'dead') t.submit('g/unseat', { id: uid });
    }, true);
    if (maps.length && !g.map) { const d = el('details', 'smaps'); d.open = mapsOpen; d.addEventListener('toggle', () => { mapsOpen = d.open; }); d.append(el('summary', '', 'Or choose a map yourself'), ...maps); foot.before(d); }
    return card;
  }
  return { bind: pane => { c = pane; }, table: () => c.table(), game, rules, survivors, keep, end, begin, doom, mine, resume, newScene, editParty, save: () => saveCopy(c.table()), saveFile: async () => { const { text, rec } = await copyText(c.table()); download(text, rec); }, toParty, watch, head, party, scene };
}
