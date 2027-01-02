// One test per audit item that lives in the planner. Invented data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays, derive, nextDsa, planDay, retryOn,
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

test('F13: a problem not solved alone knows the day it returns', () => {
  const state = derive([ev('dsa', MON, { ref: 'p1', result: 'hint' })], content, MON);
  assert.equal(retryOn(state, 'p1'), addDays(MON, 2));
  assert.equal(retryOn(state, 'p2'), null);
});
