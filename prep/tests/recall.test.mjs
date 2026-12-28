// Recall rounds, stages and the day's seed. All data invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, bosses, dayRng, derive, previewDays, recallRound, schedule } from '../engine.js';
import { fixtureContent } from './fixtures.mjs';

const MON = '2027-01-04';
const content = fixtureContent();
let n = 0;
const ev = (type, fields, day = MON) => ({ ...fields, type, day, id: `r${String(++n).padStart(4, '0')}`, ts: `${day}T09:00:00.000Z` });
const imported = (ref, deck, reps = 0) => ev('card_import', { ref, deck, reps, front: `Q ${ref}`, back: `A ${ref}`, due: MON });

test('a card keeps the latest corrected line, last day and grade', () => {
  const events = [imported('k', 'soil'), ev('card_review', { ref: 'k', grade: 1, line: 'Sow after frost.', sure: true, form: 'why' }),
    ev('card_review', { ref: 'k', grade: 3, line: '' }, '2027-01-05'), ev('card_review', { ref: 'drill:d1', grade: 2, line: 'Time the water.' })];
  const state = derive(events, content, MON);
  const card = state.cards.get('k');
  assert.deepEqual([card.line, card.last, card.lastGrade], ['Sow after frost.', '2027-01-05', 3]);
  assert.deepEqual([state.reviews.get('drill:d1').line, state.reviews.get('drill:d1').lastGrade], ['Time the water.', 2]);
});

test('previewDays matches the schedule', () => {
  const card = { ef: 2.5, interval: 3, reps: 2 };
  for (const grade of [1, 2, 3, 4]) assert.equal(addDays(MON, previewDays(card, grade, MON)), schedule(card, grade, MON).due);
});

test('the same day gives the same numbers, another salt or day gives others', () => {
  const a = dayRng(MON, 'sky'), b = dayRng(MON, 'sky');
  const run = [a(), a(), a()];
  assert.deepEqual(run, [b(), b(), b()]);
  assert.ok(run.every((x) => x >= 0 && x < 1));
  assert.notEqual(dayRng(MON, 'sky')(), dayRng(addDays(MON, 1), 'sky')());
});

test('a round mixes decks and uses only reviewed forms, the hard ones after three clean reps', () => {
  const state = derive([imported('a', 'soil', 3), imported('b', 'soil'), imported('c', 'water', 4), imported('d', 'water')], content, MON);
  const forms = { a: [{ form: 'why', q: 'Why a?', a: 'x', reviewed: false }, { form: 'breaks', q: 'Breaks a?', a: 'y', hard: true, reviewed: true }],
    b: [{ form: 'bug', q: 'Bug b?', a: 'z', reviewed: false }] };
  const round = recallRound({ cards: ['a', 'b', 'c', 'd'], forms, today: MON, state });
  assert.deepEqual(recallRound({ cards: ['a', 'b', 'c', 'd'], forms, today: MON, state }), round);
  assert.ok(round.every((c, i) => !i || c.deck !== round[i - 1].deck));
  const by = Object.fromEntries(round.map((c) => [c.id, c]));
  assert.deepEqual([by.a.form, by.a.front, by.a.back], ['breaks', 'Breaks a?', 'y']);
  assert.deepEqual([by.b.form, by.b.front], ['plain', 'Q b']);
});

test('a boss has one stage per week of its act', () => {
  const c = fixtureContent();
  c.acts[0].creature = { name: 'Warden', what: 'roots' };
  const state = derive([ev('step_done', { ref: 's1.a' }), ev('step_done', { ref: 's1.b' })], c, MON);
  const [first, second] = bosses(c, state, MON);
  assert.deepEqual(first.stages.map((s) => [s.week, s.done, s.core.length]), [[1, true, 2], [2, false, 2]]);
  assert.equal(first.stage, 1);
  assert.deepEqual(first.creature, { name: 'Warden', what: 'roots' });
  assert.equal(second.creature, undefined);
});
