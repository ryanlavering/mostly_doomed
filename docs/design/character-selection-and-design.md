# Character selection and dice design (cards PD-142.14.24 and .27)

Owner decisions, 2026-12-11 (from comments on the characters tester artifact, answered with the recommended option each time):

- **Select is its own action.** Looking at a card or sheet never selects. A **Use** button on the character card and on the sheet bar selects; tapping it again (or the x on the bag header chip) clears.
- **What selecting does:** it puts the character's dice design on the mat (when they have one and it is in the bag, and no game is running) and attributes dock rolls to them (the roll log entry carries the character, so the sheet's last-roll chip shows it). Their own set is not loaded; sheet-row rolls behave as before.
- **Bag header** always has three slots: the design (the existing thumbnail and name), the set on the mat ("No set" when none) and the character ("No character", dim, when none). Tapping the character slot opens the Characters tab.
- **Design chooser** in the creator and Edit form lists the bag's existing designs as chips plus **Default**. Creating a design stays in the Design tab. A character with no design shows the bag's first design as a stand-in on cards and in the header.
- **Persistence:** the selection is `bag.active.character`, saved with the bag and dropped on load if the character no longer exists.

Not done yet: the chip in roll log lines and initiative rows (card .24 lists them), trait effects on dock rolls, selecting from the header itself.
Tests: `tests/characters-select.spec.mjs`.
