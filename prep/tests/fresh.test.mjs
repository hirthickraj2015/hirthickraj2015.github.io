// The planner shares work inside one call only. Nothing may be remembered about events or content between calls.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bosses, derive, mergeEvents, planDay, progress } from '../engine.js';
import { fixtureContent, fixtureProfile } from './fixtures.mjs';

const MON = '2027-01-04';
const profile = fixtureProfile();
const everything = (events, content) => JSON.stringify([
  planDay({ events, content, profile, today: MON }).queue,
  progress(content, derive(events, content, MON), MON, planDay({ events, content, profile, today: MON })),
  bosses(content, derive(events, content, MON), MON),
]);

test('changes to the same events array and content object show up in the next call', () => {
  const content = fixtureContent();
  const events = [];
  let previous = everything(events, content);
  const changes = [
    () => events.push({ id: 'a', ts: `${MON}T09:00:00Z`, day: MON, type: 'step_done', ref: 's1.a' }),
    () => { content.weeks[0].steps[1].minutes = 200; },
    () => { content.weeks[0].steps[1].title = 'Renamed'; },
    () => content.weeks[0].steps.unshift({ id: 'new', title: 'Added', kind: 'build', minutes: 50, core: true }),
    () => { events[0] = { ...events[0], type: 'step_undo' }; },
    () => content.weeks.reverse(),
  ];
  for (const change of changes) {
    change();
    const now = everything(events, content);
    assert.notEqual(now, previous, String(change));
    assert.equal(now, everything(structuredClone(events), structuredClone(content)), String(change));
    previous = now;
  }
});

test('the fast event order is the same as sorting with localeCompare', () => {
  const list = ['2027-01-01T10:00:00Z', '2027-01-01T10:00:00.000Z', '2027-01-01T10:00:00+00:00', '2027-01-01', '2027-01-01t09:00:00z']
    .flatMap((ts, i) => ['a1', 'A1', 'a-1', '10', '9', 'é'].map((id) => ({ id: `${id}.${i}`, ts, type: 'note' })));
  const expected = [...list].sort((a, b) => a.ts.localeCompare(b.ts) || a.id.localeCompare(b.id));
  assert.deepEqual(mergeEvents(list), expected);
});
