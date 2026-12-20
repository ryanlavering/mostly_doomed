// PD-347: the encounter flow graph stays true to the code: every table op has a place in it, and the graph is connected.
import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { STAGES, STEPS, opsInFlow, stageNow, openSteps, stepsIn } from '../src/table/flow.js';
import { makeMap } from '../src/map/grid.js';

const opsInCode = () => {
  const dir = new URL('../src/table/', import.meta.url), out = new Set();
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js'))) for (const m of readFileSync(new URL(f, dir), 'utf8').matchAll(/case '(g\/[a-z]+)'/g)) out.add(m[1]);
  return out;
};

test('@quick every reducer op appears in some step of the flow, and every step op exists', () => {
  const code = opsInCode(), flow = opsInFlow();
  expect([...code].filter(o => !flow.has(o)), 'ops with no place in the flow (add a step to src/table/flow.js)').toEqual([]);
  expect([...flow].filter(o => !code.has(o)), 'flow ops the code does not have').toEqual([]);
});

test('@quick the graph is well formed: known stages and targets, every step reachable from entry', () => {
  const ids = new Set(STEPS.map(s => s.id)), stages = new Set(STAGES.map(s => s.id));
  expect(ids.size).toBe(STEPS.length);
  for (const s of STEPS) { expect(stages.has(s.stage), s.id).toBe(true); for (const n of s.then) expect(ids.has(n), `${s.id} -> ${n}`).toBe(true); }
  const seen = new Set(), todo = ['enter'];
  while (todo.length) { const id = todo.pop(); if (seen.has(id)) continue; seen.add(id); todo.push(...STEPS.find(s => s.id === id).then); }
  expect(STEPS.filter(s => !s.any_time && !seen.has(s.id)).map(s => s.id), 'unreachable steps').toEqual([]);
  for (const st of STAGES) expect(stepsIn(st.id).length, st.id).toBeGreaterThan(0);
});

test('@quick stageNow follows the table state, and openSteps narrows to what a person can do', () => {
  const g = { cards: {}, map: null, enc: null };
  expect(stageNow(g)).toBe('party');
  g.cards = { u: {} }; expect(stageNow(g), 'seating a character does not leave the party stage').toBe('party');
  g.map = makeMap(5, 5); expect(stageNow(g)).toBe('scene');
  g.enc = { phase: 'free', queue: [], report: null }; expect(stageNow(g)).toBe('explore');
  expect(openSteps(g, 'player').map(s => s.id)).toContain('queue-move');
  expect(openSteps(g, 'player').map(s => s.id)).not.toContain('release-move');
  expect(openSteps(g, 'dm').map(s => s.id)).toContain('release-move');
  g.enc = { phase: 'rolling', queue: [] }; expect(stageNow(g)).toBe('initiative');
  expect(openSteps(g, 'dm').map(s => s.id), 'the DM can roll for the rest').toContain('auto-init');
  expect(openSteps(g, 'player').map(s => s.id), 'a human rolls their own').toContain('roll-init');
  expect(openSteps(g, 'player').map(s => s.id)).not.toContain('auto-init');
  g.enc = { phase: 'combat', order: [], turn: 0 }; expect(stageNow(g)).toBe('combat');
  expect(openSteps(g, 'dm').map(s => s.id)).toContain('bot-turn');
  expect(openSteps(g, 'player').map(s => s.id), 'doors stay usable in combat').toContain('door');
  g.enc = { phase: 'free', queue: [], report: { rounds: 2 } }; expect(stageNow(g)).toBe('after');
  expect(openSteps(g, 'player').map(s => s.id), 'exploring stays open after a fight').toEqual(expect.arrayContaining(['queue-move', 'door', 'take-loot']));
  expect(openSteps(g, 'dm').map(s => s.id)).toEqual(expect.arrayContaining(['next-map', 'release-move', 'end-enc']));
});

test('@quick a system step is open only to the DM and only with a fallback; missing steps are never open', () => {
  const g = { cards: {}, map: makeMap(5, 5), enc: { phase: 'combat', order: [], turn: 0 } };
  for (const role of ['dm', 'player']) for (const s of openSteps(g, role)) {
    expect(s.status).not.toBe('missing');
    if (s.actor === 'system') { expect(role).toBe('dm'); expect(s.fallback).toBe('dm'); }
  }
});
