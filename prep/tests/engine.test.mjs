import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays, allSteps, bosses, currentBoss, dayOf, derive, diffDays, mergeEvents, milestones,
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

test('a failed problem returns after 2, 7, then 21 days', () => {
  const first = [ev('dsa', MON, { ref: 'p1', result: 'failed', minutes: 30 })];
  const dsaOn = (events, day) => plan(events, day).queue.find((m) => m.kind === 'dsa')?.id;
  assert.notEqual(dsaOn(first, addDays(MON, 1)), 'p1');
  assert.equal(dsaOn(first, addDays(MON, 2)), 'p1');
  const second = [...first, ev('dsa', addDays(MON, 2), { ref: 'p1', result: 'hint', minutes: 30 })];
  assert.notEqual(dsaOn(second, addDays(MON, 8)), 'p1');
  assert.equal(dsaOn(second, addDays(MON, 9)), 'p1');
  const third = [...second, ev('dsa', addDays(MON, 9), { ref: 'p1', result: 'failed', minutes: 30 })];
  assert.notEqual(dsaOn(third, addDays(MON, 29)), 'p1');
  assert.equal(dsaOn(third, addDays(MON, 30)), 'p1');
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

test('goals that name their step open the fight when the last of those steps is proved', () => {
  const c = fixtureContent();
  c.acts[0].boss.criteria[0].step = 's2.a'; c.acts[0].boss.criteria[1].step = 's1.a';
  const boss = (events) => bosses(c, derive(events, c, MON), MON)[0];
  assert.deepEqual([boss([]).open, boss([]).opensAfter.id, boss([]).opensAfter.no, boss([]).stepsToOpen], [false, 's2.a', 3, 2]);
  assert.equal(boss([done('s1.a', MON)]).open, false);
  assert.equal(boss([done('s1.a', MON), done('s2.a', MON)]).open, true);
  delete c.acts[0].boss.criteria[1].step;
  assert.equal(boss([done('s1.a', MON), done('s2.a', MON)]).open, false, 'a goal without a step waits for them all');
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

test('boss opens when its last core step is proved and falls when every goal has proof', () => {
  const start = currentBoss(bosses(content, derive([], content, MON), MON));
  assert.equal(start.open, false);
  assert.equal(start.health, 1);
  assert.deepEqual([start.stepsToOpen, start.opensAfter.no], [4, 4]);
  assert.equal(bosses(content, derive(doneWeeks(1, 1, MON), content, MON), MON)[0].open, false, 'not one stage early');

  const unlocked = doneWeeks(1, 2, MON);
  const open = currentBoss(bosses(content, derive(unlocked, content, MON), MON));
  assert.equal(open.open, true);
  assert.equal(open.health, 0);
  assert.match(open.shipFirst, /^One planted row/);

  const ticked = [...unlocked, ev('criterion', MON, { ref: 'b1.c1', on: true }),
    ev('criterion', MON, { ref: 'b1.c2', on: true, proof: 'done' })];
  assert.equal(bosses(content, derive(ticked, content, MON), MON)[0].beaten, false, 'a tick needs a proof line');
  ticked.push(ev('criterion', MON, { ref: 'b1.c1', on: true, proof: 'link' }));
  const list = bosses(content, derive(ticked, content, MON), MON);
  assert.equal(list[0].beaten, true);
  assert.equal(list[0].finished, true);
  assert.equal(currentBoss(list).actId, 'act2');
  const early = ticked.filter((e) => e.ref !== 's2.b');
  assert.equal(currentBoss(bosses(content, derive(early, content, MON), MON)).actId, 'act1', 'a step is still to do');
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
  const events = c.weeks[0].steps.map((s) => done(s.id, addDays(MON, -1)));
  const next = planDay({ events, content: c, profile, today: MON, minutes: 240 }).queue.find((m) => m.stepId);
  assert.ok(next.stepId.startsWith('s3.'), next.stepId);
});

test('an act with non-contiguous weeks opens when all its weeks are done', () => {
  const c = reordered();
  const boss = (events) => bosses(c, derive(events, c, MON), MON)[0];
  const week = (i) => c.weeks[i].steps.filter((s) => s.core !== false).map((s) => done(s.id, MON));
  assert.equal(boss([]).open, false);
  assert.equal(boss(week(0)).open, false);
  assert.equal(boss([...week(0), ...week(1)]).open, true, 'week num 3 is its last');
  assert.ok(boss([...week(0), ...week(1)]).broken > boss(week(0)).broken);
});

test('only dates set by someone else are listed, and an event ticks them', () => {
  const state = (events) => derive(events, content, MON);
  assert.deepEqual(milestones(content, state([])).map((m) => m.id), ['ms.a']);
  assert.equal(milestones(content, state([ev('milestone', MON, { ref: 'ms.a', on: true })]))[0].on, true);
});
