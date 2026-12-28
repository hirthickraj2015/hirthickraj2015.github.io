import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, bosses, derive } from '../engine.js';
import { album, dayFacts, doneSummary, journeyPath, pick, problemNote, proofProblem, todaySlot, vary } from '../logic.js';
import { fixtureContent, fixtureProfile } from './fixtures.mjs';

const content = fixtureContent();
const MON = '2027-01-04';

test('a proof needs eight characters and two sentences', () => {
  assert.equal(proofProblem('short', 'One two. Three four.').field, 'proof');
  assert.equal(proofProblem('commit abc123', 'Only one sentence here.').field, 'explain');
  assert.equal(proofProblem('commit abc123', 'It opens at dawn. It stops when empty.'), null);
});

test('the done summary names the work and offers more only if there is some', () => {
  const events = [{ id: '1', ts: `${MON}T09:00:00Z`, day: MON, type: 'block_done', ref: 's1.a#0', minutes: 25 }];
  const out = doneSummary({ events, content, profile: fixtureProfile(), today: MON, titles: () => 'Sorting' });
  assert.deepEqual(out.built, ['Sorting']);
  assert.ok(out.tomorrow);
  assert.equal(out.canDoMore, true);
});

test('a problem note carries minutes and the return date', () => {
  const state = derive([{ id: '1', ts: `${MON}T09:00:00Z`, day: MON, type: 'dsa', ref: 'p1', result: 'failed' }], content, MON);
  assert.equal(problemNote(content.dsa[0], state, MON), 'not yet, 25 min, back on 7 Jan');
  assert.equal(problemNote(content.dsa[1], state, MON), '25 min');
});

test('the journey path mixes bosses and markers in date order', () => {
  const state = derive([], content, MON);
  const path = journeyPath(content, state, bosses(content, state, MON));
  const dates = path.map((x) => x.item.date);
  assert.deepEqual(dates, [...dates].sort());
  assert.equal(path.filter((x) => x.type === 'milestone').length, 2);
});

test('daily variety is the same for the same date and changes the next day', () => {
  const list = ['a', 'b', 'c', 'd'];
  assert.equal(pick(MON, 'mood', list), pick(MON, 'mood', list));
  assert.notEqual(pick(MON, 'mood', list), pick('2027-01-05', 'mood', list));
  assert.deepEqual(new Set([0, 1, 2, 3].map((i) => vary(addDays(MON, i), 'sky', 4))), new Set([0, 1, 2, 3]));
  assert.equal(vary(MON, 'sky', 0), 0);
});

test('the album holds a slot per proof and remembers where each sticker was put', () => {
  const events = [{ id: '1', ts: `${MON}T09:00:00Z`, day: MON, type: 'step_done', ref: 's1.a', proof: 'commit 1' },
    { id: '2', ts: `${MON}T09:01:00Z`, day: MON, type: 'sticker', ref: 's1.a', x: 0.2, y: 0.3 }];
  const state = derive(events, content, MON);
  const page = album(content, state, 'act1');
  assert.deepEqual([page.earned, page.placed], [1, 1]);
  assert.equal(page.slots.find((s) => s.ref === 's1.a').sticker.x, 0.2);
  assert.ok(!page.slots.some((s) => s.ref === 's1.opt'), 'optional work appears once done');
  assert.equal(todaySlot(page, [{ stepId: 's1.b' }]), 's1.b');
  assert.equal(todaySlot(page, [{ stepId: 's1.a' }]), null);
});

test('facts follow real state', () => {
  const state = derive([{ id: '1', ts: `${MON}T09:00:00Z`, day: MON, type: 'card_import', ref: 'k', deck: 'soil', front: 'F', back: 'B', due: MON }], content, MON);
  const facts = dayFacts({ content, state, today: MON, plan: { queue: [{ stepTitle: 'Sort seeds' }], quest: null } });
  assert.deepEqual(facts.map((f) => [f.kind, f.subject]), [['card', 'soil'], ['step', 'Sort seeds']]);
});
