#!/usr/bin/env python3
"""MD-142: the picture sheets for the tokens, src/map/art/*.png, and the list of what is on them, src/map/art/sheets.js.
Run:  python3 -I scripts/art/build-tokens.py <crawl/tiles clone> <kenney tiny dungeon folder> <tiny creatures folder>
Sources, all CC0 (NOTICE.md): github.com/crawl/tiles, kenney.nl/assets/tiny-dungeon, opengameart.org/content/tiny-creatures.
A monster's picture is cut to its ink and laid in the middle of its cell; layers of a hero keep their place, since they are laid on one another."""
import json, os, re, sys
from PIL import Image
CRAWL, TD, TC = sys.argv[1:4]
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'map', 'art')
A, N = CRAWL + '/releases/Ancient/Oct-5-2010/', CRAWL + '/releases/Nov-2015/'
AM, NM, NP = A + 'dc-mon/', N + 'mon/', N + 'player/'
UNKNOWN = set(re.findall(r'^- (\S+\.png)', open(CRAWL + '/TILES_UNDER_UNKNOWN_LICENSE.md').read(), re.M))
FILM = re.compile(r'aragorn|arwen|boromir|frodo|gandalf|gil-galad|gimli|isildur|legolas|merry|pipin|^sam\b|saruman|chunli|jessica|maxwell|^pj|vanhel|louise|donald')   # named after people of films, books and games: not used

FOES = {k: v for k, v in (l.split() for l in f'''
acolyte {AM}deep_elf_priest.png
air {AM}nonliving/air_elemental.png
angel {AM}angel.png
ant {AM}animals/soldier_ant.png
ape {AM}demons/hairy_devil.png
armor {NM}vault_guard.png
azer {NM}deep_dwarf.png
balor {AM}demons/balrug.png
bandit {NM}human.png
basilisk {AM}animals/komodo_dragon.png
bat {AM}animals/giant_bat.png
bear {AM}animals/bear.png
bearblack {AM}animals/black_bear.png
bearwhite {AM}animals/polar_bear.png
bee {AM}animals/killer_bee.png
beetle {AM}animals/boulder_beetle.png
beetlered {AM}animals/giant_beetle.png
boar {AM}animals/hog.png
bugbear {AM}big_kobold.png
bull {NM}animals/catoblepas.png
cat {N}player/felids/cat7.png
centaur {AM}centaur.png
centipede {N}UNUSED/monsters/giant_centipede.png
chain {AM}demons/iron_devil.png
cloaker {AM}animals/ghost_moth.png
construct {NM}nonliving/guardian_golem.png
crab {NM}undead/zombies/zombie_crab.png
crocodile {AM}animals/crocodile.png
cultist {AM}deep_elf_conjurer.png
cyclops {AM}cyclops.png
deathknight {NM}death_knight.png
demon {AM}demons/red_devil.png
demonbig {AM}demons/fiend.png
demongreen {AM}demons/rotting_devil.png
demonice {AM}demons/ice_devil.png
demonpit {AM}demons/pit_fiend.png
demontoad {AM}demons/green_death.png
demonwing {AM}demons/hellwing.png
doppelganger {AM}shapeshifter.png
dragon {AM}dragon.png
dragonblack {AM}shadow_dragon.png
dragonblue {AM}storm_dragon.png
dragongold {AM}golden_dragon.png
dragongreen {AM}swamp_dragon.png
dragonwhite {AM}ice_dragon.png
drake {N}UNUSED/monsters/forest_drake.png
drow {AM}deep_elf_soldier.png
druid {AM}deep_elf_summoner.png
dryad {NM}dryad.png
dwarf {AM}dwarf.png
earth {AM}nonliving/earth_elemental.png
efreet {AM}demons/efreet.png
elephant {AM}animals/elephant.png
elf {NM}elf.png
ettin {AM}ettin.png
eye {AM}great_orb_of_eyes.png
fire {AM}nonliving/fire_elemental.png
fish {AM}animals/big_fish.png
fly {AM}animals/giant_blowfly.png
frog {AM}animals/giant_frog.png
fungus {NM}fungi_plants/wandering_mushroom.png
gargoyle {AM}nonliving/gargoyle.png
ghost {AM}undead/ghost.png
ghoul {AM}undead/ghoul.png
giant {AM}hill_giant.png
giantfire {AM}fire_giant.png
giantfrost {AM}frost_giant.png
giantstone {AM}stone_giant.png
giantstorm {AM}titan.png
gnoll {AM}gnoll.png
gnome {N}UNUSED/monsters/gnome.png
goblin {AM}goblin.png
golemclay {AM}nonliving/clay_golem.png
golemflesh {AM}nonliving/flesh_golem.png
golemiron {AM}nonliving/iron_golem.png
golemstone {AM}nonliving/stone_golem.png
griffon {AM}griffon.png
guard {AM}deep_elf_knight.png
harpy {AM}harpy.png
hellhound {AM}animals/hell_hound.png
hippogriff {AM}hippogriff.png
hobgoblin {AM}hobgoblin.png
homunculus {AM}demons/quasit.png
hound {AM}animals/hound.png
hydra {AM}hydra5.png
imp {AM}demons/imp.png
jackal {AM}animals/jackal.png
jelly {AM}jelly.png
jellyblue {AM}giant_amoeba.png
kobold {AM}kobold.png
kraken {AM}animals/kraken_head.png
lamia {AM}greater_naga.png
lemure {AM}demons/lemure.png
lich {AM}undead/lich.png
lizard {AM}animals/iguana.png
magma {AM}nonliving/molten_gargoyle.png
manticore {AM}manticore.png
merfolk {AM}merfolk_fighter.png
minotaur {AM}minotaur.png
mist {AM}nonliving/insubstantial_wisp.png
mosquito {AM}animals/giant_mosquito.png
mouther {AM}pulsating_lump.png
mummy {AM}undead/mummy.png
mummylord {AM}undead/greater_mummy.png
naga {AM}naga.png
nagaguard {AM}guardian_serpent.png
necromancer {AM}necromancer.png
noble {AM}unique/norris.png
ogre {AM}ogre.png
oni {AM}ogre_mage.png
ooze {AM}ooze.png
orb {AM}nonliving/ball_lightning.png
orc {AM}orc.png
orcchief {AM}orc_warlord.png
orcfighter {AM}orc_warrior.png
priest {AM}deep_elf_high_priest.png
pudding {AM}undead/death_ooze.png
quasit {AM}demons/iron_imp.png
rakshasa {AM}demons/rakshasa.png
rat {AM}animals/rat.png
raven {N}UNUSED/monsters/raven.png
salamander {AM}animals/salamander.png
satyr {NM}satyr.png
scorpion {AM}animals/giant_scorpion.png
shadow {AM}undead/shadow.png
shark {NM}aquatic/shark.png
sheep {AM}animals/sheep.png
skelbeast {NM}undead/skeletons/skeleton_quadruped_large.png
skelbig {NM}undead/skeletons/skeleton_humanoid_large.png
skeleton {NM}undead/skeletons/skeleton_humanoid_small.png
skeletonknight {AM}undead/skeletal_warrior.png
snake {AM}animals/snake.png
snakebig {AM}animals/anaconda.png
sphinx {AM}sphinx.png
spider {AM}animals/wolf_spider.png
spiderbig {AM}animals/redback.png
spirit {AM}undead/phantom.png
sprite {AM}boggart.png
steam {AM}nonliving/vapour.png
succubus {AM}demons/hellion.png
swarm {AM}animals/worm.png
sword {NM}nonliving/spectral_sbl.png
tengu {NM}tengu.png
thug {AM}unique/edmund.png
toad {AM}animals/giant_toad.png
tree {NM}fungi_plants/treant.png
troll {AM}troll.png
turtle {AM}animals/alligator_snapping_turtle.png
unicorn {NM}holy/apis.png
vampire {AM}undead/vampire.png
vampirespawn {AM}undead/vampire_knight.png
vine {AM}fungi_plants/oklob_plant.png
warg {AM}animals/warg.png
wasp {AM}animals/yellow_wasp.png
water {AM}nonliving/water_elemental.png
wight {AM}undead/wight.png
wisp {AM}eye_of_devastation.png
witch {AM}unique/nergalle.png
wizard {AM}wizard.png
wolf {AM}animals/wolf.png
worm {AM}animals/lava_worm.png
wraith {AM}undead/wraith.png
wyvern {AM}wyvern.png
xorn {NM}demons/abomination_large3.png
yeti {AM}ice_beast.png
zombie {AM}undead/necrophage.png
zombiebig {NM}undead/zombies/zombie_ogre.png
'''.strip().splitlines())}

def p(*l): return [(A if f.startswith('@') else N) + 'player/' + f.lstrip('@') + '.png' for f in l]
BODIES = {   # who, and with which hair: two to choose from, so that two of a kind need not look alike
 'human1': p('base/human_m', 'hair/brown1'), 'human2': p('base/human_f', 'hair/fem_black'), 'human3': p('base/human_f', 'hair/fem_red'), 'human4': p('base/human_m', 'hair/brown2', '@beard/short_black'),
 'elf1': p('base/elf_f', 'hair/fem_yellow'), 'elf2': p('base/elf_m', 'hair/elf_black'), 'dwarf1': p('base/dwarf_m', '@beard/long_red'), 'dwarf2': p('base/dwarf_m', '@beard/long_white'),
 'halfling1': p('base/halfling_m', 'hair/brown2'), 'halfling2': p('base/halfling_f', 'hair/pigtails_brown'), 'gnome1': p('base/gnome_m', '@beard/short_white', 'head/cone_red'), 'gnome2': p('base/gnome_f', 'hair/pigtails_yellow', 'head/cone_blue'),
 'dragon1': p('base/draconian_red_m'), 'dragon2': p('base/draconian_gold_m'), 'fiend1': p('base/demonspawn_pink', 'head/horns1'), 'fiend2': p('base/demonspawn_red_f', 'head/horns3'),
 'orc1': p('@base/orc_m'), 'orc2': p('@base/orc_f', 'hair/fem_black')}
OUTFITS = {   # what each class wears, in two colours
 'barbarian1': p('legs/loincloth_red', 'boots/middle_brown3', 'body/animal_skin', 'hand1/axe_executioner2'), 'barbarian2': p('legs/pants_short_brown', 'boots/short_brown2', 'body/belt1', 'hand1/great_sword_slant'),
 'bard1': p('legs/pants_red', 'boots/middle_brown', 'body/vest_red', 'hand1/rapier', 'head/feather_red'), 'bard2': p('legs/pants_blue', 'boots/middle_gray', 'body/shirt_vest', 'hand1/rapier2', 'head/feather_green'),
 'cleric1': p('boots/middle_brown', 'body/robe_white_blue', 'hand1/mace', 'hand2/shield_kite1'), 'cleric2': p('boots/middle_brown', 'body/robe_white_red', 'hand1/mace2', 'hand2/shield_knight_rw'),
 'druid1': p('boots/middle_brown', 'body/robe_green', 'hand1/staff_organic'), 'druid2': p('boots/middle_brown', 'body/robe_brown', 'hand1/staff_mummy'),
 'fighter1': p('boots/middle_gray', 'legs/leg_armour01', 'body/half_plate', 'hand1/long_sword_slant', 'hand2/shield_kite1'), 'fighter2': p('boots/middle_brown3', 'legs/leg_armour02', 'body/bplate_metal1', 'hand1/war_axe', 'hand2/lshield_green'),
 'monk1': p('legs/pants_orange', 'body/karate'), 'monk2': p('body/monk_blue', 'hand1/quarterstaff'),
 'paladin1': p('boots/middle_gold', 'legs/leg_armour03', 'body/plate_and_cloth', 'hand1/broadsword', 'hand2/shield_knight_blue'), 'paladin2': p('boots/middle_gray', 'legs/leg_armour04', 'body/plate_and_cloth2', 'hand1/sword_three', 'hand2/lshield_gold'),
 'ranger1': p('legs/pants_darkgreen', 'boots/middle_brown', 'body/leather_green', 'hand1/bow', 'head/hood_green'), 'ranger2': p('legs/pants_brown', 'boots/middle_brown', 'body/leather2', 'hand1/bow_two', 'head/hood_ybrown'),
 'rogue1': p('legs/pants_black', 'boots/middle_brown3', 'body/leather_heavy', 'hand1/dagger_slant', 'head/hood_gray'), 'rogue2': p('legs/pants_black', 'boots/middle_gray', 'body/leather_stud', 'hand1/short_sword_slant', 'head/hood_black2'),
 'sorcerer1': p('boots/middle_brown', 'body/robe_red_gold', 'hand1/rod_ruby'), 'sorcerer2': p('boots/middle_brown', 'body/robe_cyan', 'hand1/rod_blue'),
 'warlock1': p('boots/middle_gray', 'body/robe_purple', 'hand1/staff_skull'), 'warlock2': p('boots/middle_gray', 'body/robe_black_red', 'hand1/staff_evil'),
 'wizard1': p('boots/middle_brown', 'body/robe_blue', 'hand1/staff_mage', 'head/wizard_blue'), 'wizard2': p('boots/middle_brown', 'body/robe_red', 'hand1/staff_ruby', 'head/wizard_red'),
 'artificer1': p('legs/pants_brown', 'boots/middle_brown', 'body/leather_metal', 'hand1/hand_crossbow'), 'artificer2': p('legs/pants_brown', 'boots/middle_brown', 'body/jacket2', 'hand1/large_mace'),
 'plain1': p('legs/pants_brown', 'boots/middle_brown', 'body/shirt_white1', 'hand1/short_sword_slant'), 'plain2': p('legs/pants_blue', 'boots/middle_brown', 'body/shirt_blue', 'hand1/dagger_slant')}
BACKS = {'cape1': p('cloak/red'), 'cape2': p('cloak/blue'), 'capedark': p('cloak/black')}

# the small set: numbers of the tiles as the makers count them; d = Tiny Dungeon, c = Tiny Creatures
TINY = {k: v for k, v in (l.split('=') for l in '''zombie=c1 skeleton=c2 vampire=c3 fire=c4 shadow=c5 eye=c6 vine=c8 worm=c9 goblin=c11 orc=c12 sprite=c13 fungus=c14 giant=c15 wendigo=c16 warden=c17 knight=c18 redknight=c19 darkknight=c20 minotaur=c21 lamia=c23 wolf=c24 warg=c25 lizard=c26 merfolk=c27 dragonwhite=c31 dragonblue=c32 dragonblack=c33 dragon=c34 dragongreen=c35 angel=c36 demon=c39 imp=c40 snake=c41 snakebig=c42 ogre=c43 yeti=c44 ape=c45 firebig=c46 water=c47 earth=c48 air=c49 ice=c50 horse=c51 unicorn=c52 pegasus=c53 seahorse=c54 nightmare=c55 steam=c57 fish=c65 witch=c66 hood=c5 wild=c68 flame=c30 sage=c38 djinn=c110 undead=c69 gargoyle=c70 shark=c173 beholder=c76 naga=c77 kobold=c79 jelly=c81 pudding=c87 wisp=c90 hound=c94 cat=c95 mummy=c96 lich=c97 viking=c98 ghoul=c100 hag=c101 bugbear=c102 cockatrice=c104 griffon=c105 hippogriff=c106 sphinx=c107 raven=c137 eagle=c133 hydra=c111 drake=c112 tentacle=c113 tree=c114 deadtree=c116 owlbear=c118 plant=c122 fiend=c124 troll=c125 golemclay=c127 golemstone=c128 golemiron=c129 camel=c130 owl=c131 bat=c139 bee=c141 mosquito=c142 ant=c143 beetle=c144 centipede=c145 scorpion=c146 frog=c148 crocodile=c149 turtle=c150 goat=c153 sheep=c154 zebra=c156 lion=c157 tiger=c158 elephant=c159 boar=c161 deer=c163 bear=c164 bearwhite=c165 gorilla=c167 dog=c169 rhino=c171 whale=c174 weasel=c177 badger=c180
crab=d110 spider=d122 rat=d123 rathuge=d124 ghost=d121 slime=d108 cyclops=d109 mimic=d92 sword=d104 batbrown=d120
wizard=d84 man1=d85 man2=d86 dwarf1=d87 woman1=d88 armor=d96 guard=d97 squire=d98 woman2=d99 elder=d100 rogue=d111 ranger=d112'''.split())}

def load(f):
    b = os.path.basename(f); assert b not in UNKNOWN, f'{b}: licence not known'; assert not FILM.search(b), f'{b}: named after somebody'
    return Image.open(f).convert('RGBA')
def stack(fs):
    im = Image.new('RGBA', (32, 32))
    for f in fs: t = load(f); assert t.size == (32, 32), (f, t.size); im.alpha_composite(t)
    return im
def clear(im):   # the small tiles come on black: what is black and joined to the edge is no picture
    im = im.convert('RGBA'); px = im.load(); w, h = im.size; q = [(x, y) for x in range(w) for y in range(h) if x in (0, w - 1) or y in (0, h - 1)]; seen = set()
    while q:
        x, y = q.pop()
        if (x, y) in seen or not (0 <= x < w and 0 <= y < h): continue
        seen.add((x, y)); c = px[x, y]
        if c[3] == 0 or c[:3] == (0, 0, 0): px[x, y] = (0, 0, 0, 0); q += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    return im
def thin(im):   # their dark edge is two dots wide: one is taken off, so that a token shows more of its ring
    px = im.load(); w, h = im.size; bare = lambda x, y: not (0 <= x < w and 0 <= y < h) or px[x, y][3] == 0; dark = lambda c: c[3] and max(c[:3]) < 75
    for x, y in [(x, y) for x in range(w) for y in range(h) if dark(px[x, y]) and any(bare(x + a, y + b) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)))]: px[x, y] = (0, 0, 0, 0)
    return im
def middle(im, s):   # its ink in the middle of the cell, and how large that is
    b = im.getbbox(); c = im.crop(b); assert max(c.size) <= s, c.size; o = Image.new('RGBA', (s, s)); o.paste(c, ((s - c.width) // 2, (s - c.height) // 2)); return o, max(c.size)
def sheet(name, s, cells):
    im = Image.new('RGBA', (16 * s, (len(cells) + 15) // 16 * s)); at = {}
    for i, (k, (t, ink)) in enumerate(cells): im.paste(t, (i % 16 * s, i // 16 * s)); at[k] = [i, ink]
    f = os.path.join(HERE, name + '.png'); im.save(f, optimize=True); print(name, len(cells), 'pictures', os.path.getsize(f), 'bytes'); return {'size': s, 'at': at}

gone = [f for l in [FOES.values(), *BODIES.values(), *OUTFITS.values(), *BACKS.values()] for f in l if not os.path.exists(f)]; assert not gone, 'no such file:\n' + '\n'.join(gone)
crawl = [(k, middle(load(f), 32)) for k, f in FOES.items()] + [('=' + k, (stack(l), 32)) for d in (BACKS, BODIES, OUTFITS) for k, l in d.items()]
tiny = [(k, middle(thin(clear(Image.open((TD if v[0] == 'd' else TC) + '/Tiles/tile_%04d.png' % int(v[1:])))), 16)) for k, v in TINY.items()]
out = {'crawl': sheet('crawl', 32, crawl), 'tiny': sheet('tiny', 16, tiny)}
open(os.path.join(HERE, 'sheets.js'), 'w').write('// Written by scripts/art/build-tokens.py; change that, not this. For each set the size of a cell and {name: [which cell, how large the ink is]}; 16 cells in a row; "=" is a layer of a hero.\nexport const SHEETS = ' + json.dumps(out, separators=(',', ':')) + ';\n')
