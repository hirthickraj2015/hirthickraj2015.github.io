import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, bosses, derive, planDay } from '../engine.js';
import { album, bossLine, dayFacts, doneSummary, mixLine, pick, problemNote, proofProblem, restTimer, soundTimer, todaySlot, tutorPrompt, fitTimer, vary } from '../logic.js';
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
  assert.equal(problemNote(content.dsa[0], state, MON), 'not yet, 25 min, back on 6 Jan');
  assert.equal(problemNote(content.dsa[1], state, MON), '25 min');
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

test('a timer from an earlier day is paused and put away, whatever its age', () => {
  const since = new Date(2026, 11, 26, 21, 0).getTime();
  const old = { mission: { id: 's1.a#0', kind: 'learn', minutes: 25 }, spent: 60000, since, minimized: false };
  assert.deepEqual(restTimer(old, MON), { ...old, since: null, minimized: true });
  assert.equal(restTimer(old, '2026-12-26'), old);
  assert.equal(restTimer(null, MON), null);
  assert.equal(restTimer({ ...old, seen: since + 9 * 60000 }, MON).spent, 10 * 60000, 'the nine minutes worked are kept');
  assert.equal(restTimer({ ...old, seen: since + 9e9 }, MON).spent, 25 * 60000, 'never more than the block');
  for (const bad of [{ bad: true }, { mission: {} }, 'x', 7]) assert.equal(restTimer(bad, MON), null);
  assert.equal(soundTimer(old), old);
});

test('no sentence about a boss or a day names a date or a number of days', () => {
  const state = derive([], content, MON);
  const line = bossLine(bosses(content, state, MON)[0]);
  assert.equal(line, 'The fight opens after step 4: Build a watering timer.');
  const mix = mixLine(planDay({ events: [], content, profile: fixtureProfile(), today: MON, minutes: 60 }));
  assert.equal(mix, 'Mostly reading today. Building starts after Sort seeds by season.');
});

test('proved work that left the course stays in the album, outside the boss steps', () => {
  const c = { ...content, retired: [{ id: 'old.1', title: 'Old trellis', kind: 'build', minutes: 60 }, { id: 'old.2', title: 'Never done' }] };
  const state = derive([{ id: '1', ts: `${MON}T09:00:00Z`, day: MON, type: 'step_done', ref: 'old.1', proof: 'photo' }], c, MON);
  const slot = album(c, state, 'act1').slots.find((s) => s.ref === 'old.1');
  assert.deepEqual([slot.title, slot.earned, slot.optional], ['Old trellis', true, true]);
  assert.ok(!album(c, state, 'act1').slots.some((s) => s.ref === 'old.2'));
  assert.ok(!album(c, state, 'act2').slots.some((s) => s.ref === 'old.1'));
});

test('on a fifteen minute day an open block carries on as the part that fits', () => {
  const big = { mission: { id: 's1.a#0', kind: 'build', minutes: 25 }, spent: 4 * 60000, since: null };
  const plan = { queue: [{ id: 's1.a#0', small: true, minutes: 10 }] };
  assert.deepEqual([fitTimer(big, plan).mission.minutes, fitTimer(big, plan).mission.small, fitTimer(big, plan).spent], [14, true, big.spent]);
  assert.equal(fitTimer({ ...big, spent: 18 * 60000 }, plan).mission.small, undefined, 'seven minutes are left anyway');
  assert.equal(fitTimer(big, { queue: [] }), big);
  assert.equal(fitTimer({ bad: true }, plan), null);
});

test('the tutor is told which block it is about', () => {
  const text = tutorPrompt({ kind: 'build', stepTitle: 'Drip line', do: 'Cut the hose.', how: 'Use two lengths.', endWith: 'Two equal parts.' });
  for (const part of ['Drip line', 'This block: Cut the hose.', 'Use two lengths.', 'It ends with: Two equal parts.']) assert.ok(text.includes(part), part);
});
