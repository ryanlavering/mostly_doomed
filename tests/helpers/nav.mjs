// Getting around the game's own screens: the start screen, the characters panel, a sheet. Specs use these instead of naming selectors.
export const navFor = page => ({
  page,
  /** The characters panel with the list of characters ("My characters"). */
  async openChars() {
    if (!(await page.locator('#charpanel').isVisible())) await page.locator('#tabledrawer [data-start="Characters"]').click();
    else if (!(await page.locator('#charlist .lnew').count())) { await page.locator('#charback').click(); await page.locator('#tabledrawer [data-start="Characters"]').click(); }
    await page.locator('#charlist .lnew').waitFor();
  },
  /** A character's sheet, by name (or the first one): what the table and the list do when a character is tapped. */
  async openSheet(name) {
    const ok = await page.evaluate(name => { const list = window.__pd.charOps.list(), c = name ? list.find(x => x.name === name) || list.find(x => x.name.includes(name)) : list[0]; return !!c && window.__pd.showSheet(c.id); }, name || null);
    if (!ok) throw new Error('no character to open: ' + name);
    await page.locator('#charpanel .ch-subtab').first().waitFor();
  },
});
