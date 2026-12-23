import json,math
BG,CARD,LINE,FG,MUT,CTL,GOLD,US,THEM='#14161a','#1d2026','#343a46','#e8eaee','#a9b0bc','#252932','#ffd166','#9ecbff','#ff9f8f'
UI="font-family: system-ui, -apple-system, 'Segoe UI', sans-serif"
HEAD="font-family: 'Grenze Gotisch', Georgia, serif; font-weight: 600"
def page(name,title,w,h,body,logic='',props='',bg=BG,fluid=False):
    size=f"min-height: {h}px" if fluid else f"width: {w}px; height: {h}px; overflow: hidden"
    p=json.dumps({**json.loads(props or '{}'),"$preview":{"width":w,"height":h}}).replace("'","&#39;")
    s=f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Grenze+Gotisch:wght@500;600;700&amp;display=swap">
<style>
body{{margin:0;background:{bg};color-scheme:dark}}
a{{color:{US}}}a:hover{{color:#ffffff}}
button{{cursor:pointer}}
</style>
</helmet>
<div style="position: relative; box-sizing: border-box; {size}; background: {bg}; color: {FG}; {UI}; font-size: 16px; line-height: 1.35">
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{p}'>
class Component extends DCLogic {{
{logic or "renderVals() { return { gameName: this.props.gameName ?? 'Table' }; }"}
}}
</script>
</body>
</html>
'''
    open(f'project/{name}.dc.html','w').write(s)
P={'pause':'<path d="M8 5v14M16 5v14"/>','menu':'<path d="M4 7h16M4 12h16M4 17h16"/>','sword':'<path d="M19 4l-9 9M19 4h-4M19 4v4M7 12l5 5M9 15l-4 4"/>','boot':'<path d="M8 4v9l-3 3v3h14v-2l-7-3V4z"/>','spark':'<path d="M12 3v6M12 15v6M3 12h6M15 12h6M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3"/>','flag':'<path d="M6 21V4h11l-3 4 3 4H6"/>','one':'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 4-7 8-7s8 2 8 7"/>','many':'<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6M16 5a3.5 3.5 0 010 7M18 14c3 .6 4 3 4 6"/>','door':'<path d="M6 21V5l9-2v18M4 21h16M12 12v1"/>','book':'<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h11"/>','die':'<path d="M12 2l9 5v10l-9 5-9-5V7zM12 7l5 8H7zM12 2v5M3 7l4 8M21 7l-4 8M12 22v-7"/>','back':'<path d="M15 5l-7 7 7 7"/>','plus':'<path d="M12 5v14M5 12h14"/>','shield':'<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>','heart':'<path d="M12 20S4 15 4 9a4 4 0 018-1 4 4 0 018 1c0 6-8 11-8 11z"/>','star':'<path d="M5 20L17 8M15 3l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>','note':'<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>','bag':'<path d="M8 8c-4 4-5 7-4 10s4 3 8 3 7 0 8-3 0-6-4-10zM8 8h8M9 8L7 3h10l-2 5"/>'}
ic=lambda k,s=22,c='currentColor':f'<svg aria-hidden="true" width="{s}" height="{s}" viewBox="0 0 24 24" fill="none" stroke="{c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex: none; display: block">{P[k]}</svg>'
def hexa(x,y,n,r=17):
    pts=' '.join(f'{x+r*math.sin(i*math.pi/3):.1f},{y-r*math.cos(i*math.pi/3):.1f}' for i in range(6))
    return f'<polygon points="{pts}" fill="#ffd166" stroke="#1a1405" stroke-width="1.5"/><text x="{x}" y="{y+5.5}" text-anchor="middle" font-size="16" font-weight="800" fill="#1a1405">{n}</text>'
def tok(x,y,c,ini,col,foe=False,hp=1,act=False):
    X,Y=(x+.5)*c,(y+.5)*c;r=c*.41
    s=f'<rect x="{x*c+1}" y="{y*c+1}" width="{c-2}" height="{c-2}" rx="4" fill="#ffd16640" stroke="#ffd166" stroke-width="2.5"/>' if act else ''
    s+=f'<ellipse cx="{X+2}" cy="{Y+3}" rx="{r}" ry="{r}" fill="#000000" opacity=".45"/><circle cx="{X}" cy="{Y}" r="{r}" fill="{col}" stroke="{"#ff4a4a" if foe else "#0b0c0f"}" stroke-width="{3 if foe else 2}"/><text x="{X}" y="{Y+c*.12:.1f}" text-anchor="middle" font-size="{c*.35:.1f}" font-weight="700" fill="#ffffff">{ini}</text>'
    bw=c*.76; s+=f'<rect x="{X-bw/2:.1f}" y="{y*c+c-7}" width="{bw:.1f}" height="5" fill="#4a4f5c" stroke="#000000"/><rect x="{X-bw/2:.1f}" y="{y*c+c-7}" width="{bw*hp:.1f}" height="5" fill="{"#3fae5a" if hp>.5 else "#e0a02a" if hp>.25 else "#e0483a"}"/>'
    return s
def mapsvg(rows,c,extra='',light=None,label='Dungeon map',style=''):
    W,H=len(rows[0])*c,len(rows)*c; s=''
    for y,r in enumerate(rows):
        for x,ch in enumerate(r):
            v=(x*7+y*13+x*y*3)%4
            f={'#':'#090a0d','~':['#1f4f7d','#1d4a75','#225583','#1f4f7d'][v],'o':'#365a72','D':'#8a6526','S':'#2f6b45'}.get(ch,['#2b2f3a','#2d313c','#292d37','#2f333e'][v])
            s+=f'<rect x="{x*c}" y="{y*c}" width="{c}" height="{c}" fill="{f}" stroke="#444b5a" stroke-width=".7"/>'
            if ch in 'DS': s+=f'<rect x="{x*c+c*.3:.1f}" y="{y*c+c*.3:.1f}" width="{c*.4:.1f}" height="{c*.4:.1f}" fill="none" stroke="#f0c070" stroke-width="2"/>'
            if ch=='o': s+=f'<circle cx="{(x+.5)*c}" cy="{(y+.5)*c}" r="{c*.28:.1f}" fill="#5b7f96" stroke="#1c3342" stroke-width="1.5"/>'
    d=''
    if light:
        lx,ly,lr,i=light; d=f'<defs><radialGradient id="{i}" gradientUnits="userSpaceOnUse" cx="{lx}" cy="{ly}" r="{lr}"><stop offset="0" stop-color="#ffb347" stop-opacity=".34"/><stop offset=".45" stop-color="#7a3d10" stop-opacity=".22"/><stop offset="1" stop-color="#050608" stop-opacity=".93"/></radialGradient></defs>'
        s+=f'<rect width="{W}" height="{H}" fill="url(#{i})"/>'
    return f'<svg role="img" aria-label="{label}" width="{W}" height="{H}" viewBox="0 0 {W} {H}" style="display: block; {style}">{d}{s}{extra}</svg>'
R=["##########","#....#...#","#.~~.D...#","#.~~~#...#","#..~.#...#","####D#.o.#","#....D...#","#.o......#","#......~~#","####S#####"]
btn=f"display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 48px; box-sizing: border-box; padding: 0 14px; border-radius: 10px; border: 1px solid {LINE}; background: {CTL}; color: {FG}; font: 600 16px system-ui, sans-serif; text-decoration: none"
gold=btn.replace(CTL,GOLD).replace(f'color: {FG}','color: #1a1405').replace(LINE,GOLD)
ibtn=f"width: 44px; height: 44px; flex: none; display: grid; place-items: center; border-radius: 10px; border: 1px solid {LINE}; background: {CTL}; color: {FG}; padding: 0"
def top(a,b,right='',back=None):
    bk=f'<a href="{back[0]}" style="{ibtn}; width: auto; min-width: 44px; padding: 0 12px 0 6px; box-sizing: border-box; display: flex; align-items: center; gap: 2px; text-decoration: none; font-weight: 600; font-size: 15px">{ic("back",20)}{back[1]}</a>' if back else ''
    return f'<div style="height: 56px; box-sizing: border-box; display: flex; align-items: center; gap: 10px; padding: 0 8px; border-bottom: 1px solid {LINE}; background: {BG}">{bk}<div style="flex: 1; min-width: 0"><div style="font-weight: 700; font-size: 17px; line-height: 21px">{a}</div><div style="font-size: 14px; line-height: 18px; color: {MUT}">{b}</div></div>{right}</div>'
def ev(icon,html,n='',nc='#ff8f8f',side='#5f9ff0',big=False):
    return f'<div style="display: flex; align-items: center; gap: 9px; min-height: {42 if big else 30}px; padding: 0 8px; border-left: 4px solid {side}; font-size: {17 if big else 15}px; color: {FG if big else "#c9cdd5"}"><span style="width: 24px; height: 24px; flex: none; display: grid; place-items: center; border-radius: 6px; background: #2b3140">{ic(icon,15)}</span><span style="flex: 1; min-width: 0">{html}</span><b style="color: {nc}; font-size: {21 if big else 16}px">{n}</b></div>'
u=lambda t:f'<b style="color: {US}; font-weight: 600">{t}</b>'; m=lambda t:f'<b style="color: {THEM}; font-weight: 600">{t}</b>'
LOG=[ev('sword',f'{u("Thorn")} hits {m("Orc 1")}','−7',big=True),ev('spark',f'{u("Vex")} heals {u("Thorn")}','+5','#7fe3a4'),ev('sword',f'{m("Orc 2")} misses {u("Vex")}','miss',MUT,'#ff5a4a')]
def member(n,hp,mx,icon,me=False):
    p=round(hp/mx*100); c='#3fae5a' if p>50 else '#e0a02a'
    return f'<div style="flex: 1; min-width: 0; box-sizing: border-box; padding: 8px 9px; border-radius: 10px; border: {"2px solid "+GOLD if me else "1px solid "+LINE}; background: {CARD}"><div style="display: flex; gap: 6px; align-items: center; font-weight: 600; font-size: 15px">{ic(icon,17)}{n}</div><div style="height: 7px; border-radius: 4px; background: #4a4f5c; margin: 6px 0 4px; overflow: hidden"><div style="height: 7px; width: {p}%; background: {c}"></div></div><div style="font-size: 14px; color: {MUT}">{hp}/{mx}</div></div>'
PARTY=member('Thorn',21,28,'shield',True)+member('Vex',14,17,'star')+member('Oda',9,20,'note')
acts=f'<div style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px"><button style="{btn}; padding: 0 2px; gap: 5px; font-size: 15px">{ic("sword",17)}Attack</button><button style="{btn}; padding: 0 4px; font-size: 15px">{ic("boot",18)}Move</button><a href="Sheet.dc.html" style="{btn}; padding: 0 4px; font-size: 15px">{ic("book",18)}Sheet</a><button style="{gold}; padding: 0 2px; gap: 5px; font-size: 15px">{ic("flag",17)}End</button></div>'
# ---- start
c=46; toks=tok(4,6,c,'TH','#c23b57',hp=.8)+tok(3,7,c,'VX','#7a53c9')+tok(4,8,c,'OD','#2f8f83',hp=.45)+tok(7,6,c,'OR','#5d7a2b',True)
hero=mapsvg(R,c,toks,(200,320,290,'torch'),'A torch-lit crypt with three heroes and an orc waiting behind the door','position: absolute; left: -35px; top: -70px')
def mode(icon,a,b,href): return f'<a href="{href}" style="{btn}; justify-content: flex-start; gap: 14px; min-height: 62px; text-align: left">{ic(icon,25,GOLD)}<span style="display: block"><span style="display: block; font-size: 17px">{a}</span><span style="display: block; font-weight: 400; font-size: 14px; color: {MUT}">{b}</span></span></a>'
page('Main','Start screen',390,844,f'''<div style="position: absolute; left: 0; right: 0; top: 0; height: 390px; overflow: hidden">{hero}<div style="position: absolute; left: 0; right: 0; bottom: 0; height: 150px; background: linear-gradient(to bottom, rgba(20,22,26,0), {BG})"></div></div>
<div style="position: absolute; left: 16px; right: 16px; bottom: 16px; display: flex; flex-direction: column; gap: 9px">
<h1 style="margin: 0 0 4px; {HEAD}; font-size: 62px; line-height: 1; text-shadow: 0 2px 12px #000000">{{{{gameName}}}}</h1>
<a href="Fight.dc.html" style="{gold}; min-height: 66px; justify-content: space-between; text-align: left"><span style="display: block"><span style="display: block; font-size: 17px; font-weight: 700">Continue: The drowned chapel</span><span style="display: block; font-size: 14px; font-weight: 400">Round 3, Thorn's turn</span></span>{ic('sword',26)}</a>
{mode('one','Just me','Bots play whoever you do not','Scene.dc.html')}{mode('many','New table','Invite others with a link or a code','Scene.dc.html')}{mode('door','Join a table','Paste or scan an invite','Fight.dc.html')}
<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px"><a href="Characters.dc.html" style="{btn}">{ic('book',19)}Characters</a><a href="Dice.dc.html" style="{btn}">{ic('die',19)}Dice</a></div></div>''',props='{"gameName":{"editor":"text","default":"Table"}}')
# ---- fight
c=39; ft=''.join(f'<circle cx="{(x+.5)*c}" cy="{(y+.5)*c}" r="4" fill="#ffd166"/>' for x,y in[(4,7),(5,7)])+tok(6,6,c,'TH','#c23b57',hp=.75,act=True)+tok(3,7,c,'VX','#7a53c9',hp=.82)+tok(4,8,c,'OD','#2f8f83',hp=.45)+tok(7,6,c,'O1','#5d7a2b',True,.5)+tok(7,3,c,'O2','#5d7a2b',True)+hexa(6.5*c,5.55*c,17)+f'<text x="{7.95*c}" y="{5.75*c}" font-size="20" font-weight="800" fill="#ff8f8f" stroke="#000000" stroke-width="3" paint-order="stroke">−7</text>'
page('Fight','A fight on the phone',390,844,top("Thorn's turn",'Round 3 · you play Thorn',f'<button aria-label="Pause" style="{ibtn}">{ic("pause")}</button><a href="Main.dc.html" aria-label="Menu" style="{ibtn}">{ic("menu")}</a>')+f'''<div style="height: 390px; background: #050608">{mapsvg(R,c,ft)}</div>
<div style="border-top: 1px solid {LINE}; padding: 4px 6px 6px; display: flex; flex-direction: column; gap: 2px">{''.join(LOG)}</div>
<div style="position: absolute; left: 0; right: 0; bottom: 0; padding: 10px 8px 12px; display: flex; flex-direction: column; gap: 10px; border-top: 1px solid {LINE}; background: {BG}"><div style="font-size: 15px; background: #ffd16618; border-radius: 8px; padding: 8px 10px"><b>You have attacked.</b> Move 10 ft more, or end your turn.</div>{acts}<div style="display: flex; gap: 6px">{PARTY}</div></div>''')
# ---- scene
def roll(l,v): return f'<div style="display: flex; align-items: center; gap: 10px; min-height: 50px; padding: 0 4px 0 12px; border-bottom: 1px solid {LINE}"><span style="width: 74px; color: {MUT}; font-size: 15px">{l}</span><span style="flex: 1; font-weight: 600">{v}</span><button aria-label="Roll {l.lower()} again" style="{ibtn}; border: 0; background: none">{ic("die",22,GOLD)}</button></div>'
page('Scene','Roll the scene',390,844,top('Set the scene','Just me',back=('Main.dc.html','Start'))+f'''<div style="height: 236px; overflow: hidden; background: #050608; display: grid; justify-content: center">{mapsvg(R,24,tok(4,8,24,'',"#c23b57"))}</div>
<div style="padding: 10px 12px"><h1 style="margin: 0; {HEAD}; font-size: 34px; line-height: 1.1">The drowned chapel</h1><div style="border-radius: 10px; background: {CARD}; margin-top: 8px">{roll('Place','Crypt')}{roll('Time','Midnight')}{roll('Weather','Storm above')}{roll('Trouble','Something to find out')}</div>
<div style="display: flex; gap: 6px; margin-top: 12px">{PARTY}</div></div>
<div style="position: absolute; left: 12px; right: 12px; bottom: 16px; display: grid; grid-template-columns: 1fr 1.5fr; gap: 8px"><button style="{btn}; min-height: 54px">{ic('die',20)}Roll all</button><a href="Fight.dc.html" style="{gold}; min-height: 54px; font-size: 18px">Begin</a></div>''')
# ---- characters
def row(n,sub,icon,col,hp,mx,href='Sheet.dc.html',tag=''):
    return f'<a href="{href}" style="display: flex; align-items: center; gap: 12px; padding: 11px 12px; border-radius: 12px; border: 1px solid {LINE}; background: {CARD}; color: {FG}; text-decoration: none"><span style="width: 46px; height: 46px; flex: none; border-radius: 50%; display: grid; place-items: center; background: {col}">{ic(icon,24,"#ffffff")}</span><span style="flex: 1; min-width: 0; display: block"><span style="display: block; font-weight: 700; font-size: 17px">{n}</span><span style="display: block; font-size: 14px; color: {MUT}">{sub}</span></span><span style="font-size: 15px; text-align: right">{hp}/{mx}<span style="display: block; font-size: 14px; color: {MUT}">{tag}</span></span></a>'
page('Characters','My characters',390,844,top('My characters','4 living, 1 fallen',back=('Main.dc.html','Start'))+f'''<div style="padding: 12px; display: flex; flex-direction: column; gap: 9px"><div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px"><button style="{gold}">{ic('plus',20)}New</button><button style="{btn}">{ic('die',20)}Random</button></div>
{row('Thorn Ironbrow','Dwarf Fighter 3','shield','#c23b57',21,28,tag='in a fight')}{row('Vex Pennywhistle','Half-Elf Cleric 3','star','#6a46b5',14,17,tag='in a fight')}{row('Oda Marsh','Human Bard 3','note','#23756b',9,20,tag='in a fight')}{row('Fenn','Halfling Rogue 1','sword','#8a5a1e',9,9,tag='level up')}
<div style="opacity: .8">{row('Mabel (joined the choir)','Aasimar Barbarian 1','heart','#4a4f5c',0,12)}</div></div>
<div style="position: absolute; left: 12px; right: 12px; bottom: 16px; padding: 12px 14px; border-radius: 12px; background: #1c2a3f; font-size: 15px; display: flex; gap: 12px; align-items: center">{ic('bag',26,US)}<span>One bag for both games: these characters are in Pretty Dice too.</span></div>''')
# ---- sheet
ab=''.join(f'<div style="text-align: center; padding: 8px 0; border-radius: 10px; background: {CARD}"><div style="font-size: 14px; color: {MUT}">{a}</div><div style="font-size: 21px; font-weight: 700">{b}</div></div>' for a,b in[('Str','+3'),('Dex','+1'),('Con','+2'),('Int','0'),('Wis','+1'),('Cha','−1')])
big=lambda i,a,b:f'<div style="flex: 1; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 10px 0; border-radius: 10px; background: {CARD}">{ic(i,22,GOLD)}<span><b style="font-size: 21px">{b}</b> <span style="font-size: 14px; color: {MUT}">{a}</span></span></div>'
def atk(n,b,d): return f'<div style="display: flex; align-items: center; gap: 8px; padding: 8px 8px 8px 12px; border-radius: 10px; background: {CARD}"><span style="flex: 1; font-weight: 600">{n}</span><button onClick="{{{{hit}}}}" style="{btn}; min-height: 44px">Hit {b}</button><button onClick="{{{{dmg}}}}" style="{btn}; min-height: 44px">{d}</button></div>'
page('Sheet','Character sheet',390,844,top('Thorn Ironbrow','Dwarf Fighter 3',back=('Fight.dc.html','Table'))+f'''<div style="padding: 12px; display: flex; flex-direction: column; gap: 10px"><div style="display: flex; gap: 8px">{big('heart','of 28','21')}{big('shield','AC','18')}{big('boot','ft','25')}</div><div style="display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px">{ab}</div>
<h2 style="margin: 6px 0 0; font-size: 17px">Attacks</h2>{atk('Battleaxe','+5','1d8+3')}{atk('Handaxe','+5','1d6+3')}
<h2 style="margin: 6px 0 0; font-size: 17px">Once per rest</h2><div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px"><button style="{btn}">Second Wind</button><button style="{btn}">Action Surge</button></div></div>
<div style="position: absolute; left: 12px; right: 12px; bottom: 16px; display: flex; flex-direction: column; gap: 10px"><div role="status" style="display: flex; align-items: center; gap: 14px; padding: 12px 14px; border-radius: 12px; border: 1px solid {GOLD}; background: {CARD}"><svg aria-hidden="true" width="56" height="60" viewBox="0 0 56 60"><polygon points="28,2 53,16 53,44 28,58 3,44 3,16" fill="{GOLD}"></polygon></svg><span style="position: absolute; left: 15px; width: 56px; text-align: center; font-size: 25px; font-weight: 800; color: #1a1405">{{{{total}}}}</span><span><b>{{{{what}}}}</b><span style="display: block; font-size: 14px; color: {MUT}">{{{{how}}}}</span></span></div>
<a href="Mat.dc.html" style="{btn}">{ic('die',20,GOLD)}Throw it on the mat instead</a></div>''',logic='''state = { total: 17, what: 'Battleaxe: to hit', how: 'd20 showed 12, plus 5' };
roll(sides, plus, what) { const d = 1 + Math.floor(Math.random() * sides); this.setState({ total: d + plus, what, how: `d${sides} showed ${d}, plus ${plus}` }); }
renderVals() { return { ...this.state, hit: () => this.roll(20, 5, 'To hit'), dmg: () => this.roll(8, 3, 'Damage') }; }''')
# ---- dice settings
opt=lambda i,a,b:f'<label style="display: flex; gap: 12px; padding: 14px; border-radius: 12px; border: 1px solid {LINE}; background: {CARD}; cursor: pointer"><input type="radio" name="dice" value="{i}" checked="{{{{is{i}}}}}" onChange="{{{{pick{i}}}}}" style="width: 22px; height: 22px; margin: 1px 0 0; flex: none; accent-color: {GOLD}"><span><b style="font-size: 17px">{a}</b><span style="display: block; font-size: 15px; color: #c3c8d1; margin-top: 2px">{b}</span></span></label>'
page('Dice','How dice are rolled',390,844,top('Dice','How your rolls are made',back=('Main.dc.html','Start'))+f'''<div style="padding: 14px 12px; display: flex; flex-direction: column; gap: 10px">{opt('A','Rolled for you','At once. The number shows on the map and in the log. Nothing else to load.')}{opt('B','I throw mine','Your own rolls go on the Pretty Dice mat, over the lower half of the table. Bots still roll at once.')}{opt('C','Everyone on the mat','Bots throw too. Slower, and best on a big screen.')}</div>
<div style="position: absolute; left: 12px; right: 12px; bottom: 16px"><sc-if value="{{{{mat}}}}" hint-placeholder-val="{{{{ true }}}}"><div style="padding: 14px; border-radius: 12px; background: #1f3a2e; display: flex; flex-direction: column; gap: 10px"><div style="display: flex; align-items: center; gap: 14px"><svg aria-hidden="true" width="64" height="70" viewBox="0 0 64 70"><polygon points="32,2 61,18 61,52 32,68 3,52 3,18" fill="#7a2140"></polygon><polygon points="32,18 50,47 14,47" fill="#a33358"></polygon><path d="M32 2V18M3 18L32 18L61 18M3 52L14 47L3 18M61 52L50 47L61 18M32 68L14 47M32 68L50 47" stroke="#d98aa4" stroke-width="1.2" fill="none"></path><text x="32" y="42" text-anchor="middle" font-size="17" font-weight="800" fill="{GOLD}">20</text></svg><span><b>Garnet set</b><span style="display: block; font-size: 15px; color: #d5e3da">Thrown with the design from your bag</span></span></div><a href="Mat.dc.html" style="{btn}">Try a throw</a></div></sc-if></div>''',logic='''state = { v: 'B' };
renderVals() { const v = this.state.v, pick = x => () => this.setState({ v: x }); return { isA: v === 'A', isB: v === 'B', isC: v === 'C', mat: v !== 'A', pickA: pick('A'), pickB: pick('B'), pickC: pick('C') }; }''')
# ---- mat
def d20(cx,cy,r,n,rot):
    p=[(cx+r*math.sin(math.radians(60*i+rot)),cy-r*math.cos(math.radians(60*i+rot))) for i in range(6)]
    t=[(cx+r*.56*math.sin(math.radians(120*i+rot)),cy-r*.56*math.cos(math.radians(120*i+rot))) for i in range(3)]
    q=lambda *a:' '.join(f'{x:.1f},{y:.1f}' for x,y in a)
    s=f'<ellipse cx="{cx+12}" cy="{cy+20}" rx="{r}" ry="{r*.9}" fill="#000000" opacity=".35"/>'
    fs=[(p[0],p[1],t[0]),(p[1],t[1],t[0]),(p[1],p[2],t[1]),(p[2],p[3],t[1]),(p[3],t[2],t[1]),(p[3],p[4],t[2]),(p[4],p[5],t[2]),(p[5],t[0],t[2]),(p[5],p[0],t[0]),(t[0],t[1],t[2])]
    for f,col in zip(fs,['#a8385c','#8a274a','#5d1732','#4c1128','#5d1732','#6b1b3a','#8a274a','#a8385c','#c04d72','#9c3055']): s+=f'<polygon points="{q(*f)}" fill="{col}" stroke="#e09ab2" stroke-width="1" stroke-linejoin="round"/>'
    return s+f'<text x="{cx}" y="{cy+r*.14:.1f}" text-anchor="middle" font-size="{r*.42:.0f}" font-weight="800" fill="{GOLD}">{n}</text>'
felt=f'<svg role="img" aria-label="A garnet twenty-sided die on the mat showing 12" width="390" height="330" viewBox="0 0 390 330" style="display: block"><defs><radialGradient id="felt" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#2f5a45"/><stop offset="1" stop-color="#14291f"/></radialGradient></defs><rect width="390" height="330" fill="url(#felt)"/>{d20(190,160,82,12,8)}</svg>'
page('Mat','A throw on the Pretty Dice mat',390,844,top('Thorn attacks Orc 1','Battleaxe, +5 to hit',back=('Fight.dc.html','Map'))+f'''<div style="height: 310px; overflow: hidden; background: #050608"><div style="margin-top: -80px">{mapsvg(R,c,ft.replace(hexa(6.5*c,5.55*c,17),'').split('<text x="'+str(7.95*c))[0])}</div></div>
<div style="border-top: 3px solid {GOLD}">{felt}</div>
<div style="position: absolute; left: 0; right: 0; bottom: 0; height: 145px; box-sizing: border-box; padding: 10px 12px 16px; background: {BG}; display: flex; flex-direction: column; justify-content: space-between"><div style="display: flex; align-items: baseline; gap: 10px"><b style="font-size: 40px; line-height: 1; color: {GOLD}">17</b><span>12 + 5: <b>a hit</b>. Now throw 1d8+3.</span></div><div style="display: grid; grid-template-columns: 1fr 1.6fr; gap: 8px"><a href="Fight.dc.html" style="{btn}; min-height: 52px">Roll for me</a><button style="{gold}; min-height: 52px; font-size: 18px">{ic('die',22)}Throw</button></div></div>''')
# ---- desktop
D=["####################","#......#...........#","#.~~...#..o.....o..#","#.~~~..D...........#","#..~~..#..o.....o..#","#......#...........#","####D###...####....#","#......#...#~~#....#","#.o....D...#~~#....#","#......#...####..o.#","#......#...........#","#......D......~....#","#..o...#.....~~~...#","#......#......~~...#","####S#####D#########"]
c=43; dt=tok(9,6,c,'TH','#c23b57',hp=.75,act=True)+tok(8,8,c,'VX','#7a53c9',hp=.82)+tok(8,9,c,'OD','#2f8f83',hp=.45)+tok(10,6,c,'O1','#5d7a2b',True,.5)+tok(14,4,c,'O2','#5d7a2b',True)+hexa(9.5*c,5.6*c,17)+f'<text x="{11.1*c}" y="{5.95*c}" font-size="22" font-weight="800" fill="#ff8f8f" stroke="#000000" stroke-width="3" paint-order="stroke">−7</text>'
page('Desktop','A fight on a desktop',1280,800,f'''<div style="display: flex; flex-wrap: wrap; min-height: 800px"><div style="flex: 999 1 560px; min-width: 0; display: flex; flex-direction: column"><div style="height: 64px; box-sizing: border-box; padding: 0 20px; display: flex; align-items: center; gap: 24px"><b style="{HEAD}; font-size: 36px">{{{{gameName}}}}</b><span style="color: {MUT}">The drowned chapel</span></div><div style="flex: 1; overflow: auto; background: #050608; display: grid; place-content: center; justify-content: safe center; padding: 16px 0">{mapsvg(D,c,dt)}</div></div>
<div style="flex: 1 1 380px; box-sizing: border-box; padding: 12px; border-left: 1px solid {LINE}; display: flex; flex-direction: column; gap: 14px"><div style="display: flex; align-items: center; gap: 8px"><div style="flex: 1"><b style="font-size: 20px">Thorn's turn</b><div style="color: {MUT}; font-size: 15px">Round 3 · you play Thorn</div></div><button aria-label="Pause" style="{ibtn}">{ic('pause')}</button><button aria-label="Menu" style="{ibtn}">{ic('menu')}</button></div>
<div style="font-size: 15px; background: #ffd16618; border-radius: 8px; padding: 10px 12px"><b>You have attacked.</b> Move 10 ft more, or end your turn.</div>{acts}<div style="display: flex; gap: 6px">{PARTY}</div>
<div style="flex: 1; border-radius: 12px; background: {CARD}; padding: 10px 6px; display: flex; flex-direction: column; gap: 5px">{''.join(LOG)}{ev('boot',f'{u("Thorn")} moves 15 ft')}<div style="color: {MUT}; font-size: 14px; text-align: center; padding: 4px">Round 2</div>{ev('sword',f'{m("Orc 1")} hits {u("Thorn")}','−9',side='#ff5a4a')}{ev('sword',f'{u("Oda")} hits {m("Orc 1")}','−4')}{ev('door',f'{u("Vex")} opens the door')}</div><a href="Dice.dc.html" style="{btn}">{ic('die',20,GOLD)}Dice: rolled for you</a></div></div>''',props='{"gameName":{"editor":"text","default":"Table"}}',fluid=True)
# ---- who owns what
def col(t,s,items,bg,fg,sub): return f'<section style="flex: 1 1 300px; box-sizing: border-box; padding: 28px 28px 32px; background: {bg}; color: {fg}"><h2 style="margin: 0; {HEAD}; font-size: 42px; line-height: 1">{t}</h2><p style="margin: 6px 0 18px; font-size: 17px; color: {sub}">{s}</p><ul style="margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 18px">'+''.join(f'<li style="display: flex; gap: 12px; align-items: center; font-size: 20px">{ic(i,26)}<span>{x}</span></li>' for i,x in items)+'</ul></section>'
page('Parts','What belongs to which game',1280,560,f'''<div style="display: flex; flex-wrap: wrap; min-height: 440px">{col('The new game','Opens on its own. Never waits for 3D.',[('door','Maps, scenes and fog'),('sword','Fights, turns and rules at the table'),('many','Invites, the DM, bots and solo play'),('flag','Log, loot, XP and rests'),('die','Dice rolled at once, shown as a badge')],'#3a1620','#ffffff','#e9c4cd')}{col('Shared','One saved bag. Change it in either game.',[('book','Characters, sheet, creator, level up'),('spark','Spells, items, monsters'),('shield','How a roll is worked out'),('note','The log of rolls')],GOLD,'#1a1405','#4a390f')}{col('Pretty Dice','Stays the dice app. Works without the new game.',[('star','Dice designs and materials'),('die','The playmat and real throws'),('bag','Dice sets, formulas and dice games'),('door','The Table button becomes a link')],'#1f3a2e','#ffffff','#cfe3d8')}</div>
<div style="min-height: 120px; box-sizing: border-box; padding: 24px 28px; display: flex; flex-wrap: wrap; gap: 16px 36px; align-items: center; font-size: 18px"><b>The only wire between them:</b><span style="flex: 1 1 500px">the new game asks "throw 1d20 for Thorn", the mat answers "12". With no mat, the game rolls it itself.</span></div>''',fluid=True)
order=['Main','Scene','Fight','Sheet','Characters','Dice','Mat','Desktop','Parts']
T=dict(Main='Start',Scene='Roll the scene',Fight='Fight',Sheet='Character sheet',Characters='My characters',Dice='Dice choice',Mat='Throw on the mat',Desktop='Desktop',Parts='What belongs where')
b={}
for i,n in enumerate(order[:7]): b[n+'.dc.html']=dict(x=i*470,y=0,w=390,h=844,title=T[n],is_interactive=True)
b['Desktop.dc.html']=dict(x=0,y=1264,w=1280,h=800,title=T['Desktop'],expand='fill',is_interactive=True)
b['Parts.dc.html']=dict(x=1360,y=1264,w=1280,h=560,title=T['Parts'],expand='fill')
json.dump({"v":3,"createdOnFiles":{"v":1,"at":"2026-12-23T22:45:00Z"},"title":"Table game split mock-up","launch":{"view":"canvas"},"pages":[],"boards":b,"order":[n+'.dc.html' for n in order],"notes":{"t1":{"x":0,"y":-260,"text":"On the phone: press Play on Start and tap through","kind":"title1","maxW":3210},"t2":{"x":0,"y":1010,"text":"Big screen, and who owns what","kind":"title1","maxW":2640}},"designSystems":[]},open('project/canvas.json','w'),indent=1)
