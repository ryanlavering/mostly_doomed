/* MD-157: what is this device's own, at the top of Settings: sound, the pictures on the tokens, the dice, and whether the game waits while a menu is open. */
import { giLabel } from '../art/icons.js';
import { soundSet, setMuted, setVolume } from './sound.js';
import { tokenLook, setTokenLook, LOOKS } from '../map/tokenpic.js';
import { menuPause, setMenuPause } from './menupause.js';
import { pushSheet } from './sheets.js';

export function deviceBox({ t, $, isDM }) {
  const { v, muted } = soundSet(), again = () => t.emit('state');
  const slide = $('input', { type: 'range', min: '5', max: '100', step: '5', value: String(v), 'aria-label': 'Volume', 'aria-valuetext': `${v} percent${muted ? ', muted' : ''}`, 'data-volume': '' });
  /* while a finger is on it the page is not redrawn: a new slider would drop the drag */
  slide.addEventListener('pointerdown', () => { slide.dataset.hold = Date.now(); });
  slide.addEventListener('input', () => { if (slide.dataset.hold) slide.dataset.hold = Date.now(); setVolume(slide.value); });
  slide.addEventListener('change', () => { delete slide.dataset.hold; setVolume(slide.value, true); again(); });
  for (const e of ['pointerup', 'pointercancel']) slide.addEventListener(e, () => { delete slide.dataset.hold; });
  return $('div', { class: 'card devbox', 'data-devicebox': '' }, $('h2', {}, 'This device'),
    $('div', { class: 'row' }, $('button', { type: 'button', 'data-mute': '', 'aria-pressed': String(muted), onclick: () => { setMuted(!muted); again(); } }, ...giLabel(muted ? 'mute' : 'sound', muted ? 'Muted' : 'Mute')), slide),
    $('label', { class: 'row' }, $('span', {}, 'Tokens show'), $('select', { 'aria-label': 'Tokens show', 'data-tokens': tokenLook(), onchange: e => { setTokenLook(e.target.value); again(); } }, ...LOOKS.map(([k, l]) => $('option', Object.assign({ value: k }, k === tokenLook() ? { selected: '' } : {}), l)))),   // MD-109, MD-142
    isDM ? $('label', { class: 'row' }, $('input', Object.assign({ type: 'checkbox', 'data-menupause': '', onchange: e => { setMenuPause(e.target.checked); again(); } }, menuPause() ? { checked: '' } : {})), $('span', {}, 'Pause the game while a menu is open')) : null,
    $('button', { type: 'button', class: 'mi', 'data-todice': '', onclick: () => pushSheet('dice') }, ...giLabel('dice', 'How your dice are rolled')));   // MD-16
}
export const DEVICE_CSS = `
#tabledrawer [data-sheet=settings] label:has(input[type=checkbox]){display:flex;align-items:center;gap:8px;min-height:44px}
#tabledrawer .devbox .row{flex-wrap:nowrap;min-height:44px;align-items:center}#tabledrawer .home .devbox [data-mute]{flex:none;min-width:104px;min-height:44px}#tabledrawer .devbox [data-volume]{flex:1;min-width:0;height:44px;margin:0;touch-action:pan-y}#tabledrawer .devbox label>span{flex:1;min-width:0}#tabledrawer .devbox select{flex:none;min-height:44px;max-width:66%}#tabledrawer .devbox [data-menupause]{flex:none;width:24px;height:24px}`;
