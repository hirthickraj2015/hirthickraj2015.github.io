import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays, allSteps, bosses, currentBoss, dayOf, derive, diffDays, forecast, mergeEvents, milestones, nextMilestone,
  planDay, stepMissions, streak,
} from '../engine.js';
import { fixtureContent, fixtureProfile } from './fixtures.mjs';

const content = fixtureContent();
const profile = fixtureProfile();
const MON = '2027-01-04';
let seq = 0;
const ev = (type, day, extra = {}) => {
  seq += 1;
  return { id: `e${String(seq).padStart(5, '0')}`, ts: `${day}T10:00:${String(seq % 60).padStart(2, '0')}Z`, day, type, ...extra };
};
const done = (step, day) => ev('step_done', day, { ref: step, proof: 'commit abc1234', explain: 'One. Two.' });
const plan = (events, today, more = {}) => planDay({ events, content, profile, today, ...more });
const doneWeeks = (from, to, day) => content.weeks.filter((w) => w.num >= from && w.num <= to)
  .flatMap((w) => w.steps.filter((s) => s.core !== false).map((s) => done(s.id, day)));

test('tutorial-hell guard: reading is always followed by trying, never by more reading', () => {
  for (const minutes of [10, 25, 45, 74, 90, 135, 210, 300]) {
    const missions = stepMissions({ id: 's', title: 't', kind: 'learn', minutes });
    assert.equal(missions.at(-1).kind, 'prove');
    missions.forEach((m, i) => {
      if (m.kind === 'learn') assert.equal(missions[i + 1].kind, 'try', `${minutes} min`);
      assert.ok(m.minutes <= 35, `${minutes} -> ${m.minutes}`);
    });
  }
  const { queue } = plan([], MON, { minutes: 240 });
  const kinds = queue.filter((m) => m.stepId).map((m) => m.kind);
  kinds.forEach((k, i) => k === 'learn' && assert.notEqual(kinds[i + 1], 'learn'));
});

test('build steps cut into 25 minute blocks with the last up to 35', () => {
  const blocks = stepMissions({ id: 's', title: 't', kind: 'build', minutes: 185 }).slice(0, -1);
  assert.deepEqual(blocks.map((b) => b.minutes), [25, 25, 25, 25, 25, 25, 35]);
});

test('15 minute day: cards and one 10 minute block, and it keeps the streak', () => {
  const events = [ev('card_add', addDays(MON, -1), { ref: 'c1', front: 'q', back: 'a', deck: 'd' })];
  const { queue } = plan(events, MON, { minutes: 15 });
  assert.deepEqual(queue.map((m) => m.kind), ['cards', 'learn']);
  assert.equal(queue[1].minutes, 10);
  const after = [...events, ev('block_done', MON, { ref: queue[1].id, minutes: 10, kind: 'learn' })];
  assert.equal(streak(derive(after, content, MON), MON).count, 1);
  assert.ok(derive(after, content, MON).activeDays.has(MON));
});

test('due cards come first and are capped at 8', () => {
  const events = Array.from({ length: 20 }, (_, i) =>
    ev('card_add', addDays(MON, -2), { ref: `c${i}`, front: 'q', back: 'a', deck: 'd' }));
  const { queue } = plan(events, MON);
  assert.equal(queue[0].kind, 'cards');
  assert.equal(queue[0].refs.length, 8);
});

test('low energy drops the coding problem and puts a short hands-on block first', () => {
  assert.ok(plan([], MON, { energy: 'ok' }).queue.some((m) => m.kind === 'dsa'));
  const low = plan([], MON, { energy: 'low' }).queue.filter((m) => m.kind !== 'cards');
  assert.ok(!low.some((m) => m.kind === 'dsa'));
  assert.equal(low[0].kind, 'build');
});

test('a failed problem returns after 3 then 10 days', () => {
  const first = [ev('dsa', MON, { ref: 'p1', result: 'failed', minutes: 30 })];
  const dsaOn = (events, day) => plan(events, day).queue.find((m) => m.kind === 'dsa')?.id;
  assert.notEqual(dsaOn(first, addDays(MON, 2)), 'p1');
  assert.equal(dsaOn(first, addDays(MON, 3)), 'p1');
  const second = [...first, ev('dsa', addDays(MON, 3), { ref: 'p1', result: 'hint', minutes: 30 })];
  assert.notEqual(dsaOn(second, addDays(MON, 12)), 'p1');
  assert.equal(dsaOn(second, addDays(MON, 13)), 'p1');
});

test('optional steps stay out unless added', () => {
  const events = doneWeeks(1, 1, MON);
  const ids = (list) => plan(list, addDays(MON, 60), { minutes: 600 }).queue.map((m) => m.stepId);
  assert.ok(!ids(events).includes('s1.opt'));
  assert.ok(ids([...events, ev('setting', MON, { key: 'add:s1.opt', value: true })]).includes('s1.opt'));
});

test('two missed days in seven are forgiven, three break the streak', () => {
  const on = (offsets) => offsets.map((n) => ev('block_done', addDays(MON, n), { ref: `x${n}`, minutes: 25 }));
  assert.equal(streak(derive(on([0, 1, 3, 5, 6]), content, addDays(MON, 6)), addDays(MON, 6)).count, 5);
  assert.equal(streak(derive(on([0, 4, 5]), content, addDays(MON, 5)), addDays(MON, 5)).count, 2);
});

test('after a long gap the queue starts with a 5 minute comeback', () => {
  const events = [ev('block_done', MON, { ref: 's1.a#0', minutes: 25 })];
  const back = plan(events, addDays(MON, 9));
  assert.equal(back.queue[0].kind, 'comeback');
  assert.equal(back.queue[0].minutes, 5);
  assert.notEqual(plan(events, addDays(MON, 2)).queue[0].kind, 'comeback');
  const after = [...events, ev('block_done', addDays(MON, 9), { ref: back.queue[0].id, minutes: 5, kind: 'comeback' })];
  assert.ok(!plan(after, addDays(MON, 9)).queue.some((m) => m.kind === 'comeback'));
});

test('two devices union by id and order by time, nothing lost', () => {
  const a = [ev('block_done', MON, { ref: 's1.a#0', minutes: 25 })];
  const b = [ev('block_done', MON, { ref: 's1.a#1', minutes: 25 })];
  const all = mergeEvents(b, a, a);
  assert.equal(all.length, 2);
  const state = derive(all, content, MON);
  assert.ok(state.blocksDone.has('s1.a#0') && state.blocksDone.has('s1.a#1'));
});

test('undo is a new event and the last write wins', () => {
  const events = [done('s1.a', MON)];
  assert.ok(derive(events, content, MON).stepDone.has('s1.a'));
  events.push(ev('step_undo', MON, { ref: 's1.a' }));
  assert.ok(!derive(events, content, MON).stepDone.has('s1.a'));
  events.push(ev('criterion', MON, { ref: 'b1.c1', on: true, proof: 'x' }), ev('criterion', MON, { ref: 'b1.c1', on: false }));
  assert.equal(derive(events, content, MON).criteria.get('b1.c1').on, false);
});

test('forecast says on pace with spare days', () => {
  const fc = forecast(content, derive([], content, MON), MON);
  assert.ok(fc.spare > 0);
  assert.match(fc.sentence, /^On pace: finish \d+ \w{3}, \d+ days spare\.$/);
});

test('forecast behind pace says how far, what to drop and how much to add', () => {
  const late = '2027-06-29';
  const fc = forecast(content, derive([], content, late), late);
  assert.ok(fc.spare < 0);
  assert.match(fc.sentence, /h behind for 1 Jul: drop .* add \d+ min a day\./);
});

test('real pace is the median of the last three full weeks', () => {
  const events = [0, 7, 14].flatMap((offset, i) =>
    [ev('block_done', addDays(MON, offset), { ref: `w${i}`, minutes: [70, 700, 140][i] })]);
  const fc = forecast(content, derive(events, content, addDays(MON, 21)), addDays(MON, 21));
  assert.equal(fc.measured, true);
  assert.equal(fc.perDay, 20);
});

test('boss opens when earlier weeks are done and falls when every goal has proof', () => {
  const start = currentBoss(bosses(content, derive([], content, MON), MON));
  assert.equal(start.open, false);
  assert.equal(start.health, 1);
  assert.ok(start.opensInDays > 0 && start.hoursToOpen > 0);

  const unlocked = doneWeeks(1, 1, MON);
  const open = currentBoss(bosses(content, derive(unlocked, content, MON), MON));
  assert.equal(open.open, true);
  assert.ok(open.health < 1 && open.health > 0);
  assert.match(open.shipFirst, /^One planted row/);

  const ticked = [...unlocked, ev('criterion', MON, { ref: 'b1.c1', on: true }),
    ev('criterion', MON, { ref: 'b1.c2', on: true, proof: 'done' })];
  assert.equal(bosses(content, derive(ticked, content, MON), MON)[0].beaten, false, 'a tick needs a proof line');
  ticked.push(ev('criterion', MON, { ref: 'b1.c1', on: true, proof: 'link' }));
  const list = bosses(content, derive(ticked, content, MON), MON);
  assert.equal(list[0].beaten, true);
  assert.equal(currentBoss(list).actId, 'act2');
});

test('calendar work waits for its date, then runs at most every other day', () => {
  const before = '2027-03-31';
  const after = '2027-04-01';
  const has = (events, day) => plan(events, day, { minutes: 240 }).queue.some((m) => m.calendar);
  assert.equal(has([], before), false);
  assert.equal(has([], after), true);
  const worked = [ev('block_done', after, { ref: 's3.cal#0', minutes: 25 })];
  assert.equal(has(worked, addDays(after, 1)), false);
  assert.equal(has(worked, addDays(after, 2)), true);
});

test('one interview drill on the first weekend session', () => {
  const sat = '2027-01-09';
  const drill = (events, day) => plan(events, day).queue.find((m) => m.kind === 'drill');
  assert.ok(drill([], sat));
  assert.ok(!drill([], MON));
  assert.ok(!drill([ev('card_review', sat, { ref: 'drill:d1', grade: 3 })], addDays(sat, 1)));
});

test('days are calendar days across the 28 March 2027 clock change', () => {
  const tz = process.env.TZ;
  process.env.TZ = 'Europe/Dublin';
  try {
    assert.equal(dayOf(new Date('2027-03-27T23:30:00Z')), '2027-03-27');
    assert.equal(dayOf(new Date('2027-03-28T23:30:00Z')), '2027-03-29');
    assert.equal(addDays('2027-03-27', 1), '2027-03-28');
    assert.equal(addDays('2027-03-28', 1), '2027-03-29');
    assert.equal(diffDays('2027-03-27', '2027-03-29'), 2);
    const events = ['2027-03-27', '2027-03-28', '2027-03-29'].map((d) => ev('block_done', d, { ref: d, minutes: 25 }));
    assert.equal(streak(derive(events, content, '2027-03-29'), '2027-03-29').count, 3);
  } finally {
    process.env.TZ = tz;
  }
});

test('time used today shrinks the queue until the day is done', () => {
  const events = [ev('block_done', MON, { ref: 's1.a#0', minutes: 60 }), ev('dsa', MON, { ref: 'p1', result: 'solo', minutes: 30 })];
  assert.equal(plan(events, MON, { minutes: 60 }).done, true);
  const more = plan(events, MON, { minutes: 60, extra: true });
  assert.ok(more.queue.length >= 1);
});

test('skip swaps to other work for the day only', () => {
  const first = plan([], MON, { energy: 'ok' }).queue.find((m) => m.stepId);
  const events = [ev('skip', MON, { ref: first.id, reason: 'swap' })];
  assert.notEqual(plan(events, MON).queue.find((m) => m.stepId).stepId, first.stepId);
  assert.equal(plan(events, addDays(MON, 1)).queue.find((m) => m.stepId).stepId, first.stepId);
});

test('days carried over from the old tracker count towards the streak', () => {
  const events = [ev('setting', MON, { key: 'legacyActiveDays', value: [addDays(MON, -2), addDays(MON, -1)] })];
  assert.equal(streak(derive(events, content, MON), MON).count, 2);
});

// Weeks 1, 2, 3, 4 become 1, 3, 2, 4 in teaching order: act1 = nums 1 and 3, act2 = nums 2 and 4.
function reordered() {
  const c = fixtureContent();
  const [w1, w2, w3, w4] = c.weeks.slice(0, 4);
  c.weeks = [w1, { ...w3, act: 'act1' }, { ...w2, act: 'act2' }, w4];
  return c;
}

test('the course follows array order, never the week number', () => {
  const c = reordered();
  assert.deepEqual([...new Set(allSteps(c).map((s) => s.weekNum))], [1, 3, 2, 4]);
  assert.deepEqual([...new Set(allSteps(c).map((s) => s.week))], [1, 2, 3, 4]);
  const events = c.weeks[0].steps.map((s) => done(s.id, MON));
  const next = planDay({ events, content: c, profile, today: MON, minutes: 240 }).queue.find((m) => m.stepId);
  assert.ok(next.stepId.startsWith('s3.'), next.stepId);
});

test('an act with non-contiguous weeks opens when all but its last week are done', () => {
  const c = reordered();
  const boss = (events) => bosses(c, derive(events, c, MON), MON)[0];
  const week = (i) => c.weeks[i].steps.filter((s) => s.core !== false).map((s) => done(s.id, MON));
  assert.equal(boss([]).open, false);
  assert.equal(boss(week(0)).open, true, 'week num 3 is the fight');
  assert.ok(boss([...week(0), ...week(1)]).broken > boss(week(0)).broken);
});

test('milestones are listed by date, ticked by event, and surface within 21 days', () => {
  const state = (events) => derive(events, content, MON);
  assert.deepEqual(milestones(content, state([])).map((m) => m.id), ['ms.a', 'ms.b']);
  assert.equal(nextMilestone(content, state([]), MON).id, 'ms.a');
  assert.equal(nextMilestone(content, state([]), '2026-12-20'), null);
  const ticked = [ev('milestone', MON, { ref: 'ms.a', on: true })];
  assert.equal(nextMilestone(content, state(ticked), MON), null);
  assert.equal(milestones(content, state(ticked))[0].on, true);
  ticked.push(ev('milestone', MON, { ref: 'ms.a', on: false }));
  assert.equal(nextMilestone(content, state(ticked), MON).days, 11);
});

test('when ahead, an optional step waits behind this week\'s core work', () => {
  const events = [done('s1.a', MON), ...doneWeeks(5, 14, MON)];
  const { queue } = plan(events, MON, { minutes: 600 });
  const steps = [...new Set(queue.filter((m) => m.stepId).map((m) => m.stepId))];
  assert.deepEqual(steps.slice(0, 2), ['s1.b', 's1.opt']);
});
