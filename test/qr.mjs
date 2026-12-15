import {chromium} from '/home/ryan/code/pretty_dice/node_modules/@playwright/test/index.mjs'
const b = await chromium.launch(); const p = await b.newPage(); await p.goto('http://localhost:8130/index.html')
const r = await p.evaluate(async () => {
  const {drawQR, decodeBlob} = await import('./src/qr.js'); const {parseInvite} = await import('./src/table.js')
  const url = location.origin + '/index.html#TBL1.' + btoa(JSON.stringify({l: 'x'.repeat(22), p: 'y'.repeat(22), a: 'ryanlavering/game_table'})).replace(/=+$/, '')
  const out = []
  for (const px of [300, 120]) { // 120px ≈ a small/low-res screenshot
    const c = document.createElement('canvas'); drawQR(c, url, px)
    const blob = await new Promise(r => c.toBlob(r, 'image/png'))
    const text = await decodeBlob(blob); out.push({px, len: url.length, ok: text === url, invite: !!parseInvite(text)})
  }
  return out
})
console.log(JSON.stringify(r)); await b.close(); if (!r.every(x => x.ok && x.invite)) process.exit(1)
