/* What a character says with a spell that is spoken at somebody (owner, 2027-01-01): an insult, one word of command, a kind word. Pure.
   Nothing is sent: every device takes the same line from the public "casts" event (its id is the dice), so all of them read the same words. */
export const QUIPS = {
  'vicious mockery': ['I have met doors with more wit than you.', 'Your mother still tells people you drowned.', 'Is that your face, or did you lose a bet?', 'You fight like somebody is paying you to lose.', 'Even your shadow is trying to leave.', 'I would insult your armor, but it is clearly the brains here.', 'You smell like a decision you will regret.', 'Somewhere a village is missing you. They are celebrating.', 'I have seen better swings at a pillow fight.', 'You are the reason dungeons have signs.', 'Did you dress in the dark, or did the dark refuse?', 'They will put your name on a grave and misspell it.', 'I would call you a worthy foe, but I was raised honest.', 'Your battle cry sounds like a question.'],
  'hellish rebuke': ['You will regret that. Briefly.', 'Touch me again and it gets warmer.', 'My patron says hello.', 'Burn. I will wait.', 'That hurt. Your turn.', 'I know somebody who collects people like you.', 'Here, hold this fire.', 'Wrong one. Very wrong one.', 'You hit me. My patron noticed.', 'Ow. Also: fire.', 'I signed a contract for exactly this.', 'Read the small print. It is burning.'],
  'command': ['Halt!', 'Kneel!', 'Grovel!', 'Stop!', 'Sit!', 'Stay!', 'Wait!', 'Freeze!'],
  'charm person': ['You and I are old friends, remember?', 'What a lovely face. Put the blade down.', 'We got off on the wrong foot.', 'You look like somebody who listens.', 'There is no need to fight. I like your boots.', 'Surely we met at that wedding?', 'Come now, would I lie to you?', 'You seem far too clever for this.'],
  'healing word': ['Up you get!', 'Not today. Get up!', 'Walk it off!', 'You are not finished yet!', 'On your feet!', 'No dying. We talked about this.', 'Breathe. Good. Now hit something.', 'Stay with us!', 'It is only blood. You have more.', 'Nobody carries you. Up!'],
  'mass healing word': ['Everybody up!', 'Nobody dies on my watch!', 'Deep breath, all of you!', 'Up, the lot of you!', 'We are not finished here!', 'Together now!'],
  'hold person': ['Stay exactly where you are.', 'Do not move. No, really.', 'Not one step.', 'Hold that thought. And everything else.', 'You look better as a statue.', 'Still. Very still.'],
  'hold monster': ['Down! Stay down!', 'Not one claw.', 'Be still, beast.', 'You look better as a statue.'],
  'bane': ['May your boots always be wet.', 'May your aim match your manners.', 'Bad luck to you, and all who stand near you.', 'I curse your every other swing.', 'May your blade find only air.', 'Nothing will go right for you today.'],
  'bless': ['Go on. Somebody is watching over you.', 'Luck with you, all of you!', 'Strike true!', 'May your dice be kind.', 'Chins up, blades up!', 'You are blessed. Do not waste it.'],
  'laughter': ['So a goblin walks into a tavern…', 'Have you heard the one about the mimic?', 'Knock, knock.', 'Look at your hat. Just look at it.', 'What do you call an orc with a plan? Me neither.', 'Pull my finger.'],
  'sleep': ['Hush now.', 'It is well past your bedtime.', 'Sweet dreams.', 'Shhh. Lie down.', 'Count the sheep. Slowly.', 'You look so very tired.'],
  'suggestion': ['You would much rather be elsewhere.', 'Is that your horse running away?', 'You left a candle burning at home.', 'A walk would do you good.'],
  'power word stun': ['Enough.', 'Silence.'],
  'power word kill': ['Die.', 'End.'],
};
QUIPS['tasha’s hideous laughter'] = QUIPS['hideous laughter'] = QUIPS.laughter;
const low = n => String(n || '').toLowerCase().replace(/'/g, '’');
/** The line for `name`, the same for the same `seed`; '' for a spell nobody says anything with. */
export function quipOf(name, seed) {
  const l = Object.hasOwn(QUIPS, low(name)) ? QUIPS[low(name)] : null; if (!l) return '';
  let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.codePointAt(0), 16777619); h ^= h >>> 15; return l[(h >>> 0) % l.length];
}
