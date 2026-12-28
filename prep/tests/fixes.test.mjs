// One test per audit item that lives in the planner. Invented data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays, defaultMinutes, derive, forecast, nextDsa, pace, planDay, retryOn,
} from '../engine.js';
import { fixtureContent, fixtureProfile } from './fixtures.mjs';

const content = fixtureContent();
const profile = fixtureProfile();
const MON = '2027-01-04';
let seq = 0;
const ev = (type, day, extra = {}) => {
  seq += 1;
  return { id: `f${seq}`, ts: `${day}T10:00:00.${String(seq).padStart(6, '0')}Z`, day, type, ...extra };
};
const plan = (events, today, more = {}) => planDay({ events, content, profile, today, ...more });
const stepsDone = (pred, day) => content.weeks.flatMap((w, i) => w.steps.filter((s) => s.core !== false && pred(i + 1, s))
  .map((s) => ev('step_done', day, { ref: s.id })));

/** Do the day the way the app does: first mission, log it, plan again. */
function live(events, today, minutes) {
  const seen = [];
  for (let i = 0; i < 40; i += 1) {
    const m = plan(events, today, { minutes }).queue[0];
    if (!m) return seen;
    seen.push(m);
    if (m.kind === 'cards') m.refs.forEach((ref) => events.push(ev('card_review', today, { ref, grade: 3 })));
    else if (m.kind === 'drill') events.push(ev('card_review', today, { ref: m.id, grade: 3 }));
    else if (m.kind === 'dsa') events.push(ev('dsa', today, { ref: m.id, result: 'solo', minutes: m.minutes }));
    else if (m.kind === 'boss') events.push(ev('skip', today, { ref: m.id }));
    else {
      events.push(ev('block_done', today, { ref: m.id, minutes: m.minutes, kind: m.kind }));
      if (m.kind === 'prove') events.push(ev('step_done', today, { ref: m.stepId }));
    }
  }
  return seen;
}

test('re-planning after every mission, reading is always followed by trying', () => {
  for (const minutes of [60, 120, 240]) {
    const events = [];
    let reads = 0;
    for (let i = 0, day = MON; i < 21; i += 1, day = addDays(day, 1)) {
      const seen = live(events, day, minutes);
      assert.ok(seen.length < 40, 'the day ends');
      seen.forEach((m, j) => {
        if (m.kind !== 'learn') return;
        reads += 1;
        assert.equal(seen[j + 1]?.kind, 'try', `${day} at ${minutes} min`);
        assert.equal(seen[j + 1].stepId, m.stepId);
      });
    }
    assert.ok(reads > 0);
  }
});

test('F1: a problem unlocks by the position of its week, not the week number', () => {
  const c = fixtureContent();
  c.weeks[1].num = 40; // second week in the course, whatever it is called
  const only = { ...c, dsa: [{ id: 'z', title: 'z', week: 40, core: true }] };
  const state = derive([], only, MON);
  assert.equal(nextDsa(only, state, MON, 1), null);
  assert.equal(nextDsa(only, state, MON, 2).id, 'z');
});

test('F2: calendar work comes before course blocks and replaces the problem on a one hour day', () => {
  const base = stepsDone((w) => w <= 2, '2027-03-30');
  const { queue } = plan(base, '2027-04-01', { minutes: 60 });
  assert.ok(!queue.some((m) => m.kind === 'dsa'));
  assert.ok(queue.findIndex((m) => m.calendar) >= 0);
  assert.ok(queue.filter((m) => m.stepId).at(0).calendar);
  for (const minutes of [60, 120, 240]) {
    const events = [...base];
    let days = 0;
    for (let i = 0, day = '2027-04-01'; i < 4; i += 1, day = addDays(day, 1)) {
      if (live(events, day, minutes).some((m) => m.calendar)) days += 1;
    }
    assert.ok(days >= 1, `${minutes} min: ${days}`);
  }
});

test('F3: untimed history does not count towards measured pace', () => {
  const imported = [ev('step_done', '2026-12-07', { ref: 's1.a' }), ev('dsa', '2026-12-08', { ref: 'p1', result: 'solo', minutes: null })];
  const work = [ev('block_done', '2027-01-02', { ref: 'x', minutes: 170 })];
  assert.equal(pace(content, derive([...imported, ...work], content, '2027-01-11'), '2027-01-11').measured, false);
  assert.equal(pace(content, derive([...imported, ...work], content, '2027-01-25'), '2027-01-25').measured, false,
    'median of one busy week and two empty ones is zero, so the setting still rules');
});

test('F4: the default day is the weekly hours spread over seven days', () => {
  assert.equal(defaultMinutes(content, derive([], content, MON)), 170);
  assert.equal(plan([], MON).minutes, 170);
  assert.equal(plan([ev('setting', MON, { key: 'hoursPerWeek', value: 14 })], MON).minutes, 120);
});

test('F6: a finished reading block is followed by its try even with no time left', () => {
  const events = [ev('block_done', MON, { ref: 's1.a#0', minutes: 25, kind: 'learn' })];
  assert.equal(plan(events, MON, { minutes: 15 }).queue[0].id, 's1.a#1');
});

test('F9: a ten minute session leaves the rest of the block open', () => {
  const first = plan([], MON, { minutes: 15 }).queue.at(-1);
  assert.equal(first.minutes, 10);
  const before = forecast(content, derive([], content, MON), MON).remaining;
  const events = [ev('block_done', MON, { ref: first.id, minutes: 10, kind: first.kind })];
  assert.equal(before - forecast(content, derive(events, content, MON), MON).remaining, 10);
  const again = plan(events, addDays(MON, 1), { minutes: 240 }).queue.find((m) => m.id === first.id);
  assert.ok(again && again.minutes < 25);
  events.push(ev('block_done', addDays(MON, 1), { ref: first.id, minutes: again.minutes, kind: first.kind }));
  assert.ok(derive(events, content, MON).blocksDone.has(first.id));
});

test('F10: behind, only a listed safe cut is suggested', () => {
  const late = '2027-06-29';
  assert.match(forecast(content, derive([], content, late), late).sentence, /drop “Build a watering timer” or add \d+ min a day/);
  const none = { ...content, cuts: [] };
  assert.match(forecast(none, derive([], none, late), late).sentence, /for 1 Jul: add \d+ min a day\.$/);
});

test('F11: on a short day the comeback takes the place of the work block', () => {
  const events = [ev('block_done', MON, { ref: 's1.a#0', minutes: 25, kind: 'build' })];
  const { queue } = plan(events, addDays(MON, 9), { minutes: 15 });
  assert.equal(queue[0].kind, 'comeback');
  assert.ok(queue.reduce((n, m) => n + m.minutes, 0) <= 15);
});

test('F13: a problem not solved alone knows the day it returns', () => {
  const state = derive([ev('dsa', MON, { ref: 'p1', result: 'hint' })], content, MON);
  assert.equal(retryOn(state, 'p1'), addDays(MON, 3));
  assert.equal(retryOn(state, 'p2'), null);
});

test('F14: with everything done nobody is behind', () => {
  const events = [...stepsDone(() => true, '2027-06-20'),
    ...content.dsa.map((p) => ev('dsa', '2027-06-20', { ref: p.id, result: 'solo' }))];
  const fc = forecast(content, derive(events, content, '2027-07-10'), '2027-07-10');
  assert.equal(fc.sentence, 'All the course work is done.');
});
