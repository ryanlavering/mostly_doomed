import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import * as GAMES from 'pd-games';   // pure rules engine (docs/design/games-engine.md); the app rolls the dice, the engine scores them
import { PHI, mulberry32, pick, range } from './util.js';
import { SymGSSolver, permuteCollider, rollOrderRng } from './contact-order.js';
/* Replay sandbox (docs/design/replay-and-audit.md, step 3): with ?replay every localStorage key lives under a 'replay:' prefix, so a loaded debug blob never touches the user's own bag. Only the hand-over key below passes through. Must run before any storage read, so it sits first. */
const REPLAY=new URLSearchParams(location.search).has('replay'), REPLAY_IN='prettydice.replayin';
if(REPLAY){ try{ const P=Storage.prototype, g=P.getItem, st=P.setItem, rm=P.removeItem, pre=k=>k===REPLAY_IN?k:'replay:'+k, me=function(t){ return t===localStorage; };
  P.getItem=function(k){ return me(this)?g.call(this,pre(k)):g.call(this,k); }; P.setItem=function(k,v){ return me(this)?st.call(this,pre(k),v):st.call(this,k,v); }; P.removeItem=function(k){ return me(this)?rm.call(this,pre(k)):rm.call(this,k); }; }catch{} }
import { ENGINE_VERSION, WALLS_DEFAULT, APRON_DEFAULT, WALLH_DEFAULT } from './engine-version.js';
import { SHAPES, assignLabels, hull, canonShape, registerRound } from './polyhedra.js';
import { effectiveMark, ambiguousLabels } from './faceink.js';
import { resolveVariant, variantList, defaultVariant, setFairMin, getFairMin, supportedSides, describeShape, faceHint, mappedTag, parseRoundId, roundId, hasRound, ROUND_MIN, dreidelStem, DREIDEL_LETTERS, DREIDEL_NAMES, dreidelInertia, dreidelCollider } from './oddball.js';
import { FONTS, makeAtlas, LAYOUT_UNIT } from './atlas.js';
import { splitBlocks } from './notation-split.js';
import { buildGeometry, edgesFrames, wordFrames } from './geometry.js';
import { mountExportPanel, runExport, run3mf, stlBase64 } from './export-ui.js';
/* Stale-cache guard: the page (index.html) and these modules are separate files, and GitHub Pages lets browsers keep each for ~10 min, so right after a
   release a phone can pair an old index.html with new modules (missing elements: 'null is not an object'). Both carry the build id that scripts/build-pages.sh
   stamps in; on a mismatch, refresh the cached files once and reload. Saved settings are not touched. Unstamped (dev, tests, single-file builds) both read 'dev'. */
const PD_BUILD='dev';
if(window.__PD_BUILD!==PD_BUILD){
  let tried=false; try{ tried=sessionStorage.getItem('pd.stale')===PD_BUILD; }catch{}
  if(!tried){
    try{ sessionStorage.setItem('pd.stale',PD_BUILD); }catch{}
    window.__pdRecovering=true;
    const urls=[location.href.split('#')[0]].concat(performance.getEntriesByType('resource').map(e=>e.name).filter(u=>u.startsWith(location.origin)));
    await Promise.race([Promise.all(urls.map(u=>fetch(u,{cache:'reload'}).catch(()=>0))), new Promise(r=>setTimeout(r,5000))]);
    location.reload(); await new Promise(()=>{});
  }
}
/* Edge-layout dice: the atlas cell grows with the Size setting (the face is drawn s times smaller in atlas px as the geometry scale s grows), so a big numeral is not a magnified small texture: crisper glyphs and bump. Few cells only: a many-faced atlas stays small. */
const edgeCellK=(s,cells,big)=>{ const k=cells<=12?Math.min(3,Math.max(1,s)):cells<=30?Math.min(2,Math.max(1,s)):1; return Math.max(1,Math.min(k,Math.floor(4096/Math.ceil(Math.sqrt(cells)))/(big?384:256))); };   /* the atlas stays within 4096 px */
/* Numeral size factors (owner 2026-12-09): each die shape or family has three points [smallest Size, Large, Ludacris]. Large sits at 70% of the Size slider; the factor runs in a straight line (slider position) smallest to Large, then a second straight line Large to Ludacris (the right end). Nothing is derived from another entry. Tunable live from the ?debug panel (saved with the debug settings, under .numk); keys: 'd7' plain, 'd7~gum' variant (gum, long, barrel, gem), 'prism', 'map:d6' a die drawn on another die (d3 on a d6), 'pips', 'map:pips'. */
const DBG_ON=new URLSearchParams(location.search).has('debug'), DBG_KEY='prettydice.debug.v1', NUM_POS_LARGE=.7;
const NUMK_DEF={
'd2':[0.51,0.64,0.65],
'd3':[1.21,0.94,0.99],
'd4':[0.93,0.82,0.7],
'd5':[1.25,0.87,0.9],
'd6':[0.64,0.66,0.67],
'd7':[1.28,1.27,1.69],
'd8':[0.85,0.91,0.94],
'd9':[1.27,1.41,1.5],
'd10':[0.9,0.9,0.9],
'd12':[0.83,0.8,0.79],
'd2~gum':[0.45,0.53,0.45],
'd3~gum':[1.06,0.78,0.69],
'd4~gum':[0.82,0.68,0.49],
'd5~gum':[1.1,0.72,0.63],
'd6~gum':[0.58,0.47,0.35],
'd7~gum':[1.19,0.76,0.6],
'd8~gum':[0.82,0.49,0.38],
'd9~gum':[1.27,0.69,0.6],
'd10~gum':[0.9,0.44,0.36],
'd12~gum':[0.83,0.39,0.32],
'd2~long':[0.54,0.69,0.65],
'd3~long':[1.38,0.83,1.08],
'd4~long':[1.04,0.91,1.0],
'd5~long':[1.38,1.17,1.6],
'd6~long':[0.78,0.94,0.94],
'd7~long':[1.72,1.92,1.75],
'd8~long':[1.22,1.15,0.96],
'd9~long':[1.93,1.44,1.5],
'd10~long':[1.37,0.92,0.9],
'd12~long':[1.26,0.82,0.79],
'd2~barrel':[0.52,0.62,0.68],
'd3~barrel':[1.24,0.91,1.04],
'd4~barrel':[0.95,0.8,0.74],
'd5~barrel':[1.28,0.85,0.95],
'd6~barrel':[0.66,0.64,0.71],
'd7~barrel':[1.31,1.23,1.78],
'd8~barrel':[0.87,0.88,0.99],
'd9~barrel':[1.3,1.37,1.58],
'd10~barrel':[0.92,0.87,0.95],
'd12~barrel':[0.85,0.78,0.83],
'd2~gem':[1.1,1.6,1.01],
'd3~gem':[1.1,1.6,1.01],
'd4~gem':[1.1,1.6,1.01],
'd5~gem':[1.1,1.6,1.01],
'd6~gem':[1.1,1.6,1.01],
'd7~gem':[1.1,1.6,1.01],
'd8~gem':[1.17,1.17,0.85],
'd9~gem':[1.24,0.74,0.68],
'd10~gem':[1.23,0.72,0.72],
'd11~gem':[1.21,0.7,0.76],
'd12~gem':[1.2,0.69,0.8],
'd13~gem':[1.19,0.67,0.83],
'd14~gem':[1.17,0.65,0.87],
'd15~gem':[1.16,0.63,0.91],
'prism':[1.16,0.72,0.63],
'map:d2':[0.51,0.52,0.66],
'map:d3':[1.21,0.77,1.0],
'map:d4':[0.93,0.67,0.71],
'map:d5':[1.25,0.71,0.91],
'map:d6':[0.64,0.54,0.68],
'map:d7':[1.24,1.04,1.69],
'map:d8':[0.8,0.75,0.92],
'map:d9':[1.15,1.17,1.44],
'map:d10':[0.79,0.75,0.85],
'map:d12':[0.73,0.67,0.75],
'map:mapped':[1,0.82,0.75],
'pips':[0.92,0.92,0.92],
'map:pips':[0.83,0.73,0.69],
'd60':[0.71,1,1],
'd4~dreidelround':[0.93,0.82,0.63],
'd6~trapezohedron':[1.03,0.66,0.67],
'd8~scalenohedron':[1.11,0.91,0.94],
'd12~rhombic':[0.8,0.8,0.79],
'd12~scalenohedron':[0.83,0.8,1],
'd12~tetartoid':[1.12,0.8,0.63],
'd12~deltoidal':[1.11,0.8,0.79],
'd12~triakis':[1.23,0.8,0.8],
'd24~hexakis':[1,0.88,0.8],
'd24~triakis':[1,1,0.8],
'd24~pent':[1,0.68,0.72],
'd60~triakis':[1,0.96,1],
'd60~pentakis':[1,1.14,1],
'd60~pent':[0.64,0.77,0.69],
'd24~dyakis':[1.0,0.85,0.77],
'd24~tetrakis':[1.0,0.85,0.77],
'd4~dreidel':[0.93,0.82,0.63]
};
const NUMK=JSON.parse(JSON.stringify(NUMK_DEF)); let NUMK_VER=0, numkOnNew=null;
/* Any other die shape (d20, d24~hexakis, d12~triakis, d4~dreidel, d2~square...) gets its own entry the first time it is seen, starting from its base die's default (or 1,1,1 with none); the ?debug panel lists it from then on. */
const numkEnsure=key=>{ if(!/^[a-z0-9]+(~[a-z0-9]+)?$/i.test(key)&&!/^map:[a-z0-9]+$/i.test(key)) return null; if(!NUMK[key]){ const kp=key.split('~'), base=(kp[1]==='gem'&&+kp[0].slice(1)>15?NUMK_DEF['d15~gem']:NUMK_DEF[kp[0]])||[1,1,1];   /* gems above d15: the owner-tuned d15~gem values. Gem anchors tuned by the owner: d7, d9, d15 (2026-12-10); d8 and d10..d14 are interpolated between them, d2..d6 hold the d7 values */ NUMK_DEF[key]=[...base]; NUMK[key]=[...base]; if(numkOnNew) numkOnNew(key); } return NUMK[key]; };
for(const k of ['d20','d24','d60','d2~square','d4~dreidel','d4~dreidelround','d4~disphenoid','d4~rhombic','d6~trapezohedron','d6~rhombohedron','d8~scalenohedron','d12~rhombic','d12~scalenohedron','d12~tetartoid','d12~deltoidal','d12~triakis','d24~hexakis','d24~dyakis','d24~triakis','d24~tetrakis','d24~pent','d60~triakis','d60~pentakis','d60~pent']) numkEnsure(k);
if(DBG_ON) try{ const o=JSON.parse(localStorage.getItem(DBG_KEY)||'{}').numk; if(o&&typeof o==='object') for(const k of Object.keys(o)) if(Array.isArray(o[k])&&o[k].length===3&&o[k].every(Number.isFinite)&&numkEnsure(k)) NUMK[k]=o[k]; }catch{}
const numkKey=(id,pips)=>{ const [b,v]=String(id).split('~'), mapped=v&&(/^d\d+$/.test(v)||v==='mapped'); if(pips) return mapped?'map:pips':'pips'; if(!v) return b; if(mapped) return 'map:'+v; if(v==='prism') return 'prism'; return b+'~'+v; };
const shapeK=(id,n,pips)=>{ const k=numkEnsure(numkKey(id,pips)); if(!k) return 1; const p=Math.log(Math.max(.45,Math.min(1.9,n))/.45)/Math.log(1.9/.45);
  return p<=NUM_POS_LARGE?k[0]+(k[1]-k[0])*p/NUM_POS_LARGE:k[1]+(k[2]-k[1])*(p-NUM_POS_LARGE)/(1-NUM_POS_LARGE); };
import { straddlePlan, decalPieces, decalScale, STRADDLE_FAMILIES } from './straddle.js';
import { U, makeMaterial, makeUniforms } from './material.js';
import { STONES, STONE_KEYS, SUBSTRATES, bindState, hsl, pickPaint } from './substrates.js';
import { STAT_NAMES, speedOf, sheetRolls, inHand, listedSpells, enableDebugSystems, hasSlots, slotsLeft } from './characters.js';
import { acOf, speedBonusOf } from './armor.js';
import { levelOf } from './sheetmath.js';
import { effectsOf } from './effects.js';
import { handsView, attacksOf as hookAttacksOf, monsterInfo, saveModOf, resistancesOf, damageTaken, spellAreaOf } from './hooks.js';
import { spellsOf as spellsReady } from './spellcast.js';
import { poolsOf } from './resources.js';
import { PACK_SRD51 } from './pack-srd51.js';
import { renderLookup, chooserSelect } from './lookup.js';
import { BANDS, kinds as monsterKinds, browse as browseMonsters } from './monsterbrowse.js';
import { normalizePack, searchRef, REF_SECTIONS, searchMonsters, findMonster, monsterForm, attackRolls, conditionRules, loadUserPacks, saveUserPack, removeUserPack } from './packs.js';
import { CONDITIONS, cleanConds, toggleCond, cleanRow, rowHp, nextTurn, groupRows, moveTie, isTie, cleanPresets, savePreset, isSecret, publicLog, conditionNotes, CONDITION_TEXT, COVER, coverOf } from './dmkit.js';
if(DBG_ON) enableDebugSystems();   // ?debug adds the toy rules system to the character list (a sandbox for trying one mechanic at a time)
import { resolveRoll, traitReports } from './traits.js';
import { parseCost } from './economy.js';
import { mountCharacters } from './charui.js';
import { buildStripChips } from './stripmenu.js';
const STAT_RE=new RegExp('^(-?)('+STAT_NAMES.join('|')+')$');
import { LOG_MAX, canonD, designOK, emptyBag, parseBag, slug, thumbKey, uniqueId, uniqueName } from './bagmodel.js';
import { GLASS_FM, MAT_HARD, RING } from './sound-tables.js';
import { SB, audioInit as audioInitM, audioStatus, hardnessFor, makeLimiter, makeSpatial, onImpact, playBlip, playChime, playFumble, playImpactNow, ringFor, rollTick, setSoundBackend, setVolume, sfx, tone, initSound, updateRolling, wrapAudioInit } from './sound.js';
import { mountHelp } from './help.js';
import { RELEASES } from './release-notes.js';
const FIRST_RUN=(()=>{ try{ return !Object.keys(localStorage).some(k=>k.startsWith('prettydice')); }catch{ return false; } })();   // read before the app saves anything: a browser with no Pretty Dice memory is a first visit (the menu opens once)
import { FACE_SIDES, MAGIC_8_BODY, dealError, dealTerms, faceName, fmtFaces, isMagic8, listError, parseFaceBlock } from './faces.js';
import { GLYPH_BY_ID, PACK_LIST, adLibFor, dealGlyphs, fingerprint, hintFor, poolFor, sentenceFor, setStorySecret } from './story.js';
import { createStoryTray } from './storyui.js';
import { offerUndo, hideUndo, showNote, placeUndo, setUndoLog, liveUndoId, undoById } from './undotoast.js';
import { buildBlob, encodeBlob, decodeBlob, absoluteTimes } from './debuginfo.js';
import { createRecorder, resolveTarget, targetFor } from './replay.js';
import { createRollHistory } from './rollhist.js';
import { STORY_MAX, STORY_MIN, STORY_SIDES, draftError, draftFormula, draftOf, draftTerm, gameReady, isStorySet, newDraft, previewOf, summaryOf } from './storysets.js';
let audioInit=audioInitM;   // reassigned by the lag monitor hook below (the sound module's own copy is wrapped through wrapAudioInit)

/* ---------- utils ---------- */
const SEED=+new URLSearchParams(location.search).get('seed')||0; let rng=SEED?mulberry32(SEED):Math.random;   // ?seed=N: reproducible looks and rolls (tests); audio and particle jitter stay on Math.random
/* ---------- scene ---------- */
const __bs=async(l,f)=>{ if(window.__bootStage){ window.__bootStage(l,f); await window.__bootYield(); } };   // boot progress: label + fraction, then let the browser paint it
await __bs('Setting up the 3D scene',.30);
try{ await Promise.race([document.fonts.load('700 40px PDHebrew','\u05E0\u05D2\u05D4\u05E9'),document.fonts.load('400 40px PDHebrewFancy','\u05E0\u05D2\u05D4\u05E9'),new Promise(r=>setTimeout(r,2000))]); }catch{}   // dreidel letters: the embedded Hebrew subset (src/app.css) must be ready before any atlas is drawn
const stage=document.getElementById('stage');
const LITE=new URLSearchParams(location.search).has('lite');   // ?lite: test-only render profile (PD-178): no MSAA, no shadow pass, and the animation loop does not draw (physics, state and DOM run as usual; __pd.renderOnce still draws, which is what tests that read pixels call)
const renderer=new THREE.WebGLRenderer({antialias:!LITE});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.shadowMap.enabled=!LITE; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.5;
stage.prepend(renderer.domElement);
const scene=new THREE.Scene();
{ const c=document.createElement('canvas'); c.width=c.height=512; const g=c.getContext('2d');
  const gr=g.createRadialGradient(256,230,20,256,256,380); gr.addColorStop(0,'#262b3a'); gr.addColorStop(1,'#0b0c11');
  g.fillStyle=gr; g.fillRect(0,0,512,512);
  // broad, very soft light bands (like studio strip lights): gives glass something gentle to refract without looking busy
  for(const [x0,w,a0] of [[120,70,.05],[330,110,.04],[450,50,.035]]){ const lg=g.createLinearGradient(x0-w,0,x0+w,0);
    lg.addColorStop(0,'rgba(190,205,240,0)'); lg.addColorStop(.5,`rgba(190,205,240,${a0})`); lg.addColorStop(1,'rgba(190,205,240,0)');
    g.save(); g.translate(256,256); g.rotate(.35); g.translate(-256,-256); g.fillStyle=lg; g.fillRect(-200,-200,912,912); g.restore(); }
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; scene.background=t; }
await __bs('Building the lighting',.40);
scene.environment=new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),0.04).texture;
const key=new THREE.DirectionalLight(0xffffff,1.6); key.position.set(3,6,4); key.castShadow=true; key.shadow.mapSize.set(2048,2048); key.shadow.bias=-.0004; key.shadow.normalBias=.03;
Object.assign(key.shadow.camera,{left:-11,right:11,top:11,bottom:-11,near:.5,far:30}); scene.add(key);
const TABLE_Y=-1.6;
const table=(()=>{const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');
  const gr=g.createRadialGradient(128,128,40,128,128,128);gr.addColorStop(0,'#fff');gr.addColorStop(1,'#000');g.fillStyle=gr;g.fillRect(0,0,256,256);
  const m=new THREE.Mesh(new THREE.CircleGeometry(7.5,64),new THREE.MeshStandardMaterial({color:0x1b2b24,roughness:.95,metalness:0,alphaMap:new THREE.CanvasTexture(c),transparent:true,opacity:0}));
  m.rotation.x=-Math.PI/2; m.position.y=TABLE_Y-.002; m.receiveShadow=true; m.visible=false; scene.add(m); return m;})();
const camera=new THREE.PerspectiveCamera(32,1,.3,600); camera.position.set(0,0,5.4);
const rig=new THREE.Group(); scene.add(rig);

/* ---------- state (persisted to localStorage) ---------- */
const $=id=>document.getElementById(id);
/* PD-169 gravity. Calibration: every die is normalised to circumradius 1 world unit; a d20/d12 face to face is then 2 x inradius = 2 x .7947 = 1.5894 u, and the owner measured that as 20 mm,
   so 1 m = 79.47 u and realistic gravity (9.81 m/s2) = 779.6 u/s2. The old fixed -34 u/s2 is therefore 0.0436 x realistic (a slow, floaty roll). The slider is log (x = LO * (HI/LO)^p) and shows the multiple of realistic. */
const GRAV_U_PER_M=2*0.79465447/0.02, GRAV_REAL=9.81*GRAV_U_PER_M, GRAV_OLD=34, GRAV_DEF=GRAV_OLD/GRAV_REAL;
const GRAV_LO=1/64, GRAV_HI=2;   // today's feel (.0436x, about 1/23) lies below the owner's .25x, so the range runs from 1/64x up to 2x realistic (the owner's .25x..2x sits inside); 128x of log range
/* PD-169 rework, measured: a die dropped 10 u in the live sim takes 0.7666 s at -34 u/s2 vs sqrt(2h/g)=0.7670 s (world.step(1/60,dt,4): no time scale, no speed multiplier; damping .04/s is negligible), so the 0.0436x factor is exact: at true 1x a 20 mm d20 falls 16 u (0.2 m) in 0.2 s and today's table is about 4.8x slower than real life in time (1/23 the gravity). A throw is scaled by throwK() so it covers the same path at any gravity. */
const gravFromPos=p=>GRAV_LO*Math.pow(GRAV_HI/GRAV_LO,Math.max(0,Math.min(1,p))), gravToPos=x=>Math.log(Math.max(GRAV_LO,Math.min(GRAV_HI,x))/GRAV_LO)/Math.log(GRAV_HI/GRAV_LO);
const DEFAULTS={gravity:GRAV_DEF, shape:'d20', oddPick:'', substrate:'swirl', palettes:{}, paint:'#ffffff', paintMode:'auto', scale:1.6, radius:.04, font:'cinzel',
  shake:false, natFx:true, storyLine:false, numSize:.65, numRot:0, d4Style:'tips', d6Style:'numbers', panel:0, panelDepth:.5, numRaised:false, numPaint:true, numMark:'underline', numStraddle:true, fairMin:96, patina:0, filigree:'none', filiFill:true, enamelSame:true, enamel:'#c9a24a', numDepth:2.2, numSoft:3, sizeMm:null, spin:.3, bounce:.4, fricDice:.15, fricMat:.2, zoom:1, rollZoom:1, glitter:.5, bubbles:.3, clarity:.6, randshape:false, sound:false, soundBk:'mix', soundMix:.9, soundMixMode:'layer', surfaceMat:'leather', ringLevel:.5, spatialWidth:.5, soundDrop:.35, rumble:false, autoReroll:false, volume:.6, inclusion:'none', inclSize:.7, inclTurn:35, inclY:0, polish:.5, stone:'marble', stoneAccent:.5, notation:'2d6+d20+3', off:[11,23,37], seed:1, randsub:true, expsize:'2048'};
const state=structuredClone(DEFAULTS); bindState(state);
const STORE='prettydice.v1', BAG_STORE='prettydice.bag.v1';
const HAS_TABLE=(()=>{ try{ const j=JSON.parse(localStorage.getItem('game_table/v1')||'null'); return !!(j&&j.meta); }catch{ return false; } })();   /* a table is saved on this device: a reload goes back to the play mat, where Start game shows it again (run-1 F8) */
const FRESH_VISITOR=(()=>{ try{ return !localStorage.getItem(STORE)&&!localStorage.getItem(BAG_STORE); }catch{ return false; } })();   /* PD-342 E0: a first visit (nothing stored) opens in Play with the table; automation keeps the Design default unless ?freshplay */
let bag=null;   // the dice bag (see docs/design/dice-bag-design.md); null until boot builds or restores it
const ICON_PAUSE='<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>', ICON_PLAY='<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z"/></svg>';
let spinLast=.3;
const ICON_SND_ON='<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>', ICON_SND_OFF='<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
if(new URLSearchParams(location.search).get('reset')){ try{ localStorage.removeItem(STORE); }catch{} history_replace_clean(); }
function history_replace_clean(){ try{ window.history.replaceState(null,'',location.pathname); }catch{} }
try{ const saved=JSON.parse(localStorage.getItem(STORE)||'{}');
  for(const k of Object.keys(DEFAULTS)) if(k in saved && typeof saved[k]===typeof DEFAULTS[k] && saved[k]!==null) state[k]=saved[k];   // ignore wrongly-typed or corrupt values
  if(!Array.isArray(state.off)||state.off.length!==3) state.off=[...DEFAULTS.off];
  state.zoom=state.rollZoom=1;   // PD-348.8: where the camera was pinched or scrolled to is not a setting; a refresh starts at the default view (owner phone review: the page kept loading zoomed in)
  { const fq=new URLSearchParams(location.search).get('fair'); setFairMin(fq!==null&&fq!==''&&!isNaN(+fq)?+fq:state.fairMin); }   // ?fair=0 shows every approximate die (measurement tools), not saved; Pass 5b: the approximate-dice fairness threshold is a setting of the app, not of a die design
  if(Array.isArray(state.palettes)) state.palettes={};
}catch{}
function save(){ try{ const {colors,...rest}=state; if(bag&&bag.hold&&bag.hold.mine){ rest.shape=bag.hold.mine.shape; rest.notation=bag.hold.mine.notation; }   /* PD-206 I4: while a game's dice are on the mat the settings store keeps the player's own */ localStorage.setItem(STORE,JSON.stringify(rest)); }catch{} saveBag(); scheduleBagUI(); }
/* One palette (3 colours) is shared by every substrate and stone type, so switching substrate keeps the colours (PD-61).
   Only Randomize makes new colours, using the logic of the substrate that is active at that moment (metal picks a metal, a stone picks its own palette).
   Substrates that use fewer than 3 colours (solid plastic, metal) still get 3, so every other substrate has a full set to show.
   Colours edited here, or made while another substrate was active, apply to metal and stone even when outside their usual range. */
const palKey=()=>'shared';
function freshPalette(sub,r){ const p=[...SUBSTRATES[sub].pal(r)];
  if(SUBSTRATES[sub].mode===0){ const o={}; new THREE.Color(p[0]).getHSL(o); const d=.08+r()*.3; p[1]=hsl(o.h+d,.7,.55); p[2]=hsl(o.h-d*(r()<.5?1:-1.6),.7,.68); }   // the unused slots get harmony colours of the first
  return p; }
function ensurePalette(r){ if(!state.palettes.shared){    // first run, or saved data from the per-substrate days: adopt the active substrate's old palette
    const old=state.palettes[state.substrate==='marble'?'marble:'+state.stone:state.substrate]||Object.values(state.palettes).find(v=>Array.isArray(v)&&v.length===3);
    state.palettes.shared=old?[...old]:freshPalette(state.substrate,r||mulberry32(state.seed)); }
  state.colors=state.palettes.shared; }
function setSubstrate(id,r){ state.substrate=id; ensurePalette(r); }
function setStone(t){ state.stone=STONES[t]?t:'marble'; ensurePalette(); }   // colours stay; only the stone pattern changes
if(!STONES[state.stone]) state.stone='marble';
if(state.inclusion==='custom') state.inclusion='none';   // custom models are not persisted (unknown built-in names are checked once MODELS exists, at startup)
setSubstrate(SUBSTRATES[state.substrate]?state.substrate:'swirl');
state.shape=canonShape(state.shape); if(!SHAPES[state.shape]) state.shape='d20';
state.oddPick=canonShape(state.oddPick); if(state.oddPick&&!(SHAPES[state.oddPick]&&SHAPES[state.oddPick].group==='oddball'||state.oddPick==='d14'||state.oddPick==='d16')) state.oddPick='';   // last More-dice pick: keep only a shape the registry still has
let dice=[], baseZ=5.4, customZoom=13, needHalfW=0, customHalfW=0;   // needHalfW: half-width the layout needs on screen

const TENS=range(0,9).map(n=>n*10);
const SET7=[['d4',-2.27,1.25],['d6',0,1.25],['d8',2.27,1.25],['d10',-3.4,-1.25],['dpct',-1.13,-1.25],['d12',1.13,-1.25],['d20',3.4,-1.25]];   // 3 on top; bottom row d10, d%, d12, d20
const SIDES={4:'d4',6:'d6',8:'d8',10:'d10',12:'d12',14:'d14',16:'d16',20:'d20'}, MAXDICE=24;
for(const [id,sh] of Object.entries(SHAPES)) if(sh.group==='oddball'&&!sh.variantOf) SIDES[sh.sides]=id;   // oddball dice (?oddball / review builds): d2 d3 d5 ...
const SIDE_LIST=()=>'any N from 2 to 120 (d4 d6 d8 d10 d%/d100 d12 d14 d16 d20 are the classics)';
const nearSides=n=>{ const sup=supportedSides(SHAPES), lo=[...sup].reverse().find(x=>x<n), hi=sup.find(x=>x>n); return [lo,hi].filter(Boolean).map(x=>'d'+x).join(' or '); };
/* A design in notation is written @id with its dashes as underscores (d20@amethyst_2), because a dash in the text means minus. */
const designRef=id=>id.replace(/-/g,'_');
const designByRef=r=>bag&&bag.designs.find(d=>designRef(d.id)===r);
/* "4d6 + 6d10@bone + 3" -> {terms:[{count,sides,design?}], mod}. strict: an @design that is not in the bag is an error (typed text); stored text just drops it. */
function parseNotation(str,strict=false,opts){   /* opts.stats: allow character stat names (+dex, -str, +prof, +level) and return them as stats:[{name,sign}] for resolveRoll; without it a stat name is an error, so no other caller can drop one silently */
  const terms=[], stats=[]; let mod=0, n=0, group=1, note=null;
  const sp=splitBlocks(str); if(sp.error) return {error:sp.error}; str=sp.text; const blocks=sp.blocks;
  str=str.replace(/(?<![a-z0-9])(\d*)magic[ _-]?8(?![a-z0-9])/gi,(m,c)=>{ blocks.push(MAGIC_8_BODY); return c+'d20{'+(blocks.length-1)+'}'; });   /* owner 2026-12-15: typing magic8 (or 3magic8) is the 20-answer d20 (faces.js MAGIC_8); the face blocks are already set aside, so a quoted label "magic8" is untouched */   /* PD-294.1: face blocks {...} (case, spaces and quoted labels) are set aside before the text is lower-cased and split */
  { const gm=String(str).toLowerCase().match(/^\s*(\d+)\s*[x×]\s*(.*)$/); if(gm){ group=+gm[1]; str=gm[2]; if(group<2) return {error:'A group needs 2 or more rolls, e.g. 4x d20+2'}; } }   /* PD-142.14.1.2: "4x d20+2" = four separate rolls of d20+2 */
  { const am=String(str).toLowerCase().match(/^(.*[+-]\s*\d+)\s*(adv|dis)\s*$/); if(am&&/(^|[^\d])d20(?!\d)/.test(am[1])) str=am[1].replace(/(^|[^\d])d20(?!\d)/,'$1d20'+am[2]); }   /* PD-142.14.2.1.1: "d20+5 adv" = "d20adv+5" */
  const toks=String(str).toLowerCase().replace(/\s+/g,'').replace(/-/g,'+-').split('+').filter(Boolean);
  if(!toks.length) return {error:'Enter some dice, e.g. 4d6+2d10+3'};
  for(let t of toks){
    let m, reroll=null, vname=null, neg=false, minv=0;
    if(/^-\d*d/.test(t)){ neg=true; t=t.slice(1); }   /* slice 2: a signed die, -1d4 (Bane, a penalty die) subtracts its total */
    if(/^\d*rd12(?!\d)/.test(t)){ t=t.replace(/^(\d*)rd12/,'$1d12'); vname='rhombic'; }   /* rd12 = d12~rhombic (old name, keeps working) */
    { const vm=t.match(/^(\d*d(?:\d+|%))[~#]([a-z0-9]+?(?:=[a-z0-9.]*)?)(?=@|\{|$)/); if(vm){ if(vname) return {error:'Give one ~variant per die (rd12 already means d12~rhombic)'}; vname=vm[2]; t=vm[1]+t.slice(vm[0].length); } }   /* ~variant straight after dN: d7~long, d7~long@bone */
    { const hi=t.search(/[{@~]/), head=hi<0?t:t.slice(0,hi), tail=hi<0?'':t.slice(hi), mm=head.match(/m(\d+)(?!\d)/); if(mm&&/^\d*d(\d+|%)/.test(head)){ minv=+mm[1]; if(minv<2) return {error:'m needs 2 or more, e.g. 2d6m2'}; t=head.replace(mm[0],'')+tail; } }   /* slice 2: m2 = no die counts below 2 (a floor, like Elemental Adept) */
    { const hi=t.search(/[{@~]/), head=hi<0?t:t.slice(0,hi), tail=hi<0?'':t.slice(hi), rm=head.match(/r([ro])?(<=|>=|<|>)?(\d*)(?!\d)/);   /* ro = r (Roll20's spelling of reroll once); it prints back as r */   /* PD-142.42.1: r1 r<N r<=N r>N r>=N, once per die, before keep/drop; may sit before or after kh/kl/adv */
      if(rm&&/^\d*d(\d+|%)/.test(head)){ if(rm[3]==='') return {error:'r needs a number, e.g. d20r1 or 4d6r<=2 (rr keeps rerolling while it matches: 4d6rr1)'}; reroll={op:rm[2]||'=',v:+rm[3],...(rm[1]==='r'?{repeat:true}:{})}; t=head.replace(rm[0],'')+tail; } }
    if((m=t.match(/^(\d*)d(\d+|%)(?:(kh|kl|dh|dl)(\d*)|(adv|dis))?(?:\{([^{}]*)\})?(?:@([a-z0-9_]+))?(?:[~#]([a-z0-9]+(?:=[a-z0-9.]*)?))?$/))){ if(m[8]){ if(vname) return {error:'Give one ~variant per die'}; vname=m[8]; } let count=m[1]===''?1:+m[1]; const sides=m[2]==='%'?100:+m[2]; let design=null, keep=null;
      if(m[5]){ if(count>1||sides!==20) return {error:`"${m[5]}" goes on a single d20, e.g. d20${m[5]}`}; count=2; keep={mode:m[5]==='adv'?'h':'l',n:1}; }   /* PD-142.2: d20adv = 2d20kh1, d20dis = 2d20kl1 */
      else if(m[3]){ const q=m[4]===''?1:+m[4], dropping=m[3][0]==='d', n=dropping?count-q:q;
        if(q<1||n<1||n>count) return {error:dropping?`Can't drop ${q} of ${count} dice`:`Can't keep ${q} of ${count} dice`};
        keep=n===count?null:{mode:(m[3][1]==='h')===!dropping?'h':'l',n}; }   // kh3 keeps the highest 3; dl1 drops the lowest 1 = keeps the highest count-1
      if(m[7]){ const e=designByRef(m[7]); if(e) design=e.id; else if(strict&&bag) return {error:`No design "@${m[7]}" in the bag`}; }
      let faces=null;   /* PD-167: a face block {pack#n!flags} puts glyphs from a pack on the faces (docs/design/custom-set-grammar.md) */
      if(m[6]!==undefined){ if(sides===100) return {error:"Custom faces don't work on d% (two dice); use d10"}; 
        const raw=blocks[+m[6]]; if(raw===undefined) return {error:`Can't read "${t}"`};
        const fb=parseFaceBlock(raw); if(fb.error) return fb; faces=fb.faces; const le=listError(faces,sides); if(le) return {error:le}; }
      if(!(sides in SIDES)&&sides!==100) return {error:sides===1?'d1 is parked (a one-sided die is not available yet); use d2 to d120':sides<1||sides>120?`d${m[2]} is out of range: any N from 2 to 120 works`:`d${m[2]} not supported${nearSides(sides)?' (nearest: '+nearSides(sides)+')':''} (use ${SIDE_LIST()})`};
      let variant=null; if(vname!==null){ const rv=resolveVariant(SHAPES,sides,vname); if(rv.error) return {error:rv.error}; variant=rv.variant===null?defaultVariant(SHAPES,sides):rv.variant; /* ~gem (the die plain dN means) drops to null in resolveVariant: build it as the gem, not the plain barrel (owner: a set of 10d9~gem loaded 10d9~barrel) */ if(rv.note) note=rv.note; if(rv.round) registerRound('d'+sides+'~'+variant); } else if(sides!==100) variant=defaultVariant(SHAPES,sides);   /* plain dN = the gem die only where no natural die exists and its record passes the fairness setting */   /* ~variant: aliases resolve to the canonical name, a default alias (d7~sphere) drops it (src/oddball.js) */
      if(reroll){ if(sides===100) return {error:"Reroll (r) doesn't work on d% (two dice); use d10"}; if(faces) return {error:"Reroll (r) doesn't work with custom faces"};
        const hit=range(1,sides).filter(v=>rerollHit(reroll,v)).length, txt=rerollTxt({reroll}); if(hit===sides) return {error:`${txt} would reroll every face of a d${sides}`}; if(!hit) return {error:`${txt} never matches a face of a d${sides}`}; }
      if(count<1) return {error:'Dice count must be at least 1'}; n+=count*(sides===100?2:1); terms.push({count,sides,...(neg?{neg:true}:{}),...(minv?{min:minv}:{}),...(design?{design}:{}),...(reroll?{reroll}:{}),...(keep?{keep}:{}),...(faces?{faces}:{}),...(variant?{variant}:{})}); }
    else if(/^-?\d+$/.test(t)) mod+=+t;
    else if((m=t.match(STAT_RE))){ if(!(opts&&opts.stats)) return {error:`${m[2]} needs a character`}; stats.push({name:m[2],sign:m[1]==='-'?-1:1}); }
    else return {error:`Can't read "${t.replace(/\{(\d+)\}/g,(_,i)=>blocks[+i]===undefined?_:'{'+(blocks[+i].includes('"')?blocks[+i]:blocks[+i].toLowerCase().replace(/\s+/g,''))+'}')}"`};   // show the block as typed (lower-cased and unspaced as before, unless it holds quoted labels)
  }
  if(!terms.length) return {error:'Add at least one die'};
  if(n*group>MAXDICE) return {error:`Too many dice (${n*group}); max ${MAXDICE}`};
  { const de=dealError(terms); if(de) return {error:de}; }
  return {terms,mod,...(group>1?{group}:{}),...(note?{note}:{}),...(stats.length?{stats}:{})};
}
const keepTxt=t=>t.keep?`k${t.keep.mode}${t.keep.n}`:'';
const rerollTxt=t=>t.reroll?`r${t.reroll.repeat?'r':''}${t.reroll.op==='='?'':t.reroll.op}${t.reroll.v}`:'';   // normal form puts r before any keep: 2d20r1kh1
const rerollHit=(r,v)=>r.op==='<'?v<r.v:r.op==='<='?v<=r.v:r.op==='>'?v>r.v:r.op==='>='?v>=r.v:v===r.v;
/* PD-142.42.1 per-die reroll: each die matching the condition is re-evaluated ONCE (the new value stands) before keep/drop; draw() supplies the new value. Returns the final values and the originals (undefined where a die kept its value). */
function applyReroll(vals,t,draw){ const orig=[]; if(!t.reroll&&!t.min) return {vals,orig}; const out=vals.map((v,i)=>{ if(!t.reroll||!rerollHit(t.reroll,v)) return v; let chain=String(v), cur=draw(i,v); if(t.reroll.repeat) for(let n=1;n<RR_CAP&&rerollHit(t.reroll,cur);n++){ chain+='→'+cur; cur=draw(i,cur); } orig[i]=chain===String(v)?v:chain; return cur; }); return minDie(out,orig,t); }   // rr: keep throwing while the die matches (at most RR_CAP throws); orig is the chain of discarded values, 1→3
/* slice 2: a floor per die (m2): applied after any reroll; the first value shows as 1→2 */
function minDie(vals,orig,t){ if(!t.min) return {vals,orig}; const o=orig.slice(); return {vals:vals.map((v,i)=>{ if(v<t.min){ if(o[i]===undefined) o[i]=v; return t.min; } return v; }),orig:o}; }
const sgn=t=>t.neg?-1:1;
const RR_CAP=100;
const dieTxt=(v,o)=>o!==undefined?`${o}→${v}`:v;
/* the values of one term in a simulated roll (quick roll / group): rerolls come from the same stream, after the first throw of the term */
function drawTerm(t,rnd){ const raw=[]; for(let i=0;i<t.count;i++) raw.push(1+Math.floor(rnd()*t.sides)); return applyReroll(raw,t,()=>1+Math.floor(rnd()*t.sides)); }
const minTxt=t=>t.min?`m${t.min}`:'';
const fmtNotation=(terms,mod,group)=>(group>1?group+'x ':'')+terms.map(t=>(t.neg?'-':'')+(t.sides===20&&!t.variant&&!t.keep&&!t.reroll&&isMagic8(t.faces)?(t.count>1?t.count:'')+'magic8':`${t.count}d${t.sides===100?'%':t.sides}${rerollTxt(t)}${minTxt(t)}${keepTxt(t)}${t.variant?'~'+t.variant:''}${t.faces?fmtFaces(t.faces):''}`)+(t.design?'@'+designRef(t.design):'')).join('+').replace(/\+-/g,'-')+(mod?(mod>0?'+':'')+mod:'');
/* keep-highest / keep-lowest (PD-142.2): the dice that count and the ones set aside; ties keep the earlier die */
function keepSum(vals,keep){ const idx=vals.map((_,i)=>i); if(keep&&keep.n<vals.length) idx.sort((a,b)=>keep.mode==='h'?vals[b]-vals[a]||a-b:vals[a]-vals[b]||a-b);
  const kept=new Set(keep&&keep.n<vals.length?idx.slice(0,keep.n):idx); return {sum:vals.reduce((a,v,i)=>a+(kept.has(i)?v:0),0),kept}; }
const termTag=t=>t.variant?`~${t.variant}${mappedTag(SHAPES,'d'+t.sides+'~'+t.variant)}`:'';   // the die as typed, mapped dice labelled
const hasFaceVals=rows=>rows.some(row=>row.some(g=>g&&g.value!==undefined));
const keepLine=(t,vals,ks,names,noSum,orig=[])=>`${t.neg?'−':''}${t.count}d${t.sides===100?'%':t.sides}${rerollTxt(t)}${minTxt(t)}${keepTxt(t)}${termTag(t)}${t.src?' ('+t.src+')':''}: ${vals.map((v,i)=>{ const s=names&&names[i]?names[i]+'='+v:dieTxt(v,orig[i]); return ks.kept.has(i)?s:`(${s})`; }).join(names?' + ':'+')}${vals.length>1&&!noSum?' = '+(t.neg?'−':'')+ks.sum:''}`;   // noSum: glyph-only dice have no meaningful total. names: glyph names beside the values (PD-167)
const isMulti=()=>state.shape==='set7'||state.shape==='custom';
function gridLayout(n){ const cols=n===1?1:Math.ceil(Math.sqrt(n*1.5)), rows=Math.ceil(n/cols), sp=2.5;
  return {pos:i=>[(i%cols-(Math.min(cols,n)-1)/2)*sp, ((rows-1)/2-Math.floor(i/cols))*sp], halfW:((Math.min(cols,n)-1)*sp)/2+1.4, zoom:Math.max(5.4,1.45*((Math.min(cols,n)-1)*sp+2),2.6*((rows-1)*sp+2))}; }
function specsFor(shape){
  if(shape==='custom'){
    const p=parseNotation(state.notation), list=[];
    if(p.error) return specsFor('d20');
    const dealt=dealTerms(p.terms);   // PD-167: glyph faces from the set's face blocks (a group's copies share them)
    for(let cp=0;cp<(p.group||1);cp++) p.terms.forEach((t,ti)=>{ for(let c=0;c<t.count;c++){
      if(t.sides===100){ list.push({id:'d10',labels:TENS,name:'d%',term:ti,copy:cp,part:'tens',design:t.design}, {id:'d10',labels:null,name:'d10',term:ti,copy:cp,part:'ones',design:t.design}); }
      else { const vid=t.variant&&SHAPES[SIDES[t.sides]+'~'+t.variant]?SIDES[t.sides]+'~'+t.variant:SIDES[t.sides]; list.push({id:vid,labels:null,name:vid,term:ti,copy:cp,design:t.design,setGlyphs:dealt[ti]?dealt[ti][c]:null,wordFixed:!!(t.faces&&t.faces.fixed)}); } } });
    const L=gridLayout(list.length); customZoom=L.zoom; customHalfW=L.halfW;
    return list.map((d,i)=>({id:d.id,verts:SHAPES[d.id].verts(),labels:d.labels||SHAPES[d.id].labels,x:L.pos(i)[0],y:L.pos(i)[1],name:d.name,term:d.term,copy:d.copy,part:d.part,design:d.design,fixed:d.wordFixed,glyphs:d.setGlyphs||(storyDeal&&storyDeal.glyphs[i]&&storyDeal.glyphs[i].length===SHAPES[d.id].labels.length?storyDeal.glyphs[i]:null)}));
  }
  const mk=(id,x,y,labels,name)=>({id,verts:SHAPES[id].verts(),labels:labels||SHAPES[id].labels,x,y,name:name||id});
  if(shape==='set7') return SET7.map(([id,x,y])=>id==='dpct'?mk('d10',x,y,TENS,'d%'):mk(id,x,y));
  if(SHAPES[shape].pair) return [mk('d10',-1.2,0,TENS,'d%'), mk('d10',1.2,0,null,'d10')];
  return [mk(shape,0,0)];
}
/* ---------- inclusion: a miniature model cast inside clear epoxy ---------- */
const M=(c,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:.45,...o});
const SPH=new THREE.SphereGeometry(1,48,32);
const mesh=(geo,mat,p=[0,0,0],sc=[1,1,1],rot=[0,0,0])=>{ const m=new THREE.Mesh(geo,mat); m.position.set(...p); m.scale.set(...sc); m.rotation.set(...rot); return m; };
function starShape(n,outer,inner){ const sh=new THREE.Shape(); for(let i=0;i<n*2;i++){ const r=i%2?inner:outer, a=Math.PI/2+i*Math.PI/n; i?sh.lineTo(Math.cos(a)*r,Math.sin(a)*r):sh.moveTo(Math.cos(a)*r,Math.sin(a)*r); } sh.closePath(); return sh; }
function makeEye(o){                                    // eyeball with iris rings and a slit pupil, looking along +z
  const g=new THREE.Group(), cap=(r,theta,mat,sx=1)=>{ const geo=new THREE.SphereGeometry(r,48,24,0,Math.PI*2,0,theta); geo.scale(sx,1,1); geo.rotateX(Math.PI/2); g.add(new THREE.Mesh(geo,mat)); };
  g.add(mesh(SPH,M(o.sclera,{roughness:.3})));
  cap(1.004,1.0,M(o.limbus)); cap(1.008,.9,M(o.iris,{emissive:o.iris,emissiveIntensity:.2})); cap(1.012,.58,M(o.inner,{emissive:o.inner,emissiveIntensity:.25}));
  cap(1.016,.66,M(0x040404,{roughness:.2}),o.slit); return g;
}
function makeDuck(){                                   // original procedural rubber duck (no third-party asset)
  const g=new THREE.Group(), yellow=M(0xd98a00,{roughness:.42}), orange=M(0xd24a00), black=M(0x0a0a0a,{roughness:.15}), white=M(0xffffff,{roughness:.3});
  const add=(geo,mat,p,sc,rot)=>g.add(mesh(geo,mat,p,sc,rot));
  add(SPH,yellow,[0,0,0],[.95,.8,1.25]);                          // body
  add(new THREE.ConeGeometry(.42,1,32),yellow,[0,.42,-1.25],[1,1,.7],[-1.9,0,0]);   // upturned tail
  add(SPH,yellow,[0,1.0,.5],[.66,.62,.64]);                       // head
  add(SPH,yellow,[.84,.1,-.1],[.17,.45,.75],[0,0,-.3]); add(SPH,yellow,[-.84,.1,-.1],[.17,.45,.75],[0,0,.3]);   // wings
  add(SPH,orange,[0,.9,1.1],[.34,.11,.34]); add(SPH,orange,[0,.8,1.08],[.28,.07,.28]);                            // beak (upper, lower)
  for(const x of [.26,-.26]){ add(SPH,black,[x,1.15,1.0],[.1,.12,.08]); add(SPH,white,[x*1.05,1.19,1.07],[.03,.03,.03]); }   // eyes + glints
  return g;
}
function makeCatEye(){ return makeEye({sclera:0xe9e2c4,limbus:0x2a3a10,iris:0x7fc21e,inner:0xe8e23a,slit:.2}); }
function makeDragonEye(){ const g=makeEye({sclera:0xd9962a,limbus:0x3a0a05,iris:0xc8260f,inner:0xff9a1f,slit:.13});
  g.add(mesh(SPH,M(0x5a1a10,{roughness:.6}),[0,.9,.3],[.9,.2,.45],[.5,0,0]));                                 // brow ridge
  return g; }
function makeCoin(){ const g=new THREE.Group(), gold=M(0xe0a915,{metalness:.6,roughness:.38,emissive:0x6a4500,emissiveIntensity:.9});
  const disc=new THREE.CylinderGeometry(1,1,.14,72); disc.rotateX(Math.PI/2); g.add(mesh(disc,gold));
  for(const z of [.07,-.07]) g.add(mesh(new THREE.TorusGeometry(.93,.05,12,72),gold,[0,0,z]));
  const st=new THREE.ExtrudeGeometry(starShape(5,.55,.24),{depth:.05,bevelEnabled:false}); g.add(mesh(st,gold,[0,0,.07])); g.add(mesh(st,gold,[0,0,-.12],[1,1,1],[0,Math.PI,0]));
  for(const z of [.075,-.075]) g.add(mesh(new THREE.TorusGeometry(.7,.025,8,64),gold,[0,0,z]));
  g.rotation.x=.25; const w=new THREE.Group(); w.add(g); return w; }
function makeBlackCat(){ const g=new THREE.Group(), fur=M(0x15151b,{roughness:.55}), glow=M(0x9cff3a,{emissive:0x7acc20,emissiveIntensity:.9}), pink=M(0xd98aa0);
  g.add(mesh(SPH,fur,[0,0,0],[.8,1.0,.72]));                                                    // body
  g.add(mesh(SPH,fur,[0,1.25,.12],[.58,.52,.52]));                                              // head
  for(const x of [.3,-.3]){ g.add(mesh(new THREE.ConeGeometry(.2,.46,4),fur,[x,1.72,.05],[1,1,.6],[0,Math.PI/4,x>0?-.18:.18]));   // ears
    g.add(mesh(SPH,glow,[x*.9,1.3,.55],[.12,.1,.06])); g.add(mesh(SPH,M(0x000000),[x*.9,1.3,.6],[.03,.09,.03]));                  // eyes with slit pupils
    g.add(mesh(SPH,fur,[x*.8,-.8,.5],[.2,.18,.32])); }                                                                                  // front paws
  g.add(mesh(SPH,pink,[0,1.15,.62],[.07,.05,.05]));                                              // nose
  const tail=new THREE.CatmullRomCurve3([new THREE.Vector3(0,-.6,-.6),new THREE.Vector3(-.1,-.5,-1.15),new THREE.Vector3(-.3,.1,-1.3),new THREE.Vector3(-.2,.8,-1.05)]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(tail,24,.12,10),fur)); return g; }
function makeSkull(){ const g=new THREE.Group(), bone=M(0xe6dfc9,{roughness:.5}), dark=M(0x0b0b0b,{roughness:.9});
  g.add(mesh(SPH,bone,[0,.2,0],[.95,.9,1.0])); g.add(mesh(SPH,bone,[0,-.75,.2],[.58,.34,.55]));
  for(const x of [.38,-.38]) g.add(mesh(SPH,dark,[x,.1,.82],[.27,.3,.2]));
  g.add(mesh(new THREE.ConeGeometry(.12,.3,3),dark,[0,-.3,.9],[1,1,.5],[Math.PI,0,0]));
  for(let i=-2;i<=2;i++) g.add(mesh(new THREE.BoxGeometry(.13,.2,.08),M(0xf0ead8),[i*.15,-.95,.68]));
  return g; }
function makeHeart(){ const sh=new THREE.Shape(); sh.moveTo(0,-1); sh.bezierCurveTo(-.2,-.75,-1,-.25,-1,.3); sh.bezierCurveTo(-1,.85,-.35,1,0,.55); sh.bezierCurveTo(.35,1,1,.85,1,.3); sh.bezierCurveTo(1,-.25,.2,-.75,0,-1);
  const geo=new THREE.ExtrudeGeometry(sh,{depth:.5,bevelEnabled:true,bevelThickness:.2,bevelSize:.15,bevelSegments:8,curveSegments:32}); geo.center();
  return mesh(geo,M(0xd2132b,{roughness:.25,emissive:0x400008,emissiveIntensity:.4})); }
function makeGem(){ return mesh(new THREE.OctahedronGeometry(1,0),M(0x2ec4ff,{roughness:.1,metalness:.1,flatShading:true,emissive:0x0a5a80,emissiveIntensity:.5}),[0,0,0],[.8,1.3,.8],[0,.4,0]); }
function makeFish(){ const g=new THREE.Group(), orange=M(0xff7a1a,{roughness:.35}), fin=M(0xff9a3a,{roughness:.4});
  g.add(mesh(SPH,orange,[0,0,0],[1.25,.62,.36])); g.add(mesh(new THREE.ConeGeometry(.5,.95,3),fin,[-1.5,0,0],[1,1,.25],[0,0,Math.PI/2]));
  g.add(mesh(new THREE.ConeGeometry(.35,.7,3),fin,[-.1,.7,0],[1,1,.2],[0,0,-.3])); g.add(mesh(new THREE.ConeGeometry(.25,.5,3),fin,[.1,-.62,.1],[1,1,.2],[0,0,Math.PI+.4]));
  for(const z of [.3,-.3]){ g.add(mesh(SPH,M(0xffffff),[.8,.15,z],[.13,.13,.06])); g.add(mesh(SPH,M(0x000000),[.84,.15,z*1.1],[.07,.07,.04])); }
  for(const x of [-.2,.2]) g.add(mesh(new THREE.TorusGeometry(.5,.04,8,32),M(0xffffff),[x,0,0],[.5,1.05,.7],[0,Math.PI/2,0]));
  return g; }
function makeMushroom(){ const g=new THREE.Group(), cap=new THREE.SphereGeometry(1,48,24,0,Math.PI*2,0,Math.PI/2);
  g.add(mesh(cap,M(0xd11f1f,{roughness:.35}),[0,.3,0],[1,.8,1])); g.add(mesh(new THREE.CylinderGeometry(.4,.5,.9,32),M(0xf0e6cc),[0,-.2,0]));
  g.add(mesh(new THREE.CircleGeometry(1,48),M(0x6a2a20),[0,.3,0],[1,1,1],[Math.PI/2,0,0]));
  for(const [x,y,z,r] of [[0,1.05,0,.22],[.55,.72,.45,.17],[-.55,.7,.4,.18],[.1,.6,-.8,.15],[-.6,.55,-.3,.16],[.75,.5,-.2,.13]]) g.add(mesh(SPH,M(0xffffff),[x,y*.92,z],[r,r*.55,r]));
  return g; }
function makeStar(){ const geo=new THREE.ExtrudeGeometry(starShape(5,1,.45),{depth:.35,bevelEnabled:true,bevelThickness:.12,bevelSize:.08,bevelSegments:4}); geo.center();
  return mesh(geo,M(0xffc400,{metalness:.7,roughness:.3,emissive:0x5a4000,emissiveIntensity:.6})); }
const MODELS={ duck:{label:'Rubber duck',make:makeDuck}, cateye:{label:"Cat's eye",make:makeCatEye}, dragoneye:{label:'Dragon eye',make:makeDragonEye}, coin:{label:'Gold coin',make:makeCoin},
  blackcat:{label:'Black cat',make:makeBlackCat}, skull:{label:'Skull',make:makeSkull}, heart:{label:'Heart',make:makeHeart}, gem:{label:'Crystal gem',make:makeGem},
  fish:{label:'Goldfish',make:makeFish}, mushroom:{label:'Mushroom',make:makeMushroom}, star:{label:'Gold star',make:makeStar} };
let customTemplate=null;
function normalizeModel(obj){                           // centre it and scale to a unit bounding sphere
  const box=new THREE.Box3().setFromObject(obj), c=box.getCenter(new THREE.Vector3()), r=box.getBoundingSphere(new THREE.Sphere()).radius||1;
  const inner=new THREE.Group(); inner.add(obj); obj.position.sub(c); const w=new THREE.Group(); inner.scale.setScalar(1/r); w.add(inner); return w;
}
const tplCache={}, getTemplate=k=>tplCache[k]||(tplCache[k]=normalizeModel(MODELS[k].make()));
function loadModelFile(file){
  return new Promise((res,rej)=>{
    if(file.size>25e6) return rej(new Error('Model is larger than 25 MB'));
    const ext=file.name.split('.').pop().toLowerCase(), fr=new FileReader();
    fr.onerror=()=>rej(new Error('Could not read file'));
    fr.onload=()=>{ try{
      if(ext==='glb'||ext==='gltf') new GLTFLoader().parse(fr.result,'',g=>res(g.scene),e=>rej(new Error('Could not parse glTF: '+(e.message||e))));
      else if(ext==='obj') res(new OBJLoader().parse(fr.result));
      else if(ext==='stl') res(new THREE.Mesh(new STLLoader().parse(fr.result),new THREE.MeshStandardMaterial({color:0xcccccc,roughness:.4})));
      else rej(new Error('Use a .glb, .gltf, .obj or .stl file'));
    }catch(e){ rej(e); } };
    ext==='obj'?fr.readAsText(file):fr.readAsArrayBuffer(file);
  });
}
function makeInclusion(L=state){ const tpl=MODELS[L.inclusion]?getTemplate(L.inclusion):L.inclusion==='custom'?customTemplate:null; if(!tpl) return null;
  const inc=new THREE.Group(); const c=tpl.clone(true); c.traverse(o=>{ if(o.isMesh){ o.castShadow=false; o.receiveShadow=false; } }); inc.add(c); return inc; }
function updateInclusions(){ for(const d of dice){ if(!d.inc) continue; const L=d.look||state;
  d.inc.scale.setScalar(d.inradius*L.inclSize); d.inc.position.set(0,L.inclY*d.inradius,0); d.inc.rotation.set(0,THREE.MathUtils.degToRad(L.inclTurn),0); } }
let buildTok=0, rollKey='';          // buildTok: only the newest async rebuild runs; rollKey: what the running roll was built for
/* Mixed sets: every design in the set other than the live one gets its own look and uniform set. Rolls use pending edits, like the live design. */
const foreign=new Map(), fontAsked=new Set();
/* Dice that look the same (same shape, same number style) share one number atlas and one geometry: 20 identical d20 hold 2 textures, not 40. A material stays per die, because each die glows and dims by itself. */
let partCache=new Map();
const liveId=()=>bag&&!bag.active.draft?bag.active.design:null;
function lookFor(id){ if(!id||!bag||id===liveId()) return null; let f=foreign.get(id); if(f) return f.look;
  const e=bag.designs.find(d=>d.id===id); if(!e) return null; const j=bag.pending[id]||e.design; if(!designOK(j)) return null;
  const look=lookFromDesign(j); foreign.set(id,{look,uni:makeUniforms()});
  const F=FONTS[look.font]; if(F&&F.load&&!document.fonts.check(F.load)&&!fontAsked.has(look.font)){ fontAsked.add(look.font); ensureFont(look.font).then(()=>{ fontAsked.delete(look.font); for(const [k,pt] of partCache) if(k.includes('|'+look.font+'|')){ pt.geo.dispose(); pt.atlas.bump.dispose(); pt.atlas.mask.dispose(); partCache.delete(k); } scheduleRebuild(); }); }   // numbers drawn in the fallback font are not reused
  return look; }
let lastBuildMulti=false;
function buildDice(keepRoll){        // a die that cannot be built (a bad oddball shape) must not leave the tray empty: fall back to a plain d20
  try{ buildDiceNow(keepRoll); }
  catch(e){ console.error('buildDice failed, falling back to d20:',e); state.shape='d20'; state.notation='d20'; buildDiceNow(false); }
}
/** The showcase pose of a long-axis die (barrel, long, prism): turn it so the numeral of the highest value faces the camera (+z) with its text upright (+y). Uses the numeral items drawn on the face frames, or the straddling decal of that value; falls back to the highest-labelled face. */
function showPose(entry,labs){
  const fr=entry.frames, info=(entry.atlas&&entry.atlas.info)||[], V=THREE.Vector3; let best=null, bv=-Infinity;
  info.forEach((inf,j)=>{ if(!inf||!inf.items||!fr[j]) return; for(const it of inf.items){ const v=parseFloat(it.txt); if(v>bv&&!it.m){ bv=v; best={n:fr[j].n.clone(),t:fr[j].right.clone().multiplyScalar(Math.sin(it.rot||0)).addScaledVector(fr[j].up,Math.cos(it.rot||0))}; } } });
  const dc=entry.straddle&&entry.straddle.decals; if(dc) for(const D of dc){ const v=parseFloat(D.txt); if(v>bv){ bv=v; best={n:new V(...D.n),t:new V(...D.up)}; } }
  if(!best){ let hj=-1; labs.forEach((l,j)=>{ if(l!=null&&l>bv&&fr[j]){ bv=l; hj=j; } }); if(hj<0) return new THREE.Quaternion(); best={n:fr[hj].n.clone(),t:fr[hj].up.clone()}; }
  best.t.addScaledVector(best.n,-best.t.dot(best.n)); if(best.t.lengthSq()<1e-6) best.t.set(0,1,0).addScaledVector(best.n,-best.n.y); best.t.normalize();
  const x=new V().crossVectors(best.t,best.n).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,best.t,best.n)).invert();
}
function buildDiceNow(keepRoll){
  buildTok++;
  const keepQ=(!rolling&&isMulti()&&lastBuildMulti&&dice.length)?dice.map(d=>({name:d.name,design:d.design||null,q:d.mesh.quaternion.clone()})):null; const wasMulti=lastBuildMulti; lastBuildMulti=isMulti();   // PD-142.38.35/.38: a rebuild keeps the spin pose of a multi-die showcase; dice that persist (same type, in order) keep theirs, so Adv <-> Dis or a modifier change does not jump (a single die spins on the rig, which is never reset)
  if(keepRoll&&rolling&&rollKey!==state.shape+'|'+state.notation) keepRoll=false;   // the dice in the roll no longer match the design (shape/set changed)
  if(!keepRoll) exitRoll(true);
  rig.clear(); if(!rolling&&(isMulti()||wasMulti)) rig.quaternion.identity();   /* PD-142.38.62: a single die spins on the rig and the rig kept that turn when the set became several dice (the whole row came up rotated, with new dice not face-on); several dice turn themselves, so the rig is square whenever the layout changes between one die and many */
  clearHolds(); dice.forEach(d=>d.mat.dispose()); dice=[]; foreign.clear(); const nextParts=new Map();   // number textures and geometry are shared by every die that looks the same (see partCache)
  const specs=specsFor(state.shape);
  specs.forEach(s=>{
    const own=s.design?lookFor(s.design):null, L=own||state;   // the look this die is made from
    const R=Math.max(...s.verts.map(v=>v.length())); s.verts.forEach(v=>v.multiplyScalar(1/R));
    const key=[s.name,s.labels.join(','),L.font,L.numSoft,L.numMark,L.numStraddle,L.d4Style,L.d6Style,L.radius,L.numSize,L.numRot,L.panel,L.panelDepth,L.filigree,(SHAPES[s.id]||{}).dreidel?DRD.tip+'/'+DRD.bevel:'',NUMK_VER,s.glyphs?s.glyphs.map(g=>g.id).join(','):'',s.fixed?'fixed':''].join('|');
    let part=nextParts.get(key)||partCache.get(key);
    if(!part){
      const SH=SHAPES[s.id]||{}, NN=SH.sides||s.labels.length, SK=shapeK(s.id,L.numSize,L.d6Style==='pips'&&s.labels.length===6&&!s.glyphs), NS=Math.max(L.numSize*(NN>24?Math.max(.8,1-.1*(NN-24)/36):1)*SK,NN>20?.45*Math.min(2,Math.sqrt(NN/20))*Math.min(1,SK):0);   /* legibility floor: faces shrink as the face count grows, so the smallest Size on a many-faced die prints at least .45 x sqrt(N/20) (x2 at most): d60 at the slider minimum is .78, not .45 (owner 2026-12-08) */ /* per-shape print size factor: the Size slider then means the same visual size on every shape */ let faces=hull(SH.displayVerts?SH.displayVerts().map(v=>v.clone().multiplyScalar(1/R)):s.verts), labs=SH.labelFaces?SH.labelFaces(faces):assignLabels(faces,s.labels), cellCap=null;
      if(SH.smooth&&!s.glyphs){ const ord=faces.map((_,i)=>i).sort((a,b)=>(labs[a]==null)-(labs[b]==null)||a-b); faces=ord.map(i=>faces[i]); labs=ord.map(i=>labs[i]); cellCap=labs.filter(l=>l!=null).length; faces.forEach((f,i)=>{ if(labs[i]==null) f.smooth=true; }); }   // truncated sphere: numbered faces first, every void face shares one blank atlas cell and gets sphere normals
      if(faces.length!==s.labels.length) console.warn(`${s.name}: hull has ${faces.length} faces, expected ${s.labels.length}`);
      let opts={}; const NSg=SH.layout==='edges'&&!s.glyphs?Math.max(.65,NS):NS;   /* edge-layout dice: the atlas cell holds a fixed 1.6 x gs face inradii, so below the default Size it no longer reached the face corners (d9~gem at the minimum: corners at 1.1-1.2 half cells, ink there was cut). The geometry scale (frames, cell, planner) stops at the default; the numeral size still follows NS through decalScale and edgeK */
      if(s.labels.length===4&&faces.length===4&&L.d4Style==='tips'&&!s.glyphs){          // vertex value = label of the face opposite it
        const val=new Map(); faces.forEach((f,i)=>{ for(let v=0;v<s.verts.length;v++) if(!f.idx.includes(v)) val.set(v,labs[i]); });
        opts={layout:'tips',tipK:NS/.65,tips:faces.map(f=>f.idx.map(v=>val.get(v)))};
      } else if(faces.length===6&&s.labels.length===6&&L.d6Style==='pips'&&!s.glyphs&&SH.layout!=='edges') opts={layout:'pips',pipK:NS/.65};   // not on the read-down d6 trapezohedron: its numbers sit at the antipode, pips would print the face that is down
      else if(SH.layout==='edges'&&!s.glyphs){ opts={layout:'edges',edges:SH.edgeNumbers(faces,labs),edgeK:decalScale(NS)/(NSg/.65),edgeS:NSg/.65,cellK:edgeCellK(NSg/.65,cellCap!=null?cellCap+1:faces.length,L.filigree!=='none')};   // edgeK: the Size slider spans small..large on edge-numbered dice (straddle.js decalScale); the face frame scale stays numSize/.65
        if(L.numStraddle&&STRADDLE_FAMILIES.has(SH.family)){      // numerals centred on the edges between faces (straddle.js): one decal per value, projected into each face it overlaps; values that cannot straddle keep the in-face numerals
          const nCell=cellCap!=null?cellCap+1:faces.length, plan=straddlePlan(faces,labs,decalScale(NS),NSg/.65,L.font), fr=edgesFrames(faces,SH.smooth&&SH.sides<3?0:L.radius,NSg,{cols:Math.ceil(Math.sqrt(nCell)),unit:LAYOUT_UNIT.edges*(faces.length>60?.5:1)*opts.cellK,cellCap}), fb=new Set(plan.fallback.map(String));
          opts.edges=opts.edges.map(arr=>arr&&arr.filter(it=>fb.has(String(it.txt)))); opts.decals=decalPieces(plan,fr); opts.numScale=decalScale(NS); { const hRef=opts.decals.length?opts.decals[0].h:plan.refH; if(hRef>0){ const ox=fr.filter((F,k)=>labs[k]!=null).map(F=>F.opx).sort((a,b)=>a-b); opts.fbCap=hRef*opts.numScale/ox[ox.length>>1]; } }   opts.fbPoly=fr.map(F=>F?F.pts.map(P=>{ const v=P.clone().sub(F.C); return [v.dot(F.right)/F.opx,-v.dot(F.up)/F.opx]; }):null);   /* fbCap: the decals' cap height in atlas px, so the in-face (fallback) numerals print at the same size */   /* the Number size setting scales the decals like the in-face numerals */ opts.straddle={fallback:plan.fallback,n:plan.decals.length,hDie:plan.hDie}; } }   // long dice: numbers near the long edges, read the face that is down
      if(faces.length>60) opts={...opts,shrink:.5};
      const wf=s.glyphs&&s.glyphs.some(g=>g&&g.text)?wordFrames(faces,L.radius,L.numRot,SH.layout==='edges'):null, wopts=wf?{frames:wf,numSize:NSg,panel:L.panel,each:!s.fixed,axis:SH.layout==='edges'}:null, atlasLabs=s.glyphs?labs.map(l=>s.glyphs[l-1]):labs, atlas=makeAtlas(cellCap!=null?cellCap+1:faces.length,cellCap!=null?[...atlasLabs.slice(0,cellCap),null]:atlasLabs,L.font,L.numSoft,s.name==='d%',L.filigree!=='none'?{...opts,words:wopts,hebrew:!!SH.dreidel,big:true,numSize:NS,mark:effectiveMark(L.numMark,opts.layout),amb:ambiguousLabels(atlasLabs,s.name==='d%')}:{...opts,words:wopts,hebrew:!!SH.dreidel,mark:effectiveMark(L.numMark,opts.layout),amb:ambiguousLabels(atlasLabs,s.name==='d%')}), frames=[], geo=buildGeometry(faces,atlas,SH.smooth&&SH.sides<3?0:SH.dreidel?L.radius*DRD.bevel:L.radius,NSg,L.numRot,{panel:L.panel,panelDepth:L.panelDepth,filigree:L.filigree,soft:L.numSoft,cellCap,frames,wordAxis:!!wopts&&SH.layout==='edges'});
      part={faces,labs,atlas,geo,frames,panel:L.panel,straddle:opts.straddle||null};
    }
    nextParts.set(key,part);
    const {faces,labs,atlas,geo}=part, mat=makeMaterial(atlas,own?foreign.get(s.design).uni:U);
    const mesh=new THREE.Mesh(geo,mat); mesh.position.set(s.x,s.y||0,0); mesh.castShadow=true; rig.add(mesh);
    const entry={mesh,geo,mat,atlas,frames:part.frames,panelOn:part.panel>0,id:s.id,straddle:part.straddle||null,verts:s.verts,faces,labs,x:s.x,y:s.y||0,name:s.name,term:s.term,copy:s.copy,part:s.part,design:s.design,glyphs:s.glyphs||null,look:own,inradius:Math.min(...faces.map(f=>f.d)),down:(SHAPES[s.id]||{}).read==='down'||faces.length===4,cockFlat:cockFlatFor(faces,labs),dreidel:!!(SHAPES[s.id]||{}).dreidel};
    if(L.substrate==='epoxy'){ const inc=makeInclusion(L); if(inc){ mesh.add(inc); entry.inc=inc; } }
    const SHq=SHAPES[s.id]||{}; entry.showQ=(SHq.layout==='edges'&&(SHq.family==='long'||(SHq.family==='odd'&&(SHq.curved||SHq.prismKind))))?showPose(entry,labs):null;   // barrel, long and prism dice have their long axis on z (butt-on to the showcase camera): they start, and reset, with the numeral of their highest value face-on and upright
    if(SHq.dreidel){ entry.showQ=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-Math.PI/2); entry.drdI=(()=>{ const m=dreidelInertia({round:!!SHq.dreidelRound}); return {s:m.Is/(R*R),t:m.It/(R*R)}; })(); const st=dreidelStem({round:!!SHq.dreidelRound}); entry.stemBox={r:st.r/R*.9,z0:st.z0/R,z1:st.z1/R}; if(SHq.dreidelRound){ const cl=dreidelCollider(); entry.sphere={r:cl.r/R,zc:cl.zc/R,blockVerts:cl.block.map(v=>v.clone().multiplyScalar(1/R))}; entry.sphere.blockFaces=hull(entry.sphere.blockVerts).map(f=>[...f.idx]); } const sg=new THREE.CylinderGeometry(st.r/R,st.r/R,(st.z1-st.z0)/R,16), vi=SHq.smooth?labs.filter(l=>l!=null).length:Math.max(0,labs.findIndex(l=>l==null)), uvA=sg.attributes.uv; for(let k=0;k<uvA.count;k++) uvA.setXY(k,((vi%atlas.cols)+.5)/atlas.cols,1-(Math.floor(vi/atlas.cols)+.5)/atlas.rows);   /* the spindle is the same material as the body: every texel is the centre of a blank (void) face's cell, so it takes the die's substrate, polish and colour */
      const stem=new THREE.Mesh(sg,mat); stem.rotation.x=Math.PI/2; stem.position.z=(st.z0+st.z1)/2/R; stem.castShadow=true; mesh.add(stem); }   // dreidel: stands upright (long axis z -> up); the stem is drawn in the body's material (its box collider and mass are in the physics)
    if(entry.showQ&&!rolling) mesh.quaternion.copy(entry.showQ);
    dice.push(entry);
  });
  if(keepQ){ const pool=[...keepQ]; dice.forEach(d=>{ const k=pool.findIndex(o=>o.name===d.name&&o.design===(d.design||null)); if(k>=0) d.mesh.quaternion.copy(pool.splice(k,1)[0].q); }); }
  for(const [k,pt] of partCache) if(!nextParts.has(k)){ pt.geo.dispose(); pt.atlas.bump.dispose(); pt.atlas.mask.dispose(); }   // parts no die uses any more
  partCache=nextParts;
  needHalfW = state.shape==='set7' ? 4.8 : state.shape==='custom' ? customHalfW : specs.length>1 ? 2.6 : 1.5;   // a single die must fit a narrow (portrait) screen too
  baseZ = state.shape==='set7' ? 13 : state.shape==='custom' ? customZoom : specs.length>1 ? 7.6 : 5.4;
  applyLook();
}
let rebuildQueued=false;
const scheduleRebuild=()=>{ if(rebuildQueued) return; rebuildQueued=true; requestAnimationFrame(()=>{rebuildQueued=false; buildDice(true);}); };
async function ensureFont(k){ const f=FONTS[k]; if(f&&f.load){ try{ await Promise.race([document.fonts.load(f.load),new Promise(r=>setTimeout(r,2000))]); }catch{} } }

/* Paint one look (a state-shaped object) onto a uniform set and the materials that use it. */
function paintLook(L,U,mats){
  const S=SUBSTRATES[L.substrate];
  U.uC1.value.set(L.colors[0]); U.uC2.value.set(L.colors[1]); U.uC3.value.set(L.colors[2]); U.uPaint.value.set(L.paint);
  U.uOff.value.set(...L.off); U.uEnamel.value.set(L.enamelSame?L.paint:L.enamel); U.uFill.value=L.filiFill?1:0; U.uPatina.value=L.patina; U.uNumPaint.value=L.numPaint?1:0;
  U.uTint.value=THREE.MathUtils.lerp(.9,.35,L.clarity); U.uGlitter.value=L.glitter; U.uBubbles.value=L.bubbles; U.uStone.value=STONES[L.stone].id; U.uAccent.value=L.stoneAccent; U.uMode.value=S.mode; U.uScale.value=(L.substrate==='marble'&&STONES[L.stone].scaleMap||(v=>v))(L.scale); U.uFlake.value=S.flake; U.uBrush.value=(L.substrate==='marble'&&STONES[L.stone].brush)||S.brush;
  for(const mat of mats){
    const ST=L.substrate==='marble'?STONES[L.stone]:null;
    // metals stop short of a mirror (roughness floor .25): a mirror only shows the dim room and reads black
    const P=L.polish, baseR=ST?ST.rough:S.rough, baseC=ST?ST.coat:S.coat;   // polish .5 = the substrate's designed finish
    Object.assign(mat,{metalness:ST&&ST.metal!=null?ST.metal:S.metal, roughness:THREE.MathUtils.clamp(baseR+(.5-P)*1.1,(ST&&ST.metal!=null?ST.metal:S.metal)>.5?.25:.03,1), clearcoat:P<.5?baseC*P*2:THREE.MathUtils.lerp(baseC,1,(P-.5)*2), clearcoatRoughness:THREE.MathUtils.clamp(.08+(.5-P)*.5,.03,.5), specularIntensity:THREE.MathUtils.clamp(.2+1.6*P,.2,1), bumpScale:(L.numRaised?-1:1)*L.numDepth,
      transmission:S.trans?.35+.65*L.clarity:0, ior:1.5, thickness:S.trans?2:0, attenuationDistance:S.trans?THREE.MathUtils.lerp(1.5,8,L.clarity):Infinity,
      side:S.trans?THREE.DoubleSide:THREE.FrontSide});   // double-sided so the far faces (and their numbers) are seen through the die
    mat.attenuationColor.set(L.colors[0]); mat.emissive.set('#000000'); mat.needsUpdate=true;
  }
}
function applyLook(){
  legalRelief();
  const S=SUBSTRATES[state.substrate];
  paintLook(state,U,dice.filter(d=>!d.look).map(d=>d.mat));
  for(const f of foreign.values()) paintLook(f.look,f.uni,dice.filter(d=>d.look===f.look).map(d=>d.mat));
  { const cx=rollCtx&&state.shape==='custom'&&state.notation===rollCtx.notation?rollCtx:null, full=(state.shape==='custom'?currentDice().name:SHAPES[state.shape].label), short=full.replace(/\{[^}]{24,}\}/g,'{…}');   // a long face block (the 20-answer Magic 8 is 385 characters) shows as {…} in the title; the full text is the tooltip
    $('name').textContent = (cx?`${cx.label} (${cx.notation})`:short).toUpperCase()+' · '+(state.substrate==='marble'?STONES[state.stone].label:S.label).toUpperCase(); $('name').title=short!==full?full:''; }
  setVolume(); updateInclusions(); syncUI(); save(); scheduleCheckpoint();
}
const repaint=r=>{ if(state.paintMode!=='custom'&&state.substrate==='marble'&&STONES[state.stone]&&STONES[state.stone].paint) state.paint=STONES[state.stone].paint; else if(state.paintMode!=='custom') state.paint=pickPaint(state.colors,state.substrate,r||mulberry32(state.seed),state.paintMode); };
function randomize(noBuild){
  enterDraft(); checkpoint(); const oldShape=state.shape; randomLook();
  if(noBuild){ applyLook(); return; }
  checkpoint();
  const tok=buildTok+1; buildTok=tok;                       // a newer build (slider, another randomize) supersedes this one
  const wasRoll=rolling;
  ensureFont(state.font).then(()=>{ if(buildTok!==tok) return; buildDice(state.shape===oldShape); if(wasRoll&&state.shape!==oldShape) startRoll(); });   // a new shape in roll view is thrown straight onto the mat   // geometry/atlas depend on radius, font and number settings
}
function randomLook(){   // the state change of a randomize, without building or recording it
  state.seed=(rng()*1e9)|0; const r=mulberry32(state.seed), f=(v,d)=>+v.toFixed(d);
  if(state.randshape&&!diceOwned()) state.shape=pick(Object.keys(SHAPES).filter(k=>SHAPES[k].group!=='oddball'),r);   // oddball dice (More dice) are never picked at random   // a running game keeps its dice (PD-158)
  if(state.randsub) state.substrate=pick(Object.keys(SUBSTRATES),r);
  if(state.substrate==='marble') state.stone=pick(STONE_KEYS,r);
  state.palettes.shared=freshPalette(state.substrate,r); state.colors=state.palettes.shared; state.stoneAccent=f(r(),2);
  state.off=[r()*60,r()*60,r()*60]; state.scale=f(1+r()*1.6,2);
  state.radius=f(.015+r()*.075,3); state.font=pick(Object.keys(FONTS),r);
  state.numSize=f(.5+r()*.3,2); state.numRot=0; state.numDepth=f(1.2+r()*2.8,1); state.numSoft=f(1.5+r()*4.5,1);
  state.polish=f(.2+r()*.75,2); state.glitter=f(r(),2); state.bubbles=f(r()*.7,2); state.clarity=f(.35+r()*.55,2);
  state.d4Style='tips'; state.d6Style=r()<.7?'numbers':'pips';
  const relief=r()<.2;                                // face panel (and its patina) appears on 20% of randomizes
  state.numRaised=r()<.3; state.numPaint=state.numRaised?r()<.5:true;
  state.panel=relief?f(.08+r()*.14,2):0; state.panelDepth=f(.3+r()*.6,2); state.patina=relief&&r()<.7?f(.25+r()*.65,2):0; legalRelief();
  state.filigree=r()<.2?pick(['scroll','beads','deco'],r):'none'; state.filiFill=r()<.8; state.enamelSame=r()<.5; state.enamel=hsl(r(),.55+r()*.3,.4+r()*.25);
  if(state.substrate==='epoxy'&&state.inclusion!=='custom'){ state.inclusion=r()<.45?pick(Object.keys(MODELS),r):'none'; state.inclSize=f(.45+r()*.35,2); state.inclTurn=Math.round((r()*2-1)*180); state.inclY=f((r()*2-1)*.25,2); }
  repaint(r);
}
function blankDraft(){   // slice 4c: [+] Blank opens the same draft Random does, starting from a plain off-white die
  enterDraft(); checkpoint(); const oldShape=state.shape, gk=diceOwned()?{shape:state.shape,notation:state.notation}:null;   // PD-187: a running game (or the lobby's game dice) keeps its dice
  Object.assign(state,Object.fromEntries(DESIGN_KEYS.map(k=>[k,structuredClone(DEFAULTS[k])]))); if(gk){ state.shape=gk.shape; state.notation=gk.notation; } state.substrate='solid'; setSubstrate('solid');
  state.palettes.shared=['#efe9dc','#efe9dc','#efe9dc']; state.colors=state.palettes.shared; state.seed=(rng()*1e9)|0; repaint(); checkpoint();
  const tok=buildTok+1; buildTok=tok; ensureFont(state.font).then(()=>{ if(buildTok!==tok) return; buildDice(state.shape===oldShape); });
}

function plainLook(){   // Story dice start from the plain default design (what Blank opens, without the random seed): the glyphs read best on a plain die, and the player's own design stays saved in the bag
  Object.assign(state,Object.fromEntries(DESIGN_KEYS.map(k=>[k,structuredClone(DEFAULTS[k])]))); state.substrate='solid'; setSubstrate('solid');
  state.palettes.shared=['#efe9dc','#efe9dc','#efe9dc']; state.colors=state.palettes.shared; state.numSize=.9; repaint(); }   // numSize .9: glyphs must read on a phone
/* PD-190: the game look is a real draft in bag.hold.draft (kind 'whole'), listed in the Bag as a dashed ghost; bag.active.draft==='game' while it is the live look. GAME_LOOKS says which games have one.
   plainLookJSON() builds the Story look as design JSON without leaving it on the live state (the draft goes live through loadLookNow, like any design). */
/* PD-188 (4.2 S5): kind 'tweak' = the player's design plus a look-only patch (d6 pips). The per-game toggle is gprefs.opts['<game>.look'] (a UI pref, not an engine option); on by default for Yacht only (owner Q3). */
const PIPS_LOOK={kind:'tweak',name:'pips',patch:{numbers:{d6_style:'pips'}},pref:'look',label:'Use d6 pips'};
const GAME_LOOKS={story:{kind:'whole',name:'Story Dice look'},yahtzee:{...PIPS_LOOK,default:true},farkle:{...PIPS_LOOK,default:false},pig:{...PIPS_LOOK,default:false},craps:{...PIPS_LOOK,default:false},liarsdice:{...PIPS_LOOK,default:false}};
const gameLookOn=gid=>{ const L=GAME_LOOKS[gid]; if(!L) return false; if(!L.pref) return true; const v=gprefs.opts[gid+'.'+L.pref]; return v===undefined?!!L.default:!!v; };
function tweakDraft(L,j,baseId,baseName){   // the design JSON j plus the patch, as a game draft; null when the patch changes nothing (the design already has pips)
  const o=structuredClone(j); for(const k of Object.keys(L.patch)) o[k]={...o[k],...L.patch[k]}; if(canonD(o)===canonD(j)) return null;
  const name=((baseName||'Design')+' '+L.name).slice(0,80); o.name=name; return {kind:'tweak',name,design:o,base:baseId||null}; }
function plainLookJSON(){ const o=JSON.parse(snapshot()); plainLook(); const j=designToJSON(); Object.assign(state,o); state.colors=state.palettes[palKey()]||state.colors; legalRelief(); setSubstrate(state.substrate); return j; }   // the snapshot holds the paint: restoring it exactly keeps a never-edited design from showing Modified
const lookHistoryReset=()=>{ clearTimeout(hTimer); hTimer=null; history=[snapshot()]; hIdx=0; syncHistoryUI(); };   // Undo must not cross a look swap (it would bring back the pre-game look)
function loadLookNow(json,name,rebuild=false){ bagLoading++; try{ applyDesign(name!=null?{...json,name}:json); }finally{ bagLoading--; } if(rebuild) ensureFont(state.font).then(()=>buildDice()); lookHistoryReset(); }   // a look-only load whose state change is synchronous and which leaves the dice rebuild to the caller (a rebuild after the fact would drop the lobby's Play room)

/* ---------- undo / redo of design settings ---------- */
const DESIGN_KEYS=['inclusion','inclSize','inclTurn','inclY','polish','shape','substrate','stone','stoneAccent','palettes','paint','paintMode','scale','off','radius','font','numSize','numRot','numDepth','numSoft','d4Style','d6Style','panel','panelDepth','numRaised','numPaint','numMark','numStraddle','sizeMm','patina','filigree','filiFill','enamelSame','enamel','glitter','bubbles','clarity','notation','seed'];
const snapshot=()=>JSON.stringify(Object.fromEntries(DESIGN_KEYS.map(k=>[k,state[k]])));
let history=[], hIdx=-1, hTimer=null;
function checkpoint(){                                   // record the current design if it differs from the last recorded one
  clearTimeout(hTimer); hTimer=null; if(hIdx<0) return;
  const snap=snapshot(); if(snap!==history[hIdx]){ history.length=hIdx+1; history.push(snap); if(history.length>100) history.shift(); hIdx=history.length-1; }
  syncHistoryUI();
}
const scheduleCheckpoint=()=>{ if(hIdx<0) return; clearTimeout(hTimer); hTimer=setTimeout(checkpoint,500); syncHistoryUI(); };   // coalesces slider drags
function syncHistoryUI(){ $('undo').disabled=!(hIdx>0||hTimer); $('redo').disabled=!(hIdx>=0&&hIdx<history.length-1); }
async function restore(snap){
  const o=JSON.parse(snap), oldShape=state.shape; if(diceOwned()){ o.shape=state.shape; o.notation=state.notation; }   /* PD-187: undo never changes a running game's dice */
  Object.assign(state,o); legalRelief(); setSubstrate(state.substrate);
  const tok=++buildTok; await ensureFont(state.font); if(buildTok===tok) buildDice(state.shape===oldShape); syncHistoryUI();
}
async function undo(){ checkpoint(); if(hIdx>0){ hIdx--; await restore(history[hIdx]); } }
async function redo(){ checkpoint(); if(hIdx<history.length-1){ hIdx++; await restore(history[hIdx]); } }
$('undo').onclick=undo; $('redo').onclick=redo;

/* Until a design has its real picture it shows a dummy die in the design's colour chip (colours and substrate, read from the design itself). Dice chips draw each shape (2.5d facets), or a plain outline when tiny. */
const chipCache=new Map();
const polar=(n,r,a0,cx=50,cy=50)=>Array.from({length:n},(_,k)=>[cx+r*Math.cos(a0+2*Math.PI*k/n),cy+r*Math.sin(a0+2*Math.PI*k/n)]);
function trapezo(m){ const A=Array.from({length:m+1},(_,k)=>[8+84*k/m,38]), B=Array.from({length:m},(_,k)=>[8+84*(k+.5)/m,62]), T=[50,4], Bot=[50,96], f=[], sh=[];
  for(let k=0;k<m;k++){ f.push([T,A[k],B[k],A[k+1]]); sh.push(.2-.4*(k+.5)/m); }
  f.push([Bot,B[0],A[0],[4,60]]); sh.push(-.1);
  for(let k=0;k<m-1;k++){ f.push([Bot,B[k],A[k+1],B[k+1]]); sh.push(-.2-.1*k); }
  f.push([Bot,B[m-1],A[m],[96,60]]); sh.push(-.38);
  return {f,sh,out:[T,A[m],[96,60],Bot,[4,60],A[0]]}; }
const DIE_CHIP={
  d4:{f:[[[50,8],[6,86],[50,62]],[[50,8],[94,86],[50,62]],[[6,86],[94,86],[50,62]]],sh:[.14,-.1,-.28],out:[[50,8],[94,86],[6,86]],ty:78},
  d6:{f:[[[50,8],[90,30],[50,52],[10,30]],[[10,30],[50,52],[50,94],[10,72]],[[90,30],[50,52],[50,94],[90,72]]],sh:[.22,-.04,-.3],out:[[50,8],[90,30],[90,72],[50,94],[10,72],[10,30]],ty:66},
  d8:{f:[[[50,6],[8,48],[50,66]],[[50,6],[92,48],[50,66]],[[8,48],[50,66],[50,94]],[[92,48],[50,66],[50,94]]],sh:[.18,-.08,-.18,-.34],out:[[50,6],[92,48],[50,94],[8,48]],ty:56},
  d10:{...trapezo(2),ty:66}, d14:{...trapezo(4),ty:70},
  d16:(()=>{ const E=[[8,50],[29,57],[50,62],[71,57],[92,50]], f=[], sh=[]; for(let k=0;k<4;k++){ f.push([[50,4],E[k],E[k+1]]); sh.push(.22-.14*k); } for(let k=0;k<4;k++){ f.push([[50,96],E[k],E[k+1]]); sh.push(-.1-.1*k); } return {f,sh,out:[[50,4],[92,50],[50,96],[8,50]],ty:60}; })(),
  d12:(()=>{ const I=polar(5,24,-Math.PI/2), O=polar(5,46,-Math.PI/2), M=polar(5,40,-Math.PI/2+Math.PI/5), f=[[...I]], sh=[.1]; for(let k=0;k<5;k++){ const k2=(k+1)%5; f.push([I[k],O[k],M[k],O[k2],I[k2]]); sh.push(.18-.12*k); } return {f,sh,out:O.flatMap((o,k)=>[o,M[k]]),ty:56}; })(),
  d20:{f:[[[50,6],[12,28],[50,28]],[[50,6],[88,28],[50,28]],[[12,28],[26,70],[50,28]],[[88,28],[74,70],[50,28]],[[12,28],[12,72],[26,70]],[[88,28],[88,72],[74,70]],[[12,72],[50,94],[26,70]],[[88,72],[50,94],[74,70]],[[26,70],[74,70],[50,94]],[[50,28],[74,70],[26,70]]],sh:[.16,0,.1,-.12,.18,-.2,.06,-.26,-.34,0],out:[[50,6],[88,28],[88,72],[50,94],[12,72],[12,28]],ty:58}
};
DIE_CHIP.rd12=DIE_CHIP.d6;
Object.assign(DIE_CHIP.d4,{fo:[[50,8],[94,86],[6,86]]}); Object.assign(DIE_CHIP.d6,{fo:[[14,14],[86,14],[86,86],[14,86]]});
Object.assign(DIE_CHIP.d8,{fo:[[50,10],[97,50],[50,90],[3,50]]}); Object.assign(DIE_CHIP.d10,{fo:[[50,2],[78,36],[50,98],[22,36]]});
Object.assign(DIE_CHIP.d12,{fo:polar(5,48,-Math.PI/2,50,54)}); Object.assign(DIE_CHIP.d14,{fo:polar(7,47,-Math.PI/2)}); Object.assign(DIE_CHIP.d16,{fo:polar(8,47,Math.PI/8)});
DIE_CHIP.d100={...DIE_CHIP.d10,fo:null,fos:[[[30,6],[50,34],[30,94],[10,34]],[[68,6],[90,34],[68,94],[46,34]]]};
DIE_CHIP.rd12={...DIE_CHIP.d6,fo:[[28,12],[72,12],[96,50],[72,88],[28,88],[4,50]]};
const shapeOfSides=n=>n===100?'d100':'d'+n;
function dieChip(j,shape='d20',label,flat=false,pic=false){
  const D=DIE_CHIP[shape]||DIE_CHIP.d20, cols=(j.colors&&j.colors.length?j.colors:['#444','#666','#888']).map(c=>/^#[0-9a-f]{3,8}$/i.test(c)?c:'#666'), sub=j.substrate||'', key=cols.join()+sub+'|'+shape+'|'+label+(flat?'|f':'')+(pic?'|p':''); let u=chipCache.get(key); if(u) return u;
  const c=i=>cols[i%cols.length], pts=f=>f.map(q=>q.map(v=>+v.toFixed(1)).join(',')).join(' '), metal=/metal|gold|silver|chrome/.test(sub);
  const shine=`<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="${metal?.55:.2}"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${metal?.3:.2}"/></linearGradient>`;
  const txt=label==null?'':`<text x="50" y="${D.ty}" text-anchor="middle" font-family="serif" font-weight="700" font-size="${String(label).length>2?15:19}" fill="#fff" fill-opacity=".9" stroke="#0007" stroke-width=".7">${label}</text>`;
  const outs=flat?(D.fos||[D.fo||D.out]):[], body=flat?outs.map(o=>`<polygon points="${pts(o)}" fill="${c(0)}" stroke="#000a" stroke-width="5" stroke-linejoin="round"/><polygon points="${pts(o)}" fill="url(#g)"/>`).join('')
    :D.f.map((f,i)=>`<polygon points="${pts(f)}" fill="${c(i%3)}"/><polygon points="${pts(f)}" fill="${D.sh[i]>=0?'#fff':'#000'}" fill-opacity="${Math.abs(D.sh[i])}" stroke="#0008" stroke-width="1" stroke-linejoin="round"/>`).join('')+`<polygon points="${pts(D.out)}" fill="url(#g)"/>`;
  u=`url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>${shine}${pic?'<radialGradient id="bg" cx=".5" cy=".5" r=".75"><stop offset="0" stop-color="#191c26"/><stop offset="1" stop-color="#0e0e17"/></radialGradient>':''}</defs>${pic?'<rect width="100" height="100" fill="url(#bg)"/><g transform="translate(50 46) scale(.97 .89) translate(-50 -50)">':''}${body}${flat?'':txt}${pic?'</g>':''}</svg>`)}")`; chipCache.set(key,u); return u; }
/* the stand-in for a design picture: same size and framing as the real 144 px render (die about 74% of the width, centred a little high, on the stage backdrop) */
const chipThumb=(j,label='20')=>dieChip(j,'d20',label,false,true);
/* a die chip element for N-sided dice in a design (null = the live one) */
function chipEl(sides,j,{flat=false,label}={}){ const c=document.createElement('span'); c.className='chip'+(flat?' flat':''); c.style.backgroundImage=dieChip(j,typeof sides==='string'?sides:shapeOfSides(sides),flat?null:(label!==undefined?label:(sides===100?'%':String(sides))),flat); return c; }
/* Owner 2026-12-02: every oddball die without its own existing chip (d2..d120, variants, mapped) is a generic hexagon with N inside; d12~rhombic, d14 and d16 keep their drawn chips. */
const HEX_PTS='50,3 91,26.5 91,73.5 50,97 9,73.5 9,26.5';
function hexUrl(j,n){ const cols=(j.colors&&j.colors.length?j.colors:['#444','#666','#888']).map(c=>/^#[0-9a-f]{3,8}$/i.test(c)?c:'#666'), key='hex|'+cols[0]+'|'+n; let u=chipCache.get(key);
  if(!u){ const fs=String(n).length>2?31:String(n).length>1?40:46; u=`url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient></defs><polygon points="${HEX_PTS}" fill="${cols[0]}" stroke="#000a" stroke-width="5" stroke-linejoin="round"/><polygon points="${HEX_PTS}" fill="url(#g)"/><text x="50" y="${50+fs*.36}" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-weight="800" font-size="${fs}" fill="#fff" stroke="#000c" stroke-width="2.4" paint-order="stroke">${n}</text></svg>`)}")`; chipCache.set(key,u); }
  return u; }
function hexChip(j,n){ const c=document.createElement('span'); c.className='chip hexchip'; c.dataset.hex=n; c.setAttribute('aria-hidden','true'); c.style.backgroundImage=hexUrl(j,n); return c; }
const liveChipJ=()=>({colors:state.colors,substrate:state.substrate});
/* ---------- UI ---------- */
const DBL_MS=250;   // PD-142.38.40: a single tap waits this long for a second click before it acts, so a double-click never flashes the single-die state
/* tap/double/long-press on one button: single() runs after DBL_MS (immediately for keyboard activation), add() on a double-click or a long press; either cancels a pending single */
function tapOrAdd(b,{single,add,canAdd=()=>true,snap=null,restore=null,slow=true}){ let t=0, lp=0, fired=false, dbl=false, saved, firedAt=0;   // PD-142.38.48: a second click inside the wait adds by itself (touch browsers send no dblclick); a slow double-click (the single already ran) puts the formula back first, so the result is always previous + 1 die
  const doAdd=()=>{ if(snap&&restore&&firedAt&&performance.now()-firedAt<900){ restore(saved); } firedAt=0; add(); };
  const runSingle=()=>{ t=0; if(snap) saved=snap(); firedAt=performance.now(); single(); };
  b.addEventListener('click',e=>{ if(fired){ fired=false; return; } if(e.detail===0){ single(); return; } if(e.detail<2&&!t) firedAt=0; if(t){ clearTimeout(t); t=0; if(canAdd()){ dbl=true; doAdd(); } return; } if(!canAdd()){ single(); return; } if(slow&&e.detail>1&&firedAt&&performance.now()-firedAt<900) return; t=setTimeout(runSingle,DBL_MS); });
  b.addEventListener('dblclick',()=>{ clearTimeout(t); t=0; if(dbl){ dbl=false; return; } if(slow&&canAdd()) doAdd(); });   // slow:false (PD-203 menu button) = only a double inside the wait counts, so a quick second visit to the button is two taps
  b.addEventListener('pointerdown',e=>{ fired=false; clearTimeout(lp); if(e.pointerType==='mouse'||!canAdd()) return; lp=setTimeout(()=>{ fired=true; add(); },480); });
  for(const ev of ['pointerup','pointercancel','pointerleave']) b.addEventListener(ev,()=>clearTimeout(lp));
  b.addEventListener('contextmenu',e=>{ if(canAdd()) e.preventDefault(); }); return ()=>{ clearTimeout(t); t=0; }; }   // returns a cancel for a pending single
/* Which dice are "More dice": every oddball shape plus the d14 and d16 chips that used to sit in the standard row. The standard row keeps the standard shapes only. */
const isOddId=id=>id==='d14'||id==='d16'||(SHAPES[id]&&SHAPES[id].group==='oddball');
const dieOfId=id=>{ const m=/^d(\d+)(?:~([a-z0-9=]+))?$/.exec(id); return m?{sides:+m[1],variant:m[2]||null}:{sides:0,variant:null}; };
/* PD-142.38.34/.40: the same semantics in Play and Design. Tap = ONE die of that shape, that shape selected, Custom collapsed (after a short wait for a double-click). Double-click / long press = ADD one die to the formula and select Custom with the full formula showing. Never rolls. Standard chips and More dice entries share this path (undo, persistence). */
function chooseMoreDie(id,addOne){ const {sides,variant}=dieOfId(id);
  if(isOddId(id)) state.oddPick=id;   // remembered in the settings (prettydice.v1)
  if(addOne){ if(!sides) return;
    if(playRoom()){ dockLoad(sides,true,variant); forceCustom=$('rollbox').value; shapeSelSync(); return; }
    checkpoint();
    const base=state.shape==='custom'?state.notation:(/^d\d+(~[a-z0-9=]+)?$/.test(state.shape)?'1'+state.shape:state.notation), pp=parseNotation(base,true), terms=pp.error?[]:pp.terms.map(t=>({...t}));
    const t=terms.find(t=>t.sides===sides&&(t.variant||null)===variant&&!t.keep&&!t.reroll&&!t.design&&!t.faces); if(t) t.count++; else terms.push({count:1,sides,...(variant?{variant}:{})});
    state.notation=fmtNotation(terms,pp.error?0:pp.mod,pp.error?1:pp.group); state.shape='custom'; rebuildKeepMode(); return; }
  if(playRoom()){
    if(!sides){ state.shape=id; forceCustom=id==='custom'?$('rollbox').value:null; if(id!=='custom') $('rollbox').value=''; const was=rolling; holdRoom=was&&!designRoom; try{ buildDice(); } finally { holdRoom=false; } if(was) startRoll(false,true); syncUI(); formulaSync(); return; }   // rebuild and put the dice down unrolled: it never throws
    forceCustom=null; dockLoad(sides,false,variant); return; }
  checkpoint(); state.shape=id; rebuildKeepMode(); }
const dieChoiceBtn=(id,s,pick=chooseMoreDie,plain=false)=>{ const b=document.createElement('button'); b.type='button'; b.dataset.id=id; const sides=dieOfId(id).sides||0;
  if(plain) b.addEventListener('click',()=>pick(id,true)); else tapOrAdd(b,{single:()=>pick(id,false),add:()=>pick(id,true),canAdd:()=>!!sides}); return b; };
for(const [id,s] of Object.entries(SHAPES)){ if(isOddId(id)) continue; const b=dieChoiceBtn(id,s); if(id==='set7') b.style.gridColumn='span 2'; if(DIE_CHIP[id]||id==='d100') b.append(chipEl(id,liveChipJ(),{flat:true})); b.append(s.label); $('shapes').append(b); }
/* the one extra control: a disclosure button and an inline panel (no popover, so it works at 390 px). A factory: the table's shape grid (pre='') and the set editor (pre='se-') each get one; ids carry the prefix. */
function makeMoreDice({pre='',getCurrent,onPick,picked,lastPick=()=>'',plain=false,round=true,start=null}){
  const wrap=document.createElement('div'); wrap.id=pre+'moredice'; wrap.className='moredice'; wrap.style.gridColumn='1 / -1';
  const btn=document.createElement('button'); btn.type='button'; btn.className='mdbtn'; btn.id=pre+'mdbtn'; btn.setAttribute('aria-expanded','false'); btn.setAttribute('aria-controls',pre+'mdpanel'); btn.title='Oddball dice: coin, d3, d5, d7, long, gum, gem and mapped dice, isohedra, Catalan solids and any N from 2 to 120';
  const panel=document.createElement('div'); panel.id=pre+'mdpanel'; panel.className='mdpanel'; panel.hidden=true; panel.setAttribute('role','group'); panel.setAttribute('aria-label','More dice');
  const desc=document.createElement('div'); desc.id=pre+'mddesc'; desc.className='mddesc'; desc.setAttribute('aria-live','polite');
  const nrow=document.createElement('div'); nrow.className='mdnrow';
  const nl=document.createElement('label'); nl.htmlFor=pre+'mdn'; nl.textContent='Any N (2 to 120)';
  const nin=document.createElement('input'); nin.id=pre+'mdn'; nin.type='number'; nin.min=2; nin.max=120; nin.step=1; nin.inputMode='numeric'; nin.placeholder='N'; nin.setAttribute('aria-describedby',pre+'mdmsg');
  nrow.append(nl,nin);
  const msg=document.createElement('div'); msg.id=pre+'mdmsg'; msg.className='mdmsg'; msg.setAttribute('aria-live','polite');
  const DEFAULT_DESC='Pick the number of sides on the left, then its variant on the right. Tap selects; double-click or long press adds one to the formula.';
  const descOf=id=>SHAPES[id]?(isOddId(id)?describeShape(SHAPES,id):`${SHAPES[id].label}. Standard die. Reads the top face.`)||SHAPES[id].label:'';
  const hint=id=>id==='d14'||id==='d16'?(id==='d14'?'14f':'16f'):isOddId(id)?faceHint(SHAPES[id]):(dieOfId(id).sides+'f');
  const facesWord=h=>h==='coin'?'coin':h.replace('f',' numbered faces');
  const allN=supportedSides(SHAPES), nrange=n=>n<=8?'d2 to d8':n<=25?'d9 to d25':'d26 to d120';
  const cols=document.createElement('div'); cols.className='mdcols';
  const lcol=document.createElement('div'); lcol.id=pre+'mdnlist'; lcol.className='mdcol'; lcol.setAttribute('role','listbox'); lcol.setAttribute('aria-label','Number of sides');
  const rcol=document.createElement('div'); rcol.id=pre+'mdvlist'; rcol.className='mdcol'; rcol.setAttribute('role','listbox');
  const nopts=[]; let lastRange='';
  for(const n of allN){ const rg=nrange(n); if(rg!==lastRange){ lastRange=rg; const h=document.createElement('div'); h.className='mdh'; h.setAttribute('role','presentation'); h.textContent=rg; lcol.append(h); }
    const b=document.createElement('button'); b.type='button'; b.className='mdnopt'; b.dataset.n=n; b.setAttribute('role','option'); b.tabIndex=-1; b.setAttribute('aria-selected','false');
    const nv=variantList(SHAPES,n).length-1; b.textContent='d'+n; if(nv>0){ const sm=document.createElement('small'); sm.textContent='+'+nv; b.append(sm); } b.setAttribute('aria-label',`d${n}${nv>0?`, ${nv} variant${nv>1?'s':''}`:', no variants'}`);
    lcol.append(b); nopts.push(b); }
  cols.append(lcol,rcol);
  /* Roundness (owner pass 5a): one advanced slider, only for the dice that have a range (ROUND_MIN); hidden, not disabled, for the rest. 100 = the default look; the shape is rebuilt on release (change), not while dragging. */
  const rrow=document.createElement('div'); rrow.id=pre+'mdround'; rrow.hidden=true; rrow.className='mdround';
  const rlab=document.createElement('label'); rlab.htmlFor=pre+'mdroundr'; rlab.textContent='Roundness'; const rin=document.createElement('input'); rin.type='range'; rin.id=pre+'mdroundr'; rin.step=1; rin.setAttribute('aria-describedby',pre+'mdroundv'); const rval=document.createElement('span'); rval.id=pre+'mdroundv'; rval.className='mdroundv';
  const rends=document.createElement('small'); rends.className='mdroundends'; rends.textContent='pointier  to  rounder'; rrow.append(rlab,rin,rval,rends);
  const syncRound=()=>{ const c=curId(), r=c&&parseRoundId(c), base=r?r.base:c; if(!round||!base||!hasRound(base)||panel.hidden){ rrow.hidden=true; return; }
    rrow.hidden=false; rin.min=ROUND_MIN[base]; rin.max=100; if(document.activeElement!==rin){ rin.value=r?r.pct:100; } rval.textContent=rin.value; rin.dataset.base=base; rin.setAttribute('aria-valuetext',`${rin.value} of 100, lowest ${ROUND_MIN[base]}`); };
  rin.addEventListener('input',()=>{ rval.textContent=rin.value; });
  rin.addEventListener('change',()=>{ const base=rin.dataset.base, pct=+rin.value, id=roundId(base,pct); if(pct<100&&!registerRound(id)) return; onPick(id,false,true); syncRound(); });
  /* Fairness threshold (Pass 5b): hides the approximated oddball dice (gum, gem, prism) whose stored fairness is below it; exact dice are never filtered. A Play setting (state.fairMin), 0 = show everything. */
  const frow=document.createElement('div'); frow.id=pre+'mdfair'; frow.className='mdround';
  const flab=document.createElement('label'); flab.htmlFor=pre+'mdfairr'; flab.textContent='Approx. dice \u2265 X% fair'; const fin=document.createElement('input'); fin.type='range'; fin.id=pre+'mdfairr'; fin.min=0; fin.max=100; fin.step=1; fin.value=state.fairMin; fin.setAttribute('aria-describedby',pre+'mdfairv '+pre+'mdfairn');
  const fval=document.createElement('span'); fval.id=pre+'mdfairv'; fval.className='mdroundv'; const fnote=document.createElement('small'); fnote.id=pre+'mdfairn'; fnote.className='mdroundends'; fnote.textContent='Only approximate oddball dN dice (gum, gem, prism). Exact dice always show.';
  const fairLab=()=>{ fval.textContent=+fin.value>0?fin.value+'%':'off'; fin.setAttribute('aria-valuetext',+fin.value>0?`${fin.value} percent`:'off, show all approximate dice'); };
  fairLab(); frow.append(flab,fin,fval,fnote);
  fin.addEventListener('input',fairLab);
  fin.addEventListener('change',()=>{ state.fairMin=+fin.value; setFairMin(state.fairMin); save(); fairLab(); if(shownN) showN(shownN,false); desc.textContent=curDesc(); });
  const hid=document.createElement('div'); hid.id=pre+'mdhid'; hid.className='mdroundends'; hid.setAttribute('aria-live','polite');   // which approximate variants the fairness setting hides at this N
  panel.append(nrow,msg,cols,hid,rrow,frow,desc);
  let entries=[], shownN=0;
  const curId=getCurrent, curBase=()=>{ const c=curId(), r=c&&parseRoundId(c); return r?r.base:c; };   // a rounded die (d48~round=40) highlights its base entry
  const curDesc=()=>{ const c=curId(); return c&&isOddId(c)&&SHAPES[c]?descOf(c):DEFAULT_DESC; };
  const focusOpt=(b,list)=>{ list.forEach(x=>x.tabIndex=x===b?0:-1); b.focus(); };
  const markSel=()=>{ const c=curBase(); entries.forEach(b=>{ b.classList.toggle('on',b.dataset.id===c); b.setAttribute('aria-selected',String(b.dataset.id===c)); }); };
  /* the right column: the variants of N (default first, marked) */
  const showN=(n,scroll)=>{ shownN=n; nopts.forEach(b=>{ const on=+b.dataset.n===n; b.classList.toggle('on',on); b.setAttribute('aria-selected',String(on)); b.tabIndex=on?0:-1; if(on&&scroll) b.scrollIntoView({block:'nearest'}); });
    const vs=n===100?[]:variantList(SHAPES,n); { const all=n===100?[]:variantList(SHAPES,n,0), hv=all.filter(a=>!vs.some(v=>v.id===a.id)); hid.textContent=hv.length?`Hidden by the ${getFairMin()}% fairness setting (experimental): ${hv.map(a=>a.id).join(', ')}. Lower the slider to show ${hv.length>1?'them':'it'}.`:''; } rcol.replaceChildren(); entries=[]; rcol.setAttribute('aria-label',`Variants of d${n}`);
    const rowsN=[]; for(const v of vs){ if(!v.variant&&v.id!=='d'+n) rowsN.push({...v,alias:true}); if(v.barrelDefault){ rowsN.push({...v,alias:true,aliasFor:v.id+'~barrel'}); rowsN.push({...v,shown:v.id+'~barrel'}); } else rowsN.push(v); }   /* d3, d5, d7: plain dN is the barrel die: listed as an alias row and as dN~barrel (owner) */   // plain dN is listed too when it is shorthand for a variant (owner: 'it is an alias for d11~gem, list it for completeness')
    for(const v of rowsN){ const id=v.id, s=SHAPES[id], b=dieChoiceBtn(id,s,onPick,plain), mp=mappedTag(SHAPES,id), ex=v.approx?' (approx.)':'', hn=hint(id);
      b.className='mdent'; b.tabIndex=-1; b.setAttribute('role','option'); b.title=descOf(id); b.setAttribute('aria-label',`${v.alias?'d'+n+', alias for '+(v.aliasFor||id):(v.shown||id)}${mp}${ex}${v.variant?'':', default'}, ${facesWord(hn)}. ${descOf(id)}`); if(v.alias) b.classList.add('mdalias');
      const chipN=(DIE_CHIP[id]||DIE_CHIP[id==='d12~rhombic'?'rd12':id])?chipEl(id==='d12~rhombic'?'rd12':id,liveChipJ(),{flat:true}):hexChip(liveChipJ(),s.sides||dieOfId(id).sides); chipN.classList.add('mdchip');
      const nm=document.createElement('span'); nm.className='mdn'; nm.textContent=v.alias?'d'+n:(v.shown||id); const tag=v.alias?' alias for '+(v.aliasFor||id):(v.variant?'':' default')+mp+ex; if(tag){ const t=document.createElement('em'); t.textContent=tag; nm.append(t); }
      const f=document.createElement('small'); f.textContent=hn; b.append(chipN,nm,f); rcol.append(b); entries.push(b);
      b.addEventListener('mouseenter',()=>{ desc.textContent=descOf(id); }); b.addEventListener('focus',()=>{ desc.textContent=descOf(id); }); b.addEventListener('mouseleave',()=>{ desc.textContent=curDesc(); }); }
    const c=curBase(); const cur=entries.find(b=>b.dataset.id===c)||entries[0]; entries.forEach(x=>x.tabIndex=x===cur?0:-1); markSel(); };
  const chooseN=n=>{ showN(n,false); const cd=dieOfId(curId()); if(cd.sides===n) return;
    const bv=cd.variant&&cd.variant.split('=')[0], cand=bv?'d'+n+'~'+bv:null;   // moving to another N keeps the variant when N has it (d26~barrel -> d18~barrel); otherwise the plain dN rule (which may be an alias)
    onPick(cand&&variantList(SHAPES,n).some(v=>v.id===cand)?cand:'d'+n,false); };   // a click picks the default die of N unless the current die already has N sides (then it only shows the variants)
  nopts.forEach(b=>{ b.addEventListener('click',()=>chooseN(+b.dataset.n)); });
  let byPointer=false;
  const setOpen=(on,focus=true)=>{ panel.hidden=!on; btn.setAttribute('aria-expanded',String(on)); wrap.classList.toggle('open',on); if(on){ const cs=dieOfId(curId()).sides||dieOfId(lastPick()||'').sides, n=allN.includes(cs)?cs:(shownN||allN[0]); showN(n,true); desc.textContent=curDesc(); syncRound(); if(focus){ if(byPointer){ const on=nopts.find(b=>b.classList.contains('on')); (on||panel).focus&&(on||panel).focus({preventScroll:true}); } else nin.focus(); } } else if(focus) btn.focus(); };   // owner 2026-12-07: opened by a tap or click, do not focus the N text box (it raises the phone keyboard and bumps the screen); focus the selected N instead. Opened from the keyboard it still lands in the box.
  btn.onclick=e=>{ byPointer=!!(e&&e.detail>0); setOpen(panel.hidden); byPointer=false; };   // detail 0 = Enter or Space on the focused button
  panel.addEventListener('keydown',e=>{ if(e.key==='Escape'){ e.preventDefault(); if(pre) e.stopPropagation(); setOpen(false); return; }
    const a=document.activeElement, li=nopts.indexOf(a), ri=entries.indexOf(a);
    if(a===nin){ if(e.key==='ArrowDown'){ e.preventDefault(); focusOpt(nopts.find(x=>+x.dataset.n===shownN)||nopts[0],nopts); } return; }
    const step=(list,i,k)=>Math.min(list.length-1,Math.max(0,i+k));
    if(li>=0){ let j=-1; if(e.key==='ArrowDown') j=step(nopts,li,1); else if(e.key==='ArrowUp') j=step(nopts,li,-1); else if(e.key==='Home') j=0; else if(e.key==='End') j=nopts.length-1;
      if(j>=0){ e.preventDefault(); showN(+nopts[j].dataset.n,false); focusOpt(nopts[j],nopts); } else if(e.key==='ArrowRight'){ e.preventDefault(); focusOpt(entries.find(x=>x.tabIndex===0)||entries[0],entries); } return; }
    if(ri>=0){ let j=-1; if(e.key==='ArrowDown') j=step(entries,ri,1); else if(e.key==='ArrowUp') j=step(entries,ri,-1); else if(e.key==='Home') j=0; else if(e.key==='End') j=entries.length-1;
      if(j>=0){ e.preventDefault(); focusOpt(entries[j],entries); } else if(e.key==='ArrowLeft'){ e.preventDefault(); focusOpt(nopts.find(x=>+x.dataset.n===shownN)||nopts[0],nopts); } } });
  /* any N: a valid N selects it in the left column (its variants appear on the right); the default die is applied on change (Enter / leaving the box), not on every digit */
  const nVal=()=>{ const v=nin.value.trim(); return /^\d+$/.test(v)?+v:NaN; };
  const syncN=()=>{ const n=nVal(); msg.textContent=''; msg.classList.remove('bad'); if(nin.value.trim()==='') return;
    if(!(n>=2&&n<=120)){ msg.textContent='N is 2 to 120.'; msg.classList.add('bad'); return; }
    const vs=n===100?[]:variantList(SHAPES,n); if(!vs.length){ msg.textContent=`No d${n} die. Nearest: ${nearSides(n)}.`; msg.classList.add('bad'); return; }
    showN(n,true); msg.textContent=vs.length>1?`${vs.length-1} variant${vs.length>2?'s':''} of d${n}; the default is marked.`:`d${n} has no variants.`; desc.textContent=descOf('d'+n); };
  nin.addEventListener('input',syncN);
  const applyN=()=>{ const n=nVal(); if(n>=2&&n<=120&&n!==100&&variantList(SHAPES,n).length) chooseN(n); };
  nin.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); applyN(); } });
  nin.addEventListener('change',()=>{ setTimeout(()=>{ if(!panel.hidden&&!panel.contains(document.activeElement)) applyN(); },0); });   // leaving the box applies the default die, unless focus went to a list in the panel (a click there decides)
  wrap.append(btn,panel);
  let lastCur=null;
  const api={setOpen,syncN,refresh:()=>{ const c=curId(), pk=picked(), cur=pk?{dataset:{id:pk}}:null; btn.classList.toggle('on',!!cur); btn.replaceChildren(document.createTextNode('More dice'),...(cur?[Object.assign(document.createElement('small'),{textContent:' '+cur.dataset.id+(mappedTag(SHAPES,cur.dataset.id))})]:lastPick()&&SHAPES[lastPick()]?[Object.assign(document.createElement('small'),{textContent:' (last: '+lastPick()+')'})]:[]),Object.assign(document.createElement('span'),{className:'mdcaret',textContent:panel.hidden?'▾':'▴'})); btn.setAttribute('aria-label','More dice'+(cur?', selected '+cur.dataset.id+mappedTag(SHAPES,cur.dataset.id):''));
    if(!panel.hidden){ const cs=dieOfId(c).sides; if(c!==lastCur&&cs&&allN.includes(cs)&&cs!==shownN&&!panel.contains(document.activeElement)) showN(cs,true); else markSel(); if(!entries.some(b=>b===document.activeElement)&&!nopts.some(b=>b===document.activeElement)&&!entries.some(b=>b.matches(':hover'))) desc.textContent=curDesc(); } lastCur=c; syncRound(); },
    /* kept across a rebuild of the host (the set editor re-renders on every change): open state, shown N, list scroll and focus */
    state:()=>{ const a=document.activeElement, inP=panel.contains(a); return {open:!panel.hidden,n:shownN,nTop:lcol.scrollTop,vTop:rcol.scrollTop,focus:inP?(a.dataset.id?'id:'+a.dataset.id:a.dataset.n?'n:'+a.dataset.n:(a.id===nin.id?'nin':'')):''}; },
    restore:()=>{ if(!start||panel.hidden) return; lcol.scrollTop=start.nTop||0; rcol.scrollTop=start.vTop||0; const f=start.focus||''; if(f==='nin') nin.focus(); else if(f.startsWith('id:')){ const b=entries.find(x=>x.dataset.id===f.slice(3)); if(b) focusOpt(b,entries); } else if(f.startsWith('n:')){ const b=nopts.find(x=>x.dataset.n===f.slice(2)); if(b) focusOpt(b,nopts); } }};
  btn.addEventListener('click',()=>setTimeout(()=>api.refresh(),0));
  if(start){ if(start.open){ setOpen(true,false); if(start.n&&start.n!==shownN&&allN.includes(start.n)) showN(start.n,false); } api.refresh(); }   // (the table's instance is refreshed by shapeSelSync once the rest of the page exists)
  return {wrap,api}; }
/* issue #4: with a formula that is not one bare die (1d6+5, 2d6, 2d20kh1, d%) but whose dice are all one kind, the panel still opens on that die */
const moreCur=()=>{ const c=selShape(); if(c!=='custom'||!playRoom()) return c; const v=$('rollbox').value.trim(); if(!v) return c; const p=parseNotation(v,true); if(p.error||!p.terms.length) return c;
  const ids=new Set(p.terms.map(t=>t.sides?'d'+t.sides+(t.variant?'~'+t.variant:''):'')); if(ids.size!==1) return c; const sid=[...ids][0]; return sid&&SHAPES[sid]?sid:c; };
{ const md=makeMoreDice({getCurrent:moreCur,onPick:chooseMoreDie,lastPick:()=>state.oddPick,picked:()=>{ const c=selShape(); return isOddId(c)&&SHAPES[c]?c:(state.oddPick&&state.shape===state.oddPick&&SHAPES[state.oddPick]?state.oddPick:null); }}); $('shapes').append(md.wrap); window.__moreDice=md.api; }
document.addEventListener('input',e=>{ if(e.target&&e.target.id==='rollbox'&&typeof formulaSync==='function') formulaSync(); });

var holdRoom=false;   // PD-142.38.55: a rebuild that restarts the roll straight away must not pass through the Design room (the pane flickers into the Design layout and its scroll is lost)
const rebuildKeepMode=()=>{ const was=rolling; holdRoom=was&&!designRoom; try{ buildDice(); } finally { holdRoom=false; } if(was) startRoll(); };   // changing shape/set in roll view throws the new dice instead of leaving the roll

/* custom set: stepper UI <-> notation text */
const STEP_TYPES=[4,6,8,10,100,12,14,16,20];
const playRoom=()=>!document.body.classList.contains('design')&&!!$('rollbox');   // PD-142.38.23: in Play the Custom set control and the dock formula box are two views of one formula
let forceCustom=null;   // PD-142.38.34: after a double-click / long press the Custom set stays selected for as long as the formula is the one it produced
const selShape=()=>{ if(playRoom()){ const v=$('rollbox').value.trim(); if(forceCustom!==null&&v===forceCustom.trim()) return 'custom';
    if(v){ const p=parseNotation(v,true); if(!p.error&&p.terms.length===1&&!p.mod&&!(p.group>1)){ const t=p.terms[0]; const sid='d'+t.sides+(t.variant?'~'+t.variant:''); if(t.count===1&&!t.keep&&!t.reroll&&!t.design&&!t.faces&&(document.querySelector(`#shapes [data-id="${sid}"]`)||(SHAPES[sid]&&isOddId(sid)))) return sid; /* oddball dice count even when their button is not in the DOM (More dice shows only the picked N's variants) */ } return 'custom'; } }
  return state.shape; };
function shapeSelSync(){ const sel=selShape(); document.querySelectorAll('#shapes button[data-id]').forEach(b=>b.classList.toggle('on',b.dataset.id===sel)); $('customctl').hidden=sel!=='custom'; if(window.__moreDice) window.__moreDice.refresh(); }
const curNotation=()=>{ if(playRoom()){ const v=$('rollbox').value.trim(); if(v&&!parseNotation(v,true).error) return v; } return state.notation; };
let stepDesign=null;   // the design the + / − buttons add dice of (null = the live design)
const sameDesign=(a,b)=>(a||null)===(b||null);
function counts(){ const p=parseNotation(curNotation()), c={}; STEP_TYPES.forEach(t=>c[t]=0); if(!p.error) p.terms.filter(t=>!t.faces&&!t.neg&&sameDesign(t.design,stepDesign)).forEach(t=>c[t.sides]+=t.count); return {c,mod:p.error?0:p.mod}; }
function setCounts(c,mod){ const play=playRoom(); if(!play) checkpoint(); const p=parseNotation(curNotation()), others=p.error?[]:p.terms.filter(t=>t.faces||t.neg||!sameDesign(t.design,stepDesign));
  const oldKeep=t=>{ const o=p.error?null:p.terms.find(x=>x.sides===t&&!x.faces&&!x.neg&&sameDesign(x.design,stepDesign)&&(x.keep||x.reroll||x.min)); return o?{...(o.reroll?{reroll:o.reroll}:{}),...(o.min?{min:o.min}:{}),...(o.keep&&o.keep.n<c[t]?{keep:o.keep}:{})}:{}; };   // the + / − buttons keep an existing keep-highest/lowest while it still makes sense
  const mine=STEP_TYPES.filter(t=>c[t]>0).map(t=>stepDesign?{count:c[t],sides:t,design:stepDesign,...oldKeep(t)}:{count:c[t],sides:t,...oldKeep(t)}), terms=stepDesign?[...others,...mine]:[...mine,...others]; if(!terms.length) return;
  const n=fmtNotation(terms,mod,p.error?1:p.group); if(parseNotation(n).error){ $('noterr').textContent=statHint(parseNotation(n).error); return; }
  if(play){ $('rollbox').value=n; $('rollbox').classList.remove('bad'); formulaSync(); return; }   // Play: edit the formula only; Roll throws it
  state.notation=n; state.shape='custom'; rebuildKeepMode(); }
STEP_TYPES.forEach(t=>{ const d=document.createElement('div'); d.className='step';
  d.innerHTML=`<span class="sl"><small>d${t===100?'%':t}</small></span><span class="sc"><button data-d="-1">−</button><b data-n="${t}">0</b><button data-d="1">+</button></span>`; d.querySelector('.sl').prepend(chipEl(t,liveChipJ(),{flat:true}));
  d.onclick=e=>{ const b=e.target.closest('button'); if(!b) return; const {c,mod}=counts(); c[t]=Math.max(0,c[t]+ +b.dataset.d); setCounts(c,mod); };
  $('steppers').append(d); });
$('stepdesign').onchange=e=>{ stepDesign=e.target.value||null; syncUI(); };
$('modm').onclick=()=>{ const {c,mod}=counts(); setCounts(c,mod-1); }; $('modp').onclick=()=>{ const {c,mod}=counts(); setCounts(c,mod+1); };
const applyNotation=()=>{ const play=playRoom(); if(!play) checkpoint(); const p=parseNotation($('notation').value,true); if(p.error){ $('noterr').textContent=statHint(p.error); return; }
  if(play){ $('rollbox').value=fmtNotation(p.terms,p.mod,p.group); $('rollbox').classList.remove('bad'); $('noterr').textContent=p.note||''; formulaSync(); return; }
  state.notation=fmtNotation(p.terms,p.mod,p.group); state.shape='custom'; rebuildKeepMode(); };
const advDis=(mode,add)=>{ const one={count:2,sides:20,keep:{mode,n:1}};   /* PD-142.38.32: like the die chips: a click REPLACES the formula with d20adv / d20dis (2d20 keep highest / lowest); double-click or long press ADDS that term to the formula */
  let terms=[one], mod=0, group=1;
  if(add){ const p=parseNotation($('notation').value,true); if(p.error){ $('noterr').textContent=statHint(p.error); return; } terms=[...p.terms,one]; mod=p.mod; group=p.group; }
  $('notation').value=fmtNotation(terms,mod,group); applyNotation(); };
for(const [id,mode] of [['notadv','h'],['notdis','l']]){ const b=$(id); let prev='', last=0, lp=0, fired=false;
  b.onclick=()=>{ if(fired){ fired=false; return; } const now=Date.now(); if(now-last>450) prev=$('notation').value; last=now; advDis(mode,false); };
  b.ondblclick=()=>{ $('notation').value=prev; advDis(mode,true); };
  b.addEventListener('pointerdown',e=>{ fired=false; clearTimeout(lp); if(e.pointerType==='mouse') return; lp=setTimeout(()=>{ fired=true; advDis(mode,true); },480); }); for(const ev of ['pointerup','pointercancel','pointerleave']) b.addEventListener(ev,()=>clearTimeout(lp)); b.addEventListener('contextmenu',e=>e.preventDefault()); }
function formulaSync(){ shapeSelSync(); const {c,mod}=counts(); STEP_TYPES.forEach(t=>{ const e=document.querySelector(`#steppers [data-n="${t}"]`); if(e) e.textContent=c[t]; }); $('modv').textContent=mod; if(document.activeElement!==$('notation')) $('notation').value=curNotation(); $('noterr').textContent=''; }
$('notation').addEventListener('input',()=>{ if(playRoom()&&!parseNotation($('notation').value,true).error){ $('rollbox').value=$('notation').value.trim(); $('rollbox').classList.remove('bad'); } });
$('notapply').onclick=applyNotation; $('notclear').onclick=()=>{ $('notation').value='d20'; $('noterr').textContent=''; applyNotation(); };   // quick reset: one d20, no modifier
 $('notation').onkeydown=e=>{ if(e.key==='Enter') applyNotation(); e.stopPropagation(); };
for(const [id,s] of Object.entries(SUBSTRATES)){ const b=document.createElement('button'); b.textContent=s.label; b.dataset.id=id;
  b.onclick=()=>{ checkpoint(); setSubstrate(id); repaint(); applyLook(); }; $('subs').append(b); }
{ const o=(v,t)=>{ const e=document.createElement('option'); e.value=v; e.textContent=t; $('incl').append(e); }; o('none','None'); for(const [k,m] of Object.entries(MODELS)) o(k,m.label); o('custom','Custom model file…'); }
for(const [k,f] of Object.entries(STONES)){ const o=document.createElement('option'); o.value=k; o.textContent=f.label; $('stone').append(o); }
for(const [k,f] of Object.entries(FONTS)){ const o=document.createElement('option'); o.value=k; o.textContent=f.label; $('font').append(o); }
function syncSetDesigns(){
  { const inp=$('setname'); if(inp) inp.placeholder=currentDice().name; }   // the name a blank box would get   // design choice for new dice, and one chip per term of the set
  const sel=$('stepdesign'), ids=bag?bag.designs.map(d=>d.id):[]; if(stepDesign&&!ids.includes(stepDesign)) stepDesign=null;
  const sig=ids.join('|')+'#'+(bag?bag.designs.map(d=>d.name).join('|'):''); if(sel.dataset.sig!==sig){ sel.dataset.sig=sig; sel.replaceChildren(new Option('Active design',''),...(bag?bag.designs.map(d=>new Option(d.name,d.id)):[])); }
  sel.value=stepDesign||''; $('dicedesignrow').hidden=!bag||bag.designs.length<2;
  const p=parseNotation(state.notation), box=$('termchips'); box.replaceChildren();
  if(!p.error&&bag&&bag.designs.length>1) p.terms.forEach((t,i)=>{ const b=document.createElement('button'); b.type='button'; b.title='Remove these dice from the set';
    const e=t.design&&bag.designs.find(d=>d.id===t.design); { const x=document.createElement('span'); x.className='x'; x.textContent='×'; b.append(chipEl(t.sides,e?(bag.pending[e.id]||e.design):liveChipJ(),{flat:true}),`${t.count}d${t.sides===100?'%':t.sides}${e?' · '+e.name:''}`,x); }
    b.onclick=()=>{ const q=parseNotation(state.notation); if(q.terms.length<2) return; checkpoint(); q.terms.splice(i,1); state.notation=fmtNotation(q.terms,q.mod,q.group); state.shape='custom'; rebuildKeepMode(); }; box.append(b); }); }
let chipSig='', stepSig='';
const stepChipJ=()=>{ const e=stepDesign&&entryOf(stepDesign); return e?(bag.pending[e.id]||e.design):liveChipJ(); };   // the dice-use design (or the live one)
function refreshChips(){ const sig=state.colors.join()+state.substrate;
  if(sig!==chipSig){ chipSig=sig; const j=liveChipJ(); document.querySelectorAll('#shapes button[data-id] .chip').forEach(c=>{ const id=c.parentNode.dataset.id; c.style.backgroundImage=c.dataset.hex?hexUrl(j,c.dataset.hex):dieChip(j,id==='d12~rhombic'?'rd12':id,null,true); }); }
  const sj=stepChipJ(), ssig=(stepDesign||'')+'|'+(sj.colors||[]).join()+sj.substrate; if(ssig===stepSig) return; stepSig=ssig;
  document.querySelectorAll('#steppers .step').forEach((d,i)=>{ d.querySelector('.chip').style.backgroundImage=dieChip(sj,shapeOfSides(STEP_TYPES[i]),null,true); }); }
/* PD-202: a design's stored shape/notation are its suggested dice. The chip exists in the DOM only while it would show something (Design room, a saved design, no game dice on the mat). */
function suggestion(){ if(!bag||bag.active.draft||diceOwned()||!document.body.classList.contains('design')) return null; const e=activeEntry(), d=e&&e.design; if(!d||!SHAPES[d.shape]) return null;
  const custom=d.shape==='custom'; if(custom&&(typeof d.notation!=='string'||parseNotation(d.notation).error)) return null;
  if(d.shape===state.shape&&(!custom||d.notation===state.notation)) return null;
  return {shape:d.shape,notation:custom?d.notation:null,label:custom?d.notation:(/^d\d+$/.test(d.shape)?d.shape:SHAPES[d.shape].label)}; }
function syncSuggest(){ const g=suggestion(); let c=$('suggest');
  if(!g){ if(c) c.remove(); return; }
  if(!c){ c=document.createElement('button'); c.id='suggest'; c.type='button'; c.className='bagpill'; c.title='This design was saved with these dice. Tap to use them'; $('shapehead').after(c);
    c.onclick=()=>{ const t=suggestion(); if(!t) return; checkpoint(); state.shape=t.shape; if(t.notation) state.notation=t.notation; rebuildKeepMode(); syncUI(); }; }
  const txt='Suggested: '+g.label; if(c.textContent!==txt) c.textContent=txt; }
function syncUI(){
  syncSetDesigns(); refreshChips(); syncSuggest();
  shapeSelSync();
  document.querySelectorAll('#subs button').forEach(b=>b.classList.toggle('on',b.dataset.id===state.substrate));
  ['c1','c2','c3'].forEach((id,i)=>{ $(id).value=state.colors[i]; $(id).disabled = SUBSTRATES[state.substrate].mode===0 && i>0; });
  $('paint').value=state.paint; $('paintmode').value=state.paintMode; $('randsub').checked=state.randsub; $('rumble').checked=state.rumble; $('autoreroll').checked=!!state.autoReroll; $('natfx').checked=state.natFx!==false; $('storyline').checked=!!state.storyLine; dset($('snd'),state.sound?ICON_SND_ON:ICON_SND_OFF,state.sound?'Sound on':'Sound off'); $('snd').classList.toggle('off',!state.sound); $('snd').setAttribute('aria-pressed',state.sound); dset($('spinbtn'),state.spin>0?ICON_PAUSE:ICON_PLAY,state.spin>0?'Pause spin':'Resume spin'); $('spinbtn').title=$('spinbtn').ariaLabel=state.spin>0?'Pause spinning':'Spin'; $('snd').title=state.sound?'Sound on (tap to mute)':'Sound off (tap to turn on)'; $('expsize').value=state.expsize;
  for(const [id,k] of SLIDERS) $(id).value=k==='numSize'?numToPos(state[k]):state[k];
  syncGravityUI();
  { const {c,mod}=counts(); STEP_TYPES.forEach(t=>document.querySelector(`#steppers [data-n="${t}"]`).textContent=c[t]); $('modv').textContent=mod; if(document.activeElement!==$('notation')) $('notation').value=curNotation(); if(parseNotation(state.notation).error===undefined) $('noterr').textContent=''; }
  $('stonectl').hidden=state.substrate!=='marble'; $('stone').value=state.stone;
  $('incl').value=state.inclusion; $('inclctl').hidden=state.inclusion==='none'; $('epoxyctl').hidden=state.substrate!=='epoxy'; $('randshape').checked=state.randshape;
  reliefSync(); $('numpaint').checked=state.numPaint; $('nummark').value=state.numMark; $('numstraddle').checked=state.numStraddle; $('filigree').value=state.filigree; $('filifill').checked=state.filiFill; $('enamelsame').checked=state.enamelSame; $('enamel').value=state.enamel; $('enamel').disabled=state.enamelSame;
  $('d4style').value=state.d4Style; $('d6style').value=state.d6Style; $('font').value=state.font; $('numrotv').textContent=state.numRot+'°';
}
const NUM_MIN=.45, NUM_MAX=1.9;   // number size, as a fraction of the face inradius: tiny print is no use, jumbo print is cropped by the face edges on purpose
const numToPos=v=>Math.log(Math.max(NUM_MIN,Math.min(NUM_MAX,v))/NUM_MIN)/Math.log(NUM_MAX/NUM_MIN), numFromPos=p=>+(NUM_MIN*Math.pow(NUM_MAX/NUM_MIN,p)).toFixed(2);   // log scale: the useful .5-1.5 range keeps most of the slider
state.numSize=Math.max(NUM_MIN,Math.min(NUM_MAX,state.numSize));   // older saves allowed print down to .3
const SLIDERS=[['volume','volume'],['inclsize','inclSize'],['inclturn','inclTurn'],['inclheight','inclY'],['polish','polish'],['accent','stoneAccent'],['glitter','glitter'],['bubbles','bubbles'],['clarity','clarity'],['scale','scale'],['radius','radius'],['numsize','numSize'],['numrot','numRot'],['numdepth','numDepth'],['numsoft','numSoft'],['panel','panel'],['paneldepth','panelDepth'],['patina','patina'],['spin','spin'],['bounce','bounce'],['fricdice','fricDice'],['fricmat','fricMat']];
$('gravity').oninput=e=>{ let p=+e.target.value; const pd=gravToPos(GRAV_DEF); setGravity(Math.abs(p-pd)<.008?GRAV_DEF:gravFromPos(p)); };   // PD-169: snaps to today's feel near its mark
$('gravityreset').onclick=()=>{ if(Math.abs(state.gravity-GRAV_DEF)>1e-9) setGravity(GRAV_DEF); };
const REBUILD=new Set(['radius','numSize','numRot','numSoft','panel','panelDepth']);
for(const [id,k] of SLIDERS) $(id).oninput=e=>{ state[k]=k==='numSize'?numFromPos(+e.target.value):+e.target.value; if(REBUILD.has(k)) scheduleRebuild(); applyLook(); if(world&&(k==='bounce'||k==='fricDice'||k==='fricMat')) applyContacts(); };
$('numrotreset').onclick=()=>{ const r=$('numrot'); if(+r.value!==0){ checkpoint(); r.value=0; r.dispatchEvent(new Event('input')); } };   // PD-142.38.26
$('incl').onchange=e=>{ const v=e.target.value; if(v==='custom'&&!customTemplate){ $('incl').value=state.inclusion; $('modelfile').click(); return; }
  checkpoint(); state.inclusion=v; buildDice(true); };
$('loadmodel').onclick=()=>$('modelfile').click();
$('modelfile').onchange=async e=>{ const f=e.target.files[0]; e.target.value=''; if(!f) return;
  try{ customTemplate=normalizeModel(await loadModelFile(f)); checkpoint(); state.inclusion='custom'; buildDice(true); }catch(err){ alert('Could not load model: '+err.message); } };
$('stone').onchange=e=>{ checkpoint(); setStone(e.target.value); stoneColours(); repaint(); applyLook(); };   // choosing a stone brings its natural colours
$('colorrand').onclick=()=>{ checkpoint(); state.palettes.shared=freshPalette(state.substrate,mulberry32((rng()*1e9)|0)); state.colors=state.palettes.shared; repaint(); applyLook(); };   // new base colours by the active substrate's rules; nothing else changes
function stoneColours(){ state.palettes.shared=[...STONES[state.stone].pal(mulberry32((rng()*1e9)|0))]; state.colors=state.palettes.shared; }
$('stonepaint').onclick=()=>{ checkpoint(); stoneColours(); repaint(); applyLook(); };   // another draw from the same stone's palette rules   // the stone's own palette rules
const legalRelief=()=>{ if(!(state.panel>0)&&state.numRaised){ state.numRaised=false; return true; } return false; };   // PD-142.38.51: the ONE rule: Raised numbers need a face panel (panel > 0). Every path that writes numRaised or panel runs this (Randomize, applyLook, undo/redo, Keep, load)
function reliefSync(){ const on=state.panel>0, ns=$('numstyle'), pa=$('patina'); if(!on&&state.numRaised) state.numRaised=false;   /* PD-142.38.14: the selector and the die always match: Raised needs a panel, so with none the live state is Inset too */
  ns.options[1].disabled=!on; ns.value=(state.numRaised&&on)?'raised':'inset'; if(pa){ pa.disabled=!on; pa.title=on?'How worn the face panel looks':'Patina ages the face panel: raise Panel above 0 first'; } }   // PD-142.38.14/.15
const panelRelief=()=>setTimeout(()=>{ if(state.panel<=0&&state.numRaised){ checkpoint(); state.numRaised=false; applyLook(); } reliefSync(); },0);   // lowering the panel to 0 writes Inset into the live design (undoable), not just the selector
$('panel').addEventListener('input',panelRelief); $('panel').addEventListener('change',panelRelief);
$('numstyle').onchange=e=>{ checkpoint(); state.numRaised=e.target.value==='raised'; applyLook(); };
$('numpaint').onchange=e=>{ checkpoint(); state.numPaint=e.target.checked; applyLook(); };
$('numstraddle').onchange=e=>{ checkpoint(); state.numStraddle=e.target.checked; scheduleRebuild(); applyLook(); };   // numbers centred on the edges (barrel, gem and gum dice only)
$('nummark').onchange=e=>{ checkpoint(); state.numMark=e.target.value; scheduleRebuild(); applyLook(); };   // mark on 6, 9 and other numbers that read as another number upside down: it is drawn into the atlas, so the dice are rebuilt
$('filigree').onchange=e=>{ checkpoint(); state.filigree=e.target.value; scheduleRebuild(); applyLook(); };
$('filifill').onchange=e=>{ checkpoint(); state.filiFill=e.target.checked; applyLook(); };
$('enamelsame').onchange=e=>{ checkpoint(); state.enamelSame=e.target.checked; applyLook(); };
$('enamel').oninput=e=>{ state.enamel=e.target.value; applyLook(); };
$('d4style').onchange=e=>{ state.d4Style=e.target.value; checkpoint(); scheduleRebuild(); };
$('d6style').onchange=e=>{ state.d6Style=e.target.value; checkpoint(); scheduleRebuild(); };
$('font').onchange=async e=>{ state.font=e.target.value; await ensureFont(state.font); scheduleRebuild(); applyLook(); };
['c1','c2','c3'].forEach((id,i)=>$(id).oninput=e=>{state.colors[i]=e.target.value; repaint(); applyLook();});
$('paint').oninput=e=>{state.paint=e.target.value; state.paintMode='custom'; applyLook();};
$('paintmode').onchange=e=>{checkpoint(); state.paintMode=e.target.value; repaint(mulberry32((rng()*1e9)|0)); applyLook();};
/* shake to roll: needs a phone with motion sensors in a secure (https) page; iOS also asks permission on the tap */
let shakeOn=false, shakeLast=0;
function onShake(e){ const a=e.accelerationIncludingGravity; if(!a||a.x==null) return; const g=Math.hypot(a.x,a.y,a.z), now=performance.now();
  if(g>26&&now-shakeLast>1500&&true){ shakeLast=now; dockRoll(true); } }
async function setShake(on){
  if(on&&!shakeOn){ try{ if(typeof DeviceMotionEvent.requestPermission==='function'&&await DeviceMotionEvent.requestPermission()!=='granted') on=false; }catch{ on=false; } }
  if(on&&!shakeOn){ addEventListener('devicemotion',onShake); if(state.sound) audioInit(); } else if(!on&&shakeOn) removeEventListener('devicemotion',onShake);
  shakeOn=on; state.shake=on; $('shake').checked=on; save(); }
if('DeviceMotionEvent' in window&&matchMedia('(pointer:coarse)').matches){ $('shakerow').hidden=false; $('shake').onchange=e=>setShake(e.target.checked); if(state.shake&&typeof DeviceMotionEvent.requestPermission!=='function') setShake(true); else state.shake=false; }
$('rumble').onchange=e=>{ state.rumble=e.target.checked; save(); };
$('autoreroll').onchange=e=>{ state.autoReroll=e.target.checked; leanT=0; save(); };
$('natfx').onchange=e=>{ state.natFx=e.target.checked; save(); };
$('storyline').onchange=e=>{ state.storyLine=e.target.checked; save(); };
$('soundtest').onclick=()=>{ playBlip(); $('soundstat').textContent='…'; setTimeout(()=>{ $('soundstat').textContent=audioStatus(); },400); };   // plays a blip and shows what the browser says about audio
$('spinbtn').onclick=()=>{ if(state.spin>0){ spinLast=state.spin; state.spin=0; } else state.spin=spinLast||.3; save(); syncUI(); };   // pause remembers the speed it will resume at
$('snd').onclick=()=>{ state.sound=!state.sound; audioInit(); setVolume(); save(); syncUI(); if(state.sound) playBlip(true); };
for(const ev of ['pointerdown','touchend','click','keydown']) addEventListener(ev,()=>{ if(state.sound) audioInit(); },{capture:true,passive:true});   // iOS only lets audio start/resume inside a gesture, and 'interrupted' (app switch, call) needs one more: every tap re-wakes it
$('randsub').onchange=e=>{state.randsub=e.target.checked; save();};
$('randshape').onchange=e=>{state.randshape=e.target.checked; save();};
$('expsize').onchange=e=>{state.expsize=e.target.value; save();};
function exportImage(type){
  const size=+$('expsize').value, pr=renderer.getPixelRatio();
  if(size){renderer.setPixelRatio(1); renderer.setSize(size,size,false); camera.aspect=1; camera.clearViewOffset(); camera.updateProjectionMatrix();}
  renderer.render(scene,camera);
  const mime=type==='jpg'?'image/jpeg':'image/png';
  return new Promise(res=>cv.toBlob(b=>{ if(size){renderer.setPixelRatio(pr); resize();}
    if(!window.__noDownload){const a=document.createElement('a'); a.href=URL.createObjectURL(b);
      a.download=`pretty-${state.shape}-${state.substrate}-${state.seed}.${type}`; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);}
    res(b);},mime,.93));
}
$('exppng').onclick=()=>exportImage('png'); $('expjpg').onclick=()=>exportImage('jpg');
/* ---------- design file: versioned JSON (see docs/design/design-format.md) ---------- */
function designToJSON(){ return {format:'pretty-dice', version:1, name:($('dname').value||'').trim().slice(0,80), shape:state.shape, substrate:state.substrate, colors:[...state.colors],
  paint:state.paint, paint_mode:state.paintMode, pattern:{scale:state.scale, offset:[...state.off], seed:state.seed},
  finish:{polish:state.polish}, inclusion:{type:state.inclusion==='custom'?'none':state.inclusion,size:state.inclSize,turn_deg:state.inclTurn,height:state.inclY}, notation:state.notation, stone:{type:state.stone,accent:state.stoneAccent}, edge_radius:state.radius, resin:{glitter:state.glitter,bubbles:state.bubbles,clarity:state.clarity}, numbers:{font:state.font, size:state.numSize, rotation_deg:state.numRot, d4_style:state.d4Style, d6_style:state.d6Style, depth:state.numDepth, softness:state.numSoft, mark:state.numMark, straddle:state.numStraddle},
  ...(state.sizeMm?{print:{size_mm:state.sizeMm}}:{}),
  relief:{panel:state.panel, panel_depth:state.panelDepth, numbers:state.numRaised?'raised':'inset', paint_numbers:state.numPaint, patina:state.patina}, filigree:{style:state.filigree, filled:state.filiFill, enamel:state.enamelSame?null:state.enamel}}; }
/* A validated design file as a look: an object with the same keys as `state` (colours in .colors). Pure, so the dice of a mixed set can each use their own. */
function lookFromDesign(d){
  const L={};
  const hex=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c), num=(v,lo,hi,def)=>Number.isFinite(+v)?Math.min(hi,Math.max(lo,+v)):def;
  const cols=Array.isArray(d.colors)?d.colors.slice(0,3):[]; while(cols.length<3) cols.push('#000000');
  const n=d.numbers||{}, p=d.pattern||{};
  const st=d.stone||{}; L.stone=STONES[st.type]?st.type:'marble'; L.stoneAccent=num(st.accent,0,1,.5);
  L.shape=canonShape(d.shape); L.substrate=d.substrate; L.colors=cols.map(c=>hex(c)?c:'#808080');
  L.paint=hex(d.paint)?d.paint:'#ffffff'; L.paintMode='custom';
  L.scale=num(p.scale,.5,3.5,1.6); L.seed=num(p.seed,0,1e9,1);
  L.off=Array.isArray(p.offset)&&p.offset.length===3?p.offset.map(v=>num(v,-1e4,1e4,0)):[11,23,37];
  L.radius=num(d.edge_radius,0,.15,.04); L.polish=num((d.finish||{}).polish,0,1,.5);
  { const ic=d.inclusion||{}; L.inclusion=MODELS[ic.type]?ic.type:'none'; L.inclSize=num(ic.size,.15,.9,.55); L.inclTurn=num(ic.turn_deg,-180,180,0); L.inclY=num(ic.height,-.6,.6,0); } const rs=d.resin||{}; L.glitter=num(rs.glitter,0,1,.5); L.bubbles=num(rs.bubbles,0,1,.3); L.clarity=num(rs.clarity,.2,1,.6);
  L.font=FONTS[n.font]?n.font:'cinzel'; L.numSize=num(n.size,NUM_MIN,NUM_MAX,.65); L.numRot=num(n.rotation_deg,-180,180,0); L.d4Style=n.d4_style==='center'?'center':'tips'; L.d6Style=n.d6_style==='pips'?'pips':'numbers';
  L.numStraddle=n.straddle!==false; L.numMark=['dot','underline','none'].includes(n.mark)?n.mark:n.underline===true?'underline':n.underline===false?'none':'underline';   /* old designs: the boolean underline of the first numeral pass, or nothing = the dot */ L.numDepth=num(n.depth,0,6,2.2); L.sizeMm=(d.print&&Number.isFinite(+d.print.size_mm)&&+d.print.size_mm>=5)?Math.min(200,+d.print.size_mm):null;   /* print size (mm); designs without it export at the shape's default size */ L.numSoft=num(n.softness,.5,10,3);
  { const rl=d.relief||{}, fg=d.filigree||{}; L.panel=num(rl.panel,0,.3,0); L.panelDepth=num(rl.panel_depth,0,1,.5); L.numRaised=rl.numbers==='raised'&&L.panel>0;   /* PD-142.38.14: raised numbers need a face panel; older saves with Raised and no panel load as Inset */ L.numPaint=rl.paint_numbers!==false; L.patina=num(rl.patina,0,1,0);
    L.filigree=['scroll','beads','deco'].includes(fg.style)?fg.style:'none'; L.filiFill=fg.filled!==false; L.enamelSame=!hex(fg.enamel); L.enamel=hex(fg.enamel)?fg.enamel:'#c9a24a'; }
  return L;
}
function loadDesign(d){ applyDesign(d); return ensureFont(state.font).then(()=>buildDice()); }
function applyDesign(d){   // the state change of a design load, without the dice rebuild (a caller that rebuilds the dice itself, PD-190)
  checkpoint();
  if(!d||d.format!=='pretty-dice') throw new Error('Not a pretty-dice design file');
  if(d.version!==1) throw new Error('Unsupported design version '+d.version);
  if(!SHAPES[d.shape]) throw new Error('Unknown shape: '+d.shape);
  if(!SUBSTRATES[d.substrate]) throw new Error('Unknown substrate: '+d.substrate);
  $('dname').value=typeof d.name==='string'?d.name.slice(0,80):'';
  const L=lookFromDesign(d), {colors,shape:_suggested,...rest}=L; Object.assign(state,rest);   /* PD-202: a design is a look: its shape/notation are only a suggestion (the Suggested chip), the live dice stay */  state.palettes[palKey()]=colors; state.colors=state.palettes[palKey()];
}
const exportCtx={dice:()=>dice, sizeMm:i=>{ const d=dice[i]; return (d&&d.look?d.look.sizeMm:state.sizeMm)||null; }, setSizeMm:(i,v)=>{ const d=dice[i]; if(d&&d.look) d.look.sizeMm=v; else state.sizeMm=v; }};
let exportRefresh=()=>{};
{ const h=$('exp3dhost'); if(h){ const ep=mountExportPanel(h,exportCtx); exportRefresh=ep.refresh; } }   // the export panel (src/export-ui.js): the wasm engine loads on its first Export only
$('savejson').onclick=()=>{ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(designToJSON(),null,2)],{type:'application/json'}));
  a.download=`${(designToJSON().name||`pretty-dice-${state.shape}-${state.substrate}`).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'pretty-dice'}.json`; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000); };
/* ---------- dice bag: many designs in one file (see docs/design/dice-bag-design.md, phase 1) ---------- */
/* ---- live design vs saved design (phase 2) ----
   The live state (sliders, stage) is always "the active design plus any pending edits". The saved design only changes on Save.
   Pending edits of the active design are recomputed from the live state whenever the bag is saved, so they survive reloads and design switches.
   shape and notation travel with the look but do not count as edits (shape is only the preview shape). */
const entryOf=id=>bag&&bag.designs.find(d=>d.id===id);
const activeEntry=()=>entryOf(bag.active.design);
function liveJSON(){ if(bag.active.draft==='game'&&bag.hold&&bag.hold.draft) return {...designToJSON(),name:bag.hold.draft.name};   // PD-190: the game draft is live: its own look and the game's dice (it is never stored as a design)
  const dj=designToJSON(), e=activeEntry(); if(!bag.active.draft&&e) dj.name=dj.name||e.name; if(bag.hold&&bag.hold.mine){ dj.shape=bag.hold.mine.shape; dj.notation=bag.hold.mine.notation; } return dj; }   // PD-206: while a game's dice are on the mat, what the bag stores (pending edits, the draft) carries the player's own dice, never the game's
function isLiveModified(){ const e=activeEntry(); return !bag.active.draft&&canonD(liveJSON())!==canonD({...e.design,name:e.name}); }
const isModified=id=>bag.active.draft||bag.active.design!==id?!!bag.pending[id]:isLiveModified();
let bagLoading=0;   // while a design is being loaded into the live state, the half-loaded state must not be saved back as edits
function syncLive(){ if(!bag||bagLoading) return;
  if(bag.active.draft==='game'&&bag.hold&&bag.hold.draft){ bag.hold.draft.design=liveJSON(); return; }   // PD-190: edits made while the game look is live go to the game draft, never to a design
  if(bag.active.draft){ bag.draft=liveJSON(); return; }
  const e=activeEntry(); if(!e) return;
  if(isLiveModified()) bag.pending[e.id]=liveJSON();
  else delete bag.pending[e.id]; }   /* PD-202 I3: the stored shape/notation (the suggestion) change only on an explicit save */   // a running game's dice are the game's, not the design's preview shape (PD-187)   // PD-142.38.37: the roll set on the mat (Custom / Standard 7 and its formula) is a draft outside the bag: it is never written into the saved design, so editing it cannot make the bag look modified
function bagToJSON(){ syncLive(); bag.log=bag.log.slice(-LOG_MAX); const b=structuredClone(bag); if(b.hold&&!((b.hold.phase==='game'||b.hold.paused)&&b.hold.draft)) delete b.hold; else if(b.hold&&b.hold.paused) b.hold.phase='game'; if(b.active.draft==='game'&&bag.hold&&bag.hold.prev) b.active.prev=true; else delete b.active.prev; return b; }   // PD-190: only a running game's hold (with its draft) survives a reload; a lobby hold is dropped (the settings store already carries the player's own dice, save())
function syncInitBadge(){ const t=document.querySelector('#paneltabs [data-pane="log"]'); if(!t||!bag) return; const n=bag.init&&bag.init.rows.length; if(n) t.dataset.init=`${n}`; else delete t.dataset.init; }   // findability: the Log tab shows a mark while an initiative order exists
function saveBag(){ if(!bag||bagLoading) return; syncInitBadge(); try{ localStorage.setItem(BAG_STORE,JSON.stringify(bagToJSON())); }catch{} }
/* Boot: restore the stored bag, or turn today's saved state into a bag of one (the first run with the bag). */
function initBag(){
  let wasGame=false;
  try{ const raw=localStorage.getItem(BAG_STORE); if(raw){ const j=JSON.parse(raw); wasGame=!!(j&&j.active&&j.active.draft==='game'); bag=parseBag(j).bag; } }catch{ bag=null; }
  const wasPrev=!!(bag&&bag.active.prev); if(bag) delete bag.active.prev;   // the look under the game look was the random draft
  if(bag&&bag.hold){ let sg=null; try{ sg=JSON.parse(localStorage.getItem('prettydice.games.game')||'null'); }catch{}   // PD-190 R2: a paused game keeps its hold (and its draft); anything else is dropped
    if(bag.hold.phase==='game'&&bag.hold.draft&&sg&&sg.id===bag.hold.game){ bag.hold.paused=true; bag.hold.wake=wasGame||!!bag.hold.wake; bag.hold.prev=wasPrev; bag.hold.phase='lobby'; bag.hold.key=''; } else bag.hold=null; }
  /* PD-190: a paused game's hold comes back as a lobby hold: opening Games shows the game's dice and adopts the draft; the game itself waits for Resume */
  if(bag&&bag.active.draft==='game') bag.active.draft=false;
  if(bag&&wasGame&&wasPrev&&bag.draft){ bag.active.draft=true; loadLookNow(bag.draft,bag.draft.name||''); buildDice(); save(); }
  else if(bag&&wasGame){ const e=activeEntry(); if(e){ const pe=bag.pending[e.id]; loadLookNow(pe||e.design,pe?null:e.name); buildDice(); normalizeActive(); save(); } }   // the settings store held the game look: put the player's own design back (the draft waits in the hold; Resume brings it back)
  if(!bag){ const dj=designToJSON(), name=dj.name||'Design 1'; bag=emptyBag(); bag.designs.push({id:slug(name,'design-1'), name, preview_shape:dj.shape, design:{...dj,name}}); bag.active.design=bag.designs[0].id; }
  saveBag();
}
/* Put a design into the live state and start a fresh undo history (undo does not cross designs). */
async function loadSlot(json,name){ bagLoading++; try{ await loadDesign(name!=null?{...json,name}:json); }finally{ bagLoading--; } history=[snapshot()]; hIdx=0; syncHistoryUI(); }
/* An unmodified design is stored in the normal form the app writes (clamped numbers, defaults filled in), so imported files do not read as Modified. */
function normalizeActive(){ const e=activeEntry(); if(e&&!bag.active.draft&&!bag.pending[e.id]){ const dj=designToJSON(); dj.shape=e.design.shape; dj.notation=e.design.notation; e.design={...dj,name:e.name}; } }   // PD-202: the suggestion is never rewritten from the live dice   // a running game's dice are the game's, not the design's (PD-187)
let actBusy=false, actNext=null;
/* PD-154/158: a running game fixes the dice SET (shape and count); the look may change. gameDiceFixed(fits) is true (and says why) when the pick does not fit the game's dice. */
const gameRun=()=>!!game&&!game.setup;
function diceOwned(){ return gameRun()||!!(bag&&bag.hold); }   // PD-206: a game's dice are on the mat (running, or shown in the lobby): the player's own are in bag.hold.mine
function gameDiceFixed(fits){ if(!gameRun()||fits) return false; gameMsg='The game fixes the dice: only a design or set with the same dice fits (end the game to pick another)'; renderGame(); return true; }
function sameDiceAsGame(notation){ const dd=game.info.dice, p=parseNotation(notation||'',true); return !p.error&&!p.mod&&!(p.group>1)&&p.terms.length>0&&p.terms.every(t=>t.sides===dd.sides&&!t.keep&&!t.reroll)&&p.terms.reduce((a,t)=>a+t.count,0)===dd.count; }
// PD-154: loading a design or set replaces the shape and count, so a running game refuses it (the long-press swap on one die stays: it is look-only)
async function activate(target,{skipSync=false}={}){   // target: a design id, or 'draft'. Latest request wins while one is loading.
  if(!bag) return; await idleThumbs(); if(actBusy){ actNext=target; return; } actBusy=true;
  const gr=gameRun(), stayPlay=!gr&&rolling&&!designRoom, poses=gr?bodies.map(b=>({p:b.position.clone(),q:b.quaternion.clone()})):null, res=$('result'), html=res.innerHTML, wasOn=res.classList.contains('on'), wasPlaced=placed, inDesign=designRoom&&gameRun(); if(stayPlay) holdRoom=true;   // PD-197: in Play (idle or in a game) a pick changes only the look; the Design room loads the whole design
  try{ if(!skipSync) syncLive();
    if(target==='gdraft'){ const gd=bag.hold&&bag.hold.draft; if(!gd) return; goLive(bag.hold); await loadSlot(gd.design,gd.name); }   // PD-190: the game draft goes live again with its edits
    else if(target==='draft'){ if(!bag.draft) return; bag.active.draft=true; await loadSlot(bag.draft,''); }
    else{ const e=entryOf(target); if(!e) return; bag.active.draft=false; bag.active.design=e.id; { const pe=bag.pending[e.id], td=bag.hold?tweakFollow(bag.hold,e,pe||e.design):null; if(td){ goLive(bag.hold); await loadSlot(td.design,td.name); } else await loadSlot(pe||e.design,pe?null:e.name); } normalizeActive(); }
    if(gr&&game&&!game.setup){ pendingLay={n:dice.length,poses}; startRoll(false,true); res.innerHTML=html; res.classList.toggle('on',wasOn); placed=wasPlaced; if(inDesign){ designRoom=true; exitRoll(true); } gameSync(); renderGame(); }   // PD-180: a swap made in the Design room stays there (the dice were rebuilt to lie as they did; Play shows them)
    save();
  }finally{ actBusy=false; holdRoom=false; }   // PD-197: picking a design from the Bag keeps the room it was opened from (the rebuild used to drop an idle Play room into Design)
  if(stayPlay&&!rolling) startRoll(false,true);   // placed unrolled, as goPlay does
  if(actNext!=null){ const n=actNext; actNext=null; await activate(n); }
}
/* Randomize works on a draft, never on a saved design: the first Randomize moves the live look into the single draft slot. */
function enterDraft(){ if(!bag||bag.active.draft===true) return; syncLive();   /* PD-190: with the game draft live syncLive writes the game draft, never a design; it stays listed */ bag.active.draft=true; bag.draft=null; $('dname').value=''; }
function newDesignName(base='Design'){ const used=new Set(bag.designs.map(d=>d.name)); let n=bag.designs.length+1; while(used.has(`${base} ${n}`)) n++; return `${base} ${n}`; }
function addEntry(json,name,afterId){ name=uniqueName(bag.designs.map(d=>d.name),name); const e={id:uniqueId(slug(name,'design'),new Set(bag.designs.map(d=>d.id))), name, preview_shape:json.shape, design:{...json,name}};
  const at=afterId?bag.designs.findIndex(d=>d.id===afterId)+1:bag.designs.length; bag.designs.splice(at,0,e); return e; }
const bagOps={
  async save(id){ if(id&&this.isOther(id)){ const e=entryOf(id), p=bag.pending[id]; if(!p) return; e.name=uniqueName(bag.designs.filter(x=>x!==e).map(d=>d.name),p.name||e.name); e.design={...p,name:e.name}; e.preview_shape=p.shape; delete bag.pending[id]; save(); return; }
    if(bag.active.draft) return this.keep(); const e=activeEntry(), j=liveJSON(); if(rollSetId||diceOwned()){ j.shape=e.design.shape; j.notation=e.design.notation; }   /* I3: set or game dice on the mat are not this design's suggestion */ e.name=uniqueName(bag.designs.filter(x=>x!==e).map(d=>d.name),j.name||e.name); e.design={...j,name:e.name}; e.preview_shape=j.shape; delete bag.pending[e.id]; $('dname').value=e.name; save(); },
  isOther(id){ return bag.active.draft||bag.active.design!==id; },
  async saveCopy(id){ if(id&&this.isOther(id)){ const e=entryOf(id), p=bag.pending[id]; if(!p) return; delete bag.pending[id]; addEntry(p,`${e.name} copy`,id); save(); return; }
    if(bag.active.draft) return this.keep(); const e=activeEntry(), j=liveJSON(); delete bag.pending[e.id];
    const c=addEntry(j,`${e.name} copy`,e.id); bag.active.design=c.id; $('dname').value=c.name; save(); },
  async revert(id){ if(id&&this.isOther(id)){ delete bag.pending[id]; save(); return; }
    if(bag.active.draft) return this.discard(); const e=activeEntry(); delete bag.pending[e.id]; await loadSlot(e.design,e.name); normalizeActive(); save(); },
  async keep(which){ if(which!=='random'&&bag.active.draft==='game') return this.keepGame(); if(!bag.active.draft) return; const j=liveJSON(), name=(j.name||'').trim()||newDesignName(), e=addEntry(j,name);
    bag.active.draft=false; bag.active.design=e.id; bag.draft=null; $('dname').value=e.name; save(); },
  async discard(which){ if(which!=='random'&&bag.active.draft==='game') return this.discardGame(); bag.draft=null; if(bag.active.draft===true){ bag.active.draft=false; const e=activeEntry(), pe=bag.pending[e.id]; await loadSlot(pe||e.design,pe?null:e.name); normalizeActive(); } save(); },
  /* PD-190: Save as design on the game draft (live or listed): a design with the draft's look (its suggested dice are the game's) AND a set with the game's dice that names it (owner D3/Q2). The draft is gone, the new design is the pick. */
  async keepGame(){ const h=bag.hold, d=h&&h.draft; if(!d) return; syncLive(); const wasLive=bag.active.draft==='game', info=GAMES.listGames().find(g=>g.id===h.game);
    const e=addEntry(wasLive?liveJSON():d.design,d.name);
    const go=game&&game.id==='story'?game.state.options:null, gs=h.game==='story'?(go?{count:go.dice,sides:go.sides,packs:go.packs,seed:go.seed,dice:'different',order:'shuffled'}:h.story):null, dd=(info&&info.dice)||{count:5,sides:6};
    const term=gs?draftTerm({...gs,design:e.id}):{count:dd.count,sides:dd.sides,design:e.id};   /* PD-214: the set names the design on its dice, there is no set-level design */
    setOps.create({name:`${info?info.name:h.game} dice`,terms:[term],mod:0});
    if(d.kind!=='tweak') h.draftOff=true;   // PD-188: a saved tweak look (B+pips is now a design with pips) still follows later picks; only Discard turns it off for the round
    if(wasLive){ h.draft=null; bag.active.draft=false; bag.active.design=e.id; $('dname').value=e.name; save(); }   // the live look already is the new design
    else { await activate(e.id,{skipSync:true}); h.draft=null; save(); } },   // activate keeps the room and a running game's dice where they lie
  async discardGame(){ const h=bag.hold; if(!h||!h.draft) return; const wasLive=bag.active.draft==='game'; h.draftOff=true; if(wasLive){ if(h.prev&&bag.draft) await activate('draft'); else await activate(bag.active.design); } h.draft=null; save(); },   // Discard = use my design (for the rest of this round)
  async duplicate(id){ syncLive(); const e=entryOf(id); if(!e) return; const c=addEntry(structuredClone(bag.pending[id]||e.design),`${e.name} copy`,id); await activate(c.id); return c.id; },
  rename(id,name){ name=String(name||'').trim().slice(0,80); if(!name) return; name=uniqueName(bag.designs.filter(d=>d.id!==id).map(d=>d.name),name);   // a rename is an outstanding edit like any other: it shows Modified until saved
    if(id==='gdraft'){ const gd=bag.hold&&bag.hold.draft; if(gd){ gd.name=name; if(bag.active.draft==='game') $('dname').value=name; } save(); return; }
    if(id==='draft'){ if(bag.active.draft===true) $('dname').value=name; else if(bag.draft) bag.draft.name=name; save(); return; }
    const e=entryOf(id); if(!e) return;
    if(!bag.active.draft&&bag.active.design===id){ $('dname').value=name; save(); return; }
    const p=bag.pending[id]?bag.pending[id]:structuredClone(e.design); p.name=name;
    if(canonD(p)===canonD({...e.design,name:e.name})) delete bag.pending[id]; else bag.pending[id]=p; save(); },
  async remove(id){ const e=entryOf(id); if(!e||bag.designs.length<2) return false; syncLive(); const k=bag.designs.indexOf(e), wasActive=!bag.active.draft&&bag.active.design===id;
    bag.designs.splice(k,1); delete bag.pending[id]; bag.jail=bag.jail.filter(j=>j.design!==id);
    bag.sets.forEach(st=>{ st.terms.forEach(t=>{ if(t.design===id) delete t.design; }); });
    if(bag.active.design===id) bag.active.design=bag.designs[Math.min(k,bag.designs.length-1)].id;
    if(bag.hold&&bag.hold.draft&&bag.hold.draft.base===id) bag.hold.draft.base=bag.active.draft?null:bag.active.design;
    if(wasActive) await activate(bag.active.design,{skipSync:true}); else save(); return true; },
  move(id,to){ const k=bag.designs.findIndex(d=>d.id===id); if(k<0) return; to=Math.max(0,Math.min(bag.designs.length-1,to)); const [e]=bag.designs.splice(k,1); bag.designs.splice(to,0,e); save(); },
  async addLoaded(obj){ if(!obj||obj.format!=='pretty-dice') throw new Error(obj&&obj.format==='pretty-dice-bag'?'That is a bag file: use Add to the bag > From a file':'Not a pretty-dice design file');
    const {bag:inc}=parseBag(obj); syncLive(); const d=inc.designs[0].design, e=addEntry(d,d.name||newDesignName()); await activate(e.id,{skipSync:true}); return e.id; },
  async addBlank(){ syncLive(); const gk=diceOwned()?{shape:state.shape,notation:state.notation}:null, keepShape=state.shape, keepNot=state.notation; bagLoading++; try{ const d=Object.fromEntries(DESIGN_KEYS.map(k=>[k,structuredClone(DEFAULTS[k])])); Object.assign(state,d); state.shape=keepShape; state.notation=keepNot;   /* PD-202: New keeps the dice */ state.substrate='solid'; setSubstrate('solid'); state.palettes.shared=['#efe9dc','#efe9dc','#efe9dc']; state.colors=state.palettes.shared; state.seed=(rng()*1e9)|0; repaint(); applyLook();   // a plain off-white plastic die: a neutral starting point (Randomize is the way to get a surprise)
    await ensureFont(state.font); buildDice(); }finally{ bagLoading--; } const name=newDesignName(), e=addEntry({...designToJSON(),...(gk?{shape:DEFAULTS.shape,notation:DEFAULTS.notation}:{}),name},name); bag.active.draft=false; bag.active.design=e.id; $('dname').value=name; history=[snapshot()]; hIdx=0; syncHistoryUI(); save(); return e.id; },
};
/* The background picture pass borrows the live state for a moment, so anything that changes the live design waits for it to finish. */
let thumbBusy=false;
const idleThumbs=async()=>{};   // design pictures are drawn offscreen now (PD-123): nothing borrows the live design any more
for(const k of ['save','saveCopy','revert','keep','discard','duplicate','remove','addBlank','addLoaded']){ const f=bagOps[k]; bagOps[k]=async function(...a){ await idleThumbs(); return f.apply(bagOps,a); }; }
/* Add a parsed bag to this one (ids that clash get -2, -3 ...), or replace this one. Returns {added, dropped}. */
async function importBag(obj,{replace=false}={}){
  const {bag:inc,dropped}=parseBag(obj); await idleThumbs();
  if(replace){ lobbyOff(); bag=inc; const e=activeEntry(), pe=bag.pending[e.id]; await loadSlot(bag.active.draft?bag.draft:(pe||e.design),bag.active.draft?'':(pe?null:e.name)); normalizeActive(); save(); return {added:inc.designs.length,dropped}; }
  syncLive();
  const taken=new Set(bag.designs.map(d=>d.id)), map=new Map();
  for(const d of inc.designs){ const id=uniqueId(d.id,taken); taken.add(id); map.set(d.id,id); bag.designs.push({...d,id}); }
  for(const [k,v] of Object.entries(inc.pending)) bag.pending[map.get(k)]=v;
  if(inc.draft&&!bag.draft) bag.draft=inc.draft;
  const setIds=new Set(bag.sets.map(x=>x.id));
  for(const st of inc.sets){ const id=uniqueId(st.id,setIds); setIds.add(id); bag.sets.push({...st,id,terms:st.terms.map(t=>t.design?{...t,design:map.get(t.design)}:t)}); }
  const chIds=new Set(bag.characters.map(x=>x.id));
  for(const c of inc.characters){ if(!chIds.has(c.id)){ bag.characters.push(c); chIds.add(c.id); } }
  bag.sets.forEach(st=>{ if(st.character&&!chIds.has(st.character)){ delete st.character; dropped.push(`set ${st.name||st.id}: its character is missing`); } });
  for(const j of inc.jail) bag.jail.push({...j,design:map.get(j.design)});
  bag.log=[...bag.log,...inc.log].slice(-LOG_MAX);
  save(); return {added:inc.designs.length,dropped};
}
const bagFileName=()=>`${slug(bag.name,'pretty-dice-bag')}.bag.json`;
/* Is the bag changed since it was last saved to a file (or loaded from one)? Compared by content, so it survives reloads and undoing a change clears it. */
const BAG_SAVED='prettydice.bagsaved.v1';
/* What a bag FILE holds: every design in its current state (outstanding edits folded in) and no pending section, so a loaded file comes in clean. The live session keeps its pending edits, so Revert still works after saving. */
function bagFileJSON(){ const b=bagToJSON(); b.characters=b.characters.filter(c=>!c.temporary); if(b.active.character&&!b.characters.some(c=>c.id===b.active.character)) delete b.active.character;   /* PD-451: temporary characters are not the bag's */ b.log=publicLog(b.log); delete b.hold; delete b.active.prev; if(b.active.draft==='game') b.active.draft=false;   // PD-206: the game hold is local state, never in a bag file
 
  for(const e of b.designs){ const p=b.pending[e.id]; if(p){ e.name=p.name||e.name; e.design={...p,name:e.name}; e.preview_shape=p.shape; } }
  b.pending={}; return b; }
function bagSig(){ const {designs,sets,characters,jail,draft,name}=bagFileJSON(); return JSON.stringify({designs,sets:sets.map(({last,...r})=>r),characters,jail,draft:draft&&(({shape,notation,...r})=>r)(draft),name}); }   // the draft's shape and roll formula are the mat's, not the bag's
function markBagSaved(){ try{ localStorage.setItem(BAG_SAVED,bagSig()); }catch{} }
function bagDirty(){ if(!bag) return false; try{ const v=localStorage.getItem(BAG_SAVED); if(v===null){ markBagSaved(); return false; } return v!==bagSig(); }catch{ return false; } }
/* PD-142.38.52: every path that writes the bag out (Save bag, the sheet's Save, Copy JSON, the "save first?" prompt) first commits every modified design with bagOps.save, the same as each design's own Save, so renames and slider edits are saved and no Modified dot is left behind */
async function commitDesigns(){ if(!bag) return; syncLive(); for(const id of Object.keys(bag.pending)){ if(!entryOf(id)) continue; await bagOps.save(id); } }
async function saveBagFile(){ await commitDesigns(); const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(bagFileJSON(),null,2)],{type:'application/json'})); a.download=bagFileName(); a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000); markBagSaved(); lastSig=''; renderBag(); }
async function copyBagJSON(){ await commitDesigns(); const txt=JSON.stringify(bagFileJSON(),null,2); let ok=false;
  try{ await navigator.clipboard.writeText(txt); ok=true; }catch{ try{ const t=document.createElement('textarea'); t.value=txt; t.style.cssText='position:fixed;opacity:0;top:0'; document.body.append(t); t.select(); ok=document.execCommand('copy'); t.remove(); }catch{} }
  return ok; }
$('sheetcopy').onclick=async()=>{ const b=$('sheetcopy'), ok=await copyBagJSON(); b.classList.toggle('ok',ok); setTimeout(()=>b.classList.remove('ok'),1500); };
{ const inp=$('setname'), btn=$('setsavebtn'); inp.onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter') btn.click(); };
  btn.onclick=()=>{ if(!bag) return; setOps.saveCurrent(inp.value); inp.value=''; btn.textContent='Saved to Sets'; clearTimeout(btn._t); btn._t=setTimeout(()=>{ btn.textContent='Save as set'; },3000); if(!$('bagsheet').hidden) renderSheet(); }; }   // always a new set (a copy); editing a set happens in the Sets list
$('bagsave').onclick=saveBagFile; $('sheetsave').onclick=saveBagFile;
let bagReplace=false;
const pickBag=replace=>{ bagReplace=replace; $('bagfile').click(); };
$('sheetload').onclick=()=>{ if(!bagDirty()) return pickBag(true); $('bagask').hidden=false; $('baskSave').focus(); };   // Load bag replaces this bag, so unsaved changes are offered a save first
$('baskSave').onclick=async()=>{ $('bagask').hidden=true; await saveBagFile(); pickBag(true); };
$('baskDiscard').onclick=()=>{ $('bagask').hidden=true; pickBag(true); };
$('baskCancel').onclick=()=>{ $('bagask').hidden=true; };
$('bagfile').onchange=async e=>{ const inp=e.target, f=inp.files[0]; if(!f) return;
  try{ const txt=await readText(f); inp.value=''; const r=await importBag(JSON.parse(txt.replace(/^﻿/,'')),{replace:bagReplace}); if(bagReplace){ markBagSaved(); lastSig=''; renderBag(); } if(r.dropped.length) alert(`Loaded ${r.added} design(s). Left out:\n- `+r.dropped.join('\n- ')); }
  catch(err){ inp.value=''; alert('Could not load bag: '+err.message); } };
/* ---------- dice bag browser (phase 2): shelf, All-designs sheet, menus, thumbnails ---------- */
const THUMBS_KEY='prettydice.thumbs.v2', thumbsOn=!(navigator.webdriver&&!new URLSearchParams(location.search).get('thumbs'));
let thumbs={}; try{ thumbs=JSON.parse(localStorage.getItem(THUMBS_KEY)||'{}')||{}; }catch{}
function pruneThumbs(){ const keep=new Set([...bag.designs.map(e=>thumbKey(bag.pending[e.id]||e.design)),...(bag.draft?[thumbKey(bag.draft)]:[]),...(bag.hold&&bag.hold.draft?[thumbKey(bag.hold.draft.design)]:[])]);
  if(bag.active.draft!==true&&activeEntry()) keep.add(thumbKey(liveJSON())); for(const k of Object.keys(thumbs)) if(!keep.has(k)) delete thumbs[k]; }
function persistThumbs(){ pruneThumbs(); try{ localStorage.setItem(THUMBS_KEY,JSON.stringify(thumbs)); }catch{} }
let thumbTimer=null, touchedAt=0;
for(const t of ['pointerdown','keydown','input']) addEventListener(t,()=>{ touchedAt=performance.now(); },true);   // a person editing beats the background pass
function scheduleThumb(ms=900){ if(!thumbsOn||!bag||thumbTimer) return; thumbTimer=setTimeout(()=>{ thumbTimer=null; updateThumbs(); },ms); }   // not debounced: save() can fire all the time, so wait at most 900 ms
/* ---------- design pictures, drawn offscreen (PD-123) ----------
   One d20 in the design's look, in its own scene with its own camera and light, drawn into a render target: nothing on the stage is touched, so it can run whenever the page is idle,
   whatever the stage camera, a roll or the showcase spin are doing. three.js tone-maps and sRGB-encodes only what goes to the screen (or an XR target), so the target is marked as one
   (isXRRenderTarget, the flag three.js uses itself; three.js is pinned to 0.160). The die is drawn on a transparent clear at twice the size, then shrunk onto the stage's backdrop picture. */
const PIC_PX=144, PIC_RS=+new URLSearchParams(location.search).get("rs")||288; let picKit=null;
/* The view, lights and room turn were chosen by the owner in the thumbnail lab (2026-11-12, PD-131): a three-quarter view, a soft front key, a grazing sheen light from the right and a warm back light, so clear epoxy glows from inside, metal keeps its contrast and the number on the facing side stays readable. */
const PIC_Q=new THREE.Quaternion(-0.0641,0.8203,-0.2691,0.5005).normalize();   // the pre-PD-123 look (the stage pose and lights, a little closer) with the die turned by an icosahedral symmetry so the 20 faces the camera upright, leaning 8 degrees left like the old stage pictures
const picEnv=(rx=0,ry=0,rz=0)=>{ const room=new RoomEnvironment(), pg=new THREE.PMREMGenerator(renderer); room.rotation.set(rx,ry,rz); room.updateMatrixWorld(true); const t=pg.fromScene(room,0.04).texture; pg.dispose(); return t; };   // the studio room, turned, so its bright ceiling does not mirror in the top faces
function picGear(){ if(picKit) return picKit; const sc=new THREE.Scene(); sc.environment=picEnv(0,0,0);   // the same studio room as the stage, turned round so its bright ceiling lights are behind the die
  const l=new THREE.DirectionalLight(0xffffff,1.6); l.position.set(3,6,4); sc.add(l);   // a soft key from the front
    const cam=new THREE.PerspectiveCamera(29.7,1,.3,60); cam.position.set(0,0,5.4);   // the stage's own distance (so the lights read the same), zoomed in about 8% by the field of view for a slightly bigger die
  const rt=new THREE.WebGLRenderTarget(PIC_RS,PIC_RS,{samples:0}); rt.isXRRenderTarget=true; rt.texture.colorSpace=THREE.SRGBColorSpace;
  const big=document.createElement('canvas'); big.width=big.height=PIC_RS;
  return picKit={sc,cam,rt,buf:new Uint8Array(PIC_RS*PIC_RS*4),buf2:new Uint8Array(PIC_RS*PIC_RS*4),big,mask:new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false})}; }
/* one d20 in a design's look, ready to put in a scene: used by the offscreen pictures and by the thumbnail lab */
async function picDie(j){
  const L=lookFromDesign(j); await ensureFont(L.font);
  const spec=SHAPES.d20, verts=spec.verts(), R=Math.max(...verts.map(v=>v.length())); verts.forEach(v=>v.multiplyScalar(1/R));
  const faces=hull(verts), labs=assignLabels(faces,spec.labels), atlas=makeAtlas(faces.length,labs,L.font,L.numSoft,false,L.filigree!=='none'?{big:true,numSize:L.numSize,mark:L.numMark}:{mark:L.numMark}),
    geo=buildGeometry(faces,atlas,spec.smooth&&spec.sides<3?0:L.radius,L.numSize,L.numRot,{panel:L.panel,panelDepth:L.panelDepth,filigree:L.filigree,soft:L.numSoft}), uni=makeUniforms(), mat=makeMaterial(atlas,uni);
  paintLook(L,uni,[mat]);
  const mesh=new THREE.Mesh(geo,mat);
  if(L.substrate==='epoxy'){ const inc=makeInclusion(L); if(inc){ mesh.add(inc); const inr=Math.min(...faces.map(f=>f.d)); inc.scale.setScalar(inr*L.inclSize); inc.position.set(0,L.inclY*inr,0); inc.rotation.set(0,THREE.MathUtils.degToRad(L.inclTurn),0); } }
  return {mesh,L,faces,labs,dispose(){ geo.dispose(); atlas.bump.dispose(); atlas.mask.dispose(); mat.dispose(); }}; }
async function renderDesignPicture(j){
  /* Drawn into a corner of the stage canvas (hidden for that instant, nothing else changes) rather than a render target: three.js's see-through (transmission) pass comes out paler and washed out in a render target,
     and the owner's old pictures, which were the stage itself, are the look to keep. It is all synchronous, so no frame ever shows it. */
  const g=picGear(), die=await picDie(j), mesh=die.mesh; mesh.quaternion.copy(PIC_Q); g.sc.add(mesh);
  const cvs=renderer.domElement, pr=renderer.getPixelRatio(), S=Math.max(32,Math.min(PIC_RS,cvs.width,cvs.height)), css=S/pr;
  const clr=new THREE.Color(), ca=renderer.getClearAlpha(), vp=new THREE.Vector4(), sc4=new THREE.Vector4(), sct=renderer.getScissorTest(), vis=cvs.style.visibility; renderer.getClearColor(clr); renderer.getViewport(vp); renderer.getScissor(sc4);
  const grab=()=>{ const c=document.createElement('canvas'); c.width=c.height=PIC_RS; const x=c.getContext('2d',{willReadFrequently:true}); x.drawImage(cvs,0,cvs.height-S,S,S,0,0,PIC_RS,PIC_RS); return x.getImageData(0,0,PIC_RS,PIC_RS); };
  let col, msk;
  try{ cvs.style.visibility='hidden'; renderer.setRenderTarget(null); renderer.setScissorTest(true); renderer.setViewport(0,0,css,css); renderer.setScissor(0,0,css,css);
    renderer.setClearColor(0x191c26,1); renderer.render(g.sc,g.cam); col=grab();   // a see-through die refracts whatever is behind it: the dark backdrop colour
    g.sc.overrideMaterial=g.mask; renderer.setClearColor(0x000000,1); renderer.render(g.sc,g.cam); msk=grab(); }   // a flat white pass gives the die's outline (alpha)
  finally{ g.sc.overrideMaterial=null; renderer.setScissorTest(sct); renderer.setViewport(vp); renderer.setScissor(sc4); renderer.setClearColor(clr,ca); cvs.style.visibility=vis; g.sc.remove(mesh); die.dispose(); }
  for(let i=0;i<col.data.length;i+=4) col.data[i+3]=msk.data[i];
  g.big.getContext('2d').putImageData(col,0,0);
  const c=document.createElement('canvas'); c.width=c.height=PIC_PX; const ctx=c.getContext('2d'); ctx.imageSmoothingQuality='high';
  ctx.drawImage(scene.background.image,0,0,PIC_PX,PIC_PX); ctx.drawImage(g.big,0,0,PIC_PX,PIC_PX);   // the stage's backdrop, then the die
  const u=c.toDataURL('image/webp',.8); return u.startsWith('data:image/webp')?u:c.toDataURL('image/jpeg',.8); }
async function updateThumbs(){   // idle for a moment: picture the live design, then any design that has no picture yet, one per slice. Always a single d20 (a design's look, not a set).
  if(thumbBusy||actBusy||!bag) return; if(rolling||performance.now()-touchedAt<1200){ scheduleThumb(500); return; }   // low priority: a roll or a person at work goes first
  thumbBusy=true;
  try{ const live=liveJSON(), todo=[]; if(!thumbs[thumbKey(live)]) todo.push({json:live});
    for(const e of bag.designs){ if(e.id===bag.active.design&&!bag.active.draft) continue; const j=bag.pending[e.id]||e.design; if(!thumbs[thumbKey(j)]) todo.push({json:j}); }
    if(bag.draft&&bag.active.draft!==true&&!thumbs[thumbKey(bag.draft)]) todo.push({json:bag.draft});
    if(bag.hold&&bag.hold.draft&&bag.active.draft!=='game'&&!thumbs[thumbKey(bag.hold.draft.design)]) todo.push({json:bag.hold.draft.design});
    const more=todo.length>1;   // one picture per slice, then yield: a bag of ten designs must not freeze the page
    if(todo.length){ const u=await renderDesignPicture(todo[0].json); if(u) thumbs[thumbKey(todo[0].json)]=u; }
    persistThumbs(); renderBag(); if(more) setTimeout(()=>scheduleThumb(300),0);
  }catch(err){ console.warn('thumbnail pass failed',err); }finally{ thumbBusy=false; } }
const swatch=chipThumb;
const lastThumb={};   // per design id: the most recent real picture, kept on screen until the new one lands (no flash of the stand-in while editing)
function thumbStyle(j,id){ const u=thumbs[thumbKey(j)]; if(u){ if(id) lastThumb[id]=u; return `url(${u})`; } return id&&lastThumb[id]?`url(${lastThumb[id]})`:chipThumb(j); }

const el=(tag,cls,txt)=>{ const n=document.createElement(tag); if(cls) n.className=cls; if(txt!=null) n.textContent=txt; return n; };
function slots(){   // what the shelf and sheet show, in order: designs, then the draft
  const out=bag.designs.map(e=>{ const live=!bag.active.draft&&bag.active.design===e.id; const j=live?liveJSON():(bag.pending[e.id]||e.design);
    return {id:e.id,name:live?(j.name||e.name):(bag.pending[e.id]?.name||e.name),json:j,on:live,mod:isModified(e.id)}; });
  { const gd=bag.hold&&bag.hold.draft; if(gd){ const on=bag.active.draft==='game'; out.push({id:'gdraft',name:gd.name,json:on?liveJSON():gd.design,on,draft:true,game:true}); } }   // PD-190: the game draft is a ghost tile like the random draft, listed before it
  if(bag.draft||bag.active.draft===true){ const on=bag.active.draft===true, j=on?liveJSON():bag.draft; out.push({id:'draft',name:j.name||'Draft',json:j,on,draft:true}); }
  return out; }
let lastSig='', lastCenter=null;
$('dkeep').onclick=()=>bagOps.save(); $('dcopy').onclick=()=>bagOps.saveCopy(); $('ddiscard').onclick=()=>bagOps.revert();   // PD-142.38.36: the very handlers of the Bag tab block (save() keeps a draft, revert() discards it), so the two places always agree   // PD-142.38.17: Keep / Discard sit next to Randomize in the Look tab
function renderBag(){
  if(!bag) return; renderQBar(); syncSuggest(); const e=activeEntry(), n=bag.designs.length, dk=bag.active.draft, draft=!!dk, gdr=dk==='game', mod=!draft&&isLiveModified(), dnm=gdr?bag.hold.draft.name:'Random draft', dpos=gdr?`draft for this game · bag of ${n}`:`unsaved · bag of ${n}`;   // PD-190: the game draft shows its own name and Save as design / Discard
  $('draftact').hidden=!(draft||mod); if(draft||mod){ $('draftth').style.backgroundImage=thumbStyle(liveJSON(),draft?'draft':bag.active.design); $('draftname').textContent=draft?dnm:(liveJSON().name||e.name); $('draftpos').textContent=draft?dpos:`Modified · ${bag.designs.indexOf(e)+1} of ${n} in ${bag.name}`; $('dkeep').textContent=gdr?'Save as design':draft?'Keep':'Save'; $('dcopy').hidden=draft; $('ddiscard').textContent=draft?'Discard':'Revert'; } $('bagname').textContent=draft?dnm:(liveJSON().name||e.name); $('bagpos').textContent=draft?dpos:`${bag.designs.indexOf(e)+1} of ${n} in ${bag.name}`;
  { const st=bag.sets.find(x=>x.id===bag.active.set), sc=$('bagsetchip'); sc.textContent=st?st.name:'No set'; sc.classList.toggle('dim',!st); sc.title=st?'The set on the mat':'No set is on the mat'; const c=selChar(), th=$('bagcharth'); $('bagcharname').textContent=c?c.name:'No character'; $('bagchar').classList.toggle('dim',!c); $('bagcharx').hidden=!c; th.hidden=!c; if(c){ const e=entryOf(c.design)||bag.designs[0]; if(e) th.style.backgroundImage=thumbStyle(bag.pending[e.id]||e.design,e.id); } }   // the header names the design, the set on the mat and the character
  $('bagth').style.backgroundImage=thumbStyle(liveJSON(),draft?'draft':bag.active.design); $('modbadge').hidden=!(mod); $('bagact').hidden=!(mod||draft);
  { const dirty=bagDirty(); $('bagdirty').hidden=!dirty; $('sheetbag').hidden=!dirty; $('sheetsave').classList.toggle('dirty',dirty); $('bagbtn').classList.toggle('dirty',dirty); }
  const uses=draft?0:bag.sets.filter(st=>st.terms.some(t=>t.design===e.id)).length;
  $('bsave').textContent=gdr?'Save as design':draft?'Keep':(uses?`Save · changes ${uses} set${uses>1?'s':''}`:'Save'); $('bcopy').hidden=draft; $('brevert').textContent=draft?'Discard':'Revert';
  if(document.activeElement&&document.activeElement.classList.contains('nmedit')) return;   // never rebuild under a name being typed
  const sl=slots(), sig=JSON.stringify([sl.map(x=>[x.id,x.name,x.on,!!x.mod,thumbKey(x.json),!!thumbs[thumbKey(x.json)]]),bag.name]); if(sig===lastSig) return; lastSig=sig;
  const cards=$('cards'), keep=cards.scrollLeft; cards.replaceChildren(...sl.map(x=>cardEl(x)),plusEl('card plus'));
  cards.scrollLeft=keep;   // the strip stays where it was; it only moves to bring a newly selected card into view (a card you just tapped is already in view)
  const on=cards.querySelector('.card.on'); if(on&&lastCenter!==x_id(on)){ const first=lastCenter===null; lastCenter=x_id(on); if(first||!cardInView(on)) centerCard(on,false); }
  if(!$('bagsheet').hidden) renderSheet();
}
const x_id=n=>n.dataset.id;
function nameEl(x){ const n=el('span','nm',x.name); n.title='Click to rename'; n.onclick=e=>{ e.stopPropagation(); if(longFired){ longFired=false; return; } editName(n,x.id); }; return n; }
function editName(span,id){ const cur=span.textContent, inp=el('input','nmedit'); inp.type='text'; inp.value=cur; inp.maxLength=80; inp.setAttribute('aria-label','Design name'); span.replaceWith(inp); inp.focus(); inp.select(); let done=false;
  const fin=ok=>{ if(done) return; done=true; inp.onblur=null; inp.blur(); if(ok&&inp.value.trim()&&inp.value.trim()!==cur) bagOps.rename(id,inp.value); lastSig=''; renderBag(); if(!$('bagsheet').hidden) renderSheet(); };
  inp.onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter') fin(true); else if(e.key==='Escape') fin(false); }; inp.onblur=()=>fin(true);
  for(const t of ['click','pointerdown','pointerup']) inp.addEventListener(t,e=>e.stopPropagation()); }
function cardEl(x){ const b=el('div','card'+(x.on?' on':'')+(x.draft?' ghost':'')); b.dataset.id=x.id; b.tabIndex=0; b.setAttribute('role','option'); b.setAttribute('aria-selected',x.on);
  b.onkeydown=e=>{ if((e.key==='Enter'||e.key===' ')&&e.target===b){ e.preventDefault(); b.click(); } };
  const th=el('div','th'); th.style.backgroundImage=thumbStyle(x.json,x.id); if(x.mod) th.append(el('span','dot')); if(x.game) b.title=GAME_LOOK_TIP; b.append(th,nameEl(x)); wireCard(b,x); return b; }
const GAME_LOOK_TIP='Draft look for this game: edit it, Save as design, or Discard';
function plusEl(cls){ const b=el('button',cls); b.type='button'; const th=el('div','th','+'); b.append(th,el('span','nm','Add')); b.onclick=e=>openMenu(b,addItems()); return b; }
const cardInView=c=>{ const box=$('cards'), mid=c.offsetLeft+c.offsetWidth/2; return mid>=box.scrollLeft&&mid<=box.scrollLeft+box.clientWidth; };
function centerCard(c,smooth=true){ progScroll=Date.now(); const box=$('cards'); box.scrollTo({left:c.offsetLeft-box.clientWidth/2+c.offsetWidth/2,behavior:smooth?'smooth':'instant'}); }
let progScroll=0, longFired=false;
function wireCard(b,x){ let t=null,sx=0,sy=0;
  b.addEventListener('pointerdown',e=>{ longFired=false; sx=e.clientX; sy=e.clientY; clearTimeout(t); t=setTimeout(()=>{ longFired=true; openMenu(b,cardItems(x.id)); },500); });
  const cancel=()=>clearTimeout(t); b.addEventListener('pointerup',cancel); b.addEventListener('pointerleave',cancel); b.addEventListener('pointercancel',cancel);
  b.addEventListener('pointermove',e=>{ if(Math.hypot(e.clientX-sx,e.clientY-sy)>8) cancel(); });
  b.addEventListener('contextmenu',e=>{ e.preventDefault(); cancel(); longFired=true; openMenu(b,cardItems(x.id)); });
  b.onclick=()=>{ if(longFired){ longFired=false; return; } if(!x.on) activate(x.id); }; }   // tapping a card selects it without moving the strip
/* shelf: scrolling only browses; a tap picks the design (owner decision 2026-11-11). Rotating the phone or resizing re-centres the strip on the active card. */
new ResizeObserver(()=>{ progScroll=Date.now(); const on=$('cards').querySelector('.card.on'); if(on) centerCard(on,false); }).observe($('cards'));

/* the mouse wheel scrolls the shelf sideways (a trackpad's sideways swipe already does) */
$('cards').addEventListener('wheel',e=>{ if(Math.abs(e.deltaY)<=Math.abs(e.deltaX)) return; e.preventDefault(); $('cards').scrollBy({left:e.deltaY}); },{passive:false});
/* a mouse can drag the shelf like a finger can (touch and trackpads scroll it natively) */
{ const box=$('cards'); let sx=0, s0=0, down=false, moved=false;
  box.addEventListener('pointerdown',e=>{ if(e.pointerType!=='mouse'||e.button!==0) return; down=true; moved=false; sx=e.clientX; s0=box.scrollLeft; });
  addEventListener('pointermove',e=>{ if(!down) return; const dx=e.clientX-sx; if(!moved&&Math.abs(dx)<6) return;
    if(!moved){ moved=true; box.style.scrollSnapType='none'; box.style.cursor='grabbing'; } box.scrollLeft=s0-dx; });
  const end=()=>{ if(!down) return; down=false; if(moved){ box.style.scrollSnapType=''; box.style.cursor='';
 } };   // the strip snaps to the nearest card; the selection does not change
  addEventListener('pointerup',end); addEventListener('pointercancel',end);
  box.addEventListener('click',e=>{ if(moved){ moved=false; e.stopPropagation(); e.preventDefault(); } },true); }   // the click that ends a drag is not a tap on a card

/* menus */
let menuAnchor=null, menuEl=null, menuShut=null;   // tapping the same ⋯ again closes the menu instead of reopening it
function openMenu(anchor,items){ if(menuShut&&menuShut.a===anchor&&Date.now()-menuShut.t<500){ menuShut=null; return; } menuEl=anchor; { const r0=anchor.getBoundingClientRect(); menuAnchor={getBoundingClientRect:()=>r0}; } const m=$('cardmenu'); m.replaceChildren(); for(const it of items){ if(it.head){ m.append(el('div','mh',it.head)); continue; }
    const b=el('button',it.danger?'danger':'',it.label); b.type='button'; if(it.disabled) b.disabled=true; b.onclick=()=>{ closeMenu(); it.run(); }; m.append(b); }
  m.hidden=false; const r=anchor.getBoundingClientRect(), w=m.offsetWidth, h=m.offsetHeight;
  m.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+'px'; m.style.top=Math.max(8,(r.top-h-6>8?r.top-h-6:r.bottom+6))+'px'; }
function closeMenu(){ $('cardmenu').hidden=true; }
addEventListener('pointerdown',e=>{ if(!$('cardmenu').hidden&&!e.target.closest('#cardmenu')){ menuShut=menuEl&&menuEl.contains&&menuEl.contains(e.target)?{a:menuEl,t:Date.now()}:null; closeMenu(); } },true);
const addItems=()=>[{head:'Add to the bag'},{label:'Blank draft',run:()=>blankDraft()},{label:'Random draft',run:()=>randomize()},{label:'From a file…',run:()=>{ bagReplace=false; $('bagfile').click(); }}];
function cardItems(id){
  if(id==='gdraft') return [{label:'Save as design',run:()=>bagOps.keepGame()},{label:'Rename…',run:()=>setTimeout(()=>{ const n=document.querySelector(`#bagsheet:not([hidden]) .tile[data-id="gdraft"] .nm`)||document.querySelector(`#cards .card[data-id="gdraft"] .nm`); if(n) editName(n,'gdraft'); },0)},{label:'Discard (use my design)',danger:true,run:()=>bagOps.discard()}];
  if(id==='draft') return [{label:'Keep in the bag',run:()=>bagOps.keep('random')},{label:'Discard draft',danger:true,run:()=>bagOps.discard('random')}];
  const k=bag.designs.findIndex(d=>d.id===id), last=bag.designs.length-1;
  const uses=bag.sets.filter(st=>st.terms.some(t=>t.design===id)).length;
  const edits=isModified(id)?[{head:'Modified'},{label:uses?`Save · changes ${uses} set${uses>1?'s':''}`:'Save',run:()=>bagOps.save(id)},{label:'Save as copy',run:()=>bagOps.saveCopy(id)},{label:'Revert',run:()=>bagOps.revert(id)},{head:'Design'}]:[];
  return [...edits,{label:'Rename…',run:()=>setTimeout(()=>{ const n=document.querySelector(`#bagsheet:not([hidden]) .tile[data-id="${id}"] .nm`)||document.querySelector(`#cards .card[data-id="${id}"] .nm`); if(n) editName(n,id); },0)},{label:'Duplicate',run:()=>bagOps.duplicate(id)},
    {label:'Move left',disabled:k===0,run:()=>bagOps.move(id,k-1)},{label:'Move right',disabled:k===last,run:()=>bagOps.move(id,k+1)},
    {label:'Move to start',disabled:k===0,run:()=>bagOps.move(id,0)},{label:'Move to end',disabled:k===last,run:()=>bagOps.move(id,last)},
    {label:'Delete…',danger:true,disabled:last===0,run:()=>setTimeout(()=>openMenu(menuAnchor,[{head:`Delete "${entryOf(id).name}"?`},{label:'Delete',danger:true,run:()=>bagOps.remove(id)},{label:'Cancel',run:()=>{}}]),0)}]; }

/* All-designs sheet, with drag-to-reorder (long-press on a phone) */
/* The bag's name sits in the sheet title and can be edited there; it is also the base of the saved file's name. */
function setSheetTitle(count){ const t=$('sheettitle'), n=el('span','bn',bag.name); n.title='Click to rename the bag (also the saved file name)'; n.onclick=()=>editBagName(n); t.replaceChildren(n,el('span','',` · ${count}`)); }
function editBagName(span){ const cur=bag.name, inp=el('input','nmedit bnedit'); inp.type='text'; inp.value=cur; inp.maxLength=80; inp.setAttribute('aria-label','Bag name'); span.replaceWith(inp); $('sheethead').classList.add('renaming'); inp.focus(); inp.select(); let done=false;
  const fin=ok=>{ if(done) return; done=true; inp.onblur=null; $('sheethead').classList.remove('renaming'); const v=inp.value.trim().slice(0,80); if(ok&&v&&v!==cur){ bag.name=v; save(); } lastSig=''; renderBag(); renderSheet(); };
  inp.onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter') fin(true); else if(e.key==='Escape') fin(false); }; inp.onblur=()=>fin(true); }
function renderSheet(){ $('sheetgo').hidden=roomNow()!=='play'; for(const b of document.querySelectorAll('#sheettabs button[data-tab]')) b.classList.toggle('on',b.dataset.tab===sheetTab); $('tiles').hidden=sheetTab!=='designs'; $('setlist').hidden=sheetTab!=='sets'; $('charlist').hidden=sheetTab!=='characters'; if(sheetTab==='sets'){ renderSets(); return; } if(sheetTab==='characters'){ chars.render(); return; }
  const sl=slots(), box=$('tiles'); setSheetTitle(`${bag.designs.length} design${bag.designs.length===1?'':'s'}${sl.some(x=>x.draft)?' + draft':''}`);
  box.replaceChildren(...sl.map(x=>{ const t=el('div','tile'+(x.on?' on':'')+(x.draft?' ghost':'')); t.dataset.id=x.id; const th=el('div','th'); th.style.backgroundImage=thumbStyle(x.json,x.id); if(x.mod) th.append(el('span','dot'));
      if(x.game) t.title=GAME_LOOK_TIP;
      const dots=el('button','dots','⋯'); dots.type='button'; dots.setAttribute('aria-label','Menu for '+x.name); dots.onclick=e=>{ e.stopPropagation(); openMenu(dots,cardItems(x.id)); };
      const nm=nameEl(x); nm.className='nm'; t.append(th,nm,dots); t.onclick=()=>{ if(dragMoved){ dragMoved=false; return; } closeSheet(); activate(x.id); }; if(!x.draft) wireDrag(t,x.id); return t; }),
    (()=>{ const t=el('div','tile plus'); t.append(el('div','th','+'),el('div','nm','Add')); t.onclick=()=>openMenu(t,addItems()); return t; })()); }
const SHEETTAB_KEY='prettydice.sheettab';   // PD-213: the Bag reopens on the tab last used (per device; not part of the bag file)
let sheetTab='designs'; try{ if(localStorage.getItem(SHEETTAB_KEY)==='sets') sheetTab='sets'; }catch{}
const packRef=()=>({armor:n=>{ const t=String(n||'').trim().toLowerCase(); for(const p of allPacks()) for(const w of p.armor||[]) if(w.name.toLowerCase()===t) return w; return null; },weapon:n=>{ const t=String(n||'').trim().toLowerCase(); for(const p of allPacks()) for(const w of p.weapons||[]) if(w.name.toLowerCase()===t) return w; return null; },dropped:id=>{ try{ const g=chars.ops.handGuard; return g&&g.dropped?g.dropped(id):[]; }catch(e){ return []; } },spell:n=>{ const t=String(n||'').trim().toLowerCase(); for(const p of allPacks()) for(const w of p.spells||[]) if(w.name.toLowerCase()===t) return w; return null; },spells:()=>{ const seen=new Set(), out=[]; for(const p of allPacks()) for(const w of p.spells||[]){ const n=w.name.toLowerCase(); if(!seen.has(n)){ seen.add(n); out.push(w); } } return out; },
  shop:(q,max=8)=>{ const t=String(q||'').trim().toLowerCase(), out=[]; for(const p of allPacks()) for(const [sec,list] of [['weapons',p.weapons],['armor',p.armor],['gear',p.gear]]) for(const w of list||[]){ const cp=parseCost(w.cost); if(cp===null||(t&&!w.name.toLowerCase().includes(t))) continue; out.push({name:w.name,section:sec,cp,cost:w.cost,type:sec==='armor'?(/shield/i.test(w.name)?'shield':'armor'):sec==='weapons'?(/ranged/i.test(w.category||'')?'ranged':(/two-handed/i.test(w.properties||'')?'twohand':'melee')):'generic',weight:w.weight||''}); } out.sort((a,b)=>(a.name.toLowerCase().startsWith(t)?0:1)-(b.name.toLowerCase().startsWith(t)?0:1)||a.name.localeCompare(b.name)); return out.slice(0,max); }});
const designThumb=id=>{ if(!bag) return null; const e=(id&&entryOf(id))||bag.designs[0]; if(!e) return null; const t=el('span','th'); t.style.backgroundImage=thumbStyle(bag.pending[e.id]||e.design,e.id); t.title=e.name; return t; };
const charThumb=cid=>{ const c=cid&&chars&&chars.ops.find(cid); if(!c) return null; const t=designThumb(c.design||null); if(t){ t.classList.add('lithumb'); t.title=`${c.name}: ${t.title}`; } return t; };   /* design chip for roll-log lines and initiative rows */
/* PD-437: dice rolled up for a character. The live dice are not touched: the random look goes straight into the bag, and rolling again replaces that one design (unless it is the one on the mat). */
function rollCharDesign(label,replaceId){ if(!bag) return null; const o=JSON.parse(snapshot()), dn=$('dname').value; randomLook(); const j={...designToJSON(),shape:'d20',notation:'d20'}; Object.assign(state,o); state.colors=state.palettes[palKey()]||state.colors; legalRelief(); setSubstrate(state.substrate); $('dname').value=dn;
  let e=replaceId&&bag.active.design!==replaceId&&entryOf(replaceId); if(e){ e.design={...j,name:e.name}; e.preview_shape=j.shape; delete bag.pending[e.id]; foreign.delete(e.id); } else e=addEntry(j,label); save(); ensureFont(j.font); return e.id; }
async function editCharDesign(id){ if(!entryOf(id)) return; closeSheet(); await activate(id); goDesign(); }
const selChar=()=>{ const id=bag&&bag.active&&bag.active.character; return id?(chars.ops.find(id)||null):null; };
/* PD-142.14.27: a character is selected with its own Use action (looking at a card never selects); selecting puts their dice design on the mat and logs dock rolls to them */
function selectChar(id){ if(!bag) return; if(id){ const c=chars.ops.find(id); if(!c) return; bag.active.character=id; if(c.design&&entryOf(c.design)&&bag.active.design!==c.design&&!gameRun()) activate(c.design); } else delete bag.active.character; save(); renderBag(); if(id&&!$('bagsheet').hidden&&sheetTab==='characters'&&roomNow()==='play'){ sheetH='strip'; closeSheet(); roomTab.play='sheet'; setPane('sheet'); } }   /* sheet-pane stage 1: Use in the bag shows the sheet beside the mat */
const chars=mountCharacters({root:$('charlist'),castSpell:castFromList,lookups:()=>((bag&&bag.init&&bag.init.rows)||[]).map(r=>r.name),openLookup:n=>openLookup({name:n}),packRef:packRef(),designThumb,selected:()=>bag&&bag.active&&bag.active.character||null,select:selectChar,docked:()=>$('sheetpane').contains($('charlist')),undock:undockSheet,rng:()=>rng(),rollDesign:rollCharDesign,editDesign:editCharDesign,getBag:()=>bag,save,el,slug,uniqueId,uniqueName,setTitle:t=>setSheetTitle(t),rollRow:(cid,key,mode)=>sheetRoll(cid,key,mode),rollDie:(cid,sides,label,cb)=>matDie(cid,sides,label,cb),rollNotation:(cid,notation,label,cb)=>matRoll(cid,notation,label,cb)});   /* characters spike, stage 3 (src/charui.js) */
try{ if(localStorage.getItem(SHEETTAB_KEY)==='characters') sheetTab='characters'; }catch{}
for(const b of document.querySelectorAll('#sheettabs button[data-go]')) b.onclick=()=>{ closeSheet(); setPane(b.dataset.go); };   /* PD-142.14.38: the Bag covers the side tabs on a phone, so Table and Log are reachable from the Bag's own tab row */
for(const b of document.querySelectorAll('#sheettabs button[data-tab]')) b.onclick=()=>{ sheetTab=b.dataset.tab; try{ localStorage.setItem(SHEETTAB_KEY,sheetTab); }catch{} closeMenu(); renderSheet(); };
/* ---------- bag sets (PD-102.4): named rolls owned by the bag; the roll log (PD-68) ---------- */
const setNotation=st=>fmtNotation(st.terms,st.mod||0,st.group);
const newSetName=()=>{ const used=new Set(bag.sets.map(x=>x.name)); let n=bag.sets.length+1; while(used.has(`Set ${n}`)) n++; return `Set ${n}`; };
let rollSetId=null;   // the bag set whose dice are on the mat now (its last result is kept on the set)
const dieName=t=>`d${t===100?'%':t}`;
/* What is on the stage as a set: the custom formula when Custom is selected, otherwise the selected shape (Standard 7 keeps its name). */
function currentDice(){
  if(state.shape==='custom'){ const p=parseNotation(state.notation); if(!p.error) return {terms:structuredClone(p.terms),mod:p.mod,...(p.group>1?{group:p.group}:{}),name:fmtNotation(p.terms.map(({design,...r})=>r),p.mod,p.group)}; }
  if(state.shape==='set7') return {terms:SET7.map(([id])=>({count:1,sides:id==='dpct'?100:+id.slice(1)})),mod:0,name:'Standard 7'};
  const sh=SHAPES[state.shape]; if(sh&&sh.pair) return {terms:[{count:1,sides:100}],mod:0,name:'d%'};
  const m=/^d(\d+)(?:~([a-z0-9=]+))?$/.exec(state.shape); if(m&&(+m[1] in SIDES)) return {terms:[{count:1,sides:+m[1],...(m[2]?{variant:m[2]}:{})}],mod:0,name:state.shape};
  return {terms:[{count:1,sides:20}],mod:0,name:'d20'}; }
const setOps={
  find(id){ return bag.sets.find(x=>x.id===id); },
  saveCurrent(name){ const cur=currentDice(), terms=cur.terms; name=uniqueName(bag.sets.map(x=>x.name),String(name||'').trim().slice(0,80)||cur.name);
    const st={id:uniqueId(slug(name,'set'),new Set(bag.sets.map(x=>x.id))),name,terms:structuredClone(terms),mod:cur.mod,...(cur.group>1?{group:cur.group}:{})}; bag.sets.push(st); save(); return st.id; },
  create({name,terms,mod,table,group}){ if(!terms||!terms.length) return null; name=uniqueName(bag.sets.map(x=>x.name),String(name||'').trim().slice(0,80)||'Set'); const st={id:uniqueId(slug(name,'set'),new Set(bag.sets.map(x=>x.id))),name,terms:structuredClone(terms),mod:mod||0,...(group>1?{group}:{})}; const t=String(table||'').slice(0,2000); if(t.trim()) st.table=t; bag.sets.push(st); save(); return st.id; },   // PD-142.14.3.1.4: a draft becomes a set only when Save is pressed
  copy(id){ const k=bag.sets.findIndex(x=>x.id===id), st=bag.sets[k]; if(!st) return null; const c=structuredClone(st); delete c.last; c.name=uniqueName(bag.sets.map(x=>x.name),`${st.name.replace(/ copy(?: \d+)?$/,'')} copy`);
    c.id=uniqueId(slug(c.name,'set'),new Set(bag.sets.map(x=>x.id))); bag.sets.splice(k+1,0,c); save(); return c.id; },
  edit(id,{name,terms,mod,table}){ const st=this.find(id); if(!st||!terms||!terms.length) return false; name=uniqueName(bag.sets.filter(x=>x!==st).map(x=>x.name),String(name||'').trim().slice(0,80)||st.name); st.name=name; st.terms=structuredClone(terms); st.mod=mod||0; if(table!==undefined){ const t=String(table||'').slice(0,2000); if(t.trim()) st.table=t; else delete st.table; } delete st.last; save(); return true; },
  update(id){ const st=this.find(id); if(!st) return; const cur=currentDice(); st.terms=cur.terms; st.mod=cur.mod; delete st.last; save(); },
  rename(id,name){ const st=this.find(id); name=String(name||'').trim().slice(0,80); if(!st||!name) return; st.name=uniqueName(bag.sets.filter(x=>x!==st).map(x=>x.name),name); save(); },
  remove(id){ const k=bag.sets.findIndex(x=>x.id===id); if(k<0) return; bag.sets.splice(k,1); if(bag.active.set===id) bag.active.set=null; if(rollSetId===id) rollSetId=null; save(); },
  move(id,to){ const k=bag.sets.findIndex(x=>x.id===id); if(k<0) return; to=Math.max(0,Math.min(bag.sets.length-1,to)); const [x]=bag.sets.splice(k,1); bag.sets.splice(to,0,x); save(); },
  /* the row's main action: the set's dice are set out on the mat, not thrown (selecting is not rolling); {roll:true} throws them at once */
  open(id,{roll=false}={}){ const st=this.find(id); if(!st||gameDiceFixed(!gameRun()||sameDiceAsGame(setNotation(st)))) return false;
    return this._place(st,id,roll); },
  _place(st,id,roll){ checkpoint(); { const bx=$('rollbox'); if(bx){ bx.value=''; bx.classList.remove('bad'); bx.title=DOCK_TIP; } }   /* PD-225: any way of picking a set empties the dock box, or Roll would throw the stale formula and drop the set */
   const gr=gameRun(), poses=gr?bodies.map(b=>({p:b.position.clone(),q:b.quaternion.clone()})):null; state.notation=setNotation(st); state.shape='custom'; bag.active.set=id; rollSetId=id; closeSheet(); buildDice(); if(gr){ pendingLay={n:dice.length,poses}; startRoll(false,true); gameSync(); renderGame(); } else startRoll(false,!roll); syncUI(); save(); return true; },
  /* the lightning button: a result without leaving the screen */
  quick(id){ return this.quickOf(this.find(id)); },
  quickOf(st){ if(!st) return null;   /* st may be a temporary set (a character's sheet roll): {name,terms,mod,logExtra(detail)} */
    if(gameRun()){ if(!gameDiceFixed(sameDiceAsGame(setNotation(st)))) this.open(st.id); return null; }   // PD-192 D: a running game fixes the dice: a set with other dice is declined, a same-dice set applies as a look only; never a roll, never a log row
    let total=st.mod||0;
    if(st.group>1){ const g=rollGroup(st.terms,st.mod||0,st.group,()=>rng()), shown=g.totals.join(' · '); st.last={total:shown,at:Date.now()};
      addLog({set:st.name,notation:setNotation(st),total:shown,items:g.items,modText:'',quick:true}); showQuick(st.name,shown,g.items,''); return shown; }
    const dealt=dealTerms(st.terms), glyphOnly=!st.mod&&st.terms.every((t,ti)=>dealt[ti]&&!hasFaceVals(dealt[ti])), items=st.terms.map((t,ti)=>{ const {vals:r0,orig}=drawTerm(t,()=>rng()), r=dealt[ti]?r0.map((v,i)=>{ const g=dealt[ti][i][v-1]; return g&&g.value!==undefined?g.value:v; }):r0;   /* a face's own value (list item =7) replaces its index in the total */ const ks=keepSum(r,t.keep); total+=sgn(t)*ks.sum; return {sides:t.sides,design:t.design,text:keepLine({count:t.count,sides:t.sides,keep:t.keep,reroll:t.reroll,neg:t.neg,min:t.min,src:t.src},r,ks,dealt[ti]?r0.map((v,i)=>faceName(dealt[ti][i][v-1])):null,glyphOnly,orig).replace(/^\d+d\d+/,m=>t.count+dieName(t.sides))}; });
    const modText=st.mod?`${st.mod>0?'+':''}${st.mod}`:'', detail=items.map(i=>i.text).join('  ·  ')+(modText?'  ·  '+modText:''); st.last={total,at:Date.now()};
    const look=st.table?lookupTable(st.table,total):null; const ex=typeof st.logExtra==='function'?st.logExtra(detail,total):{}; addLog({set:st.name,notation:setNotation(st),total:glyphOnly?'':String(total),detail,items,modText,quick:true,...(look?{lookup:look}:{}),...ex}); if(ex.notes&&ex.notes.length) st.onNotes&&st.onNotes(ex.notes); showQuick(st.name,total,items,modText,look||(ex.notes&&ex.notes.join(' · '))); return total; }
};
{ const open=setOps.open; setOps.open=function(...a){ if(lobbyHold()){ lobbyOff(); setPane('table'); } return open.apply(this,a); }; }   // PD-206 I9: a set pick in the lobby releases the hold first (the player's dice back), then the set's dice go on the mat
/* characters spike stage 4: a row of a character's sheet. Resolved for the character (bonus in, traits applied), then either set out on the mat to be rolled by the player, or rolled in place (the lightning button). */
/* v5.0 spell list S4: Cast from the Spells tab. A spell with a roll row (attack, save DC, damage, healing) goes through that row, so the roll, slot, upcast and concentration are exactly what tapping the row does; a spell with no roll (Bless, Shield) spends the slot, sets concentration and logs the cast. A ritual spends no slot. `at` = the slot level the player chose. */
/* Innate spells (Tiefling Hellish Rebuke, Darkness): one use per long rest, no slot; running out only warns (PD-324). Returns the line for the log. */
function spendInnate(cid,inn){ const r=chars.ops.castInnate(cid,inn.pool,inn.name); return r&&r.none?`No ${inn.name} use left until a long rest (advisory).`:`${inn.name} cast (innate, once per long rest), ${r?r.left:0} left.`; }
function castFromList(cid,id,name,opt){ opt=opt||{}; const c=chars.ops.find(cid), sp=packRef().spell(name); if(!c||!sp||gameRun()) return false;
  if(!opt.ritual&&!opt.table){ const rows=sheetRolls(c,packRef()).filter(r=>/^s(atk|dc|dmg|heal):/.test(r.key)&&r.key.endsWith(':'+id)), row=['satk:','sdc:','sdmg:','sheal:'].map(k=>rows.find(r=>r.key.startsWith(k))).find(Boolean); if(row) return sheetRoll(cid,row.key,row.noRoll?'quick':'mat',{at:opt.at}); }
  const snap=bagSnap(); hideCastBar();
  const inn=((listedSpells(c).find(e=>e.id===id)||{}).innate)||null, innNote=inn?spendInnate(cid,{...inn,name:sp.name}):'', r=!opt.ritual&&!inn&&sp.level>=1?chars.ops.castSpell(cid,sp.level,sp.name,opt.at):null, conc=sp.concentration?chars.ops.setConcentration(cid,sp.name):null;
  const slot=inn?` ${innNote}`:opt.ritual?' Ritual: no slot spent (+10 minutes).':r&&r.none?` No level ${sp.level}+ slot left (advisory).`:r?` Spent a level ${r.level} slot, ${r.left} left.`:'', warn=opt.note?` ${opt.note}`:'', cc=conc&&conc.ended?` Concentration on ${conc.ended} ended.`:conc?` Concentrating on ${sp.name}.`:'';
  const lvlTxt=opt.ritual?'ritual':inn?'innate L'+inn.level:'L'+(r&&!r.none?r.level:sp.level);
  bag.log.push({ts:Date.now(),notation:'Cast',label:`Cast ${sp.name} (${lvlTxt}) · ${c.name}`,total:'',detail:'',items:[{text:(slot+cc+warn).trim()}].filter(x=>x.text),character:cid,tags:['spell'],cast:true});
  chars.ops.event(cid,'roll',`Cast ${sp.name} (${lvlTxt}).${slot}${cc}`,{key:'cast:'+sp.name}); save(); try{ renderLog(); }catch(e){}
  try{ showQuick(`Cast ${sp.name} · ${c.name}`,'',[{text:(slot+cc+warn).trim()||'Cast.'}],''); if(r&&r.none) toast(`No level ${sp.level}+ slot left for ${sp.name}. Cast anyway (advisory).`); }catch(e){}
  if(typeof renderSheet==='function'){ try{ renderSheet(); }catch(e){} }
  offerCommit(`${sp.name}: ${opt.ritual?'cast as a ritual':'cast'}${r&&!r.none?` (level ${r.level} slot spent)`:''}.`,snap,{cast:true}); return true; }
function sheetRoll(cid,key,mode,opts){ const c=chars.ops.find(cid); if(!c||gameRun()) return false; let row=sheetRolls(c,packRef()).find(r=>r.key===key); if(!row) return false; if(opts&&opts.offhand!==undefined) row=inHand(row,opts.offhand);
  const snap=bagSnap(), prev=pendingPrev(); hideCastBar(); { const d=$('dmgnext'); if(d) d.hidden=true; }   /* sheet pane rev 3: ONE snapshot of characters + log + tracker before anything commits; the next action clears the cast bar */
  const innNote=row.innate?` ${spendInnate(cid,row.innate)}`:'';
  if(row.noRoll){ const sp=row.spell, r=sp?chars.ops.castSpell(cid,sp.level,sp.name,opts&&opts.at):null, slot=sp?(r&&r.none?` No level ${sp.level}+ slot left (advisory).`:r?` Spent a level ${r.level} slot, ${r.left} left.`:''):innNote; if(sp&&sp.conc) chars.ops.setConcentration(cid,sp.name); if(r&&r.upcast) chars.ops.edit(cid,{active:{...(chars.ops.find(cid).active||{}),[`up:${sp.name}:${r.level}`]:true}});   /* owner 2026-12-12 (card .41): a save spell's DC is its cast, like an attack: tapping posts the DC to the log (nothing rolled) and spends the slot */
    bag.log.push({ts:Date.now(),notation:'DC',label:`${row.label} · ${c.name}`,total:'DC '+row.dc,detail:'',items:[{text:`Targets save against DC ${row.dc}.${slot}`}],character:cid,tags:row.tags,...(sp?{cast:true}:{})}); chars.ops.event(cid,'roll',`${row.label}: DC ${row.dc}${slot}`,{key}); save(); try{ renderLog(); }catch(e){}
    try{ showQuick(`${row.label} · ${c.name}`,'DC '+row.dc,[{text:`Targets save against DC ${row.dc}.${slot}`}],''); if(r&&r.none) toast(`No level ${sp.level}+ slot left for ${sp.name}. Cast anyway (advisory).`); }catch(e){}
    if(typeof renderSheet==='function'){ try{ renderSheet(); }catch(e){} }   /* round 14: the pips repaint at once (the first tap used to leave them stale) */
    offerCommit(sp?`${sp.name}: cast${r&&!r.none?` (level ${r.level} slot spent)`:''}.`:`${row.label}: DC ${row.dc}.`,snap,{cast:!!sp}); return true; }
  if(row.uc){   /* slice 9: a spell cast from a higher slot adds its upcast dice: on the cast row from the slot that will be spent, otherwise from the cast remembered on the sheet (consumed) */
    const castLvl=row.spell?chars.ops.peekSlot(cid,row.spell.level,opts&&opts.at):null, uk=Object.keys(c.active||{}).find(k=>k.startsWith('up:'+row.uc.name+':')), lvl=castLvl||(uk?+uk.split(':').pop():0);
    if(lvl>row.uc.base){ const extra=(lvl-row.uc.base)*row.uc.n, first=row.terms[0]; row.terms=first&&first.sides===row.uc.sides?[{...first,count:first.count+extra},...row.terms.slice(1)]:[...row.terms,{count:extra,sides:row.uc.sides,src:'Upcast'}]; row.notes=[...(row.notes||[]),{trait:'upcast',name:'Upcast',text:`Cast at level ${lvl}: +${extra}d${row.uc.sides}`}]; }
    if(uk&&!row.spell) chars.ops.edit(cid,{active:Object.fromEntries(Object.entries(c.active).filter(([k])=>k!==uk))}); }
  const critKey='crit:'+key, crit=row.tags.includes('damage')&&c.active&&c.active[critKey];
  const critExtra=crit?(row.critDice||0):0, die0=row.terms[0]&&row.terms[0].sides;   /* slice 7b: Brutal Critical, Savage Attacks: extra weapon dice on a critical hit */
  const res=resolveRoll({terms:crit?[...row.terms.map(t=>({...t,count:t.count*2})),...(critExtra&&die0?[{count:critExtra,sides:die0,src:'Critical'}]:[])]:row.terms,crit:!!crit,mod:row.bonus,ability:row.ability,sheet:true},c,row.tags,row.fx?[...effectsOf(c),...row.fx]:null); if(res.error) return false;
  if(opts&&opts.why) for(const n of res.notes) if((n.trait==='dis'||n.trait==='adv')&&/switched on/.test(n.text)) n.text=`${n.trait==='dis'?'Disadvantage':'Advantage'}: ${opts.why}`;   /* the table gave the disadvantage: the log says why (run 10, 030) */
  if(row.notes) for(const n of row.notes) res.notes.push(n);   /* slice 5: a weapon row names its own sources (proficiency, fighting style, off-hand) */
  if(crit){ res.consumed.push(critKey); res.notes.push({trait:'crit',name:'Critical hit',text:'Critical hit: the dice are doubled'+(critExtra?`, plus ${critExtra} more ${'d'+die0}`:'')}); for(const n of row.critNotes||[]) res.notes.push(n); }
  if(c.active&&res.consumed&&res.consumed.length) chars.ops.edit(cid,{active:Object.fromEntries(Object.entries(c.active).filter(([k])=>!res.consumed.includes(k)))});   /* decision 13: Advantage and Disadvantage clear after the roll they were used on */
  for(const t of conditionNotes(c.conditions,row.tags)) res.notes.push({trait:'cond',name:'Condition',text:t});   /* round 11: advisory condition lines on every sheet roll (quick and mat), never changing the dice */
  if(row.innate) res.notes.push({trait:'slot',name:'Innate spell',text:innNote.trim()});
  const sp=row.spell; if(sp){ const r=chars.ops.castSpell(cid,sp.level,sp.name,opts&&opts.at); if(r&&r.upcast&&!row.uc) chars.ops.edit(cid,{active:{...(chars.ops.find(cid).active||{}),[`up:${sp.name}:${r.level}`]:true}}); if(sp.conc){ const cc=chars.ops.setConcentration(cid,sp.name); if(cc&&cc.ended) res.notes.push({trait:'conc',name:'Concentration',text:`Concentration on ${cc.ended} ended`}); else res.notes.push({trait:'conc',name:'Concentration',text:`Concentrating on ${sp.name}`}); } if(r&&r.none) res.notes.push({trait:'slot',name:'Spell slot',text:`No level ${sp.level}+ slot left for ${sp.name}. Cast anyway (advisory): a rest or the pips on the sheet fix it.`});   /* owner 2026-12-12: casting spends a slot; running out only warns */
    else if(r) res.notes.push({trait:'slot',name:'Spell slot',text:`Spent a level ${r.level} slot${r.upcast?` (upcast from ${sp.level})`:''}, ${r.left} left.`});
    bag.log.push({ts:Date.now(),notation:'Cast',label:`Cast ${sp.name} (L${r&&!r.none?r.level:sp.level}) · ${c.name}`,total:'',detail:'',character:cid,tags:row.tags,cast:true}); save(); try{ renderLog(); }catch(e){} }   /* rev 3: a cast commits when the row is tapped */
  const label=`${row.label} · ${c.name}`, notation=fmtNotation(res.terms,res.mod);
  if(mode==='quick'){ const ok=setOps.quickOf({name:label,terms:res.terms,mod:res.mod,logExtra:(detail,total)=>{ const notes=traitReports(res.notes,detail); chars.ops.event(cid,'roll',`${row.label} ${total} (quick) ${notes.length?'('+notes.join('; ')+')':''}`.trim(),{key,detail}); initFromRoll(cid,key,total); armCrit(cid,key,detail); return {character:cid,tags:row.tags,...(notes.length?{notes}:{})}; }})!==null; if(ok&&key==='death') deathFromEntry(cid,bag.log.at(-1)); if(ok) offerCommit(`${row.label} rolled.`,snap,{cast:!!sp}); return ok; }
  checkpoint(); { const bx=$('rollbox'); if(bx){ bx.value=''; bx.classList.remove('bad'); bx.title=DOCK_TIP; } }
  rollCtx={label,character:cid,key,tags:row.tags,notes:res.notes,notation,prev,srcs:res.terms.map(t=>t.src||null)}; state.notation=notation; state.shape='custom'; bag.active.set=null; rollSetId=null; closeSheet(); buildDice(); startRoll(false,true); syncUI(); save(); showPickup(); if(sp) offerCommit(`${sp.name}: cast.`,snap,{cast:true,ctx:rollCtx}); if(phoneMQ.matches&&roomNow()==='play'&&roomTab.play==='sheet'&&sheetH==='panel'&&$('sheetpane').contains($('charlist'))){ stripScroll=document.querySelector('aside').scrollTop; sheetH='strip'; syncStrip(); } return true; }   /* drop on place: a row tapped in Panel puts the dice out and drops to the Strip; ^ comes back to the same scroll */
/* sheet pane rev 3 (docs/design/sheet-pane.md): dice set out on the mat are only PENDING (pick-up changes nothing); a roll commits when its result lands, a cast when its row is tapped. Each commit takes one snapshot and the one Undo restores it, for the latest commit only. */
let lastCommit=null, throwNo=0, loggedThrow=null;   // loggedThrow: what the current throw logged, so reading the same dice again (a lean that settles) does not log or count the roll twice
function bagSnap(){ return {chars:structuredClone(bag.characters),log:structuredClone(bag.log),init:bag.init?structuredClone(bag.init):undefined}; }
function offerCommit(text,snap,{cast=false,ctx=null}={}){ lastCommit={snap,cast,ctx}; if(cast){ hideUndo(); showCastBar(text); } else { hideCastBar(); if(bag.log.length<=snap.log.length&&bag.log.at(-1)?.ts===snap.log.at(-1)?.ts) addLog({note:text}); lastCommit.entry=bag.log.at(-1); offerUndo(text,undoCommit,12000,true); try{ renderLog(); }catch(e){} } }   /* the bar goes after 12 s like every other; the commit's log line keeps the Undo while it is the newest line (PD-417) */
function commitUndoLink(){ const u=el('button','linkbtn lundo','Undo…'); u.type='button'; u.dataset.act='commit-undo'; u.title='Take this back (asks first)';
  u.onclick=()=>{ const ask=el('span','lundoask'), yes=el('button','linkbtn','Yes, undo'), no=el('button','linkbtn','Keep'); yes.type=no.type='button'; yes.dataset.act='commit-undo-yes'; yes.onclick=undoCommit; no.onclick=()=>renderLog(); ask.append(el('small','',' Undo this, and every sheet change since? '),yes,no); u.replaceWith(ask); }; return u; }
function undoCommit(){ const c=lastCommit; if(!c||!bag) return; lastCommit=null; hideCastBar(); hideUndo(); { const kept=new Set(c.snap.log.map(e=>e.ts)), ats=bag.log.filter(e=>!kept.has(e.ts)&&e.total!==undefined).map(e=>e.ts); if(ats.length) try{ window.dispatchEvent(new CustomEvent('pd:undone',{detail:{ats}})); }catch(e){} }   /* a table marks the roll it published as undone */ bag.characters.splice(0,bag.characters.length,...c.snap.chars); bag.log=c.snap.log; bag.init=c.snap.init; if(c.ctx&&rollCtx===c.ctx) pickUp(); save(); try{ renderLog(); }catch(e){} try{ renderSheet(); }catch(e){} if(document.body.classList.contains('sstrip')) drawSheetStrip(); }
function showCastBar(text){ let b=$('castbar'); if(!b){ b=el('div',''); b.id='castbar'; b.setAttribute('role','status'); ($('stage')||document.body).append(b); }
  const f=el('button','btn','Failed'); f.id='castfailed'; f.type='button'; f.title='The cast happened but did nothing (a failed check on the DM\'s side): the slot stays spent'; f.onclick=castFailed;
  const u=el('button','btn pri','Undo cast'); u.id='castundo'; u.type='button'; u.title='It never happened: the slot comes back'; u.onclick=undoCommit;
  b.replaceChildren(el('span','',text),f,u); b.hidden=false; }
function hideCastBar(){ const b=$('castbar'); if(b) b.hidden=true; }
function castFailed(){ const c=lastCommit; if(!c||!c.cast) return; const e=[...bag.log].reverse().find(x=>x.cast); if(e){ e.failed=true; e.detail=(e.detail?e.detail+' ':'')+'Failed: the slot stays spent.'; } if(c.ctx&&rollCtx===c.ctx) pickUp(); lastCommit=null; hideCastBar(); save(); try{ renderLog(); }catch(er){} showNote('Cast failed. The slot stays spent.'); }
function pendingPrev(){ return rollCtx&&placed&&rollCtx.prev?rollCtx.prev:{shape:state.shape,notation:state.notation,setId:rollSetId,set:bag.active.set}; }   /* tapping another row while one is pending replaces it: the way back is still the dice from before the first */
function showPickup(){ let p=$('pickup'); if(!p){ p=el('button','btn','\u2715 Pick up'); p.id='pickup'; p.type='button'; p.title='Pick the dice up without rolling (Esc)'; p.onclick=()=>pickUp(); ($('stage')||document.body).append(p); } p.hidden=false; }
function pickUp(){ const p=$('pickup'); if(p) p.hidden=true; const cx=rollCtx; if(!cx||!cx.prev) return; rollCtx=null; const pv=cx.prev; state.shape=pv.shape; state.notation=pv.notation; rollSetId=pv.setId; if(pv.set!==undefined) bag.active.set=pv.set; buildDice(); startRoll(false,true); syncUI(); save(); }
addEventListener('keydown',e=>{ if(e.key==='Escape'){ const p=$('pickup'); if(p&&!p.hidden&&rollCtx&&placed&&!document.querySelector('#bagsheet:not([hidden])')){ pickUp(); } } });
/* characters spike stage 5: one die on the mat for a screen of the character UI (the level-up hit die). The player throws it; the result goes to onResult and the sheet reopens on the character screen. */
function matDie(cid,sides,label,onResult){ return matRoll(cid,'1d'+sides,label,onResult); }
function matRoll(cid,notation,label,onResult){ const c=chars.ops.find(cid); if(!c||gameRun()) return false; if(parseNotation(notation).error) return false;
  checkpoint(); { const bx=$('rollbox'); if(bx){ bx.value=''; bx.classList.remove('bad'); bx.title=DOCK_TIP; } }
  const prev=onResult?null:pendingPrev(); rollCtx={label:`${label} · ${c.name}`,character:cid,key:'die',tags:[],notes:[],notation,onResult,prev}; state.notation=notation; state.shape='custom'; bag.active.set=null; rollSetId=null; closeSheet(); buildDice(); startRoll(false,true); syncUI(); save(); if(!onResult) showPickup(); return true; }
/* roll lines: a mini die chip in front of each term's text, like the set list */
const designChipJ=id=>{ const e=id&&entryOf(id); return e?(bag.pending[e.id]||e.design):liveChipJ(); };
/* a group roll (PD-142.14.1.2): the same terms rolled N separate times, each with the modifier added; one line per roll */
function groupLine(terms,mod,vals,n,origs=[]){ const ks=terms.map((t,i)=>keepSum(vals[i],t.keep)), total=ks.reduce((a,k,i)=>a+sgn(terms[i])*k.sum,0)+mod;
  const parts=terms.map((t,i)=>vals[i].map((v,j)=>{ const s=dieTxt(v,(origs[i]||[])[j]); return ks[i].kept.has(j)?s:`(${s})`; }).join('+')).map((x,i)=>terms[i].neg?'−'+x:x).join(' + ');
  return {total,item:{sides:terms[0].sides,design:terms[0].design,text:`#${n}: ${parts}${mod?` ${mod>0?'+':'−'} ${Math.abs(mod)}`:''}${vals.flat().length>1||mod?' = '+total:''}`}}; }
function rollGroup(terms,mod,group,rnd){ const totals=[], items=[];
  for(let g=0;g<group;g++){ const dr=terms.map(t=>drawTerm(t,rnd)), vals=dr.map(d=>d.vals), l=groupLine(terms,mod,vals,g+1,dr.map(d=>d.orig)); totals.push(l.total); items.push(l.item); }
  return {totals,items}; }
function rollItemsEl(items,modText){ const f=document.createDocumentFragment();
  for(const it of items){ const sp=el('span','rt'); if(it.sides){ const c=chipEl(it.sides,designChipJ(it.design),{label:null}), e=it.design&&entryOf(it.design); if(e) c.title=e.name; sp.append(c); } sp.append(it.text); f.append(sp); }
  if(modText) f.append(el('span','rt',modText)); return f; }
/* the quick roll bar (PD-142.14.1.6): rolls a formula, a saved set or one plain die right at the table */
function tableRoll(notation,launch=false,vel=null){ const p=parseNotation(notation,true); if(p.error) return p.error; checkpoint(); bag.active.set=null; rollSetId=null; const nn=fmtNotation(p.terms,p.mod,p.group), same=(rolling||placed)&&dice.length&&rollKey==='custom|'+nn; state.notation=nn; state.shape='custom'; closeSheet&&closeSheet(); if(!same) buildDice(); startRoll(launch&&same,false,vel); syncUI(); save(); return null; }   // a formula equal to the dice on the mat reuses them, so held dice stay held (PD-142.1.1)
/* PD-215: the mat follows the quick roll formula. A dock chip or a typed formula (on blur) lays the formula's dice down unrolled, like a set pick; nothing is thrown or logged. An unparsable or empty box leaves the mat alone; a running game owns the mat. Same formula as the dice already on the mat = no-op. */
function tablePlace(notation){ const p=parseNotation(notation,true); if(p.error) return false; const nn=fmtNotation(p.terms,p.mod,p.group), one=/^1d(4|6|8|10|12|20|100)$/.exec(nn), sh=one&&SHAPES['d'+one[1]]?'d'+one[1]:'custom';   // a lone plain die is that shape (like the Design chip), anything else is Custom
  if((rolling||placed)&&dice.length&&!rollSetId&&rollKey===sh+'|'+(sh==='custom'?nn:state.notation)) return true; checkpoint(); bag.active.set=null; rollSetId=null; if(sh==='custom') state.notation=nn; state.shape=sh; if(sh!=='custom') forceCustom=null; closeSheet&&closeSheet(); buildDice(); startRoll(false,true); syncUI(); save(); return true; }
function dockPlace(){ const inp=$('rollbox'); if(!inp||game||!bag) return; const v=inp.value.trim(); if(!v) return; const named=setNamed(v);
  if(named){ if(lobbyHold()){ lobbyOff(); setPane('table'); } inp.value=''; inp.classList.remove('bad'); inp.title=DOCK_TIP; rollHist.stop(); const r=setOps.open(named.id); if(r!==false){ dockFail(inp,null); rollHist.push(named.name); syncDock(); } return; }
  if(parseNotation(v,true).error) return; if(lobbyHold()){ lobbyOff(); setPane('table'); } tablePlace(v); syncDock(); }
let boxAtFocus='', rollPress=false, blurNoPlace=false;
document.addEventListener('focusin',e=>{ if(e.target&&e.target.id==='rollbox') boxAtFocus=e.target.value; });
document.addEventListener('pointerdown',e=>{ rollPress=!!(e.target&&e.target.closest&&e.target.closest('#qbar button')); },true);
document.addEventListener('focusout',e=>{ const t=e.target; if(!t||t.id!=='rollbox') return; const rel=e.relatedTarget, pressing=rollPress||blurNoPlace||(rel&&rel.closest&&rel.closest('#qbar button')); rollPress=false; if(pressing||t.value===boxAtFocus) return; boxAtFocus=t.value; dockPlace(); });   // typed formula: place on blur, unless the blur is a press on Roll / a chip (they roll or place themselves)
let qbarSig='';
/* the dock (PD-142.38 slice 2; was the quick roll bar): a formula box and the one Roll button. dockRoll is the single way to throw in roll view: the button, Enter in the box, R, a flick and a shake all call it */
const DOCK_TIP='Type dice, e.g. 4d6kh3+2, then Enter or Roll. Empty = the dice on the mat';
function dockRoll(launch=false,vel=null){ const inp=$('rollbox'), v=inp&&!game?inp.value.trim():''; if(!v){   /* PD-205: in the Story Dice lobby an empty box rolls the story dice in place on the Games tab: the look is released only by leaving Games or choosing another game (PD-191) */
    startRoll(launch||(game?rolling:placed),false,vel); return; }
  const named=!game&&bag&&setNamed(v);   // PD-198: a typed set name calls the set up (a set wins a tie with a valid formula); a set pick releases the lobby hold like the chips do, then throws the set's dice
  if(named){ inp.value=''; inp.classList.remove('bad'); inp.title=DOCK_TIP; rollHist.stop(); const r=setOps.open(named.id,{roll:true}); if(r!==false){ dockFail(inp,null); rollHist.push(named.name); syncDock(); } return; }
  if(!game&&lobbyHold()&&!parseNotation(v,true).error){ lobbyOff(); setPane('table'); }   // PD-192 B: a quick roll with a game selected but not started releases the game look and rolls the player's own dice on the Table; the selection stays, and the Games tab previews it again when reopened (PD-191)
  const err=tableRoll(v,launch,vel); dockFail(inp,err); if(!err){ rollHist.push(v); syncDock(); } }   // the text stays in the box after a roll, so a mistyped formula can be edited (PD-142.14.1.6.2)
/* PD-198: quick roll history. Up/Down in the box step through earlier formulas and set names (a draft is restored past the newest); a long press on a phone lists them. Stored in its own key, never in the bag. */
const rollHist=createRollHistory({ storage:(()=>{ try{ return localStorage; }catch{ return null; } })() });
const setNamed=v=>{ const t=v.trim().toLowerCase(); if(!t) return null; return bag.sets.find(s=>s.name===v.trim())||bag.sets.find(s=>s.name.trim().toLowerCase()===t)||null; };
let histSetting=false;
function histFill(inp,text){ histSetting=true; try{ inp.value=text; inp.dispatchEvent(new Event('input',{bubbles:true})); } finally{ histSetting=false; } try{ inp.setSelectionRange(text.length,text.length); }catch{} }
document.addEventListener('input',e=>{ if(e.target&&e.target.id==='rollbox'&&!histSetting) rollHist.stop(); },true);
function histKey(inp,e){ if(e.key!=='ArrowUp'&&e.key!=='ArrowDown') return; if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.isComposing) return;
  const r=e.key==='ArrowUp'?rollHist.older(inp.value):rollHist.newer(); if(r===null) return; e.preventDefault(); histFill(inp,r); }
function histList(inp,focus=false){ closeHistList(); const items=rollHist.entries(); if(!items.length) return; const box=el('div'); box.id='rollhist'; box.setAttribute('role','listbox'); box.setAttribute('aria-label','Recent formulas');
  const pick=t=>{ closeHistList(); rollHist.stop(); histFill(inp,t); dockFail(inp,null); if(focus) inp.focus({preventScroll:true}); };
  for(const t of items){ const b=el('button','',t); b.type='button'; b.setAttribute('role','option'); b.onclick=()=>pick(t); box.append(b); }
  box.onkeydown=e=>{ const bs=[...box.children], i=bs.indexOf(document.activeElement); if(e.key==='ArrowDown'||e.key==='ArrowUp'){ e.preventDefault(); e.stopPropagation(); bs[(i+(e.key==='ArrowDown'?1:-1)+bs.length)%bs.length].focus(); } else if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); closeHistList(); inp.focus({preventScroll:true}); } else if(e.key==='Tab') closeHistList(); };
  const st=$('stage'), q=$('qbar'); (st||document.body).append(box); box.style.bottom=Math.max(8,(st?st.clientHeight:innerHeight)-q.offsetTop+6)+'px'; if(focus) box.firstChild.focus();
  const t0=performance.now(), off=e=>{ if(e.timeStamp<t0||box.contains(e.target)||e.target.closest&&e.target.closest('.rbhist')) return; closeHistList(); }; document.addEventListener('pointerdown',off,true); box._off=off; }   // armed at once (a timer can be late on a busy frame); the press that opened the list predates it and is ignored
function closeHistList(){ const b=$('rollhist'); if(!b) return; if(b._off) document.removeEventListener('pointerdown',b._off,true); b.remove(); }
function histPress(inp){ let t=0, x=0, y=0, fired=false;
  inp.addEventListener('pointerdown',e=>{ if(e.pointerType!=='touch') return; clearTimeout(t); fired=false; x=e.clientX; y=e.clientY; t=setTimeout(()=>{ t=0; if(!rollHist.entries().length) return; const a=inp.selectionStart, b=inp.selectionEnd; if(document.activeElement===inp&&a!==b&&!(a===0&&b===inp.value.length)) return; fired=true; blurNoPlace=true; inp.blur(); blurNoPlace=false; histList(inp); },500);   // the list wins unless the player has a partial text selection in the focused box (then the native selection handles stay)
    });
  inp.addEventListener('pointermove',e=>{ if(t&&Math.hypot(e.clientX-x,e.clientY-y)>10){ clearTimeout(t); t=0; } });
  for(const n of ['pointerup','pointercancel']) inp.addEventListener(n,()=>{ clearTimeout(t); t=0; });
  inp.addEventListener('contextmenu',e=>{ if(fired||t){ e.preventDefault(); } }); }
const statHint=e=>/needs a character/.test(e)?e+". Stat names work in a character's sheet rows; in sets and the roll box use a number.":e;   /* PD-142.14.4.1.4 */
function dockFail(inp,err){ if(err) err=statHint(err);   /* PD-142.14.4.1.4: say why the box went red */
  inp.classList.toggle('bad',!!err); inp.title=err||DOCK_TIP; const q=$('qerr'); if(!q) return; q.textContent=err||''; q.hidden=!err; if(err){ q.style.bottom=Math.max(8,$('stage').clientHeight-$('qbar').offsetTop+6)+'px'; clearTimeout(dockFail.t); dockFail.t=setTimeout(()=>{ q.hidden=true; },6000); } }
function syncDock(){ const inp=$('rollbox'); if(!inp) return; const hb=$('qbar')&&$('qbar').querySelector('.rbhist'); if(hb) hb.hidden=!rollHist.entries().length; const st=rollSetId&&bag&&setOps.find(rollSetId); inp.placeholder=(state.shape==='custom'?state.notation:SHAPES[state.shape].label)+(st?' · '+st.name:''); }   // the placeholder says what is loaded
const dockTerms=(inp,base)=>{ const v=inp.value.trim()||base||'', p=v?parseNotation(v,true):{terms:[],mod:0,group:1}; if(p.error){ inp.classList.add('bad'); inp.title=p.error; return null; } inp.classList.remove('bad'); inp.title=DOCK_TIP; return p; };
function dockLoad(n,add=false,variant=null){ const inp=$('rollbox'); if(!inp) return; if(!add){ inp.classList.remove('bad'); inp.title=DOCK_TIP; inp.value='1d'+n+(variant?'~'+variant:''); formulaSync(); dockPlace(); return; } const p=dockTerms(inp); if(!p) return; const t=p.terms.find(t=>t.sides===n&&(t.variant||null)===variant&&!t.keep&&!t.reroll&&!t.design&&!t.faces); if(t) t.count++; else p.terms.push({count:1,sides:n,...(variant?{variant}:{})}); inp.value=fmtNotation(p.terms,p.mod,p.group); formulaSync(); dockPlace(); }   // PD-142.38.11: a tap REPLACES the box with one die; a double-click or long press ADDS one to the formula; it never throws
function dockAdv(mode,add=false){ const inp=$('rollbox'); if(!inp) return; const one={count:2,sides:20,keep:{mode,n:1}};   // PD-142.38.46: like the Custom set Adv/Dis chips: a tap REPLACES the box with d20adv / d20dis; double-click or long press ADDS that term to the formula (never modifies an existing die)
  if(!add){ inp.classList.remove('bad'); inp.title=DOCK_TIP; inp.value=fmtNotation([one],0,1); formulaSync(); dockPlace(); return; }
  const p=dockTerms(inp,state.shape==='custom'?state.notation:''); if(!p) return; p.terms.push(one); inp.value=fmtNotation(p.terms,p.mod,p.group); formulaSync(); dockPlace(); }
/* PD-142.38 slice 3: in a game the dock is the game's one Roll button plus the turn actions (Bank, Set aside, Cash out) and a short hint; the panel keeps picks, bids and scorecards. The conditions are the ones the panel buttons used */
function renderDock(){ const go=$('rollbtn'), act=$('dockact'), hint=$('dockhint'); if(!go||!act||!hint) return; act.replaceChildren(); hint.textContent=''; hint.classList.remove('sent'); hint.removeAttribute('title');
  { const q0=$('qbar'); if(q0) q0.classList.remove('storyq','rating'); }   // PD-186: leaving a story game (end, setup, other game) must give the one-row dock back
  if(!game||game.setup){ go.textContent='Roll'; go.disabled=false; return; }
  const S=game.state, st=GAMES.status(S,gviewer()), over=st.phase==='over', id=game.id, farkle=id==='farkle', pass=needPass(), busy=st.botTurn||pass||gameAwaiting||(rolling&&!settled);
  const btn=(txt,fn,dis,cls)=>{ const b=el('button','',txt); b.type='button'; b.disabled=!!dis; if(cls) b.dataset.act=cls; b.onclick=fn; act.append(b); return b; };
  go.title='Roll the dice (R)'; go.disabled=true; go.textContent='Roll';
  const qb=$('qbar'); if(qb) qb.classList.remove('storyq','rating');
  if(id==='story'&&!pass) return renderStoryDock(S,st,over,go,btn,hint,qb);   // PD-176: the story sentence, rating and result live in the dock so the side pane can stay closed
  if(over){ return; }
  if(pass){ hint.textContent='Pass the device'; return; }
  if(id==='liarsdice'){ const n=GAMES.rollSpec(S).slots.length; go.textContent=n>0&&st.phase==='roll'?'Roll '+n+(n>1?' dice':' die')+' under the cup':'Roll'; go.disabled=busy||st.phase!=='roll';
    hint.textContent=st.botTurn?S.players[st.player]+' is thinking…':st.phase==='reveal'?'Next round':st.phase==='roll'?'':'Bid or challenge'; return; }
  const n=GAMES.rollSpec(S).slots.length; go.disabled=!st.canRoll||busy;
  if(id==='craps'){ if(crapsHold()){ hint.textContent='Place your bets, then Ready'; btn('Ready',crapsReady,false,'ready'); } btn('Cash out',gameCashOut,betsLocked(),'cashout'); return; }
  if(id==='yahtzee'){ if(whoop) act.append(whoopBtn()); if(gpv&&!whoop) hint.textContent=(gpv.mode==='long'?'Hold ':'Double tap ')+gpv.label+(gpv.pts!=null?' ('+gpv.pts+')':'')+' to score it'; go.textContent=st.canRoll&&st.rollsUsed?'Roll '+n+(n>1?' dice':' die'):'Roll'; if(!st.canRoll&&!hint.textContent) hint.textContent='Pick a box'; return; }
  if(id==='dreidel'){ go.textContent='Spin'; go.title='Spin the dreidel (R)'; hint.textContent=st.canRoll?'':busy?'':'Game over'; return; }
  go.textContent=st.canRoll&&farkle&&st.turnTotal?'Roll '+n+(n>1?' dice':' die'):'Roll'; if(!st.canRoll) hint.textContent=farkle?'Set aside first':'Close tiles first';
  if(['farkle','pig','shipcaptain'].includes(id)) btn('Bank '+(id==='shipcaptain'?st.cargo:st.turnTotal),gameBank,!st.canBank||gameAwaiting,'bank');
  if(farkle&&st.canScore) btn(gsel.size?'Set aside '+gsel.size+(gsel.size>1?' dice':' die'):'Tap dice to set aside',()=>gameSetAside(gsel),!gsel.size||!settled,'aside'); }
const judgeLabel=n=>n&&String(n).trim()?'Judge '+String(n).trim()+"'s story":'Judge this story';   // PD-184: never a dangling "Judge 's story"
/* PD-192: one sentence in one voice for the status line, the panel and the dock; the scale is written once in the panel (storyScale) and is on the buttons */
const storyRatings=()=>game&&game.info.ratings||[];
const storyScale=()=>'Rate the story: '+storyRatings().map(r=>r.label+' '+r.points).join(' · ');
function storyRateLine(S,st){ const nm=String(S.players[st.player]||'').trim(), bots=S.bots||[], others=S.players.some((_,i)=>i!==st.player&&!bots.includes(i));
  if(st.botTurn) return (nm||'The bot')+' told a story: rate it';
  const pre=S.players.length>1&&nm?nm+': ':'';
  return others?pre+'tell it. Everyone else judges':pre+(pre?'tell it, then rate your own story':'Tell it, then rate your own story'); }
function storyOverText(S){ const res=GAMES.result(S); return S.players.length===1?'Game over: your total: '+res.ranking[0].total:'Game over: '+res.winners.map(i=>S.players[i]).join(' & ')+' win'+(res.winners.length>1?'':'s')+' with '+res.ranking[0].total; }
function storyRateBtn(r,fn,act){ const b=document.createElement('button'); b.type='button'; b.className='rbtn'; b.dataset.rate=r.id; if(act) b.dataset.act=act; b.setAttribute('aria-label',r.label+' '+r.points); b.title=r.label+' = '+r.points+' points'; b.append(Object.assign(document.createElement('b'),{textContent:r.label}),Object.assign(document.createElement('i'),{textContent:String(r.points)})); b.onclick=fn; return b; }
function renderStoryDock(S,st,over,go,btn,hint,qb){   // PD-176
  if(qb) qb.classList.add('storyq'); go.disabled=true; go.textContent='Roll';
  if(over){ hint.textContent=storyOverText(S); return; }
  const who=S.players.length>1?S.players[st.player]:'';
  if(st.phase==='rate'){
    hint.textContent=storyRateLine(S,st); hint.title=storyScale();   // the sentence itself is drawn on the mat (storyui .ssent); the scale is on the buttons
    if(qb) qb.classList.add('rating');   // PD-192: five 44 px buttons in one row; the disabled Roll steps aside while rating
    for(const r of storyRatings()) $('dockact').append(storyRateBtn(r,()=>storyRate(r.id),'rate-'+r.id)); return; }
  hint.classList.remove('sent');
  go.disabled=!st.canRoll||st.botTurn||gameAwaiting||(rolling&&!settled);
  hint.textContent=(gameMsg?'Last story '+gameMsg+' · ':'')+(st.botTurn?(st.phase==='roll'?'The bot is rolling':'The bot is arranging the dice'):st.phase==='roll'?'Roll the dice':'Put the dice in story order'); }
function renderQBar(){ const bar=$('qbar'), chips=$('dicechips'); if(!bag||!bar) return; const sig=bag.sets.map(s=>s.id+'|'+s.name).join('\n'); if(sig===qbarSig&&bar.firstChild){ bar.hidden=false; syncDock(); return; } qbarSig=sig;
  const old=$('rollbox'), inp=el('input'); inp.id='rollbox'; inp.type='text'; inp.spellcheck=false; inp.value=old?old.value:''; inp.setAttribute('aria-label','Roll a formula'); inp.enterKeyHint='done'; inp.setAttribute('autocapitalize','off'); inp.setAttribute('autocomplete','off'); inp.title=DOCK_TIP;
  inp.onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter'){ closeHistList(); dockRoll(); } else if(e.key==='Escape'&&$('rollhist')) closeHistList(); else histKey(inp,e); }; histPress(inp); inp.oninput=()=>dockFail(inp,null);
  inp.onfocus=()=>{ inp.select(); setTimeout(()=>inp.select(),0); inp.dataset.fresh='1'; }; inp.onmouseup=e=>{ if(inp.dataset.fresh){ e.preventDefault(); delete inp.dataset.fresh; } }; inp.onblur=()=>{ delete inp.dataset.fresh; };   // focus selects all, so typing overwrites; the next click places the cursor
  const go=el('button','','Roll'); go.id='rollbtn'; go.type='button'; go.title='Roll the dice (R)'; let goTouch=false; go.onpointerdown=e=>{ goTouch=e.pointerType==='touch'; }; go.onmousedown=e=>e.preventDefault(); go.onclick=()=>{ dockRoll(); if(goTouch){ goTouch=false; inp.blur(); } };   // touch: Roll also closes the keyboard (PD-142.14.1.6.3); with a mouse it keeps the box focused   // pressing Roll must not blur the box: it would shrink and the button would slide out from under the finger
  const hb=el('button','rbhist'); hb.type='button'; hb.setAttribute('aria-label','Formula history'); hb.title='History (Up/Down)'; hb.hidden=true; hb.setAttribute('aria-haspopup','listbox'); hb.innerHTML='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>'; hb.onmousedown=e=>e.preventDefault(); hb.onclick=()=>{ if($('rollhist')) closeHistList(); else histList(inp,true); };   // PD-198: a visible way in; the box keeps its focus on press, like Roll
  const wrap=el('span','rbwrap'); wrap.append(inp,hb);
  const dh=el('span','dhint'); dh.id='dockhint'; const da=el('span','dact'); da.id='dockact'; bar.replaceChildren(wrap,dh,da,go); bar.hidden=false;
  const mk=()=>{ const kids=[]; for(const n of [4,6,8,10,12,20,100]){ const b=el('button','',dieName(n)); b.type='button'; b.title='Tap: roll box = one '+dieName(n)+'. Double-click or long press: add one'; b.dataset.die=n; tapOrAdd(b,{single:()=>dockLoad(n,false),add:()=>dockLoad(n,true),snap:()=>$('rollbox').value,restore:v=>{ $('rollbox').value=v; }});
    kids.push(b); }
  for(const [m,t,tip] of [['h','Adv','Advantage: 2d20, keep the highest'],['l','Dis','Disadvantage: 2d20, keep the lowest']]){ const b=el('button','',t); b.type='button'; b.title=tip+'. Tap: roll box = d20'+(m==='h'?'adv':'dis')+'. Double-click or long press: add it'; b.dataset.adv=m; tapOrAdd(b,{single:()=>dockAdv(m,false),add:()=>dockAdv(m,true),snap:()=>$('rollbox').value,restore:v=>{ $('rollbox').value=v; }}); kids.push(b); }
  { const b=el('button','secretchip','Secret'); b.type='button'; b.dataset.secret='1'; b.setAttribute('aria-pressed',secretArmed); b.classList.toggle('on',secretArmed); b.title='Secret: the next roll is kept off the shared log and out of copies and bag files'; b.onclick=()=>{ secretArmed=!secretArmed; syncSecret(); }; kids.push(b); }   // per roll; a DM screen (hide everything until revealed) can build on isSecret later
  if(bag.sets.length){ kids.push(el('span','qsep')); for(const st of bag.sets){ const b=el('button','',st.name); b.type='button'; b.title='Load '+setNotation(st); b.dataset.set=st.id; b.onclick=()=>{ const bx=$('rollbox'); if(bx){ bx.value=''; bx.classList.remove('bad'); bx.title=DOCK_TIP; } setOps.open(st.id); syncDock(); }; kids.push(b);   // PD-142.14.3.1.3: the chip replaces whatever was typed, so Roll throws the set
 } }
  return kids; };
  const dc=mk(); for(const b of dc){ b.classList.add('dchip'); b.onmousedown=e=>e.preventDefault(); }   // like Roll: a chip must not blur the box, or the box shrinks and the chip slides out from under the finger
   { const qc=el('div'); qc.id='qchips'; qc.append(...dc); bar.append(qc); }   // owner 2026-11-14: the preset chips are in the dock again (phone panel is closed in Play); they only load
  if(chips) chips.replaceChildren(...mk()); syncDock(); renderDock(); }
/* PD-142.40.1: the dock scrolls sideways with the wheel and by dragging (touch scrolls natively); a drag that moved never counts as a click */
(()=>{ const bar=$('qbar'); if(!bar) return; let dx=0, sx=0, sl=0, moved=false, id=null; const sc=()=>$('qchips');   // only the chips scroll; the box and Roll stay put (PD-142.14.3.1.2)
  bar.addEventListener('wheel',e=>{ const c=sc(); if(!c||c.scrollWidth<=c.clientWidth) return; c.scrollLeft+=e.deltaY+e.deltaX; e.preventDefault(); },{passive:false});
  bar.addEventListener('pointerdown',e=>{ const c=sc(); if(!c||e.pointerType!=='mouse'||!e.target.closest('#qchips')) return; id=e.pointerId; sx=e.clientX; sl=c.scrollLeft; moved=false; });
  bar.addEventListener('pointermove',e=>{ const c=sc(); if(!c||id!==e.pointerId) return; dx=e.clientX-sx; if(!moved&&Math.abs(dx)>5){ moved=true; c.classList.add('drag'); } if(moved) c.scrollLeft=sl-dx; });
  const end=e=>{ if(id!==e.pointerId) return; id=null; const c=sc(); if(c) c.classList.remove('drag'); };
  bar.addEventListener('pointerup',end); bar.addEventListener('pointercancel',end);
  bar.addEventListener('click',e=>{ if(moved){ e.stopPropagation(); e.preventDefault(); moved=false; } },true); })();
document.addEventListener('pointerdown',e=>{ const b=$('rollbox'); if(b&&document.activeElement===b&&!e.target.closest('#qbar')) b.blur(); },true);   // a tap anywhere outside the dock (mat, canvas) dismisses the phone keyboard (PD-142.14.1.6.3)
let quickT=0, quickClickAt=0;   // the lightning button's result: the roll panel's gold numerals, on top of everything, fading after a moment
function showQuick(name,total,items,modText,look){ if(recorder.on) recorder.noteRoll({via:'quick',n:String(name||''),total:String(total)}); { const R=$('result'); if(R) R.classList.remove('on'); }   /* the previous mat result is stale once a quick roll lands (round 6) */ const q=$('quickres'); q.replaceChildren(); if(name) q.append(el('div','qn',name)); q.append(el('div','tot',String(total))); if(look) q.append(el('div','qn look','→ '+look)); const b=el('div','stk'); b.append(rollItemsEl(items,modText)); q.append(b); q.classList.remove('on'); void q.offsetWidth; q.classList.add('on'); clearTimeout(quickT); quickT=setTimeout(()=>q.classList.remove('on'),2600); }
let secretArmed=false;
function syncSecret(){ document.querySelectorAll('[data-secret]').forEach(b=>{ b.classList.toggle('on',secretArmed); b.setAttribute('aria-pressed',secretArmed); }); }
function addLog(e){ if(!bag) return;
  if(secretArmed&&!e.note&&(e.total!==undefined||e.items)){ e={...e,secret:true}; secretArmed=false; syncSecret(); }   /* the armed roll is marked secret as it lands, then the switch resets */ bag.log.push({ts:Date.now(),...(bag.roller?{roller:bag.roller}:{}),...e}); if(bag.log.length>LOG_MAX) bag.log=bag.log.slice(-LOG_MAX); save(); renderLog(); }
setUndoLog((text,id)=>{ addLog({note:text,action:id}); },(id,text)=>{ const e=bag&&bag.log.find(x=>x.action===id); if(e) e.undone=true; addLog({note:`Undone: ${text}`}); });   /* owner 2026-12-16: every undoable change leaves a log line; the newest one can be undone from the log (with a confirm) after the toast has gone */
function logRoll(total,detail,items,modText,story,noTotal){ if(!bag) return; const rsig=[throwNo,state.shape,state.notation,total,detail||''].join('|'); if(loggedThrow&&loggedThrow.sig===rsig&&bag.log.includes(loggedThrow.entry)) return loggedThrow.look; const cx0=rollCtx&&state.shape==='custom'&&state.notation===rollCtx.notation?rollCtx:null, commitSnap=cx0&&!cx0.onResult?bagSnap():null; const st=rollSetId&&setOps.find(rollSetId)&&state.shape==='custom'&&setNotation(setOps.find(rollSetId))===state.notation?setOps.find(rollSetId):null;
  if(st) st.last={total:Number.isNaN(+total)?total:+total,at:Date.now()};
  const look=st&&st.table?lookupTable(st.table,total):null;
  const cx=rollCtx&&state.shape==='custom'&&state.notation===rollCtx.notation?rollCtx:null, reports=cx?traitReports(cx.notes,detail||''):[]; rollNotes=reports;   /* PD-142.14.40: conditions add advisory lines, never change the roll */   /* characters: a sheet roll carries its character, tags, the numbers used and what the traits did */
  addLog({set:cx?cx.label:st?st.name:null,...(st?{setId:st.id}:{}),notation:state.shape==='custom'?state.notation.replace(/(~d\d+)(?![\w])/gi,'$1 (mapped)'):state.shape==='set7'?'Standard 7':state.shape+mappedTag(SHAPES,state.shape),total:noTotal?'':String(total),detail:detail||'',...(items?{items,modText}:{}),...(story?{story}:{}),...(look?{lookup:look}:{}),...(cx?{character:cx.character,tags:cx.tags,...(reports.length?{notes:reports}:{})}:selChar()?{character:selChar().id}:{})});
  loggedThrow={sig:rsig,look,entry:bag.log.at(-1)};
  if(cx) chars.ops.event(cx.character,'roll',`${cx.label.split(' · ')[0]} ${total}${reports.length?' ('+reports.join('; ')+')':''}`,{at:bag.log.at(-1).ts,key:cx.key,detail:detail||''});
  if(cx) initFromRoll(cx.character,cx.key,total);
  if(cx) armCrit(cx.character,cx.key,detail);
  if(cx&&cx.key==='death') deathFromEntry(cx.character,bag.log.at(-1));
  if(cx&&!cx.onResult&&!cx.quiet){ backToSheet(cx.character,cx.key); { const p=$('pickup'); if(p) p.hidden=true; } if(commitSnap&&!(lastCommit&&lastCommit.ctx===cx&&lastCommit.cast)) offerCommit(`${cx.label.split(' · ')[0]} ${total}.`,commitSnap,{ctx:cx}); }
  if(cx&&cx.onResult){ const done=cx.onResult; rollCtx=null; setTimeout(()=>{ done(+total); sheetTab='characters'; openSheet(); },600); }   /* the die has settled: back to the character screen with the number */
  return look; }
let rollCtx=null, rollNotes=[];   /* characters spike stage 4: set by sheetRoll just before the dice go on the mat; logRoll uses it only while the dice on the mat are still that roll */
/* the log as plain text, oldest first, for pasting into notes (PD-142.14.1.5) */
function logText(){ const pad=n=>String(n).padStart(2,'0'); return publicLog(bag.log).map(e=>{ const t=new Date(e.ts); const head=`${t.getFullYear()}-${pad(t.getMonth()+1)}-${pad(t.getDate())} ${pad(t.getHours())}:${pad(t.getMinutes())}`;
  if(e.note) return `${head}  ${e.note}`;
  const items=e.items?e.items.map(i=>i.text).join('  ·  ')+(e.modText?'  ·  '+e.modText:''):(e.detail||'');
  return `${head}  ${e.roller?e.roller+': ':''}${e.label?e.label+' — ':''}${e.set||e.notation}${e.total===''?'':' = '+e.total}${e.lookup?' → '+e.lookup:''}${items&&items!==String(e.total)?'  ('+items+')':''}${e.story?'  [story: '+e.story+']':''}`; }).join('\n'); }
/* table lookup (PD-142.14.1.7): a set can carry a result table, one line per result: "3 Empty room", "4-8 Goblins", "9+ Boss" */
function lookupTable(table,total){ const n=+total; if(!table||!Number.isFinite(n)) return null;
  for(const line of String(table).split('\n')){ const m=line.trim().match(/^(\d+)\s*(?:[-–]\s*(\d+)|(\+))?\s*[:=\-–]?\s*(.+)$/); if(!m) continue; const lo=+m[1], hi=m[3]?Infinity:m[2]!==undefined?+m[2]:lo; if(n>=lo&&n<=hi) return m[4].trim(); }
  return null; }
/* initiative tracker (PD-142.14.1.8): rows come from roll-log entries (each roll of a group, or a single total); lives at the top of the roll log */
const initOps={
  get(){ return bag.init||(bag.init={rows:[],turn:0,round:1}); },
  setScore(row,v){ const I=this.get(), cur=I.rows[I.turn]; row.total=v; this.sorted(); I.turn=Math.max(0,cur?I.rows.indexOf(cur):0); save(); },
  sorted(){ const I=this.get(); I.rows.sort((a,b)=>b.total-a.total); return I; },   // stable: ties keep the order they were added
  add(rows){ const I=this.get(); for(const r of rows){ const c=cleanRow({...r,name:String(r.name||'Roll')}); if(c) I.rows.push(c); } this.sorted(); I.turn=Math.min(I.turn,Math.max(0,I.rows.length-1)); save(); },
  fromEntry(e){ const parts=String(e.total).split(' · ').map(Number), base=e.label||e.roller||e.set||'Roll';
    return parts.map((t,i)=>({name:parts.length>1?`${e.label||e.set||'Roll'} ${i+1}`:base,total:t,...(parts.length===1?{ts:e.ts}:{})})); },   // a single-roll row remembers its log entry (PD-142.14.1.8.1)
  next(){ const I=this.get(); if(!I.rows.length) return; { const cur=I.rows[I.turn], c=cur&&cur.cid?chars.ops.find(cur.cid):null; if(c&&c.active&&c.active['reckless-attack']){ const n={...c.active}; delete n['reckless-attack']; chars.ops.edit(c.id,{active:n}); } }   /* slice 3: turn-scoped switches (Reckless Attack) end when the tracker moves past that character */
  const t=nextTurn(I.rows,I.turn,I.round); I.turn=t.turn; I.round=t.round; save(); try{ window.dispatchEvent(new CustomEvent('pd:turn',{detail:{round:I.round,turn:I.turn,name:(I.rows[I.turn]||{}).name,cid:(I.rows[I.turn]||{}).cid||null}})); }catch(e){} },   /* PD-307 H4: the table and map hear the turn change */   // skips the defeated
  move(row,dir){ const I=this.get(), i=I.rows.indexOf(row), cur=I.rows[I.turn], j=moveTie(I.rows,i,dir); if(j<0) return false; I.turn=Math.max(0,I.rows.indexOf(cur)); save(); return true; },   // ties only: the order within a tie is the DM's call
  patch(row,p){ Object.assign(row,p); for(const k of Object.keys(row)) if(row[k]===undefined) delete row[k]; save(); },
  remove(i){ const I=this.get(); I.rows.splice(i,1); if(I.turn>i||I.turn>=I.rows.length) I.turn=Math.max(0,Math.min(I.turn-(I.turn>i?1:0),I.rows.length-1)); save(); },
  clear(){ bag.init={rows:[],turn:0,round:1}; save(); } };
/* characters: an Initiative roll from a sheet puts that character in the tracker (replacing their earlier row) */
/* death saves (docs/design/sheet-pane.md): the roll landed, so the tally moves; the same commit snapshot undoes the log line, the pips and any revive together */
function deathFromEntry(cid,e){ if(!e) return; const tot=+e.total, nat=naturalD20(e), r=chars.ops.deathSave(cid,Number.isFinite(nat)&&nat!==null?nat:tot,tot); if(r.ok){ toast('Death save: '+r.text); try{ renderSheet(); }catch{} syncStrip(); } else toast(r.errors.join('; ')); }
/* slice 3 (design 2.4): a natural 20 on a sheet attack arms a critical hit on that weapon's damage row: its dice double on the next damage roll (the modifier does not). */
const nat20=(detail,at=20)=>{ const m=String(detail||'').match(/^\d*d20[^:]*: ([^·]*)/); if(!m) return false; return m[1].split('=')[0].split('+').map(x=>x.trim()).filter(x=>x&&!x.startsWith('(')).some(x=>+(x.split('→').pop())>=at); };   /* at: the lowest die that crits (Champion: 19, then 18) */
function armCrit(cid,key,detail){ const m=/^(s?)atk:(.+)$/.exec(key||''); if(!m) return; const c=chars.ops.find(cid); if(!c) return; const at=Math.min(20,...effectsOf(c).filter(e=>e.kind==='crit'&&e.range).map(e=>e.range)); if(!nat20(detail,at)) return; const dk=(m[1]?'sdmg:':'dmg:')+m[2]; if(!sheetRolls(c,packRef()).some(r=>r.key===dk)) return; chars.ops.edit(cid,{active:{...(c.active||{}),['crit:'+dk]:true}}); try{ showNote('Critical hit: your next damage roll for this attack doubles its dice.'); }catch(e){} }
function initFromRoll(cid,key,total){ if(key!=='init'||!Number.isFinite(+total)) return; const c=chars.ops.find(cid), name=(c&&c.name)||'Character', I=initOps.get(), i=I.rows.findIndex(r=>r.name===name);
  if(i>=0) I.rows.splice(i,1); initOps.add([{name,total:+total,kind:'pc',cid}]); toast(`${name} added to initiative (${+total}). It is in the Log tab of the table pane.`);   /* PD-142.14.4.1.11: say where the tracker is */ }
/* after a sheet row has been rolled on the mat the sheet is closed: a chip brings the player back to that character's sheet */
function backToSheet(cid,key){ const c=chars.ops.find(cid); if(!c) return; let b=$('backtosheet'); if(!b){ b=el('button','btn','' ); b.id='backtosheet'; b.type='button'; ($('stage')||document.body).append(b); }   /* centred in the mat area (the stage), not the whole screen */
  b.textContent=`Back to ${c.name}`; b.hidden=false; b.onclick=()=>{ b.hidden=true; chars.go('sheet',cid); sheetTab='characters'; openSheet(); }; clearTimeout(backToSheet.t); backToSheet.t=setTimeout(()=>{ b.hidden=true; const d=$('dmgnext'); if(d) d.hidden=true; },20000);
  /* audit 2 (PD-287): an attack offers its damage roll right here, so attack then damage is two throws and no trip through the sheet */
  { let d=$('dmgnext'); const dk=key&&/^atk:/.test(key)?key.replace(/^atk:/,'dmg:'):null, row=dk?sheetRolls(c,packRef()).find(r=>r.key===dk):null;
    if(!row){ if(d) d.hidden=true; return; }
    if(!d){ d=el('button','btn',''); d.id='dmgnext'; d.type='button'; ($('stage')||document.body).append(d); }
    d.textContent=`Roll damage`; d.title=row.label; d.hidden=false; d.onclick=()=>{ d.hidden=true; b.hidden=true; sheetRoll(cid,dk,'mat'); }; b.addEventListener('click',()=>{ d.hidden=true; },{once:true}); } }
let initFormOpen=false;
/* PD-142.14.2.1.6: add a named entry by hand (scores from physical dice or another device) */
const BUILTIN_PACKS=[PACK_SRD51];
const allPacks=()=>{ let u=[]; try{ u=loadUserPacks(localStorage); }catch{} return [...BUILTIN_PACKS,...u]; };
let packsOpen=false, packMsg='';
let browseOpen=false, browseAdded='', browseSt={band:'all',kind:'',q:'',n:1};   // PD-336 monster browser state
let initOpenRow=null, lastRowHp=null;
const initLeft=()=>{ const f=document.activeElement; return !(f&&f.closest&&f.closest('.lirw,.liadd')); };   // redraw only once focus has left the tracker (a redraw per edit threw away the next click)
const redrawSoon=()=>setTimeout(()=>{ if(initLeft()) renderLog(); },0);
/* a row linked to a character on this device (cid) shows that character's HP, AC and conditions and edits them there; any other row keeps its own */
const rowChar=row=>row.cid?chars.ops.find(row.cid):null;
const rowHpOf=row=>{ const c=rowChar(row); return c&&c.hp?{max:c.hp.max,cur:c.hp.cur??c.hp.max}:row.hp||null; };
const rowAcOf=row=>{ const c=rowChar(row); return c&&typeof c.ac==='number'?c.ac:row.ac; };
const rowCondsOf=row=>{ const c=rowChar(row); return c?cleanConds(c.conditions):row.conds||[]; };
function rowDamage(row,kind,n){ const c=rowChar(row), hp=rowHpOf(row); if(!hp) return {error:'this row has no HP'};
  if(c){ const r=chars.ops.hp(c.id,kind,n); if(r.ok) lastRowHp={row,from:hp.cur}; return r.ok?{ok:true}:{error:r.errors.join('; ')}; }
  const r=rowHp(row,kind,n); if(r.error) return r; lastRowHp={row,from:r.from}; initOps.patch(row,{hp:r.row.hp,dead:r.row.dead}); return {ok:true}; }
function rowUndo(row){ if(!lastRowHp||lastRowHp.row!==row) return; const c=rowChar(row), from=lastRowHp.from; lastRowHp=null; if(c) chars.ops.hp(c.id,'set',from); else { const r=rowHp(row,'set',from); if(r.ok) initOps.patch(row,{hp:r.row.hp,dead:r.row.dead}); } }
function rowCond(row,name,on){ const c=rowChar(row); if(c) chars.ops.setCondition(c.id,name,on); else initOps.patch(row,{conds:toggleCond(row.conds,name,on)}); }
function rowDetail(row,i,I){ const d=el('div','lidet'), hp=rowHpOf(row), ac=rowAcOf(row), c=rowChar(row);
  const num=(ph,label,w)=>{ const x=el('input'); x.type='number'; x.inputMode='numeric'; x.placeholder=ph; x.setAttribute('aria-label',label); x.className='linum'; if(w) x.style.width=w; x.onkeydown=ev=>{ ev.stopPropagation(); }; return x; };
  const hr=el('div','lidr');
  if(hp){ const amt=num('amount','HP amount'); amt.classList.add('liamt'); amt.title='Type a number, then Damage, Heal or Set (Enter applies Damage)'; amt.onkeydown=ev=>{ ev.stopPropagation(); if(ev.key==='Enter'){ go('damage'); } };
    const msg=el('div','ch-hint'); const go=kind=>{ const r=rowDamage(row,kind,amt.value===''?NaN:+amt.value); if(r.error){ msg.textContent=r.error; if(!msg.isConnected) d.append(msg); } else renderLog(); };
    const b=(t,k,cls)=>{ const x=el('button','linkbtn '+(cls||''),t); x.type='button'; x.dataset.act=k; x.onclick=()=>go(k); return x; };
    hr.append(el('span','',`HP ${hp.cur}/${hp.max}`),amt,b('Damage','damage','dmg'),b('Heal','heal'),b('Set','set'));
    if(lastRowHp&&lastRowHp.row===row){ const u=el('button','linkbtn','Undo'); u.type='button'; u.dataset.act='undo'; u.onclick=()=>{ rowUndo(row); renderLog(); }; hr.append(u); } }
  else { const mx=num('max HP','Max HP'); const set=el('button','linkbtn','Add HP'); set.type='button'; set.dataset.act='addhp'; set.onclick=()=>{ const m=Math.floor(+mx.value); if(m>=1&&m<=9999){ initOps.patch(row,{hp:{max:m,cur:m}}); renderLog(); } else mx.classList.add('bad'); }; hr.append(mx,set); }
  d.append(hr);
  const ar=el('div','lidr'); const acIn=num('AC','Armor class','56px'); acIn.value=ac===undefined?'':String(ac); acIn.onchange=()=>{ const v=acIn.value===''?undefined:Math.floor(+acIn.value); if(v!==undefined&&!(v>=0&&v<=40)){ acIn.value=ac===undefined?'':String(ac); return; } if(c) chars.ops.edit(c.id,{ac:v}); else initOps.patch(row,{ac:v}); redrawSoon(); };
  ar.append(el('span','','AC'),acIn);
  const dead=el('label','lidead'), db=el('input'); db.type='checkbox'; db.checked=!!row.dead; db.setAttribute('aria-label','Defeated'); db.onchange=()=>{ initOps.patch(row,{dead:db.checked||undefined}); renderLog(); }; dead.append(db,el('span','','Defeated')); ar.append(dead);
  if(isTie(I.rows,i)){ for(const [t,dir,lab] of [['▲',-1,'Move up within the tie'],['▼',1,'Move down within the tie']]){ const m=el('button','linkbtn',t); m.type='button'; m.setAttribute('aria-label',lab); m.dataset.act=dir<0?'up':'down'; m.disabled=!(I.rows[i+dir]&&I.rows[i+dir].total===row.total); m.onclick=()=>{ initOps.move(row,dir); renderLog(); }; ar.append(m); } }
  if(row.kind!=='pc'&&!row.cid){ const pr=el('button','linkbtn','Save as preset'); pr.type='button'; pr.dataset.act='preset'; pr.onclick=()=>{ bag.monsters=savePreset(bag.monsters,{name:row.name.replace(/\s+\d+$/,''),hp:hp&&hp.max,ac}); save(); toast('Preset saved: '+row.name.replace(/\s+\d+$/,'')); renderLog(); }; ar.append(pr); }
  d.append(ar);
  { const mon=row.pk&&findMonster(allPacks(),row.pk.p,row.pk.n), atk=mon?attackRolls(mon):[];
    if(atk.length){ const ar2=el('div','lidr lidatk'); ar2.append(el('span','',mon.name+':'));
      const roll=(label,notation)=>{ const pr=parseNotation(notation); if(pr.error) return; setOps.quickOf({name:`${row.name}: ${label}`,terms:pr.terms,mod:pr.mod}); };
      for(const a of atk){ const h=el('button','linkbtn',`${a.label} ${a.hit.replace('d20','')}`); h.type='button'; h.dataset.act='hit'; h.title=`Roll ${a.hit} to hit`; h.onclick=()=>roll(a.label+' to hit',a.hit); const d=el('button','linkbtn',a.dmg+(a.type?' '+a.type:'')); d.type='button'; d.dataset.act='dmg'; d.title=`Roll ${a.dmg} damage`; d.onclick=()=>roll(a.label+' damage',a.dmg); const g=el('span','liatk'); g.append(h,d); ar2.append(g); }
      d.append(ar2); } }
  const cr=el('div','lidc'), on=rowCondsOf(row); for(const n of CONDITIONS){ const act=on.some(x=>x.toLowerCase()===n.toLowerCase()), ch=el('button','ch-chip'+(act?' trait':''),n); ch.type='button'; ch.dataset.cond=n; ch.setAttribute('aria-pressed',act); if(CONDITION_TEXT[n]) ch.title=CONDITION_TEXT[n]; ch.onclick=()=>{ rowCond(row,n,!act); renderLog(); }; cr.append(ch); }
  d.append(cr);
  { const cv=el('div','lidc licover'); cv.append(el('span','lidl','Cover:')); const cur=row.cover||0;   /* card .75: cover on the target changes the AC an attack is rolled against */
    for(const o of [{pct:0,label:'None',name:'No cover'},...COVER]){ const act=cur===o.pct, b=el('button','ch-chip'+(act?' trait':''),o.label); b.type='button'; b.dataset.cover=o.pct; b.setAttribute('aria-pressed',act); b.title=o.pct?`${o.name}: ${o.ac===null?"can't be targeted directly":'+'+o.ac+' AC and Dex saves'}`:'No cover'; b.onclick=()=>{ if(o.pct) row.cover=o.pct; else delete row.cover; save(); renderLog(); }; cv.append(b); }
    d.append(cv); }
  return d; }
let refSec='spells', refQ='', refLv='';
const REF_LABELS={spells:'Spells',weapons:'Weapons',armor:'Armor',gear:'Gear',magicItems:'Magic items',conditions:'Conditions'};
function refLine(sec,r){ if(sec==='spells') return `${r.level?`Level ${r.level}`:'Cantrip'} ${r.school||''}${r.ritual?' (ritual)':''}${r.concentration?' · concentration':''}`; if(sec==='weapons') return [r.category,r.damage&&`${r.damage} ${r.damageType||''}`.trim(),r.cost].filter(Boolean).join(' · '); if(sec==='armor') return [r.category,`AC ${r.ac||'?'}`,r.cost].filter(Boolean).join(' · '); if(sec==='gear') return [r.cost,r.weight].filter(Boolean).join(' · '); if(sec==='magicItems') return [r.type,r.rarity,r.attunement&&'attunement'].filter(Boolean).join(' · '); return ''; }
function refDetail(sec,r){ const d=el('div','lirefd'); const add=(k,v)=>{ if(v){ const l=el('div','',''); const b=el('b','',k+': '); l.append(b,document.createTextNode(v)); d.append(l); } };
  if(sec==='spells'){ add('Casting time',r.castingTime); add('Range',r.range); add('Components',r.components); add('Duration',r.duration); add('Classes',(r.classes||[]).join(', ')); }
  if(sec==='weapons'){ add('Cost',r.cost); add('Weight',r.weight); add('Damage',`${r.damage||''} ${r.damageType||''}`.trim()); add('Properties',r.properties); }
  if(sec==='armor'){ add('Cost',r.cost); add('AC',r.ac); add('Strength',r.strength); add('Stealth',r.stealth); add('Weight',r.weight); }
  if(sec==='gear'){ add('Cost',r.cost); add('Weight',r.weight); }
  if(r.text) d.append(el('p','',r.text)); if(r.rules) for(const t of r.rules) d.append(el('p','',t)); if(r.higher) add('At higher levels',r.higher); return d; }
function refSearchBox(){ const w=el('div','liref'); w.id='liref';
  const sel=el('select'); sel.id='lirefsec'; sel.setAttribute('aria-label','Reference table'); for(const [k,v] of Object.entries(REF_LABELS)){ const o=el('option','',v); o.value=k; if(k===refSec) o.selected=true; sel.append(o); }
  const q=el('input'); q.type='text'; q.id='lirefq'; q.placeholder='Search spells, items, rules'; q.setAttribute('aria-label','Search reference'); q.value=refQ; q.onkeydown=ev=>ev.stopPropagation();
  const lv=el('select'); lv.id='lireflv'; lv.setAttribute('aria-label','Spell level'); for(const [v,t] of [['','Any level'],['0','Cantrip'],...[1,2,3,4,5,6,7,8,9].map(n=>[String(n),`Level ${n}`])]){ const o=el('option','',t); o.value=v; if(v===refLv) o.selected=true; lv.append(o); } lv.hidden=refSec!=='spells';
  const res=el('div','lires lirefres');
  const show=()=>{ res.replaceChildren(); refQ=q.value; refLv=lv.value; lv.hidden=refSec!=='spells';
    const packs=allPacks(); let hits;
    if(refSec==='conditions'){ const t=refQ.trim().toLowerCase(); hits=[]; for(const p of packs) for(const c of p.conditions||[]) if(!t||c.name.toLowerCase().includes(t)) hits.push({pack:p.id,entry:c}); hits=hits.slice(0,16); }
    else hits=searchRef(packs,refSec,refQ,{level:refLv,limit:16});
    if(!hits.length&&(refQ||refLv)){ res.append(el('small','','Nothing found')); return; }
    for(const h of hits){ const dt=el('details','lirefitem'), sm=el('summary','',''); sm.append(el('b','',h.entry.name),document.createTextNode(' '+refLine(refSec,h.entry))); dt.dataset.ref=h.entry.name; dt.append(sm); dt.addEventListener('toggle',()=>{ if(dt.open&&!dt.querySelector('.lirefd')) dt.append(refDetail(refSec,h.entry)); }); res.append(dt); } };
  sel.onchange=()=>{ refSec=sel.value; show(); }; q.oninput=show; lv.onchange=show; const row=el('div','lia1'); row.append(sel,lv); w.append(row,q,res); if(refQ||refLv||refSec!=='spells') show(); return w; }
function packsPanel(){ const d=el('div','lipacks'); d.id='lipackspanel';
  for(const p of allPacks()){ const w=el('div','lipack'), t=el('b','',p.name); const meta=el('small','',`${[['monsters','monsters'],['spells','spells'],['weapons','weapons'],['armor','armor'],['gear','gear items'],['magicItems','magic items']].filter(([k])=>(p[k]||[]).length).map(([k,n])=>`${p[k].length} ${n}`).join(' · ')||'rules'} · ${p.license.name}${p.license.redistributable?'':' · not for redistribution'}`); w.append(t,meta); if(p.license.attribution){ const at=el('small','liattr',p.license.attribution); w.append(at); }
    if(!BUILTIN_PACKS.some(b=>b.id===p.id)){ const rm=el('button','linkbtn','Remove'); rm.type='button'; rm.dataset.act='rmpack'; rm.onclick=()=>{ try{ removeUserPack(localStorage,p.id); }catch{} packMsg=''; renderLog(); }; w.append(rm); } d.append(w); }
  d.append(refSearchBox());
  const file=el('input'); file.type='file'; file.accept='application/json,.json'; file.id='lipackfile'; file.hidden=true;
  file.onchange=async()=>{ const f=file.files&&file.files[0]; if(!f) return; try{ const r=normalizePack(JSON.parse(await f.text())); if(r.error) packMsg=r.error; else { const sv=saveUserPack(localStorage,r.pack,BUILTIN_PACKS.map(b=>b.id)); packMsg=sv.error||`Added ${r.pack.name}${r.dropped.length?` (${r.dropped.length} entries skipped)`:''}${r.pack.license.redistributable?'':'. Its licence does not allow redistribution: it stays on this device.'}`; } }catch{ packMsg='That file is not valid JSON'; } renderLog(); };
  const imp=el('button','linkbtn','Import pack file…'); imp.type='button'; imp.onclick=()=>file.click(); d.append(imp,file);
  if(packMsg){ const m=el('div','ch-hint',packMsg); m.setAttribute('role','status'); d.append(m); }
  const hint=el('small','','Packs hold monsters, spells, items and rules text with their licence. Pretty Dice ships only a pack it may redistribute; yours stay on this device. How to make one: docs/packs/FORMAT.md.'); d.append(hint); return d; }
function initAddForm(){ const f=el('div','liadd'), mk=(type,ph,label,cls)=>{ const x=el('input',cls||''); x.type=type; if(type==='number') x.inputMode='numeric'; x.placeholder=ph; x.setAttribute('aria-label',label); return x; };
  const n=mk('text','Name','Initiative entry name'), sc=mk('number','Score','Initiative score'), cnt=mk('number','×','How many','linum'), hp=mk('number','HP','Hit points','linum'), ac=mk('number','AC','Armor class','linum'), md=mk('number','+init','Initiative modifier (rolls d20 + this when Score is empty)','linum'); n.maxLength=30;
  const ok=el('button','linkbtn','Add'); ok.type='button'; ok.id='liaddgo';
  const go=()=>{ let name=n.value.trim(), count=cnt.value; const m=/^(.*?)\s*[x×]\s*(\d+)$/i.exec(name); if(m&&count===''){ name=m[1]; count=m[2]; }   // "Goblin x3" works too
    const hasScore=sc.value!==''&&Number.isFinite(+sc.value), hasMod=md.value!==''&&Number.isFinite(+md.value);
    if(!hasScore&&!hasMod){ sc.classList.add('bad'); sc.focus(); return; }
    const rows=groupRows({pk:picked,name:name||'Entry',count,score:hasScore?sc.value:undefined,mod:hasMod?+md.value:0,hp:hp.value===''?undefined:+hp.value,ac:ac.value===''?undefined:+ac.value},()=>rng());
    if(rows.length===1&&!rows[0].cid){ const nm=String(rows[0].name||'').trim().toLowerCase(), hit=nm?chars.ops.list().filter(c=>String(c.name).trim().toLowerCase()===nm):[]; if(hit.length===1){ rows[0].cid=hit[0].id; rows[0].kind='pc'; } }   /* 5.1 playtest: a PC typed by hand is linked to the one character with that name, so tracker damage reaches the sheet */
    initOps.add(rows); initFormOpen=true; renderLog(); const nn=document.querySelector('#logpanel .liadd input'); if(nn) nn.focus(); };
  for(const i of [n,sc,cnt,hp,ac,md]){ i.onkeydown=ev=>{ ev.stopPropagation(); if(ev.key==='Enter') go(); }; i.oninput=()=>sc.classList.remove('bad'); }
  ok.onclick=go; const done=el('button','linkbtn','Done'); done.type='button'; done.onclick=()=>{ initFormOpen=false; renderLog(); };
  const pre=el('div','lipre'); for(const p of (bag.monsters||[])){ const b=el('button','ch-chip',p.name+(p.hp?` · ${p.hp}`:'')); b.type='button'; b.dataset.preset=p.name; b.title='Fill the form from this preset'; b.onclick=()=>{ n.value=p.name; hp.value=p.hp??''; ac.value=p.ac??''; md.value=p.mod??''; cnt.value=cnt.value||''; sc.value=''; sc.classList.remove('bad'); n.focus(); }; const x=el('button','linkbtn','✕'); x.type='button'; x.setAttribute('aria-label','Delete preset '+p.name); x.onclick=()=>{ bag.monsters=(bag.monsters||[]).filter(q=>q!==p); if(!bag.monsters.length) delete bag.monsters; save(); renderLog(); }; const w=el('span','liprew'); w.append(b,x); pre.append(w); }
  const sv=el('button','linkbtn','Save preset'); sv.type='button'; sv.id='lipresave'; sv.title='Keep this name, HP, AC and modifier for next time'; sv.onclick=()=>{ if(!n.value.trim()) return; bag.monsters=savePreset(bag.monsters,{name:n.value.replace(/\s*[x×]\s*\d+$/i,''),hp:hp.value===''?undefined:+hp.value,ac:ac.value===''?undefined:+ac.value,mod:md.value===''?undefined:+md.value}); save(); initFormOpen=true; renderLog(); };
  let picked=null;
  const q=mk('text','Search monsters in packs (spells: use Packs)','Search packs'); q.id='lipacksearch'; const res=el('div','lires');
  const showRes=()=>{ res.replaceChildren(); { const t=q.value.trim(); if(t&&!searchMonsters(allPacks(),t,1).length){ const e=el('small','lino','No monster matches "'+t+'". Spells, weapons, items and conditions are searched under Packs.'); e.id='lipacknone'; const op=el('button','linkbtn','Open Packs'); op.type='button'; op.id='lipackopen'; op.onclick=()=>{ packsOpen=true; initFormOpen=true; renderLog(); const rq=document.getElementById('lirefq'); if(rq){ rq.value=q.value; rq.dispatchEvent(new Event('input')); rq.focus(); } }; /* PD-142.14.16: from the empty message straight to the reference search with the same words */ e.append(' ',op); res.append(e); } } for(const h of searchMonsters(allPacks(),q.value,8)){ const m=h.monster, b=el('button','linkbtn',`${m.name} · CR ${m.cr||'?'} · AC ${m.ac} · HP ${m.hp}`); b.type='button'; b.dataset.monster=m.name; b.onclick=()=>{ const f=monsterForm(h.pack,m); n.value=f.name; hp.value=f.hp; ac.value=f.ac; md.value=f.mod; picked=f.pk; sc.value=''; q.value=''; res.replaceChildren(); (cnt.value===''?cnt:sc).focus(); }; res.append(b); } };
  q.oninput=showRes; q.onkeydown=ev=>{ ev.stopPropagation(); }; n.addEventListener('input',()=>{ picked=null; });
  const pk=el('button','linkbtn','Packs'); pk.type='button'; pk.id='lipacks'; pk.setAttribute('aria-expanded',packsOpen); pk.onclick=()=>{ packsOpen=!packsOpen; initFormOpen=true; renderLog(); };
  const bw=el('button','linkbtn','Browse'); bw.type='button'; bw.id='librowse'; bw.setAttribute('aria-expanded',browseOpen); bw.title='Pick monsters from the tables by challenge rating and add them in one tap (PD-336)'; bw.onclick=()=>{ browseOpen=!browseOpen; initFormOpen=true; renderLog(); };
  const browsePanel=()=>{ const w=el('div','libr'); w.id='libpanel'; const band=el('select'); band.setAttribute('aria-label','Challenge band'); for(const b of BANDS){ const o=el('option','',b.label); o.value=b.id; if(b.id===browseSt.band) o.selected=true; band.append(o); }
    const kd=el('select'); kd.setAttribute('aria-label','Monster kind'); { const o=el('option','','Any kind'); o.value=''; kd.append(o); } for(const k of monsterKinds(allPacks())){ const o=el('option','',k[0].toUpperCase()+k.slice(1)); o.value=k; if(k===browseSt.kind) o.selected=true; kd.append(o); }
    const nm=mk('text','Filter by name','Filter monsters by name'); nm.value=browseSt.q; const ct=mk('number','How many to add','How many to add'); ct.min='1'; ct.max='20'; ct.value=browseSt.n; ct.className='libn'; const lst=el('div','libl'); lst.setAttribute('role','list');
    const draw=()=>{ lst.replaceChildren(); const hits=browseMonsters(allPacks(),browseSt); if(!hits.length){ lst.append(el('small','lino','No monster matches those filters.')); return; } for(const h of hits){ const m=h.monster, b=el('button','linkbtn',`+ ${m.name} · CR ${m.cr||'?'} · AC ${m.ac} · HP ${m.hp}`); b.type='button'; b.dataset.addmonster=m.name; b.title='Add '+(browseSt.n>1?browseSt.n+' of ':'')+m.name+' to the initiative'; b.onclick=()=>{ const f=monsterForm(h.pack,m); initOps.add(groupRows({pk:f.pk,name:f.name,count:browseSt.n,mod:f.mod,hp:f.hp,ac:f.ac,kind:'monster'},()=>rng())); initFormOpen=true; browseAdded=`Added ${browseSt.n>1?browseSt.n+' ':''}${m.name}.`; renderLog(); }; lst.append(b); } };
    band.onchange=()=>{ browseSt.band=band.value; draw(); }; kd.onchange=()=>{ browseSt.kind=kd.value; draw(); }; nm.oninput=()=>{ browseSt.q=nm.value; draw(); }; nm.onkeydown=ev=>ev.stopPropagation(); ct.onkeydown=ev=>ev.stopPropagation(); ct.oninput=()=>{ browseSt.n=Math.max(1,Math.min(20,Math.floor(+ct.value)||1)); };
    const top=el('div','lia1'); top.append(band,kd); const mid=el('div','lia1'); mid.append(nm,ct); w.append(top,mid); if(browseAdded){ const a=el('small','libadded',browseAdded); a.setAttribute('role','status'); w.append(a); browseAdded=''; } w.append(lst); draw(); return w; };
  const r0=el('div','lia1'); r0.append(q,bw,pk);
  const bpanel=browseOpen?browsePanel():null;
  const panel=packsOpen?packsPanel():null;
  const r1=el('div','lia1'); r1.append(n,sc); const r2=el('div','lia2'); r2.append(cnt,hp,ac,md); const r3=el('div','lia3'); r3.append(ok,sv,done);
  f.append(r0,res,...(bpanel?[bpanel]:[]),...(panel?[panel]:[]),...(pre.children.length?[pre]:[]),r1,r2,r3); return f; }
const initCompact=()=>{ try{ return localStorage.getItem('prettydice.initCompact')==='1'; }catch{ return false; } };
/** The natural d20 of a log entry when it is a single d20 (or a kept die of advantage), else null. */
const naturalD20=e=>{ const it=(e.items||[]).find(x=>x.sides===20); if(!it) return null; const t=String(it.text||''), k=t.split('→')[1]; const nums=((k!==undefined?k:t.split(':')[1])||'').match(/\d+/g); return nums&&nums.length===1?+nums[0]:null; };
function renderInit(p){ let I=bag.init;
  if((!I||!I.rows.length)&&!initFormOpen){ const a=el('button','linkbtn liopen','+ Initiative: add a name and score'); a.type='button'; a.onclick=()=>{ initFormOpen=true; renderLog(); const nn=document.querySelector('#logpanel .liadd input'); if(nn) nn.focus(); }; p.append(a); return; }
  I=initOps.get(); if(initOpenRow&&!I.rows.includes(initOpenRow)) initOpenRow=null;
  const box=el('div','linit'), h=el('div','lih'); h.append(el('span','',`Initiative · round ${I.round}`));
  const cm=el('button','linkbtn','Compact'); cm.type='button'; cm.dataset.act='compact'; cm.setAttribute('aria-pressed',initCompact()); cm.title='One line per row: hides AC and condition chips (PD-142.14.33)'; cm.onclick=()=>{ try{ localStorage.setItem('prettydice.initCompact',initCompact()?'':'1'); }catch{} renderLog(); }; if(initCompact()) box.classList.add('compact');
  const nx=el('button','linkbtn','Next'); nx.type='button'; nx.onclick=()=>{ initOps.next(); renderLog(); }; const cl=el('button','linkbtn','Clear'); cl.type='button'; cl.onclick=()=>{ const before=structuredClone(initOps.get()); initOps.clear(); if(before&&before.rows&&before.rows.length) offerUndo('Initiative cleared.',()=>{ bag.init=before; save(); renderLog(); }); renderLog(); };   /* round 14: Clear had no way back */ const r=el('span','lhr'); const cu=el('button','linkbtn','Current ▸'); cu.type='button'; cu.dataset.act='current'; cu.title='Look up whose turn it is (g)'; cu.onclick=()=>{ const w=I.rows[I.turn]||I.rows[0]; if(w) openLookup({name:w.name}); }; r.append(cu,cm,nx,cl); h.append(r); box.append(h);
  I.rows.forEach((row,i)=>{ const w=el('div','lirw'), dk=(w.dataset.key='init/'+i), d=el('div','lir'+(i===I.turn?' now':'')+(row.dead?' dead':'')), n=el('input'); n.type='text'; n.maxLength=30; n.value=row.name; n.setAttribute('aria-label','Initiative name'); n.onkeydown=ev=>{ ev.stopPropagation(); if(ev.key==='Enter') n.blur(); }; n.onchange=()=>{ row.name=n.value.trim().slice(0,30)||row.name; const le=row.ts&&bag.log.find(x=>x.ts===row.ts); if(le) le.label=row.name; save(); redrawSoon(); };   // the new name becomes the roll's label in the log, and stays when the row is deleted (PD-142.14.1.8.1); redraw only once focus has left the rows (round 6/7: a redraw per rename lost the next click)
    const x=el('button','linkbtn','✕'); x.type='button'; x.setAttribute('aria-label','Remove from initiative'); x.onclick=()=>{ const I0=initOps.get(), gone=structuredClone(I0.rows[i]), turn0=I0.turn; initOps.remove(i); offerUndo(`${gone.name} removed from initiative.`,()=>{ const I=initOps.get(); I.rows.splice(Math.min(i,I.rows.length),0,gone); I.turn=turn0; save(); renderLog(); }); renderLog(); }; const sc=el('input','liscore'); sc.type='number'; sc.inputMode='numeric'; sc.value=String(row.total); sc.setAttribute('aria-label','Initiative score'); sc.onkeydown=ev=>{ ev.stopPropagation(); if(ev.key==='Enter') sc.blur(); };
    sc.onchange=()=>{ if(sc.value===''||!Number.isFinite(+sc.value)){ sc.value=String(row.total); return; } initOps.setScore(row,+sc.value); redrawSoon(); };   // a typed score replaces a rolled one (round 7: the table agrees a number, the row follows)
    const hp=rowHpOf(row), ac=rowAcOf(row), conds=rowCondsOf(row), chips=[];
    if(isTie(I.rows,i)) chips.push(Object.assign(el('small','litie','tie'),{title:'Same score as a neighbour: open the row to set the order'}));
    if(row.dead) chips.push(Object.assign(el('small','lidown','Down'),{title:'Defeated: at 0 HP'}));
    if(hp){ const c=el('small','lihp'+(hp.cur<=hp.max/4?' low':''),`${hp.cur}/${hp.max}`); c.title='Hit points'; chips.push(c); }
    if(ac!==undefined){ const c=el('small','liac','AC '+ac); chips.push(c); }
    { const cv=coverOf(row); if(cv){ const c=el('small','licond licover',cv.name.toLowerCase()); c.title='Cover: '+(cv.ac===null?'cannot be targeted':'+'+cv.ac+' AC'); chips.push(c); } }   /* round 14: cover shows on the collapsed row */
    for(const k of conds.slice(0,3)){ const c=el('small','licond',k); if(CONDITION_TEXT[k]) c.title=CONDITION_TEXT[k]; chips.push(c); } if(conds.length>3) chips.push(el('small','licond','+'+(conds.length-3)));
    const open=el('button','linkbtn liopenrow',initOpenRow===row?'▴':'▾'); open.type='button'; open.setAttribute('aria-label','Details for '+row.name); open.setAttribute('aria-expanded',initOpenRow===row); open.onclick=()=>{ initOpenRow=initOpenRow===row?null:row; renderLog(); };
    const th=charThumb(row.cid); const lk=el('button','linkbtn lilook','🔍'); lk.type='button'; lk.setAttribute('aria-label','Look up '+row.name); lk.title='Look up in the Sheet tab'; lk.onclick=()=>openLookup({name:row.name});
    d.append(sc,...(th?[th]:[]),n,...chips,lk,open,x); w.append(d); if(initOpenRow===row) w.append(rowDetail(row,i,I)); box.append(w); });
  if(initFormOpen) box.append(initAddForm()); else { const a=el('button','linkbtn liopen','+ Add by hand'); a.type='button'; a.onclick=()=>{ initFormOpen=true; renderLog(); const nn=document.querySelector('#logpanel .liadd input'); if(nn) nn.focus(); }; box.append(a); }
  p.append(box); }
function toast(msg){ const t=$('toast'); if(!t) return; t.textContent=msg; t.hidden=false; clearTimeout(toast.t); toast.t=setTimeout(()=>{ t.hidden=true; },2600); }
function logFlash(btn,txt){ const old=btn.textContent; btn.textContent=txt; setTimeout(()=>{ btn.textContent=old; },1500); toast(txt==='Copied'?'Roll log copied to the clipboard':txt==='Use Save'?'Copy is blocked here: use Save':txt); }
function renderLog(){ const p=$('logpanel'); if(lookup&&lookup.find===undefined&&$('lookup')&&!$('lookup').hidden) drawLookup(); if(p.hidden||!bag) return; p.replaceChildren();
  const h=el('div','lh'); h.append(el('span','',`Roll log · ${bag.log.length}`)); const c=el('button','linkbtn','Clear'); c.type='button'; c.disabled=!bag.log.length; c.onclick=()=>{ const before=bag.log.slice(); bag.log=[]; save(); renderLog(); if(before.length) offerUndo('Roll log cleared.',()=>{ bag.log=before; save(); renderLog(); },12000,true); };   /* audit 2 (PD-290): the tracker Clear had an Undo, this one did not */ const x=el('button','linkbtn','✕'); x.type='button'; x.setAttribute('aria-label','Close the roll log'); x.onclick=()=>{ setPane('table'); }; const cp=el('button','linkbtn','Copy'); cp.type='button'; cp.disabled=!bag.log.length; cp.title='Copy the roll log as plain text';
  cp.onclick=async()=>{ const txt=logText(); try{ await navigator.clipboard.writeText(txt); logFlash(cp,'Copied'); }catch{ const ta=el('textarea'); ta.value=txt; ta.style.cssText='position:fixed;opacity:0'; document.body.append(ta); ta.select(); let ok=false; try{ ok=document.execCommand('copy'); }catch{} ta.remove(); logFlash(cp,ok?'Copied':'Use Save'); } window.__lastLogCopy=txt; };
  const sv=el('button','linkbtn','Save'); sv.type='button'; sv.disabled=!bag.log.length; sv.title='Save the roll log as a .txt file';
  sv.onclick=()=>{ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([logText()+'\n'],{type:'text/plain'})); a.download=(bag.name||'dice').replace(/[^\w.-]+/g,'_')+'-roll-log.txt'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000); };
  const rt=el('span','lhr'); rt.append(cp,sv,c,x); h.append(rt); p.append(h);
  { const who=el('div','lwho'), li=el('input'); li.type='text'; li.maxLength=24; { const sc=selChar(); li.placeholder=sc?`Rolling as ${sc.name} (selected character)`:'Who is rolling? (optional)'; } li.value=bag.roller||''; li.setAttribute('aria-label','Roller name'); li.onkeydown=ev=>ev.stopPropagation(); li.onchange=()=>{ bag.roller=li.value.trim().slice(0,24); save(); }; who.append(li); p.append(who); }
  renderInit(p);
  if(!bag.log.length) p.append(el('div','setempty','No rolls yet.'));
  let _ln=0; for(const e of bag.log.slice(-60).reverse()){ const d=el('div','le'), dkey=(d.dataset.key='log/-'+(++_ln)), t=new Date(e.ts), body=el('div','lb'), head=el('div','lt');
    const cu=lastCommit&&!lastCommit.cast&&lastCommit.entry===e&&e===bag.log.at(-1)?commitUndoLink():null;   // only while nothing was logged after it: the undo puts the whole log back
    if(e.note){ d.className='le note'; d.append(el('small','tm',`${String(t.getHours()).padStart(2,'0')}:${String(t.getMinutes()).padStart(2,'0')}`),el('span','lnote',e.note));
      if(e.action){ const live=liveUndoId()===e.action; if(e.undone) d.append(el('small','lundone',' · undone')); else if(live){ const u=el('button','linkbtn lundo','Undo…'); u.type='button'; u.dataset.act='log-undo'; u.title='Take this change back (asks first)';
          u.onclick=()=>{ const ask=el('span','lundoask'); const yes=el('button','linkbtn','Yes, undo'); yes.type='button'; yes.dataset.act='log-undo-yes'; yes.onclick=()=>{ undoById(e.action); }; const no=el('button','linkbtn','Keep'); no.type='button'; no.onclick=()=>renderLog(); ask.append(el('small','',' Undo this change? '),yes,no); u.replaceWith(ask); };
          d.append(u); } }
      if(cu) d.append(cu); p.append(d); continue; }   // PD-142.14.3.1.15: audit lines (a peek at a cup) carry no roll
    head.append(el('small','tm',`${String(t.getHours()).padStart(2,'0')}:${String(t.getMinutes()).padStart(2,'0')}`),el('span','ttl',`${e.set||e.notation}${e.quick?' ⚡':''}`));
    { const th=charThumb(e.character); if(th){ if(e.roller||!(e.character&&chars&&chars.ops.find(e.character))) head.prepend(th); else head._chip=th; } }   /* round 10: with the character's name link on the line, the chip goes beside the name */
    { const rr=/r<?=?(\d+)/.exec(String(e.set||e.notation||'')); if(rr){ const tt=head.querySelector('.ttl'); if(tt&&!tt.title) tt.title=`r${rr[1]}: a die that shows ${rr[1]} is rolled again (a reroll, for example the halfling Lucky trait)`; } }   /* PD-142.14.34: 1d20r1 explained */
    if(isSecret(e)){ const sb=el('small','lisec','secret'); sb.title='Secret roll: only on this device. It is left out of copies and bag files.'; head.append(sb); }
    { const lb=el('button','lbl',e.label||'+ label'); lb.type='button'; lb.title='Name this roll (attack, damage, check...)'; if(!e.label) lb.classList.add('empty');
      lb.onclick=()=>{ const i=el('input','lbi'); i.type='text'; i.maxLength=30; i.value=e.label||''; i.setAttribute('aria-label','Roll label'); let done=false; const fin=ok=>{ if(done) return; done=true; if(ok){ const v=i.value.trim().slice(0,30); if(v) e.label=v; else delete e.label; save(); } renderLog(); }; i.onkeydown=ev=>{ ev.stopPropagation(); if(ev.key==='Enter') fin(true); else if(ev.key==='Escape') fin(false); }; i.onblur=()=>fin(true); lb.replaceWith(i); i.focus(); i.select(); };
      head.append(lb); { const cr=bag.init&&bag.init.rows.find(r0=>r0.name&&String(e.label||e.set||'').startsWith(r0.name+':')); if(cr){ const w=el('small','who go',cr.name); w.setAttribute('role','link'); w.tabIndex=0; w.title='Look up '+cr.name; const go=()=>openLookup({name:cr.name}); w.onclick=go; w.onkeydown=ev=>{ if(ev.key==='Enter'||ev.key===' '){ ev.preventDefault(); go(); } }; head.append(w); } }
      if(e.roller) head.append(el('small','who',e.roller)); else { const cc=e.character&&chars&&chars.ops.find(e.character); if(cc){ const w=el('small','who go',cc.name); w.setAttribute('role','link'); w.tabIndex=0; w.title=`Open ${cc.name}'s sheet`; const go=()=>{ chars.go('sheet',cc.id); sheetTab='characters'; openSheet(); requestAnimationFrame(()=>{ for(let n=$('charlist');n&&n!==document.body;n=n.parentElement) n.scrollTop=0; }); };   /* round 11: the sheet opens at its top, not where it was left */ w.onclick=go; w.onkeydown=ev=>{ if(ev.key==='Enter'||ev.key===' '){ ev.preventDefault(); go(); } }; if(head._chip) w.prepend(head._chip); head.append(w); } }   /* tester comment: the name links to the sheet */ }   /* PD-142.14.34: the character's name on the line, not only in the chip's tooltip */
    { const sid=e.set&&((e.setId&&setOps.find(e.setId))||bag.sets.find(x=>x.name===e.set)||{}).id; if(sid){ const tt=head.querySelector('.ttl'); tt.classList.add('go'); tt.title='Bring this set to the mat'; tt.setAttribute('role','button'); tt.tabIndex=0; const go=()=>{ p.hidden=true; setOps.open(sid); }; tt.onclick=go; tt.onkeydown=ev=>{ if(ev.key==='Enter'||ev.key===' '){ ev.preventDefault(); go(); } }; } }
    { const ok=String(e.total).split(' · ').every(x=>x!==''&&Number.isFinite(+x)); if(ok){ const addInit=()=>{ initOps.add(initOps.fromEntry(e)); renderLog(); };
        if((e.tags||[]).includes('initiative')||e.label||/init/i.test(String(e.set||''))){ const ib=el('button','ini','+ init'); ib.type='button'; ib.title='Add to the initiative order'; ib.onclick=addInit; head.append(ib); }
        else { const mb=el('button','ini more','⋯'); mb.type='button'; mb.setAttribute('aria-label','More for this roll'); mb.title='More: add to the initiative order'; mb.onclick=()=>openMenu(mb,[{label:'Add to initiative',run:addInit}]); head.append(mb); } } }   /* PD-142.14.34 (decision 2): + init only on initiative rolls and labelled lines; other lines get it from this small menu */
    { const tot=+e.total; if(Number.isFinite(tot)&&tot>0&&/dam/i.test(String(e.label||e.set||''))&&bag.init&&bag.init.rows.some(rowHpOf)){ const ap=el('button','ini apply',e.applied?'Applied ✓':'Apply'); ap.type='button'; ap.dataset.act='apply'; ap.title=`Apply ${tot} damage to a combatant in the initiative order`;   /* PD-142.14.40: damage lines apply to a row, no retyping */
        ap.onclick=()=>openMenu(ap,[{head:`${tot} damage to…`},...bag.init.rows.filter(rowHpOf).map(r=>{ const h=rowHpOf(r); return {label:`${r.name} (${h.cur}/${h.max})`,run:()=>{ const x=rowDamage(r,'damage',tot); if(x.error) toast(x.error); else { e.applied=true; save(); toast(`${r.name} took ${tot}`); renderLog(); } }}; })]); head.append(ap); } }
    { const tot=+e.total, atk=(e.tags||[]).includes('attack')||/attack|to hit/i.test(String(e.label||e.set||''))||(e.items||[]).some(x=>x.sides===20);   /* PD-142.14.54 (decision 15): pick a target on an attack line, show hit or miss against its AC */
      if(atk&&Number.isFinite(tot)&&bag.init&&bag.init.rows.some(r=>rowAcOf(r)!==undefined)){ const tg=el('button','ini tgt',e.vs?'Target ✓':'Target'); tg.type='button'; tg.dataset.act='target'; tg.title='Pick who this attack was against: hit or miss from its AC';
        tg.onclick=()=>openMenu(tg,[{head:'Attack against…'},...bag.init.rows.filter(r=>rowAcOf(r)!==undefined).map(r=>{ const cv=coverOf(r), base=rowAcOf(r), ac=base+(cv&&cv.ac||0), tag=cv?(cv.ac===null?' · full cover':` +${cv.ac} ${cv.label==='Half'?'half':'¾'} cover`):''; return cv&&cv.ac===null?{label:`${r.name} · full cover, can't be targeted`,run:()=>toast(`${r.name} has full cover and can't be targeted directly. Change its cover in the tracker.`)}:{label:`${r.name} (AC ${ac}${tag})`,run:()=>{ const nat=naturalD20(e), prone=rowCondsOf(r).some(x=>x.toLowerCase()==='prone'); e.vs={name:r.name,ac,nat,hit:nat===20?true:nat===1?false:tot>=ac,...(cv?{cover:cv.pct}:{}),...(prone?{prone:true}:{})}; save(); renderLog(); }}; }),...(e.vs?[{label:'Clear target',run:()=>{ delete e.vs; save(); renderLog(); }}]:[])]); head.append(tg); } }
    const rows=el('div','lr'); if(e.lookup) rows.append(el('div','llook','→ '+e.lookup)); if(e.items) rows.append(rollItemsEl(e.items,e.modText)); else if(e.detail) rows.append(e.detail);
    if(e.vs) rows.append(el('div','lvs'+(e.vs.hit?' hit':' miss'),`→ ${e.vs.name} (AC ${e.vs.ac}${e.vs.cover?' with cover':''}): ${e.vs.hit?'HIT':'MISS'}${e.vs.nat===20?' · natural 20':e.vs.nat===1?' · natural 1':''}${e.vs.prone?' · target is prone: advantage within 5 ft, disadvantage from farther':''}`));
    if(e.story) rows.append(el('div','lstory','Story order: '+e.story));
    if(cu) rows.append(cu); body.append(head,rows); d.append(el('b','',e.total),body); p.append(d); } }
function setItems(id){ const k=bag.sets.findIndex(x=>x.id===id), last=bag.sets.length-1, st=bag.sets[k];
  return [{label:'Edit…',run:()=>{ openSetEditor(id); }},{label:'Make a copy',run:()=>{ setOps.copy(id); renderSheet(); }},{label:'Open',run:()=>setOps.open(id)},
    {label:'Move up',disabled:k===0,run:()=>{ setOps.move(id,k-1); renderSheet(); }},{label:'Move down',disabled:k===last,run:()=>{ setOps.move(id,k+1); renderSheet(); }},
    {label:'Delete…',danger:true,run:()=>setTimeout(()=>openMenu(menuAnchor,[{head:`Delete "${st.name}"?`},{label:'Delete',danger:true,run:()=>{ setOps.remove(id); renderSheet(); }},{label:'Cancel',run:()=>{}}]),0)}]; }
/* Inline set editor (PD-124): the Custom controls (notation, dice use, term chips, steppers, modifier) plus single-shape presets, working on a draft of one set. The live Custom selection is never touched. */
let editSet=null;   // {id,name,terms,mod,use,err}
const oneDesign=terms=>{ const d=terms.length&&terms[0].design; return d&&entryOf(d)&&terms.every(t=>t.design===d)?d:null; };   /* PD-214: the single @design shared by every term, else null: Dice use then shows it */
function openSetEditor(id){ const st=setOps.find(id); if(!st) return;
  if(editSet&&editSet.id!==id&&setDirty(editSet)){ const anchor=document.querySelector('#setlist .seted .seclose')||document.getElementById('setlist'); openMenu(anchor,[{head:`Discard your changes to "${editSet.name||'this set'}"?`},{label:'Discard and open',danger:true,run:()=>{ editSet=null; openSetEditor(id); }},{label:'Keep editing',run:()=>{}}]); return; }
  editSet={id,name:st.name,terms:structuredClone(st.terms),mod:st.mod||0,table:st.table||'',use:oneDesign(st.terms),err:'',orig:JSON.stringify([st.name,st.terms,st.mod||0,st.table||''])}; renderSheet(); setTimeout(()=>{ const h=document.querySelector('#setlist .seted'); if(h) h.scrollIntoView({block:'start'}); },0); }   // the name and Save are at the top of the editor: bring them into view
function draftApply(terms,mod){ const note=fmtNotation(terms,mod), p=parseNotation(note); if(p.error){ editSet.err=p.error; renderSheet(); return false; } { const was=oneDesign(editSet.terms), now=oneDesign(p.terms); if(now&&now!==was) editSet.use=now; }   /* a formula that now carries one design on every term selects it in Dice use; other edits leave the user's choice alone */ editSet.terms=p.terms; editSet.mod=p.mod; editSet.err=''; renderSheet(); return true; }
const setDirty=E=>JSON.stringify([E.name,E.terms,E.mod,E.table||''])!==E.orig;
const isStdTerm=(t,use)=>STEP_TYPES.includes(t.sides)&&!t.variant&&sameDesign(t.design,use);   // the stepper rows own only plain standard dice; every other term (oddball dN, dN~variant) is kept as it is
function setEditor(){ const E=editSet, host=el('div','seted'+(setDirty(E)?' dirty':'')); host.dataset.id=E.id;
  const keep=E.mdApi?{...E.mdApi.state(),sheetTop:$('setlist').scrollTop}:(E.md||null);   // the editor is rebuilt on every change: carry the More dice state over
  const nm=el('input','sename'); nm.type='text'; nm.value=E.name; nm.maxLength=80; nm.placeholder='Set name'; nm.setAttribute('aria-label','Set name'); nm.oninput=()=>{ E.name=nm.value; host.classList.toggle('dirty',setDirty(E)); }; nm.onkeydown=ev=>{ ev.stopPropagation(); };
  const useJ=()=>designChipJ(E.use);
  const pre=el('div','presets'); for(const t of STEP_TYPES){ const b=el('button','',dieName(t)); b.type='button'; b.title=`A single ${dieName(t)}`; b.prepend(chipEl(t,useJ(),{flat:true})); b.onclick=()=>draftApply([E.use?{count:1,sides:t,design:E.use}:{count:1,sides:t}],E.mod); pre.append(b); }
  { const b=el('button','','Standard 7'); b.type='button'; b.style.gridColumn='span 2'; b.onclick=()=>draftApply(SET7.map(([id])=>({count:1,sides:id==='dpct'?100:+id.slice(1)})),0); pre.append(b); }
  const pickOdd=(id,add,isRound)=>{ const {sides,variant}=dieOfId(id); if(!sides) return;
    let terms=E.terms.map(t=>({...t})); const same=t=>t.sides===sides&&(t.variant||null)===(variant||null)&&sameDesign(t.design,E.use)&&!t.keep&&!t.reroll&&!t.faces;
    const prev=isRound&&E.mdPick?dieOfId(E.mdPick):null, pi=prev?terms.findIndex(t=>t.sides===prev.sides&&(t.variant||null)===prev.variant&&sameDesign(t.design,E.use)):-1;
    if(pi>=0){ const {variant:_v,...r}=terms[pi]; terms[pi]={...r,...(variant?{variant}:{})}; } else { const t=terms.find(same); if(t) t.count++; else terms.push({count:1,sides,...(variant?{variant}:{}),...(E.use?{design:E.use}:{})}); }   // a roundness change re-shapes the die just picked; any other pick adds one
    E.mdPick=id; draftApply(terms,E.mod); };
  const md=makeMoreDice({pre:'se-',plain:true,getCurrent:()=>E.mdPick||'',onPick:pickOdd,picked:()=>E.mdPick&&isOddId(E.mdPick)&&SHAPES[E.mdPick]?E.mdPick:null,start:keep||{}}); E.mdApi=md.api; E.md=keep; md.wrap.classList.add('semd');
  const nt=el('input','senote'); nt.type='text'; nt.spellcheck=false; nt.value=fmtNotation(E.terms,E.mod); nt.setAttribute('aria-label','Dice formula');
  const applyNote=()=>{ if(!editSet) return; const p=parseNotation(nt.value,true); if(p.error){ E.err=p.error; renderSheet(); return; } if(p.group>1){ E.err='A group (4x) is typed on the table or the quick roll bar'; renderSheet(); return; } draftApply(p.terms,p.mod); };
  nt.onkeydown=ev=>{ ev.stopPropagation(); if(ev.key==='Enter') applyNote(); }; nt.onchange=applyNote;
  const use=el('div','row2 duse'); { const lab=el('label','','Dice use'), sel=el('select'); sel.append(new Option('Active design',''),...bag.designs.map(d=>new Option(d.name,d.id))); sel.value=E.use||''; sel.onchange=()=>{ E.use=sel.value||null; renderSheet(); }; const b=el('button','applyall','Apply to all'); b.type='button'; b.title='Write the Dice use design onto every term of the formula (Active design removes it from every term)'; b.setAttribute('aria-label','Apply the Dice use design to all terms'); b.onclick=()=>draftApply(E.terms.map(t=>{ const {design,...r}=t; return E.use?{...r,design:E.use}:r; }),E.mod); use.append(lab,sel,b); use.hidden=bag.designs.length<2; }   /* PD-214: Apply to all shares the Dice use row (wraps right-aligned under the dropdown) */
  const tch=el('div','tch'); if(E.terms.length>1) E.terms.forEach((t,i)=>{ const b=el('button','',''); b.type='button'; b.title='Remove these dice from the set'; const e=t.design&&entryOf(t.design); b.append(chipEl(t.sides,designChipJ(t.design),{flat:true}),`${t.count}${dieName(t.sides)}${t.variant?'~'+t.variant:''}${e?' · '+e.name:''}`,el('span','x',' ×')); b.onclick=()=>draftApply(E.terms.filter((_,k)=>k!==i),E.mod); tch.append(b); });
  const c=(()=>{ const o={}; STEP_TYPES.forEach(t=>o[t]=0); E.terms.filter(t=>isStdTerm(t,E.use)).forEach(t=>o[t.sides]+=t.count); return o; })();
  const steps=el('div','steps'); for(const t of STEP_TYPES){ const d=el('div','step'), sl=el('span','sl'), sc=el('span','sc'); sl.append(chipEl(t,useJ(),{flat:true}),el('small','',dieName(t)));
    const mk=(txt,dl)=>{ const b=el('button','',txt); b.type='button'; b.setAttribute('aria-label',`${dl>0?'Add':'Remove'} a ${dieName(t)}`); b.onclick=()=>{ const n={...c,[t]:Math.max(0,c[t]+dl)}, others=E.terms.filter(x=>!isStdTerm(x,E.use)), mine=STEP_TYPES.filter(k=>n[k]>0).map(k=>E.use?{count:n[k],sides:k,design:E.use}:{count:n[k],sides:k}), terms=E.use?[...others,...mine]:[...mine,...others]; if(terms.length) draftApply(terms,E.mod); }; return b; };
    sc.append(mk('−',-1),el('b','',String(c[t])),mk('+',1)); d.append(sl,sc); steps.append(d); }
  const mod=el('div','row2'); { const m=(txt,dl)=>{ const b=el('button','',txt); b.type='button'; b.setAttribute('aria-label',dl>0?'Modifier up':'Modifier down'); b.onclick=()=>draftApply(E.terms,E.mod+dl); return b; }; mod.append(el('label','','Modifier'),m('−',-1),el('b','mv',String(E.mod)),m('+',1)); }
  const save=el('button','primary sesave','Save'); save.type='button'; save.onmousedown=e=>e.preventDefault();   /* PD-142.14.5: pressing Save must not blur the formula box first (its change handler re-renders the editor and swallowed the first tap) */
  save.onclick=()=>{ { const fb=document.querySelector('.seted .senote'); if(fb&&fb.value.trim()!==fmtNotation(E.terms,E.mod)){ const pp=parseNotation(fb.value,true); if(pp.error){ E.err=pp.error; renderSheet(); return; } if(!(pp.group>1)){ E.terms=pp.terms; E.mod=pp.mod; } } } if(E.draft){ if(!E.terms.length){ E.err='Add at least one die first'; renderSheet(); return; } const id=setOps.create({name:E.name,terms:E.terms,mod:E.mod,table:E.table,group:E.group}); if(id){ toast(`Saved "${setOps.find(id).name}" to the bag`); editSet=null; renderSheet(); } return; } if(setOps.edit(E.id,{name:E.name,terms:E.terms,mod:E.mod,table:E.table})){ toast(`Saved "${E.name}"`); editSet=null; renderSheet(); } };
  const save2=el('button','primary sesave2','Save this set'); save2.type='button'; save2.onmousedown=e=>e.preventDefault(); save2.onclick=save.onclick; save2.setAttribute('aria-label','Save this set');   /* PD-142.14.2.1.7: a Save next to the table box, where the editing ends */
  const head=el('div','sehead'), close=el('button','seclose','✕'); close.type='button'; close.title='Close without saving'; close.setAttribute('aria-label','Close the editor without saving'); close.onclick=()=>{ const shut=()=>{ editSet=null; renderSheet(); }; if(!setDirty(E)) shut(); else openMenu(close,[{head:'Discard your changes?'},{label:'Discard',danger:true,run:shut},{label:'Keep editing',run:()=>{}}]); }; head.append(nm,save,close);
  const tb=el('textarea','setable'); tb.rows=4; tb.spellcheck=false; tb.value=E.table||''; tb.placeholder='Table (optional), one line per result:\n1-2 Locked door\n3 Empty room\n4-8 Goblins'; tb.setAttribute('aria-label','Result table'); tb.onkeydown=ev=>ev.stopPropagation(); tb.oninput=()=>{ E.table=tb.value; };
  host.append(head,el('div','selab','Presets'),pre,md.wrap,el('div','selab','Formula'),nt,el('div','seerr',E.err||''),use,tch,steps,mod,el('div','selab','Result table'),tb,save2); return host; }
function renderSets(){ const box=$('setlist'); setSheetTitle(`${bag.sets.length} set${bag.sets.length===1?'':'s'}`);
  const save1=el('button','','Save the current dice as a set'); save1.id='setsave'; save1.type='button'; save1.title=currentDice().name; const openDraft=blank=>{ if(editSet&&editSet.draft){ renderSheet(); return; } const cur=blank?{name:'New set',terms:[],mod:0,group:1}:currentDice(); editSet={id:'__draft',draft:true,blank,name:uniqueName(bag.sets.map(x=>x.name),cur.name),terms:structuredClone(cur.terms),mod:cur.mod,group:cur.group,table:'',use:oneDesign(cur.terms),err:'',orig:''}; renderSheet(); setTimeout(()=>{ const h=document.querySelector('#setlist .seted'); if(h) h.scrollIntoView({block:'start'}); },0); };   // PD-142.14.3.1.4 (owner): draft first, nothing is in the bag until Save; Close discards. New set = an empty draft, Save the current dice = one pre-filled from the table
  save1.onclick=()=>openDraft(false); const new1=el('button','','New set'); new1.id='setnew'; new1.type='button'; new1.title='A blank set: pick the dice, then Save'; new1.onclick=()=>openDraft(true);
  const top=el('div','setact'); top.append(save1,new1);
  box.replaceChildren(top,...(editSet&&editSet.draft?[setEditor()]:[]),...(bag.sets.length?bag.sets.map(st=>{ if(editSet&&editSet.id===st.id) return setEditor(); const row=el('div','setrow'); row.dataset.id=st.id;
      const main=el('button','main'); main.type='button'; const chips=el('span','chips'); for(const t of st.terms.slice(0,40)){ const e=t.design&&entryOf(t.design), j=e?(bag.pending[e.id]||e.design):liveJSON(), tm=el('span','term'), c=chipEl(t.sides,j,{label:null}); tm.title=`${t.count}${dieName(t.sides)}${e?' ('+e.name+')':''}`; tm.append(c,el('small','',`${t.count}${dieName(t.sides)}`)); chips.append(tm); }
      if(st.mod) chips.append(el('small','mod',(st.mod>0?'+':'')+st.mod));
      const nmEl=el('span','nm',st.name);
      main.append(nmEl,chips,...(st.last?[el('small','',`last: ${st.last.total}`)]:[])); let lt=null,lx=0,ly=0,lf=false; const lc=()=>clearTimeout(lt);   // long press opens the editor
      main.addEventListener('pointerdown',e=>{ lf=false; lx=e.clientX; ly=e.clientY; lc(); lt=setTimeout(()=>{ lf=true; openSetEditor(st.id); },500); });
      for(const t of ['pointerup','pointerleave','pointercancel']) main.addEventListener(t,lc);
      main.addEventListener('pointermove',e=>{ if(Math.hypot(e.clientX-lx,e.clientY-ly)>8) lc(); });
      main.addEventListener('contextmenu',e=>e.preventDefault());
      main.onclick=()=>{ if(lf){ lf=false; return; } setOps.open(st.id); };
      const q=el('button','quick','⚡'); q.type='button'; q.title='Quick roll'; q.setAttribute('aria-label','Quick roll '+st.name); q.onclick=()=>{ const now=Date.now(); if(now-quickClickAt<350) return; quickClickAt=now; setOps.quick(st.id); renderSheet(); };   /* PD-142.14.1.16: a double-click or replayed click is one roll, not two hidden behind the one result on screen */
      const pen=el('button','pen','✎'); pen.type='button'; pen.title='Edit'; pen.setAttribute('aria-label','Edit '+st.name); pen.onclick=()=>openSetEditor(st.id);
      const dots=el('button','dots','⋯'); dots.type='button'; dots.setAttribute('aria-label','Menu for '+st.name); dots.onclick=e=>{ e.stopPropagation(); openMenu(dots,setItems(st.id)); };
      row.append(main,q,pen,dots); return row; }):[el('div','setempty','No sets yet. Build dice in the editor, then save them here.')]));
  if(editSet&&editSet.md){ if(editSet.md.sheetTop!=null) box.scrollTop=editSet.md.sheetTop; if(editSet.mdApi) editSet.mdApi.restore(); } }   // a rebuild keeps the editor's scroll and its open More dice panel in place
let dragMoved=false;
function wireDrag(t,id){ let timer=null,sx=0,sy=0,on=false;   // document-level listeners while dragging: moving the tile in the DOM drops any pointer capture
  const over=e=>{ const under=document.elementsFromPoint(e.clientX,e.clientY).find(n=>n!==t&&n.classList&&n.classList.contains('tile')&&n.dataset.id&&n.dataset.id!=='draft');
    if(under){ const tiles=[...$('tiles').children]; tiles.indexOf(under)<tiles.indexOf(t)?under.before(t):under.after(t); } };
  const end=()=>{ clearTimeout(timer); document.removeEventListener('pointermove',mv); document.removeEventListener('pointerup',end); document.removeEventListener('pointercancel',end); if(!on) return; on=false; t.classList.remove('drag');
    const ids=[...$('tiles').querySelectorAll('.tile[data-id]')].map(n=>n.dataset.id).filter(i=>i!=='draft'), to=ids.indexOf(id);
    if(to>=0&&to!==bag.designs.findIndex(d=>d.id===id)) bagOps.move(id,to); setTimeout(()=>{ dragMoved=false; },0); renderSheet(); };
  const begin=()=>{ on=true; dragMoved=true; t.classList.add('drag'); };
  const mv=e=>{ const d=Math.hypot(e.clientX-sx,e.clientY-sy);
    if(!on){ if(e.pointerType==='mouse'&&e.buttons&&d>6) begin(); else if(e.pointerType!=='mouse'&&d>10) clearTimeout(timer); if(!on) return; } over(e); };
  t.addEventListener('pointerdown',e=>{ if(e.target.closest('.dots')) return; sx=e.clientX; sy=e.clientY; dragMoved=false; on=false;
    document.addEventListener('pointermove',mv); document.addEventListener('pointerup',end); document.addEventListener('pointercancel',end); if(e.pointerType!=='mouse') timer=setTimeout(begin,350); }); }
$('tiles').addEventListener('touchmove',e=>{ if($('tiles').querySelector('.tile.drag')) e.preventDefault(); },{passive:false});
function openSheet(){ closeMenu(); { const R=$('result'); if(R&&!rolling) R.classList.remove('on'); { const q=$('quickres'); if(q) q.classList.remove('on'); } }   /* round 13: a settled result card does not sit over the sheet's slot pips */ { const bs=$('backtosheet'); if(bs) bs.hidden=true; const dn=$('dmgnext'); if(dn) dn.hidden=true; }   /* the chip leads back to the sheet: no need while the sheet is open */ { const cl=$('charlist'); if($('sheetpane').contains(cl)) $('bagsheet').append(cl); } renderSheet(); $('bagsheet').hidden=false; scheduleThumb(); }   // PD-142.38.43: the Bag view is one overlay in both rooms and at every size
function closeSheet(){ closeMenu(); $('bagsheet').hidden=true; if(roomNow()==='play'&&roomTab.play==='sheet') setPane('sheet'); else syncStrip(); }
/* PD-142.14.27: the header's character chip is a picker: choose who is rolling without opening the sheet */
function closeCharMenu(){ const o=$('bagcharmenu'); if(o) o.remove(); }
$('bagcharbtn').onclick=e=>{ e.stopPropagation(); if($('bagcharmenu')){ closeCharMenu(); return; }
  const menu=el('div'); menu.id='bagcharmenu'; menu.setAttribute('role','menu'); const cur=bag&&bag.active&&bag.active.character||null;
  const item=(label,cb,on,th)=>{ const b=el('button',on?'on':''); b.type='button'; b.setAttribute('role','menuitem'); if(th) b.append(th); b.append(label); b.onclick=ev=>{ ev.stopPropagation(); closeCharMenu(); cb(); }; menu.append(b); };
  const cs=chars.ops.list().filter(c=>!c.temporary); if(!cs.length) menu.append(el('div','empty','No characters yet'));
  for(const c of cs){ const t=charThumb(c.id); if(t) t.classList.remove('lithumb'), t.classList.add('th'); item(c.name,()=>selectChar(c.id),c.id===cur,t); }
  if(cur) item('No character',()=>selectChar(null),false);
  item('Open Characters…',()=>{ sheetTab='characters'; openSheet(); },false);
  $('bagchar').append(menu); const off=ev=>{ if(!menu.contains(ev.target)){ closeCharMenu(); document.removeEventListener('click',off,true); } }; document.addEventListener('click',off,true); /* at once: the click that opened the menu is already past the document, and a timer could lose a quick outside click on a slow machine (CI 2026-12-22) */ }; $('bagcharx').onclick=()=>{ selectChar(null); }; $('sheetclose').onclick=closeSheet; $('bagbtn').onclick=()=>{ openSheet(); };
addEventListener('keydown',e=>{ if(e.key==='Escape'&&!$('bagsheet').hidden){ if(!$('cardmenu').hidden) closeMenu(); else closeSheet(); } });
$('bsave').onclick=()=>bagOps.save(); $('bcopy').onclick=()=>bagOps.saveCopy(); $('brevert').onclick=()=>bagOps.revert();
let uiRaf=0; function scheduleBagUI(){ if(!bag||uiRaf) return; uiRaf=setTimeout(()=>{ uiRaf=0; renderBag(); if(document.body.classList.contains('sstrip')) drawSheetStrip(); },30); scheduleThumb(); }   // a timer, not rAF: rAF stops in a background tab
const ICON_I='<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.8v.01"/></svg>', ICON_EXPAND='<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  ICON_GEAR='<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
function refit(){ resize(); window.scrollTo(0,0); }   // re-measure the stage right away and keep the page from keeping a stale scroll offset
function dset(el,icon,label){ el.innerHTML=icon+'<span class="lb">'+label+'</span>'; }
function setFull(on,keep){ document.body.classList.toggle('full',on); if(!keep){ if(on) syncGameLook(); else if(!SP.hidden&&!game&&roomNow()==='play') document.dispatchEvent(new CustomEvent('pd-open-games'));  refit(); requestAnimationFrame(refit); setTimeout(refit,300); } dset($('layout'),on?ICON_GEAR:ICON_EXPAND,on?'Show pane':'Full view'); $('layout').title=on?'Show the side pane (H)':'Hide the side pane (H)'; $('layout').setAttribute('aria-label',$('layout').title); if(!keep){ try{localStorage.setItem('prettydice.full',on?'1':'0');}catch{} } }
/* Full view (PD-142.38 slice 1): one state that hides the side pane. H, the drawer item and the two handles toggle it. */
const toggleFull=()=>setFull(!document.body.classList.contains('full'));
/* Utility drawer: opens as a list, shown once as a pill when a session starts (not in test URLs), closes on an outside tap or Escape. */
const drawerEl=$('drawer');
let drawerTapCancel=null;   // PD-203: closing the menu (an item pick, Escape) also cancels a menu-button tap still waiting for a possible double, so it cannot open the menu afterwards
function closeDrawer(){ if(drawerTapCancel) drawerTapCancel(); drawerEl.classList.remove('open'); $('drawerbtn').setAttribute('aria-expanded','false'); }
function openDrawer(){ drawerEl.classList.add('open'); $('drawerbtn').setAttribute('aria-expanded','true'); }
const roomSwitch=()=>{ closeDrawer(); $(document.body.classList.contains('design')?'roll':'back').click(); };
/* PD-203: a double-click / double-tap / long-press on the menu button is the Design | Play switch; a single tap waits for a possible double (tapOrAdd, PD-142.38.40) */
drawerTapCancel=tapOrAdd($('drawerbtn'),{single:()=>{ if(drawerEl.classList.contains('open')) closeDrawer(); else openDrawer(); },add:roomSwitch,slow:false});
dset($('resetview'),'<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5"/></svg>','Reset view'); $('resetview').onclick=()=>{ resetView(); closeDrawer(); };
for(const id of ['snd','spinbtn']) $(id).addEventListener('click',closeDrawer);
document.addEventListener('pointerdown',e=>{ if(drawerEl.classList.contains('open')&&!drawerEl.contains(e.target)) closeDrawer(); },true);
addEventListener('keydown',e=>{ if(e.key==='Escape'&&drawerEl.classList.contains('open')) closeDrawer(); });
{ const q=new URLSearchParams(location.search), want=q.get('pill'); const show=want==='1'||(want!=='0'&&!q.has('seed')&&FIRST_RUN);   /* the menu opens by itself once, on a first visit (no stored memory); never on later loads. ?pill=1 forces it, ?pill=0 or ?seed suppresses it */
  try{ localStorage.setItem('prettydice.menuShown','1'); }catch{}
  if(show) setTimeout(()=>{ openDrawer(); setTimeout(closeDrawer,3200); },600); }
$('layout').onclick=()=>{ toggleFull(); closeDrawer(); }; $('paneclose').onclick=()=>{ if(phoneMQ.matches&&roomNow()==='play'&&roomTab.play==='sheet'&&sheetChar()&&sheetH==='panel'){ stripScroll=document.querySelector('aside').scrollTop; setSheetH('strip'); } else setFull(true); }; $('paneopen').onclick=()=>{ if(phoneMQ.matches&&roomNow()==='play'&&roomTab.play==='sheet'&&sheetChar()) sheetH='strip'; setFull(false); syncStrip(); };
{ let on=false; try{ on=localStorage.getItem('prettydice.full')==='1'; }catch{} if(new URLSearchParams(location.search).get('full')) on=new URLSearchParams(location.search).get('full')==='1'; setFull(on,true); }
/* Debug info (docs/design/replay-and-audit.md, step 1): the whole bag plus the UI position as one blob; names replaced when anonymize is on (the table is returned for the Help screen only). */
/* Step trail (replay design, step 2): off unless ?rec or the Help > Debug toggle (kept for this tab session only); no listeners and no buffer while off. */
const recorder=createRecorder(), TRAIL_KEY='prettydice.trail', trailSnap=()=>({bag:bagToJSON(),ui:captureUi()});
{ let want=false; try{ want=new URLSearchParams(location.search).has('rec')||sessionStorage.getItem(TRAIL_KEY)==='1'; }catch{} if(want){ const go=()=>{ if(bag) recorder.start(trailSnap); else setTimeout(go,50); }; go(); } }
const trail={ get on(){ return recorder.on; }, set(v){ if(v) recorder.start(trailSnap); else recorder.stop(); try{ sessionStorage.setItem(TRAIL_KEY,v?'1':'0'); }catch{} }, count:()=>recorder.steps().length };
async function loadDebugInfo(text){ const blob=await decodeBlob(text); try{ localStorage.setItem(REPLAY_IN,text.trim()); }catch(e){ throw new Error('Could not hand the debug info to the sandbox: '+e.message); }
  const q=new URLSearchParams(location.search); for(const k of ['room','char','view','pane','demo','rec','replay']) q.delete(k); if(blob.seed&&!q.has('seed')) q.set('seed',String(blob.seed)); q.set('replay','1'); location.href=location.pathname+'?'+q.toString(); return blob; }
/* The sandbox page (?replay): load the handed-over blob into the empty replay storage, put the page where it was, and say so. */
if(REPLAY){ const banner=el('div'); banner.id='replaybar'; banner.setAttribute('role','status'); const msg=el('span','','Replay: your own bag is untouched.'), ex=el('button','btn','Exit'); ex.type='button'; ex.id='replayexit';
  ex.onclick=()=>{ try{ const del=[]; for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if(k&&k.startsWith('replay:')) del.push(k); } del.forEach(k=>Storage.prototype.removeItem.call(localStorage,k.slice(7))); }catch{} const q=new URLSearchParams(location.search); q.delete('replay'); location.href=location.pathname+(q.toString()?'?'+q:''); };
  banner.append(msg,ex); if(new URLSearchParams(location.search).get('replay')!=='run') document.body.append(banner);   // the runner (?replay=run) leaves the banner out so it cannot cover the controls it measures
  const boot=async()=>{ if(!window.__ready){ setTimeout(boot,200); return; } try{ const raw=localStorage.getItem(REPLAY_IN); if(!raw){ window.__replayDone=true; return; } localStorage.removeItem(REPLAY_IN); const blob=await decodeBlob(raw);
      await importBag(absoluteTimes(blob.snapshot.bag,blob.created||0),{replace:true}); applyUi(blob.snapshot.ui,ok=>{ msg.textContent='Replay: your own bag is untouched.'+(blob.build&&blob.build.sha&&window.__PD_SHA&&blob.build.sha!==window.__PD_SHA?` Captured on build ${blob.build.sha}, this is ${window.__PD_SHA}.`:'')+(ok?'':' (The screen could not be fully restored.)'); window.__replayDone=true; }); }catch(e){ msg.textContent='Replay could not load: '+e.message; window.__replayDone=true; } }; boot(); }
async function debugInfo({anon=true}={}){ const steps=recorder.steps(), ss=recorder.startSnapshot(), {blob,table}=buildBlob({ steps, checkpoints:steps.length&&ss?[{at:0,snapshot:ss}]:[], bag:bagToJSON(), ui:captureUi(), seed:SEED||null, anon, viewport:{ w:innerWidth, h:innerHeight, dpr:window.devicePixelRatio||1, pointer:matchMedia('(pointer:coarse)').matches?'coarse':'fine', lite:LITE }, build:{ app:'4.3.1', engine:ENGINE_VERSION, sha:window.__PD_SHA||'dev' } }); const enc=await encodeBlob(blob); return {...enc,table,blob}; }
/* Help > New! "Show me" (src/release-notes.js go spec): switch room and tab, fill the roll box if asked (no roll), pulse the control. Returns {ok} or {ok:false,reason}: Help then says why and stays open. */
async function helpGo(g){
  const wantDesign=g.room==='design', inDesign=document.body.classList.contains('design');
  if(g.room&&wantDesign!==inDesign){ const sw=$('roomsw'); if(!sw||sw.disabled) return {ok:false,reason:'The '+(wantDesign?'Design':'Play')+' room is not available right now.'}; sw.click(); }
  if(g.pane){ const pt=document.querySelector('#paneltabs [data-pane='+g.pane+']'); if(pt&&pt.offsetParent) pt.click(); }
  let t=null; for(let n=0;n<25;n++){ t=[...document.querySelectorAll(g.anchor)].find(nfShown); if(t) break; await new Promise(r=>setTimeout(r,80)); }
  if(!t) return {ok:false,reason:game&&!game.setup?'A game is running, so that control is hidden. Finish or leave the game, then try again.':'That control is not on screen here (it may be hidden by the layout or a setting).'};
  if(g.fill){ const inp=$('rollbox'); if(!inp||inp.disabled) return {ok:false,reason:'The roll box is not available right now.'}; const p=parseNotation(g.fill,true); if(p.error) return {ok:false,reason:'That example cannot be loaded here: '+p.error};
    inp.classList.remove('bad'); inp.value=g.fill; formulaSync(); dockPlace(); try{ inp.focus(); }catch{} }
  t.classList.add('hlp-pulse'); setTimeout(()=>t.classList.remove('hlp-pulse'),2600); return {ok:true,say:g.say||''};
}
{ const hp=mountHelp({go:helpGo,debug:{info:debugInfo,trail,load:loadDebugInfo}}); window.__help=hp; const hb=$('helpbtn'); dset(hb,'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2 1-1.2 1.8M12 16.6v.01"/></svg>','Help (F1)'); hb.onclick=()=>{ hp.open(); };   // issue #2: F1 or this button
  /* What's new: one tingle per release (the id is the release number), on the menu button while the menu is shut and on the What's new item while it is open. Opening Help > New! (from the item, or any way) retires it for this release; the next release re-arms it. */
  const WN_KEY='prettydice.whatsnew', CUR=RELEASES[0].ver, nb=$('newbtn'); let wnSeen=null; try{ wnSeen=localStorage.getItem(WN_KEY); }catch{}
  if(FIRST_RUN&&wnSeen==null){ wnSeen=CUR; try{ localStorage.setItem(WN_KEY,CUR); }catch{} }   // a first-time visitor has nothing to catch up on
  const wnSync=()=>{ const on=wnSeen!==CUR; for(const e of [nb,$('drawerbtn')]) e.toggleAttribute('data-new',on); nb.hidden=!on; };   // the item leaves the menu once seen, until the next release re-arms it (Help still has the New! tab)
  dset(nb,'<svg viewBox="0 0 24 24"><path d="M12 3l2.1 5.2 5.4.4-4.1 3.5 1.3 5.4L12 14.6 7.3 17.5l1.3-5.4-4.1-3.5 5.4-.4z"/></svg>',"What's new");
  nb.onclick=()=>{ closeDrawer(); hp.open('new'); };
  hp.onTab=id=>{ if(id==='new'&&wnSeen!==CUR){ wnSeen=CUR; try{ localStorage.setItem(WN_KEY,CUR); }catch{} wnSync(); } };
  wnSync(); window.__wn={ seen:()=>wnSeen, cur:CUR }; }
/* PD-248: Report a bug = a plain link (the artifact viewer only opens other sites by <a target=_blank>) to the GitHub issue form; the href is refreshed on hover/focus/touch so the prefilled context (version, room, screen, browser) is current. Nothing is sent until the user submits on GitHub. */
{ const BUG_URL='https://github.com/ryanlavering/pretty_dice/issues/new', APP_VERSION=RELEASES[0].ver, a=$('bugbtn');
  dset(a,'<svg viewBox="0 0 24 24"><path d="M9 8V6.5a3 3 0 0 1 6 0V8M7 8h10v6a5 5 0 0 1-10 0zM12 11v8M7 12H3.5M17 12h3.5M7.5 16.5 4.5 18.5M16.5 16.5l3 2M7.5 8.5 5 6.5M16.5 8.5 19 6.5"/></svg>','Report a bug');
  const href=()=>{ const room=document.body.classList.contains('design')?'Design':'Play', ua=(navigator.userAgent.match(/(Firefox|Edg|Chrome|Version)\/[\d.]+/)||['unknown'])[0], touch=matchMedia('(pointer:coarse)').matches?'touch':'mouse', dev=touch==='touch'?'mobile':'desktop';
    const ctx=`Version: ${APP_VERSION} (engine ${ENGINE_VERSION})\nDevice: ${dev}\nRoom: ${room}\nScreen: ${innerWidth}x${innerHeight}, ${touch}\nBrowser: ${ua}`;
    return BUG_URL+'?'+new URLSearchParams({template:'bug.yml',context:ctx}).toString(); };
  const upd=()=>{ a.href=href(); }; upd(); for(const ev of ['pointerenter','pointerdown','focus','touchstart']) a.addEventListener(ev,upd,{passive:true});
  /* Replay design step 5: the link opens a small sheet first; Copy debug info is optional and Open GitHub works without it (it stays a plain new-tab link, which is the only way the artifact viewer opens another site). */
  let sheet=null, copied=false;
  const build=()=>{ const st=el('p','hint'); st.id='bugstat'; st.setAttribute('role','status'); const anon=el('input'); anon.type='checkbox'; anon.id='buganon'; anon.checked=true; const lab=el('label','bugrow'); lab.append(anon,' Anonymize names');
    const copy=el('button','btn pri','Copy debug info'); copy.type='button'; copy.id='bugcopy'; copy.onclick=async()=>{ try{ const r=await debugInfo({anon:anon.checked}); await navigator.clipboard.writeText(r.text); copied=true; st.textContent=`Copied (${Math.max(1,Math.round(r.bytes/1024))} KB). Paste it into the form under Debug info.`+(r.bytes>60000?' It is large: if GitHub refuses it, use Help > Debug > Download and attach the file.':''); upd2(); }catch(e){ st.textContent='Could not copy here: '+e.message+'. Help > Debug has a Download button.'; } };
    const go=el('a','btn','Open GitHub'); go.id='bugopen'; go.target='_blank'; go.rel='noopener'; const upd2=()=>{ const u=new URL(href()); u.searchParams.set('context',u.searchParams.get('context')+'\nDebug info: '+(copied?'pasted in the form':'not included')); go.href=u.toString(); }; upd2(); go.addEventListener('click',()=>{ upd2(); setTimeout(()=>{ sheet.hidden=true; },0); }); for(const ev of ['pointerenter','pointerdown','focus','touchstart']) go.addEventListener(ev,upd2,{passive:true});
    const x=el('button','btn','Close'); x.type='button'; x.id='bugclose'; x.onclick=()=>{ sheet.hidden=true; };
    const row=el('div','bugrow'); row.append(copy,go,x);
    sheet=el('div'); sheet.id='bugsheet'; sheet.hidden=true; sheet.setAttribute('role','dialog'); sheet.setAttribute('aria-label','Report a bug'); const box=el('div','bugbox'); box.append(el('b','','Report a bug'),el('p','hint','Copy debug info is optional. It is a copy of your whole bag and the screen you are on, so the problem can be reproduced. Nothing is sent from here: Open GitHub opens the issue form in a new tab.'),lab,row,st); sheet.append(box); sheet.addEventListener('pointerdown',e=>{ if(e.target===sheet) sheet.hidden=true; }); document.body.append(sheet); };
  a.addEventListener('click',e=>{ e.preventDefault(); upd(); setTimeout(closeDrawer,0); if(!sheet) build(); copied=false; $('bugstat').textContent=''; sheet.hidden=false; setTimeout(()=>$('bugcopy').focus(),0); }); }
$('loadjson').onclick=()=>$('jsonfile').click();
const readText=f=>f.text?f.text():new Promise((res,rej)=>{ const fr=new FileReader(); fr.onload=()=>res(fr.result); fr.onerror=()=>rej(new Error('Could not read file')); fr.readAsText(f); });
$('jsonfile').onchange=async e=>{ const inp=e.target, f=inp.files[0]; if(!f) return;
  try{ const txt=await readText(f); inp.value=''; await bagOps.addLoaded(JSON.parse(txt.replace(/^\uFEFF/,''))); }catch(err){ inp.value=''; alert('Could not load design: '+err.message); } };   // read first, then reset the input: clearing it early can empty the file on some phones
$('dname').onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter') e.target.blur(); };   // Enter accepts the name
addEventListener('keydown',e=>{ const t=e.target; if(e.key==='Enter'&&t&&t.tagName==='INPUT'&&t.type==='text') setTimeout(()=>{ if(document.activeElement===t) t.blur(); },0); },true);   // iOS keeps the keyboard up on Enter otherwise
$('dname').oninput=()=>save();
$('dname').onchange=()=>{ if(!bag||bag.active.draft) return; const e=activeEntry(), v=uniqueName(bag.designs.filter(d=>d!==e).map(d=>d.name),$('dname').value); if(v!==$('dname').value.trim()){ $('dname').value=v; save(); } };   // a name already used in the bag gets the next number   // a typed name is an edit: show Modified and keep it
/* ---------- 'New' callouts (PD-142.38.3): review builds only (the artifact build sets __PD_REVIEW; ?new=1 turns it on anywhere). One line per user-visible landing: id = card id, rev re-arms an edited feature. ---------- */
// PD-163: the list holds only 4.1 changes the owner has not reviewed yet (id = card id, rev 1, anchor on the control, room = where the anchor lives). The page cannot read live comment state, so retirement happens at each republish:
// scripts/build-static.py --artifact writes window.__PD_RETIRED (card ids that are Review Complete or Done on the board) and those entries are dropped here. Shipped entries are removed from this list by hand.
const NF_ALL=[
  // Characters spike (branch spike/characters): one entry per finished stage. Spike review build only; clear and re-add per spike.
  {id:'CH-1', rev:1, room:'play', anchor:'#bagbtn', text:'Characters in the bag (stage 1, the model). The bag file is now version 2 and holds characters; version 1 files still open unchanged. Check: Bag > Save bag, open the file: it says version 2 and has a characters list; loading an older bag still works.', card:'Characters 1: model'},
  {id:'CH-2', rev:1, room:'play', pane:'table', anchor:'#rollbox', text:'Stat names in formulas (stage 2): a roll written for a character can use +dex, +prof or +level, and Halfling Lucky rerolls a natural 1. Check: make a Halfling (stage 3 below), roll Stealth from the sheet: a rolled 1 rings green and is thrown again; the result says Lucky. Typing d20+dex in the plain roll box says dex needs a character.', card:'Characters 2: stat names and Lucky'},
  {id:'CH-3', rev:1, room:'play', anchor:'#bagbtn', text:'Characters tab (stage 3): Bag > Characters has cards with quick-stat pills, a Sheet view (HP and AC on top, six score tiles showing the combined score with base+bonus, proficiencies, traits, generated roll rows) and an Edit form (name, class, level, AC, HP, hit die, scores with bonus, skills with expertise by tapping twice, saves, traits). Check: Bag > Characters > New, fill it in, Save; open the sheet; Edit it; Delete asks first.', card:'Characters 3: tab, sheet, edit'},
  {id:'CH-4', rev:1, room:'play', pane:'table', anchor:'#rollbox', text:'Rolling from the sheet (stage 4): tap a row (a skill, save or ability) and its dice go on the mat resting, so you throw them; the lightning button rolls at once. The result and the Log show the character and any trait note, and the character log gets a roll line. Check: open a sheet, tap Stealth: the mat shows 1d20 plus the bonus, resting; throw it. Then tap the lightning button on Perception: it rolls in place.', card:'Characters 4: roll from the sheet'},
  {id:'CH-5', rev:1, room:'play', anchor:'#bagbtn', text:'Edit form, round two: Class, Species and Background are pick-or-type lists (a write-in is always kept). With a standard class the Standard rules switch is on: the class sets its two saving throws and the hit die, skills are limited to the class count plus 2 from a background, and a refused tap says why. Switch it off to pick freely. Check: Bag > Characters > + Add character, pick Wizard, tap skills until the fifth is refused; untick Standard rules and tap again.', card:'Characters 5: class rules, species, background'},
  {id:'CH-6', rev:2, room:'play', pane:'table', anchor:'#rollbox', text:'Stage 5, play state: rolling Initiative from a sheet adds that character to the tracker, and a Back-to-sheet chip appears after a mat roll. At levels 4, 8, 12, 16 and 19 Level up also asks for an ability increase. On a sheet tap HP to take damage or heal, tap XP to add XP or open Level up. Level up shows the hit die and Con: To the mat puts the die down resting and you throw it (the result comes back to the screen), or take the average; Apply is final. Max HP in Edit is whatever you type, with what 5e would give shown under it. Check: open a sheet with a hit die and max HP, tap XP > Level up... > To the mat, throw the die, Apply.', card:'Characters 6: HP, XP, level up'},
  {id:'CH-7', rev:1, room:'play', anchor:'#bagbtn', text:'More traits, written as rewrite rules: Halfling Lucky is d20 -> d20r1, Feral Instinct is d20 -> d20adv (initiative), Alert adds +5 to initiative, Jack of All Trades adds half proficiency to skills you are not proficient in. Check: Edit a character, tick Feral Instinct and Alert, then roll Initiative from the sheet: two d20 keep the higher, +5 in the total.', card:'Characters 7: more traits'},
  {id:'CH-8', rev:1, room:'play', pane:'table', anchor:'#rollbox', text:'Stage 6, items: a character sheet now has Sheet and Items tabs. Add item: type a name (earlier items from any character are offered), pick a type icon, a number of uses or Durable, and notes. A limited item has Use: the first tap shows Confirm use and Cancel, the second spends one, and Undo appears under the list. At zero the item stays greyed. Check: add a Healing potion with 2 uses, tap Use twice, then Undo.', card:'Characters 8: items'},
  {id:'CH-9', rev:1, room:'play', pane:'table', anchor:'#rollbox', text:'Stage 7: a character sheet now has Notes and Log tabs as well. Notes: tap an alignment square for its one-line description, write a backstory and notes, or press Make up a backstory: tick the lines you want to keep and Roll again for the rest, then Use this adds the paragraph. Log: every roll, HP change, item use, XP and level-up is listed newest first with filter chips; + Event adds your own line; Undo reverses an item use or the latest HP change and keeps the line, struck through. Check: take 5 damage, open Log, tap Undo.', card:'Characters 9: notes and log'},
  {id:'CH-10', rev:1, room:'play', pane:'table', anchor:'#rollbox', text:'Stage 8, the creator: + Add character now opens a creator. Type or press the dice for a name, species, class and background, choose a leaning (Brute, Sneak, Scholar, Paladin, Charmer, Goblin), then make the six scores: Roll (each row To the mat, or the lightning bolt; favoured abilities roll 5d6 keep 3, others 4d6 keep 3, against 3d6), Standard array, Point buy (27 points) or type them later. Fill it all in for me does everything at once; Create makes the character. Edit also has a dice button on name, species, class and background, and Notes has one for alignment. Check: pick Sneak, tap Fill it all in for me, then Create.', card:'Characters 10: creator'}
];
// PD-164: release tour. build-static.py --artifact --release-tour (the release build: no review flag) injects window.__PD_RELEASE_TOUR='4.1'; the same dot/box/Prev/Next machinery then walks NF_RELEASE instead of NF_ALL, remembered per version under its own key. Never active in a review build or the plain app. pane = Play tab to open first.
const NF_TOUR=null;   // the release tour is gone: a release is announced by Help > New! and one menu tingle (src/release-notes.js)
const NEW_FEATURES=NF_ALL.filter(f=>!(window.__PD_RETIRED||[]).includes(f.id));

const NF_ON=!!(window.__PD_REVIEW||new URLSearchParams(location.search).get('new')==='1'), NFKEY=NF_TOUR?'prettydice.tour.'+NF_TOUR:'prettydice.seen';
let nfSeen=new Set(); try{ nfSeen=new Set(JSON.parse(localStorage.getItem(NFKEY)||'[]')); }catch{}
const nfKey=f=>f.id+'@'+f.rev, nfUnseen=()=>NEW_FEATURES.filter(f=>!nfSeen.has(nfKey(f)));
const nfSave=()=>{ try{ localStorage.setItem(NFKEY,JSON.stringify([...nfSeen])); }catch{} };
let nfOpen=null; const nfBox=el('div','nfbox'); nfBox.hidden=true; nfBox.setAttribute('role','dialog');
function nfCollapse(){ nfOpen=null; nfBox.hidden=true; document.querySelectorAll('.nfdot.open').forEach(d=>d.classList.remove('open')); }
function nfRetire(keys){ for(const k of keys) nfSeen.add(k); nfSave(); nfCollapse(); nfRender(); }
function nfPlace(f,dot){ const r=dot.getBoundingClientRect(), w=Math.min(300,innerWidth-24); nfBox.hidden=false; const h=nfBox.offsetHeight;
  let x=Math.max(12,Math.min(innerWidth-w-12,r.left-w/2)), y=r.bottom+10; if(y+h>innerHeight-12) y=Math.max(12,r.top-h-10); nfBox.style.left=x+'px'; nfBox.style.top=y+'px'; }
let nfLast=null; try{ nfLast=sessionStorage.getItem('prettydice.nflast'); }catch{}   // PD-203: the last item opened (per-viewer convenience; memory first, session storage as a backup)
function nfShow(f,dot){ nfLast=nfKey(f); try{ sessionStorage.setItem('prettydice.nflast',nfLast); }catch{} document.querySelectorAll('.nfdot.open').forEach(d=>d.classList.remove('open')); nfOpen=f; dot.classList.add('open'); nfBox.replaceChildren();
  const un=nfUnseen(), i=un.indexOf(f), hd=el('div','nfh'); hd.append(el('span','',f.card),el('small','','tap to collapse')); hd.onclick=nfCollapse;
  const nav=el('div','nfnav'), mk=(c,t,fn)=>{ const b=el('button',c,t); b.type='button'; b.onclick=fn; return b; };
  nav.append(mk('nfprev','Prev',()=>nfStep(-1)),el('span','nfcount',(i+1)+' of '+un.length),mk('nfnext','Next',()=>nfStep(1)));
  const got=el('button','nfgot','Got it'); got.type='button'; got.onclick=()=>{ const rest=un.filter(x=>x!==f), nx=rest.length?rest[i%rest.length]:null; nfRetire([nfKey(f)]); if(nx) nfGo(nx); };
  const clr=el('button','nfclear',NF_TOUR?'Skip tour':'Clear all'), say=el('span','nfhint'); clr.type='button'; nfDouble(clr,()=>nfRetire(NEW_FEATURES.map(nfKey)),()=>{ say.textContent=NF_TOUR?'Double-tap to skip the tour':'Double-tap to clear all'; });
  const cw=el('div','nfclr'); cw.append(clr,say); nfBox.append(hd,el('div','',f.text),nav,got,cw); nfPlace(f,dot); }
/* PD-203: clear-all must be deliberate: a double click / double tap or a ~600 ms press fires it; a single tap only shows the hint */
function nfDouble(b,fire,hint){ let last=0,lp=0,fired=false;
  b.addEventListener('pointerdown',()=>{ fired=false; clearTimeout(lp); lp=setTimeout(()=>{ fired=true; fire(); },600); });
  for(const ev of ['pointerup','pointercancel','pointerleave']) b.addEventListener(ev,()=>clearTimeout(lp));
  b.addEventListener('contextmenu',e=>e.preventDefault());
  b.addEventListener('click',()=>{ if(fired){ fired=false; return; } const now=performance.now(); if(last&&now-last<500){ last=0; fire(); } else { last=now; hint(); } }); }
function nfResume(){ const un=nfUnseen(); if(un.length) nfGo(un.find(f=>nfKey(f)===nfLast)||un[0]); }
// PD-163: Prev / Next walk the unseen entries in list order (wrapping); an anchor on the other room is reached with the existing Design | Play switch (#roomsw), then the callout opens once its dot is visible.
function nfStep(dir){ const un=nfUnseen(); if(!un.length) return; const i=un.indexOf(nfOpen); nfGo(un[((i<0?(dir>0?-1:0):i)+dir+un.length)%un.length]); }
function nfGo(f){ nfCollapse(); const inDesign=document.body.classList.contains('design'); if(f.room&&((f.room==='design')!==inDesign)) $('roomsw').click();
  if(f.pane){ const pt=document.querySelector('#paneltabs [data-pane='+f.pane+']'); if(pt&&pt.offsetParent) pt.click(); }
  let n=0; const iv=setInterval(()=>{ if(n<4&&f.room==='design'&&document.body.classList.contains('design')){ const a=nfAnchor(f); if(a) a.scrollIntoView({block:'center'}); }   /* the Design panel is long: bring a far anchor (Export) on screen so its dot can show */
    nfRender(); const d=nfDots.get(nfKey(f)); if(d&&!d.hidden){ clearInterval(iv); nfShow(f,d); } else if(++n>25){ clearInterval(iv); } },80); }
const nfShown=t=>{ if(!t) return false; const r=t.getBoundingClientRect(), cs=getComputedStyle(t); return r.width>0&&r.height>0&&cs.visibility!=='hidden'&&cs.display!=='none'; };
function nfAnchor(f){ const ts=[...document.querySelectorAll(f.anchor)]; let t=ts.find(nfShown)||ts.find(x=>x.closest("#dmenu"))||ts[0];   // PD-142.38.42: the anchor may list alternatives (#modesw,#roomsw); take the first one that is on screen
  if(t&&t.closest('#dmenu')&&!$('drawer').classList.contains('open')) t=$('drawerbtn'); return t; }
const nfDots=new Map();
function nfRender(){ if(!NF_ON) return; const un=nfUnseen(), stack=new Map(); let here=0; for(const [k,d] of [...nfDots]) if(!un.some(f=>nfKey(f)===k)){ d.remove(); nfDots.delete(k); }
  for(const f of un){ const k=nfKey(f); let d=nfDots.get(k); if(!d){ d=el('button','nfdot'); d.type='button'; d.dataset.feature=f.id; d.setAttribute('aria-label','New: '+f.card); d.onclick=e=>{ e.stopPropagation(); if(nfOpen===f) nfCollapse(); else nfShow(f,d); }; document.body.append(d); nfDots.set(k,d); }
    const t=nfAnchor(f), r=t&&t.getBoundingClientRect(), vis=!!r&&r.width>0&&r.height>0&&getComputedStyle(t).visibility!=='hidden'&&getComputedStyle(t).display!=='none'&&r.bottom>0&&r.top<innerHeight;
    d.hidden=!vis; if(vis){ here++; const n=stack.get(t)||0; stack.set(t,n+1); const per=Math.max(1,Math.min(6,Math.floor((r.right-6)/18)+1)); d.style.left=(r.right-4-(n%per)*18)+'px'; d.style.top=(r.top+4+Math.floor(n/per)*18)+'px';   /* a narrow anchor at the screen edge wraps sooner so no dot runs off the left edge */   /* PD-142.38.67: more than six dots on one anchor wrap to a second row instead of running under the centred title toast */ } d.classList.toggle('later',nfOpen!==f&&nfCollapsedOnce.has(k)); }
  const all=$('nfall'); if(all){ all.hidden=!un.length; all.querySelector('span').textContent=`What's new (${un.length})`; all.title=here===un.length?'':'The others are on another tab or room: Design/Play, Look/Bag/Sets, Table/Games/Log'; } }
const nfCollapsedOnce=new Set();
if(NF_ON){ document.body.append(nfBox);
  const all=el('button','di'); all.id='nfall'; all.type='button'; all.setAttribute('role','menuitem'); all.append(el('span','',"What's new")); all.onclick=()=>{ closeDrawer(); nfResume(); }; $('dmenu').prepend(all);   // PD-203: first in the menu = the far end from Design | Play (the menu opens upward, so it is the top on screen)
  document.addEventListener('pointerdown',e=>{ if(nfOpen&&!e.target.closest('.nfbox,.nfdot')){ nfCollapsedOnce.add(nfKey(nfOpen)); nfCollapse(); } },true);
  addEventListener('keydown',e=>{ if(e.key==='Escape'&&nfOpen){ nfCollapsedOnce.add(nfKey(nfOpen)); nfCollapse(); } },true);
  setInterval(()=>{ nfRender(); if(nfOpen){ const d=nfDots.get(nfKey(nfOpen)); if(d&&!d.hidden) nfPlace(nfOpen,d); else nfCollapse(); } },400); nfRender(); }
window.__nfEntries=NEW_FEATURES; window.__nf={ on:NF_ON, unseen:()=>nfUnseen().map(nfKey), render:nfRender };
$('roomsw').onclick=roomSwitch;
$('rand').onclick=()=>randomize();   // not randomize itself: the click event would arrive as noBuild and skip the rebuild
$('roll').onclick=()=>goPlay();   // PD-142.38 slice 2: a pure switch; in roll view only the dock's Roll button throws
addEventListener('keydown',e=>{
  const typing=e.target.tagName==='INPUT'&&e.target.type==='text';
  if((e.ctrlKey||e.metaKey)&&!typing&&(e.key==='z'||e.key==='Z'||e.key==='y')){ e.preventDefault(); (e.key==='y'||e.shiftKey)?redo():undo(); return; }
  if(e.target.tagName==='INPUT'&&e.target.type!=='checkbox') return;
  if(bag&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.repeat&&e.target.tagName!=='TEXTAREA'&&e.target.tagName!=='SELECT'&&roomNow()==='play'&&$('bagsheet').hidden){   /* sheet-pane stage 4: g = whose turn, [ ] = previous / next tracker row (the turn does not change), / = find */
    const rows=(bag.init&&bag.init.rows)||[], turn=rows[bag.init&&bag.init.turn]||rows[0];
    if(e.key==='g'){ if(turn) openLookup({name:turn.name}); }
    else if((e.key==='['||e.key===']')&&rows.length){ const i=lookup&&lookup.name!=null?rows.findIndex(r=>r.name===lookup.name):rows.indexOf(turn); openLookup({name:rows[((i<0?0:i)+(e.key==='['?-1:1)+rows.length)%rows.length].name}); }
    else if(e.key==='/'){ e.preventDefault(); openLookup({find:''}); } }
  if(e.code==='Space'){e.preventDefault(); if(!rolling&&(!game||designRoom)) randomize();} if(e.key==='r') rKey(); if((e.key==='h'||e.key==='H')&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey) toggleFull(); if((e.key==='t'||e.key==='T')&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey) holdTop(true); });
addEventListener('keyup',e=>{ if(e.key==='t'||e.key==='T') holdTop(false); });
addEventListener('blur',()=>holdTop(false));
$('hint').textContent=['Design room: the Look settings, with Undo and Redo on top. Play room: Table, Sheet, Games and Log tabs. The Design | Play switch changes room; nothing in Design throws dice.','drag = turn dice · right-drag or two fingers = orbit · scroll or pinch = zoom · double-click = reset view','Play: type a roll in the dock (2d6+3; 2d20kh keeps the highest, 4d6dl drops the lowest) or tap a preset chip, then Roll · tap a die to hold it · flick to throw again','space = randomize (Design) · ctrl+z / ctrl+y = undo / redo · r = roll (Play) · h = full view · g [ ] / = look up the tracker (Play)','hold the total, or hold t = top-down look at the dice (controls step aside)','drawer (the stacked-circles button) = sound, reset view, full view, hints, pause spin, reset to defaults'].join('\n');

/* ---------- interaction: drag-rotate with inertia, roll with a bounce ---------- */
const angVel=new THREE.Vector3(0,.5,0.08); let dragging=false, last=null;
const cv=renderer.domElement;
const views={show:{az:0,el:0}, roll:{az:0,el:0}};   // each view keeps its own camera angle and zoom, so repositioning the roll view leaves the showcase alone
const orbit={ get az(){return (rolling?views.roll:views.show).az;}, set az(v){(rolling?views.roll:views.show).az=v;}, get el(){return (rolling?views.roll:views.show).el;}, set el(v){(rolling?views.roll:views.show).el=v;} };
const getZoom=()=>rolling?state.rollZoom:state.zoom, setZoom=z=>{ if(rolling) state.rollZoom=z; else state.zoom=z; };
if(new URLSearchParams(location.search).get('zoom')) state.zoom=state.rollZoom=+new URLSearchParams(location.search).get('zoom'); let orbiting=false;      // right-drag orbits the camera; left-drag turns the dice
cv.addEventListener('contextmenu',e=>e.preventDefault());
function resetView(){ camManual=false; orbit.az=0; orbit.el=0; setZoom(1);
  if(!rolling){ rig.quaternion.identity(); dice.forEach(d=>{ if(d.showQ) d.mesh.quaternion.copy(d.showQ); else d.mesh.quaternion.identity(); }); angVel.set(0,0,0); }   // PD-142.38.39: in the Design showcase Reset view also brings every die back to face-on (a die turned by hand or by the spin, or one carried over a rebuild, stayed cocked); in Play the dice lie as thrown
  save(); }
cv.addEventListener('dblclick',resetView);   // resets the view you are in
const ptrs=new Map(); let pinch=null;       // active touch/mouse pointers: one finger turns the dice, two fingers pinch-zoom and orbit
const pinchState=()=>{ const [a,b]=[...ptrs.values()]; return {d:Math.hypot(a[0]-b[0],a[1]-b[1])||1, m:[(a[0]+b[0])/2,(a[1]+b[1])/2]}; };
cv.addEventListener('pointerdown',e=>{ ptrs.set(e.pointerId,[e.clientX,e.clientY]); cv.setPointerCapture(e.pointerId);
  if(ptrs.size===2){ dragging=false; orbiting=false; flick=null; pinch=pinchState(); return; }
  if(e.button===2){ orbiting=true; last=[e.clientX,e.clientY]; return; }
  flick=rolling&&e.button===0?{x:e.clientX,y:e.clientY,t:performance.now()}:null;
  if(rolling||e.button!==0) return; dragging=true; last=[e.clientX,e.clientY];});
function flickVel(dx,dy,ms){        // screen swipe (px, ms) -> table-plane throw velocity: screen right/up become the camera's right/away directions on the mat
  camera.updateMatrixWorld(); const m=camera.matrixWorld.elements, f=new THREE.Vector3(); camera.getWorldDirection(f);
  let rx=m[0],rz=m[2],fx=f.x,fz=f.z; const rl=Math.hypot(rx,rz)||1, fl2=Math.hypot(fx,fz)||1; rx/=rl; rz/=rl; fx/=fl2; fz/=fl2;
  const sp=THREE.MathUtils.clamp(Math.hypot(dx,dy)/ms*11,7,30), l=Math.hypot(dx,dy)||1, ux=dx/l, uy=-dy/l;   // 1 px/ms (a lazy swipe) is about 11 units/s, a hard flick saturates at 30
  const dep=uy>0?uy*flickDepthFrac(Math.abs(ux),uy):uy;   // PD-199: an up swipe's 'in' (toward the back wall) shrinks the more vertical it is (see docs/design/flick-model.md); down and sideways keep their feel
  return {x:(rx*ux+fx*dep)*sp, z:(rz*ux+fz*dep)*sp, sp}; }   // sp: the gesture speed, which also sets the launch height (flickLaunchVy)
// PD-199 flick model tuning (docs/design/flick-model.md)
const FLICK_DEPTH_AT_45=.55;       // share of an up swipe's vertical screen component that goes 'in' at 45 degrees from vertical (the old fixed value, PD-142.38.65)
const FLICK_DEPTH_MAX=1;           // cap of that share for flatter swipes (70 degrees reaches ~.97)
const FLICK_LIFT_BOOST=1.25;       // flick launch height (the 13..20 u/s up-speed) x this at every gravity
const FLICK_LIFT_GRAV_EXP=.12;     // extra lift for gravity above the default feel: x (g/default)^this; 1 at and below default (46x at the slider top gives about 1.6)
function flickDepthFrac(sx,uy){ const s=Math.sin(Math.atan2(sx,uy)); return Math.min(FLICK_DEPTH_MAX,FLICK_DEPTH_AT_45*2*s*s); }   // 0 at vertical, FLICK_DEPTH_AT_45 at 45 deg, rising smoothly to the cap (2 sin^2 theta: zero slope at vertical)
const FLICK_SPEED_LO=7, FLICK_SPEED_HI=30;   // the gesture-speed clamp (units/s; 11 per px/ms): lazy ~0.64 px/ms and below .. hard ~2.7 px/ms and above
const FLICK_LAUNCH_MIN=8, FLICK_LAUNCH_MAX=20;   // gesture launch up-speed at default gravity before liftK: slowest .. fastest flick (the R key / Roll button / shake keep the random 13..20 and never use these)
const FLICK_LAUNCH_SPEED_HI=21;            // gesture speed (sp) that already gives the full FLICK_LAUNCH_MAX: ~1.9 px/ms, a typical-hard phone swipe (the horizontal speed clamp stays 7..30, so hard flicks still go sideways as far as before)
const FLICK_MIN_PX=30, FLICK_MIN_PX_MOUSE=36, FLICK_MAX_MS=450;   // a flick registers from this drag distance (CSS px) and within this duration; a < 8 px, < 400 ms release on a die is still the tap-to-hold, a 500 ms press the die menu (neither is a flick)
const FLICK_CURVE=.7;                       // speed->launch curve exponent (t^curve): .5 keeps a typical 1.7 px/ms flick at ~16.4 (today's 13..20 mean 16.5) while a lazy flick reaches down to MIN
const FLICK_JITTER=.05;                     // +-5% natural variation of a gesture throw
const FLICK_SPIN_MIN_FRAC=.45, FLICK_SPIN_MAX_FRAC=1.1;   // gesture spin as a fraction of today's (R key / Roll / shake) spin: slowest gesture .. full-strength flick; lerped on the same t^FLICK_CURVE as the launch speed, so a typical flick (t^curve .86) is ~1.0
const FLICK_SPIN_JITTER=.22;                // +-22% random spin per die (the launch speed only gets +-5%)
/* d2 coin flick spin (owner request): a coin thrown by a flick or mouse drag gets extra end-over-end spin about the horizontal axis perpendicular to the throw, as if flipped by a thumb. Tuning lives here; a user option will plug in later. Only the d2 coin and d2~square (never d2~d6 or any other die).
   spin: rad/s at a typical flick (before the gravity throwK); speedLo/speedHi: strength factor at the slowest/fastest gesture (lerped on flickT); inwardBias: chance the flip runs forward (toward the throw direction, i.e. into the tray) instead of back; jitter: +- random share of the strength. */
const COIN_FLIP={spin:26, speedLo:.7, speedHi:1.25, inwardBias:.75, jitter:.25};
const isCoin=d=>d&&(d.name==='d2'||d.name==='d2~square');
function coinFlipSpin(vx,vz,sp,r1,r2){ const l=Math.hypot(vx,vz); if(l<1e-6) return null; const sgn=r1<COIN_FLIP.inwardBias?1:-1, k=COIN_FLIP.spin*(COIN_FLIP.speedLo+flickT(sp)*(COIN_FLIP.speedHi-COIN_FLIP.speedLo))*(1+COIN_FLIP.jitter*(2*r2-1))*sgn;
  return {x:vz/l*k, y:0, z:-vx/l*k}; }   // y x dir: a wheel rolling along the throw
function flickT(sp){ return Math.pow(THREE.MathUtils.clamp((sp-FLICK_SPEED_LO)/(FLICK_LAUNCH_SPEED_HI-FLICK_SPEED_LO),0,1),FLICK_CURVE); }
function flickSpinScale(sp,r){ return (FLICK_SPIN_MIN_FRAC+flickT(sp)*(FLICK_SPIN_MAX_FRAC-FLICK_SPIN_MIN_FRAC))*(1+FLICK_SPIN_JITTER*(2*r-1)); }
function flickLaunchVy(sp,r){ const t=THREE.MathUtils.clamp((sp-FLICK_SPEED_LO)/(FLICK_LAUNCH_SPEED_HI-FLICK_SPEED_LO),0,1); return (FLICK_LAUNCH_MIN+Math.pow(t,FLICK_CURVE)*(FLICK_LAUNCH_MAX-FLICK_LAUNCH_MIN))*(1+FLICK_JITTER*(2*r-1)); }
function flickLiftK(g=state.gravity){ return FLICK_LIFT_BOOST*Math.pow(Math.max(1,g/GRAV_DEF),FLICK_LIFT_GRAV_EXP); }
let flick=null;           // roll view: a quick one-finger swipe throws the dice again
const endPtr=e=>{ const fl=flick; flick=null; if(fl&&e.type==='pointerup'&&ptrs.size===1&&!pinch&&Math.hypot(e.clientX-fl.x,e.clientY-fl.y)<8&&performance.now()-fl.t<400){ const hi=pickDie(e.clientX,e.clientY); if(hi>=0&&toggleHold(hi)) { ptrs.delete(e.pointerId); return; } }   // a short tap on a settled die holds or releases it
   if(fl&&e.type==='pointerup'&&ptrs.size===1&&!pinch&&rolling&&Math.hypot(e.clientX-fl.x,e.clientY-fl.y)>(e.pointerType==='mouse'?FLICK_MIN_PX_MOUSE:FLICK_MIN_PX)&&performance.now()-fl.t<FLICK_MAX_MS) dockRoll(true,flickVel(e.clientX-fl.x,e.clientY-fl.y,Math.max(30,performance.now()-fl.t)));   // PD-142.38.49: the swipe's direction and speed carry into the throw
  ptrs.delete(e.pointerId); pinch=null; dragging=false; orbiting=false; if(ptrs.size===1){ last=[...ptrs.values()][0]; } };
cv.addEventListener('pointerup',endPtr); cv.addEventListener('pointercancel',endPtr);
cv.addEventListener('pointermove',e=>{
  if(ptrs.has(e.pointerId)) ptrs.set(e.pointerId,[e.clientX,e.clientY]);
  if(ptrs.size>=2&&pinch){ const p=pinchState();
    if(rolling) camManual=true; setZoom(THREE.MathUtils.clamp(getZoom()*pinch.d/p.d,.35,2.4));                       // fingers apart -> closer
    orbit.az-=(p.m[0]-pinch.m[0])*.006; orbit.el=THREE.MathUtils.clamp(orbit.el+(p.m[1]-pinch.m[1])*.006,-1.4,1.4); pinch=p; save(); return; }
  if(orbiting){ if(rolling) camManual=true; const dx=e.clientX-last[0], dy=e.clientY-last[1]; last=[e.clientX,e.clientY]; orbit.az-=dx*.006; orbit.el=THREE.MathUtils.clamp(orbit.el+dy*.006,-1.4,1.4); return; }
  if(!dragging) return;
  const dx=e.clientX-last[0], dy=e.clientY-last[1]; last=[e.clientX,e.clientY];
  const ax=new THREE.Vector3(dy,dx,0), len=ax.length(); if(!len) return;
  spinBy(new THREE.Quaternion().setFromAxisAngle(ax.normalize(),len*.012));
  angVel.copy(ax).multiplyScalar(len*.9); });
cv.addEventListener('wheel',e=>{e.preventDefault(); if(rolling) camManual=true; setZoom(THREE.MathUtils.clamp(getZoom()*(1+e.deltaY*.001),.35,2.4)); save();},{passive:false});
function spinBy(q){ if(isMulti()) dice.forEach(d=>d.mesh.quaternion.premultiply(q)); else rig.quaternion.premultiply(q); }
const randQuat=()=>{ const u=rng(), v=rng()*2*Math.PI, w=rng()*2*Math.PI, a=Math.sqrt(1-u), b=Math.sqrt(u); return new THREE.Quaternion(a*Math.sin(v),a*Math.cos(v),b*Math.sin(w),b*Math.cos(w)); };   // uniform random orientation (Shoemake) from the app RNG, so seeded rolls repeat

function resize(){ const w=stage.clientWidth,h=stage.clientHeight; renderer.setSize(w,h,false); camera.aspect=w/h;
  const sh=$('shelf'), band=(!document.body.classList.contains('inroll')&&sh.offsetParent)?Math.max(0,h-sh.offsetTop):0;   // the showcase is centred above the shelf: shift the view up by half the shelf's height (less on a phone, where the name text above is close)
  camera.setViewOffset(w,h,0,Math.round(band*(innerWidth<=760?.3:.5)),w,h); camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(stage); resize();
addEventListener('resize',()=>{ resize(); }); addEventListener('orientationchange',()=>setTimeout(()=>{ resize(); window.scrollTo(0,0); },250)); if(window.visualViewport) visualViewport.addEventListener('resize',resize);

/* ---------- physics roll (cannon-es) ---------- */
const ROLL_DROP=.105;   // PD-142.38.61/.65: fraction of the view height the roll view's dice are moved down (.15 put them a little too far down; .65 backed it off by 30%)
let topHold=false, topBlend=0;     // hold the total (or the t key) in the roll view: the camera swings straight overhead to check the dice, and returns on release
function holdTop(on){ topHold=!!on&&rolling; $('result').classList.toggle('peek',topHold); document.body.classList.toggle('peek',topHold); }
let placed=false, placing=false;   // placed: the dice are set out on the mat at rest, no roll yet (the next roll throws them from where they lie)
let world=null, bodies=[], rolling=false, rollT=0, restT=0, settled=false, retries=0, freeTries=0, camBlend=0;
let fitArmed=false, fitTarget=null, camManual=false;   // roll camera: one fit per throw, taken when every die has stopped moving (owner: no slow creep while the dice roll; no auto zoom after a manual camera move, the next roll sorts it out)
let rerollPhase=false;   // a reroll (lean or r modifier) is in flight: the camera keeps its pull-back instead of zooming in while the rerolled dice fly (owner), and re-fits once they settle
let rollFit=1;   // temporary camera pull-back (1 = the default roll view): dice that settle wide of the view ease it out until they are all in, and it eases back at the next throw
const ROLL_DIR={y:.788,z:.615}, ROLL_AZ=-Math.PI/2;   // roll view: camera 90° to the left, higher up (the tray is wide along z, which is screen-horizontal from there)
let diceMat,matMat,ccDD,ccDM;
const throwK=()=>Math.max(.5,Math.min(8,Math.sqrt(-gravityY()/GRAV_OLD)));   // PD-169: velocities and spins scale with sqrt(g) so a throw flies the same arc (same apex, same reach, same turns) at any gravity; exactly 1 at the default
/* PD-195 / PD-201: a die resting on the mat creeps (solver residual ~ g*dt) and every ~0.35 s hops until the 3.5 s damping, which also keeps resetting the 1 s sleep timer. Above the default gravity that starts at once, so there a die sleeps after 0.1 s of being slow for the whole roll. At the default gravity the flight and tumble stay exactly as they were (seeded outcomes), and the quiet-down applies only once the roll has settled (the result is read): sleep after 0.1 s, and 20 solver iterations while every die is slow. docs/design/dice-twitch-diagnosis.md */
const sleepTimeFor=()=>(state.gravity>GRAV_DEF*1.001||calmNow)?.1:1;   // PD-201: at the default gravity the same applies once every die is slow (calmNow, set by tuneSolver), not for the flight and tumble: seeded outcomes stay as they were
const voidLog=[];   // test hook (tools/oddball/fairness.mjs): |z| of the face normal of every clean void rest that was thrown again (1 = an end cap of a long or sphere die)
let _rtV=null; const realTop=b=>{ const vs=b.shapes[0]&&b.shapes[0].vertices; if(!vs) return b.boundingRadius; if(!_rtV) _rtV=new CANNON.Vec3(); let m=-1e9; for(const v of vs){ b.quaternion.vmult(v,_rtV); if(_rtV.y>m) m=_rtV.y; } return m; };
let wallMask=null, calmNow=false; const WALL_GROUP=2, WALL_T=.3, COCK_FLAT=.985, COCK_LIFT=.1, POINT_SPIN_DAMP=.97;
function cockFlatFor(faces,labs){ let mn=Math.PI; const f=faces.filter((_,i)=>labs[i]!=null); for(let i=0;i<f.length;i++)for(let j=i+1;j<f.length;j++){ const a=Math.acos(Math.max(-1,Math.min(1,f[i].n.dot(f[j].n)))); if(a>1e-3&&a<mn) mn=a; } return Math.max(COCK_FLAT,Math.cos(mn/4)); }   // oddball dice: faces closer than ~10 degrees need a stricter cocked test (d60, d120)
/* Dreidel (docs/design/dreidel-spike.md): a spun top, not a tumbling die. Its launch (startRoll), the damping rules and the settle cap are isolated behind b.drd / dice[i].dreidel; every other die is untouched.
   Tunable (?debug panel, saved with the other debug settings under prettydice.debug.v1 .dreidel): omega is log-normal around omegaMed (sigma omegaSigma) clamped to omegaMin..omegaMax; a flick shifts it by its strength; the axis starts tilted tiltMin..tiltMax rad (skewed small), damp = angular damping while standing, maxT = sim seconds before a spinner that will not fall is read as it is (a lean). */
const DRD_DEF={omegaMed:46,omegaSigma:.6,omegaMin:8,omegaMax:130,tiltMin:.02,tiltMax:.26,damp:.05,fric:14,tossVy:10,flywheel:4,gyro:1,bevel:1,roundFric:2.5,fizzle:.1,maxT:20,tip:.002};   // measured in the app (tools/dreidel-spike/app-measure.sh): the app's convex hull has a true flat tip face that scrubs spin, so the spike's tip .01 + omega 62 gave a 1.4 s median; tip .002 + omega 82 gives about 4 s standing, 4.8 s to rest
const DRD={...DRD_DEF};
try{ const o=JSON.parse(localStorage.getItem('prettydice.debug.v1')||'{}').dreidel; if(o&&typeof o==='object') for(const k of Object.keys(DRD_DEF)) if(Number.isFinite(+o[k])) DRD[k]=+o[k]; }catch{}
globalThis.__DREIDEL={tip:DRD.tip};   // read by dreidelVerts (oddball.js)
/* Physics cannon lacks for a top: it integrates the angular velocity, not the angular momentum, so a spinning body gets no gyroscopic behaviour. Each step (a) the transverse part of the body-frame angular velocity is turned about the spin axis by the torque-free Euler rate (Is-It)/It * wz * dt (exact for a symmetric top), which is what makes a fast spin hold the axis up and a slow one wobble and fall; (b) while the point touches the mat, torsional friction of the contact patch slows the spin about the axis (fric rad/s^2 constant, the contact solver has no torque for it). No other change is made to the spin, so the slow-down and the fall are the physics, not a scripted timer. */
const _dq=new CANNON.Quaternion(), _dw=new CANNON.Vec3();
function dreidelStep(b,dt){ const I=b.drdI, q=b.quaternion; q.conjugate(_dq); _dq.vmult(b.angularVelocity,_dw); let wz=_dw.z;
  const vs=b.shapes[0].vertices, r1=2*(q.x*q.y+q.w*q.z), r2=1-2*(q.x*q.x+q.z*q.z), r3=2*(q.y*q.z-q.w*q.x); let low=1e9; if(b.drdSphere) low=r3*b.drdSphere.zc-b.drdSphere.r; else for(let i=0;i<vs.length;i++){ const v=vs[i], wy=r1*v.x+r2*v.y+r3*v.z; if(wy<low) low=wy; }   // lowest point of the hull, world y
  if(b.position.y-TABLE_Y+low<.04&&wz!==0) wz-=Math.sign(wz)*Math.min(Math.abs(wz),DRD.fric*(b.drdSphere?DRD.roundFric:1)*dt);
  const th=DRD.gyro?(I.s-I.t)/I.t*wz*dt:0, c=Math.cos(th), s=Math.sin(th), x=_dw.x*c-_dw.y*s, y=_dw.x*s+_dw.y*c; _dw.set(x,y,wz); q.vmult(_dw,b.angularVelocity); }
/* A dreidel throw (a roll, a game spin or a re-roll of a leaning one): starts just above the mat at (x,z), thrown up at tossVy already spinning about its own axis, the axis off vertical by up to tiltMax (seeded). It lands on its point, bounces and goes on spinning; the fall is the physics (dreidelStep). */
function dreidelLaunch(b,d,x,z,sp){
  const tipD=d.tipD||(d.tipD=-Math.min(...d.verts.map(v=>v.z))), om=dreidelOmega(sp,rng(),rng()), sgn=rng()<.5?1:-1, th=DRD.tiltMin+(DRD.tiltMax-DRD.tiltMin)*Math.pow(rng(),1.5), az=rng()*6.2832;
  const ax=new THREE.Vector3(Math.sin(th)*Math.cos(az),Math.cos(th),Math.sin(th)*Math.sin(az)), dq=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),ax).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-Math.PI/2));
  b.position.set(x,TABLE_Y+tipD+.8,z); b.quaternion.set(dq.x,dq.y,dq.z,dq.w); d.mesh.quaternion.copy(dq);
  b.velocity.set((rng()-.5)*1.2,DRD.tossVy*(.8+.4*rng())*(sp==null?1:.85+.3*flickT(sp)),(rng()-.5)*1.2); b.angularVelocity.set(ax.x*sgn*om,ax.y*sgn*om,ax.z*sgn*om); b.angularDamping=DRD.damp; b.drd=true; b.dreidelOmega=om; b.dreidelTilt=th;
  if(d.drdI){ const I={s:d.drdI.s*DRD.flywheel,t:d.drdI.t*DRD.flywheel}; b.inertia.set(I.t,I.t,I.s); b.invInertia.set(1/I.t,1/I.t,1/I.s); b.updateInertiaWorld(true); b.drdI=I; }   // real moments of inertia (cannon's default is the bounding box's); with the gyroscopic step the spin is what holds it up
}
const dreidelAxisY=b=>{ const q=b.quaternion; return 2*(q.y*q.z-q.w*q.x); };   // world y of the die's long (z) axis
const dreidelStanding=b=>!!b.drd&&Math.abs(dreidelAxisY(b))>.5;   // still up on its point (within about 60 degrees of vertical): spinning, so no late damping, point-spin damping or sleep
function dreidelOmega(sp,r1,r2){ const weak=(r1*9973)%1<DRD.fizzle?.3:1, g=Math.sqrt(-2*Math.log(r1+1e-12))*Math.cos(6.283185*r2), z=sp==null?g:(flickT(sp)-.5)*3.2+.3*g; return Math.min(DRD.omegaMax,Math.max(DRD.omegaMin,weak*DRD.omegaMed*Math.exp(DRD.omegaSigma*z))); }
function tuneSolver(){ if(!world) return; const hi=state.gravity>GRAV_DEF*1.001; calmNow=state.gravity>=GRAV_DEF*.999; if(calmNow) for(const b of bodies){ if(b.velocity.lengthSquared()+b.angularVelocity.lengthSquared()>=1){ calmNow=false; break; } } world.solver.iterations=(calmNow&&hi)?20:10; world.solver.quiet=calmNow;
  bodies.forEach((b,i)=>{ if(!b.comDir) return; const to=b.unst?1:0; let f=Math.max(0,Math.min(1,b.comF+Math.max(-1,Math.min(1,to-b.comF))*(1/60)/COM_RAMP)); f=(!to&&f<.01)?0:f; b.comF=f; const m=COM_OFFSET*(dice[i]?dice[i].r:1)*f; for(let k=0;k<b.shapeOffsets.length;k++){ const o=b.shapeOffsets[k], b0=b.shapeBase&&b.shapeBase[k]; o.set((b0?b0.x:0)+b.comDir[0]*m,(b0?b0.y:0)+b.comDir[1]*m,(b0?b0.z:0)+b.comDir[2]*m); } b.aabbNeedsUpdate=true; if(!f&&!b.unst) b.comDir=null; });   // the temporary offset ramps in and out over COM_RAMP s so that no contact is ever popped
  bodies.forEach((b,i)=>{ let t=sleepTimeFor();
    /* Point-spin (owner: a d20 lazily spins on a vertex for seconds). A die poised on one corner, nearly still, keeps its spin about the vertical for 2-10 s because only .1/s (.5/s after 3.5 s) of damping acts on it and a real vertex has torsional friction the solver lacks; it also never goes sleepy, so the early topple below never fires. While it is cocked, not propped on another die and barely moving, damp that spin hard so it goes sleepy and the topple below (or gravity) finishes it. */
    if(!placing&&dice[i]&&!dice[i].dreidel&&!isCoin(dice[i])&&!b.free&&b.type===CANNON.Body.DYNAMIC&&rollT>1&&b.position.y<TABLE_Y+2.4&&b.velocity.lengthSquared()<.09&&b.angularVelocity.lengthSquared()>.04){ const ti=tiltInfo(i);
      b.angularDamping=(ti.flat<(dice[i].cockFlat||COCK_FLAT)&&!bodies.some((o,j)=>j!==i&&b.position.distanceTo(o.position)<2.2*(dice[i].r+dice[j].r)))?POINT_SPIN_DAMP:(rollT>3.5?.5:.1); }
    else if(b.angularDamping===POINT_SPIN_DAMP&&!dice[i].dreidel) b.angularDamping=rollT>3.5?.5:.1;
    if(calmNow&&!placing&&dice[i]){ const ti=tiltInfo(i), still=b.unst&&b.unstT>.5&&b.velocity.lengthSquared()+b.angularVelocity.lengthSquared()<.01&&!bodyStab(i).wall, cocked=ti.flat<(dice[i].cockFlat||COCK_FLAT)||ti.lift>COCK_LIFT||still;   // still: the stability gate holds it motionless with its centre of mass off the support (a near-flat edge rest the cock test cannot see)
      if(!hi&&(cocked||b.free)) t=1; else if(!hi) t=.1; }
    if(b.unst) t=1e9;
    if(b.sleepTimeLimit!==t) b.sleepTimeLimit=t; }); }   // 20 iterations only while every die is slow and above the default gravity (10 is enough at default; the 2x arc in gravity.spec depends on 10 in flight). At the default gravity (PD-201): a flat die sleeps after 0.1 s once all are slow (a creep-driven hop would reset the 1 s timer); a cocked one is toppled early and keeps 1 s meanwhile so it is never frozen on an edge
function gravityY(){ const x=state.gravity; return Math.abs(x-GRAV_DEF)<1e-9?-GRAV_OLD:-x*GRAV_REAL; }   // the default is exactly the old -34
function setGravity(x,persist=true){ x=+x; if(!isFinite(x)) return; state.gravity=Math.max(GRAV_LO,Math.min(GRAV_HI,x)); if(world){ world.gravity.set(0,gravityY(),0); bodies.forEach(b=>{ b.sleepTimeLimit=sleepTimeFor(); b.wakeUp&&b.wakeUp(); }); } if(persist) save(); syncGravityUI(); }
function syncGravityUI(){ const x=state.gravity, el=$('gravity'); if(!el) return; if(document.activeElement!==el) el.value=gravToPos(x); $('gravityv').textContent=(x<.1?x.toFixed(3):x.toFixed(2))+'x realistic'+(Math.abs(x-GRAV_DEF)<1e-9?' (default)':''); }
function applyContacts(){ if(!ccDD) return; ccDD.friction=state.fricDice; ccDM.friction=state.fricMat; ccDD.restitution=ccDM.restitution=state.bounce; }
// One table for every ring drawn on the mat: each meaning gets its own colour (never reuse one; hold = gold, cocked/invalid = red-magenta). Settings and games reuse it.
const RING_COLORS={hold:0xf2c14e, cocked:0xff2d6f, cup:0x6ec6ff, reroll:0x4be08a}; document.documentElement.style.setProperty('--hold-col','#'+RING_COLORS.hold.toString(16).padStart(6,'0'));   // cup: a die that is under the cup (Liar's Dice): never gold (held) or red-magenta (cocked); the panel dots use the same blue
let storyDeal=null, holdRolling=false;   // holdRolling: whether the mat was rolling when the lobby took it (put back on release); the lobby itself is bag.hold   // Story dice: {fp, glyphs:[[glyph per face] per die]} for the running game; specsFor/buildDice paint these on the faces
let game=null, gameAwaiting=false, gameMsg='', gendAsk=false;   // the running game (see the games section near the end)
let held=new Set(), holdRings=[], heldPose={}, restoring=null, restoreTries=0;   // heldPose[i]: the face of record (label, orientation, rest height) a bumped held die is put back to       // PD-142.1: dice the player has locked; a roll throws only the others
function dropHoldRings(){ for(const m of holdRings){ m.parent&&m.parent.remove(m); m.geometry.dispose(); m.material.dispose(); } holdRings=[]; }
function clearHolds(){ held.clear(); heldPose={}; restoring=null; dropHoldRings(); updateHoldUI(); }
function faceLabel(i,q){ const d=dice[i], four=d.down; let best=0, bv=four?1e9:-1e9; d.faces.forEach((f,k)=>{ const y=f.n.clone().applyQuaternion(q).y; if(four?y<bv:y>bv){bv=y;best=k;} }); return d.labs[best]; }
function recordHolds(){ for(const k of Object.keys(heldPose)) if(!held.has(+k)) delete heldPose[k];   // face of record is taken when a die is first held
  if(!settled||restoring) return; for(const i of held){ if(heldPose[i]||!bodies[i]) continue; const b=bodies[i], q=new THREE.Quaternion(b.quaternion.x,b.quaternion.y,b.quaternion.z,b.quaternion.w); heldPose[i]={q,y:b.position.y,label:faceLabel(i,q)}; } }
function syncHoldRings(){ dropHoldRings(); recordHolds(); if(!rolling) return;
  for(const i of held){ if(!bodies[i]||!dice[i].mesh.visible) continue; const r=(dice[i].r||1)*1.25, m=new THREE.Mesh(new THREE.RingGeometry(r*.8,r,64),new THREE.MeshBasicMaterial({color:RING_COLORS.hold,transparent:true,opacity:.95,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
    m.renderOrder=11; m.rotation.x=-Math.PI/2; m.userData={i}; m.position.set(bodies[i].position.x,TABLE_Y+.05,bodies[i].position.z); rig.add(m); holdRings.push(m); }
  updateHoldUI(); }
function updateHoldUI(){ for(const m of holdRings) m.visible=!leanDice[m.userData.i];   // a die that is both held and cocked shows the cocked ring only
  const R=$('result'); R.querySelectorAll('.heldnote').forEach(e=>e.remove()); if(!held.size||!settled||game) return;
  const b=document.createElement('button'); b.className='relean heldnote'; b.textContent=held.size+' held \u00B7 release'; b.onclick=ev=>{ ev.stopPropagation(); clearHolds(); }; R.append(b); }
function toggleHold(i){ if(!rolling||!settled||!bodies[i]) return false; if(leanDice[i]&&!held.has(i)){ if(game){ gameMsg='That die is leaning: re-roll it first'; renderGame(); } return false; }   // lean trumps hold
 if(game){ if(!gameHold(i)) return false; } else if(held.has(i)) held.delete(i); else held.add(i); syncHoldRings(); return true; }   // in a game the engine decides what may be held
const _ray=new THREE.Raycaster(), _ndc=new THREE.Vector2();
function pickDie(cx,cy){ if(!rolling||!settled||!bodies.length) return -1; const r=cv.getBoundingClientRect(); _ndc.set((cx-r.left)/r.width*2-1,-((cy-r.top)/r.height)*2+1); _ray.setFromCamera(_ndc,camera);
  let best=-1,bd=1e9; dice.forEach((d,i)=>{ const h=_ray.intersectObject(d.mesh,true); if(h.length&&h[0].distance<bd){ bd=h[0].distance; best=i; } }); return best; }
/* ---- slice 8 (PD-142.38): long-press a die in the Play room to change that one die's design (skin only; the die type, face and place stay) ---- */
function dieScreen(i){ const r=cv.getBoundingClientRect(), v=new THREE.Vector3(); dice[i].mesh.getWorldPosition(v); v.project(camera); return {x:r.left+(v.x+1)/2*r.width, y:r.top+(1-v.y)/2*r.height}; }
function dieSwapOK(i){ const d=dice[i]; if(!d||!rolling||!settled||!bodies[i]||!d.mesh.visible) return false; if(game&&game.info&&game.info.allowDesignSwap===false) return false; return !!bag&&bag.designs.length>0; }
function dieTerms(i){   // the notation split so die i can carry its own design: {terms, mod, at} or null when this layout is not supported
  const d=dice[i]; let p; if(state.shape==='custom'){ p=parseNotation(state.notation); if(p.error) return null; } else { const m=/^d(\d+)$/.exec(state.shape); if(!m||!SIDES[+m[1]]) return null; p={terms:[{count:1,sides:+m[1]}],mod:0,group:1}; }
  if((p.group||1)>1||d.part) return null; const ti=state.shape==='custom'?d.term:0, t=p.terms[ti]; if(!t||t.keep||t.reroll||t.faces||t.sides===100) return null;
  const c=state.shape==='custom'?dice.slice(0,i).filter(x=>x.term===ti).length:0; return {p,ti,t,c}; }
function dieDesignOf(i){ return dice[i].design||(bag&&!bag.active.draft?bag.active.design:null); }
function reskinDie(i,designId){
  if(!dieSwapOK(i)) return false; const dt=dieTerms(i); if(!dt) return false; const {p,ti,t,c}=dt, after=t.count-c-1;
  const terms=[...p.terms.slice(0,ti),...(c?[{...t,count:c}]:[]),{...t,count:1,design:designId},...(after?[{...t,count:after}]:[]),...p.terms.slice(ti+1)];
  checkpoint(); const poses=bodies.map(b=>({p:b.position.clone(),q:b.quaternion.clone()})), res=$('result'), html=res.innerHTML, wasOn=res.classList.contains('on'), wasPlaced=placed;
  state.notation=fmtNotation(terms,p.mod,1); state.shape='custom'; rollSetId=null; if(bag) bag.active.set=null;
  { const bx=$('rollbox'); if(bx){ bx.value=state.notation; dockSeen=stateFormula(); boxSeen=normF(bx.value.trim()); } }   // PD-142.38.50: the dock box mirrors the new formula first; the rebuild below hops through the Design room, and roomFormulaSync used to write the OLD box text back over the per-die design (the pick did nothing)
  buildDice(); pendingLay={n:dice.length,poses}; startRoll(false,true);
  res.innerHTML=html; res.classList.toggle('on',wasOn); placed=wasPlaced; syncUI(); save(); if(game) renderGame(); return true; }
function dieMenu(i){
  if(!dieSwapOK(i)) return false; const dt=dieTerms(i), cur=dieDesignOf(i), items=[{head:'Design for this die'}];
  if(!dt) items.push({label:'This layout cannot mix designs',disabled:true,run:()=>{}});
  else for(const e of bag.designs) items.push({label:(e.id===cur?'✓ ':'')+e.name,run:()=>reskinDie(i,e.id)});
  if(bag.active.set&&setOps.find(bag.active.set)) items.push({label:'Edit this set…',run:()=>openSetEditor(bag.active.set)});
  const pt=dieScreen(i), r0={left:pt.x,right:pt.x,top:pt.y,bottom:pt.y,width:0,height:0}; openMenu({getBoundingClientRect:()=>r0},items); return true; }
let dieLP=null;
const dieLPclear=()=>{ if(dieLP){ clearTimeout(dieLP.t); dieLP=null; } };
cv.addEventListener('pointerdown',e=>{ dieLPclear(); if(e.button!==0||!rolling||ptrs.size!==1) return; const x=e.clientX,y=e.clientY; dieLP={x,y,t:setTimeout(()=>{ dieLP=null; if(ptrs.size!==1||pinch) return; const hi=pickDie(x,y); if(hi>=0&&dieMenu(hi)) flick=null; },500)}; });
cv.addEventListener('pointermove',e=>{ if(dieLP&&Math.hypot(e.clientX-dieLP.x,e.clientY-dieLP.y)>8) dieLPclear(); });
for(const ev of ['pointerup','pointercancel']) cv.addEventListener(ev,dieLPclear);
cv.addEventListener('contextmenu',e=>{ if(!rolling) return; const hi=pickDie(e.clientX,e.clientY); if(hi>=0) dieMenu(hi); });
function startRoll(launch=false,place=false,vel=null){        // launch: re-roll from the dice's current spots (shake / flick) instead of dropping them from above
  if(!dice.length) return; if(game&&!place&&!gameBeforeRoll()) return; if(state.sound) audioInit(); if(!place){ const pk=$('pickup'); if(pk) pk.hidden=true; }   /* thrown: no longer pending */
  if(rrPend&&rrPend.manual&&settled&&rolling){ rrAccept=true; rrQuiet=true; try{ finishRoll(); }finally{ rrAccept=false; rrQuiet=false; } }   /* PD-212: a new roll while a manual reroll is waiting: the first values stand and are logged (quietly), the reroll is dropped */
  const prev=launch&&rolling&&bodies.length===dice.length?bodies.map(b=>({p:b.position.clone(),q:b.quaternion.clone()})):null;
  throwNo++; recFaces=null; /* new dice on the mat: the faces of the last throw say nothing about them (run 7: Undo read the fresh d20 as a natural 20 and logged it) */ gameCallout=null; placed=false; rollKey=state.shape+'|'+state.notation; clearFx(); clearLeans(); const wasRolling=rolling; rolling=true; settled=false; rerollPhase=false; fitArmed=true; fitTarget=null; camManual=false; document.body.classList.add('throwing'); rollT=0; restT=0; retries=0; freeTries=0; clearReroll(); $('result').classList.remove('on'); designRoom=false; syncMode(); syncDock();
  const poses=dice.map(d=>{const p=new THREE.Vector3(),q=new THREE.Quaternion(); d.mesh.getWorldPosition(p); d.mesh.getWorldQuaternion(q); return {p,q};});
  rig.position.set(0,0,0); rig.quaternion.identity();
  const dieR=d=>d.r||(d.r=Math.max(...d.verts.map(v=>Math.hypot(v.x,v.y,v.z)))), foot=dice.reduce((a,d)=>a+(2*dieR(d))**2,0);
  const halfX=Math.max(2.4,.92*Math.sqrt((foot+4)/1.5)), halfZ=Math.max(3.6,1.5*halfX);   // the tray is sized by how many (and how big) the dice are, not by the screen
  const sc=Math.max(1,halfZ/3.6); table.scale.setScalar(sc);
  Object.assign(key.shadow.camera,{left:-7.3*sc,right:7.3*sc,top:7.3*sc,bottom:-7.3*sc,far:20+10*sc}); key.shadow.camera.updateProjectionMatrix();
  for(const i of [...held]) if(i>=dice.length) held.delete(i); dropHoldRings(); restoring=null; restoreTries=0;
  if(!place) for(const i of held){ if(heldPose[i]||!poses[i]) continue; heldPose[i]={q:poses[i].q.clone(),y:poses[i].p.y,label:faceLabel(i,poses[i].q)}; }   // a die held without a record (engine locks) is recorded as it lies now
  rollHalf={x:halfX,z:halfZ}; world=new CANNON.World({gravity:new CANNON.Vec3(0,gravityY(),0)}); world.allowSleep=true;
  const CO=new URLSearchParams(location.search).get('co')||'sym,perm', orderRnd=rollOrderRng(SEED,rollOrderNo++,mulberry32); if(CO.includes('sym')) world.solver=new SymGSSolver(CO.includes('shuf')?rollOrderRng(SEED,rollOrderNo+100000,mulberry32):null);   // contact order fix: symmetric Gauss-Seidel + a per-roll permutation of every collider (src/contact-order.js); ?co=0 turns both off, ?co=sym,perm,shuf adds a per-step shuffle of the equation order (measured: no clear fairness gain, more resting tilt, so off)
  world.defaultContactMaterial.friction=.2; world.defaultContactMaterial.restitution=state.bounce;
  diceMat=new CANNON.Material('dice'); matMat=new CANNON.Material('mat');                 // dice-on-dice and dice-on-mat (floor + walls) get separate friction
  world.addContactMaterial(ccDD=new CANNON.ContactMaterial(diceMat,diceMat)); world.addContactMaterial(ccDM=new CANNON.ContactMaterial(diceMat,matMat)); applyContacts();
  const plane=(pos,eul)=>{const b=new CANNON.Body({mass:0,material:matMat,shape:new CANNON.Plane()}); b.position.set(...pos); b.quaternion.setFromEuler(...eul); world.addBody(b);};
  plane([0,TABLE_Y,0],[-Math.PI/2,0,0]);
  wallMask=null;
  const wl=wallLayout(halfX,halfZ,dice.length&&dice.every(isCoin)); wl.coin=!!(dice.length&&dice.every(isCoin)); rollWall=wl; dbgShow(halfX,halfZ,wl); dbgApi.sync&&dbgApi.sync();
  if(!wl.apron){ plane([halfX,0,0],[0,-Math.PI/2,0]); plane([-halfX,0,0],[0,Math.PI/2,0]); plane([0,0,halfZ],[0,Math.PI,0]); plane([0,0,-halfZ],[0,0,0]); }
  else{ /* low apron (docs/design/oddball-dice-design.md, "Owner pass 5a"): the hard outer boundary moves out by wl.apron; the true wall (halfX, halfZ) only exists above wl.h as a slab, so a die lying low can settle flat in the apron instead of leaning on a wall */
    const A=wl.apron, top=40, hx=halfX+A, hz=halfZ+A, slab=(hxE,hyE,hzE,x,z)=>{ const b=new CANNON.Body({mass:0,material:matMat,shape:new CANNON.Box(new CANNON.Vec3(hxE,hyE,hzE))}); b.position.set(x,TABLE_Y+hyE,z); b.collisionFilterGroup=WALL_GROUP; world.addBody(b); };
    plane([hx,0,0],[0,-Math.PI/2,0]); plane([-hx,0,0],[0,Math.PI/2,0]); plane([0,0,hz],[0,Math.PI,0]); plane([0,0,-hz],[0,0,0]);
    const T=WALL_T; slab(T/2,top/2,hz,halfX+T/2,0); slab(T/2,top/2,hz,-halfX-T/2,0); slab(hx,top/2,T/2,0,halfZ+T/2); slab(hx,top/2,T/2,0,-halfZ-T/2);   // a thin inner wall on the tray edge, floor to top: no roof over the skirt and no underside to catch a rising die; it is switched on per die below
    /* one-way inner wall (owner 2026-12-07): the outer bound (planes at tray + skirt) holds every die. The inner wall at the tray edge blocks a die only while its centre is inside the tray AND some part of it is above the lip (wl.h above the mat): a die lying low on the skirt, or rolling out over the low lip, is not touched, and one on the skirt flicked up or in passes through. No roof, no underside to bump. */
    wallMask=(b,init)=>{ const r=b.boundingRadius, ax=Math.abs(b.position.x), az=Math.abs(b.position.z), clear=ax+r<halfX&&az+r<halfZ; if(init) b.wo=!clear; else if(b.wo&&clear) b.wo=false;   /* b.wo: the die overlaps the edge (lying on the skirt or against the lip), so the wall ignores it until the whole die is inside */
      let on=false; if(!b.wo&&ax<halfX&&az<halfZ){ const hy=b.position.y-TABLE_Y; if(hy+r>wl.h&&(wl.coin||hy+realTop(b)>wl.h)) on=wl.coin||!!b.wOn||(ax+r<halfX&&az+r<halfZ); } b.wOn=on;   /* real top (highest rotated vertex), not the bounding sphere; a die already overlapping the slab is not switched on (the slab would pop it out): it passes onto the skirt */
      return on?-1:~WALL_GROUP; };   // above the lip: any part of the die higher than wl.h (a coin standing on edge is blocked, as the old roof did, a die lying flat is not)   // the mask is also set when a die is created: cannon dispatches preStep after collision detection, so the first step would use a stale mask
    if(dice.some(d=>d.dreidel)) world.addEventListener('postStep',()=>{ const dt=world.dt||1/60; for(const b of bodies){ if(!b.drdI||b.sleepState===CANNON.Body.SLEEPING) continue; dreidelStep(b,dt); } });
    world.addEventListener('preStep',()=>{ for(const b of bodies){ const m=wallMask(b); if(b.collisionFilterMask!==m) b.collisionFilterMask=m; } }); }
  const hookHit=b=>b.addEventListener('collide',e=>{ const o=e.body; if(o.mass>0&&o.id<b.id) return; const c=e.contact; _ip.set(c.bi.position.x+c.ri.x,c.bi.position.y+c.ri.y,c.bi.position.z+c.ri.z); onImpact(Math.abs(c.getImpactVelocityAlongNormal()),o.mass>0?'dice':'table',_ip); });
  const starts=[], dropH=3.5+5*state.rollZoom;   // drop height above the table grows as the camera zooms out
  bodies=dice.map((d,i)=>{
    const b=new CANNON.Body({mass:1, material:diceMat, linearDamping:.04, angularDamping:.1, sleepSpeedLimit:.1, sleepTimeLimit:sleepTimeFor(),
      shape:(()=>{ const vs=(d.sphere?d.sphere.blockVerts:d.verts).map(v=>new CANNON.Vec3(v.x,v.y,v.z)), fs=d.sphere?d.sphere.blockFaces.map(f=>[...f]):d.faces.map(f=>[...f.idx]); if(!CO.includes('perm')) return new CANNON.ConvexPolyhedron({vertices:vs,faces:fs}); const pc=permuteCollider(vs,fs,orderRnd); return new CANNON.ConvexPolyhedron({vertices:pc.vertices,faces:pc.faces}); })()});
    if(d.sphere){ b.addShape(new CANNON.Sphere(d.sphere.r),new CANNON.Vec3(0,0,d.sphere.zc)); b.drdSphere=d.sphere; }   // round bottom: one contact point on the mat, not a patch of facet corners
    if(d.stemBox){ const sb=d.stemBox; b.addShape(new CANNON.Box(new CANNON.Vec3(sb.r,sb.r,(sb.z1-sb.z0)/2)),new CANNON.Vec3(0,0,(sb.z0+sb.z1)/2)); }   // the stem is solid: a dreidel cannot stand on its top with the spindle through the mat (it is a box on the same body, mass already counted in the inertia)
    if(d.dreidel) b.shapeBase=b.shapeOffsets.map(o=>o.clone());
    const {p,q}=poses[i]; d.mesh.position.copy(p); d.mesh.quaternion.copy(q);
    if(held.has(i)&&!place){ b.position.set(p.x,p.y,p.z); b.quaternion.set(q.x,q.y,q.z,q.w); hookHit(b); if(wallMask) b.collisionFilterMask=wallMask(b,true); world.addBody(b); return b; }   // held: starts where it lies and is not thrown; the others may bump it (finishRoll puts it back to its face of record)
    const n=dice.length, R=()=>rng()-.5, rq=randQuat();
    let px=0,pz=0; for(let t=0;t<60;t++){ px=(rng()*2-1)*(halfX-1.1); pz=(rng()*2-1)*(halfZ-1.1);
      if(starts.every(o=>Math.hypot(o[0]-px,o[1]-pz)>2.3)) break; }                      // random drop spot, kept apart from the other dice when there is room
    starts.push([px,pz]);
    if(d.dreidel){                                                                          // dreidel: no tumble: tossed up already spinning (dreidelLaunch), it lands on its point and walks and falls over by itself
      const pp=prev&&prev[i]; dreidelLaunch(b,d,pp?pp.p.x:px*.6,pp?pp.p.z:pz*.6,vel&&vel.sp!=null?vel.sp:null);
    } else if(prev){                                                                              // thrown up off the mat from where it lay
      const pp=prev[i]; b.position.set(pp.p.x,pp.p.y+.25,pp.p.z);   /* a die resting on the skirt stays where it lies: the one-way inner wall (WALL_GROUP) lets it rise and pass in */ b.quaternion.copy(pp.q); d.mesh.quaternion.set(pp.q.x,pp.q.y,pp.q.z,pp.q.w);
      b.velocity.set(vel?vel.x+R()*3:-pp.p.x*.5+R()*6,(vel&&vel.sp!=null?flickLaunchVy(vel.sp,rng()):13+rng()*7)*(vel?flickLiftK():1),vel?vel.z+R()*3:-pp.p.z*.5+R()*6); { const sk=vel&&vel.sp!=null?flickSpinScale(vel.sp,rng()):1; b.angularVelocity.set(R()*50*sk,R()*50*sk,R()*50*sk); if(vel&&vel.sp!=null&&isCoin(d)){ const cs=coinFlipSpin(vel.x,vel.z,vel.sp,rng(),rng()); if(cs) b.angularVelocity.set(b.angularVelocity.x+cs.x,b.angularVelocity.y+cs.y,b.angularVelocity.z+cs.z); } }   // PD-199: a gesture's spin follows its strength; R / Roll / shake keep the full random spin
      { const k=throwK(); if(k!==1){ b.velocity.scale(k,b.velocity); b.angularVelocity.scale(k,b.angularVelocity); } }
    } else {
    b.position.set(px,TABLE_Y+dropH+i*1.1+rng()*2,pz);                           // random heights too, so overlapping spots never collide at spawn
    b.quaternion.set(rq.x,rq.y,rq.z,rq.w); d.mesh.quaternion.copy(rq);
    b.velocity.set(-px*.4+R()*4,-2-rng()*4,-pz*.4+R()*4);
    b.angularVelocity.set(R()*40,R()*40,R()*40);
    { const k=throwK(); if(k!==1){ b.velocity.scale(k,b.velocity); b.angularVelocity.scale(k,b.angularVelocity); } } }
    const layFrom=!place?null:(pendingLay&&pendingLay.n===dice.length&&pendingLay.poses.length===dice.length?pendingLay:(lastLay&&lastLay.key===rollKey&&lastLay.n===dice.length?lastLay:null));
    if(layFrom){ const L=layFrom.poses[i]; b.position.set(L.p.x,L.p.y+.02,L.p.z); b.quaternion.copy(L.q); d.mesh.quaternion.copy(L.q); b.velocity.set(0,0,0); b.angularVelocity.set(0,0,0); }   // put back where it last lay
    hookHit(b);   // one sound per pair
    if(wallMask) b.collisionFilterMask=wallMask(b,true);
    world.addBody(b); return b;});
  pendingLay=null;
  if(place){   // set the dice out as if put down by hand: let them fall and come to rest out of sight (no sound, no result), then wait for a roll
    placing=true; try{ simSteps(1500); }finally{ placing=false; } settled=true; placed=true; restT=0; document.body.classList.remove('throwing');   /* dice at rest, nothing is moving: the log and dock are live (PD-142.14.3.1.14) */
    dice.forEach((d,i)=>{ d.mesh.position.copy(bodies[i].position); d.mesh.quaternion.copy(bodies[i].quaternion); });
    const R=$('result'); R.textContent=''; const h=document.createElement('div'); h.className='brk'; h.textContent='Ready: tap Roll or flick the dice'; R.append(h); R.classList.add('on'); }
}
var lastLay=null, pendingLay=null, rollOrderNo=0;
function exitRoll(instant){
  if(game&&!instant) return;   // a game keeps the dice on the mat until it ends
  holdTop(false); clearHolds();
  clearFx(); clearLeans(); clearReroll();   // PD-212: leaving the mat (a rebuild, another room) also drops a waiting reroll: its ring, its pending set and its chip
  if(!rolling&&!instant) return;
  if(rolling&&bodies.length===dice.length&&settled) lastLay={key:rollKey,n:dice.length,poses:bodies.map(b=>({p:b.position.clone(),q:b.quaternion.clone()}))};   // slice 4c: Play shows the dice as they last lay
  rolling=false; placed=false; world=null; bodies=[]; $('result').classList.remove('on'); if(!game&&!holdRoom) designRoom=true; syncMode();
  dice.forEach(d=>{d.mesh.position.set(d.x,d.y,0); if(d.showQ) d.mesh.quaternion.copy(d.showQ); else d.mesh.quaternion.identity();});
  rig.position.set(0,0,0); if(!instant) rig.quaternion.identity();
}
function readResult(){
  let total=0, parts=[];
  dice.forEach((d,i)=>{
    const q=new THREE.Quaternion(bodies[i].quaternion.x,bodies[i].quaternion.y,bodies[i].quaternion.z,bodies[i].quaternion.w);
    const four=d.down; let best=0, bv=four?1e9:-1e9;
    d.faces.forEach((f,k)=>{const y=f.n.clone().applyQuaternion(q).y; if(four?y<bv:y>bv){bv=y;best=k;}});
    parts.push({label:d.labs[best], flat:Math.abs(bv)});
  });
  return parts;
}
function tiltInfo(i){                                   // how far die i is from lying flat, and which way to tip it
  const d=dice[i], b=bodies[i], q=new THREE.Quaternion(b.quaternion.x,b.quaternion.y,b.quaternion.z,b.quaternion.w), four=d.down;
  let best=null, bf=null, bk=0, bv=four?1e9:-1e9; d.faces.forEach((f,k)=>{ const n=f.n.clone().applyQuaternion(q); if(four?n.y<bv:n.y>bv){bv=n.y;best=n;bf=f;bk=k;} });
  const v0=d.verts[bf.idx[0]], h=Math.abs(bf.n.x*v0.x+bf.n.y*v0.y+bf.n.z*v0.z); d.r=d.r||Math.max(...d.verts.map(v=>Math.hypot(v.x,v.y,v.z)));
  return {flat:Math.abs(bv), n:best, k:bk, down:four, void:d.labs[bk]==null, lift:(b.position.y-TABLE_Y-h)/d.r};   // lift: how far the die's centre sits above where it would if lying on the mat (> ~.1 = propped on another die)
}
/* Static stability (docs/design/oddball-dice-design.md, "Owner pass 4"): signed distance, in units of the die radius, from the foot of the centre of mass on face k's plane to the edge of that face's polygon (positive = inside = the face can carry the die; negative = the die would topple off it). */
function faceStab(d,k){ const f=d.faces[k], n=f.n, v0=d.verts[f.idx[0]], h=n.x*v0.x+n.y*v0.y+n.z*v0.z, fx=n.x*h, fy=n.y*h, fz=n.z*h, m=f.idx.length; let cx=0,cy=0,cz=0; f.idx.forEach(j=>{ const v=d.verts[j]; cx+=v.x/m; cy+=v.y/m; cz+=v.z/m; }); let best=1e9, wx=0, wy=0, wz=0;
  for(let a=0;a<m;a++){ const A=d.verts[f.idx[a]], B=d.verts[f.idx[(a+1)%m]], ex=B.x-A.x, ey=B.y-A.y, ez=B.z-A.z; let ox=ey*n.z-ez*n.y, oy=ez*n.x-ex*n.z, oz=ex*n.y-ey*n.x; const L=Math.hypot(ox,oy,oz); if(L<1e-9) continue; ox/=L; oy/=L; oz/=L;
    let sgn=(cx-A.x)*ox+(cy-A.y)*oy+(cz-A.z)*oz>=0?1:-1; const dist=sgn*((fx-A.x)*ox+(fy-A.y)*oy+(fz-A.z)*oz); if(dist<best){ best=dist; wx=-sgn*ox; wy=-sgn*oy; wz=-sgn*oz; } }
  d.r=d.r||Math.max(...d.verts.map(v=>Math.hypot(v.x,v.y,v.z))); return {margin:best/d.r,ox:wx,oy:wy,oz:wz}; }   // o: outward in-plane unit normal of the nearest edge (die frame)
const faceMargin=(d,k)=>faceStab(d,k).margin;
/* Contact-based static stability: the lowest vertices of the die (within CONTACT_TOL of the lowest one, in units of the die radius) are its support points; their convex hull on the table plane is the support polygon. margin = signed distance of the centre of mass (xz) to the hull edge, in die radii: positive = inside, negative = the die is held up by the solver only. (u: horizontal unit direction in which it would fall.) */
const CONTACT_TOL=.02, _sv=new THREE.Vector3();
function bodyStab(i){ const d=dice[i], b=bodies[i], q=new THREE.Quaternion(b.quaternion.x,b.quaternion.y,b.quaternion.z,b.quaternion.w); d.r=d.r||Math.max(...d.verts.map(v=>Math.hypot(v.x,v.y,v.z)));
  const P=d.verts.map(v=>{ _sv.set(v.x,v.y,v.z).applyQuaternion(q); return [_sv.x,_sv.y,_sv.z]; }); let lo=1e9; for(const p of P) if(p[1]<lo) lo=p[1];
  let wx=0, wz=0; const RW=rollWall, tl=CONTACT_TOL*d.r, A=RW?RW.apron:0; for(const p of P){ const X=b.position.x+p[0], Z=b.position.z+p[2], hi=b.position.y+p[1]-TABLE_Y>(RW?RW.h:0)-tl;   // a vertex counts as at a wall when it touches the slab (above the apron height) or the hard outer plane
    if(Math.abs(X)>rollHalf.x+A-tl||(A&&hi&&Math.abs(X)>rollHalf.x-tl)||(!A&&Math.abs(X)>rollHalf.x-tl)) wx=-Math.sign(X); if(Math.abs(Z)>rollHalf.z+A-tl||(A&&hi&&Math.abs(Z)>rollHalf.z-tl)||(!A&&Math.abs(Z)>rollHalf.z-tl)) wz=-Math.sign(Z); }   // (wx, wz): the direction away from a tray wall the die touches; the die may be propped on it, so the verdict is about the floor contacts alone
  const S=P.filter(p=>p[1]<lo+CONTACT_TOL*d.r).map(p=>[p[0],p[2]]);   // support points relative to the centre of mass (xz), whose own xz is the origin
  // hull (monotone chain)
  S.sort((a,c)=>a[0]-c[0]||a[1]-c[1]); const U=[]; for(const p of S){ if(U.length&&Math.abs(U[U.length-1][0]-p[0])<1e-6&&Math.abs(U[U.length-1][1]-p[1])<1e-6) continue; U.push(p); }
  const cr=(o,a,c)=>(a[0]-o[0])*(c[1]-o[1])-(a[1]-o[1])*(c[0]-o[0]); let H=U;
  if(U.length>2){ const lw=[]; for(const p of U){ while(lw.length>=2&&cr(lw[lw.length-2],lw[lw.length-1],p)<=1e-9) lw.pop(); lw.push(p); } const up=[]; for(let k=U.length-1;k>=0;k--){ const p=U[k]; while(up.length>=2&&cr(up[up.length-2],up[up.length-1],p)<=1e-9) up.pop(); up.push(p); } lw.pop(); up.pop(); H=lw.concat(up); }
  const O=[0,0]; let best=1e9, ux=0, uz=0;
  if(H.length===1){ const dx=-H[0][0], dz=-H[0][1], L=Math.hypot(dx,dz); best=-L; ux=L>1e-9?dx/L:0; uz=L>1e-9?dz/L:0; best=-0; best=-L; }   // vertex rest: the foot is at distance L from the point
  else if(H.length===2){ const a=H[0], c=H[1], ex=c[0]-a[0], ez=c[1]-a[1], L=Math.hypot(ex,ez); let nx=ez/L, nz=-ex/L; const sd=(O[0]-a[0])*nx+(O[1]-a[1])*nz; if(sd<0){ nx=-nx; nz=-nz; } best=-Math.abs(sd); ux=nx; uz=nz; }   // edge rest: the CoM is off the line, so the die is in an unstable position (margin = minus the distance)
  else for(let k=0;k<H.length;k++){ const a=H[k], c=H[(k+1)%H.length], ex=c[0]-a[0], ez=c[1]-a[1], L=Math.hypot(ex,ez); if(L<1e-9) continue; const nx=-ez/L, nz=ex/L, sd=(O[0]-a[0])*nx+(O[1]-a[1])*nz;   // counter-clockwise hull: the inside is on the left, so sd>0 inside with the left normal
    if(sd<best){ best=sd; ux=-nx; uz=-nz; } }
  return {margin:best/d.r, ux, uz, n:H.length, wall:!!(wx||wz), wx, wz}; }
const restLog=[];   // test hook (tools/oddball/rest-probe.mjs): every die at every finishRoll, before the lean decisions
function supportFace(i){ const d=dice[i], b=bodies[i], q=new THREE.Quaternion(b.quaternion.x,b.quaternion.y,b.quaternion.z,b.quaternion.w); let k=0, mn=1e9; d.faces.forEach((f,j)=>{ const y=f.n.clone().applyQuaternion(q).y; if(y<mn){ mn=y; k=j; } }); return {k,flat:-mn}; }   // the face the die stands on: the one whose outward normal points most steeply down (for a read-up die this is not the face tiltInfo reports)
function logRest(){ if(!window.__restLog) return; bodies.forEach((b,i)=>{ const t=supportFace(i); restLog.push({pos:[b.position.x,b.position.y,b.position.z],q:[b.quaternion.x,b.quaternion.y,b.quaternion.z,b.quaternion.w],k:t.k,void:dice[i].labs[t.k]==null,flat:t.flat,wall:!!bodyStab(i).wall,margin:bodyStab(i).margin,fmargin:faceMargin(dice[i],t.k),v:b.velocity.length(),w:b.angularVelocity.length(),sleep:b.sleepState,contacts:world.contacts.filter(c=>c.bi===b||c.bj===b).length,t:rollT}); }); }
/* Static-stability gate (owner pass 4, revised: no nudge). A die that is nearly still on a support polygon that does not contain its centre of mass is not at rest: the solver can hold it (sleep at the turning point of a slow rock, soft contacts, a tray wall). Legitimate physics only: such a die never sleeps and does not count as settled (restCheck) for up to STAB_WAIT seconds, so gravity can finish the job; after that it is read as it lies and isLean() flags it (static instability), which sends it down the existing leaning / reroll path. No torque and no velocity is ever added. STAB_TOL: margins above -STAB_TOL count as stable. */
const COM_RAMP=.8;
const COM_OFFSET=+(new URLSearchParams(location.search).get('com')||.004);   /* a die held off balance (centre of mass outside its support but not falling: an exact-equilibrium balance on an edge) gets a hair of asymmetry for as long as the hold lasts: its collider is shifted COM_OFFSET x radius in a random direction drawn from the seeded roll rng (repeatable). It is removed the moment the hold ends, so it never sticks to the die. Adds no energy. */
const STAB_TOL=.004, STAB_WAIT=4;
function topple(dt){ if(placing||!world||STABLE_OFF) return;
  bodies.forEach((b,i)=>{ if(b.unstFree&&!b.unst){ b.unstFree=false; b.angularDamping=.5; b.linearDamping=.25; }   // the unstable hold ended: ordinary damping again
    const d=dice[i]; if(!d||b.type!==CANNON.Body.DYNAMIC||(b.slowT||0)<.05||b.position.y>TABLE_Y+2.4){ b.unst=0; if(b.position.y>TABLE_Y+2.4) b.unstT=0; return; }
    if(bodies.some((o,j)=>j!==i&&b.position.distanceTo(o.position)<2.2*(d.r+dice[j].r))){ b.unst=0; return; }   // propped on or beside another die: not judged
    if(bodyStab(i).margin>=-STAB_TOL){ const ti=tiltInfo(i); if(!(ti.flat<(d.cockFlat||COCK_FLAT)&&!isCoin(d))){ b.unst=0; return; } }   // balanced within tolerance but cocked (not lying on a face): also held awake, never frozen asleep on an edge
    b.unstT=(b.unstT||0)+dt; if(b.unstT>STAB_WAIT){ b.unst=0; return; } b.unst=1; b.unstFree=true; if(!b.comDir&&b.unstT>.25&&!isCoin(d)){ const u=rng()*2-1, a=rng()*6.2832, q=Math.sqrt(1-u*u); b.comDir=[q*Math.cos(a),u,q*Math.sin(a)]; b.comF=0; } b.angularDamping=.05; b.linearDamping=.02; b.wakeUp(); }); }   // gravity alone must be able to finish the topple: the late rest damping (.5/.25) made a die with its centre of mass far outside its support creep for seconds and freeze; damping only removes energy, so lifting it adds none
const STABLE_OFF=new URLSearchParams(location.search).has('nostab');   // ?nostab: the old behaviour (measurement switch)
/** Static instability of a resting die (generic, per shape): the centre of mass lies outside the support polygon of its floor contacts. Dice beside another die are judged by the other checks. */
function unstable(i){ if(STABLE_OFF||!bodies[i]||!dice[i]) return false; const b=bodies[i]; if(bodies.some((o,j)=>j!==i&&b.position.distanceTo(o.position)<2.2*(dice[i].r+dice[j].r))) return false; return bodyStab(i).margin<-STAB_TOL; }
function assistSettle(dt){          // tracks how long each die has been nearly still (restCheck uses it). Dice are never nudged; leaning ones are flagged and re-rolled on request
  bodies.forEach(b=>{ const slow=b.velocity.lengthSquared()<.25&&b.angularVelocity.lengthSquared()<1.2; b.slowT=slow?(b.slowT||0)+dt:0; });
  topple(dt);
}
function restCheck(dt){   // every die individually still for a moment (one jittering die no longer resets the others)
  return rollT>(bodies.some(b=>b.drd)?DRD.maxT:12) || bodies.every(b=>(b.slowT||0)>.35&&b.position.y<TABLE_Y+2.4&&!b.unst);   // after 12 s stop waiting on a die that will not go still
}
/* Restore (PD-142.28, shared with PD-125 / PD-63): a die that ended on the wrong face is lifted, spun to its face of record and set down. */
const RESTORE_T=.75;
function startRestore(ids){ restoring={t:0,ids,from:{}}; for(const i of ids){ const b=bodies[i]; restoring.from[i]={p:new THREE.Vector3(b.position.x,b.position.y,b.position.z),q:new THREE.Quaternion(b.quaternion.x,b.quaternion.y,b.quaternion.z,b.quaternion.w)};
    b.type=CANNON.Body.KINEMATIC; b.velocity.set(0,0,0); b.angularVelocity.set(0,0,0); b.wakeUp(); } }
function tickRestore(dt){ if(!restoring) return; restoring.t+=dt; const u=Math.min(1,restoring.t/RESTORE_T), e=u*u*(3-2*u), tmp=new THREE.Quaternion();
  for(const i of restoring.ids){ const f=restoring.from[i], b=bodies[i], rec=rrKeep[i]||heldPose[i], lift=1.4*Math.sin(Math.PI*u)*(dice[i].r||1);
    tmp.copy(f.q).slerp(rec.q,e); b.position.set(f.p.x,f.p.y+(rec.y-f.p.y)*e+lift,f.p.z); b.quaternion.set(tmp.x,tmp.y,tmp.z,tmp.w); b.velocity.set(0,0,0); b.angularVelocity.set(0,0,0); }
  if(u>=1){ for(const i of restoring.ids){ const b=bodies[i]; b.type=CANNON.Body.DYNAMIC; b.mass=1; b.updateMassProperties(); b.velocity.set(0,0,0); b.angularVelocity.set(0,0,0); b.slowT=0; b.wakeUp(); } restoring=null; } }
/* PD-155: self-check backup. recFaces is the face of record per die from the last settle; faceCheck compares it with the face the orientation shows now and re-reads on disagreement */
var faceTick=0, recFaces=null, faceFixes=0;
function faceWarn(i,oldV,newV,why){ faceFixes++; console.warn('PD-155 face self-check ('+why+'): die '+i+' ('+(dice[i]&&dice[i].name)+') stored '+oldV+', re-read '+newV); }
function faceCheck(why){ if(!rolling||!world||!settled||!recFaces||restoring||placing||recFaces.length!==bodies.length) return false;
  const now=readResult(), bad=[]; now.forEach((p,i)=>{ if(p.label!==recFaces[i]&&!leanDice[i]) bad.push(i); });   // a flagged lean is handled by refreshLeans
  if(!bad.length) return false;
  bad.forEach(i=>faceWarn(i,recFaces[i],now[i].label,why)); recFaces=now.map(p=>p.label); finishRoll(); return true; }
function reconcileParts(parts,why){ const now=readResult(); now.forEach((p,i)=>{ if(parts[i]&&p.label!==parts[i].label){ faceWarn(i,parts[i].label,p.label,why); parts[i]=p; } }); return parts; }
/* PD-212 physics reroll (the r modifier): after the dice settle, those whose FINAL face matches the condition get a green ring for RR_HOLD s and are then re-thrown alone, like leaning dice. Once per die: rrOrig holds the discarded values of a die already re-thrown ("1" or, with rr, "1→3"); with r it is final even if it matches again. rrPend: the dice waiting (auto: for the ring time; manual: for the chip). */
const RR_HOLD=1; let rrPend=null, rrOrig=new Map(), rrKeep={}, rrRings=[], rrAccept=false, rrQuiet=false;
const rrInfo=(vals,ids)=>({vals,orig:ids.map(i=>rrOrig.get(i))});   // the values as read now (re-thrown dice show the new face) and the first values, for the 1\u219214 text
function dropRrRings(){ for(const m of rrRings){ m.parent&&m.parent.remove(m); m.geometry.dispose(); m.material.dispose(); } rrRings=[]; }
function dropChips(){ const R=$('result'); if(R) R.querySelectorAll('.relean').forEach(e=>e.remove()); }   // the reroll / leaning chips never outlive the dice they belong to
function clearReroll(){ rrPend=null; rrOrig=new Map(); rrKeep={}; dropRrRings(); dropChips(); }
function holdForReroll(idx,vals){ const t=rrPend?rrPend.t:0; dropRrRings(); rrPend={idx,vals,t,manual:!state.autoReroll};
  for(const i of idx){ const r=(dice[i].r||1)*1.2, m=new THREE.Mesh(new THREE.RingGeometry(r*.84,r,64),new THREE.MeshBasicMaterial({color:RING_COLORS.reroll,transparent:true,opacity:.9,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})); m.renderOrder=10;
    m.rotation.x=-Math.PI/2; m.userData={i,y:TABLE_Y+.03}; m.position.set(bodies[i].position.x,m.userData.y,bodies[i].position.z); rig.add(m); rrRings.push(m); }
  const R=$('result'); R.textContent=''; R.classList.remove('on','crit','fumble'); if(rrPend.manual) document.body.classList.remove('throwing'); updateLeanUI(); if(rrPend.manual) R.classList.add('on'); }   // the result is held until the reroll has settled (like a lean chip, but the total is not shown yet)
function pulseReroll(dt){ const o=.8+.2*Math.sin(performance.now()/1000*4.5); for(const m of rrRings) m.material.opacity=o; if(rrPend&&!rrPend.manual){ rrPend.t+=dt; if(rrPend.t>=RR_HOLD) fireReroll(); } }
function fireReroll(){ if(!rrPend||!rolling||!world||!settled) return; const {idx,vals}=rrPend; rrPend=null; dropRrRings(); for(const i of idx) rrOrig.set(i,rrOrig.has(i)?rrOrig.get(i)+'→'+vals.get(i):vals.get(i));   /* rr: a die thrown again adds its discarded value to the chain, 1→3 */
  rrKeep={}; bodies.forEach((b,i)=>{ if(idx.includes(i)) return; const q=new THREE.Quaternion(b.quaternion.x,b.quaternion.y,b.quaternion.z,b.quaternion.w); rrKeep[i]={q,y:b.position.y,label:faceLabel(i,q)}; }); restoreTries=0;   /* PD-212: every die not thrown is held in place: if the thrown dice bump it, it is put back on its face (the hold routine) and it never rings or rerolls */

  const R=$('result'); R.querySelectorAll('.relean').forEach(e=>e.remove()); clearFx(); R.classList.remove('on'); settled=false; rerollPhase=true; fitArmed=true; fitTarget=null; rollT=0; restT=0; freeTries=0; document.body.classList.add('throwing'); dropIn(idx); }

/* Replay rig (docs/design/replay-and-audit.md, step 3): __pd.rig([labels per die]) queues the faces for the next throw. When the throw settles, each die is turned in place so the queued face is up, then read as usual, so the log, traits and Apply see a normal roll. */
const rigQ=[];
function applyRig(){ const want=rigQ.shift(); if(!Array.isArray(want)) return;
  dice.forEach((d,i)=>{ const b=bodies[i]; if(!b||want[i]===undefined||want[i]===null) return; const k=d.labs.findIndex(l=>String(l)===String(want[i])); if(k<0) return;
    const q=new THREE.Quaternion().setFromUnitVectors(d.faces[k].n.clone().normalize(),new THREE.Vector3(0,d.down?-1:1,0));
    b.quaternion.set(q.x,q.y,q.z,q.w); b.angularVelocity.set(0,0,0); b.velocity.set(0,0,0); if(b.previousQuaternion) b.previousQuaternion.copy(b.quaternion); if(b.interpolatedQuaternion) b.interpolatedQuaternion.copy(b.quaternion); }); }
function finishRoll(){ restT=0; if(placing){ settled=true; return; }
  if(restoring) return;   // a held die is being put back: finishRoll runs again when it is down
  if(rigQ.length&&dice.length) applyRig();   // replay: turn the dice to the recorded faces before they are read
  const parts=readResult(); logRest();
  { const bad=restoreTries<3?[...new Set([...held,...Object.keys(rrKeep).map(Number)])].filter(i=>bodies[i]&&(rrKeep[i]||heldPose[i])&&(parts[i].label!==(rrKeep[i]||heldPose[i]).label||isLean(i))):[];   // PD-212: the dice a reroll does not throw are treated like held dice that got bumped
    if(bad.length){ restoreTries++; startRestore(bad); return; } }
  leanDice=bodies.map((b,i)=>isLean(i));   // propped on another die, or cocked: flagged, never re-thrown automatically
  const alone=leanDice.map((l,i)=>l&&!held.has(i)&&!bodies.some((o,j)=>j!==i&&bodies[i].position.distanceTo(o.position)<(dice[i].r+dice[j].r)));   // leaning yet no other die within reach: it is not propped on anything
  { const vo=alone.map((a,i)=>a&&tiltInfo(i).void); vo.forEach((v,i)=>{ if(v) voidLog.push(Math.abs(dice[i].faces[tiltInfo(i).k].n.z)); }); }   /* a clean rest on a void face (mapped carrier, coin rim, long-die cap) is an invalid landing: it is marked as leaning (isLean) like any other and goes through the leaning flow (manual 'Fix leaning dice', or the automatic re-roll when that setting is on). No kick, no automatic throw outside that flow. */
  alone.forEach((a,i)=>{ if(a&&tiltInfo(i).void) alone[i]=false; });   // void rests are not touched by the gentle-wake step below
  if(alone.some(Boolean)&&freeTries<2){ freeTries++; rollT=Math.min(rollT,4); bodies.forEach((b,i)=>{ if(!alone[i]) return; b.free=true; b.angularDamping=.05; b.linearDamping=.02; b.wakeUp(); b.slowT=-1.2; }); leanDice=[]; return; }   // no kick (owner 2026-12-07: nothing may add energy to a die at rest): wake it with light damping and let gravity alone finish the job; if it still lies leaning after two waits it is read as it lies and flagged
  settled=true; showLeans(); recFaces=parts.map(p=>p.label); if(recorder.on) recorder.noteRoll({n:state.notation,faces:recFaces.slice()});
  const fmt=(d,p)=>{ const g=d.glyphs&&d.glyphs[p.label-1]; if(g&&g.value!==undefined) return g.value; return fmt0(d,p); }, fmt0=(d,p)=> d.name==='d10'&&p.label===0 ? 10 : d.name==='d%' ? String(p.label).padStart(2,'0') : p.label;
  droppedDice=new Set();
  if(!game&&!rrAccept&&state.shape==='custom'&&!leanDice.some(Boolean)){ const P0=parseNotation(state.notation), pend=[], vals=new Map();   // PD-212: dice whose final face matches r get the ring, then a real re-throw (once per die)
    if(!P0.error&&P0.terms.some(t=>t.reroll)) dice.forEach((d,i)=>{ const t=P0.terms[d.term]; if(!t||!t.reroll||d.part) return; if(rrOrig.has(i)&&!(t.reroll.repeat&&String(rrOrig.get(i)).split('→').length<RR_CAP)) return;   /* r: once per die; rr: again while it still matches (at most RR_CAP throws) */ const v=fmt(d,parts[i]); if(rerollHit(t.reroll,v)){ pend.push(i); vals.set(i,v); } });
    if(pend.length){ holdForReroll(pend,vals); return; } }
  if(rrPend){ dropRrRings(); rrPend=null; }
  let main, sub='', subItems=null, subMod='', storyText='', glyphLog=false;
  if(state.shape==='custom'){
    const P=parseNotation(state.notation), G=P.group||1;
    if(G>1){ const per=Array.from({length:G},()=>P.terms.map(()=>[])), perI=Array.from({length:G},()=>P.terms.map(()=>[]));
      dice.forEach((d,i)=>{ if(d.part==='tens'){ const t=parts[i].label+parts[i+1].label; per[d.copy][d.term].push(t===0?100:t); perI[d.copy][d.term].push(i); } else if(d.part!=='ones'){ per[d.copy][d.term].push(fmt(d,parts[i])); perI[d.copy][d.term].push(i); } });
      const rr=per.map((v,c)=>v.map((vals,ti)=>{ const r=rrInfo(vals,perI[c][ti]); return minDie(r.vals,r.orig,P.terms[ti]); }));
      per.forEach((v,c)=>v.forEach((vals,ti)=>{ const k=keepSum(rr[c][ti].vals,P.terms[ti].keep).kept; perI[c][ti].forEach((di,j)=>{ if(!k.has(j)) droppedDice.add(di); }); }));
      const ls=per.map((v,c)=>groupLine(P.terms,P.mod,rr[c].map(r=>r.vals),c+1,rr[c].map(r=>r.orig))); main=ls.map(l=>l.total).join(' · '); subItems=ls.map(l=>l.item); sub=subItems.map(i=>i.text).join('  ·  '); }
    else {
    const groups=P.terms.map(()=>[]);
    const gI=P.terms.map(()=>[]), gN=P.terms.map(()=>[]);
    dice.forEach((d,i)=>{ if(d.part==='tens'){ const t=parts[i].label+parts[i+1].label; groups[d.term].push(t===0?100:t); gI[d.term].push(i); gN[d.term].push(null); } else if(d.part!=='ones'){ groups[d.term].push(fmt(d,parts[i])); gI[d.term].push(i); gN[d.term].push(d.glyphs?faceName(d.glyphs[parts[i].label-1]):null); } });
    const rr=groups.map((g,i)=>{ const r=rrInfo(g,gI[i]); return minDie(r.vals,r.orig,P.terms[i]); }), origs=rr.map(r=>r.orig);
    groups.forEach((g,i)=>{ groups[i]=rr[i].vals; });
    const ks=groups.map((g,i)=>keepSum(g,P.terms[i].keep)), sums=ks.map((k,i)=>sgn(P.terms[i])*k.sum), total=sums.reduce((a,b)=>a+b,0)+P.mod;
    ks.forEach((k,ti)=>gI[ti].forEach((di,j)=>{ if(!k.kept.has(j)) droppedDice.add(di); }));   // dice dropped by keep/drop/adv/dis: they do not count, so no nat 20 / nat 1 effect for them
    main=String(total); const hasVal=dice.some(d=>d.glyphs&&d.glyphs.some(g=>g&&g.value!==undefined)), glyphOnly=G===1&&!P.mod&&!hasVal&&gN.every(a=>a.length&&a.every(Boolean));   /* face values given in the list make the total real again */ glyphLog=glyphOnly;
    if(P.terms.some(t=>t.faces)){ const ids=[]; dice.forEach((d,i)=>{ if(d.glyphs&&P.terms[d.term].faces&&!droppedDice.has(i)) ids.push(d.glyphs[parts[i].label-1].id); }); if(ids.length&&(state.storyLine||game)) storyText=sentenceFor(ids,0).text; }   // owner 2026-12-07: no story sentence in a regular roll unless the Play option is on (a game keeps it)   // PD-167: a set with glyph faces reads as a sentence
    if(P.terms.length>1||P.terms[0].count>1||P.mod||P.terms[0].keep||P.terms[0].reroll||P.terms.some(t=>t.faces||(t.variant&&mappedTag(SHAPES,'d'+t.sides+'~'+t.variant)))){ subItems=P.terms.map((t,i)=>({sides:t.sides,design:t.design,text:keepLine(rollCtx&&rollCtx.srcs&&rollCtx.srcs[i]?{...t,src:rollCtx.srcs[i]}:t,groups[i],ks[i],gN[i].some(Boolean)?gN[i]:null,glyphOnly,origs[i])})); subMod=(P.mod?`${P.mod>0?'+':''}${P.mod}`:'')+(P.mod||(P.terms.length>1&&!glyphOnly)?` = ${total}`:'');   /* PD-142.14.2.1.4: a modifier or a second term ends in '= total', like 3d6 does */
      sub=subItems.map(i=>i.text).join('  ·  ')+(subMod?'  ·  '+subMod:''); }
    }
  }
  else if(state.shape==='set7'){ main=parts.map((p,i)=>fmt(dice[i],p)).join(' · '); sub=dice.map(d=>d.name).join('  ·  '); }   // sub line labels each value
  else if(SHAPES[state.shape].pair){ const t=parts[0].label+parts[1].label; main=String(t===0?100:t); }
  else { main=String(fmt(dice[0],parts[0])); if(mappedTag(SHAPES,state.shape)) sub=state.shape+mappedTag(SHAPES,state.shape); }   // a single mapped die says so under the number
  if(dice.length===1&&state.shape==='custom'&&!parseNotation(state.notation).mod){ const g=dice[0].glyphs&&dice[0].glyphs[parts[0].label-1]; if(g&&g.text&&!g.num&&g.value===undefined) { main=g.text; sub=sub||`value ${fmt(dice[0],parts[0])}`; } }   // one word die: the word is the result (the 8-ball answer, the colour)
  if(dice.length===1&&dice[0].dreidel&&parts[0].label>=1&&parts[0].label<=4){ const v=parts[0].label; main=DREIDEL_LETTERS[v-1]+' '+DREIDEL_NAMES[v-1]; sub='value '+v; subItems=null; }   // dreidel: the letter on top is the result
  const R=$('result'); R.textContent=''; const m=document.createElement('div'); m.className='tot'; m.title='Hold for a top-down view'; m.textContent=main; m.style.fontSize=state.shape==='set7'||main.length>6?'30px':''; R.append(m);
  for(const ev of ['pointerup','pointercancel','lostpointercapture']) m.addEventListener(ev,()=>holdTop(false));
  m.addEventListener('pointerdown',e=>{ e.stopPropagation(); try{m.setPointerCapture(e.pointerId);}catch{} holdTop(true); });
  m.addEventListener('contextmenu',e=>e.preventDefault());
  if(sub){ const d2=document.createElement('div'); d2.className='brk'; if(subItems) d2.append(rollItemsEl(subItems,subMod)); else d2.textContent=sub; R.append(d2); }
  document.body.classList.remove('throwing'); updateLeanUI(); syncHoldRings(); if(storyText){ const d4=document.createElement('div'); d4.className='brk look'; d4.textContent=storyText; R.append(d4); }
  { const look=logRoll(main,sub,subItems,subMod,storyText,glyphLog); if(look){ const d3=document.createElement('div'); d3.className='brk look'; d3.textContent='→ '+look; R.append(d3); } if(rollNotes.length){ const d4=document.createElement('div'); d4.className='brk look trait'; d4.textContent=rollNotes.join(' · '); R.append(d4); } } if(game) gameOnSettled(parts);
  showDropped();
  R.classList.add('on'); console.log('ROLL_RESULT',main,sub); if(!rrQuiet) triggerFx(parts.map((p,i)=>leanDice[i]||droppedDice.has(i)?{...p,label:null}:p));   // no nat 20 / nat 1 fanfare for a die that is still leaning: its face is not final
}
$('back').onclick=()=>goDesign();
/* PD-142.38 slice 4: two rooms. Design | Play is a pure switch, it never throws. designRoom is the room the owner chose; it matters in a game, where the dice stay on the mat while the Design room shows the look (a running game survives the visit, and Play carries a dot) */
var designRoom=true;
function goDesign(){ syncGameLook(true); designRoom=true; if(rolling||game) exitRoll(true); syncMode(); }
function goPlay(){ designRoom=false; if(!rolling) startRoll(false,true); syncMode(); if(game&&!game.setup) renderGame(); }   // PD-180: a render made in the Design room (no roll view) put the story dice into the flat tiles; Play re-syncs so the 3D arrangement comes back   // placed unrolled; only the dock's Roll throws
/* PD-142.38.47: the dock formula box (Play) and the Custom set (Design: state.shape/notation) are one formula. On a room switch the side that was just edited wins: Design -> Play loads the box from the design's formula when that changed; Play -> Design writes the box into the design (a plain dN selects that shape, anything else is Custom). Shapes that are not a dN or Custom (rd12, Standard 7) are left alone. */
const stateFormula=()=>state.shape==='custom'?state.notation:/^d\d+(~[a-z0-9=]+)?$/.test(state.shape)?'1'+state.shape:null;
const normF=v=>{ const p=parseNotation(v,true); return p.error?null:fmtNotation(p.terms,p.mod,p.group); };
let lastDes=null, dockSeen=null, boxSeen=null;   // boxSeen: the dock box as of the last hop; only a box edited since then wins over the design (PD-142.38.53: code that sets state.notation itself, then rebuilds, must not be overwritten by stale box text)
   // dockSeen: the design formula as of the last Play <-> Design hop
function roomFormulaSync(des){ if(lastDes===des) return; const was=lastDes; lastDes=des; const box=$('rollbox'); if(!box||was===null) { dockSeen=stateFormula(); boxSeen=normF(box?box.value.trim():''); return; }
  if(des){ const f=normF(box.value.trim()); if(f&&f!==boxSeen&&f!==normF(stateFormula()||'')){ const p=parseNotation(f,true), one=p.terms.length===1&&!p.mod&&!(p.group>1)&&p.terms[0].count===1&&!p.terms[0].keep&&!p.terms[0].design&&!p.terms[0].variant&&SHAPES['d'+p.terms[0].sides]?'d'+p.terms[0].sides:null; checkpoint(); if(one) state.shape=one; else { state.notation=f; state.shape='custom'; } rebuildKeepMode(); } }
  else { const f=stateFormula(); if(f!==null&&f!==dockSeen){ box.value=normF(f); box.classList.remove('bad'); forceCustom=null; if(typeof formulaSync==='function') formulaSync(); } }
  dockSeen=stateFormula(); boxSeen=normF(box.value.trim()); }
function syncMode(){ placeSwitch();  const des=designRoom&&!rolling; try{ roomFormulaSync(des); }catch(e){ console.warn(e); } document.body.classList.toggle('inroll',rolling); document.body.classList.toggle('design',des); if(!rolling) document.body.classList.remove('throwing'); resize(); $('back').classList.toggle('on',des); $('roll').classList.toggle('on',!des); $('back').setAttribute('aria-pressed',des); $('roll').setAttribute('aria-pressed',!des); $('roll').classList.toggle('gamelive',!!game&&!game.setup&&des); if(typeof applyRoomPane==='function') try{ applyRoomPane(); }catch{} try{ const rs=$('roomsw'); if(rs) dset(rs,'<svg viewBox="0 0 24 24"><path d="M7 8h12M15 4l4 4-4 4M17 16H5M9 12l-4 4 4 4"/></svg>',des?'Switch to Play':'Switch to Design'); }catch{} }   // Play carries a dot while a game runs and you are in Design
syncMode();

const _ip=new THREE.Vector3();   // scratch vector for the collision hook (was declared with the sound code)
/* ---------- sound (PD-168): src/sound.js; initSound wires the settings controls ---------- */
initSound({state,camera,TABLE_Y,$,save,live:{get placing(){return placing},get rolling(){return rolling},get settled(){return settled},get bodies(){return bodies},get dice(){return dice}}});

/* ---------- nat 20 / nat 1 effects ---------- */
const sprTex=(()=>{ const c=document.createElement('canvas'); c.width=c.height=64; const g=c.getContext('2d'), gr=g.createRadialGradient(32,32,0,32,32,32);
  gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(.35,'rgba(255,255,255,.6)'); gr.addColorStop(1,'rgba(255,255,255,0)'); g.fillStyle=gr; g.fillRect(0,0,64,64); return new THREE.CanvasTexture(c); })();
const BURST_N=260, BURST_GAP=.5, BURST_LIFE=2.4, BURST_LEAD=.55, bursts=[];   // BURST_LEAD: the room dims slightly for this long before the first starburst (PD-91)
function makeBurst(){ const geo=new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(BURST_N*3),3)); geo.setAttribute('color',new THREE.BufferAttribute(new Float32Array(BURST_N*3),3));
  const pts=new THREE.Points(geo,new THREE.PointsMaterial({size:.3,map:sprTex,vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,sizeAttenuation:true}));
  pts.frustumCulled=false; pts.visible=false; scene.add(pts);
  const fl=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:sprTex,color:0xffd35a,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,depthTest:false,opacity:0})); fl.visible=false; scene.add(fl);
  return {pts,fl,vel:new Float32Array(BURST_N*3),origin:new THREE.Vector3(),die:null,start:0,fired:false,done:true}; }
const critLight=new THREE.PointLight(0xffc24a,0,16,1.5); scene.add(critLight);
const BASE_EXPOSURE=renderer.toneMappingExposure, BASE_KEY=key.intensity;
const fx={t:0,crit:[],fumble:[],dim:0,lead:0,hold:false};   // dim: nat 1 room dimming; lead: nat 20 light dip (+) / flash (-)
let leanT=0, droppedDice=new Set(), leanDice=[], leanRings=[], rollHalf={x:1.9,z:3}, rollWall=null;
/* Tray walls (owner pass 5a). ?walls=off|coin|all (default WALLS_DEFAULT), ?apron= (how far the hard outer boundary sits beyond the tray edge), ?wallh= (height above the mat below which the tray edge does not exist). coin: only when every die in the tray is a coin. */
function wallLayout(halfX,halfZ,allCoins){ const q=new URLSearchParams(location.search), mode=q.get('walls')||WALLS_DEFAULT; if(mode==='off'||(mode==='coin'&&!allCoins)) return {apron:0,h:0};
  const ov=DBG_ON&&dbg.byKey[rollKey];   // PD-244: a per-combo override set from the debug controls (only with ?debug; absent otherwise, so the layout is unchanged)
  return {apron:ov&&ov.apron!=null?+ov.apron:+(q.get('apron')||APRON_DEFAULT), h:ov&&ov.h!=null?+ov.h:+(q.get('wallh')||WALLH_DEFAULT)}; }

/* PD-244 debug controls (?debug): wall opacity (default 0 = invisible), per-combo skirt/lip sliders, a switch that paints the tray and skirt on the mat, and a copy-to-clipboard capture. Overlays are drawn from the same halfX/halfZ/wl the physics uses (dbgShow is called from startRoll). */
const dbg=(()=>{ let o={}; try{ o=JSON.parse(localStorage.getItem(DBG_KEY)||'{}'); }catch{} return {op:+o.op||0, paint:!!o.paint, byKey:o.byKey&&typeof o.byKey==='object'?o.byKey:{}}; })();
const dbgSave=()=>{ try{ const dd={}; for(const k of Object.keys(DRD_DEF)) if(DRD[k]!==DRD_DEF[k]) dd[k]=DRD[k]; const nk={}; for(const k of Object.keys(NUMK_DEF)) if(NUMK[k].some((v,i)=>v!==NUMK_DEF[k][i])) nk[k]=NUMK[k]; localStorage.setItem(DBG_KEY,JSON.stringify({...dbg,dreidel:dd,numk:nk})); }catch{} };   // the dreidel knobs that differ from their defaults ride along (read back by DRD above)
let dbgGrp=null, dbgLast=null, dbgStat=null;
function dbgShow(halfX,halfZ,wl){
  if(!DBG_ON) return; dbgLast={halfX,halfZ,wl:{...wl}};
  if(dbgGrp){ scene.remove(dbgGrp); dbgGrp.traverse(o=>{ o.geometry&&o.geometry.dispose(); o.material&&o.material.dispose(); }); dbgGrp=null; }
  if(!dbg.paint&&dbg.op<=0) return;
  const g=new THREE.Group(), A=wl.apron, y=TABLE_Y, flat=(w,d,col,op,dy)=>{ const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:op,depthWrite:false,side:THREE.DoubleSide})); m.rotation.x=-Math.PI/2; m.position.y=y+dy; m.renderOrder=5; g.add(m); return m; };
  if(dbg.paint){ if(A>0) flat(2*(halfX+A),2*(halfZ+A),0xffb020,.35,.01).name='dbgSkirt'; flat(2*halfX,2*halfZ,0x30c070,.35,.02).name='dbgTray'; }
  if(dbg.op>0){ const H=8, lip=Math.min(wl.h,H), box=(w,h,d,x,yc,z,col)=>{ const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:dbg.op,depthWrite:false})); m.position.set(x,yc,z); m.renderOrder=6; g.add(m); };
    for(const [w,d,x,z] of [[.12,2*halfZ,halfX,0],[.12,2*halfZ,-halfX,0],[2*halfX,.12,0,halfZ],[2*halfX,.12,0,-halfZ]]){ if(wl.apron>0&&H>lip) box(w,H-lip,d,x,y+lip+(H-lip)/2,z,0x40c0ff); if(lip>0) box(w,lip,d,x,y+lip/2,z,0xff5050); }   // red: below the lip the tray edge does not exist; blue: the slab above it
    if(A>0) for(const [w,d,x,z] of [[.12,2*(halfZ+A),halfX+A,0],[.12,2*(halfZ+A),-halfX-A,0],[2*(halfX+A),.12,0,halfZ+A],[2*(halfX+A),.12,0,-halfZ-A]]) box(w,H,d,x,y+H/2,z,0xffb020); }   // amber: the hard outer boundary
  scene.add(g); dbgGrp=g; }
function dbgRefresh(){ const L=dbgLast||{halfX:rollHalf.x,halfZ:rollHalf.z,wl:rollWall||{apron:APRON_DEFAULT,h:WALLH_DEFAULT}}; const wl=dbgPreview(L); dbgShow(L.halfX,L.halfZ,wl); }
function dbgPreview(L){ const ov=dbg.byKey[rollKey]; return ov?{...L.wl,apron:ov.apron!=null?ov.apron:L.wl.apron,h:ov.h!=null?ov.h:L.wl.h}:L.wl; }   // the sliders redraw at once; the physics follows at the next roll
function dbgCapture(){ const wl=rollWall||{}, ov=dbg.byKey[rollKey]||null;
  return {what:'pretty-dice wall capture',engine:ENGINE_VERSION,url:location.href,combo:rollKey,notation:state.notation,shape:state.shape,tray:{halfX:rollHalf.x,halfZ:rollHalf.z},wall:{apron:wl.apron,h:wl.h,coin:!!wl.coin},override:ov,opacity:dbg.op,viewport:[innerWidth,innerHeight],ua:navigator.userAgent,result:$('result').textContent,
    dice:bodies.map(b=>({x:+b.position.x.toFixed(2),y:+(b.position.y-TABLE_Y).toFixed(2),z:+b.position.z.toFixed(2)}))}; }
async function dbgCopy(){ const txt=JSON.stringify(dbgCapture(),null,1); let ok=false; try{ await navigator.clipboard.writeText(txt); ok=true; }catch{ try{ const t=document.createElement('textarea'); t.value=txt; document.body.append(t); t.select(); ok=document.execCommand('copy'); t.remove(); }catch{} }
  if(dbgStat) dbgStat.textContent=ok?'Copied to clipboard':'Copy failed (clipboard blocked)'; return txt; }
const dbgApi={ dieScreen:i=>dieScreen(i), dbg, DRD, DRD_DEF, capture:dbgCapture, copy:dbgCopy, refresh:dbgRefresh, get group(){ return dbgGrp; } };
if(DBG_ON){ const root=document.createElement('div'); root.id='dbgpanel'; root.style.cssText='position:fixed;left:8px;bottom:8px;z-index:60;background:#12151dd9;color:#e8eaf0;border:1px solid #3a4152;border-radius:8px;padding:8px 10px;font:12px system-ui,sans-serif;width:230px;max-height:calc(100vh - 16px);overflow:auto';
  const row=(lab,inp)=>{ const r=document.createElement('div'); r.style.cssText='display:flex;align-items:center;gap:6px;margin:4px 0'; const l=document.createElement('label'); l.textContent=lab; l.style.cssText='flex:1;min-width:0'; r.append(l,inp); root.append(r); return r; };
  const h=document.createElement('b'); h.textContent='Debug: walls'; root.append(h);
  const range=(id,min,max,step)=>{ const i=document.createElement('input'); i.type='range'; i.id=id; i.min=min; i.max=max; i.step=step; i.style.cssText='width:110px'; return i; };
  const op=range('dbgop',0,1,.05), pt=document.createElement('input'), ap=range('dbgapron',0,4,.1), lh=range('dbgwallh',0,4,.1), cp=document.createElement('button'), rs=document.createElement('button'), val=document.createElement('span'); pt.type='checkbox'; pt.id='dbgpaint';
  cp.id='dbgcopy'; cp.type='button'; cp.textContent='Copy capture'; rs.id='dbgreset'; rs.type='button'; rs.textContent='Reset combo'; dbgStat=document.createElement('div'); dbgStat.id='dbgstat'; dbgStat.style.cssText='color:#9aa';
  row('Wall opacity',op); row('Paint tray + skirt',pt); row('Skirt width',ap); row('Lip height',lh); val.id='dbgcombo'; val.style.cssText='color:#9aa;word-break:break-all'; root.append(val); const br=document.createElement('div'); br.style.cssText='display:flex;gap:6px;margin-top:4px'; br.append(cp,rs); root.append(br,dbgStat);
  const sync=()=>{ const L=dbgLast, wl=L?dbgPreview(L):{apron:APRON_DEFAULT,h:WALLH_DEFAULT}; op.value=dbg.op; pt.checked=dbg.paint; ap.value=wl.apron; lh.value=wl.h; val.textContent=`${rollKey||'(no roll yet)'}: skirt ${(+wl.apron).toFixed(1)}, lip ${(+wl.h).toFixed(1)} (applies next roll)`; };
  const setOv=(k,v)=>{ if(!rollKey) return; (dbg.byKey[rollKey]=dbg.byKey[rollKey]||{})[k]=+v; dbgSave(); sync(); dbgRefresh(); };
  op.oninput=()=>{ dbg.op=+op.value; dbgSave(); dbgRefresh(); }; pt.onchange=()=>{ dbg.paint=pt.checked; dbgSave(); dbgRefresh(); };
  ap.oninput=()=>setOv('apron',ap.value); lh.oninput=()=>setOv('h',lh.value); cp.onclick=dbgCopy; rs.onclick=()=>{ delete dbg.byKey[rollKey]; dbgSave(); sync(); dbgRefresh(); };
  { const hd=document.createElement('b'); hd.textContent='Dreidel (applies next spin)'; hd.style.cssText='display:block;margin-top:8px'; root.append(hd);
    const DK=[['omegaMin','Omega min',1,60,1],['omegaMax','Omega max',20,200,1],['omegaMed','Omega typical',10,120,1],['omegaSigma','Omega spread',0,1.5,.05],['tiltMin','Tilt min',0,.5,.01],['tiltMax','Tilt max',.05,1,.01],['damp','Ang. damping',0,1,.01],['fric','Tip friction (rad/s2)',0,60,1],['flywheel','Rim weight (x inertia)',1,8,.1],['tossVy','Toss speed',0,20,.5],['bevel','Edge rounding (x)',0,1.5,.05],['roundFric','Round-bottom friction (x)',.3,4,.1],['fizzle','Weak spin chance',0,.5,.01],['maxT','Settle cap (s)',5,40,1],['tip','Tip size',.0005,.03,.0005]], upd=[];
    for(const [k,lab,mn,mx,st] of DK){ const i=range('dbgd_'+k,mn,mx,st), v=document.createElement('span'); i.style.width='80px'; v.style.cssText='width:36px;text-align:right;color:#9aa'; v.id='dbgdv_'+k; upd.push(()=>{ i.value=DRD[k]; v.textContent=String(DRD[k]); }); i.oninput=()=>{ DRD[k]=+i.value; v.textContent=String(DRD[k]); dbgSave(); if(k==='tip'||k==='bevel'){ globalThis.__DREIDEL={tip:DRD.tip}; if(dice.some(d=>d.dreidel)) buildDice(true); } }; row(lab,i).append(v); }
    const rd=document.createElement('button'); rd.id='dbgdreset'; rd.type='button'; rd.textContent='Reset dreidel'; rd.onclick=()=>{ Object.assign(DRD,DRD_DEF); globalThis.__DREIDEL={tip:DRD.tip}; dbgSave(); upd.forEach(f=>f()); if(dice.some(d=>d.dreidel)) buildDice(true); }; root.append(rd); upd.forEach(f=>f()); }
  { const hd=document.createElement('b'); hd.textContent='Number size per shape (smallest / Large at 70% / Ludacris)'; hd.style.cssText='display:block;margin-top:8px'; root.append(hd);
    const sel=document.createElement('select'); sel.id='dbgnk'; sel.style.cssText='width:100%;margin:4px 0'; for(const k of Object.keys(NUMK_DEF)){ const o=document.createElement('option'); o.value=k; o.textContent=k; sel.append(o); } root.append(sel);
    numkOnNew=k=>{ const o=document.createElement('option'); o.value=k; o.textContent=k; sel.append(o); };
    const ins=[], vs=[]; const upd2=()=>{ const k=NUMK[sel.value]; ins.forEach((i,j)=>{ i.value=k[j]; vs[j].textContent=k[j].toFixed(2); }); };
    ['Smallest','Large (70%)','Ludacris'].forEach((lab,j)=>{ const i=range('dbgnk'+j,.1,3,.01), v=document.createElement('span'); v.style.cssText='width:36px;text-align:right;color:#9aa'; i.style.width='110px'; i.oninput=()=>{ NUMK[sel.value][j]=+i.value; v.textContent=(+i.value).toFixed(2); NUMK_VER++; dbgSave(); scheduleRebuild(); }; ins.push(i); vs.push(v); const r2=document.createElement('div'); r2.style.cssText='display:flex;align-items:center;gap:6px;margin:2px 0'; const l=document.createElement('label'); l.textContent=lab; l.style.cssText='flex:1'; r2.append(l,i,v); root.append(r2); });
    const bar=document.createElement('div'); bar.style.cssText='display:flex;gap:6px;margin-top:4px;flex-wrap:wrap';
    const btn=(t,f)=>{ const b=document.createElement('button'); b.type='button'; b.textContent=t; b.onclick=f; bar.append(b); return b; };
    const slide=pos=>{ const e=$('numsize'); if(e){ e.value=pos; e.dispatchEvent(new Event('input')); } };
    btn('Size: smallest',()=>slide(0)); btn('Size: Large',()=>slide(NUM_POS_LARGE)); btn('Size: Ludacris',()=>slide(1));
    btn('Reset shape',()=>{ NUMK[sel.value]=[...NUMK_DEF[sel.value]]; NUMK_VER++; dbgSave(); upd2(); scheduleRebuild(); });
    const cpb=btn('Copy all changes',async()=>{ const nk={}; for(const k of Object.keys(NUMK_DEF)) if(NUMK[k].some((v,i)=>v!==NUMK_DEF[k][i])) nk[k]=NUMK[k]; const txt=JSON.stringify({what:'pretty-dice number sizes',engine:ENGINE_VERSION,changed:nk,all:NUMK}); let ok=false; try{ await navigator.clipboard.writeText(txt); ok=true; }catch{} cpb.textContent=ok?'Copied':'Copy failed'; setTimeout(()=>cpb.textContent='Copy all changes',1500); });
    /* Pick die: click a die on the table to select its entry in the list (a die drawn on another die picks the host's mapped entry; a d6 in pips mode picks pips) */
    let picking=false; const pickBtn=btn('Pick die: off',()=>{ picking=!picking; pickBtn.textContent=picking?'Pick die: click a die':'Pick die: off'; pickBtn.style.background=picking?'#e0a030':''; cv.style.cursor=picking?'crosshair':''; });
    const pickAt=ev=>{ const r=cv.getBoundingClientRect(); _ndc.set((ev.clientX-r.left)/r.width*2-1,-((ev.clientY-r.top)/r.height)*2+1); _ray.setFromCamera(_ndc,camera);
      let best=-1,bd=1e9; dice.forEach((d,i)=>{ if(!d.mesh.visible) return; const h=_ray.intersectObject(d.mesh,true); if(h.length&&h[0].distance<bd){ bd=h[0].distance; best=i; } }); return best; };
    for(const t of ['pointerdown','pointerup','mousedown','mouseup','click','touchstart','touchend','dblclick','contextmenu']) addEventListener(t,ev=>{ if(!picking||ev.target!==cv) return; ev.stopImmediatePropagation(); ev.preventDefault();
      if(t==='pointerdown'){ const i=pickAt(ev); if(i<0){ pickBtn.textContent='Pick die: no die there'; return; } const d=dice[i], L=d.look||state, pips=L.d6Style==='pips'&&d.labs.length===6&&!d.glyphs, key=numkKey(d.id,pips); if(!numkEnsure(key)){ pickBtn.textContent='Pick die: '+d.id+' has no entry'; return; } sel.value=key; upd2(); pickBtn.textContent='Pick die: '+key+' (click another)'; } },true);
    root.append(bar); sel.onchange=upd2; upd2(); dbgApi.nk={NUMK,NUMK_DEF}; }
  /* the panel header: collapse with the button, drag by the title (position and state are kept across reloads) */
  { const kids=[...root.childNodes], body=document.createElement('div'), head=document.createElement('div'), ttl=document.createElement('b'), tg=document.createElement('button'), PK='prettydice.debug.panel'; let ps={}; try{ ps=JSON.parse(localStorage.getItem(PK)||'{}')||{}; }catch{}
    kids.forEach(k=>body.append(k)); ttl.textContent='Debug controls'; ttl.style.flex='1'; tg.type='button'; tg.id='dbgtoggle'; head.id='dbghead'; head.style.cssText='display:flex;align-items:center;gap:6px;cursor:move;touch-action:none;user-select:none;margin:0 0 4px'; head.append(ttl,tg); root.append(head,body);
    const save=()=>{ try{ localStorage.setItem(PK,JSON.stringify(ps)); }catch{} };
    const place=()=>{ if(ps.x==null) return; const r=root.getBoundingClientRect(), x=Math.max(0,Math.min(ps.x,innerWidth-Math.min(r.width,innerWidth)+0)), y=Math.max(0,Math.min(ps.y,innerHeight-Math.min(r.height,40))); root.style.left=x+'px'; root.style.top=y+'px'; root.style.bottom='auto'; };
    const apply=()=>{ body.style.display=ps.c?'none':''; tg.textContent=ps.c?'+':'–'; tg.title=ps.c?'Expand the debug controls':'Collapse the debug controls'; root.style.width=ps.c?'auto':'230px'; root.style.overflow=ps.c?'visible':'auto'; place(); };
    tg.onclick=()=>{ ps.c=!ps.c; save(); apply(); };
    let drag=null; head.addEventListener('pointerdown',e=>{ if(e.target===tg) return; const r=root.getBoundingClientRect(); drag={dx:e.clientX-r.left,dy:e.clientY-r.top}; head.setPointerCapture(e.pointerId); e.preventDefault(); });
    head.addEventListener('pointermove',e=>{ if(!drag) return; ps.x=e.clientX-drag.dx; ps.y=e.clientY-drag.dy; place(); });
    const end=e=>{ if(!drag) return; drag=null; const r=root.getBoundingClientRect(); ps.x=r.left; ps.y=r.top; save(); }; head.addEventListener('pointerup',end); head.addEventListener('pointercancel',end);
    addEventListener('resize',place); apply(); }
  dbgApi.sync=sync; document.body.append(root); sync(); }
function isLean(i){ const t=tiltInfo(i), b=bodies[i]; return unstable(i)||t.lift>.1||t.flat<(dice[i].cockFlat||COCK_FLAT)-.035||t.void||b.position.y>TABLE_Y+1.45; }   // propped on another die, cocked, or stacked
function showLeans(){ dropRings(); dice.forEach((d,i)=>{ if(!leanDice[i]) return; const r=(d.r||1)*1.2, m=new THREE.Mesh(new THREE.RingGeometry(r*.84,r,64),new THREE.MeshBasicMaterial({color:RING_COLORS.cocked,transparent:true,opacity:.9,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));   // flat on the mat, under every die; wider than the die so it shows around it
  m.renderOrder=10;   // the mat is a transparent mesh too: without this, camera-dependent sorting drew the mat over the ring
  m.rotation.x=-Math.PI/2; m.userData={i,y:TABLE_Y+.03}; m.position.set(bodies[i].position.x,m.userData.y,bodies[i].position.z); rig.add(m); leanRings.push(m); }); updateLeanUI(); }
let dropMarks=[];   // PD-142.38.20: a die the keep/drop rule left out (kh/kl/dl, adv/dis) is drawn faded and translucent, with no ring (a ring reads as "chosen"). Each entry keeps the die's own materials so they come back exactly
function undimDropped(){ for(const e of dropMarks){ delete e.mesh.userData.dropped; for(const [o,mat,ro] of e.orig){ o.renderOrder=ro; if(o.material!==mat){ const c=o.material; o.material=mat; (Array.isArray(c)?c:[c]).forEach(x=>x.dispose&&x.dispose()); } } } dropMarks=[]; }
function showDropped(){ undimDropped();
  if(!settled) return; droppedDice.forEach(i=>{ const d=dice[i]; if(!d||!d.mesh) return; const orig=[];
    d.mesh.traverse(o=>{ if(!o.material) return; orig.push([o,o.material,o.renderOrder]); o.renderOrder=5; const dim=x=>{ const c=x.clone(); c.transparent=true; c.opacity=Math.min(c.opacity==null?1:c.opacity,.4); return c; }; o.material=Array.isArray(o.material)?o.material.map(dim):dim(o.material); });
    d.mesh.userData.dropped=i; dropMarks.push({mesh:d.mesh,orig}); }); }
function dropRings(){ undimDropped(); for(const m of leanRings){ m.parent&&m.parent.remove(m); m.geometry.dispose(); m.material.dispose(); } leanRings=[]; }
function clearLeans(){ dropRings(); leanDice=[]; leanT=0; dropChips(); }
function updateLeanUI(){ const R=$('result'); R.querySelectorAll('.lean,.relean').forEach(e=>e.remove()); const nl=leanDice.filter(Boolean).length; if(!settled) return;
  if(rrPend&&rrPend.manual){ const rb=document.createElement('button'); rb.className='relean rrchip'; rb.textContent='\u21BB Re-roll '+rrPend.idx.length+(rrPend.idx.length>1?' dice':' die'); rb.title='The r rule: '+rrPend.idx.length+(rrPend.idx.length>1?' dice match':' die matches')+'. Tap to re-throw '+(rrPend.idx.length>1?'them':'it')+'; starting a new roll keeps the first values'; rb.onclick=fireReroll; R.append(rb); }
  if(!nl) return;
  const bt=document.createElement('button'); bt.className='relean'; bt.textContent='\u26A0 Fix '+nl+' leaning '+(nl>1?'dice':'die'); bt.title=nl+(nl>1?' dice are':' die is')+' leaning: tap to re-roll '+(nl>1?'them':'it'); bt.setAttribute('aria-label',(nl>1?nl+' dice are':'1 die is')+' leaning (not flat): tap to re-roll '+(nl>1?'them':'it')); bt.onclick=rerollLeans; R.append(bt); }   /* PD-142.40: one chip, not a warning plus a button */
function refreshLeans(){                        // a die that settles after the rings went up loses its ring; the note and button go when the last lean clears
  let changed=false; for(const m of leanRings.slice()){ const i=m.userData.i;
    const b=bodies[i], still=b.velocity.lengthSquared()<.1&&b.angularVelocity.lengthSquared()<.5;
    if(!isLean(i)&&still){ leanDice[i]=false; m.parent&&m.parent.remove(m); m.geometry.dispose(); m.material.dispose(); leanRings.splice(leanRings.indexOf(m),1); changed=true; }
    else m.position.set(bodies[i].position.x,m.userData.y,bodies[i].position.z); }
  if(changed) finishRoll(); }   // a die that was balanced or propped has come to rest on a face: read the dice again, so the result (and any nat 20 / nat 1 effect) matches what is on the table
function pulseLeans(t){ const o=.8+.2*Math.sin(t*4.5); for(const m of leanRings) m.material.opacity=o; }
/* PD-212: with Auto-reroll on, leaning dice keep their ring for RR_HOLD s and are then re-thrown on their own (a game's human player too); a bot does not wait (gameOnSettled) */
function autoLeans(dt){ if(!state.autoReroll||!leanDice.some(Boolean)){ leanT=0; return; } leanT+=dt; if(leanT>=RR_HOLD){ leanT=0; rerollLeans(); } }
/* The r key: while a reroll chip (the r rule, or leaning dice) is waiting it re-throws just those dice, never a whole new roll; otherwise it rolls as before. Roll (button / Enter) is unchanged: the first values stand. */
function rKey(){ if(settled&&rolling){ if(rrPend&&rrPend.manual){ fireReroll(); return; } if(leanDice.some(Boolean)){ rerollLeans(); return; } } dockRoll(true); }
function rerollLeans(){                       // the leaning dice vanish from the mat and drop in again from above; the others stay where they are
  if(!rolling||!world||!settled||!leanDice.some(Boolean)) return;
  const idx=leanDice.map((l,i)=>l?i:-1).filter(i=>i>=0); clearFx(); clearLeans(); $('result').classList.remove('on'); settled=false; rerollPhase=true; fitArmed=true; fitTarget=null; rollT=0; restT=0; freeTries=0; for(const i of idx) delete rrKeep[i]; dropIn(idx);
}
function dropIn(idx){ throwNo++;
  const dropH=3.5+5*state.rollZoom, R=()=>rng()-.5;
  idx.forEach((i,k)=>{ const b=bodies[i]; let px=0,pz=0;
    for(let t=0;t<60;t++){ px=(rng()*2-1)*(rollHalf.x-1.1); pz=(rng()*2-1)*(rollHalf.z-1.1); if(bodies.every((o,j)=>j===i||Math.hypot(o.position.x-px,o.position.z-pz)>2.3)) break; }
    if(dice[i].dreidel){ dreidelLaunch(b,dice[i],px*.6,pz*.6,null); b.free=false; b.linearDamping=.04; b.slowT=0; b.wakeUp(); dice[i].mesh.position.copy(b.position); return; }   // a dreidel is spun again, not dropped
    const rq=randQuat(); b.position.set(px,TABLE_Y+dropH+k*1.1+rng()*2,pz); b.quaternion.set(rq.x,rq.y,rq.z,rq.w);
    b.velocity.set(-px*.4+R()*4,-2-rng()*4,-pz*.4+R()*4); b.angularVelocity.set(R()*40,R()*40,R()*40); { const k=throwK(); if(k!==1){ b.velocity.scale(k,b.velocity); b.angularVelocity.scale(k,b.angularVelocity); } } b.free=false; b.angularDamping=.1; b.linearDamping=.04; b.slowT=0; b.wakeUp();
    dice[i].mesh.position.copy(b.position); dice[i].mesh.quaternion.copy(rq); });
  bodies.forEach(b=>b.slowT=0);
}
function clearFx(){ for(const d of dice){ const u=d.mat.userData.fx; if(u){ u.uGlow.value=0; u.uGray.value=0; } }
  fx.crit=[]; fx.fumble=[]; fx.t=0; fx.dim=0; fx.lead=0; for(const b of bursts){ b.pts.visible=false; b.fl.visible=false; b.done=true; b.fired=false; } critLight.intensity=0;
  key.intensity=BASE_KEY; renderer.toneMappingExposure=BASE_EXPOSURE; $('result').classList.remove('crit','fumble'); }
function fireBurst(b){ playChime(Math.max(0,bursts.indexOf(b))); b.fired=true; b.done=false; b.origin.copy(b.die.mesh.position); b.pts.visible=true; b.fl.visible=true;
  const pos=b.pts.geometry.attributes.position.array, col=b.pts.geometry.attributes.color.array, pal=[[1,.85,.3],[1,.65,.2],[1,1,.8],[1,.5,.15]];
  for(let i=0;i<BURST_N;i++){ pos[i*3]=b.origin.x; pos[i*3+1]=b.origin.y+.3; pos[i*3+2]=b.origin.z;
    const th=Math.random()*Math.PI*2, ph=Math.acos(2*Math.random()-1), sp=2.5+Math.random()*7, c=pal[i%4], br=.5+Math.random()*.5;
    b.vel[i*3]=Math.sin(ph)*Math.cos(th)*sp; b.vel[i*3+1]=Math.abs(Math.cos(ph))*sp*1.25+3.2; b.vel[i*3+2]=Math.sin(ph)*Math.sin(th)*sp;   // launched higher than before
    col[i*3]=c[0]*br; col[i*3+1]=c[1]*br; col[i*3+2]=c[2]*br; }
  b.pts.geometry.attributes.position.needsUpdate=true; b.pts.geometry.attributes.color.needsUpdate=true; }
function triggerFx(parts){
  clearFx(); if(state.natFx===false) return; parts.forEach((p,i)=>{ const d=dice[i]; if(!d||d.name!=='d20'||d.glyphs) return;   // issue #3: no natural 20 / natural 1 show on a remapped (glyph) d20, or with the table option off
    if(p.label===20) fx.crit.push(d); else if(p.label===1) fx.fumble.push(d); });
  fx.crit.forEach((d,j)=>{ while(bursts.length<=j) bursts.push(makeBurst()); const b=bursts[j]; b.die=d; b.start=BURST_LEAD+j*BURST_GAP; b.fired=false; b.done=false; });   // each 20 shoots its own burst in turn
  if(fx.crit.length>=fx.fumble.length&&fx.crit.length) $('result').classList.add('crit'); else if(fx.fumble.length) $('result').classList.add('fumble');
  fx.t=0; if(fx.fumble.length) setTimeout(playFumble,250);
  const tag=document.createElement('div'); tag.className='brk'; tag.style.cssText='letter-spacing:.2em;text-transform:uppercase;margin-top:6px';
  const c20=fx.crit.length>1?`${fx.crit.length} × Natural 20`:'Natural 20', c1=fx.fumble.length>1?`${fx.fumble.length} × Natural 1`:'Natural 1';
  if(fx.crit.length||fx.fumble.length){ tag.textContent=fx.crit.length&&fx.fumble.length?`✦ ${c20} ✦  ·  ${c1}`:fx.crit.length?`✦ ${c20} ✦`:c1; $('result').append(tag); }
}
function updateFx(dt){
  if(!fx.crit.length&&!fx.fumble.length) return;
  if(!fx.hold) fx.t+=dt; const t=fx.t, step=fx.hold?0:dt; let lightI=0, lightB=null;
  fx.crit.forEach((d,j)=>{ const b=bursts[j]; if(t>=b.start&&!b.fired) fireBurst(b);
    d.mat.userData.fx.uGlow.value=b.fired?(.15+.06*Math.sin(t*3.2))+.25*Math.exp(-(t-b.start)*2.5):.4*Math.pow(Math.min(1,t/b.start),1.6);   // the glow starts rising as the lights start to dim, peaks as the burst fires, then settles to the steady glow
    if(!b.fired||b.done) return;
    const age=t-b.start, pos=b.pts.geometry.attributes.position.array, k=Math.exp(-step*1.1);
    for(let i=0;i<BURST_N;i++){ b.vel[i*3]*=k; b.vel[i*3+1]=b.vel[i*3+1]*k-1.8*step; b.vel[i*3+2]*=k;
      pos[i*3]+=b.vel[i*3]*step; pos[i*3+1]+=b.vel[i*3+1]*step; pos[i*3+2]+=b.vel[i*3+2]*step; }
    b.pts.geometry.attributes.position.needsUpdate=true; b.pts.material.opacity=Math.max(0,1-age/BURST_LIFE);
    if(age>BURST_LIFE){ b.done=true; b.pts.visible=false; }
    const fa=age/.7; b.fl.visible=fa<1; if(b.fl.visible){ b.fl.position.copy(b.origin); b.fl.position.y+=.3; b.fl.quaternion.copy(camera.quaternion); b.fl.scale.setScalar(1.5+fa*9); b.fl.material.opacity=(1-fa)*.9; }
    const li=90*Math.exp(-age*2.6); lightI+=li; if(!lightB||li>0) lightB=b; });
  if(lightB){ critLight.position.set(lightB.origin.x,lightB.origin.y+1.6,lightB.origin.z); critLight.intensity=Math.min(lightI,110); } else critLight.intensity=0;
  if(fx.crit.length&&fx.crit.length>=fx.fumble.length){       // nat 20: the lights ease down a touch (the die 'inhales'), spike bright at the starburst, then settle back
    const a=fx.crit[0]&&bursts[0]?t-bursts[0].start:-1;
    fx.lead = t<BURST_LEAD ? .14*Math.sin(Math.PI/2*t/BURST_LEAD) : -.3*Math.exp(-a*7);        // dip up to 14 % (a nat 1 dims 70 %, so the two never look alike), then a flash that decays in about half a second
    key.intensity=BASE_KEY*(1-fx.lead); renderer.toneMappingExposure=BASE_EXPOSURE*(1-.5*fx.lead); }
  if(fx.fumble.length){ const r=Math.min(1,t/1.1), e=1-Math.pow(1-r,2); for(const d of fx.fumble) d.mat.userData.fx.uGray.value=.9*e;     // every nat 1 die fades to gray
    fx.dim=fx.fumble.length>fx.crit.length?e:0;                                                                                          // the room only dims when 1s outnumber 20s
    key.intensity=BASE_KEY*(1-.7*fx.dim); renderer.toneMappingExposure=BASE_EXPOSURE*(1-.3*fx.dim); }
}
const clock=new THREE.Clock();
const loop=(t,dtOver)=>{          // dtOver: fixed step from the test API (__pd.renderOnce)
  const dt=dtOver??Math.min(clock.getDelta(),.05);
  if(labOn){ if(labDirty&&labSc.length){ labDirty=false; labDraw(); } return; }   // the thumbnail lab draws only when something changed
  if(rolling&&!settled&&rollT>25){ freeTries=99; finishRoll(); }   // watchdog: whatever the cause, a roll never waits on the dice for more than 25 s
  if(!dragging&&!rolling){
    const idle = new THREE.Vector3(.12,.55,.05).multiplyScalar(state.spin*1.5);
    angVel.copy(idle).add(angVel.clone().sub(idle).multiplyScalar(Math.exp(-dt*1.6)));
    const a=angVel.length()*dt; if(a>1e-6) spinBy(new THREE.Quaternion().setFromAxisAngle(angVel.clone().normalize(),a));
  }
  if(rolling&&world){
    tuneSolver(); world.step(1/60,dt,4); rollT+=dt; tickRestore(dt);
    if(!settled) assistSettle(dt); else if(leanRings.length){ pulseLeans(performance.now()/1000); refreshLeans(); autoLeans(dt); }
    if(settled&&rrPend) pulseReroll(dt);
    if(rollT>3.5) bodies.forEach(b=>{ if(!b.free&&!b.unstFree&&!dreidelStanding(b)){b.angularDamping=.5; b.linearDamping=.25;} });
    dice.forEach((d,i)=>{d.mesh.position.copy(bodies[i].position); d.mesh.quaternion.copy(bodies[i].quaternion);});
    if(!settled && rollT>.6 && restCheck(dt)) finishRoll();
    if(settled&&recFaces&&!restoring&&(++faceTick&7)===0) faceCheck('after settle');   // a settled die that was bumped and now shows another face
  }
  updateFx(dt); updateRolling(dt);
  camBlend+=((rolling?1:0)-camBlend)*(1-Math.exp(-dt*3));
  topBlend+=((topHold&&rolling?1:0)-topBlend)*(dtOver!=null?1:1-Math.exp(-dt*9));
  { /* one camera fit per throw (owner): nothing moves while the dice roll; once EVERY die has stopped moving (not waiting for the rest timeout or a rethrow) the view eases once to the zoom that holds every die, in or out. A manual orbit/zoom switches the auto fit off until the next throw. */
    if(rolling&&fitArmed&&!camManual&&!topHold&&camBlend>.9&&bodies.length&&rollT>.6&&!restoring&&bodies.every(b=>(b.slowT||0)>.2)){ const dk=document.getElementById('qbar'), H=innerHeight||1, bot=Math.max(-.94,1-2*((dk?dk.getBoundingClientRect().top:H)-6)/H), v=new THREE.Vector3(); let over=0;
      for(const b of bodies){ v.set(b.position.x,b.position.y,b.position.z).project(camera); const m=.1; over=Math.max(over,(Math.abs(v.x)+m)/.94,(v.y+m)/.94,v.y<0&&bot<0?(-v.y+m)/(-bot):0); }   // each die's centre plus a die-sized margin must sit inside the screen edges and above the dock
      fitTarget=THREE.MathUtils.clamp(rollFit*over,1,1.5); fitArmed=false; }
    if(!rolling) fitTarget=1;
    if(fitTarget!=null){ rollFit+=(fitTarget-rollFit)*(1-Math.exp(-dt*2.5)); if(Math.abs(rollFit-fitTarget)<.002){ rollFit=fitTarget; fitTarget=null; } } }
  { const tgt=new THREE.Vector3(0,-camBlend,0), L=THREE.MathUtils.lerp, tan=Math.tan(THREE.MathUtils.degToRad(16));
    const ap=rollWall&&rollWall.coin?rollWall.apron*.5:0, rd=Math.max(9.76,(rollHalf.z+.5+ap)/(tan*camera.aspect),(rollHalf.x+ap)*ROLL_DIR.y/tan+1/tan)*1.12*state.rollZoom*rollFit;   // owner: the pre-apron default view stays; only coin trays keep half the apron in view (the apron beyond is reached by a flick from the edge, which is clamped inward)   // default roll distance keeps the whole tray in view for this stage shape; zoom is the user's multiplier on top
    const showZ=Math.max(baseZ,needHalfW/(tan*camera.aspect))*state.zoom;
    const off=new THREE.Vector3(0,camBlend*rd*ROLL_DIR.y,L(showZ,rd*ROLL_DIR.z,camBlend)).sub(tgt);
    const r=off.length(), az=L(views.show.az,views.roll.az,camBlend), el=L(views.show.el,views.roll.el,camBlend), th=Math.atan2(off.x,off.z)+az+ROLL_AZ*camBlend, ph=L(THREE.MathUtils.clamp(Math.asin(off.y/r)+el,rolling||camBlend>.5?.12:-1.4,1.4),1.5,topBlend);
    let rr=r;
    if(topBlend>.001&&rolling&&dice.length){     // top-down check: back the camera off just enough that every die is in view, whatever the zoom
      const sx=Math.cos(th), sz=-Math.sin(th), ux=Math.sin(th), uz=Math.cos(th), tv=Math.tan(THREE.MathUtils.degToRad(camera.fov/2)); let wx=0, wu=0;
      for(const d of dice){ const p=d.mesh.position, rad=(d.r||1)*1.15; wx=Math.max(wx,Math.abs((p.x-tgt.x)*sx+(p.z-tgt.z)*sz)+rad); wu=Math.max(wu,Math.abs((p.x-tgt.x)*ux+(p.z-tgt.z)*uz)+rad); }
      rr=L(r,Math.max(r,1.08*Math.max(wx/(tv*camera.aspect),wu/tv)/Math.sin(ph)),topBlend); }
    camera.position.set(tgt.x+rr*Math.cos(ph)*Math.sin(th),tgt.y+rr*Math.sin(ph),tgt.z+rr*Math.cos(ph)*Math.cos(th)); camera.lookAt(tgt);
    { const drop=ROLL_DROP*camBlend*(1-topBlend); if(drop>.0005){ const up=new THREE.Vector3(0,1,0).applyQuaternion(camera.quaternion); camera.lookAt(tgt.clone().addScaledVector(up,drop*2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*rr)); } } }   /* PD-142.38.61: aim the camera a little above the mat centre so the dice sit lower in the frame (resting dice ~40% up from the bottom instead of ~55%); the Design showcase and the top-down check are untouched */
  tickStoryFly(dt);
  table.visible=camBlend>.01; table.material.opacity=camBlend;
  if(!(LITE&&dtOver===undefined&&window.__ready)) renderer.render(scene,camera);   // ?lite: only renderOnce (and the boot frames) draw
};

/* ---------- thumbnail lab (dev tool, PD-131) ----------
   ?lab=thumbs: four materials, each in two linked viewports (tile and shelf size), all drawn with the app's own materials on the main canvas. One shared setting set (orientation, camera,
   studio-room turn, three lights); drag any viewport to turn the die in all of them, move the sliders to place lights, and copy the settings read-out back. */
let labOn=false, labDirty=true, labSc=[], labEnvTex=null, labPanelOpen=true;
const LAB={q:new THREE.Quaternion(), camZ:5.4, camY:0, fov:29.7, env:[0,0,0], exposure:1.5, key:{p:[3,6,4],i:1.6}, sheen:{on:false,p:[4,.7,1.4],i:1.1}, back:{on:false,p:[-1.2,2,-4],i:2.4}};
const labEu=(x,y,z)=>new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z,'XYZ'));
const LAB_VERT=labEu(Math.atan(1/PHI),0,0), LAB_FACE=(()=>{ const n=new THREE.Vector3(1,1,1).normalize(); return new THREE.Quaternion().setFromUnitVectors(n,new THREE.Vector3(0,0,1)); })(), LAB_ID=new THREE.Quaternion();
const LAB_ANGLES=[['Vertex-first tilt (in the app)',LAB_VERT,[-.3,.4,.4]],['Vertex-on',LAB_VERT,[0,0,0]],['Face-on',LAB_FACE,[0,0,0]],['Face-on, rolled 20°',LAB_FACE,[0,0,.35]],['Face tilted up',LAB_FACE,[-.5,0,.2]],['Face tilted down',LAB_FACE,[.5,0,.2]],['Face turned 35°',LAB_FACE,[0,.6,.3]],
  ['Vertex tilted up',LAB_VERT,[-.6,.2,0]],['Vertex tilted down',LAB_VERT,[.6,.3,.2]],['Vertex turned 35°',LAB_VERT,[0,.6,.5]],['Edge-on',LAB_ID,[0,0,0]],['Edge tilted',LAB_ID,[-.5,.5,.3]],['Three-quarter (earlier)',LAB_ID,[.62,.5,.12]],['Looking down on a face',LAB_FACE,[-1,.2,.1]]];
LAB.q.copy(PIC_Q);
function labDesigns(){ const base=designToJSON();
  const mk=(sub,cols,paint,extra)=>{ const j=structuredClone(base); Object.assign(j,{shape:'d20',substrate:sub,colors:cols,paint,paint_mode:'custom',edge_radius:.04}); j.filigree={style:'none',filled:true,enamel:null}; j.inclusion={type:'none',size:.55,turn_deg:0,height:0}; j.relief={...(j.relief||{}),paint_numbers:true}; if(extra) extra(j); return j; };
  return [['Clear epoxy',mk('epoxy',['#c8141c','#e0303a','#7a0a10'],'#ffffff',j=>{ j.resin={...(j.resin||{}),clarity:.9,glitter:0,bubbles:.25}; })],['Solid metal',mk('metal',['#d4af37','#f5e08a','#8a6d12'],'#ffffff')],['Solid plastic',mk('solid',['#d03a3a','#000000','#000000'],'#ffffff')],['Metallic plastic',mk('pearl',['#2a8a9a','#1a5a66','#70c0cc'],'#ffffff')]]; }
function labEnvUpdate(){ const t=picEnv(...LAB.env); if(labEnvTex) labEnvTex.dispose(); labEnvTex=t; for(const s of labSc) s.sc.environment=t; labDirty=true; }
async function labBuild(){ labSc=[]; const DL=THREE.DirectionalLight;
  for(const [name,j] of labDesigns()){ const d=await picDie(j), sc=new THREE.Scene(); sc.background=scene.background; sc.add(d.mesh);
    const key=new DL(0xffffff,1), sheen=new DL(0xdfe8ff,1), back=new DL(0xfff0d0,1); sc.add(key,sheen,back); labSc.push({name,d,sc,key,sheen,back,cam:new THREE.PerspectiveCamera(32,1,.3,60)}); }
  labEnvUpdate(); }
function labApply(s){ s.d.mesh.quaternion.copy(LAB.q); s.key.position.set(...LAB.key.p); s.key.intensity=LAB.key.i;
  for(const k of ['sheen','back']){ s[k].visible=LAB[k].on; s[k].position.set(...LAB[k].p); s[k].intensity=LAB[k].i; }
  s.cam.position.set(0,LAB.camY,LAB.camZ); s.cam.fov=LAB.fov; s.cam.updateProjectionMatrix(); }
function labLayout(){ const W=stage.clientWidth, H=stage.clientHeight, narrow=W<720, open=labPanelOpen, x0=narrow?8:(open?340:16), availW=W-x0-8, cols=narrow?2:4, gap=10;
  const M=Math.max(80,Math.min(280,Math.floor((availW-(cols-1)*gap)/cols))), out=[]; let y=narrow?8:16;
  for(let i=0;i<4;i++){ const c=i%cols, r=Math.floor(i/cols); out.push({m:i,s:M,x:x0+c*(M+gap),y:y+r*(M+gap+18)}); }
  y+=Math.ceil(4/cols)*(M+gap+18)+6;
  for(let i=0;i<4;i++){ const c=i%cols; out.push({m:i,s:60,x:x0+c*(M+gap),y:y}); }
  return out; }

/* head-to-head (?lab=thumbs&cmp=1): every saved candidate pose (with its own room turn and lights) on the four materials, tile and shelf size */
let cmpOn=false, cmpEnvs=null;
const CMP_BACK={p:[-1.2,2,-4],i:2.4}, CMP_R0=[0,Math.PI,0], CMP_R1=[.55,3.15,0];
const CMP=[{n:'A',q:[.252,.627,.025,.737],env:CMP_R0,key:{p:[-.2,1.9,3.2],i:1.1},sheen:{p:[4,.7,1.4],i:1.1}},
 {n:'B',q:[.463,.327,-.644,-.514],env:CMP_R0,key:{p:[-.2,1.9,3.2],i:1.1},sheen:{p:[4,.7,1.4],i:1.1}},
 {n:'C',q:[.208,-.882,.179,-.384],env:CMP_R1,key:{p:[-.1,1.9,3.2],i:1.3},sheen:{p:[4,.7,1.4],i:1.25}},
 {n:'D',q:[.167,-.888,.173,-.391],env:CMP_R1,key:{p:[-.1,1.9,3.2],i:1.3},sheen:{p:[4,.7,1.4],i:1.25}},
 {n:'E',q:[0.624,-0.604,-0.223,0.443],env:[0.2,2.9,-0.05],cz:4.9,key:{p:[-.2,1.9,3.2],i:1.1},sheen:{p:[4,.7,1.4],i:1.1}},
 {n:'F',q:[-.219,.718,-.598,.28],env:CMP_R0,cz:4.9,key:{p:[-.2,1.9,3.2],i:1.1},sheen:{p:[4,.7,1.4],i:1.1}},
 {n:'Pre-123 stage look (old pose, key only), distance 5.4',q:[.0054,.0247,.0022,.9997],env:[0,0,0],cz:5.4,cy:0,key:{p:[3,6,4],i:1.6},sheen:{p:[4,.7,1.4],i:0},back0:true},
 {n:'G',q:[.217,.233,.116,.941],env:CMP_R0,cz:4.9,key:{p:[-.2,1.9,3.2],i:1.1},sheen:{p:[4,.7,1.4],i:1.1}},
 {n:'E, 20 outward',q:[0.601,-0.619,0.184,-0.47],env:[0.2,2.9,-0.05],cz:4.9,key:{p:[-.2,1.9,3.2],i:1.1},sheen:{p:[4,.7,1.4],i:1.1}},
 {n:'E, 20 rolled -35°',q:[0.387,-0.771,0.317,-0.393],env:[0.2,2.9,-0.05],cz:4.9,key:{p:[-.2,1.9,3.2],i:1.1},sheen:{p:[4,.7,1.4],i:1.1}},
 {n:'E, 20 rolled -50°',q:[0.283,-0.815,0.366,-0.348],env:[0.2,2.9,-0.05],cz:4.9,key:{p:[-.2,1.9,3.2],i:1.1},sheen:{p:[4,.7,1.4],i:1.1}},
 {n:'E, 20 rolled -65°',q:[0.174,-0.845,0.408,-0.298],env:[0.2,2.9,-0.05],cz:4.9,key:{p:[-.2,1.9,3.2],i:1.1},sheen:{p:[4,.7,1.4],i:1.1}}];
function cmpDraw(){ const W=stage.clientWidth, H=stage.clientHeight, x0=8, gap=10, n=CMP.length;
  if(!cmpEnvs){ const cache={}; cmpEnvs=CMP.map(c=>cache[c.env]||(cache[c.env]=picEnv(...c.env))); }
  const byW=Math.floor((W-2*x0-4*gap)/4)-64, byH=Math.floor((H-16)/n)-22, M=Math.max(70,Math.min(byW,byH,260)), cw=M+64;
  renderer.setScissorTest(true); renderer.setClearColor(0x0e1015,1); renderer.setViewport(0,0,W,H); renderer.setScissor(0,0,W,H); renderer.clear(); renderer.toneMappingExposure=1.5;
  const caps=[];
  CMP.forEach((c,ri)=>{ const y=8+ri*(M+22);
    labSc.forEach((s,m)=>{ const x=x0+m*(cw+gap);
      s.sc.environment=cmpEnvs[ri]; s.d.mesh.quaternion.set(...c.q).normalize(); s.key.position.set(...c.key.p); s.key.intensity=c.key.i; s.sheen.visible=true; s.sheen.position.set(...c.sheen.p); s.sheen.intensity=c.sheen.i; s.back.visible=!c.back0; s.back.position.set(...CMP_BACK.p); s.back.intensity=CMP_BACK.i;
      s.cam.position.set(0,c.cy??-.1,c.cz||5.2); s.cam.fov=32; s.cam.updateProjectionMatrix();
      for(const [vx,vy,vs] of [[x,y,M],[x+M+4,y+M-60,60]]){ renderer.setViewport(vx,H-vy-vs,vs,vs); renderer.setScissor(vx,H-vy-vs,vs,vs); renderer.render(s.sc,s.cam); }
      caps.push([x,y+M+2,M,ri===0?s.name+' · '+c.n:c.n]); }); });
  renderer.setScissorTest(false);
  const hit=$('labhit'), sig='cmp'+W+'x'+H; if(hit&&hit.dataset.sig!==sig){ hit.dataset.sig=sig; hit.replaceChildren(...caps.map(([x,y,w,t])=>{ const e=el('div','labcap',t); e.style.cssText=`left:${x}px;top:${y}px;width:${w}px`; return e; })); } }
function setCmp(on){ cmpOn=on; const hit=$('labhit'), pn=$('labpanel'); if(hit){ hit.dataset.sig=''; hit.style.cursor=on?'default':'grab'; } if(pn) pn.style.display=on?'none':''; const b=$('cmpbtn'); if(b) b.textContent=on?'Back to the lab':'Compare candidates'; if(!on) labEnvUpdate(); labDirty=true; }
function labDraw(){ if(cmpOn) return cmpDraw(); const W=stage.clientWidth, H=stage.clientHeight; renderer.setScissorTest(true); renderer.setClearColor(0x0e1015,1); renderer.setViewport(0,0,W,H); renderer.setScissor(0,0,W,H); renderer.clear();
  renderer.toneMappingExposure=LAB.exposure; for(const s of labSc) labApply(s);
  const L=labLayout(); for(const v of L){ const s=labSc[v.m]; renderer.setViewport(v.x,H-v.y-v.s,v.s,v.s); renderer.setScissor(v.x,H-v.y-v.s,v.s,v.s); renderer.render(s.sc,s.cam); }
  renderer.setScissorTest(false); const hit=$('labhit'); if(hit&&hit.dataset.sig!==JSON.stringify(L)){ hit.dataset.sig=JSON.stringify(L); hit.replaceChildren(...L.filter(v=>v.s>60).map(v=>{ const c=el('div','labcap',labSc[v.m].name); c.style.cssText=`left:${v.x}px;top:${v.y+v.s+2}px;width:${v.s}px`; return c; })); } }
const labReadout=()=>{ const r=v=>+(+v).toFixed(3), e=new THREE.Euler().setFromQuaternion(LAB.q,'XYZ'), L=k=>({position:LAB[k].p.map(r),intensity:r(LAB[k].i)});
  return JSON.stringify({orientation:{quaternion:[LAB.q.x,LAB.q.y,LAB.q.z,LAB.q.w].map(r),euler_deg_xyz:[e.x,e.y,e.z].map(v=>r(v*180/Math.PI))},camera:{distance:r(LAB.camZ),y:r(LAB.camY),fov:r(LAB.fov)},room_rotation_rad:LAB.env.map(r),exposure:r(LAB.exposure),key:L('key'),sheen:{on:LAB.sheen.on,...L('sheen')},back:{on:LAB.back.on,...L('back')}},null,1); };
function labChanged(env){ labDirty=true; const t=$('labout'); if(t) t.value=labReadout(); if(env) labEnvThrottle(); }
let labEnvT=0; function labEnvThrottle(){ clearTimeout(labEnvT); labEnvT=setTimeout(labEnvUpdate,120); }
function startLab(){ if(labOn) return; labOn=true; document.body.classList.add('lab'); const root=el('div'); root.id='labui';
  const hit=el('div'); hit.id='labhit'; let drag=null;
  hit.addEventListener('pointerdown',e=>{ drag=[e.clientX,e.clientY]; hit.setPointerCapture(e.pointerId); });
  hit.addEventListener('pointermove',e=>{ if(!drag||cmpOn) return; const k=.008, dx=e.clientX-drag[0], dy=e.clientY-drag[1]; drag=[e.clientX,e.clientY]; LAB.q.premultiply(labEu(dy*k,dx*k,0)).normalize(); labChanged(); });
  const end=()=>{ drag=null; }; hit.addEventListener('pointerup',end); hit.addEventListener('pointercancel',end);
  hit.addEventListener('wheel',e=>{ if(cmpOn) return; e.preventDefault(); LAB.camZ=THREE.MathUtils.clamp(LAB.camZ+e.deltaY*.003,2.5,9); labChanged(); syncAll(); },{passive:false});
  const panel=el('div'); panel.id='labpanel'; const sync=[]; const syncAll=()=>sync.forEach(f=>f());
  const head=el('div','labhead'); head.append(el('b','','Thumbnail lab')); const tog=el('button','','Hide'); tog.type='button'; tog.onclick=()=>{ labPanelOpen=!labPanelOpen; panel.classList.toggle('shut',!labPanelOpen); tog.textContent=labPanelOpen?'Hide':'Controls'; labDirty=true; }; head.append(tog); panel.append(head);
  panel.append(el('p','labnote','Drag any picture to turn the die in all of them; scroll to move the camera. The numbers below follow along: copy them back to me.'));
  const sel=el('select'); sel.append(new Option('Start from an angle…','')); LAB_ANGLES.forEach((a,i)=>sel.append(new Option(`A${i+1} ${a[0]}`,i))); sel.onchange=()=>{ if(sel.value==='') return; const a=LAB_ANGLES[+sel.value]; LAB.q.copy(labEu(...a[2]).multiply(a[1])); labChanged(); };
  panel.append(sel);
  const sec=t=>{ const h=el('div','labsec',t); panel.append(h); };
  const slider=(label,get,set,min,max,step,env)=>{ const row=el('label','labrow'), name=el('span','',label), r=el('input'), n=el('output'); r.type='range'; r.min=min; r.max=max; r.step=step; const upd=()=>{ r.value=get(); n.textContent=(+get()).toFixed(2); }; upd(); sync.push(upd);
    r.oninput=()=>{ set(+r.value); n.textContent=(+r.value).toFixed(2); labChanged(env); }; row.append(name,r,n); panel.append(row); };
  const check=(label,get,set)=>{ const row=el('label','labrow'), c=el('input'); c.type='checkbox'; c.checked=get(); c.onchange=()=>{ set(c.checked); labChanged(); }; row.append(c,el('span','',label)); panel.append(row); };
  sec('Camera'); slider('Distance',()=>LAB.camZ,v=>LAB.camZ=v,2.5,9,.05); slider('Height',()=>LAB.camY,v=>LAB.camY=v,-1,1,.02); slider('Field of view',()=>LAB.fov,v=>LAB.fov=v,15,50,1); slider('Exposure',()=>LAB.exposure,v=>LAB.exposure=v,.5,3,.05);
  sec('Studio room (turns the reflections)'); ['x','y','z'].forEach((a,i)=>slider('Turn '+a,()=>LAB.env[i],v=>LAB.env[i]=v,-3.15,3.15,.05,true));
  for(const [k,t] of [['key','Key light'],['sheen','Sheen light'],['back','Back light']]){ sec(t); if(k!=='key') check('On',()=>LAB[k].on,v=>LAB[k].on=v); slider('Strength',()=>LAB[k].i,v=>LAB[k].i=v,0,4,.05); ['x','y','z'].forEach((a,i)=>slider('Place '+a,()=>LAB[k].p[i],v=>LAB[k].p[i]=v,-6,6,.1)); }
  sec('Settings to copy back'); const out=el('textarea'); out.id='labout'; out.readOnly=true; out.rows=14; out.value=labReadout(); panel.append(out);
  const copy=el('button','','Copy settings'); copy.type='button'; copy.onclick=async()=>{ let ok=false; try{ await navigator.clipboard.writeText(out.value); ok=true; }catch{ out.select(); try{ ok=document.execCommand('copy'); }catch{} } copy.textContent=ok?'Copied':'Select and copy the text'; setTimeout(()=>{ copy.textContent='Copy settings'; },1800); }; panel.append(copy);
  sync.push(()=>{ out.value=labReadout(); });
  const cb=el('button','','Compare candidates'); cb.id='cmpbtn'; cb.type='button'; cb.style.cssText='position:absolute;z-index:7;top:8px;right:8px;padding:8px 12px;border-radius:10px;border:1px solid #3a4052;background:#1b1f2a;color:#e8ecf4;font:600 13px system-ui'; cb.onclick=()=>setCmp(!cmpOn); addEventListener('resize',()=>{ labDirty=true; });
  root.append(hit,panel,cb); stage.append(root); if(new URLSearchParams(location.search).get('cmp')) setTimeout(()=>setCmp(true),0); labBuild().then(()=>{ resize(); labDirty=true; }); }

let frameErrs=0;
let frameN=0;
const startLoop=()=>renderer.setAnimationLoop(t=>{ const f=()=>{ try{ loop(t); }catch(e){ if(frameErrs++<3) console.error('frame error',e); } }; (window.__lag&&frameN++<6)?window.__lag.span('frame '+frameN,f):f(); });   // the first few frames are named in lag reports: new materials compile on first use   // an exception in one frame used to end the loop for good (three.js stops scheduling frames), which looks like a hang
addEventListener('visibilitychange',()=>{ if(!document.hidden){ clock.getDelta(); if(sfx.ctx&&sfx.ctx.state!=='running') sfx.ctx.resume().catch(()=>{}); resize(); } });   // coming back to the tab: drop the long gap and wake audio

/* ---------- lag monitor hooks: name the heavy operations so a pause report says what was running ---------- */
if(window.__lag){ const L=window.__lag;
  buildDice=L.wrap('buildDice',buildDice); { const bd0=buildDice; buildDice=(...a)=>{ const r=bd0(...a); try{ exportRefresh(); }catch{} return r; }; }  /* PD-236 */ randomize=L.wrap('randomize',randomize); restore=L.wrap('restore',restore); loadDesign=L.wrap('loadDesign',loadDesign); importBag=L.wrap('importBag',importBag);
  renderDesignPicture=L.wrap('renderDesignPicture',renderDesignPicture); updateThumbs=L.wrap('updateThumbs',updateThumbs); startRoll=L.wrap('startRoll',startRoll); audioInit=L.wrap('audioInit',audioInit); wrapAudioInit(audioInit);
  L.ctx=()=>({shape:state.shape,sub:state.substrate,notation:state.notation,dice:dice.length,bagDesigns:bag?bag.designs.length:0,rolling,thumbBusy,thumbs:Object.keys(thumbs).length,mem:{...renderer.info.memory},programs:(renderer.info.programs||[]).length,calls:renderer.info.render.calls,tris:renderer.info.render.triangles}); }
/* ---------- go ---------- */
await __bs('Loading fonts',.55);
await ensureFont(state.font);
if(state.inclusion!=='none'&&!MODELS[state.inclusion]) state.inclusion='none';
{ const q=new URLSearchParams(location.search); if(q.get('notation')&&!parseNotation(q.get('notation')).error) state.notation=q.get('notation'); if(q.get('orbit')){ const [a,b]=q.get('orbit').split(',').map(Number); orbit.az=a||0; orbit.el=b||0; } if(SHAPES[canonShape(q.get('shape')||'')]) state.shape=canonShape(q.get('shape')); if(q.get('radius')) state.radius=+q.get('radius'); if(q.get('clarity')) state.clarity=+q.get('clarity'); if(MODELS[q.get('incl')]) state.inclusion=q.get('incl'); if(STONES[q.get("stone")]) state.stone=q.get("stone"); if(q.get("polish")) state.polish=+q.get("polish"); if(q.get('panel')) state.panel=+q.get('panel'); if(q.get('patina')) state.patina=+q.get('patina'); if(q.get('raised')) state.numRaised=true; if(q.get('nopaint')) state.numPaint=false; if(['scroll','beads','deco'].includes(q.get('fili'))) state.filigree=q.get('fili'); if(q.get('d4style')) state.d4Style=q.get('d4style')==='center'?'center':'tips'; if(q.get('d6style')) state.d6Style=q.get('d6style')==='pips'?'pips':'numbers';
  if(SUBSTRATES[q.get('sub')]){ setSubstrate(q.get('sub')); repaint(); } if(q.get('fresh')){ if(SUBSTRATES[q.get('sub')]) state.randsub=false; randomize(true); } }
if(!localStorage.getItem(STORE)&&!new URLSearchParams(location.search).get('sub')) randomize(true);
await __bs('Building the dice',.68);
buildDice();
await __bs('Opening your bag',.80);
initBag(); renderBag(); scheduleThumb();
history=[snapshot()]; hIdx=0; syncHistoryUI();
if(new URLSearchParams(location.search).get('test')==='atlas'){ for(const f of Object.keys(FONTS)){ await ensureFont(f); const labs=[0,1,6,8,9,10,20,90], at=makeAtlas(labs.length,labs,f,3,false), c=at.mask.image, g=c.getContext('2d'), out=[];
    labs.forEach((l,i)=>{ const cx=(i%at.cols)*at.cell, cy=Math.floor(i/at.cols)*at.cell, d=g.getImageData(cx,cy,at.cell,at.cell).data; let x0=1e9,x1=-1,y0=1e9,y1=-1;
      for(let y=0;y<at.cell;y++)for(let x=0;x<at.cell;x++) if(d[(y*at.cell+x)*4]>128){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
      out.push(`${l}:(${((x0+x1)/2-128).toFixed(1)},${((y0+y1)/2-128).toFixed(1)})`); });
    console.log('ATLAS',f,out.join(' ')); } }
if(new URLSearchParams(location.search).get('test')==='models'){ rig.clear(); dice.forEach(d=>d.mesh.visible=false); const ks=Object.keys(MODELS); ks.forEach((k,i)=>{ const t=getTemplate(k).clone(true); const g=new THREE.Group(); g.add(t); g.scale.setScalar(1.15); g.position.set((i%4-1.5)*2.8,(1-Math.floor(i/4))*2.8,0); g.rotation.y=.5; rig.add(g); }); baseZ=14; state.zoom=1; }
Object.keys(FONTS).forEach(k=>ensureFont(k));   // warm every font so a randomize never waits on a font download
await __bs('Compiling shaders (slow on some GPUs)',.88);
try{ await (window.__lag?window.__lag.span('compileAsync',()=>renderer.compileAsync(scene,camera)):renderer.compileAsync(scene,camera)); }catch(e){ console.warn('shader precompile',e); }   // parallel shader compile (KHR_parallel_shader_compile): does not block the page
{ const f=()=>{ try{ loop(performance.now()); }catch(e){ console.error('first frame',e); } }; window.__lag?window.__lag.span('first frame (shader compile)',f):f(); }   // the big one-off freeze: pay it here, behind the progress screen
{ const h=+new URLSearchParams(location.search).get('boothold'); if(h>0) await __bs('Holding the loading screen (?boothold='+h+')',.95), await new Promise(r=>setTimeout(r,h*1000)); }   // dev: keep the loading screen up to look at it
await __bs('Almost there',.97);
startLoop();   // frames start only now, so the first (shader-compiling) frame never hides inside an earlier boot stage
window.__ready=true; window.__bootDone&&window.__bootDone();
if(new URLSearchParams(location.search).get('lab')==='thumbs'||window.__PD_LAB) startLab();
/* Test API for the Playwright suite (tests/, docs/design/testing.md). Getters expose live module state. */
const simSteps=n=>{ for(let i=0;i<n&&!settled;i++){ tuneSolver(); world.step(1/60); rollT+=1/60; tickRestore(1/60); if(!settled) assistSettle(1/60); if(rollT>3.5) bodies.forEach(b=>{ if(!b.free&&!b.unstFree&&!dreidelStanding(b)){b.angularDamping=.5; b.linearDamping=.25;} }); if(rollT>.6&&restCheck(1/60)) finishRoll(); } };

/* ---------- games (PD-142.4/.5): panel, setup, scorecard; the engine is 'pd-games' ---------- */
const GPstage=$('gamepanel'), SP=$('scorepane'), PT=$('paneltabs'), GKEY='prettydice.games';
let GP=SP, paneAuto=false, paneKey='', paneSeen='', paneRaf=0;   // GP is where the full panel is drawn: the stage on desktop and landscape, the scorecard pane in the settings slot on phones
const phoneMq=matchMedia('(max-width:760px)'), phoneUI=()=>phoneMq.matches;
const roomTab={design:'look',play:'table'}, roomNow=()=>document.body.classList.contains('design')?'design':'play';   // PD-142.38 slice 5: the last tab per room is remembered
const PANES=['look','table','sheet','games','log'];   // PD-142.38.41/.43: Design has no tabs (always Look; the strip holds Undo/Redo); Bag and Sets are the Bag view's tabs
function setPane(name){ const room=roomNow();
  if(name==='settings'||(name==='games'&&!game&&!SP.childNodes.length)){ name=roomTab[room]; if(name==='games'&&!game&&!lobbyHold()) name='table'; }   // PD-205: the Story Dice lobby (preview on) keeps Games when a roll re-syncs the panes
  if(name==='games'&&room==='design') name='look';
  if(!PANES.includes(name)) return; roomTab[room]=name;
  const g=name==='games', lg=name==='log', sp=name==='sheet';
  $('settingspane').hidden=g||lg||sp; SP.hidden=!g; $('logpanel').hidden=!lg; dockSheet(sp);
  if(lg) renderLog();
  if(!(g||lg)) $('settingspane').dataset.tab=name;
  PT.querySelectorAll('button[data-pane]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.pane===name))); syncStrip(); paneKey=room+':'+name; if(!paneRaf) paneRaf=requestAnimationFrame(()=>{ paneRaf=0; if(paneKey!==paneSeen){ paneSeen=paneKey; $('gamestab').closest('aside').scrollTop=0; } }); }   /* PD-142.38.55: syncMode re-applies the pane on every shape tap and mode sync (and a Play rebuild passes through the Design room for a moment), so only a room or tab that has really changed by the next frame goes back to the top */
/* sheet-pane stage 1: ONE #charlist node lives in the bag (writing) or in the side pane (playing); the pane is for the Sheet, Items use and the Character log */
function dockSheet(on){ const sp=$('sheetpane'), cl=$('charlist'), none=$('sheetnone'), lkp=$('lookup'); sp.hidden=!on; lkp.hidden=true;
  $('densebtn').hidden=!!(on&&lookup&&$('bagsheet').hidden);
  if(on&&lookup&&$('bagsheet').hidden){ none.hidden=true; if(sp.contains(cl)) cl.hidden=true; lkp.hidden=false; drawLookup(); return; }   /* stage 4: a look-up takes the tab while it is on */
  if(sp.contains(cl)&&on) cl.hidden=false;
  if(!on){ if(sp.contains(cl)){ $('bagsheet').append(cl); cl.hidden=sheetTab!=='characters'; } return; }
  if(!$('bagsheet').hidden) return;   /* the bag is open: the node stays there until it closes */
  const id=bag&&bag.active&&bag.active.character, c=id&&chars.ops.find(id); none.hidden=!!c; cl.hidden=!c; if(!c) return;
  if(!sp.contains(cl)) sp.insertBefore(cl,$('densebtn')); if(chars.view.id!==c.id||chars.view.mode!=='sheet'||!['sheet','spells','items','log'].includes(chars.view.sub||'sheet')) chars.go('sheet',c.id); else chars.render(); }
/* sheet-pane stage 4: DM look-ups in the Sheet tab (src/lookup.js). A look-up never changes who the dock rolls for. */
let lookup=null, lookHist=[];
function openLookup(spec){ if(roomNow()!=='play') $('roll').click(); if(!$('bagsheet').hidden) closeSheet(); lookup=spec; if(spec.name!=null) lookHist=[spec.name,...lookHist.filter(n=>n!==spec.name)].slice(0,6); sheetH='panel'; syncStrip(); if(roomTab.play==='sheet') dockSheet(true); else setPane('sheet'); }
function closeLookup(){ lookup=null; dockSheet(roomTab.play==='sheet'); syncStrip(); }
/* a PC's weapon attacks for the look-up: attack row (+bonus) and its damage row (notation from the row label), both rolled through the sheet */
const pcActionsOf=c=>{ const rows=sheetRolls(c,packRef()); return rows.filter(r=>r.kind==='ATTACK'||r.key.startsWith('sdc:')).map(r=>{ const save=r.key.startsWith('sdc:'), dk=r.key.replace(/^(s?)atk:|^sdc:/,(m,g)=>save?'sdmg:':g+'dmg:'), d=rows.find(x=>x.key===dk), m=d&&/\(([^)]*)\)\s*$/.exec(d.label); return {label:r.label.replace(/ save DC \d+ \(\w+\)$/i,'').replace(/ attack \(\w+\)$/i,' attack').replace(/ attack$/i,''),hitKey:r.key,bonus:r.bonus,...(save?{dc:r.dc}:{}),dmgKey:d?d.key:null,dmg:m?m[1]:'damage'}; }); };   /* weapon and spell attacks, and save-DC spells (S5: prepared spells only, the sheet rows decide) */
function drawLookup(){ if(!lookup||!bag) return; const root=$('lookup'), rows=(bag.init&&bag.init.rows)||[], L=chars.ops.list().filter(c=>!c.temporary);
  const playAs=id=>{ lookup=null; selectChar(id); chars.go('sheet',id); dockSheet(true); syncStrip(); };
  const back=()=>{ lookup=null; setPane('log'); };
  const chooser=cur=>chooserSelect(el,{chars:L,creatures:rows.map(r=>r.name),current:cur,onChar:playAs,onCreature:n=>openLookup({name:n})});
  if(lookup.find!==undefined){ renderLookup(root,el,{find:lookup.find,names:[...rows.map(r=>({name:r.name,kind:'k',go:()=>openLookup({name:r.name})})),...L.map(c=>({name:c.name,kind:'c',go:()=>playAs(c.id)}))],chooser:chooser(null),onBack:back}); return; }
  const row=rows.find(r=>r.name===lookup.name)||null, c=row&&rowChar(row), mon=row&&row.pk&&findMonster(allPacks(),row.pk.p,row.pk.n), cv=row&&coverOf(row);
  renderLookup(root,el,{row,init:bag.init,hp:row&&rowHpOf(row),ac:row&&rowAcOf(row),conds:row&&rowCondsOf(row),cover:cv?cv.name.toLowerCase():null,mon,attacks:mon?attackRolls(mon):[],pcActions:c&&!mon?pcActionsOf(c):[],onSheetRoll:key=>{ if(c) sheetRoll(c.id,key,'quick'); },charName:c&&c.name,hist:lookHist.filter(n=>n!==lookup.name&&rows.some(r=>r.name===n)),chooser:chooser(lookup.name),onBack:back,onCreature:n=>openLookup({name:n}),onPlayAs:()=>playAs(c.id),
    onStep:dir=>{ const i=rows.findIndex(r=>r.name===lookup.name), n=rows.length; if(n) openLookup({name:rows[((i<0?0:i)+dir+n)%n].name}); },
    onNextTurn:()=>{ initOps.next(); const I=bag.init, w=I&&(I.rows[I.turn]||I.rows[0]); if(w) openLookup({name:w.name}); else drawLookup(); },
    onRoll:(label,n)=>{ const pr=parseNotation(n); if(pr.error) return; setOps.quickOf({name:`${row.name}: ${label}`,terms:pr.terms,mod:pr.mod}); }}); }
const DENSE_KEY='prettydice.sheetdense'; function setDense(on,keep){ document.body.classList.toggle('dense',on); $('densebtn').textContent='Compact sheet: '+(on?'on':'off'); if(!keep) try{ localStorage.setItem(DENSE_KEY,on?'1':'0'); }catch{} }
{ let d=true; try{ d=localStorage.getItem(DENSE_KEY)!=='0'; }catch{} setDense(d,true); } $('densebtn').onclick=()=>setDense(!document.body.classList.contains('dense'));   /* the dense profile (phone only, CSS): more of the sheet in the 46% panel */
function undockSheet(){ sheetTab='characters'; document.body.classList.remove('sstrip'); $('sheetstrip').hidden=true; const sp=$('sheetpane'), cl=$('charlist'); if(sp.contains(cl)) $('bagsheet').append(cl); openSheet(); }
$('sheetnonebag').onclick=()=>{ sheetTab='characters'; openSheet(); };

/* sheet-pane stage 2 (phone): the Sheet tab has two heights, Strip (name, HP, AC, three roll chips, ^) and Panel (today's 46%); Hidden is Full view. Directional handles: v = down, ^ = up. */
let sheetH='strip', stripScroll=0; const phoneMQ=matchMedia('(max-width:760px)');
function sheetChar(){ const id=bag&&bag.active&&bag.active.character; return id&&chars.ops.find(id)||null; }
function stripWanted(){ return !lookup&&phoneMQ.matches&&sheetH==='strip'&&roomNow()==='play'&&roomTab.play==='sheet'&&!document.body.classList.contains('full')&&$('bagsheet').hidden&&!!sheetChar(); }
function syncStrip(){ const on=stripWanted(), was=document.body.classList.contains('sstrip'); document.body.classList.toggle('sstrip',on); $('sheetstrip').hidden=!on; if(on) drawSheetStrip(); if(on!==was){ try{ refit(); requestAnimationFrame(refit); }catch{} } requestAnimationFrame(()=>placeUndo()); }
function setSheetH(h){ if(h==='panel'&&sheetH==='strip'){} sheetH=h; syncStrip(); if(h==='panel'){ dockSheet(roomTab.play==='sheet'); const a=document.querySelector('aside'); if(a) a.scrollTop=stripScroll; } }
function drawSheetStrip(){ if($('ssmenu')) return; const c=sheetChar(), box=$('sheetstrip'); if(!c){ box.replaceChildren(); return; }
  const r1=el('div','ss-top'), sel=document.createElement('select'); sel.id='ssname'; sel.setAttribute('aria-label','Character');
  for(const x of chars.ops.list().filter(x=>!x.temporary||x.id===c.id)){ const o=document.createElement('option'); o.value=x.id; o.textContent=x.name+(x.class?` · ${x.class} ${levelOf(x)}`:` · L${levelOf(x)}`); if(x.id===c.id) o.selected=true; sel.append(o); } { const o=document.createElement('option'); o.value='__bag'; o.textContent='Open the bag…'; sel.append(o); }
  sel.onchange=()=>{ if(sel.value==='__bag'){ undockSheet(); return; } selectChar(sel.value); chars.go('sheet',sel.value); syncStrip(); };
  const mk=(txt,id,fn,cls)=>{ const b=el('button','ss-pill'+(cls?' '+cls:''),txt); b.type='button'; if(id) b.id=id; b.onclick=fn; return b; };
  r1.append(sel); if(c.hp) r1.append(mk(`HP ${c.hp.cur??c.hp.max}/${c.hp.max}`,'sshp',()=>{ chars.view.panel='hp'; chars.view.id=c.id; stripScroll=0; setSheetH('panel'); },'hp'));
  { const ar=acOf(c,packRef()), acv=typeof c.ac==='number'?c.ac:(ar?ar.ac:null); if(acv!=null) r1.append(el('span','ss-pill ss-ac','AC '+acv)); } const nc=(c.conditions||[]).length; if(nc){ const k=el('span','ss-pill ss-cond',nc+(nc>1?' conditions':' condition')); k.title=(c.conditions||[]).join(', '); r1.append(k); }
  const up=el('button','ss-up'); up.id='ssup'; up.type='button'; up.setAttribute('aria-label','Show the sheet panel'); up.title='Show the sheet panel'; up.innerHTML='<svg viewBox="0 0 24 24"><path d="M5 15l7-7 7 7"/></svg>'; up.onclick=()=>setSheetH('panel'); r1.append(up);
  const mode=drawSheetStrip.mode||(drawSheetStrip.mode={quick:false});
  const r2=buildStripChips(c,{el,ref:packRef(),mode,toast,closed:()=>drawSheetStrip(),
    adjust:(cc,k)=>{ const n={ ...((chars.ops.find(cc.id)||cc).active||{}) }, was=!!n[k]; delete n.adv; delete n.dis; if(!was) n[k]=true; chars.ops.edit(cc.id,{active:n}); },
    run:(cc,r,quick)=>{
      if(r.item){ const snap=bagSnap(), u=chars.ops.useItem(cc.id,r.item); if(u.ok){ toast(`Used ${r.label.replace(/\s*\(\d+\)$/,'')}`); offerCommit(`Used ${r.label.replace(/\s*\(\d+\)$/,'')}.`,snap); } else toast(u.errors.join('; ')); drawSheetStrip(); return; }
      sheetRoll(cc.id,r.key,quick||r.noRoll?'quick':'mat'); drawSheetStrip(); }});
  box.replaceChildren(r1,r2); }
phoneMQ.addEventListener&&phoneMQ.addEventListener('change',()=>{ syncStrip(); });
function applyRoomPane(){ try{ setPane('settings'); }catch{} }
function resetUiState(){ rollSetId=null; if(!game&&lobbyHold()){ bag.hold=null; if(bag.active.draft==='game') bag.active.draft=false; storyDeal=null; }   /* a Story preview or the set whose dice were on the mat must not outlive a test: its stale look snapshot got restored, or its roll was logged under that set, in the next test */
  roomTab.design='look'; roomTab.play='table'; editSet=null; sheetTab='designs'; try{ localStorage.removeItem(SHEETTAB_KEY); }catch{} applyRoomPane(); }   /* test hook (shared.reset), no use in the app: the remembered tab per room back to Look / Table, and no half-open Bag set editor */
PT.querySelectorAll('button[data-pane]').forEach(b=>b.onclick=()=>{ const n=b.dataset.pane;
  if(n==='games'&&!game){ document.dispatchEvent(new CustomEvent('pd-open-games')); return; } setPane(n); syncGameLook(); });   // PD-191: opening Games always redraws it (the story dice come back with the setup); any other tab releases them   // slice 6: the Games tab replaces the round Games button
$('settingspane').parentNode.append($('logpanel')); document.body.append($('bagsheet'));   // the roll log lives in the panel; the Bag view is an overlay on the page (it also works in Full view)
applyRoomPane();
function peekHandle(el){ if(!el) return; el.classList.add('peekh'); el.title='Hold to look from above'; el.setAttribute('aria-label','Hold to look from above');
  for(const ev of ['pointerup','pointercancel','lostpointercapture']) el.addEventListener(ev,()=>holdTop(false));
  let t0=0; el.addEventListener('pointerup',()=>{ if(t0&&Date.now()-t0<350) toast('Hold to look from above'); t0=0; });   // PD-192: a tap does nothing, so say what the eye is for (mouse and touch)
  el.addEventListener('pointerdown',e=>{ if(e.target.closest('button')) return; t0=Date.now(); try{el.setPointerCapture(e.pointerId);}catch{} holdTop(true); }); el.addEventListener('contextmenu',e=>e.preventDefault()); }
const stripHome=$('modesw').parentNode, stripNext=$('modesw').nextSibling, histHome=$('histrow').parentNode, histNext=$('histrow').nextSibling;
var stripReady=false;
function placeSwitch(){ if(!stripReady) return; const ph=phoneUI(), tp=$('topstrip'); if($('histrow').parentNode!==histHome) histHome.insertBefore($('histrow'),histNext); }
peekHandle($('stripmid')); stripReady=true; placeSwitch(); phoneMq.addEventListener('change',placeSwitch); addEventListener('resize',placeSwitch);   // resize too: a viewport change must always re-place the strip contents
addEventListener('blur',()=>holdTop(false));
const rollSum=st=>['craps','shutbox','bunco','shipcaptain'].includes(game&&game.id)&&st.dice?st.dice.reduce((a,b)=>a+b,0):null;   // games that use the roll sum keep it in their status text now the big total is hidden
function closeGamesUI(){ sset=null; lobbyOff(); document.body.classList.toggle('game',!!game); GPstage.hidden=true; GPstage.classList.remove('strip'); GPstage.textContent=''; SP.textContent=''; $('gamestab').textContent='Games'; setPane('settings'); document.body.classList.remove('gstrip'); GP=SP; renderDock(); }
let gcollapsed=false;   // the Scorecard button folds the table on the desktop side panel; on phones the scorecard has its own tab, so it is never folded
let gprefs={suggest:true,names:['Player 1','Player 2','Player 3','Player 4','Player 5','Player 6'],count:1,gameId:'yahtzee',opts:{},bots:[false,false,false,false,false,false]};
try{ Object.assign(gprefs,JSON.parse(localStorage.getItem(GKEY)||'{}')); }catch{}
if(gprefs.gameId==='none') gprefs.gameId='yahtzee';   // a 'No game' choice saved by an earlier build (removed) falls back to the default game
const gsave=()=>{ try{ localStorage.setItem(GKEY,JSON.stringify(gprefs)); }catch{} };
const gel=(tag,props={},...kids)=>{ const e=document.createElement(tag); Object.assign(e,props); for(const k of kids) e.append(k); return e; };
function gameSync(){ const st=GAMES.status(game.state); held=new Set(st.held.map((h,i)=>h?i:-1).filter(i=>i>=0)); syncHoldRings(); }
const TURN_GAMES=['farkle','pig','shutbox','shipcaptain','bunco'];   // dice-and-bank games: no scorecard, a running turn total
const KEPT_GAMES=['yahtzee','farkle','pig','craps','liarsdice','story','dreidel'];   // PD-142.41: the games offered in 4.0 (ids kept from before the Yacht / Ten Thousand renames so saved games load); Shut the Box, Ship Captain and Crew and Bunco are parked
// PD-162: Craps is hidden from the UI unless ?multipoop is in the URL (remembered for the browser session). All Craps code stays in place; this is a casual gate, not security.
const SECRET_GAMES=['craps'];
const secretOn=(()=>{ let on=new URLSearchParams(location.search).has('multipoop'); try{ if(on) sessionStorage.setItem('pd.multipoop','1'); else on=sessionStorage.getItem('pd.multipoop')==='1'; }catch{} return on; })();
setStorySecret(secretOn);   // the secret gate also lifts the story generator's soft-verb rule
const keptGames=()=>GAMES.listGames().filter(g=>KEPT_GAMES.includes(g.id)&&(secretOn||!SECRET_GAMES.includes(g.id))).sort((a,b)=>KEPT_GAMES.indexOf(a.id)-KEPT_GAMES.indexOf(b.id));
let gsel=new Set(), gtiles=new Set();   // Farkle: dice the player has picked to set aside (shown with the hold ring until set aside)
function gameHold(i){ if(botLock()) return false; const st=GAMES.status(game.state); if(game.id!=='yahtzee'&&game.id!=='farkle') return false;   // only these two take taps on the dice
  if(game.id==='farkle'){ if(!st.canScore||!settled){ gameMsg=st.canRoll?'Roll first':'Wait for the dice to stop'; renderGame(); return false; }
    if(st.held[i]){ gameMsg='That die is already set aside'; renderGame(); return false; }
    if(gsel.has(i)) gsel.delete(i); else gsel.add(i); gameMsg=''; held=new Set([...st.held.map((h,k)=>h?k:-1).filter(k=>k>=0),...gsel]); renderGame(); return true; }
  if(!st.canHold){ gameMsg='Roll first, then tap dice to keep them'; renderGame(); return false; }
  const r=GAMES.act(game.state,{type:'hold',slot:i}); if(!r.ok){ gameMsg=r.error; renderGame(); return false; } game.state=r.state; gameMsg=''; const sh=GAMES.status(game.state).held; held=new Set(sh.map((h,k)=>h?k:-1).filter(k=>k>=0)); renderGame(); return true; }
function gameBeforeRoll(){ whoopEnd(); gpv=null; const st=GAMES.status(game.state); if(!st.canRoll||st.phase==='over'){ if(game.id==='story') gameMsg=st.phase==='rate'?'Rate the story first':st.phase==='arrange'?'Put the dice in story order first':''; else if(st.canScore) gameMsg=TURN_GAMES.includes(game.id)?'Set aside scoring dice first':'Pick a box on the scorecard'; renderGame(); return false; }
  gsel.clear(); if(game.id==='story'){ storyTray.hide(); for(const d of dice) d.mesh.visible=true; storySalt=0; } if(game.info.hidden) liveDiceOnly();
  if(game.id==='craps'){ for(let k=0;k<12;k++){ const a=GAMES.botMove(game.state,{seed:++botN}); if(!a||a.type!=='bet') break; const b=GAMES.act(game.state,a); if(!b.ok) break; game.state=b.state; } }   // bots place their bets before the dice go
  if(game.id==='craps'){ const rs=GAMES.act(game.state,{type:'rollStart'}); if(rs.ok) game.state=rs.state; }   // the engine locks betting from the throw until the roll is reported
  { const live=new Set(GAMES.rollSpec(game.state).slots); held=new Set(st.held.map((h,i)=>h?i:-1).filter(i=>i>=0)); for(let i=0;i<dice.length;i++) if(!live.has(i)) held.add(i); }   // dice the engine is not rolling (set aside, locked, or the unused second die) stay put
  gameAwaiting=true; gameMsg=''; renderGame(); return true; }
function gameOnSettled(parts){ if(!gameAwaiting||!game) return;
  if(!leanDice.some(Boolean)) reconcileParts(parts,'before game score');
  if(leanDice.some(Boolean)){ if(botLock()) setTimeout(rerollLeans,0); return; }   // PD-157: a bot never taps the 'Fix leaning dice' chip, so it re-rolls the leaning dice itself and the turn goes on
  const spec=GAMES.rollSpec(game.state); if(!spec.slots.length||spec.slots.some(i=>!parts[i])){ gameAwaiting=false; return; }
  cbet.ready=false; const prevPoint=game.state.point; const r=GAMES.act(game.state,{type:'roll',values:spec.slots.map(i=>parts[i].label)}); gameAwaiting=false;
  if(!r.ok){ gameMsg=r.error; renderGame(); return; } game.state=r.state; if(spec.private){ gameMsg=''; setTimeout(()=>{ if(game&&game.info.hidden&&!gameAwaiting) hideDice(true); },700); }   // the throw stays in view a moment, then the set goes back to the showcase
  if(game.id==='craps'){ const ev=r.events, tot=ev.find(e=>e.type==='rolled')?.total, pay=ev.filter(e=>e.type==='payout'&&e.amount);
    gameCallout=crapsCallout(ev,prevPoint);
    gameMsg='Rolled '+tot+(ev.some(e=>e.type==='sevenOut')?' · seven out':'')+(ev.some(e=>e.type==='pointMade')?' · point made':'')+pay.map(e=>' · '+game.state.players[e.player]+' '+(e.amount>0?'+':'')+e.amount).join(''); }
  if(game.id==='dreidel') gameMsg=dreidelLine(r.events,game.state);
  if(TURN_GAMES.includes(game.id)){ const bust=r.events.find(e=>e.type==='bust'); const pts=r.events.find(e=>e.type==='turnScore'||e.type==='scored'); if(bust) gflash='bust'; gameMsg=bust?'Bust! Turn total lost':(pts?(game.id==='bunco'&&pts.kind==='bunco'?'BUNCO! ':'')+'+'+pts.points:''); gameSync(); gtiles.clear(); }
  renderGame(); }
var gameCallout=null;   // PD-142.33.2: the roll's effect (Craps!, Seven out, Point is 6...) in the big result area while a game runs
function crapsCallout(ev,prevPoint){
  const t=ev.find(e=>e.type==='rolled')?.total, np=ev.find(e=>e.type==='point'), out=[];
  if(ev.some(e=>e.type==='sevenOut')) out.push('Seven out'); else if(ev.some(e=>e.type==='pointMade')) out.push('Point made'); else if(np) out.push('Point is '+np.number);
  else if(prevPoint==null&&(t===7||t===11)) out.push('Natural'); else if(prevPoint==null&&[2,3,12].includes(t)) out.push('Craps!');
  if(ev.some(e=>e.type==='payout'&&e.kind==='field'&&e.result==='win')) out.push('Field wins');
  return out.length?(t!=null?t+' · ':'')+out.join(' · '):(t!=null?String(t):null); }
function showCallout(){ const R=$('result'); R.querySelectorAll('.callout').forEach(n=>n.remove()); if(!game||game.setup||!gameCallout) return; const d=document.createElement('div'); d.className='callout'; d.textContent=gameCallout; R.append(d); R.classList.add('on'); }
function gameSetAside(slots){ if(botLock()) return; faceCheck('before set aside'); const r=GAMES.act(game.state,{type:'score',dice:[...slots]}); if(!r.ok){ gameMsg=r.error; renderGame(); return; }
  game.state=r.state; gsel.clear(); const hot=r.events.some(e=>e.type==='hotDice'); if(hot) gflash='hot'; gameMsg=hot?'Hot dice! Roll all six again':''; gameSync(); renderGame(); }
function gameBank(){ if(botLock()) return; faceCheck('before bank'); const r=GAMES.act(game.state,{type:'bank'}); if(!r.ok){ gameMsg=r.error; renderGame(); return; }
  game.state=r.state; gsel.clear(); const b=r.events.find(e=>e.type==='banked'); gflash='bank'; gameMsg=b?'Banked '+(b.points??b.amount??''):'Banked'; clearHolds(); gameSync(); renderGame(); }
/* PD-156: scoring is deliberate (double tap / long press; a single tap previews) and a score can be taken back for 3 s ('Whoopsie'); PD-165: a mouse click scores at once on desktop, deliberate entry is for touch/pen. prev is the engine state before the score; it is what a reload would see while the window is open (a pending score is never saved). Bots never get a window, and a bot's turn waits for it to close. */
const WHOOP_MS=3000; let gpv=null, whoop=null, lpAt=0, lastPtr='mouse'; addEventListener('pointerdown',e=>{ lpAt=0; lastPtr=e.pointerType||'mouse'; },true);
const isTouchy=e=>{ if(e&&e.type==='click'&&e.detail===0&&!e.pointerType) return false; return lastPtr==='touch'||lastPtr==='pen'; };   // PD-179: the pointer is the one of the last pointerdown (a click's own pointerType is 'mouse' on some touch browsers, and emulated mouse events after a touch carry no pointerdown); a click with detail 0 is the keyboard
const scoreModeOf=()=>gprefs.scoreMode||'long';   // PD-179: unset pref = long press (only touch/pen ever reads it; a stored explicit choice wins)   // PD-165: by the pointer of the event, not the screen width
const whoopLabel=()=>'Whoopsie! Undo ('+(Math.max(0,whoop.until-Date.now())/1000).toFixed(1)+'s)';
function whoopTick(){ if(!whoop) return; document.querySelectorAll('[data-whoop]').forEach(b=>{ b.textContent=whoopLabel(); }); }
function whoopEnd(){ if(!whoop) return; clearTimeout(whoop.t); clearInterval(whoop.iv); whoop=null; if(game&&!game.setup){ renderGame(); } }
function whoopClear(){ if(!whoop) return; clearTimeout(whoop.t); clearInterval(whoop.iv); whoop=null; }
function whoopBtn(){ const b=gel('button',{type:'button',className:'whoop',textContent:whoopLabel(),onclick:gameWhoops}); b.dataset.whoop='1'; return b; }
function gameWhoops(){ if(!whoop||!game) return; const w=whoop; whoopClear(); game.state=w.prev; gpv=null; gameMsg='Score taken back'; gameSync(); renderGame(); }
function gameScore(cat){ if(botLock()) return; faceCheck('before score entry'); whoopEnd(); const prev=JSON.parse(JSON.stringify(game.state)), r=GAMES.act(game.state,{type:'score',category:cat}); if(!r.ok){ gameMsg=r.error; renderGame(); return; }
  game.state=r.state; gpv=null; const sc=r.events.find(e=>e.type==='scored'), bn=r.events.filter(e=>e.type==='bonus').map(e=>e.name+' +'+e.points);
  gameMsg=(sc?'Scored '+sc.points:'')+(bn.length?' · '+bn.join(', '):''); clearHolds();
  if(game.id==='yahtzee'&&!GAMES.status(prev).botTurn){ whoop={prev,until:Date.now()+WHOOP_MS,t:setTimeout(whoopEnd,WHOOP_MS),iv:setInterval(whoopTick,100)}; }
  gameSync(); renderGame(); }
/* a tap on a scorecard box: the mode is a preference (double tap by default); a short tap always only previews unless the mode is 'single' */
function scoreTap(cat,label,pts,ev){ if(lpAt){ lpAt=0; return; }   // the click that ends a long press is not a tap
  if(!isTouchy(ev)){ gameScore(cat); return; }   // PD-165: mouse (and keyboard) click scores; Whoopsie is the safety net
  const mode=scoreModeOf();
  if(mode==='single'){ gameScore(cat); return; }
  if(mode==='double'&&gpv&&gpv.cat===cat&&Date.now()-gpv.t<700){ gameScore(cat); return; }
  gpv={cat,t:Date.now(),pts,label,mode}; renderGame(); }   // the hint goes in the dock (no layout shift between the two taps)
function scorePress(td,cat){ const mode=scoreModeOf(); if(mode!=='long') return; let t=0; const off=()=>{ clearTimeout(t); };
  td.addEventListener('pointerdown',e=>{ off(); if(!isTouchy(e)) return; t=setTimeout(()=>{ lpAt=Date.now(); gameScore(cat); },450); }); for(const ev of ['pointerup','pointerleave','pointercancel']) td.addEventListener(ev,off); td.addEventListener('contextmenu',e=>e.preventDefault()); }
const GSAVE=GKEY+'.game';   // a game in progress survives a reload: the engine state is plain JSON (hidden dice included; same device, not a security boundary)
const gsaved=()=>{ try{ const j=JSON.parse(localStorage.getItem(GSAVE)||'null'); return j&&j.id&&j.state&&keptGames().some(g=>g.id===j.id)?j:null; }catch{ return null; } };
function gsaveGame(){ try{ if(game&&!game.setup&&(whoop||GAMES.status(game.state).phase!=='over')) localStorage.setItem(GSAVE,JSON.stringify({id:game.id,state:whoop?whoop.prev:game.state,look:!!game.look})); else if(game&&!game.setup&&!whoop) localStorage.removeItem(GSAVE); }catch{} }
async function startGame(id,players,options,botSeats=[],resume=null,look=null){
  const info=GAMES.listGames().find(g=>g.id===id), GL=GAME_LOOKS[id];
  if(resume&&look!==null&&GL&&GL.pref){ gprefs.opts[id+'.'+GL.pref]=!!look; gsave(); }   // PD-188: Resume keeps the game's own look choice (an older save has none: off)
  if(bag.hold&&bag.hold.game===id&&bag.hold.draft&&!gameLookOn(id)) dropGameDraft(bag.hold);
  if(bag.hold){ const h=bag.hold, wake=h.paused&&resume&&h.wake&&h.draft; if(h.game!==id||(h.paused&&!resume)){ dropGameDraft(h); h.draftOff=false; } h.phase='game'; h.game=id; if(wake){ syncLive(); h.dname=$('dname').value; h.snap=snapshot(); goLive(h); loadLookNow(h.draft.design,h.draft.name); } delete h.paused; delete h.wake; } else bag.hold=newHold(id,'game');   // PD-190: Resume after a reload brings the draft back live with its edits; a fresh start gets a fresh one   // PD-206: the lobby's hold carries on into the game (mine kept); no lobby, a new one
  whoopClear(); gpv=null; gcollapsed=false; game={id,info,state:resume||GAMES.newGame(id,{players,options,bots:botSeats}),setup:false,ack:null,look:!!GL&&gameLookOn(id)}; storyDeal=id==='story'?makeStoryDeal(game.state.options):null; storyTray.hide(); storySalt=0; lbid=null; gameMsg=''; gameAwaiting=false; gsel.clear(); gtiles.clear(); cbet.chip=null; cbet.who=null; cbet.ready=false;
  state.shape='custom'; state.notation=(id==='story'?game.state.options.dice:info.dice.count)+'d'+(id==='story'?game.state.options.sides:info.dice.sides)+(id==='dreidel'?'~dreidel':''); enterGameDraft(id); buildDice(); startRoll(false,true); if(info.hidden) hideDice(true); if(resume) gameSync(); syncUI(); if(bag.hold.draft) lookHistoryReset(); paneAuto=true; renderGame(); }   // PD-190: the game's look is a draft in the hold (already there from the lobby); ending the game puts the player's design back
function endGame(){ if(!game) return; gendAsk=false; whoopClear(); gpv=null; storyDeal=null; storyTray.hide(); const wasPlay=!designRoom; try{ localStorage.removeItem(GSAVE); }catch{} clearTimeout(botTimer); for(const d of dice) d.mesh.visible=true; game=null; gameAwaiting=false; clearHolds(); releaseHold(); if(wasPlay&&designRoom) goPlay(); closeGamesUI(); }   // exitRoll with no game drops to Design; ending a game keeps the player in Play (PD-142.14.3.1.6)
// ---- hidden information (Liar's Dice, PD-142.37): the UI only ever draws from status(state, viewer) ----
const botLock=()=>!!game&&!game.setup&&GAMES.status(game.state).botTurn;   // a bot's turn: the human buttons that would act for it stay shut
const humanSeats=()=>game.state.players.map((_,i)=>i).filter(i=>!(game.state.bots||[]).includes(i));
function gviewer(){ if(!game||!game.info.hidden) return undefined; const hum=humanSeats(); if(hum.length===1) return hum[0];   // a lone human always sees their own cup
  const h=GAMES.status(game.state,null).handoff; if(h==null){ game.ack=null; return null; } return game.ack===h?h:null; }   // several humans: only after the device was handed over
function needPass(){ if(!game||!game.info.hidden||humanSeats().length<2) return false; const h=GAMES.status(game.state,null).handoff; return h!=null&&!(game.state.bots||[]).includes(h)&&game.ack!==h; }
function hideDice(on){ if(on){ for(const d of dice) d.mesh.visible=true; if(rolling) exitRoll(true); } }   // 'under the cup': leave the roll view for the showcase of the set (no values on the mat); unused dice come back with it
function showcaseCount(){   // PD-142.39.1: between rolls the showcase shows exactly the dice the current player has left, and says how many
  if(!game||!game.info.hidden||game.setup||rolling) return; const st=GAMES.status(game.state), c=st.cups&&st.cups[st.player]; if(!c||st.phase==='over') return;
  dice.forEach((d,i)=>{ d.mesh.visible=i<c.count; }); const nm=$('name'); if(nm) nm.textContent=c.name+': '+c.count+(c.count===1?' die':' dice')+' left'; }
function liveDiceOnly(){ const live=new Set(GAMES.rollSpec(game.state).slots); dice.forEach((d,i)=>{ d.mesh.visible=live.has(i); }); }   // while throwing, only the dice the engine rolls are drawn: no rings on spares
let botTimer=null, botN=0, lbid=null, gflash=null;   // gflash: 'bust' | 'hot' | 'bank' plays once on the next render (a short colour pulse on the status line)
const BOT_PARAM=new URLSearchParams(location.search).get('botms'), BOT_MS=+BOT_PARAM||900;
const botDelay=()=>game&&game.id==='dreidel'&&!BOT_PARAM?2000:BOT_MS;   // the dreidel bot waits 2 s after the previous spin has finished (settled and scored) before it spins
/* PD-159: a bot shooter places its bets, then waits for the humans' 'Ready' before the dice go, so everyone can bet or adjust first (the human shooter's Roll button is its own Ready). */
function crapsHold(){ if(!game||game.setup||game.id!=='craps'||cbet.ready||!humanSeats().length) return false; const st=GAMES.status(game.state); if(st.phase==='over'||!st.botTurn) return false; const a=GAMES.botMove(game.state,{seed:botN+1}); return !!a&&a.type==='roll'; }
function crapsReady(){ if(!game||game.id!=='craps') return; cbet.ready=true; gameMsg=''; renderGame(); }
function botPump(){ clearTimeout(botTimer); botTimer=null; if(!game||game.setup||gameAwaiting||whoop||(rolling&&!settled)) return;
  const st=GAMES.status(game.state); if(st.phase==='over'||!st.botTurn||crapsHold()) return; botTimer=setTimeout(botStep,botDelay()); }
function botStep(){ botTimer=null; if(!game||game.setup||gameAwaiting||whoop||(rolling&&!settled)||crapsHold()) return;
  const S=game.state, st=GAMES.status(S); if(st.phase==='over'||!st.botTurn) return;
  const a=GAMES.botMove(S,{seed:++botN}); if(!a) return; const nm=S.players[a.player??st.player];
  if(a.type==='roll'){ const spec=GAMES.rollSpec(S);
    if(spec.private){ const r=GAMES.act(S,{type:'roll',values:spec.slots.map(()=>1+Math.floor(rng()*6))}); if(r.ok){ game.state=r.state; hideDice(true); gameMsg=GAMES.status(game.state).phase==='roll'?nm+' rolled under the cup':''; } renderGame(); return; }   // a bot's secret dice are never thrown where the humans can see
    startRoll(rolling); return; }
  const r=GAMES.act(S,a); if(!r.ok){ gameMsg=r.error; renderGame(); return; } game.state=r.state;
  gameMsg=a.type==='bid'?nm+' bids '+a.quantity+' × '+a.face+'s':a.type==='challenge'?nm+' challenges!':a.type==='bet'?nm+' bets '+a.amount+' on '+a.kind:a.type==='next'?'':game.id==='story'?'':nm+': '+a.type; gameSync(); renderGame(); }
const cupPeek=(()=>{ const e=document.createElement('div'); e.id='cuppeek'; e.hidden=true; e.setAttribute('role','status'); $('stage').append(e); return e; })();   // big dice for old eyes: shown only while a finger is down on your own row
let lastPeek={who:-1,at:0};
function logPeek(who,name){ const now=Date.now(); if(lastPeek.who===who&&now-lastPeek.at<4000){ lastPeek.at=now; return; } lastPeek={who,at:now}; addLog({note:name+' peeked at their cup',total:'',notation:"Liar's Dice"}); }   // trust-based peeking, audited: one line per hold, the name only, never the dice (PD-142.14.3.1.15)
function peekDice(vals){ cupPeek.textContent=''; for(const v of vals) cupPeek.append(gel('span',{className:'bigdie',textContent:String(v)})); cupPeek.hidden=false; }
addEventListener('pointerup',()=>{ cupPeek.hidden=true; }); addEventListener('pointercancel',()=>{ cupPeek.hidden=true; }); addEventListener('blur',()=>{ cupPeek.hidden=true; });
document.documentElement.style.setProperty('--reroll-col','#'+RING_COLORS.reroll.toString(16).padStart(6,'0'));   /* PD-212: the r (reroll) ring and chip: green, never gold (held), red-magenta (leaning) or blue (cup) */
document.documentElement.style.setProperty('--cup','#'+RING_COLORS.cup.toString(16).padStart(6,'0'));
const DIEFACE=['⚀','⚁','⚂','⚃','⚄','⚅'];
function renderLiars(S,st,over){
  const nm=i=>S.players[i], h=GAMES.status(S,null).handoff;
  if(!over&&needPass()){ GP.append(gel('div',{className:'gstat'},'Pass the device to '+nm(h),gel('small',{textContent:'Nobody else looks: their dice stay hidden until they tap'})),
    gel('div',{className:'row'},gel('button',{className:'big',type:'button',textContent:"I'm "+nm(h),onclick:()=>{ game.ack=h; renderGame(); }}))); return; }
  const res=over?GAMES.result(S):null, bid=st.bid;
  GP.append(gel('div',{className:'gstat'},over?'Game over: '+res.winners.map(nm).join(' & ')+' win'+(res.winners.length>1?'':'s'):(gameMsg||st.message),gel('small',{textContent:'Round '+st.round+' · '+st.totalDice+' dice in play'+(st.wild?' · ones are wild':'')+(bid&&!over?' · bid: '+bid.quantity+' × '+bid.face+'s by '+nm(bid.player):'')})));
  const cups=gel('div',{className:'cups'}); for(const c of st.cups){ const out=c.count===0, mine=c.player===st.viewer, open=st.phase==='reveal'||over, canPeek=mine&&c.dice&&!open;
    const row=gel('div',{className:'cup'+(c.player===st.player&&!over?' cur':'')+(out?' out':'')+(canPeek?' peekme':''),ariaLabel:c.name+(out?' is out':' has '+c.count+' of '+S.options.dice+' dice')+(canPeek?'. Press and hold to look at your dice':'')},
      gel('b',{textContent:c.name+(mine?' (you)':'')}),gel('small',{textContent:out?'':c.count+' of '+S.options.dice+(canPeek?' · hold to peek':'')}),
      gel('span',{className:'pips',textContent:out?'out':open&&c.dice?'':'●'.repeat(c.count)},...(!out&&open&&c.dice?c.dice.map(v=>gel('span',{className:'rd'+(st.reveal&&(st.reveal.face===v||(st.wild&&v===1&&st.reveal.face!==1))?' hit':''),textContent:String(v)})):[])));
    if(canPeek){ row.tabIndex=0; row.onpointerdown=e=>{ e.preventDefault(); peekDice(c.dice); logPeek(c.player,c.name); }; row.oncontextmenu=e=>e.preventDefault(); }
    cups.append(row); }
  GP.append(cups);
  if(over) return;
  if(st.phase==='reveal'){ const rv=st.reveal; if(rv) GP.append(gel('div',{className:'gstat'},'Count of '+rv.face+'s'+(st.wild?' (ones wild)':'')+': '+rv.count+' vs bid '+rv.quantity,gel('small',{textContent:'The bid was '+(rv.bidTrue?'true':'false')+': '+nm(rv.loser)+' loses a die'})));
    GP.append(gel('div',{className:'row'},gel('button',{className:'big',type:'button',textContent:'Next round',disabled:!st.canNext,onclick:()=>{ const r=GAMES.act(S,{type:'next'}); if(r.ok){ game.state=r.state; gameMsg=''; lbid=null; } else gameMsg=r.error; renderGame(); }}))); return; }
  if(st.botTurn){ GP.append(gel('div',{className:'gstat'},nm(st.player)+' is thinking…')); return; }
  if(st.phase==='roll'){ GP.append(gel('div',{className:'gstat'},gel('small',{textContent:'Roll under the cup with the Roll button below'}))); return; }
  // bidding: a quantity and a face, then Bid; Challenge once there is a bid to challenge
  const me=st.viewer, rows=S.options.help&&me!=null&&me!=='all'?GAMES.suggest(S,me):[], faces=st.wild?[2,3,4,5,6]:[1,2,3,4,5,6];
  const first=rows.find(r=>r.kind==='raise'); if(!lbid||lbid.round!==st.round||lbid.stand!==(bid?bid.quantity+'x'+bid.face:'')) lbid={round:st.round,stand:bid?bid.quantity+'x'+bid.face:'',q:first?first.quantity:(bid?bid.quantity:1),f:first?first.face:(bid&&bid.face<faces[faces.length-1]?bid.face+1:faces[0])};
  const q=gel('span',{className:'qty',textContent:String(lbid.q)});
  GP.append(gel('div',{className:'row'},gel('span',{textContent:'Quantity'}),gel('button',{type:'button',ariaLabel:'Fewer',textContent:'−',onclick:()=>{ lbid.q=Math.max(1,lbid.q-1); renderGame(); }}),q,gel('button',{type:'button',ariaLabel:'More',textContent:'+',onclick:()=>{ lbid.q=Math.min(st.totalDice,lbid.q+1); renderGame(); }})));
  const fr=gel('div',{className:'sugs'}); for(const f of faces) fr.append(gel('button',{type:'button',className:'face'+(lbid.f===f?' on':''),ariaLabel:'Face '+f,ariaPressed:String(lbid.f===f),textContent:String(f),onclick:()=>{ lbid.f=f; renderGame(); }})); GP.append(fr);
  const hint=rows.find(r=>r.kind==='raise'&&r.quantity===lbid.q&&r.face===lbid.f), ch=rows.find(r=>r.kind==='challenge');
  if(S.options.help&&(hint||ch)) GP.append(gel('div',{className:'gstat'},gel('small',{textContent:(hint?'This bid: '+Math.round(hint.chance*100)+'% likely true':'')+(hint&&ch?' · ':'')+(ch?'challenge wins '+Math.round(ch.chance*100)+'%':'')})));
  const act=(a)=>{ const r=GAMES.act(S,a); if(!r.ok){ gameMsg=r.error; renderGame(); return; } game.state=r.state; gameMsg=a.type==='bid'?nm(st.player)+' bid '+a.quantity+' × '+a.face+'s':''; lbid=null; renderGame(); };
  GP.append(gel('div',{className:'row'},gel('button',{className:'big',type:'button',textContent:'Bid '+lbid.q+' × '+lbid.f+'s',disabled:!st.canBid,onclick:()=>act({type:'bid',quantity:lbid.q,face:lbid.f})}),gel('button',{type:'button',textContent:'Challenge',disabled:!st.canChallenge,onclick:()=>act({type:'challenge'})})));
}
// ---- Story dice (PD-160 spike): glyph faces from the seeded deal, the ring tray, hints, the bot's sentence and manual bad/fair/good rating ----
const storyTray=createStoryTray(stage); let storySalt=0;
function makeStoryDeal(o){ const dice=Array.from({length:o.dice},()=>({faces:o.sides})), fp=fingerprint(dice,'set'+o.seed,o.packs); return {fp,glyphs:dealTerms([{count:o.dice,sides:o.sides,faces:{kind:'deal',packs:[...new Set(o.packs)].sort(),seed:o.seed,dice:'different',order:'shuffled'}}])[0]}; }   // PD-166: the same deal as the set formula {packs#seed}, so a Story set plays as it previews
const storyGlyphs=st=>st.dice.map((v,i)=>storyDeal.glyphs[i][v-1]);   // the glyph showing on each rolled die (face value v is the v-th face of its die)
/* PD-206: every game's own dice show on the mat while its setup is open (the lobby), held in bag.hold. hold.mine is the one record of the player's own dice; it is captured when the hold is created and
   never rewritten (a re-key, or another game in the selector, keeps it). The hold is released (mine back on the mat) by leaving the Games tab, the Design room, Full view, Close, a typed formula or a set pick; a design pick or Randomize keeps it and never touches the dice (D1). */
const lobbyHold=()=>{ const h=bag&&bag.hold; return h&&h.phase==='lobby'?h:null; };
function newHold(gid,phase){ holdRolling=rolling; return {game:gid,phase,key:'',mine:{shape:state.shape,notation:state.notation,set:bag.active.set,rollSet:rollSetId},draft:null}; }
/* PD-190: the game draft (hold.draft, kind 'whole'): built as design JSON, live through loadLookNow like any design pick; dropped with the hold unless saved. draftOff = the player discarded it for this round. */
/* the game look goes live over the player's own look, which is a saved design (plus pending edits) or the random draft: h.prev remembers which, so leaving puts the same kind of look back */
const goLive=h=>{ if(bag.active.draft!=='game') h.prev=bag.active.draft===true; bag.active.draft='game'; };
const leaveLive=h=>{ bag.active.draft=!!(h&&h.prev&&bag.draft); };
function restoreMyLook(h){   // the player's look comes back exactly as they left it (h.snap, taken when the draft went live: a re-load of the design would change a never-edited design's paint); the dice stay as they are
  if(h&&h.snap){ const o=JSON.parse(h.snap), sh=state.shape, no=state.notation; Object.assign(state,o); state.shape=sh; state.notation=no; state.colors=state.palettes[palKey()]||state.colors; legalRelief(); setSubstrate(state.substrate); $('dname').value=h.dname||''; lookHistoryReset(); return; }
  if(bag.active.draft===true&&bag.draft){ loadLookNow(bag.draft,bag.draft.name||''); return; }   // no snapshot (after a reload) and the player's look was the random draft
  const e=activeEntry(); if(!e) return; const pe=bag.pending[e.id]; loadLookNow(pe||e.design,pe?null:e.name); normalizeActive(); }
function dropGameDraft(h){ if(!h.draft) return; const live=bag.active.draft==='game'; h.draft=null; if(live){ leaveLive(h); restoreMyLook(h); } }
function enterGameDraft(gid,live=true){ const h=bag.hold, L=GAME_LOOKS[gid]; if(!h||!L||h.draft||h.draftOff||!gameLookOn(gid)) return; if(live) syncLive();
  let d; if(L.kind==='tweak'){ const j=designToJSON(), e=bag.active.draft?null:activeEntry(); d=tweakDraft(L,j,e&&e.id,e?(j.name||e.name):(bag.draft&&bag.draft.name)||'Draft'); if(!d) return; }   // PD-188: the player's design (pending edits included) plus the patch; no draft when it already has pips
  else{ const j=plainLookJSON(); j.name=L.name; d={kind:L.kind,name:L.name,design:j,base:null}; }
  if(live){ h.dname=$('dname').value; h.snap=snapshot(); } h.draft=d; if(live){ goLive(h); loadLookNow(d.design,d.name); } }
function tweakFollow(h,e,src){   // PD-188 #4 / Q5: a pick of design e while a tweak game look is on: the draft is rebuilt as e plus the patch (null: e already has it, no draft)
  const L=GAME_LOOKS[h.game]; if(!L||L.kind!=='tweak'||h.draftOff||!gameLookOn(h.game)) return null;
  h.draft=tweakDraft(L,{...structuredClone(src),shape:'custom',notation:state.notation},e.id,e.name); h.snap=null; h.dname=e.name; return h.draft; }
function lobbyOn(gid,notation,key,deal=null,story=null){ if(game||!bag) return; let h=bag.hold; if(h&&h.phase!=='lobby') return; if(h&&h.key===key&&h.game===gid) return;
  let live=true;
  if(!h) h=bag.hold=newHold(gid,'lobby'); else if(h.game!==gid){ if(h.draft) live=bag.active.draft==='game'; dropGameDraft(h); h.draftOff=false; }   // another game in the selector: the old game's look goes, mine stays
  h.game=gid; h.key=key; h.story=story; rollSetId=null; storyDeal=deal; state.shape='custom'; state.notation=notation;
  if(h.paused&&h.wake&&h.draft&&h.game===gid&&bag.active.draft!=='game'){ syncLive(); h.dname=$('dname').value; h.snap=snapshot(); goLive(h); loadLookNow(h.draft.design,h.draft.name); h.wake=false; }   // a paused game's draft comes back live when its lobby opens
  else if(h.draft&&bag.active.draft!=='game') h.draft.design={...h.draft.design,shape:'custom',notation}; else enterGameDraft(gid,live);
  buildDice(); startRoll(false,true); lookHistoryReset(); syncUI(); setPane('games'); }   // the dice rest on the mat like at game start (Play room, not rolling for real); the new build must not drop the setup panel
function releaseHold(){ const h=bag&&bag.hold; if(!h) return; const live=bag.active.draft==='game'; bag.hold=null; if(live){ leaveLive(h); restoreMyLook(h); } state.shape=h.mine.shape; state.notation=h.mine.notation; bag.active.set=h.mine.set; rollSetId=h.mine.rollSet; buildDice(); syncUI(); lookHistoryReset(); }
function lobbyOff(){ if(!lobbyHold()||game) return; const rl=holdRolling, inSetup=!SP.hidden; storyDeal=null; releaseHold(); if(rl) startRoll(false,true); if(inSetup) setPane('games'); }
/* PD-191: the lobby is held only while the Games tab shows it and no game runs; leaving the tab, the Design room or the panel releases it. */
function syncGameLook(leaving){ if(!lobbyHold()||game) return; if(leaving||roomNow()!=='play'||SP.hidden||document.body.classList.contains('full')) lobbyOff(); }
var storyFly=null, storyLogE=null, storyRings=null;   // storyFly: the dice flying up into the line facing the player (3D arrangement view); storyLogE: this turn's roll-log entry, rewritten as the order changes
function storyOrderText(st){ const g=storyGlyphs(st), names=st.order.filter(x=>x!==null).map(i=>g[i].n[0]); return names.length?names.join(' → ')+(names.length<st.order.length?' …':''):''; }
function storyLogOrder(st){ if(!bag) return; const key=game.state.turn.round+':'+game.state.turn.player+':'+game.state.tellings.reduce((a,t)=>a+t.length,0);
  if(!storyLogE||storyLogE.key!==key||storyLogE.game!==game||!bag.log.includes(storyLogE.e)){ const e=bag.log[bag.log.length-1]; storyLogE=e&&!e.note&&!e.story?{key,e,game}:null; }   // game: a new game restarts at the same round:player:0 key, so the entry of the previous game must not be rewritten   // the roll was logged when the dice settled, just before the arrange phase began
  if(storyLogE){ const t=storyOrderText(st); if((storyLogE.e.story||'')===t) return; if(t) storyLogE.e.story=t; else delete storyLogE.e.story; save(); renderLog(); } }
function storyRingsEnd(){ if(!storyRings) return; storyRings.parent&&storyRings.parent.remove(storyRings); storyRings.traverse(o=>{ if(o.material){ if(o.material.map) o.material.map.dispose(); o.material.dispose(); } if(o.geometry) o.geometry.dispose(); }); storyRings=null; }   // PD-175: the 3D ring markers live in the scene so the dice can be in front of them
function storyFlyEnd(){ if(!storyFly) return; storyFly=null; storyRingsEnd(); for(const d of dice){ d.mesh.scale.setScalar(1); } storyTray.root.classList.remove('d3'); }
function faceOrient(d,k,rot){   // the mesh rotation that turns face k to face +z (the viewer) with its glyph upright; mirrors the label basis in buildGeometry
  const f=d.faces[k], P=f.pts||f.idx.map(v=>d.verts[v]), n=f.n, C=new THREE.Vector3(); P.forEach(p=>C.add(p)); C.multiplyScalar(1/P.length);
  let far=P[0]; P.forEach(p=>{ if(p.distanceTo(C)>far.distanceTo(C)+1e-6) far=p; });
  let up=new THREE.Vector3().subVectors(far,C).normalize(); const equi=P.every(p=>Math.abs(p.distanceTo(C)-far.distanceTo(C))<1e-4*far.distanceTo(C)+1e-6);
  if(P.length===4&&equi) up.copy(new THREE.Vector3().subVectors(P[1],P[0]).cross(n).normalize());
  up.applyAxisAngle(n,THREE.MathUtils.degToRad(rot)); const right=new THREE.Vector3().crossVectors(up,n);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right,up,n)).invert(); }
function storyFlyStart(st){
  const faces=st.dice, from=dice.map(d=>({p:d.mesh.position.clone(),q:d.mesh.quaternion.clone()}));
  const qf=dice.map((d,i)=>{ const k=Math.max(0,d.labs.indexOf(faces[i])); return faceOrient(d,k,(d.look||state).numRot); });
  storyFly={t:0,from,qf,k:dice.map(()=>1)}; }
function tickStoryFly(dt){
  if(!storyFly||!storyTray.visible||!dice.length) return; storyFly.t+=dt; camera.updateMatrixWorld();
  const items=storyTray.tiles, sz=storyTray.size, r=stage.getBoundingClientRect(), fwd=new THREE.Vector3(0,0,-1).applyQuaternion(camera.quaternion), D=camera.position.distanceTo(new THREE.Vector3(0,TABLE_Y,0))*.6;
  const upx=2*D*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))/r.height;   // world units per screen pixel at depth D
  const sc=sz*upx/2.1, tmpP=new THREE.Vector3(), tq=new THREE.Quaternion(), rq=rig.quaternion.clone().invert();
  dice.forEach((d,i)=>{ const el=items[i]; if(!el) return; const b=el.getBoundingClientRect(), nx=((b.left+b.width/2-r.left)/r.width)*2-1, ny=-(((b.top+b.height/2-r.top)/r.height)*2-1);
    const ray=new THREE.Vector3(nx,ny,.5).unproject(camera).sub(camera.position); tmpP.copy(camera.position).addScaledVector(ray,D/ray.dot(fwd)); rig.worldToLocal(tmpP);
    tq.copy(rq).multiply(camera.quaternion).multiply(storyFly.qf[i]);
    const u=Math.min(1,Math.max(0,(storyFly.t-i*.07)/.75)), e=u*u*(3-2*u), f=storyFly.from[i], lift=2.2*Math.sin(Math.PI*u)*(d.r||1);
    d.mesh.position.lerpVectors(f.p,tmpP,e); d.mesh.position.y+=lift; if(storyFly.k[i]>1.001){ const lv=new THREE.Vector3().copy(fwd).applyQuaternion(rq).multiplyScalar(-(storyFly.k[i]-1)*3*sc*(d.r||1)); d.mesh.position.add(lv); } d.mesh.quaternion.copy(f.q).slerp(tq,e); const want=el.classList.contains('drag')?(matchMedia('(max-width:760px)').matches?1.12:1.25):1; storyFly.k[i]+=(want-storyFly.k[i])*(1-Math.exp(-dt*14)); if(dt===0) storyFly.k[i]=want;   // a die picked up is a little bigger (25% desktop, 12% phone; PD-171) and lifted toward the camera so it never cuts through neighbours
    d.mesh.scale.setScalar((1+(sc-1)*e)*storyFly.k[i]); });
  // ring markers with their numbers, drawn in the scene a little behind the dice (the DOM rings are hidden in 3D mode)
  const rs=storyTray.rings, par=dice[0].mesh.parent; if(storyRings&&(storyRings.children.length!==rs.length||storyRings.parent!==par)) storyRingsEnd();
  if(!storyRings&&par){ storyRings=new THREE.Group(); rs.forEach((el,k)=>{ const g=new THREE.Group(), ring=new THREE.Mesh(new THREE.RingGeometry(.46,.5,48),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.55,depthWrite:false,toneMapped:false})), c=document.createElement('canvas'); c.width=c.height=64; const x=c.getContext('2d'); x.fillStyle='#fff'; x.font='700 40px system-ui,sans-serif'; x.textAlign='center'; x.textBaseline='middle'; x.fillText(String(k+1),32,34);
    const num=new THREE.Mesh(new THREE.PlaneGeometry(.4,.4),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,opacity:.65,depthWrite:false,toneMapped:false})); ring.renderOrder=num.renderOrder=-1; g.add(ring,num); storyRings.add(g); }); par.add(storyRings); }
  if(storyRings){ const Dr=D*1.12, up2=new THREE.Vector3(); storyRings.children.forEach((g,k)=>{ const el=rs[k], b=el.getBoundingClientRect(), nx=((b.left+b.width/2-r.left)/r.width)*2-1, ny=-(((b.top+b.height/2-r.top)/r.height)*2-1);
    const ray=up2.set(nx,ny,.5).unproject(camera).sub(camera.position); tmpP.copy(camera.position).addScaledVector(ray,Dr/ray.dot(fwd)); rig.worldToLocal(tmpP); g.position.copy(tmpP); g.quaternion.copy(rq).multiply(camera.quaternion); g.scale.setScalar(b.width*upx*Dr/D); g.children[0].material.opacity=el.classList.contains('hot')?.95:.55; }); } }
function storySentence(st){ if(st.phase!=='rate') return ''; const ids=st.order.map(i=>storyGlyphs(st)[i].id); return st.botTurn?adLibFor(ids,storySalt).text:sentenceFor(ids,storySalt).text; }   // PD-176: shown on the mat once every die is placed
function storySync(){
  if(!game||game.setup||game.id!=='story'||!storyDeal){ storyTray.hide(); storyFlyEnd(); return; }
  const st=GAMES.status(game.state); if(st.phase==='roll'||st.phase==='over'||!st.dice||(rolling&&!settled&&gameAwaiting)){ storyTray.hide(); storyFlyEnd(); if(!gameAwaiting) for(const d of dice) d.mesh.visible=true; return; }
  const d3=gprefs.hivis!==true&&rolling&&!!bodies.length&&dice.length===st.dice.length;   // 3D: the real dice fly up into a line facing the player; hi-vis: the flat glyph tiles
  if(!d3) storyFlyEnd();
  for(const d of dice) d.mesh.visible=d3;   // hi-vis: the dice are swept off the mat while the tray is up
  storyTray.show({sentence:storySentence(st),sentencePre:st.botTurn?(String(game.state.players[st.player]||'').trim()||'The bot')+"'s story: ":'Tell your own: ',glyphs:storyGlyphs(st),order:st.order,locked:st.botTurn,dice3d:d3,autoswap:gprefs.autoswap!==false,onOrder:o=>{ const r=GAMES.act(game.state,{type:'arrange',order:o}); if(r.ok){ game.state=r.state; gameMsg=''; storySalt=0; renderGame(); } }});
  storyLogOrder(st);
  if(d3){ storyTray.root.classList.add('d3'); if(!storyFly) storyFlyStart(st); }
}
function storyDone(){ endGame(); document.dispatchEvent(new CustomEvent('pd-open-games')); }
function storyPlayAgain(){ if(!game||game.id!=='story') return; const S=game.state; startGame('story',S.players.slice(),{...S.options,seed:1+Math.floor(rng()*999999)},(S.bots||[]).slice()); }   // PD-192: same players and options, a fresh set number; the look to restore at the end stays the player's own
function storyRate(rating){ const r=GAMES.act(game.state,{type:'rate',rating}); if(!r.ok){ gameMsg=r.error; renderGame(); return; } game.state=r.state; const e=r.events.find(x=>x.type==='scored'); gameMsg='+'+(e?e.points:0)+' ('+rating+')'; gflash=rating==='good'||rating==='great'?'bank':rating==='bad'?'bust':null; storySalt=0; renderGame(); }
// ---- Story Dice sets editor (PD-166): Story sets are bag sets with one glyph-face term (src/storysets.js); this view lists, edits and saves them from the Games panel ----
let sset=null;   // null (closed) | {view:'list'} | {view:'edit', id:null|setId, d:draft, orig:json, err}
const ssRandSeed=()=>1+Math.floor(rng()*999);
function ssOpenEdit(id){ const st=id&&setOps.find(id), d=st?draftOf(st):newDraft(uniqueName(bag.sets.map(x=>x.name),'Story set'),ssRandSeed()); sset={view:'edit',id:st?id:null,d,orig:JSON.stringify(d),err:''}; renderGame(); }
function ssSave(){ const S=sset, d=S.d, err=draftError(d); if(err){ S.err=err; renderGame(); return null; }
  let id=S.id; const t=[draftTerm(d)];
  if(id&&setOps.find(id)){ if(!setOps.edit(id,{name:d.name,terms:t,mod:0})) return null; } else { id=setOps.create({name:d.name,terms:t,mod:0}); }
  const st=setOps.find(id); S.id=id; S.d.name=st.name; S.orig=JSON.stringify(S.d); S.err=''; return id; }
function ssUse(d){ gprefs.gameId='story'; Object.assign(gprefs.opts,{'story.dice':d.count,'story.sides':d.sides,'story.seed':d.seed,'story.packs':[...d.packs]}); gsave(); sset=null; renderGame(); }
function ssRoll(){ const id=ssSave(); if(!id) return; lobbyOff(); sset=null; closeGamesUI(); setOps.open(id,{roll:true}); }
function ssPreviewMat(d){ const err=draftError(d); if(err){ lobbyOff(); return; } const note=draftFormula(d); lobbyOn('story',note,'sset|'+note,null,{count:d.count,sides:d.sides,packs:[...d.packs],seed:d.seed,dice:d.dice,order:d.order}); }
function renderStorySets(){
  const S=sset, hd=(title,back,label)=>GP.append(gel('div',{className:'gh'},gel('h2',{textContent:title}),gel('button',{textContent:label,onclick:back,type:'button',className:'ssback'})));
  const leave=()=>{ lobbyOff(); sset=null; renderGame(); };
  GP.textContent=''; GP.hidden=false;
  if(S.view==='list'){ hd('Story Dice sets',leave,'Back');
    const list=bag.sets.filter(isStorySet), box=gel('div',{className:'ssets'});
    for(const st of list){ const d=draftOf(st), row=gel('div',{className:'setrow ssrow'}); row.dataset.id=st.id;
      const main=gel('button',{type:'button',className:'main',onclick:()=>ssOpenEdit(st.id)},gel('span',{className:'nm',textContent:st.name}),gel('small',{textContent:summaryOf(d)}));
      const pen=gel('button',{type:'button',className:'pen',textContent:'✎',title:'Edit',ariaLabel:'Edit '+st.name,onclick:()=>ssOpenEdit(st.id)});
      const dots=gel('button',{type:'button',className:'dots',textContent:'⋯',ariaLabel:'Menu for '+st.name,onclick:e=>{ e.stopPropagation(); openMenu(dots,[{label:'Edit…',run:()=>ssOpenEdit(st.id)},{label:'Roll it',disabled:!!draftError(d),run:()=>{ sset=null; closeGamesUI(); setOps.open(st.id,{roll:true}); }},{label:'Use in game',disabled:!gameReady(d),run:()=>ssUse(d)},{label:'Make a copy',run:()=>{ setOps.copy(st.id); renderGame(); }},
        {label:'Delete…',danger:true,run:()=>setTimeout(()=>openMenu(dots,[{head:`Delete "${st.name}"?`},{label:'Delete',danger:true,run:()=>{ setOps.remove(st.id); renderGame(); }},{label:'Cancel',run:()=>{}}]),0)}]); }});
      row.append(main,pen,dots); box.append(row); }
    if(!list.length) box.append(gel('div',{className:'setempty',textContent:'No Story Dice sets yet. Make one: pick the glyph packs, the dice and a seed.'}));
    GP.append(gel('div',{className:'setact'},gel('button',{type:'button',id:'ssnew',className:'big',textContent:'New Story set',onclick:()=>ssOpenEdit(null)})),box);
    GP.append(gel('div',{className:'gstat'},gel('small',{textContent:'Story sets are saved in the bag (Bag > Sets) like any other set.'}))); lobbyOff(); return; }
  const d=S.d, dirty=JSON.stringify(d)!==S.orig, err=S.err||draftError(d), pv=previewOf(d), note=draftFormula(d);
  hd(S.id?'Edit Story set':'New Story set',()=>{ if(!dirty){ sset={view:'list'}; renderGame(); return; } openMenu(GP.querySelector('.ssback'),[{head:'Discard your changes?'},{label:'Discard',danger:true,run:()=>{ sset={view:'list'}; renderGame(); }},{label:'Keep editing',run:()=>{}}]); },'Close');
  const host=gel('div',{className:'seted sseditor'+(dirty?' dirty':'')}), lab=t=>gel('div',{className:'selab',textContent:t});
  const nm=gel('input',{type:'text',className:'sename',value:d.name,maxLength:80,placeholder:'Set name',ariaLabel:'Set name',oninput:()=>{ d.name=nm.value; host.classList.toggle('dirty',JSON.stringify(d)!==S.orig); },onkeydown:e=>e.stopPropagation()});
  const again=()=>{ S.err=''; renderGame(); };
  const packs=gel('div',{className:'sspacks'}); for(const p of PACK_LIST){ const cb=gel('input',{type:'checkbox',checked:d.packs.includes(p.id),onchange:()=>{ d.packs=PACK_LIST.filter(x=>x.id===p.id?cb.checked:d.packs.includes(x.id)).map(x=>x.id); again(); }}); packs.append(gel('label',{className:'row',title:p.blurb+' · '+p.credit},cb,gel('span',{textContent:p.name+' ('+p.count+') · '+p.license}))); }
  const cnt=gel('div',{className:'row2'},gel('label',{textContent:'Dice'}),gel('button',{type:'button',textContent:'−',ariaLabel:'Fewer dice',disabled:d.count<=STORY_MIN,onclick:()=>{ d.count--; again(); }}),gel('b',{className:'mv sscount',textContent:String(d.count)}),gel('button',{type:'button',textContent:'+',ariaLabel:'More dice',disabled:d.count>=STORY_MAX,onclick:()=>{ d.count++; again(); }}));
  const sides=gel('div',{className:'presets sssides'}); for(const n of STORY_SIDES) sides.append(gel('button',{type:'button',textContent:'d'+n,ariaPressed:String(d.sides===n),className:d.sides===n?'on':'',onclick:()=>{ d.sides=n; again(); }}));
  const seed=gel('div',{className:'row2'},gel('label',{textContent:'Seed'}),gel('input',{type:'number',className:'ssseed',min:1,max:999999,value:d.seed,ariaLabel:'Seed',disabled:d.order==='ordered',onkeydown:e=>e.stopPropagation(),onchange:e=>{ d.seed=Math.max(1,Math.min(999999,Math.round(+e.target.value)||1)); again(); }}),gel('button',{type:'button',className:'ssreseed',textContent:'Reroll seed',disabled:d.order==='ordered',onclick:()=>{ d.seed=ssRandSeed(); again(); }}));
  const sel=(label,cls,val,opts,set)=>{ const s=gel('select',{className:cls,ariaLabel:label,onchange:()=>{ set(s.value); again(); }}); for(const [v,t] of opts) s.append(gel('option',{value:v,textContent:t,selected:v===val})); return gel('div',{className:'row2'},gel('label',{textContent:label}),s); };
  const mode=sel('Faces on the dice','ssdice',d.dice,[['different','Different on every die'],['same','Same on every die']],v=>{ d.dice=v; });
  const ord=sel('Glyph order','ssorder',d.order,[['shuffled','Shuffled (by seed)'],['ordered','In pack order']],v=>{ d.order=v; });
  const pre=gel('div',{className:'sspreview'}); if(pv){ pv.dice.forEach((faces,i)=>{ const r=gel('div',{className:'ssdie'},gel('small',{textContent:'Die '+(i+1)})); const fl=gel('span',{className:'ssfaces'}); for(const g of faces){ const sp=gel('span',{className:'ssg',title:g.name.replace(/[-_]+/g,' ')}); sp.innerHTML=`<svg viewBox="${g.vb}"><path d="${g.path}"/></svg>`; fl.append(sp); } r.append(fl); pre.append(r); });
    pre.append(gel('div',{className:'sssent',textContent:pv.sentence})); }
  const ft=gel('input',{type:'text',className:'ssformula',readOnly:true,value:note,ariaLabel:'Set text',onfocus:()=>ft.select(),onkeydown:e=>e.stopPropagation()});
  const cp=gel('button',{type:'button',className:'sscopy',textContent:'Copy',onclick:async()=>{ try{ await navigator.clipboard.writeText(note); toast('Copied '+note); }catch{ ft.select(); toast('Press Ctrl+C to copy'); } }});
  const save=gel('button',{type:'button',className:'primary sesave sssave',textContent:'Save',disabled:!!draftError(d),onclick:()=>{ const id=ssSave(); if(id){ toast(`Saved "${S.d.name}" to the bag`); sset={view:'list'}; renderGame(); } }});
  const use=gel('button',{type:'button',className:'ssuse',textContent:'Use in game',disabled:!gameReady(d),title:gameReady(d)?'Load this pack, dice count and seed into the Story Dice setup':'The game deals shuffled, different dice only',onclick:()=>ssUse(d)});
  const roll=gel('button',{type:'button',className:'ssroll',textContent:'Roll it',disabled:!!draftError(d),title:'Save and roll these dice on the table',onclick:ssRoll});
  const del=S.id?gel('button',{type:'button',className:'ssdel',textContent:'Delete',onclick:()=>{ const st=setOps.find(S.id); if(!st) return; openMenu(del,[{head:`Delete "${st.name}"?`},{label:'Delete',danger:true,run:()=>{ setOps.remove(S.id); sset={view:'list'}; renderGame(); }},{label:'Cancel',run:()=>{}}]); }}):null;
  host.append(gel('div',{className:'sehead'},nm,save),lab('Glyph packs'),packs,cnt,lab('Faces per die'),sides,seed,mode,ord,gel('div',{className:'seerr',textContent:err||''}),lab('Preview'),pre,lab('Set text'),gel('div',{className:'row2'},ft,cp),gel('div',{className:'setact'},use,roll,...(del?[del]:[])));
  GP.append(host); ssPreviewMat(d); }   // the mat preview last: a rebuild re-selects the Games pane, which needs the panel to have content
function storyFit(o){ const have=poolFor(o.packs).length; if(o.dice*o.sides<=have) return {ok:true,dice:o.dice,sides:o.sides};   // the closest dice set the packs can fill: keep the dice count and take the biggest die that fits, else fewer d6
  for(const sd of [20,12,8,6]) if(sd<o.sides&&o.dice*sd<=have) return {ok:false,dice:o.dice,sides:sd};
  const n=Math.floor(have/6); return n>=3?{ok:false,dice:Math.min(o.dice,n),sides:6}:{ok:false,dice:3,sides:6,short:true}; }
function renderStory(S,st,over){
  const res=over?GAMES.result(S):null;
  if(over) GP.append(gel('div',{className:'gstat story-over'},storyOverText(S),gel('small',{textContent:S.players.length>1?res.ranking.map(r=>r.name+' '+r.total).join(' · '):''})),
    gel('div',{className:'story-endbtns'},gel('button',{type:'button',className:'big',id:'storyagain',textContent:'Play again',onclick:storyPlayAgain}),gel('button',{type:'button',className:'big',id:'storydone',textContent:'Done',onclick:storyDone})));   // PD-192: a real end screen
  else GP.append(gel('div',{className:'gstat'},st.phase==='rate'?storyRateLine(S,st):(S.players.length>1&&S.players[st.player]?S.players[st.player]+': ':'')+(st.botTurn?(st.phase==='roll'?'the bot is rolling':'the bot is arranging the dice'):st.phase==='roll'?'roll the dice':'put the dice in story order'),gel('small',{textContent:'Story '+st.round+' of '+st.rounds+(gameMsg?' · '+gameMsg:'')})));
  if(!over&&st.phase==='arrange'&&!st.botTurn){ const ac=gel('input',{type:'checkbox',checked:gprefs.autoswap!==false,onchange:()=>{ gprefs.autoswap=ac.checked; gsave(); renderGame(); }}); GP.append(gel('div',{className:'gstat'},gel('small',{textContent:st.order.filter(x=>x!==null).length+' of '+st.order.length+' placed: click the dice in order, or drag them onto the rings'})),gel('label',{className:'row'},ac,gel('span',{textContent:'Autoswap when dropping on a filled ring'})),gel('label',{className:'row'},gel('input',{type:'checkbox',checked:gprefs.hivis===true,onchange:ev=>{ gprefs.hivis=ev.target.checked; gsave(); renderGame(); }}),gel('span',{textContent:'Hi-vis: flat glyph tiles instead of the 3D dice'}))); }
  if(!over&&st.phase==='rate'){
    const ids=st.order.map(i=>storyGlyphs(st)[i].id), txt=st.botTurn?adLibFor(ids,storySalt).text:sentenceFor(ids,storySalt).text;
    GP.append(gel('div',{className:'story-sent',textContent:txt}),gel('div',{className:'row'},gel('small',{textContent:st.botTurn?'This is the bot\'s whole story.':'A sample sentence to start from: tell your own.'}),...(st.botTurn?[]:[gel('button',{type:'button',className:'reword',textContent:'Re-word',title:'Another sample sentence',onclick:()=>{ storySalt++; renderGame(); }})])));   // Re-word only re-rolls the sample prompt; a bot's ad-lib is what it said, so it is not re-rolled
    GP.append(gel('div',{className:'story-scale',textContent:storyScale()}),gel('div',{className:'story-rate'},...storyRatings().map(r=>storyRateBtn(r,()=>storyRate(r.id)))));
  }
  if(!over&&st.phase!=='roll'&&S.options.hints){ const ids=(st.phase==='rate'?st.order.map(i=>storyGlyphs(st)[i]):storyGlyphs(st).filter((_,i)=>!st.order.includes(i))).map(g=>g.id), box=gel('div',{className:'story-hints'});
    for(const id of ids){ const h=hintFor(id); box.append(gel('div',{},gel('b',{textContent:h.nouns[0]}),gel('br'),'n: '+h.nouns.join(', '),gel('br'),'adj: '+h.adjectives.join(', '),gel('br'),'adv: '+h.adverbs.join(', '),gel('br'),'v: '+h.verbs.join(', '))); } GP.append(box); }
  const tb=gel('table'), hr=gel('tr'); hr.append(gel('th',{textContent:'Story'})); S.players.forEach((nm,p)=>hr.append(gel('th',{textContent:nm,className:p===st.player&&!over?'cur':'',title:nm}))); tb.append(gel('thead',{},hr));
  const body=gel('tbody'); for(let r=0;r<S.options.rounds;r++){ const tr=gel('tr'); tr.append(gel('td',{textContent:String(r+1)})); S.players.forEach((_,p)=>{ const e=S.tellings[p][r]; tr.append(gel('td',{textContent:e?e.points+' '+e.rating:'',className:p===st.player&&!over&&r+1===st.round?'cur':''})); }); body.append(tr); }
  const tt=gel('tr',{className:'tot'}); tt.append(gel('td',{textContent:'Total'})); S.players.forEach((_,p)=>tt.append(gel('td',{textContent:String(S.scores[p]),className:p===st.player&&!over?'cur':''}))); body.append(tt); tb.append(body); GP.append(tb);
}
function renderGame(){
  GP=SP;   // slice 6: the scorecard lives in the panel's Games tab on every size
  renderGameBody(); document.body.classList.toggle('game',!!game&&!game.setup); peekHandle(GP.querySelector('.gstat'));
  { $('gamestab').textContent=game&&!game.setup?'Scorecard':'Games'; if(paneAuto){ setPane('games'); paneAuto=false; } renderStrip(); }
  if(gflash){ for(const el of [GP.querySelector('.gstat'),GPstage.querySelector('.st')]) if(el){ el.classList.remove('fx-bust','fx-hot','fx-bank'); void el.offsetWidth; el.classList.add('fx-'+gflash); } gflash=null; }
  renderDock(); gsaveGame(); botPump(); showCallout(); showcaseCount(); storySync();
}

function renderStrip(){   // the phone's mat strip keeps one line: the status (Roll, Bank and Set aside live in the dock)
  if(!game||game.setup){ GPstage.hidden=true; GPstage.classList.remove('strip'); document.body.classList.remove('gstrip'); return; }
  const S=game.state, st=GAMES.status(S), over=st.phase==='over', farkle=game.id==='farkle';
  GPstage.textContent=''; GPstage.hidden=false; GPstage.classList.add('strip'); document.body.classList.add('gstrip');
  const who=S.players.length>1&&!over&&!(game.id==='story'&&st.phase==='rate')?S.players[st.player]+': ':'', msg=over?'Game over':game.id==='story'&&st.phase==='rate'?storyRateLine(S,st):(gameMsg||(st.message||'').replace(S.players[st.player]+': ',''));
  { const sm=rollSum(st), sp=gel('span',{className:'st',textContent:who+msg+(sm!=null?' · total '+sm:'')}); peekHandle(sp); GPstage.append(sp); }
 }
function renderGameBody(){
  GP.textContent=''; GP.hidden=false;
  const hd=(title,closeFn,closeLbl)=>GP.append(gel('div',{className:'gh'},gel('h2',{textContent:title}),gel('button',{textContent:closeLbl||'Close',onclick:closeFn,type:'button'})));
  if(!game&&sset) return renderStorySets();
  if(!game||game.setup){ hd('Games',()=>{ if(game) game.setup=false,renderGame(); else closeGamesUI(); });
    if(!game){ const sv=gsaved(); if(sv) GP.append(gel('div',{className:'row'},gel('button',{className:'big',type:'button',textContent:'Resume '+keptGames().find(g=>g.id===sv.id).name,onclick:()=>startGame(sv.id,sv.state.players,sv.state.options,sv.state.bots||[],sv.state,sv.look===true)}))); }
    const games=keptGames(), g=games.find(x=>x.id===gprefs.gameId)||games[0];
    const sel=gel('select',{ariaLabel:'Game',onchange:()=>{ gprefs.gameId=sel.value; gsave(); renderGame(); }}); for(const x of games) sel.append(gel('option',{value:x.id,textContent:x.name,selected:x.id===g.id}));
    GP.append(gel('div',{className:'row'},gel('label',{textContent:'Game'}),sel));
    const cnt=gel('select',{onchange:()=>{ gprefs.count=+cnt.value; gsave(); renderGame(); }}); for(let n=g.minPlayers;n<=g.maxPlayers;n++) cnt.append(gel('option',{value:n,textContent:n+(n>1?' players':' player'),selected:n===Math.max(g.minPlayers,Math.min(gprefs.count,g.maxPlayers))}));
    GP.append(gel('div',{className:'row'},gel('label',{textContent:'Players'}),cnt));
    const n=Math.max(g.minPlayers,Math.min(gprefs.count,g.maxPlayers)), nameIn=[], botIn=[]; for(let i=0;i<n;i++){ const inp=gel('input',{type:'text',value:gprefs.names[i],maxLength:14,ariaLabel:'Player '+(i+1)+' name',oninput:()=>{ gprefs.names[i]=inp.value; gsave(); }}), bc=gel('input',{type:'checkbox',checked:!g.noBots&&!!gprefs.bots[i],ariaLabel:'Seat '+(i+1)+' is a computer player',onchange:()=>{ gprefs.bots[i]=bc.checked; gsave(); }}); nameIn.push(inp); botIn.push(bc); GP.append(gel('div',{className:'row'},inp,g.noBots?'':gel('label',{className:'botlbl'},bc,gel('span',{textContent:'Bot'})))); }
    const opts={}; for(const o of g.options){ const v=gprefs.opts[g.id+'.'+o.id]??o.default; opts[o.id]=v;
      if(o.type==='bool'){ const cb=gel('input',{type:'checkbox',checked:!!v,onchange:()=>{ gprefs.opts[g.id+'.'+o.id]=cb.checked; opts[o.id]=cb.checked; gsave(); }}); GP.append(gel('label',{className:'row'},cb,gel('span',{textContent:o.label}))); }
      else if(o.type==='int'){ const ni=gel('input',{type:'number',min:o.min,max:o.max,step:o.id==='seed'?1:o.max>=1000?(o.min>=1000?1000:50):5,value:v,ariaLabel:o.label,onchange:()=>{ const x=Math.max(o.min,Math.min(o.max,Math.round(+ni.value)||o.default)); ni.value=x; gprefs.opts[g.id+'.'+o.id]=x; opts[o.id]=x; gsave(); if(g.id==='story') renderGame(); }}); GP.append(gel('label',{className:'row'},gel('span',{textContent:o.label}),ni)); }
      else if(o.type==='choice'){ const se=gel('select',{ariaLabel:o.label,onchange:()=>{ const x=+se.value; gprefs.opts[g.id+'.'+o.id]=x; opts[o.id]=x; gsave(); renderGame(); }}); for(const c of o.choices) se.append(gel('option',{value:c.value,textContent:c.label,selected:c.value===v})); GP.append(gel('label',{className:'row'},gel('span',{textContent:o.label}),se)); }
      else if(o.type==='multi'){ const list=o.id==='packs'?PACK_LIST:o.choices, have=new Set(v); GP.append(gel('div',{className:'row'},gel('span',{textContent:o.label+' (pick any)'})));
        for(const c of list){ const cb=gel('input',{type:'checkbox',checked:have.has(c.id),onchange:()=>{ const next=list.filter(x=>x.id===c.id?cb.checked:have.has(x.id)).map(x=>x.id), pk=next.length?next:['noto']; gprefs.opts[g.id+'.'+o.id]=pk; gsave(); renderGame(); }}); GP.append(gel('label',{className:'row',title:c.blurb+' · '+c.credit},cb,gel('span',{textContent:c.name+' ('+c.count+') · '+c.license}))); } } }
    { const L=GAME_LOOKS[g.id]; if(!game&&L&&L.pref){ const cb=gel('input',{type:'checkbox',id:'gamelook',checked:gameLookOn(g.id),onchange:()=>{ gprefs.opts[g.id+'.'+L.pref]=cb.checked; gsave(); const h=bag.hold; if(h&&h.game===g.id){ if(cb.checked) h.draftOff=false; else dropGameDraft(h); h.key=''; } renderGame(); }}); GP.append(gel('label',{className:'row'},cb,gel('span',{textContent:L.label}))); } }   // PD-188: the game look toggle: rebuilds or drops the draft in place
    const sfit=g.id==='story'?storyFit(opts):null;   // too many faces for the glyph pool: preview (and offer) the closest set that fits, never the plain d6s
    if(!game){ if(g.id!=='story') lobbyOn(g.id,g.dice.count+'d'+g.dice.sides+(g.id==='dreidel'?'~dreidel':''),g.id+'|'+g.dice.count+'|'+g.dice.sides); else if(sfit&&!sfit.short){ const so=sfit.ok?opts:{...opts,dice:sfit.dice,sides:sfit.sides}; lobbyOn('story',so.dice+'d'+so.sides,JSON.stringify([so.dice,so.sides,so.seed,so.packs]),makeStoryDeal(so),{count:so.dice,sides:so.sides,packs:[...so.packs],seed:so.seed,dice:'different',order:'shuffled'}); } else lobbyOff(); }   // the story dice show on the mat while setting up
    if(g.id==='story'){ const need=opts.dice*opts.sides, have=poolFor(opts.packs).length;
      if(sfit&&sfit.ok) GP.append(gel('div',{className:'gstat'},gel('small',{textContent:need+' faces from '+have+' glyphs'})));
      else if(sfit) GP.append(gel('div',{className:'story-warn',role:'alert'},gel('b',{textContent:'Not enough glyphs for '+opts.dice+' × d'+opts.sides}),gel('span',{textContent:' needs '+need+' different faces, but the chosen packs have only '+have+'. '+(sfit.short?'Even 3 × d6 needs 18, so add a glyph pack.':'The mat shows '+sfit.dice+' × d'+sfit.sides+' ('+sfit.dice*sfit.sides+' faces), the closest set that fits. Add a glyph pack to keep your choice.')}),
        sfit.short?'':gel('button',{type:'button',className:'big',textContent:'Use '+sfit.dice+' × d'+sfit.sides,onclick:()=>{ gprefs.opts['story.dice']=sfit.dice; gprefs.opts['story.sides']=sfit.sides; gsave(); renderGame(); }}))); }
    if(!game&&g.id==='story') GP.append(gel('div',{className:'row'},gel('button',{type:'button',id:'storysets',textContent:'Story Dice sets…',title:'See, edit and save Story Dice sets',onclick:()=>{ sset={view:'list'}; renderGame(); }})));
    if(g.id!=='liarsdice'&&g.id!=='story'&&g.id!=='dreidel'){ const sg=gel('input',{type:'checkbox',checked:gprefs.suggest,onchange:()=>{ gprefs.suggest=sg.checked; gsave(); }}); GP.append(gel('label',{className:'row'},sg,gel('span',{textContent:'Suggest scores'}))); }
    GP.append(gel('div',{className:'row startrow'},gel('button',{className:'big startbtn',type:'button',textContent:game?'Back to game':'Start game',disabled:g.id==='story'&&opts.dice*opts.sides>poolFor(opts.packs).length,onclick:()=>{ if(game){ game.setup=false; renderGame(); } else { const bs=botIn.map((c,i)=>c.checked?i:-1).filter(i=>i>=0); startGame(g.id,nameIn.map((x,i)=>{ const v=x.value.trim()||('Player '+(i+1)); return botIn[i].checked&&/^Player \d$/.test(v)?'Bot '+(i+1):v; }),opts,bs); } }})));
    return; }
  const S=game.state, st=GAMES.status(S,gviewer()), sug=game.info.hidden?[]:GAMES.suggest(S), over=st.phase==='over';
  const storyAsk=game.id==='story'&&!over;   // PD-192: ending a Story Dice game that is still going asks once (scores would be lost)
  hd(game.info.name,()=>{ if(storyAsk&&!gendAsk){ gendAsk=true; renderGame(); return; } endGame(); document.dispatchEvent(new CustomEvent('pd-open-games')); },over&&game.id==='story'?'Done':'End game');
  if(storyAsk&&gendAsk) GP.append(gel('div',{className:'story-confirm',role:'alertdialog',ariaLabel:'End the game?'},gel('span',{textContent:'End the game? Scores will be lost.'}),gel('button',{type:'button',className:'big',id:'endyes',textContent:'End game',onclick:()=>{ endGame(); document.dispatchEvent(new CustomEvent('pd-open-games')); }}),gel('button',{type:'button',className:'big',id:'endno',textContent:'Keep playing',onclick:()=>{ gendAsk=false; renderGame(); }})));
  else if(!storyAsk) gendAsk=false; if(false) GP.firstChild.insertBefore(gel('button',{type:'button',textContent:gcollapsed?'Scorecard ▴':'Scorecard ▾',ariaExpanded:String(!gcollapsed),onclick:()=>{ gcollapsed=!gcollapsed; renderGame(); }}),GP.firstChild.lastChild);
  if(game.id==='liarsdice'){ renderLiars(S,st,over); return; }
  if(game.id==='dreidel'){ renderDreidel(S,st,over); return; }
  if(TURN_GAMES.includes(game.id)){ renderTurn(S,st,over); return; }
  if(game.id==='craps'){ renderCraps(S,st,over); return; }
  if(game.id==='story'){ renderStory(S,st,over); return; }
  const res=over?GAMES.result(S):null;
  if(over) GP.append(gel('div',{className:'gstat'},'Game over: '+res.winners.map(i=>S.players[i]).join(' & ')+' win'+(res.winners.length>1?'':'s')+' with '+res.ranking[0].total,gel('small',{textContent:res.ranking.map(r=>r.name+' '+r.total).join(' · ')})));
  else GP.append(gel('div',{className:'gstat'},(S.players.length>1?S.players[st.player]+': ':'')+(st.canRoll?(st.rollsUsed?'roll again or pick a box':'roll the dice'):'pick a box'),gel('small',{textContent:'Round '+st.round+' of '+st.rounds+(st.rollsUsed?' · roll '+st.rollsUsed+' of 3':'')+(gameMsg?' · '+gameMsg:'')})));
  if(gcollapsed){ GP.append(gel('div',{className:'gstat'},S.players.map((n,p)=>n+' '+GAMES.scorecard(S,p).total).join(' · '))); return; }
  const cards=S.players.map((_,p)=>GAMES.scorecard(S,p)), tb=gel('table'), hr=gel('tr'); hr.append(gel('th'));
  S.players.forEach((nm,p)=>hr.append(gel('th',{textContent:nm,className:p===st.player&&!over?'cur':'',title:nm}))); tb.append(gel('thead',{},hr));
  const body=gel('tbody'); const cell=(tr,p,txt,cls,fn,cat)=>{ const td=gel('td',{textContent:txt,className:cls}); if(fn){ td.onclick=fn; if(cat) scorePress(td,cat); } tr.append(td); };
  cards[0].sections.forEach((sec,si)=>{ body.append(gel('tr',{className:'sec'},gel('td',{textContent:sec.label,colSpan:S.players.length+1})));
    sec.rows.forEach((row,ri)=>{ const tr=gel('tr'); tr.append(gel('td',{textContent:row.label}));
      S.players.forEach((_,p)=>{ const pt=cards[p].sections[si].rows[ri].points, cur=p===st.player&&!over; let txt=pt==null?'':String(pt), cls=cur?'cur':'', fn=null;
        let cat=null; if(cur&&pt==null){ const sg=sug.find(r=>r.category===row.category); if(st.canScore&&sg&&sg.open&&sg.points!=null){ cls+=' pick'; cat=row.category; fn=e=>scoreTap(cat,row.label,sg.points,e); if(gprefs.suggest){ txt=String(sg.points); cls+=sg.best?' sug best':' sug'; } } else if(st.canScore&&sg&&sg.open&&!gprefs.suggest){ cls+=' pick'; cat=row.category; fn=e=>scoreTap(cat,row.label,null,e); }
          if(cat&&gpv&&gpv.cat===cat){ cls+=' prev'; if(sg&&sg.points!=null) txt=String(sg.points); } }
        cell(tr,p,txt,cls.trim(),fn,cat); }); body.append(tr); });
    if(sec.subtotal!=null||sec.bonus){ const tr=gel('tr'); tr.append(gel('td',{textContent:si===0?'Upper bonus':'Yacht bonus'})); S.players.forEach((_,p)=>{ const c=cards[p].sections[si]; cell(tr,p,String(c.bonus||''),p===st.player&&!over?'cur':''); }); body.append(tr); } });
  const tt=gel('tr',{className:'tot'}); tt.append(gel('td',{textContent:'Total'})); S.players.forEach((_,p)=>cell(tt,p,String(cards[p].total),p===st.player&&!over?'cur':'')); body.append(tt); tb.append(body); if(whoop) GP.append(gel('div',{className:'row'},whoopBtn())); GP.append(tb);
  { const ms=gel('select',{ariaLabel:'Score entry',onchange:()=>{ gprefs.scoreMode=ms.value; gpv=null; gsave(); renderGame(); }}); for(const [v,t] of [['double','Double tap to score'],['long','Long press to score'],['single','Single tap scores']]) ms.append(gel('option',{value:v,textContent:t,selected:scoreModeOf()===v})); if(navigator.maxTouchPoints>0||matchMedia('(any-pointer:coarse)').matches) GP.append(gel('div',{className:'row'},gel('label',{textContent:'Score entry'}),ms)); }   // PD-172: touch devices only; a mouse click scores directly
}
let cbet={chip:null,who:null,rules:false,n:1,ready:false};   // n: how many of the chosen chip (or units) one tap adds; drag a chip up or down to change it (PD-142.33.1)
const betsLocked=()=>gameAwaiting||(rolling&&!settled)||!!(game&&GAMES.status(game.state).rolling);   // owner rule: no betting while the dice are rolling, until the roll settles and is reported
const PCOL=['#f2c14e','#5aa9e6','#e8647a','#6fcf97','#b78cf2','#f2994a'];   // chip colour per player seat
const betWho=st=>cbet.who!=null&&cbet.who<game.state.players.length?cbet.who:((game.state.bots||[]).includes(st.player)&&humanSeats().length?humanSeats()[0]:st.player);   // PD-159: bets default to the shooter, or to the first human while a bot shoots
function gameBet(r,chip){ if(betsLocked()){ gameMsg='No betting while the dice are rolling'; renderGame(); return; } const st=GAMES.status(game.state), who=betWho(st);
  if(!r||!r.available){ gameMsg=(r&&r.note)||'That bet is not open'; renderGame(); return; }
  const k=Math.max(1,cbet.n||1), want=r.add?r.unit:r.minAmount, amt=Math.min(r.maxAmount,Math.max(want,chip?Math.ceil(chip*k/r.unit)*r.unit:want*k));   // a tap adds one unit; a chosen chip adds that much, snapped up to the bet's unit
  const a=GAMES.act(game.state,{type:'bet',kind:r.kind,amount:amt,number:r.number,on:r.on,player:who}); if(!a.ok){ gameMsg=a.error; renderGame(); return; } game.state=a.state; gameMsg=''; renderGame(); }
function gameTakeDown(b,whole){ if(betsLocked()){ gameMsg='No betting while the dice are rolling'; renderGame(); return; }
  const a=GAMES.act(game.state,whole||!b.canReduce?{type:'removeBet',id:b.id}:{type:'removeBet',id:b.id,amount:b.unit}); if(!a.ok) gameMsg=a.error; else { game.state=a.state; gameMsg=''; } renderGame(); }
function gameCashOut(){ if(betsLocked()){ gameMsg='Wait for the dice to stop'; renderGame(); return; } const r=GAMES.act(game.state,{type:'end'}); if(!r.ok){ gameMsg=r.error; renderGame(); return; } game.state=r.state; gameMsg=''; renderGame(); }
function chipStack(b,st,who){   // one player's bet on a spot: discs in their colour (greedy by chip value, up to 5 shown) and the amount; tap takes down a unit, long-press the whole bet
  let left=b.amount,n=0; for(const c of [...st.chips].sort((x,y)=>y-x)){ n+=Math.floor(left/c); left%=c; }
  const k=Math.max(1,Math.min(5,n)), discs=gel('span',{className:'discs'}); discs.style.setProperty('--n',k);
  for(let i=0;i<k;i++){ const d=gel('span',{className:'disc'}); d.style.setProperty('--i',i); discs.append(d); }
  const tag=({come:'C',dontCome:'DC',comeOdds:'odds',dontComeOdds:'lay'})[b.kind]||'', who0=game.state.players[b.player];
  const e=gel('button',{type:'button',className:'stk'+(b.player===who?' mine':''),ariaLabel:(game.state.players.length>1?who0+': ':'')+'chips '+b.amount+(tag?' ('+tag+')':'')+'. Tap takes down '+(b.canReduce?b.unit:'the bet')+', hold takes it all',title:who0+' · '+b.amount,disabled:betsLocked()||b.player!==who},discs,gel('span',{className:'amt',textContent:(tag&&tag.length<3?tag+' ':'')+b.amount}));
  e.style.setProperty('--pc',PCOL[b.player%PCOL.length]); let t=null,long=false;
  e.onpointerdown=()=>{ long=false; t=setTimeout(()=>{ long=true; gameTakeDown(b,true); },500); }; e.onpointerup=e.onpointerleave=e.onpointercancel=()=>clearTimeout(t);
  e.onclick=ev=>{ if(long){ long=false; ev.preventDefault(); return; } gameTakeDown(b,false); }; return e; }
function renderCraps(S,st,over){
  const who=betWho(st), sug=over?[]:GAMES.suggest(S,who), res=over?GAMES.result(S):null;
  if(over) GP.append(gel('div',{className:'gstat'},'Table closed: '+res.winners.map(i=>S.players[i]).join(' & ')+' finish'+(res.winners.length>1?'':'es')+' on top',gel('small',{textContent:res.ranking.map(r=>r.name+' '+r.total).join(' · ')})));
  else { GP.append(gel('div',{className:'gstat'},(S.players.length>1?S.players[st.player]+' shoots: ':'')+(st.stage==='point'?'point is '+st.point:'come-out roll')+(crapsHold()?' · bets open: tap Ready':''),gel('small',{textContent:(gameMsg||st.message||'')+(rollSum(st)!=null?' · total '+rollSum(st):'')})));
    const ar=gel('div',{className:'row chips'}); ar.append(gel('span',{textContent:'Chip'}));
    for(const c of [null,...st.chips]){ const on=(cbet.chip||null)===c, lab=(c==null?'Unit':String(c)), n=on?Math.max(1,cbet.n||1):1;
      const b=gel('button',{type:'button',className:'chipsel'+(on?' on':''),textContent:lab+(n>1?' ×'+n:''),ariaLabel:(c==null?'Add one unit per tap':'Add chips worth '+c)+(n>1?', '+n+' at a time':'')+'. Drag up or down to change how many',title:'Tap to choose. Drag up or down to add more per tap',ariaPressed:String(on),disabled:betsLocked()});
      let y0=null,n0=1,dragged=false; b.style.touchAction='none';
      b.onpointerdown=e=>{ y0=e.clientY; n0=(cbet.chip||null)===c?Math.max(1,cbet.n||1):1; dragged=false; try{b.setPointerCapture(e.pointerId);}catch{} };
      b.onpointermove=e=>{ if(y0==null) return; const dy=y0-e.clientY; if(!dragged&&Math.abs(dy)<12) return; dragged=true; cbet.chip=c; cbet.n=Math.max(1,Math.min(20,n0+Math.round(dy/16))); b.textContent=lab+(cbet.n>1?' ×'+cbet.n:''); };
      b.onpointerup=b.onpointercancel=()=>{ if(y0==null) return; y0=null; if(dragged) setTimeout(()=>renderGame(),0); };
      b.onclick=e=>{ if(dragged){ dragged=false; e.preventDefault(); return; } if((cbet.chip||null)!==c) cbet.n=1; cbet.chip=c; renderGame(); };
      ar.append(b); }
    if(S.players.length>1){ const ws=gel('select',{ariaLabel:'Betting as',onchange:()=>{ cbet.who=+ws.value; renderGame(); }}); S.players.forEach((n,i)=>ws.append(gel('option',{value:i,textContent:n,selected:i===who}))); ar.append(ws); }
    GP.append(ar);
    const R=(kind,number,on)=>sug.find(r=>r.kind===kind&&(number==null||r.number===number)&&(on==null||r.on===on));
    const spot=(r,label,pred,cls='',puck=false)=>{ const d=gel('div',{className:'spot '+cls}), sub=r?(r.pays?r.pays:''):'';
      d.append(gel('button',{type:'button',className:'sp',disabled:!r||!r.available||betsLocked(),ariaLabel:label+(r&&r.unit>1?' (units of '+r.unit+')':''),title:r?(r.note?r.note+'. ':'')+(r.pays?'Pays '+r.pays+'. ':'')+(r.unit>1?'Bet in units of '+r.unit+'. ':'')+r.help:'',onclick:()=>gameBet(r,cbet.chip)},label,gel('small',{textContent:sub})));
      const bs=st.bets.filter(pred); if(bs.length){ const k=gel('div',{className:'stks'}); for(const b of bs) k.append(chipStack(b,st,who)); d.append(k); }
      if(puck){ d.append(gel('span',{className:'puck',textContent:'ON'})); } return d; };
    const tbl=gel('div',{className:'ctab'}), grid=(n,...kids)=>{ const g=gel('div',{className:'g'+n}); g.append(...kids); return g; };
    const NUMS=[4,5,6,8,9,10], isNum=(b,n)=>b.number===n;
    tbl.append(grid(6,...NUMS.map(n=>spot(R('place',n),String(n),b=>(b.kind==='place'&&isNum(b,n))||((b.kind==='come'||b.kind==='dontCome')&&isNum(b,n)),'num',st.stage==='point'&&st.point===n))));
    tbl.append(grid(6,...[4,6,8,10].map(n=>spot(R('hardway',n),'H'+n,b=>b.kind==='hardway'&&isNum(b,n))),spot(R('bigSix'),'B6',b=>b.kind==='bigSix'),spot(R('bigEight'),'B8',b=>b.kind==='bigEight')));
    const cb=S.bets.filter(b=>b.player===who&&(b.kind==='come'||b.kind==='dontCome')&&b.number!=null), orows=sug.filter(r=>(r.kind==='comeOdds'||r.kind==='dontComeOdds')&&r.on!=null);
    if(orows.length) tbl.append(grid(Math.min(4,orows.length)||1,...orows.map(r=>spot(r,(r.kind==='comeOdds'?'Odds ':'Lay ')+r.number,b=>(b.kind==='comeOdds'||b.kind==='dontComeOdds')&&b.on===r.on))));
    tbl.append(grid(3,spot(R('come'),'Come',b=>b.kind==='come'&&b.number==null),spot(R('dontCome'),"Don't come",b=>b.kind==='dontCome'&&b.number==null),spot(R('field'),'Field',b=>b.kind==='field')));
    tbl.append(grid(2,spot(R('pass'),'Pass line',b=>b.kind==='pass'),spot(R('passOdds'),'Pass odds',b=>b.kind==='passOdds'),spot(R('dontPass'),"Don't pass",b=>b.kind==='dontPass'),spot(R('dontPassOdds'),'Lay odds',b=>b.kind==='dontPassOdds')));
    tbl.append(grid(4,...[['anySeven','Any 7'],['anyCraps','Any craps'],['two','2'],['three','3'],['eleven','11'],['twelve','12'],['horn','Horn']].map(([k,l])=>spot(R(k),l,b=>b.kind===k))));
    tbl.append(gel('div',{className:'ptxt'},gel('span',{className:'puck '+(st.stage==='point'?'on':'off'),textContent:st.stage==='point'?'ON':'OFF'}),st.stage==='point'?' puck on '+st.point:' puck off: come-out roll'));
    GP.append(tbl);
    GP.append(gel('button',{type:'button',textContent:cbet.rules?'Hide rules':'Rules',onclick:()=>{ cbet.rules=!cbet.rules; renderGame(); }}));
    if(cbet.rules){ const seen=new Set(), d=gel('div',{className:'rules'}); for(const r of sug){ if(seen.has(r.kind)) continue; seen.add(r.kind); d.append(gel('p',{},gel('b',{textContent:(['place','hardway'].includes(r.kind)?r.label.replace(/ \d+$/,'')+' bets':r.label)+(r.unit>1?' (units of '+r.unit+')':'')+': '}),r.help)); } GP.append(d); } }
  const tb=gel('table'), body=gel('tbody'); tb.append(gel('thead',{},gel('tr',{},gel('th',{textContent:'Player'}),gel('th',{textContent:'Bankroll'}),gel('th',{textContent:'On the table'}))));
  S.players.forEach((nm,p)=>{ const cur=p===st.player&&!over, tr=gel('tr'), on=st.bets.filter(b=>b.player===p).reduce((a,b)=>a+b.amount,0); tr.append(gel('td',{textContent:nm,className:cur?'cur':''}),gel('td',{textContent:String(st.bankrolls[p]),className:cur?'cur':''}),gel('td',{textContent:on?String(on):'',className:cur?'cur':''})); body.append(tr); });
  tb.append(body); GP.append(tb); }
function turnInfo(S,st){ const sm=rollSum(st), id=game.id, rd=(sm!=null?'Total '+sm+' · ':'')+(st.rounds?'Round '+st.round+' of '+st.rounds+' · ':'');
  if(id==='shutbox') return rd+'open tiles add up to '+st.openSum+' · lower wins';
  if(id==='shipcaptain') return rd+'roll '+Math.max(st.rollsUsed,0)+' of 3 · cargo '+st.cargo+(st.lock?' · '+['ship','captain','crew'].filter(k=>st.lock[k]!=null).join(', '):'');
  if(id==='bunco') return rd+'this turn '+(st.turnTotal||0);
  return 'Turn total '+st.turnTotal+' · first to '+st.target+(st.finalRound?' · final round':''); }
function gameCloseTiles(tiles){ const r=GAMES.act(game.state,{type:'score',tiles:[...tiles].sort((a,b)=>a-b)}); if(!r.ok){ gameMsg=r.error; renderGame(); return; } game.state=r.state; gtiles.clear(); gameMsg=''; clearHolds(); gameSync(); renderGame(); }
/* Dreidel game UI (prototype): the pot, each player's gelt (out players struck through), whose turn, and the letter just spun with what it did. Events come from games/dreidel.js. */
function dreidelLine(ev,S){ const sp=ev.find(e=>e.type==='spun'); if(!sp) return ''; const who=S.players[sp.player], v=DREIDEL_NAMES.indexOf(sp.face)+1, L=DREIDEL_LETTERS[v-1]+' '+sp.face+': ';
  const took=ev.find(e=>e.type==='took'), paid=ev.find(e=>e.type==='paid'), out=ev.filter(e=>e.type==='out'), ante=ev.find(e=>e.type==='ante');
  let t=sp.face==='nun'?who+' gets nothing':took?who+' takes '+took.gelt+(took.half?' (half the pot)':' (the pot)'):paid?who+' puts one in':sp.face==='shin'?who+' has nothing to pay':'';
  if(ante&&ev.indexOf(ante)>ev.indexOf(sp)&&!ev.some(e=>e.type==='gameOver')) t+=' · everyone antes';
  if(out.length) t+=' · '+out.map(e=>S.players[e.player]+' is out').join(', ');
  if(ev.some(e=>e.type==='gameOver')) t+=' · game over';
  return L+t; }
function renderDreidel(S,st,over){
  const res=over?GAMES.result(S):null;
  const last=st.dice&&st.dice[0]?st.dice[0]:null, spun=last?DREIDEL_LETTERS[last-1]+' '+DREIDEL_NAMES[last-1]:'';
  if(over) GP.append(gel('div',{className:'gstat'},'Game over: '+res.winners.map(i=>S.players[i]).join(' & ')+' win'+(res.winners.length>1?'':'s')+' with '+res.ranking[0].total+' gelt',gel('small',{textContent:res.ranking.map(r=>r.name+' '+r.total).join(' · ')})));
  if(!over&&last){ const nm=gameMsg||'', lines=nm.split(' · '); GP.append(gel('div',{className:'drd-last','data-face':DREIDEL_NAMES[last-1]},gel('div',{className:'drd-glyph',textContent:DREIDEL_LETTERS[last-1]}),gel('div',{className:'drd-what'},gel('b',{textContent:DREIDEL_NAMES[last-1]}),gel('span',{textContent:lines[0].replace(/^[^:]*: /,'')||''}),...(lines.length>1?[gel('small',{textContent:lines.slice(1).join(' · ')})]:[])))); }   // the result of the last spin, big, at the top of the score area
  if(over) {} else GP.append(gel('div',{className:'gstat'},((last?'':gameMsg)||((S.players.length>1?S.players[st.player]+': ':'')+'spin the dreidel')),gel('small',{textContent:'Pot '+st.pot+' · '+S.players[st.player]+' to spin'+(last?' · last spun '+spun:'')+' · spin '+(st.spins+1)})));
  const tb=gel('table'), body=gel('tbody'); tb.append(gel('thead',{},gel('tr',{},gel('th',{textContent:'Player'}),gel('th',{textContent:'Gelt'}))));
  S.players.forEach((nm,p)=>{ const cur=p===st.player&&!over, out=st.out[p], tr=gel('tr'); tr.append(gel('td',{textContent:nm+(out?' (out)':''),className:(cur?'cur':'')+(out?' out':'')}),gel('td',{textContent:String(st.gelt[p]),className:cur?'cur':''})); if(out) tr.style.opacity='.5'; body.append(tr); });
  body.append(gel('tr',{className:'tot'},gel('td',{textContent:'Pot'}),gel('td',{textContent:String(st.pot)}))); tb.append(body); GP.append(tb); }
function renderTurn(S,st,over){
  const res=over?GAMES.result(S):null, farkle=game.id==='farkle', sug=farkle?GAMES.suggest(S):[];
  if(over) GP.append(gel('div',{className:'gstat'},'Game over: '+res.winners.map(i=>S.players[i]).join(' & ')+' win'+(res.winners.length>1?'':'s')+' with '+res.ranking[0].total,gel('small',{textContent:res.ranking.map(r=>r.name+' '+r.total).join(' · ')})));
  else GP.append(gel('div',{className:'gstat'},(S.players.length>1?S.players[st.player]+': ':'')+(st.message||'').replace(S.players[st.player]+': ',''),gel('small',{textContent:turnInfo(S,st)+(gameMsg?' · '+gameMsg:'')})));
  if(!over){
    if(game.id==='shutbox'){ const tg=gel('div',{className:'tiles'}); st.tiles.forEach((open,k)=>{ const n=k+1; tg.append(gel('button',{type:'button',className:'tile'+(open?'':' shut')+(gtiles.has(n)?' sel':''),textContent:String(n),disabled:!open||!st.canScore,ariaPressed:String(gtiles.has(n)),onclick:()=>{ if(gtiles.has(n)) gtiles.delete(n); else gtiles.add(n); renderGame(); }})); }); GP.append(tg);
      if(st.canScore){ const sum=[...gtiles].reduce((a,b)=>a+b,0), tot=st.dice?st.dice.reduce((a,b)=>a+b,0):0; GP.append(gel('div',{className:'row'},gel('button',{type:'button',textContent:gtiles.size?'Close '+[...gtiles].sort((a,b)=>a-b).join('+')+' = '+sum+' (need '+tot+')':'Pick tiles that add to '+tot,disabled:!gtiles.size,onclick:()=>gameCloseTiles(gtiles)})));
        const sg=GAMES.suggest(S); if(gprefs.suggest&&sg.length){ const box=gel('div',{className:'sugs'}); for(const r of sg) box.append(gel('button',{type:'button',className:r.best?'best':'',textContent:r.label,onclick:()=>gameCloseTiles(r.tiles)})); GP.append(box); } } }
    if(farkle&&st.canScore){ 
      if(gprefs.suggest&&sug.length){ const box=gel('div',{className:'sugs'}); for(const r of sug) box.append(gel('button',{type:'button',className:r.best?'best':'',textContent:r.label+' = '+r.points,onclick:()=>gameSetAside(r.slots)})); GP.append(box); } } }
  const tb=gel('table'), body=gel('tbody'); tb.append(gel('thead',{},gel('tr',{},gel('th',{textContent:'Player'}),gel('th',{textContent:game.id==='farkle'||game.id==='pig'?'Banked':'Score'}))));
  S.players.forEach((nm,p)=>{ const cur=p===st.player&&!over, tr=gel('tr'); tr.append(gel('td',{textContent:nm,className:cur?'cur':''}),gel('td',{textContent:String(st.scores[p]),className:cur?'cur':''})); body.append(tr); });
  tb.append(body); GP.append(tb); }
document.addEventListener('pd-open-games',()=>{ if(game){ game.setup=true; } if(roomNow()==='design') goPlay(); paneAuto=true; renderGame(); });   // the Games tab belongs to the Play room
{ const want=new URLSearchParams(location.search).get('game')||window.__PD_AUTOGAME; if(want&&keptGames().some(g=>g.id===want)){ gprefs.gameId=want; document.dispatchEvent(new CustomEvent('pd-open-games')); } }   // ?game=story opens the Games setup on that game (the shared artifact sets __PD_AUTOGAME)
window.__pd={rigFaces:a=>{ rigQ.push(Array.isArray(a)&&Array.isArray(a[0])?a[0]:a); if(Array.isArray(a)&&Array.isArray(a[0])) for(const x of a.slice(1)) rigQ.push(x); },captureUi,applyUi,debugInfo,rec:recorder,resolveTarget,targetFor,decodeDebugInfo:decodeBlob,logText,bagFileJSON,charOps:chars.ops,chars,sheetRoll,matDie,matRoll,export3mf:async(o={})=>{ const r=await run3mf({index:0,...o},exportCtx); return {b64:stlBase64(r.bytes),filename:r.filename,count:r.count,objects:r.objects,warnings:r.warnings,items:r.items}; }, exportSolid:async(o={})=>{ const r=await runExport({index:0,...o},exportCtx); return {stats:r.stats,warnings:r.warnings,filename:r.filename,note:r.note,stl:o.stl?stlBase64(r.stl):undefined}; },
  poseDown(i,fi){ const d=dice[i], b=bodies[i], q=new THREE.Quaternion().setFromUnitVectors(d.faces[fi].n.clone().normalize(),new THREE.Vector3(0,-1,0)); b.quaternion.set(q.x,q.y,q.z,q.w); b.velocity.set(0,0,0); b.angularVelocity.set(0,0,0); b.position.x=0; b.position.z=0; },   // test/screenshot hook: rest die i on face fi (outward normal down)
  resetUiState, setGravity, gravityY, get worldGravityY(){ return world?world.gravity.y:null; }, gravFromPos, gravToPos, GRAV:{LO:GRAV_LO,HI:GRAV_HI,DEF:GRAV_DEF,REAL:GRAV_REAL,OLD:GRAV_OLD,U_PER_M:GRAV_U_PER_M},get faceFixes(){return faceFixes;}, faceCheck, nudgeDie(i){ const d=dice[i], b=bodies[i], cur=readResult()[i].label; const f=d.faces.find((f,k)=>d.labs[k]!==cur); const q=new THREE.Quaternion().setFromUnitVectors(f.n.clone().normalize(),new THREE.Vector3(0,d.faces.length===4?-1:1,0)); b.quaternion.set(q.x,q.y,q.z,q.w); b.velocity.set(0,0,0); b.angularVelocity.set(0,0,0); },   // test hook: turn a settled die onto another face
  engineVersion:ENGINE_VERSION, backToSheet, rerollLeans, debugCtl:dbgApi, SHAPES, variantList, canonShape, registerRound, corruptFace(i,v){ recFaces[i]=v; }, get recFaces(){return recFaces;},get gprefs(){return gprefs;},renderGame,ROLL_DROP,flickVel,startRoll,COIN_FLIP,coinFlipSpin,isCoin,flickLiftK,flickDepthFrac,flickLaunchVy,flickSpinScale,get rollHalf(){return rollHalf;},get rollWall(){return rollWall;},RING_COLORS,state,dockRoll,uScale:U.uScale,holdTop,get topBlend(){return topBlend;},get camera(){return camera;},key,BASE_KEY,SHAPES,SUBSTRATES,STONES,FONTS,views,orbit,canvas:cv,rig,fx,triggerFx,updateFx,rerollLeans,TABLE_Y,
  keepSum,applyReroll,fmtNotation,initOps,lookupTable,logText,designToJSON,loadDesign,parseBag,importBag,bagToJSON,bagFileJSON,bagOps,setOps,renderLog,botStep,botPump,gviewer,dieChip,renderDesignPicture,PIC_Q,picGear,picDie,bagActivate:activate,isModified,get bag(){return bag;},save,updateThumbs,get thumbs(){return thumbs;},get thumbBusy(){return thumbBusy;},get camBlend(){return camBlend;}, set camBlend(v){ camBlend=v; topBlend=0; table.visible=v>.01; table.material.opacity=v; },thumbKey,randomize,buildDice,applyLook,startRoll,exitRoll,undo,redo,snapshot,checkpoint,parseNotation,exportImage,setSubstrate,setStone,ensurePalette,setFull,setShake,
  get dice(){return dice;}, get rollFit(){return rollFit;}, set rollFit(v){ rollFit=v; }, get camManual(){return camManual;}, set camManual(v){ camManual=v; }, get settledNow(){return settled;}, get rerollPhase(){return rerollPhase;}, get leans(){return [...leanDice];}, get voidLog(){return voidLog;}, get restLog(){return restLog;}, faceMargin:(i,k)=>faceMargin(dice[i],k), stab:i=>bodyStab(i), unstable:i=>unstable(i), get rrPending(){return rrPend?[...rrPend.idx]:null;}, get rrManual(){return !!(rrPend&&rrPend.manual);}, get rrRingCount(){return rrRings.length;}, get rrOrig(){return [...rrOrig];}, rerollNow:()=>fireReroll(), cockDie(i){ const b=bodies[i]; b.type=2; b.velocity.set(0,0,0); b.angularVelocity.set(0,0,0); b.position.y=TABLE_Y+3; leanDice=bodies.map((_,j)=>!!leanDice[j]||j===i); showLeans(); },   /* test hook: a die held in the air counts as leaning, so the lean chip and ring can be driven without waiting for a lucky roll */ rerollLeansNow:()=>rerollLeans(), simSteps, settleRoll(maxSteps=1500){ simSteps(maxSteps); for(let g=0;rrPend&&!rrPend.manual&&g<4;g++){ fireReroll(); simSteps(maxSteps); } }, finishRoll, drift(n){ for(let i=0;i<n;i++){ tuneSolver(); world.step(1/60); if(settled&&leanRings.length) refreshLeans(); } },   // what the live loop does after a roll has settled
  get held(){return [...held];}, reskinDie, dieMenu, dieScreen, crapsCallout, get heldPose(){return heldPose;}, get faces(){ return readResult().map(p=>p.label); }, get restoring(){return !!restoring;}, get restoreTries(){return restoreTries;}, GAMES, get game(){return game;}, startGame, endGame, gameScore, openGames(){ document.dispatchEvent(new CustomEvent('pd-open-games')); }, markLean(i){ leanDice[i]=true; showLeans(); updateHoldUI(); }, RING_COLORS, get holdRingsVisible(){return holdRings.filter(m=>m.visible).length;}, get leanRingCount(){return leanRings.length;}, bodyScreen(i){ const b=bodies[i].position, v=new THREE.Vector3(b.x,b.y,b.z).project(camera), r=cv.getBoundingClientRect(); return {x:r.left+(v.x+1)/2*r.width, y:r.top+(1-v.y)/2*r.height}; }, toggleHold, clearHolds, pickDie, get holdRings(){return holdRings.length;},
  get rollT(){return rollT;}, set rollT(v){ rollT=v; }, step(n=1){ simSteps(n); }, get bodies(){return bodies;}, get rolling(){return rolling;}, get placed(){return placed;}, get settled(){return settled;}, set settled(v){ settled=v; }, get dragging(){return dragging;}, get history(){return {idx:hIdx,length:history.length};},
  pause(){ renderer.setAnimationLoop(null); }, resume(){ clock.getDelta(); renderer.setAnimationLoop(loop); },
  renderOnce(dt=0){ camBlend=rolling?1:0; loop(0,dt); },                                  // one frame with the camera fully in the current view and no time passing
  setView({az,el,zoom}={}){ if(az!=null) orbit.az=az; if(el!=null) orbit.el=el; if(zoom!=null) state[rolling?'rollZoom':'zoom']=zoom; },
  simRoll({maxSteps=1500,rerolls=0,flick=null}={}){ startRoll(); simSteps(maxSteps); if(flick){ startRoll(true,false,flickVel(flick.dx,flick.dy,flick.ms)); simSteps(maxSteps); }   /* flick {dx,dy,ms}: after the first settle, throw again through the real gesture path (flickVel -> startRoll(launch,vel)); a mouse drag-release is the same call */ for(let g=0;rrPend&&!rrPend.manual&&g<4;g++){ fireReroll(); simSteps(maxSteps); }   /* PD-212: an automatic reroll is part of the roll: the ring time is skipped, the re-throw settles before simRoll returns; a manual one waits for rerollNow() */
    const firstLeans=leanDice.filter(Boolean).length; let rr=0;   // the whole roll in fixed 1/60 s steps, synchronously
    for(;rr<rerolls&&leanDice.some(Boolean);rr++){ rerollLeans(); simSteps(maxSteps); }
    dice.forEach((d,i)=>{d.mesh.position.copy(bodies[i].position); d.mesh.quaternion.copy(bodies[i].quaternion);});
    return {settled,simT:rollT,firstLeans,pendingReroll:rrPend?[...rrPend.idx]:[],rerolls:rr,leans:leanDice.filter(Boolean).length,freeTries,rollHalf:{...rollHalf},rollWall:rollWall?{...rollWall}:null,tableY:TABLE_Y,result:$('result').textContent,main:$('result').firstChild?.textContent??'',
      dice:settled?readResult().map((p,i)=>({name:dice[i].name,label:p.label,flat:p.flat,pos:bodies[i].position.toArray()})):[]}; },
  reseed(n){ rng=mulberry32(n); rollOrderNo=0; },                                                    // restart the app RNG without a reload (shared-page tests)
  memory(){ return {...renderer.info.memory, programs:(renderer.info.programs||[]).length, calls:renderer.info.render.calls, triangles:renderer.info.render.triangles}; }, buildDice, makeAtlas, get sfx(){ return sfx; }, audioInit, SB, playImpactNow, makeLimiter, hardnessFor, MAT_HARD, ringFor, RING, GLASS_FM, makeSpatial, rollTick, setSoundBackend, get soundBackend(){ return sfx.bk; }};
/* UI position (docs/design/replay-and-audit.md): captureUi() reads where the user is (room, pane, sheet, open panels, scroll); applyUi(spec) puts a page there by clicking what a player would. The deep links below and the debug-info blob share the one spec shape. */
function captureUi(){ const sh=!$('bagsheet').hidden, subb=document.querySelector('#charlist .ch-subtab.on'), pt=document.querySelector('#paneltabs [data-pane][aria-selected="true"]'), rb=document.getElementById('chrestbox');
  const open=[]; if(window.__help&&window.__help.isOpen) open.push('help'); if(rb&&!rb.hidden) open.push('restbox');
  const scroll={}; for(const id of ['charlist','logpanel']){ const e=document.getElementById(id); if(e&&e.scrollTop) scroll[id]=Math.round(e.scrollTop); }
  const paneSheet=!sh&&$('sheetpane')&&!$('sheetpane').hidden&&$('sheetpane').contains($('charlist'));
  return { room:roomNow(), pane:pt?pt.dataset.pane:null, sheet:{ open:sh, tab:sheetTab, char:(paneSheet&&bag.active&&bag.active.character)||chars.view.id||null, view:chars.view.mode||null, sub:subb?subb.textContent.trim().replace(/\s*\d+$/,'').toLowerCase():null, height:paneSheet?sheetH:null }, open, scroll, dock:{ notation:state.notation, secret:!!secretArmed } }; }
function applyUi(spec,done){ spec=spec||{}; const o=chars.ops;
  if(spec.room==='design'&&roomNow()!=='design') $('back').click(); if(spec.room==='play'&&roomNow()!=='play') $('roll').click();
  if(spec.pane){ const t=document.querySelector(`#paneltabs [data-pane="${spec.pane}"]`); if(t) t.click(); if(spec.pane==='log'&&typeof renderLog==='function') renderLog(); }
  const sh=spec.sheet, openSet=new Set(spec.open||[]); if(openSet.has('help')&&window.__help) window.__help.open();
  if(!(sh&&sh.char!=null&&(sh.open||sh.height))){ if(sh&&sh.open===false&&!$('bagsheet').hidden) closeSheet(); if(done) done(true); return; }
  /* a saved bag can be slower than 500 ms and the sheet tab or scroll can be reset after the first try, so retry a few times until the sheet shows the character and the rest panel is on screen */
  const want=sh.char, vw=sh.view||'sheet', toBag=vw==='edit'||(sh.sub==='notes'||sh.sub==='log'); let tries=0, subDone=!sh.sub;
  const land=()=>{ const L=o.list(), c=L.find(x=>x.id===want)||L.find(x=>x.name.toLowerCase()===String(want).toLowerCase())||L[+want-1]; if(!c) return false;
    const host=toBag?$('bagsheet'):$('sheetpane');
    const shown=!host.hidden&&(toBag?sheetTab===(sh.tab||'characters'):true)&&document.getElementById('charlist')&&host.contains($('charlist'))&&document.querySelector('#charlist .ch-sheet,#charlist .ch-subtab');
    if(!shown){ if(toBag){ sheetTab=sh.tab||'characters'; openSheet(); chars.go(vw==='edit'?'edit':'sheet',c.id); }
      else{ if(!$('bagsheet').hidden) closeSheet(); selectChar(c.id); if(roomNow()!=='play') $('roll').click(); sheetH=sh.height==='strip'?'strip':'panel'; setPane('sheet'); chars.go('sheet',c.id); } }
    if(!subDone){ const b0=[...document.querySelectorAll('#charlist .ch-subtab')].find(x=>x.textContent.trim().toLowerCase().startsWith(sh.sub)); if(b0){ b0.click(); subDone=true; } }
    if(openSet.has('restbox')){ const b=document.getElementById('chlong'), bx=document.getElementById('chrestbox'); if(b&&(!bx||bx.hidden)) b.click(); const bx2=document.getElementById('chrestbox'); if(bx2&&!bx2.hidden){ const sc=()=>{ try{ bx2.scrollIntoView({block:'center'}); }catch{} }; sc(); for(const ms of [120,400,900,1800]) setTimeout(sc,ms); return true; }   /* setPane's next-frame scroll-to-top must not win */ return false; }
    return !!shown&&subDone; };
  const tick=()=>{ let ok=false; try{ ok=land(); }catch(e){ console.warn('applyUi',e); } if(!ok&&++tries<12) setTimeout(tick,500); else if(done) done(ok); }; tick(); }
/* Deep links (owner 2026-12-12): ?room=play|design  ?char=<name, id or 1-based number>  &view=items|notes|log|edit|rest  ?pane=table|games|log  ?demo=wizard|dm. They only click the controls a player would, once the page is up; ?demo seeds an obviously named sample (Demo Wizard, or three tracker rows and an attack in the log) so a review link has something to show. Not saved unless you act on it. */
{ const q=new URLSearchParams(location.search), room=q.get('room'), ch=q.get('char'), vw=q.get('view'), pane=q.get('pane'), demo=q.get('demo');
  if((FRESH_VISITOR||HAS_TABLE)&&!room&&!ch&&!vw&&!pane&&!demo&&(!navigator.webdriver||q.has('freshplay'))) setTimeout(()=>{ try{ if(roomNow()!=='play') $('roll').click(); /* the table starts from the Start game button, never by itself (owner 2026-12-20) */ }catch(e){ console.warn('fresh visitor',e); } },600);
  if(room||ch||vw||pane||demo) setTimeout(()=>{ try{
    const o=chars.ops, clickSub=t=>{ const b=[...document.querySelectorAll('#charlist .ch-subtab')].find(x=>x.textContent.trim().toLowerCase().startsWith(t)); if(b) b.click(); };
    if(demo==='wizard'&&!o.list().some(c=>c.name==='Demo Wizard')){ const id=o.create('Demo Wizard'); o.edit(id,{class:'Wizard',species:'Elf',level:3,hitDie:6,hp:{max:14,cur:6}}); o.castSpell(id,1,'Magic Missile'); o.castSpell(id,2,'Scorching Ray'); }
    if(demo==='dm'&&!(bag.init&&bag.init.rows&&bag.init.rows.some(r=>r.name==='Orc'))){ bag.init={round:1,turn:0,rows:[{name:'Goblin',total:12,kind:'npc',ac:13,cover:50},{name:'Orc',total:8,kind:'npc',ac:12,cover:100},{name:'Imp',total:5,kind:'npc',ac:10,cover:75,conds:['Prone']}]}; bag.log.push({ts:Date.now(),notation:'d20+5',label:'Longsword attack',total:'15',detail:'',items:[{sides:20,text:'1d20: 10'}]}); save(); }
    const sub=vw&&vw!=='edit'&&vw!=='rest'?vw:null, want=ch||(demo==='wizard'?'Demo Wizard':null);
    applyUi({ room: room==='design'||(room==null&&ch==null&&!pane&&!demo)?'design':(room==='play'||pane||demo==='dm'?'play':null), pane: pane||(demo==='dm'?'log':null),
      sheet: want?{ open:true, tab:'characters', char:want, view:vw==='edit'?'edit':'sheet', sub, height:'panel' }:null, open: vw==='rest'?['restbox']:[] });
  }catch(e){ console.warn('deep link',e); } },500); }

/* PD-307 hooks for the 5.1 table and map (docs in src/hooks.js). All plain data in, plain data out. */
const monsterByName=n=>{ const t=String(n||'').trim().toLowerCase(); for(const p of allPacks()) for(const m of p.monsters||[]) if(String(m.name).toLowerCase()===t) return m; return null; };
const lastRoll=before=>{ const e=bag.log.length>before?bag.log[bag.log.length-1]:null; return e?{ok:true,total:+e.total,detail:e.detail,label:e.label||e.set||'',nat20:nat20(e.detail),nat1:naturalD20(e)!==null?naturalD20(e)===1:/^\d*d20[^:]*: 1\b/.test(String(e.detail))}:{ok:false}; };
window.__pd.nextTurn=()=>{ initOps.next(); try{ renderLog(); }catch(e){} return window.__pd.trackerRows(); };   // H4: step the tracker (also fires the pd:turn event)
window.__pd.handsOf=(cid,o)=>handsView(chars.ops.find(cid),packRef(),o).items;   // PD-365: what is in hand: [{id,name,state,need,kind,key,...}]
window.__pd.defenseOf=cid=>{ const c=chars.ops.find(cid); if(!c) return null; const five=!c.system||c.system==='5e', a=five?acOf(c,packRef()):null; return {ac:a?a.ac:c.ac,speed:speedOf(c)+(five&&!Number.isInteger(c.speed)?speedBonusOf(c,packRef()).bonus:0)}; };   // the table's card shows the same AC and speed as the sheet
window.__pd.attacksOf=cid=>hookAttacksOf(chars.ops.find(cid),packRef());   // H2: [{key,label,bonus,ranged,reach,damageKey}]
window.__pd.dropUndo=()=>{ lastCommit=null; hideUndo(); hideCastBar(); };   // the table drops the sheet's Undo when it replaces the state under it (Start over, Restore) and after a bot's roll: a stale Undo would put old characters, log and tracker back
window.__pd.refreshSheet=()=>{ const box=$('charlist'), f=document.activeElement; if(!box||!box.querySelector('.ch-subtab')||(f&&box.contains(f)&&/^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName)&&f.type!=='checkbox')) return false; try{ chars.render(); }catch(e){} return true; };   // PD-370: the table changed the character (a weapon drawn, dropped): the open sheet follows
window.__pd.rollAttack=(cid,key,o={})=>{ const b=bag.log.length, c=(o.dis||o.adv)&&chars.ops.find(cid); if(c) chars.ops.edit(cid,{active:{...(c.active||{}),...(o.dis?{dis:true}:{}),...(o.adv?{adv:true}:{})}});   /* the switch clears after the roll that used it, and cancels against advantage */ if(o.crit){ const cc=chars.ops.find(cid); if(cc) chars.ops.edit(cid,{active:{...(cc.active||{}),['crit:'+key]:true}}); }   /* P22-1: a critical the table knows of (a paralyzed target); the same switch a natural 20 sets, so it never doubles twice */
  if(!sheetRoll(cid,key,'quick',o)) return {ok:false,error:'no such attack or no character'}; const r={key,...lastRoll(b)}; window.__pd.dropUndo(); return r; };   // H1: the normal roll pipeline (switches, crit arming, log)
/* PD-436: a bot playing on a device with nobody else at the table throws real dice on the mat; the turn waits for them to land. Where the mat cannot be seen (hidden tab, a phone with the table up) or the person has dice out, the roll is made at once, as before. */
const canThrow=()=>{ let v=null; try{ v=localStorage.getItem('pd.table.botdice'); }catch(e){} const pk=$('pickup'); return v!=='0'&&(v==='1'||!navigator.webdriver)&&!document.hidden&&roomNow()==='play'&&!gameRun()&&!(rolling&&!settled)&&!(rollCtx&&placed&&pk&&!pk.hidden)&&(innerWidth>840||!document.body.classList.contains('tableopen')); };
window.__pd.throwAttack=(cid,key,o={})=>{ if(!canThrow()) return Promise.resolve(window.__pd.rollAttack(cid,key,o));
  const on={...(o.dis?{dis:true}:{}),...(o.adv?{adv:true}:{}),...(o.crit?{['crit:'+key]:true}:{})}, c=Object.keys(on).length&&chars.ops.find(cid); if(c) chars.ops.edit(cid,{active:{...(c.active||{}),...on}});
  const t0=Date.now(); if(!sheetRoll(cid,key,'mat',o)) return Promise.resolve({ok:false,error:'no such attack or no character'});
  const cx=rollCtx; cx.quiet=true; { const pk=$('pickup'); if(pk) pk.hidden=true; } startRoll();
  return new Promise(res=>{ const done=r=>{ clearInterval(iv); window.__pd.dropUndo(); setTimeout(()=>res({key,...r}),900); };   /* a moment to read the dice */
    const iv=setInterval(()=>{ const e=[...bag.log].reverse().find(x=>x.ts>=t0&&x.character===cid&&x.notation===cx.notation&&x.total!=='');
      if(e) done({ok:true,total:+e.total,detail:e.detail,label:e.label||e.set||'',nat20:nat20(e.detail),nat1:naturalD20(e)!==null?naturalD20(e)===1:/^\d*d20[^:]*: 1\b/.test(String(e.detail))});
      else if(Date.now()-t0>12000||rollCtx!==cx) done({ok:false}); },100); }); };
/* PD-450: loose dice for the table (the scene tables), thrown like a bot's attack; the caller reads the faces. Not ok where the mat cannot be seen: the caller rolls at once. */
window.__pd.throwDice=(notation,label)=>{ if(!canThrow()||parseNotation(notation).error) return Promise.resolve({ok:false});
  const t0=Date.now(), prev=pendingPrev(); checkpoint(); rollCtx={label,character:undefined,key:'table',tags:[],notes:[],notation,prev,quiet:true}; state.notation=notation; state.shape='custom'; bag.active.set=null; rollSetId=null; closeSheet(); buildDice(); syncUI(); save(); startRoll(); const cx=rollCtx;
  return new Promise(res=>{ const iv=setInterval(()=>{ const e=[...bag.log].reverse().find(x=>x.ts>=t0&&x.set===label&&x.notation===notation&&x.total!=='');
    if(e){ clearInterval(iv); const faces={}; for(const it of e.items||[]){ const v=String(it.text||'').split(':').slice(1).join(':').match(/\d+/g); if(it.sides&&v) (faces[it.sides]=faces[it.sides]||[]).push(...v.map(Number)); } setTimeout(()=>res({ok:true,faces}),900); }
    else if(Date.now()-t0>12000||rollCtx!==cx){ clearInterval(iv); res({ok:false}); } },100); }); };
window.__pd.randomCharacter=async opts=>{ const cr=await import('./creator.js'), rng=Math.random, leans=Object.keys(cr.LEANINGS), q=cr.quickCharacter(rng,{system:'5e',leaning:(opts&&opts.leaning)||leans[Math.floor(rng()*leans.length)],class:opts&&opts.class,level:(opts&&opts.level)||1,scores:opts&&opts.class?cr.arrayForClass(opts.class):null}), id=chars.ops.create(q.patch.name); chars.ops.edit(id,{...q.patch,...(opts&&opts.temporary?{temporary:opts.temporary}:{})});   /* PD-451: class, level and the temporary mark */ save(); try{ renderBag(); }catch{} return id; };   // PD-334/342: a quick random 5e character in the bag
window.__pd.setPublic=(id,on)=>{ const r=chars.ops.edit(id,{public:on?true:undefined}); save(); return r.ok; };   // PD-332: the bag flag: shared automatically when its owner joins a table
window.__pd.newCharacter=()=>new Promise(res=>{ const id=chars.ops.create('New character','5e'); sheetTab='characters'; try{ localStorage.setItem(SHEETTAB_KEY,'characters'); }catch{} openSheet(); chars.go('create',id); const t=setInterval(()=>{ if($('bagsheet').hidden){ clearInterval(t); const c=chars.ops.find(id); res(c&&c.class?id:(c?id:null)); } },400); });   // PD-332: the creator round trip: opens the bag's creator, resolves with the new id when the sheet closes
window.__pd.savedMaps=()=>(bag.maps||[]).map(m=>({...m}));   // PD-342 E2: maps saved in the bag
window.__pd.saveMap=(name,rec)=>{ if(!rec||typeof rec.enc!=='string') return null; bag.maps=bag.maps||[]; const nm=String(name||rec.label||'Map').slice(0,40), cur=bag.maps.find(m=>m.name===nm), id=cur?cur.id:('map-'+Date.now().toString(36)), o={id,name:nm,enc:rec.enc,unrevealed:rec.unrevealed||[],secret:rec.secret||[],lockDc:rec.lockDc,lockDcs:rec.lockDcs,entries:rec.entries}; if(cur) Object.assign(cur,o); else bag.maps.push(o); save(); return id; };
window.__pd.deleteMap=id=>{ bag.maps=(bag.maps||[]).filter(m=>m.id!==id); save(); };
window.__pd.healFor=cid=>{ const c=chars.ops.find(cid); if(!c) return {kind:'none'}; return hasSlots(c)?{kind:'slot',left:slotsLeft(c).reduce((a,b)=>a+b,0)}:{kind:'standin'}; };   // PD-342: where a support bot's heal comes from
window.__pd.spellsOf=cid=>{ const c=chars.ops.find(cid); return c?spellsReady(c,packRef(),poolsOf(c)):[]; };   // PD-413: the palette
window.__pd.castNow=(cid,id,at)=>{ const s=window.__pd.spellsOf(cid).find(x=>x.id===id); if(!s) return {ok:false,error:'That spell is not ready.'}; if(s.innate?s.left<1:s.level>0&&!s.slots.length) return {ok:false,error:`No slot left for ${s.name}.`}; const lv=s.innate||(s.level?(s.slots.includes(at)?at:s.slots[0]):0); if(!castFromList(cid,id,s.name,{at:s.innate?undefined:lv||undefined,table:true})) return {ok:false,error:`${s.name} could not be cast.`}; window.__pd.dropUndo(); return {ok:true,level:lv}; };
window.__pd.castHeal=cid=>{ const r=chars.ops.castSpell(cid,1,'Cure Wounds'); return r&&!r.none?{ok:true,level:r.level}:{ok:false}; };
window.__pd.healChar=(cid,n)=>{ const r=chars.ops.hp(cid,'heal',n); return !!(r&&r.ok); };
const potionOf=cid=>{ const c=chars.ops.find(cid); return c&&(c.items||[]).find(i=>/healing/i.test(i.name)&&!(i.uses===0)); };
window.__pd.castWord=cid=>{ const r=chars.ops.castSpell(cid,1,'Healing Word'); return r&&!r.none?{ok:true,level:r.level}:{ok:false}; };   // PD-344: a bonus-action heal at range
window.__pd.giveAwayPotion=cid=>{ const it=potionOf(cid); if(!it||typeof it.uses!=='number'||it.uses<1) return {ok:false}; const c=chars.ops.find(cid), r=chars.ops.edit(cid,{items:c.items.map(i=>i.id===it.id?{...i,uses:i.uses-1}:i)}); save(); return {ok:!!(r&&r.ok)}; };   // a potion handed to someone else: spends a use without healing its owner
window.__pd.hasPotion=cid=>!!potionOf(cid);
window.__pd.drinkPotion=cid=>{ const it=potionOf(cid); if(!it) return {ok:false}; const r=chars.ops.useItem(cid,it.id); save(); return {ok:!!(r&&r.ok)}; };
window.__pd.showSheet=(id,view='sheet')=>{ if(!bag||!chars.ops.find(id)) return false; if(!$('bagsheet').hidden) closeSheet(); lookup=null; selectChar(id); if(chars.go) chars.go('sheet',id); if(roomNow()==='design') goPlay(); if(document.body.classList.contains('full')) setFull(false); setPane('sheet'); if(phoneMQ.matches) setSheetH('panel'); syncStrip(); if(view!=='sheet'&&chars.go) chars.go(view,id); return true; };   // PD-435: a name clicked at the table
window.__pd.playAs=id=>{ if(!bag||bag.active.character===id||!chars.ops.find(id)||!$('bagsheet').hidden||rollCtx) return false; selectChar(id); if(chars.go&&$('sheetpane').contains($('charlist'))) chars.go('sheet',id); syncStrip(); return true; };   // R4-3: the table calls it when a turn starts
window.__pd.monsterPool=()=>allPacks().flatMap(p=>p.monsters||[]);   // PD-342 E2: every monster record, for scene population
window.__pd.monsterInfo=name=>monsterInfo(monsterByName(name),packRef());   // H3: size, speed in feet, ability mods, attacks with reach
window.__pd.damageFor=(target,amount,type,how)=>damageTaken(amount,type,resistancesOf(target&&target.cid?chars.ops.find(target.cid):monsterByName(target&&target.monster)),how||{});   // PD-368: {applied, why} after resistance, immunity or vulnerability
window.__pd.trackerRows=()=>{ const I=bag.init||{rows:[],turn:0,round:1}; return {round:I.round,turn:I.turn,rows:I.rows.map(r=>{ const m=r.kind!=='pc'&&!r.cid?monsterInfo(monsterByName(r.name)):null; return {name:r.name,total:r.total,kind:r.kind||null,cid:r.cid||null,hp:r.hp||null,ac:r.ac??(m?m.ac:null),dead:!!r.dead,size:m?m.size:null,speed:m?m.speed:null}; })}; };
/* H5: a saving throw for a character (by id: through the sheet, with every switch and feature) or a monster (by pack name: d20 + its ability modifier; the pack has no save proficiencies yet). opts: {dc, adv, dis} */
window.__pd.rollSave=(target,ability,opts={})=>{ const ab=String(ability||'').toLowerCase(), dc=Number.isFinite(+opts.dc)?+opts.dc:null;
  const c=chars.ops.find(target); if(c){ const b=bag.log.length; if(opts.adv||opts.dis) chars.ops.edit(c.id,{active:{...(c.active||{}),...(opts.adv?{adv:true}:{}),...(opts.dis?{dis:true}:{})}}); if(!sheetRoll(c.id,'save:'+ab,'quick',{why:opts.why})) return {ok:false,error:'no such save'}; const r=lastRoll(b); return {...r,name:c.name,ability:ab,dc,pass:dc===null||!r.ok?null:r.total>=dc}; }
  const m=monsterByName(target); if(!m) return {ok:false,error:'no such character or monster'}; const mod=saveModOf(m,ab); let a=rng()*20|0, b2=rng()*20|0; a+=1; b2+=1;
  const adv=!!opts.adv&&!opts.dis, dis=!!opts.dis&&!opts.adv, die=adv?Math.max(a,b2):dis?Math.min(a,b2):a, total=die+mod;
  const detail=`d20${adv?' adv':dis?' dis':''}: ${adv||dis?`${a}, ${b2} → ${die}`:die}${mod?` ${mod<0?'-':'+'} ${Math.abs(mod)}`:''} = ${total}`;
  addLog({set:`${m.name} ${ab.toUpperCase()} save`,notation:'d20',total,items:[{text:detail}],modText:'',quick:true}); try{ save(); renderLog(); }catch(e){}
  return {ok:true,name:m.name,ability:ab,total,die,mod,nat20:die===20,nat1:die===1,dc,pass:dc===null?null:total>=dc,detail}; };
/* H6: damage to several targets as one Undo step. items: [{target:{cid}|{row: name or index}, amount, type}]. The amount is final (a passed save is halved by the caller); resistance, vulnerability and immunity are applied here by type, then each target takes the normal damage path (temp HP, death tally, concentration, downed). A bad target is an error entry; the rest still apply. */
window.__pd.applyDamage=(items,opts={})=>{ const list=Array.isArray(items)?items:[], undo=[], results=[];
  for(const it of list){ const t=it&&it.target||{}, amount=Math.floor(+it.amount), res0={target:t};
    if(!Number.isFinite(amount)||amount<0){ results.push({...res0,ok:false,error:'amount must be a non-negative integer'}); continue; }
    const I=bag.init||{rows:[]}, row=t.row!==undefined?(typeof t.row==='number'?I.rows[t.row]:I.rows.find(r=>String(r.name).toLowerCase()===String(t.row).trim().toLowerCase())):null, c=t.cid?chars.ops.find(t.cid):(row&&rowChar(row))||null;
    if(!c&&!row){ results.push({...res0,ok:false,error:'no such character or tracker row'}); continue; }
    const hp0=c?rowHpOf({cid:c.id}):rowHpOf(row); if(!hp0){ results.push({...res0,ok:false,error:'this target has no HP'}); continue; }
    const {applied,why}=damageTaken(amount,it.type,resistancesOf(c||row)); let conc=null, ok=true, error;
    if(c){ const r=chars.ops.hp(c.id,'damage',applied); ok=r.ok; if(!ok) error=(r.errors||[]).join('; '); else conc=r.conc||null; if(ok) undo.push(()=>chars.ops.hp(c.id,'set',hp0.cur)); }
    else { const r=rowHp(row,'damage',applied); if(r.error){ ok=false; error=r.error; } else { initOps.patch(row,{hp:r.row.hp,dead:r.row.dead}); undo.push(()=>{ const b=rowHp(row,'set',hp0.cur); if(b.ok) initOps.patch(row,{hp:b.row.hp,dead:b.row.dead}); }); } }
    if(!ok){ results.push({...res0,ok:false,error}); continue; }
    const after=c?rowHpOf({cid:c.id}):rowHpOf(row), dead=c?!!(chars.ops.find(c.id).death&&chars.ops.find(c.id).death.dead):!!row.dead;
    results.push({target:t,ok:true,applied,why,hpAfter:after?after.cur:null,downed:!!after&&after.cur<=0,dead,concentrationCheck:conc}); }
  if(undo.length){ try{ save(); renderLog(); }catch(e){} offerUndo(`${opts.label||'Damage'}: ${results.filter(r=>r.ok).length} target${results.filter(r=>r.ok).length===1?'':'s'} hurt.`,()=>{ for(const u of undo.reverse()) u(); try{ save(); renderLog(); }catch(e){} }); }
  return {ok:results.length>0&&results.every(r=>r.ok),results}; };
/* H7: the area a character's spell covers, read from the spell text (shape, size in feet, save, caster DC, base damage); null if the sheet lacks the spell or it has no cone, line, sphere or cube. */
window.__pd.spellArea=(cid,spellName)=>{ const c=chars.ops.find(cid); if(!c) return null; const n=String(spellName||'').trim().toLowerCase(); if(!n) return null;
  const known=(c.items||[]).some(i=>String(i.name||'').toLowerCase().includes(n)); if(!known&&!(c.spells||[]).some(x=>String(x&&x.name||x).toLowerCase()===n)) return null;   /* the sheet has no spell list yet: a spell is an item (scroll, wand) named for it, or a name in c.spells */
  for(const p of allPacks()) for(const sp of p.spells||[]) if(String(sp.name).toLowerCase()===n) return spellAreaOf(sp,c); return null; };
window.__dice=window.__pd;   // old name
