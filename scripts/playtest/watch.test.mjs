// node scripts/playtest/watch.test.mjs: every check must catch its planted fault and stay quiet on a clean state
import { diffState, checkState } from './watch.mjs';
const s = (o={}) => ({pos:{'c:a':{x:1,y:1},'m:Wolf 1':{x:3,y:1,sz:2}},phase:'combat',round:1,turn:'c:a',order:['c:a','m:Wolf 1'],down:[],w:8,h:6,elog:['x'],feed:[],cards:{Vex:{hp:9,max:9,conds:[]}},foes:{'Wolf 1':11},conds:{},loot:[],staged:[],wire:'{}',text:'',...o});
const ok=(n,c)=>{ console.log(c ? 'ok  ' : 'FAIL', n); if (!c) process.exitCode = 1; };
ok('clean',checkState({dm:s()},{dm:s(),player:s()}).length===0);
ok('overlap 2x2',checkState({},{dm:s({pos:{'c:a':{x:4,y:2},'m:Wolf 1':{x:3,y:1,sz:2}}})})[0].includes('share'));
ok('leak on wire',checkState({},{dm:s({staged:['m:Wolf 2'],wire:'"m:Wolf 2"'})}).length===1);
ok('leak on screen',checkState({},{dm:s({staged:['m:Wolf 2']}),player:s({text:'Wolf 2'})}).length===1);
ok('met foe may be named',checkState({},{dm:s({staged:['m:Wolf 2'],wire:'"m:Wolf 2"'})},{},new Set(['m:Wolf 2'])).length===0);
ok('desync',checkState({},{dm:s(),player:s({turn:'m:Wolf 1'})})[0].includes('differ in turn'));
ok('hp',checkState({},{dm:s({cards:{Vex:{hp:12,max:9}}})}).length===1);
ok('dead fights',checkState({},{dm:s({foes:{'Wolf 1':0}})}).length===1);
ok('diff',JSON.stringify(diffState(s(),s({elog:['x','y'],foes:{'Wolf 1':4}})))==='["Wolf 1 HP 11 -> 4","event \\"y\\""]');
