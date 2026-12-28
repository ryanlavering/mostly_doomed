/* MD-143: writes src/art/paths.js, the drawings that USE in src/art/icons.js names, and src/guide/icons.svg, those the guide shows, from a copy of https://github.com/game-icons/icons
   node scripts/art/build-icons.mjs <the copy> */
import { readFileSync, writeFileSync } from 'node:fs';
import { USE } from '../../src/art/icons.js';
const from = process.argv[2], out = {}; if (!from) throw new Error('Say where the icons are.');
for (const file of [...new Set(Object.values(USE))].sort()) {
  const svg = readFileSync(`${from}/${file}.svg`, 'utf8'); if (/transform=|<(circle|rect|polygon|g)\b/.test(svg) || !svg.includes('viewBox="0 0 512 512"')) throw new Error(`${file}: more than plain paths`);
  const d = [...svg.matchAll(/<path\b[^>]*?\bd="([^"]*)"/g)].map(m => m[1]).filter(p => !/^M0 0h512v512H0z$/i.test(p)).join('');
  if (!d || /[^MmZzLlHhVvCcSsQqTtAaEe0-9 ,.+-]/.test(d)) throw new Error(`${file}: not a path`);
  /* two decimals are enough; numbers may stand without a space between them ('10.004.5', '.5.0004'), and must not run into one */
  const parts = p => p.match(/\d*\.\d+|\d+|[^\d.]+/g), numbers = p => parts(p).filter(x => /\d/.test(x)).length;
  out[file] = parts(d).reduce((p, x) => { if (!/\d/.test(x)) return p + x; const r = String(+(+x).toFixed(2)).replace(/^0\./, '.'), last = (p.match(/[\d.]+$/) || [''])[0]; return p + (last && !(r[0] === '.' && last.includes('.')) ? ' ' : '') + r; }, '');
  if (numbers(out[file]) !== numbers(d)) throw new Error(`${file}: numbers lost in rounding`);
}
writeFileSync(new URL('../../src/art/paths.js', import.meta.url), `/* Written by scripts/art/build-icons.mjs from the icons of game-icons.net, CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/); the first part of a name is its artist. See NOTICE.md. */\nexport const PATHS = {\n${Object.entries(out).map(([k, d]) => `  '${k}': '${d}',`).join('\n')}\n};\n`);

const guide = readFileSync(new URL('../../src/guide/index.html', import.meta.url), 'utf8'), shown = [...new Set([...guide.matchAll(/icons\.svg#(\w+)/g)].map(m => m[1]))].sort();
writeFileSync(new URL('../../src/guide/icons.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg"><!-- game-icons.net, CC BY 3.0, see NOTICE.md -->\n${shown.map(n => `<symbol id="${n}" viewBox="0 0 512 512"><path d="${out[USE[n]]}"/></symbol>`).join('\n')}\n</svg>\n`);
