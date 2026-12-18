// Release notes shown in Help > New!. The first entry is the current release: its id re-arms the one What's new tingle once per release (see main.js, whatsnew).
// An item: {title, text, go?}. go (optional) is the "Show me" link: {room:'play'|'design', pane:'table'|'games'|'log', anchor:'#css', fill:'text for the roll box', say:'what you are looking at'}.
// If the target is not available (a game is running, the control is hidden) Help says so and stays open. Short descriptions; screenshots come later.
export const RELEASES=[
  {ver:'5.0', items:[
    {title:'Characters and the Sheet tab', text:'Make a character in the Bag, mark it In use, and the Sheet tab in Play shows it beside the dice. On a phone the sheet is a strip you can pull up to a panel. Tap a skill, save or attack to roll it with every modifier already worked out.', go:{room:'play', pane:'sheet', anchor:'#paneltabs [data-pane=sheet]', say:'The Sheet tab: your active character, with every roll one tap away.'}},
    {title:'Rolls that know your state', text:'Conditions, armor, weapons, fighting styles, class features and magic items change the roll for you, and the roll says why (hold the number for the parts). Advantage and disadvantage, rerolls, minimums and extra dice are applied; you only roll.', go:{room:'play', pane:'sheet', anchor:'#paneltabs [data-pane=sheet]', say:'Open a roll on the Sheet tab and hold the bonus to see where it comes from.'}},
    {title:'Spell list', text:'A Spells tab on the sheet: add spells from the SRD list, prepare them, and Cast spends the slot, starts concentration and rolls what the spell rolls. Domain, oath, circle and Tiefling spells arrive by themselves, and the level-up screen says what your new level adds.', go:{room:'play', pane:'sheet', anchor:'#paneltabs [data-pane=sheet]', say:'Spells is a tab on the sheet for any spellcaster.'}},
    {title:'Notes, log and Diary', text:'Notes fold above the character log under Notes & log. Edit your notes and the log keeps the first words of what changed, e.g. Diary: "Afterward, we slept...", with anything cut shown struck through.', go:{room:'play', pane:'sheet', anchor:'#paneltabs [data-pane=sheet]', say:'Notes & log is the last tab on the sheet.'}},
    {title:'DM look-up', text:'In the DM view, look up a player character or a monster for its stats, actions and Save DC buttons without leaving the table, and send damage or a save from there.', go:{room:'play', pane:'sheet', anchor:'#paneltabs [data-pane=sheet]', say:'The look-up sits at the top of the side pane in the DM view.'}},
    {title:'Signed dice and minimums', text:'A penalty die subtracts (1d20-1d4 for Bane), 2d6m2 counts any die below 2 as 2, and damage can reroll low dice. Your sheet rolls use these for you; you can also type them.', go:{room:'play', pane:'table', anchor:'#rollbox', fill:'2d6m2+3', say:'The roll box holds 2d6m2+3: each die counts at least 2. Press Roll.'}},
    {title:'Undo in the log', text:'Every change to a character leaves a log line, and the newest can be undone from the roll log with a confirm.', go:{room:'play', pane:'log', anchor:'#paneltabs [data-pane=log]', say:'The Log tab keeps the history and the latest Undo.'}},
  ]},
  {ver:'4.5', items:[
    {title:'Face options: ;fixed and ;variable', text:'Add ;fixed to a word list to set every word at the size of the smallest one: {"Red","Green";fixed}. The default is ;variable (you can write it): each word is sized to fill its own face.', go:{room:'play', pane:'table', anchor:'#rollbox', fill:'d3~d6{"Red","Green","Blue sky";fixed}', say:'The roll box holds a word die with ;fixed.'}},
    {title:'Reroll until it sticks: rr', text:'4d6rr1 keeps rerolling any die that shows a 1, up to 100 throws; the log shows each discarded value. r still rerolls once, and ro is accepted as a spelling of r.', go:{room:'play', pane:'table', anchor:'#rollbox', fill:'4d6rr1', say:'The roll box holds 4d6rr1. Press Roll.'}},
    {title:'Any script on a word die', text:'Cyrillic, Greek, Hebrew, Arabic, Hindi, Thai, Korean, Chinese, Japanese and emoji all work if your device has a font for them. Long text without spaces (Chinese, Japanese, Thai) now wraps between words, and the 32-character limit counts characters.'},
    {title:'What\'s new, in one place', text:'This tab replaces the release tour: one tingle on the menu per release, the help items together at the far end of the menu, and the menu opens by itself only on your first visit.', go:{room:'play', anchor:'#helpbtn', say:'The ? button opens Help; What\'s new is the star just above it in the menu.'}},
  ]},
  {ver:'4.4', items:[
    {title:'Words on faces', text:'Put your own words on a die: d3~d6{"Red","Green","Blue sky"} is a six-sided die that shows three words, each on two faces. The word is the result. Any script works if your device has a font for it.', go:{room:'play', pane:'table', anchor:'#rollbox', fill:'d3~d6{"Red","Green","Blue sky"}', say:'The roll box holds a word die. Press Roll.'}},
    {title:'Magic 8-ball', text:'Type magic8 in the roll box for the classic 20-answer 8-ball. 3magic8 rolls three; it combines with other dice, e.g. d6+magic8.', go:{room:'play', pane:'table', anchor:'#rollbox', fill:'magic8', say:'The roll box holds magic8. Press Roll.'}},
    {title:'Words on long dice and barrels', text:'Words run along the long axis of long dice and fill the face on barrels, prisms and gems. The Size slider now makes words bigger as well as smaller.'},
    {title:'Share a roll more easily', text:'Long face blocks show shortened in the title ({…}); hover it for the full text. The Help Rolling and Custom faces tabs have the new grammar.', go:{room:'play', anchor:'#helpbtn', say:'Open Help (the ? button) and see Rolling dice and Custom faces and packs.'}},
  ]},
  {ver:'4.3.3', items:[
    {title:'Gem numerals', text:'Gem dice show one numeral size per die, placed opposite each other, with sizes you can tune; the debug panel collapses and drags; the export panel refreshed.'},
  ]},
  {ver:'4.3.1', items:[
    {title:'Dreidel', text:'A new game (pot, gelt, nun / gimel / hey / shin, with computer players) and a die, d4~dreidel, that is tossed up spinning and lands on its point.'},
    {title:'Report a bug', text:'A menu link with version, engine, device and room prefilled. Nothing is sent until you submit it on GitHub.'},
    {title:'Settling and export', text:'Dice settle without any nudge, and leaning dice are flagged. Export shows a spinner while the model builds and offers a bare STL or 3MF first.'},
  ]},
  {ver:'4.3', items:[
    {title:'More dice', text:'Oddball dice for almost every N from d2 to d120, with barrel, long, gem and gum variants. Plain dN picks the best fair version; Approx. dice at least X% fair sets the bar.'},
    {title:'Export for 3D printing', text:'Save & export > Export STL (3D print): STL or 3MF in mm, flat or tip down with supports, number depth and grow; a whole set lays out on one plate.'},
    {title:'Camera and numerals', text:'The roll camera fits all the dice once, when the last one stops, and leaves you alone after you orbit or zoom. Numerals paint across rounded edges.'},
  ]},
  {ver:'4.2', items:[
    {title:'Rolls', text:'Per-die reroll (d20r1, 4d6r<=2), a physics reroll that waits for you, a quick roll history (Up and Down in the box), and a mat that follows the formula you type.'},
    {title:'Designs are looks', text:'Picking a design or a set no longer changes your dice. A die in a set can name its design (2d6@name); the game look is a draft in the Bag; Yacht can use d6 pips.'},
  ]},
  {ver:'4.1', items:[
    {title:'Story Dice', text:'Roll picture dice (emoji, symbols, hieroglyphs and more), put them in story order on numbered rings and rate the story. Sets are editable under Games.'},
    {title:'Picture dice and gravity', text:'Roll formulas can deal picture faces, such as 5d12{noto#1}. The Gravity slider runs from 1/64x to 2x, where 1x is real gravity.'},
  ]},
  {ver:'4.0', items:[
    {title:'Game table', text:'Built-in dice games with scoring (Yacht, Ten Thousand, Pig and more), advantage and disadvantage, keep highest and lowest, the dice bag with saved sets, and a quality ladder for weak devices.'},
  ]},
];
