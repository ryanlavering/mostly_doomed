# Characters

A character is a sheet that lives in your bag. It keeps scores, saves, skills, HP, items and notes, and it rolls its own dice with the right bonuses already added. Characters are saved with the bag and are private to your device: a DM cannot see a player's sheet, and each player rolls on their own device.

Open the **Bag** and choose the **Characters** tab (next to Designs and Sets).

## Make a character

**+ Add character** opens the creator.

- **Quick start:** pick a *leaning* (Balanced, Brute, Sneak, Scholar, Paladin, Charmer or Goblin) and press **Fill it all in for me**. The leaning decides which scores get the better dice and which skills are picked. The random buttons next to the Name, Species, Class, Background and Alignment fields roll just that field.
- **Ability scores**, three ways:
  - **Roll:** each score has **To the mat** (the dice rest on the table and you throw them) and a lightning button (rolled for you). A favoured score uses 5d6 keep the best 3, a neutral one 4d6 keep 3, a neglected one 3d6. **Roll all six** fills every score; once some are thrown it becomes **Roll the rest** and keeps what you have.
  - **Standard array** (15, 14, 13, 12, 10, 8): pick a value for each ability from its dropdown, or **Fill by leaning**.
  - **Point buy:** 27 points, scores 8 to 15.
- **Class, Species and Background** are lists you can pick from or type over. With **Standard rules** on, a standard class sets its hit die and two saving throws and limits your skill choices; switch it off to pick freely.
- **Skip to the full form** (it used to be called Fill in by hand) skips the creator and opens the plain Edit form, with the name, species, class, background and armor class you already typed carried over. A write-in class (one that is not on the standard list) gets no skills or saves marked for you: pick them in the Edit form.

## The sheet

- The top shows your **last roll** as a chip, then **HP**, **AC** and **XP**. Tap HP to take damage, heal or set it. The latest HP change shows beside it with **Undo**; every change is also written to the character's Log.
- **Tap a row** (a skill, save or ability) to put its dice on the mat, so you throw them. The **lightning** button on the row rolls it at once and shows the result without leaving the sheet. After a mat roll a **Back to NAME** chip returns to the sheet.
- **Traits** change rolls: Halfling Lucky rerolls a natural 1, Alert adds to initiative, Feral Instinct gives advantage on initiative, Jack of All Trades adds half your proficiency to untrained skills. A trait shows a tick when it is on (toggle them in Edit), and a roll shows a note saying what it did. Edit offers the traits that fit the character (Halfling Lucky for a Halfling, Rage and Feral Instinct for a Barbarian, and so on); with **Standard rules** off it offers them all. The **Situation** row on the sheet has **Advantage** and **Disadvantage** for everyone: switch one on and the next d20 roll uses it, then it switches off (both on cancel out). A trait such as **Rage** also appears there as a switch and stays on until you turn it off; Rage gives advantage on Strength checks and saves.
- **Initiative:** rolling Initiative from the sheet adds the character to the initiative tracker. The tracker is at the top of the **Log** tab of the table pane. In Play mode the Bag has its own **Table** and **Log** buttons that close it and switch the pane; in Design mode the cube button opens Utilities, so use **Switch to Play** first (the Log tab only exists in Play).
- **Weapon rows:** an **Equipped** melee, ranged or two-hand item whose name matches a weapon in the SRD pack (Longsword, Shortbow, Dagger and so on) adds an **Attack** row (d20 + Strength or Dexterity + proficiency) and a **Damage** row (the weapon's dice + the same modifier). Finesse and ranged weapons use Dexterity when it is higher. Unequipped items add no rows. Tick **Equipped** in the Add item form or on the item's card.
- **Spell rows:** an item named like an SRD spell (for example **Fire Bolt**, or **Scroll of Sacred Flame**) adds a **spell attack** row when the spell has an attack roll, a **Damage** row when its text gives damage dice, and a **save DC** line (8 + proficiency + casting modifier) when it asks for a saving throw. The casting ability comes from the class (Wizard Intelligence, Cleric Wisdom, Bard Charisma and so on); a class with no known casting ability falls back to Intelligence. The spell attack and save DC rows name the ability used, for example **(INT)**.
- Sheet rows use stat names (`d20+dex+prof`, `d20+str+level`) behind the scenes. Sets and the dock roll box take plain numbers: a set such as `d20+5` is fine, `d20+int+prof` is not yet (it says so when you try).

- **Dice design:** *Default* means the character has no design of its own, so its dice look like whatever is on the mat. Choose one of your bag's designs and **Use** puts it on the mat. The header chip in the Bag picks which character is rolling.
- **Level up:** **Level up…** works at any XP; applying it raises XP to that level's threshold if it was lower. The screen shows what 5e would give for Max HP.
- **Roll log name:** the character's name on a log line opens that sheet (at the top), with the dice chip beside it. Lightning rolls and mat rolls both add an advisory line when a condition applies (Poisoned, Frightened and so on); the dice are never changed.
- **Tracker entry:** with an empty tracker the Log tab shows **+ Initiative: add a name and score**; its form has a monster search, and when the search finds nothing an **Open Packs** link carries your words to the spell and item search.
- **Rolling as:** the Bag header chip says *No character* until you press **Use** on a sheet (it then reads *In use*); it is also a picker. A quick (lightning) roll shows a result card and logs "(quick)"; a plain **ability check** (Strength check and so on) has its own row under **Ability checks**.
- **Spell save DC:** the Actions list shows the DC and the spellcasting ability it came from, and the spell's damage row. A DC is a number for the DM to roll against, so it has no roll button. In the creator the score button reads **To the mat** the first time and **Throw again** after that.
- **Actions and folds:** attack, damage and spell lines come first as **Actions**, then Initiative, then **Saving throws** and **Skills**, which fold up (tap the heading; the choice is remembered on this device).
- **Starting scores** in the creator explain themselves: a short line under the method chips says what rolling, the standard array and point buy do. The standard array and point buy stop at 15; type an exact score (a 16, say) in **Edit** afterwards.

## Items, notes and log

- **Items:** add an item with a type icon, a number of uses (blank means durable) and notes. Typing a name offers matches from the items already in your bag and from a short built-in list. **Use** asks for a second tap to confirm and can be undone. If the notes say "Heals 2d4+2 HP" (any NdM, optionally +/- a number), using the item rolls that and heals the character; the log line shows the dice, and Undo restores the HP too. Items reorder with the arrow buttons. Conditions (Frightened, Poisoned…) are turned on from the chips under HP and AC on the sheet; they appear in the Character log and, when the character is in the initiative list on the same device, on its row.
- **Notes:** a 3 by 3 alignment grid with a one-line description for each, a backstory generator (**Keep** a part you like and roll the rest again, then **Use this**) and free notes.
- **Log:** the character's own history (rolls, HP, items, XP, levels, notes) with filter chips, **+ Event** for your own lines and **Undo** on the latest HP change or item use.

## Edit and level up

- **Edit** changes every field. **Max HP** is whatever you type; a hint shows what the standard rules would give. **Delete**, **Cancel** and **Save** sit beside the heading at the top (a copy stays at the bottom while you scroll). **Delete** asks for a second tap. **Spellcasting ability** picks the score spell attacks and save DCs use; leave it on *From the class* unless your character differs. **Standard rules** (on by default) fills in class saves and limits skills to the class picks plus the background's; turn it off to choose freely.
- Tap **XP** then **Level up…**. The level-up screen offers **To the mat** (throw the hit die yourself) or **Take the average**, shows the new Max HP, and asks for an ability score improvement at the levels that have one (+2 to one score or +1 to two, 20 at most). **Apply** is final.

**Taking a removal back.** Deleting a character is deliberately hard: **Delete** opens a panel and **Delete forever** stays off until you type the character's exact name. After that, deleting a character, removing an item, applying a level up and removing a row from the initiative tracker each show an **Undo** bar for about twelve seconds. Undo restores it as it was (a deleted character comes back with her log, items and bag-set links). After the bar goes, the way back is a saved bag file. Conditions are advisory notes only: they never change a roll on their own.

**Spell slots and rests.** A Bard, Cleric, Druid, Sorcerer or Wizard (full caster), a Paladin or Ranger (half caster, slots from level 2) and a Warlock (pact slots, all one level) get a row of **slot pips** on the sheet, from the SRD tables. Tap a pip to spend a slot, tap a spent one to give it back. Any other class can type its slots per level in **Edit** (an Eldritch Knight, say); what you type wins over the table. Rolling a leveled spell's attack (or, for spells with no attack roll, its damage) spends a slot automatically: the lowest slot that is left at or above the spell's level, so a spell goes up a level if the lower ones are gone. An **Undo** bar follows. With no slot left the roll still happens and the note says so. Scrolls, wands and staffs use their own charges and never spend a slot.

**Rests.** **Short rest** and **Long rest** on the sheet open a short panel first. A long rest gives back all spell slots, HP, half of the hit dice (at least one) and every item set to come back on a rest. A short rest gives back pact slots and items set to come back on a short rest, and lets you **spend a hit die** (it goes to the mat; the result plus the Constitution modifier heals). Exhaustion levels are not tracked, so lower them yourself. Both rests write one line in the character log and have an Undo bar (it takes back the whole rest, nothing earlier, and it is left out when the rest had nothing to restore; **×** closes the bar). An item that comes back on a rest needs a number of uses, so untick **Durable** and fill in **Uses left**. In an item's form, **Comes back on a rest** sets the rest and the number of uses it returns to.

**Movement.** A **Speed** pill sits beside AC on the 5e sheet: the species' SRD speed (Human 30, Dwarf 25, Halfling 25 and so on), or what you type in Edit. **Other movement** is free text (fly 30, swim 20) and shows when you hover the pill. Conditions add advisory lines under the pills (Grappled and Restrained: speed 0; Prone: crawling costs extra, standing up costs half your movement). Nothing changes the number or tracks movement used during a turn.

## Links that open a screen

Add these to the page address to land somewhere specific: `?room=play` or `?room=design`; `?char=Mira` (a name, an id or a 1-based number) with `&view=items`, `notes`, `log`, `edit` or `rest`; `?pane=table`, `games` or `log`; and `?demo=wizard` or `?demo=dm` to add a clearly named sample (Demo Wizard, or three tracker rows and an attack) so a link has something to show. `?notation=d4` sets the dice on the mat. They only press the controls you would.

A save spell's DC row (for example "Burning Hands save DC 13 (INT)") sits above that spell's damage row. Tap it, or its Log button, to post the DC to the roll log with nothing rolled; it spends the spell slot like an attack does, with Undo. The damage row does not spend a slot for a save spell.
