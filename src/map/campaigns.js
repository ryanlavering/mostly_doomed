/* MD-254: the campaigns that come with the game: packs in src/campaigns, listed in its index.json. None there, or none to be read: the game is the same without. */
import { unpackCampaign } from './campaignpack.js';
import { cleanStoryMap } from './storymap.js';
let got = null, asked = false;
const file = n => fetch(new URL('../campaigns/' + n, import.meta.url)).then(r => r.ok ? r : Promise.reject(new Error(n)));
/** A pack's text as {id, title, teaser, maps: [sound ones]}, or null. */
export function readCampaign(text) { const p = unpackCampaign(text), maps = p ? (Array.isArray(p.data.maps) ? p.data.maps : []).map(m => cleanStoryMap(m).map).filter(Boolean) : []; return p && maps.length ? { ...p.head, maps } : null; }
/** The campaigns, once they have been fetched; `then` runs when they are there. */
export function campaigns(then = () => {}) {
  if (!asked) { asked = true; file('index.json').then(r => r.json()).then(l => Promise.all((Array.isArray(l) ? l : []).filter(n => /^[a-z0-9-]+\.mdpack$/.test(n)).slice(0, 20).map(n => file(n).then(r => r.text()).then(readCampaign).catch(() => null)))).then(l => { got = l.filter(Boolean); then(); }).catch(() => { got = []; }); }
  return got || [];
}
