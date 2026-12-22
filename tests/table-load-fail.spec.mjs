// The Table button tells the truth when the table module does not load: a hosted page asks for a reload and shows the error; only a single-file build says it needs the hosted page.
import { test, expect } from './helpers/app.mjs';

for (const [kind, built, want] of [['hosted page', false, /did not load\. Reload the page/], ['single-file build', true, /needs the hosted page/]])
  test(`table load failure on a ${kind}`, async ({ page, app }) => {
    await app.open({ query: 'tablenet=loopback' });
    await page.route('**/src/table/tablepane.js*', (r) => r.abort());
    await app.nav.toPlay();
    if (built) await page.evaluate(() => { document.getElementById('main-src').textContent = 'import * as THREE from "three";'; });
    await page.click('#partybtn');
    await expect.poll(() => app.errors.length).toBe(3);   // the blocked file, the import error, the alert
    expect(app.errors.find((e) => e.startsWith('alert: '))).toMatch(want);
    app.errors.length = 0;   // all expected here
  });
