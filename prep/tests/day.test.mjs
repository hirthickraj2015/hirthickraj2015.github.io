// The day planner and progress(): the rules a day must keep, on invented courses of many shapes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, allSteps, derive, dueCards, isRetired, mergeEvents, nextDsa, planDay, progress, schedule, stepMissions, usualMinutes, weekday } from '../engine.js';
import { fixtureContent, fixtureProfile } from './fixtures.mjs';

const MON = '2027-01-04', SAT = '2027-01-09';
const profile = fixtureProfile();
let n = 0;
const ev = (type, day, extra = {}) => ({ id: `g${String(++n).padStart(7, '0')}`, ts: `${day}T10:00:00.${String(n).padStart(7, '0')}Z`, day, type, ...extra });
const proved = (id, day) => ev('step_done', day, { ref: id, proof: 'photo 1', explain: 'A. B.' });
const plan = (events, today, more = {}) => planDay({ events, content: more.content || fixtureContent(), profile, today, ...more });
const where = (events, content, today) => progress(content, derive(events, content, today), today, planDay({ events, content, profile, today }));
/** Small repeatable random numbers. */
const random = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

/** A course of mixed weeks: lessons, builds, practice, recall, some with their own needs. */
function mixed(rng) {
  const c = fixtureContent();
  const kinds = ['learn', 'learn', 'build', 'build', 'interview', 'recall'];
  c.weeks.forEach((w, i) => {
    w.quest = { id: `q${i}`, title: `Bed ${i}`, criteria: [] };
    w.steps = Array.from({ length: 3 + Math.floor(rng() * 4) }, (_, k) => ({ id: `r${i}.${k}`, title: `Job ${i}.${k}`, core: rng() > 0.1,
      kind: k ? kinds[Math.floor(rng() * kinds.length)] : 'learn', minutes: 15 + 5 * Math.floor(rng() * 50) }));
    if (rng() > 0.5) w.steps.forEach((s, k) => { if (k) s.needs = [w.steps[Math.floor(rng() * k)].id]; });
  });
  c.papers = [1, 2, 3, 5, 8].map((week) => ({ id: `pp${week}`, week, title: `On bed ${week}`, url: `https://example.org/${week}`, why: 'Roots.', exercise: 'Draw.' }));
  return c;
}
/** Log one mission the way the app does. */
function finish(m, today) {
  if (m.kind === 'cards') return m.refs.map((ref) => ev('card_review', today, { ref, grade: 3 }));
  if (m.kind === 'drill') return [ev('card_review', today, { ref: m.id, grade: 3 })];
  if (m.kind === 'dsa') return [ev('dsa', today, { ref: m.id, result: n % 3 ? 'solo' : 'failed', minutes: m.minutes })];
  if (m.kind === 'boss') {
    const act = fixtureContent().acts.find((a) => `boss:${a.boss.id}` === m.id);
    return act.boss.criteria.map((c) => ev('criterion', today, { ref: c.id, on: true, proof: 'photo of it' }));
  }
  const done = ev('block_done', today, { ref: m.id, minutes: m.minutes, kind: m.kind });
  return m.kind === 'prove' ? [done, proved(m.stepId, today)] : [done];
}
function history(content, rng, days) {
  const events = [ev('card_import', addDays(MON, -9), { ref: 'k1', front: 'F', back: 'B', deck: 'soil', due: MON })];
  let today = MON;
  for (let i = 0; i < days; i += 1, today = addDays(today, 1 + Math.floor(rng() * 3))) {
    const { queue } = plan(events, today, { content });
    for (const m of queue.slice(0, Math.floor(rng() * (queue.length + 1)))) events.push(...finish(m, today));
  }
  return { events, today };
}
const needsOf = (content, step) => {
  const counts = (s) => s.core !== false;
  const all = allSteps(content);
  if (step.needs) return step.needs.filter((id) => counts(all.find((s) => s.id === id)));
  if (step.kind === 'learn') return [];
  const at = all.findIndex((s) => s.id === step.id);
  return all.slice(0, at).filter((s) => s.week === step.week && counts(s) && (step.kind !== 'build' || s.kind === 'learn')).map((s) => s.id);
};

test('200 random days keep every rule of the planner', () => {
  const rng = random(7);
  for (let round = 0; round < 200; round += 1) {
    const content = mixed(rng);
    const { events, today } = history(content, rng, Math.floor(rng() * 12));
    const minutes = 15 + 5 * Math.floor(rng() * 118);
    const p = plan(events, today, { content, minutes });
    const at = `round ${round}, ${minutes} min, ${today}`;
    const proven = new Set(p.state.stepDone.keys());
    assert.ok(p.finishIn <= minutes + 10, `${at}: ${p.finishIn}`);
    p.queue.forEach((m, i) => {
      if (m.stepId) {
        for (const id of needsOf(content, allSteps(content).find((s) => s.id === m.stepId))) assert.ok(proven.has(id), `${at}: ${m.id} before ${id}`);
        const blocks = stepMissions(allSteps(content).find((s) => s.id === m.stepId)).map((b) => b.id);
        const open = blocks.filter((id) => !p.state.blocksDone.has(id)), mine = p.queue.filter((x) => x.stepId === m.stepId).map((x) => x.id);
        assert.deepEqual(mine, open.slice(0, mine.length), `${at}: blocks in order`);
      }
      if (m.kind === 'prove') proven.add(m.stepId);
      if (m.kind === 'learn' && p.queue[i + 1]?.stepId === m.stepId) assert.equal(p.queue[i + 1].kind, 'try', at);
      if (m.kind === 'learn' && minutes >= 75) assert.equal(p.queue[i + 1]?.stepId, m.stepId, `${at}: read and try together`);
      if (m.kind === 'cards') assert.ok(m.refs.length <= 8 && i === 0);
      if (m.kind === 'dsa') assert.ok(minutes >= 90, at);
      if (m.kind === 'prove' && i) assert.notEqual(p.queue[i + 1]?.stepId, m.stepId);
    });
    const here = progress(content, p.state, today, p).here;
    if (here) assert.ok(p.queue.some((m) => (here.fight ? m.kind === 'boss' : m.stepId === here.stepId)), `${at}: the day holds where you are`);
    assert.equal(p.list.reduce((k, r) => k + r.minutes, 0), p.plannedMinutes, at);
    assert.equal(p.list.filter((r) => r.status === 'now').length, p.done ? 0 : 1, at);
  }
});

test('the here step is planned at every length from 15 minutes up', () => {
  const content = fixtureContent();
  for (const kind of ['learn', 'build']) {
    content.weeks[0].steps[0].kind = kind;
    for (let minutes = 15; minutes <= 600; minutes += 1) {
      const p = plan([], MON, { content, minutes });
      assert.ok(p.queue.some((m) => m.stepId === 's1.a'), `${minutes}`);
      assert.ok(p.finishIn <= minutes + (minutes <= 30 ? 0 : minutes < 60 ? 5 : 10), `${minutes}: ${p.finishIn}`);
      assert.ok([p.or, p.orTouch].every((m) => !m || m.minutes <= minutes), `${minutes}: nothing longer than the day`);
    }
  }
});

test('the list is stable: ticking items off never adds or removes one', () => {
  const rng = random(3);
  for (let round = 0; round < 40; round += 1) {
    const content = mixed(rng);
    const { events, today } = history(content, rng, Math.floor(rng() * 6));
    const day = addDays(today, 1);
    const first = plan(events, day, { content });
    const ids = [...first.queue.map((m) => m.id)].sort();
    const seen = [];
    for (let p = first; !p.done; p = plan(events, day, { content })) {
      assert.deepEqual([...seen, ...p.queue.map((m) => m.id)].sort(), ids, `round ${round}`);
      assert.deepEqual(p.list.map((r) => r.key), first.list.map((r) => r.key));
      seen.push(p.queue[0].id);
      events.push(...finish(p.queue[0], day));
      assert.ok(seen.length < 60);
    }
    assert.deepEqual(seen, first.queue.map((m) => m.id));
  }
});

test('days off change nothing: the next step blocks are the same after 1, 5 or 40 days', () => {
  const events = [proved('s1.a', addDays(MON, 1)), ev('block_done', addDays(MON, 1), { ref: 's1.b#0', kind: 'build', minutes: 25 })];
  const steps = (gap) => { const p = plan(events, addDays(MON, 1 + gap), { minutes: 210 });
    return p.queue.filter((m) => m.stepId).map((m) => m.id); };
  const [one, five, forty] = [1, 6, 41].map(steps);
  assert.ok(one.length > 2);
  assert.deepEqual(five, one);
  assert.deepEqual(forty, one);
  assert.ok(!plan(events, addDays(MON, 40)).queue.some((m) => m.kind === 'comeback'));
});

test('time: a weekday, a weekend day, the settings, and an old weekly figure that is ignored', () => {
  const at = (events, day) => usualMinutes(fixtureContent(), derive(events, fixtureContent(), day), day);
  assert.deepEqual([at([], MON), at([], SAT)], [210, 360]);
  const old = [ev('setting', MON, { key: 'hoursPerWeek', value: 7 }), ev('setting', MON, { key: 'minutes', value: 45 })];
  assert.deepEqual([at(old, MON), at(old, SAT)], [210, 360]);
  const own = [ev('setting', MON, { key: 'weekdayMinutes', value: 120 }), ev('setting', MON, { key: 'weekendMinutes', value: 300 })];
  assert.deepEqual([at(own, MON), at(own, SAT)], [120, 300]);
  const today = [...own, ev('day_plan', MON, { minutes: 15, energy: 'low' })];
  assert.equal(at(today, MON), 120, 'a choice for today never changes the usual');
  assert.deepEqual([plan(today, MON).minutes, plan(today, addDays(MON, 1)).minutes], [15, 120]);
  assert.equal(at([ev('setting', MON, { key: 'weekdayMinutes', value: 'x' })], MON), 210);
});

test('from an hour up about a fifth of the day is breaks; a long day has two halves', () => {
  const content = fixtureContent({ filler: 4 });
  const events = [proved('s1.a', addDays(MON, -1))];
  for (const minutes of [120, 210, 360]) {
    const p = plan(events, MON, { content, minutes });
    assert.ok(p.leftMinutes >= minutes * 0.7 && p.leftMinutes <= minutes * 0.8 + 12, `${minutes}: ${p.leftMinutes}`);
    assert.ok(Math.abs(p.finishIn - minutes) <= 30, `${minutes}: ${p.finishIn}`);
    assert.equal(p.queue.filter((m) => m.breakAfter === 15).length, minutes < 300 ? 1 : 0);
    assert.equal(p.queue.filter((m) => m.breakAfter === 30).length, minutes < 300 ? 0 : 1);
  }
  const long = plan(events, MON, { content, minutes: 360 });
  for (const half of [1, 2]) assert.ok(long.queue.some((m) => m.half === half && m.kind === 'build'), `half ${half}`);
  assert.equal(plan(events, MON, { content, minutes: 45 }).breakMinutes, 0);
});

test('no lesson from a later week, and the plan says what opens building', () => {
  const content = fixtureContent();
  content.weeks[0].steps.push({ id: 's1.c', title: 'Long job', kind: 'build', minutes: 900, core: true });
  const events = [proved('s1.a', addDays(MON, -1))];
  const p = plan(events, MON, { content, minutes: 360 });
  assert.ok(p.queue.filter((m) => m.stepId).every((m) => m.stepId.startsWith('s1.')));
  assert.equal(p.opensAfter, null);
  content.weeks[0].steps[0].minutes = 400;
  assert.deepEqual(plan([], MON, { content, minutes: 120 }).opensAfter, { stepId: 's1.a', title: 'Sort seeds by season', stepNo: 1 });
});

test('a build proof is project work, any other proof is learning', () => {
  const side = (kind) => stepMissions({ id: 'x', title: 'x', kind, minutes: 30 }).at(-1).side;
  assert.deepEqual(['build', 'learn', 'interview', 'recall'].map(side), ['project', 'learning', 'learning', 'learning']);
});

test('the change of plan: less time, a swap, and "only 15 minutes" keep finished work', () => {
  const events = [];
  const first = plan(events, MON);
  events.push(...finish(first.queue[0], MON), ...finish(first.queue[1], MON));
  const less = plan([...events, ev('day_plan', MON, { minutes: 120 })], MON);
  assert.equal(less.minutes, 120);
  assert.ok(less.doneMinutes > 0 && less.plannedMinutes <= 110 && less.leftMinutes > 0);
  const short = plan([...events, ev('day_plan', MON, { minutes: 15, more: true })], MON);
  assert.ok(short.leftMinutes >= 10 && short.leftMinutes <= 20, `${short.leftMinutes}`);
  assert.equal(short.doneMinutes, less.doneMinutes);
  const now = first.queue[2];
  const swapped = plan([...events, ev('skip', MON, { ref: now.id })], MON);
  assert.ok(!swapped.queue.some((m) => m.id === now.id));
  assert.ok(plan([...events, ev('skip', MON, { ref: now.id })], addDays(MON, 1)).queue.some((m) => m.id === now.id));
  const over = plan([...events, ev('day_plan', MON, { minutes: 15 })], MON);
  assert.equal(over.done, true);
  assert.ok(plan([...events, ev('day_plan', MON, { minutes: 15 })], MON, { extra: true }).queue.length > 0);
});

test('work picked by hand is shown as done and pushes nothing out', () => {
  const before = plan([], MON);
  const p = plan([ev('block_done', MON, { ref: 's9.b#0', kind: 'build', minutes: 25 })], MON);
  assert.deepEqual(p.queue.map((m) => m.id), before.queue.map((m) => m.id));
  assert.deepEqual([p.list[0].stepId, p.list[0].status, p.doneMinutes], ['s9.b', 'done', 25]);
  const other = plan([ev('dsa', MON, { ref: 'p20', result: 'solo', minutes: 30 })], MON);
  assert.ok(!other.queue.some((m) => m.kind === 'dsa'), 'one problem a day');
});

test('the smaller version of a block leaves the rest of it open', () => {
  const content = fixtureContent();
  content.weeks[0].steps[0].kind = 'build';
  const small = plan([], MON, { content, minutes: 15 }).queue.at(-1);
  assert.deepEqual([small.minutes, small.small], [15, true]);
  const events = [ev('day_plan', MON, { minutes: 15 }), ev('block_done', MON, { ref: small.id, minutes: 6, kind: small.kind })];
  assert.equal(plan(events, MON, { content }).done, true);
  const next = plan(events, addDays(MON, 1), { content }).queue.find((m) => m.id === small.id);
  assert.equal(next.minutes, 20, 'nineteen left, in steps of five');
  const last = [...events, ev('block_done', addDays(MON, 1), { ref: small.id, minutes: 20, kind: small.kind })];
  assert.ok(derive(last, content, MON).blocksDone.has(small.id));
});

test('coding: no new problem while three missed ones are due, and the pattern is asked first', () => {
  const content = fixtureContent();
  const miss = (ids) => ids.map((ref) => ev('dsa', addDays(MON, -5), { ref, result: 'failed' }));
  const next = (events) => nextDsa(content, derive(events, content, MON), MON, 14);
  assert.deepEqual([next(miss(['p1'])).id, next(miss(['p1'])).askPattern], ['p1', true]);
  const skips = (ids) => ids.map((ref) => ev('skip', MON, { ref }));
  assert.equal(next([...miss(['p1', 'p2']), ...skips(['p1', 'p2'])]).askPattern, false);
  assert.equal(next([...miss(['p1', 'p2', 'p3']), ...skips(['p1', 'p2', 'p3'])]), null);
});

test('cards: missed ones before new ones, and a card retires after three clean recalls past 30 days', () => {
  const content = { ...fixtureContent(), cards: [{ id: 'new', front: 'N', back: 'B', deck: 'd' }] };
  const events = [ev('card_import', '2026-12-01', { ref: 'old', front: 'O', back: 'B', deck: 'd', due: '2026-12-02', reps: 2 }),
    ev('card_import', '2026-12-01', { ref: 'missed', front: 'M', back: 'B', deck: 'd', due: '2026-12-01' }), ev('card_review', '2026-12-20', { ref: 'missed', grade: 1 })];
  assert.deepEqual(dueCards(content, derive(events, content, MON), MON).map((c) => c.id), ['missed', 'old', 'new']);
  let card = { id: 'x', interval: 30, reps: 4 };
  for (const expected of [false, false, true]) { card = schedule(card, 3, card.due || MON); assert.equal(isRetired(card), expected); }
  assert.equal(isRetired(schedule(card, 1, MON)), false);
});

test('a fight is planned the day after its last step, and offered at once on the day itself', () => {
  const content = fixtureContent();
  const all = content.weeks.slice(0, 2).flatMap((w) => w.steps).filter((s) => s.core).map((s) => s.id);
  const events = all.slice(0, -1).map((id) => proved(id, addDays(MON, -1)));
  assert.equal(plan(events, MON).fightReady, false);
  events.push(proved(all.at(-1), MON));
  const today = plan(events, MON);
  assert.deepEqual([today.fightReady, today.fightBoss, today.queue.some((m) => m.kind === 'boss')], [true, 'act1', false]);
  const next = plan(events, addDays(MON, 1), { minutes: 15 });
  assert.ok(next.queue.some((m) => m.kind === 'boss'));
  assert.deepEqual([where(events, content, MON).here.fight, where(events, content, MON).here.stepId], [true, null]);
});

test('a step says what to do and when to stop, and no two blocks say the same', () => {
  for (const kind of ['learn', 'build', 'interview', 'recall']) {
    const list = stepMissions({ id: 'x', title: 'x', kind, minutes: 240 }).slice(0, -1);
    assert.equal(new Set(list.map((m) => m.do)).size, list.length);
    for (const m of list) for (const text of [m.do, m.endWith]) assert.ok(text && text.split(/\s+/).length <= 12, text);
    assert.equal(list.filter((m) => m.checkpoint).length, kind === 'build' ? 1 : 0);
  }
  const own = stepMissions({ id: 'x', title: 'x', kind: 'build', minutes: 50, visual: 'tokens', blocks: [{ do: 'Dig.', endWith: 'A hole.', how: 'With a spade.' }] });
  assert.deepEqual([own[0].do, own[0].endWith, own[0].how, own[0].visual], ['Dig.', 'A hole.', 'With a spade.', 'tokens']);
  const wrote = plan([ev('setting', addDays(MON, -1), { key: 'next', value: { text: 'the float valve', stepId: 's1.a', day: MON } })], MON);
  assert.equal(wrote.queue.find((m) => m.stepId === 's1.a').lastTime, 'the float valve');
});

test('fifteen minutes is fifteen minutes: with many cards due, with a fight open, from noon on', () => {
  const cards = Array.from({ length: 12 }, (_, i) => ev('card_import', addDays(MON, -9), { ref: `c${i}`, front: 'F', back: 'B', deck: 'soil', due: MON }));
  const done = fixtureContent().weeks.slice(0, 2).flatMap((w) => w.steps).map((s) => proved(s.id, addDays(MON, -1)));
  const noon = [ev('block_done', MON, { ref: 's1.a#0', kind: 'learn', minutes: 20 }), ev('day_plan', MON, { minutes: 15, more: true })];
  for (const events of [cards, [...cards, ...done], [...cards, ...noon], []]) {
    const p = plan(events, MON, events.includes(noon[1]) ? {} : { minutes: 15 });
    assert.ok(p.finishIn <= 15 && p.queue.some((m) => m.stepId || m.kind === 'boss'), JSON.stringify(p.queue.map((m) => [m.id, m.minutes])));
    assert.ok(p.queue.every((m) => m.minutes <= 15));
  }
  assert.equal(plan(cards, MON, { minutes: 15 }).queue[0].refs.length, 5);
  const usual = plan(cards, MON).queue[0];
  assert.deepEqual([usual.refs.length, usual.minutes], [8, 10], 'about a minute a question');
  const half = plan([...cards, ...usual.refs.slice(0, 3).map((ref) => ev('card_review', MON, { ref, grade: 3 }))], MON).queue[0];
  assert.deepEqual(half.refs, usual.refs.slice(3), 'the round goes on where it stopped');
});

test('the times shown are in steps of five', () => {
  const events = [ev('block_done', addDays(MON, -1), { ref: 's1.a#0', kind: 'learn', minutes: 7 }), ev('dsa', MON, { ref: 'p1', result: 'solo', minutes: 33 })];
  const p = plan(events, MON);
  for (const value of [p.plannedMinutes, p.doneMinutes, p.leftMinutes, p.finishIn, ...p.list.map((r) => r.minutes), ...p.queue.map((m) => m.minutes)]) assert.equal(value % 5, 0, `${value}`);
});

// ---------- progress ----------
const broken = (x, at = '') => (typeof x === 'number' ? (Number.isFinite(x) ? [] : [at])
  : x && typeof x === 'object' ? Object.entries(x).flatMap(([k, v]) => broken(v, `${at}.${k}`)) : []);
const flat = (g) => g.acts.flatMap((a) => a.weeks.flatMap((w) => w.steps));

test('progress: one place, one next, and every total adds up, on random histories in any order', () => {
  const rng = random(11);
  for (let round = 0; round < 40; round += 1) {
    const content = mixed(rng);
    const { events, today } = history(content, rng, 20);
    const g = where(events, content, today);
    const core = flat(g).filter((s) => !s.optional);
    assert.equal(g.overall.total, core.length);
    assert.equal(g.overall.done, core.filter((s) => s.status === 'done').length);
    for (const key of ['done', 'total', 'hoursLeft']) assert.equal(g.acts.reduce((k, a) => k + a[key], 0), g.overall[key], key);
    assert.equal(g.acts.reduce((k, a) => k + a.weight, 0), 100);
    assert.equal(flat(g).filter((s) => s.status === 'now').length + (g.here.fight ? 1 : 0), 1);
    assert.equal(g.acts.filter((a) => a.status === 'now').length, 1);
    assert.ok(flat(g).filter((s) => s.status === 'next').length <= 1);
    assert.ok(g.next.every((s) => !g.today.list.some((r) => r.stepId === s.id)));
    const shuffled = [...events].sort(() => rng() - 0.5);
    assert.deepEqual(where(shuffled, content, today), g);
  }
});

test('progress: a percentage is the share of core minutes proved, rounded down', () => {
  const content = fixtureContent();
  content.weeks = content.weeks.slice(0, 2); content.acts = content.acts.slice(0, 1);
  content.weeks[0].steps = [{ id: 'big', title: 'Big', kind: 'build', minutes: 290 }, { id: 'small', title: 'Small', kind: 'build', minutes: 40 }];
  content.weeks[1].steps = [{ id: 'last', title: 'Last', kind: 'build', minutes: 40 }, { id: 'opt', title: 'Opt', kind: 'build', minutes: 900, core: false }];
  const g = where([proved('big', MON), proved('opt', MON), ev('block_done', MON, { ref: 'small#0', minutes: 40, kind: 'build' })], content, MON);
  assert.deepEqual([g.overall.pct, g.overall.done, g.overall.total, g.acts[0].partial, g.here.stepNo], [75, 1, 3, 6, 2]);
  assert.equal(flat(g).find((s) => s.id === 'big').weight, 75);
  const most = where([proved('big', MON), proved('small', MON)], content, MON);
  assert.equal(most.overall.pct, 87);
});

test('progress: a finished course and an empty one give numbers, never NaN', () => {
  const content = fixtureContent();
  const events = [...allSteps(content).map((s) => proved(s.id, MON)),
    ...content.acts.flatMap((a) => a.boss.criteria.map((c) => ev('criterion', MON, { ref: c.id, on: true, proof: 'photo of it' })))];
  const end = where(events, content, MON);
  assert.deepEqual([end.here, end.overall.pct, end.overall.hoursLeft, end.overall.bossesDone], [null, 100, 0, 7]);
  assert.ok(end.acts.every((a) => a.status === 'done'));
  assert.deepEqual(broken(end), []);
  for (const empty of [{ acts: [], weeks: [] }, { ...content, weeks: [] }]) {
    const g = where([], empty, MON);
    assert.deepEqual([g.here, g.overall.total, g.overall.pct], [null, 0, 0]);
    assert.deepEqual(broken(g), []);
  }
});

test('progress: a boss that is not counted keeps its own numbers and never touches the whole', () => {
  const content = fixtureContent();
  content.acts[6].counted = false;
  const g = where([], content, MON);
  assert.deepEqual([g.overall.total, g.overall.bossesTotal, g.acts[6].weight, g.acts[6].started], [25, 6, null, false]);
  assert.equal(g.acts.reduce((k, a) => k + (a.weight || 0), 0), 100);
  for (const start of [proved('s13.a', MON), ev('setting', MON, { key: 'start:act7', value: true })]) {
    const after = where([start], content, MON);
    assert.deepEqual(after.overall, g.overall);
    assert.deepEqual(after.acts.map((a) => a.weight), g.acts.map((a) => a.weight));
    assert.deepEqual([after.acts[6].started, after.acts[6].counted, after.acts[6].total], [true, false, 4]);
  }
  const own = where([proved('s13.a', MON)], content, MON).acts[6];
  assert.ok(own.done === 1 && own.pct > 0 && own.hoursLeft > 0 && own.hoursLeft < g.acts[6].hoursLeft);
});

test('progress never falls over a course lived to its end, last boss included', () => {
  const content = fixtureContent();
  content.acts[6].counted = false;
  const events = [];
  let pct = 0, finished = null, inLast = 0, day = MON;
  for (let k = 0; k < 200; k += 1, day = addDays(day, k % 7 ? 1 : 4)) {
    if (!where(events, content, day).here) break;
    for (let p = plan(events, day, { content }); !p.done; p = plan(events, day, { content })) {
      events.push(...finish(p.queue[0], day));
      const g = where(events, content, day);
      assert.ok(g.overall.pct >= pct, `${day}: ${pct} to ${g.overall.pct}`);
      pct = g.overall.pct;
      if (g.here?.actId === 'act7') { inLast += 1; assert.equal(pct, 100); }
      finished = g;
    }
  }
  assert.deepEqual([finished.here, finished.overall.pct, finished.acts[6].pct], [null, 100, 100]);
  assert.ok(inLast > 0, 'the last boss is planned after the others');
});

test('progress: skills fill up as their steps are proved', () => {
  const content = fixtureContent();
  content.skills = [{ id: 'sorting', name: 'Sorting', plain: 'Putting seeds in order.', depth: 'build', level: 'Must have', steps: ['s1.a', 's2.a', 'gone'], visual: 'tokens' },
    { id: 'timers', name: 'Timers', plain: 'Water on time.', depth: 'measure', level: 'Bonus', steps: ['s1.b'] }];
  const [a, b] = where([proved('s1.a', MON)], content, MON).skills;
  assert.deepEqual([a.done, a.total, a.status, a.visual, a.actNum], [1, 2, 'next', 'tokens', 1]);
  assert.deepEqual([b.status, b.here], ['now', true]);
});

test('progress: the week inside a boss counts from one, and a stage keeps its name', () => {
  const content = fixtureContent();
  const events = content.weeks.slice(0, 2).flatMap((w) => w.steps).map((s) => proved(s.id, MON));
  events.push(...content.acts[0].boss.criteria.map((c) => ev('criterion', MON, { ref: c.id, on: true, proof: 'photo of it' })));
  const { here } = where(events, content, addDays(MON, 1));
  assert.deepEqual([here.actNum, here.acts, here.week, here.weeks, here.stepNo, here.steps], [2, 7, 1, 2, 1, 5]);
});

test('words written for an old boss follow it to the new one', () => {
  const content = { ...fixtureContent(), bossMap: { b9: 'b1' } };
  assert.equal(derive([ev('setting', MON, { key: 'hook:b9', value: 'Mine' })], content, MON).settings['hook:b1'], 'Mine');
});

test('weekends lean to building and a long history is planned quickly', () => {
  assert.equal(weekday(SAT), 6);
  const events = mergeEvents(Array.from({ length: 6000 }, (_, i) => ev('block_done', addDays('2026-06-01', i % 200), { ref: `s${1 + (i % 9)}.b#0`, kind: 'build', minutes: 1 })));
  const start = performance.now();
  plan(events, SAT);
  assert.ok(performance.now() - start < 400);
});
