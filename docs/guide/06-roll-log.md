# The roll log

Every roll is recorded. Open the **Log** tab in the Play room to see it. If the panel is hidden (full view), bring it back with the arrow at the screen edge. While dice are rolling the panel dims and takes no clicks or typing; it works again when they settle.

![The roll log open beside a settled die](img/12-roll-log.png)

Each entry shows the total, the time and what was rolled. A roll typed into the dock or a notation box shows its formula (for example `d20` or `4x 1d20+2`); a roll of a saved set shows the set's name, and a ⚡ after it when you used the set's quick roll (⚡) button. For rolls of several dice or a group roll, the entry lists each die or each roll. A roll of picture dice (Story Dice, or a formula like `5d12{noto#1}`) names the pictures in the entry and shows no total, since a sum of pictures means nothing; the roll's story order is kept with it. Applying a set in the middle of a game neither rolls nor logs.

![On a phone: the Log tab in the panel below the table](img/27-phone-log.png)

## Name who is rolling

Type a name in **Who is rolling?** at the top and the entries that follow carry it. Useful when several people share a device.

## Label a roll

Tap **+ label** on an entry to add a note such as "Axe: damage".

## Track initiative

Tap **+ init** on any roll with a number total to add it to the **initiative list** at the top of the log. A group roll adds one row per roll.

![A group roll and the initiative list, sorted high to low](img/21-group-roll-initiative.png)

- **+ Add by hand** adds a name and a score yourself.
- The list is sorted high to low. Rows get default names ("Roll 1", "Roll 2"…); click a name to rename it ("Goblin 1").
- **Next** moves the highlight to the next row. When it wraps past the last row the **round** counter goes up.
- ✕ removes a row; **Clear** (in the initiative box) empties the list.
- The list is saved with the bag and exported with it. The Log tab shows a ⚔ mark and the row count while a list exists.
- Edit a **score** by tapping the number (the table agreed a different one): the row re-sorts. Rows with the same score show **tie**; open the row (▾) and use ▲ ▼ to set the order within the tie.

### Run a fight (DM kit)

Open a row with ▾ to track what a fight needs:

- **HP and AC:** type an amount and press **Damage**, **Heal** or **Set**; **Undo** takes back the last change. A monster at 0 HP is marked **Defeated** (the row shows a red **DOWN** pill and a strikethrough; Heal or Undo brings it back) (greyed, and **Next** skips it); healing brings it back. A row with no HP has **Add HP**.
- **Conditions:** tap the condition chips (Frightened, Poisoned, Prone…). The first three show on the row; hover or long-press a chip for the one-line rule. Conditions are reminders, not automation: when a *character* with Poisoned, Frightened, Prone and similar conditions rolls an attack, check or save, the log line adds an advisory note (for example "Poisoned: disadvantage on attack rolls") and the dice are not changed.
- **Damage lines:** a roll labelled *Damage* has an **Apply** button (it reads *Applied ✓* afterwards) that lists the combatants with HP; pick one to take the damage off. **Undo** works as for typed damage.
- **Target:** a line with a d20 (a sheet attack, a roll labelled attack, or any d20 roll from the dock) has **Target** when any combatant has an AC. Pick who it was against and the line shows **HIT** or **MISS** from that AC (a natural 20 always hits, a natural 1 always misses). **Clear target** removes it.
- **+ init:** appears on initiative rolls and on rolls you have labelled. Any other numeric line has a **⋯** menu with *Add to initiative*.
- **Compact:** in the tracker header, shows one line per row (AC and condition chips hidden); it is remembered on this device.
- **Add a group:** start from **+ Initiative: add a name and score** (when the tracker is empty) or the **+ Add by hand** link under the rows; in the form type a name, a count, HP and AC. "Goblin x3" (or Count 3) makes Goblin 1, 2, 3. Give a **Score** to share one score, or leave it empty and set **+init** to roll d20 + the modifier for each.
- **Presets:** **Save preset** keeps a name, HP, AC and modifier in the bag for next time; tap a preset to fill the form. Pretty Dice ships one **data pack**, the D&D 5e SRD 5.1 (CC-BY-4.0, with its attribution shown in the panel): 307 monsters (SRD only: for example Hobgoblin is there, Hobgoblin Captain is not), 314 spells and the weapons, armor, gear, magic items and conditions. Open **+ Initiative**, then type in **Search monsters in packs** (monsters only) and tap a result to fill the form with its name, HP, AC and initiative modifier; its attacks appear as roll chips on the row. The **Packs** link opens the pack list and a second search for Spells, Weapons, Armor, Gear, Magic items and Conditions (rule text opens on tap). You can import your own pack file there; a pack that is not redistributable stays on this device. Presets remain your own.
- **Player rows:** when a player on this device rolls Initiative from their sheet, the row is linked to that character: its HP, AC and conditions are the character's, and changing them in either place changes both. A player on another device is a plain row you keep yourself.

### Secret rolls

Press **Secret** in the dock before a roll (an ambush, a trap, a Perception check). That one roll is marked **secret** in your log and is left out of **Copy**, bag files and anything shared later; the switch then turns itself off. Secret keeps the result off the shared record, not off your own screen: the number still shows on this device.


## Result tables

If the set you rolled has a result table ([Sets and the editor](04-sets-and-editor.md)), the matching line, such as **→ Goblins**, appears in the entry.

## Copy and Save as text

**Copy** puts the whole log on the clipboard as plain text and **Save** downloads it as a `.txt`. One line per roll, oldest first, with date and time, roller, label, total and the dice, plus any result-table line. Paste it into your session notes.

**Clear** (at the top of the log) empties the list.

**Cover and Prone on Target.** Open a tracker row's details and use the **Cover** chips: None, Half, ¾ or Full. Half cover adds 2 to the AC an attack is rolled against, three-quarters adds 5 (the SRD 5.1 rules). A row with Full cover cannot be picked as a target; the menu says so. The Target list shows the effective AC ("AC 15 +2 half cover") and the result line says "with cover". A Prone target adds a note that attacks have advantage within 5 feet and disadvantage from farther; the note is advice, the roll is not changed. Cover is kept on the tracker row (where the target stands), not on the character sheet.
