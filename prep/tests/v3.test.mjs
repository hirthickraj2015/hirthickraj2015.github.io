// Schema v3: mini-quests, papers, design practice and pull requests. All data invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { derive, paperList, planDay, quests } from '../engine.js';
import { paperShelf, prFromLink, prRows, suggestProof } from '../logic.js';
import { fixtureContent, fixtureProfile } from './fixtures.mjs';

const MON = '2027-01-04';
const profile = fixtureProfile();
let n = 0;
const ev = (type, fields = {}, day = MON) => ({ ...fields, type, day, id: `e${String(++n).padStart(5, '0')}`, ts: `${day}T09:00:00.000Z` });
const paper = (id, week) => ({ id, week, title: `On ${id}`, act: 1, core: false, url: `https://example.org/${id}`, why: 'Roots find water.', exercise: 'Draw it.' });
function content() {
  const c = fixtureContent();
  for (const w of c.weeks) w.quest = { id: `q${w.num}`, title: `Bed ${w.num}`, criteria: [{ id: `q${w.num}.c1`, label: 'Watering timer runs from a script' }, { id: `q${w.num}.c2`, label: 'Photo of the bed' }] };
  c.papers = [paper('mulch', 1), paper('compost', 1), paper('grafting', 9)];
  c.designTopics = [{ id: 'irrigation', title: 'A watering system for a hundred beds' }];
  return c;
}
const weekOne = [ev('step_done', { ref: 's1.a', proof: 'log 1' }), ev('step_done', { ref: 's1.b', proof: 'commit 4f2 timer passes' })];
const plan = (c, events, o = {}) => planDay({ events, content: c, profile, today: MON, ...o });

test('one paper in progress and one started a week', () => {
  const c = content();
  const done = [ev('block_done', { ref: 'paper:mulch#read', kind: 'paper', minutes: 20 }),
    ev('block_done', { ref: 'paper:mulch#try', kind: 'paper-try', minutes: 25 }), ev('paper_done', { ref: 'mulch', proof: 'sketch', explain: 'A. B.' })];
  const early = plan(c, done, { today: '2027-01-08' });
  assert.ok(!early.queue.some((m) => m.paperId) && !early.alternative);
  assert.equal(plan(c, done, { today: '2027-01-11' }).queue.find((m) => m.paperId).paperId, 'compost');
  const shelf = paperShelf(c, derive(done, c, '2027-01-08'), '2027-01-08', 1);
  assert.deepEqual(shelf.map((p) => p.note), ['done', 'can start on 11 Jan', 'opens in week 9: Beds and timers']);
});

test('a paper already read for a finished step starts at its try', () => {
  const c = content();
  c.weeks[0].steps[0].resource = { title: 'x', url: 'https://example.org/mulch/' };
  const list = paperList(c, derive([ev('step_done', { ref: 's1.a' })], c, MON), 1);
  assert.deepEqual(list[0].open.map((m) => m.kind), ['paper-try']);
});

test('a quest proof is suggested only when one step clearly matches', () => {
  const c = content();
  const state = derive(weekOne, c, MON);
  assert.equal(suggestProof(c.weeks[0].quest.criteria[0], c.weeks[0], state), 'commit 4f2 timer passes');
  assert.equal(suggestProof(c.weeks[0].quest.criteria[1], c.weeks[0], state), '');
});

const reached = (c, weeks) => c.weeks.slice(0, weeks).flatMap((w) => w.steps).map((s) => ev('step_done', { ref: s.id }, '2027-01-01'));

test('a quest is won by proving its steps, and undoing one opens it again', () => {
  const c = content();
  const q = (events) => quests(c, derive(events, c, MON))[0];
  assert.deepEqual([q([]).met, q([]).total, q([]).won], [0, 2, false]);
  assert.deepEqual([q(weekOne.slice(0, 1)).met, q(weekOne.slice(0, 1)).won], [1, false]);
  assert.equal(q(weekOne).won, true);
  assert.ok(!plan(c, weekOne).queue.some((m) => m.kind === 'quest'), 'nothing to claim');
  const old = ['q1.c1', 'q1.c2'].map((ref) => ev('criterion', { ref, on: true, imported: true }));
  assert.equal(q(old).won, true, 'ticked in the old tracker');
  const undone = [...weekOne, ev('quest_done', { ref: 'q1' }), ev('step_undo', { ref: 's1.b' })];
  assert.deepEqual([q(undone).won, q(undone).met, q(undone).total], [false, 1, 2]);
  const again = [...undone, ev('step_done', { ref: 's1.b', proof: 'commit 5a1' })];
  assert.equal(q(again).won, true);
  c.weeks[0].steps.push({ id: 's1.new', title: 'Added later', kind: 'build', minutes: 50 });
  assert.equal(q([...weekOne, ev('quest_done', { ref: 'q1' })]).won, true, 'a step added to the course later takes no win away');
  assert.equal(q([...weekOne, ...old, ev('step_undo', { ref: 's1.b' })]).won, true, 'goals with their own proof still count');
});

test('a quest that is a fight of its own needs its proofs and is planned when its steps are done', () => {
  const c = content();
  c.weeks[0].quest.fight = { name: 'The Hose Snake' };
  const day = (events, today = '2027-01-05') => plan(c, events, { today }).queue.find((m) => m.kind === 'quest');
  assert.equal(day([]), undefined);
  assert.equal(day(weekOne).questId, 'q1');
  const later = [...weekOne, ev('skip', { ref: 'quest:q1' })];
  assert.equal(day(later), undefined);
  assert.equal(day(later, '2027-01-12').questId, 'q1');
  const won = [...weekOne, ...['q1.c1', 'q1.c2'].map((ref) => ev('criterion', { ref, on: true, proof: 'photo of it' }))];
  assert.equal(day(won), undefined);
  assert.equal(quests(c, derive(won, c, MON))[0].won, true);
});

test('a paper a week from two hours up, read then tried; must-reads first', () => {
  const c = content();
  const papers = (o) => plan(c, [], o).queue.filter((m) => m.paperId).map((m) => m.id);
  assert.deepEqual(papers({ minutes: 210 }), ['paper:mulch#read', 'paper:mulch#try']);
  assert.deepEqual(papers({ minutes: 90 }), []);
  c.papers[1].mustRead = true;
  assert.deepEqual(papers({ minutes: 210 }), ['paper:compost#read', 'paper:compost#try']);
  c.papers[1].week = 9;
  assert.deepEqual(papers({ minutes: 210 }), ['paper:mulch#read', 'paper:mulch#try'], 'not before its week');
});

test('a paper read by hand is followed by its try', () => {
  const c = content();
  const read = ev('block_done', { ref: 'paper:mulch#read', kind: 'paper', minutes: 20 });
  assert.equal(plan(c, [read], { minutes: 60 }).queue[0].id, 'paper:mulch#try');
  assert.ok(plan(c, [read], { today: '2027-01-05' }).queue.some((m) => m.id === 'paper:mulch#try'));
});

test('design practice comes from the boss, once a week: offered or in the plan', () => {
  const c = content();
  c.acts[1].design = 'offer'; c.acts[2].design = 'queue';
  assert.equal(plan(c, []).design, null);
  const second = plan(c, reached(c, 2));
  assert.equal(second.design, null, 'the fight of the first boss comes first');
  const beat = (n) => c.acts.slice(0, n).flatMap((a) => a.boss.criteria.map((k) => ev('criterion', { ref: k.id, on: true, proof: 'photo of it' }, '2027-01-01')));
  const offered = plan(c, [...reached(c, 2), ...beat(1)]);
  assert.equal(offered.design.id, 'design:irrigation');
  assert.ok(!offered.queue.some((m) => m.kind === 'design'));
  const third = [...reached(c, 4), ...beat(2)];
  assert.ok(plan(c, third).queue.some((m) => m.kind === 'design'));
  const practised = [...third, ev('block_done', { ref: 'design:irrigation', kind: 'design', minutes: 45 })];
  assert.ok(!plan(c, practised, { today: '2027-01-08' }).queue.some((m) => m.kind === 'design'));
});

test('pull requests are imported, changed and added by hand', () => {
  const c = content();
  const url = 'https://github.com/example/garden/pull/7';
  const first = ev('pr', { ref: 'x1', repo: 'example/garden', number: 7, title: 'Fix the gate', url, state: 'open' });
  let state = derive([first], c, MON);
  assert.deepEqual(prFromLink(`${url}/`, '', state), { ref: 'x1', repo: 'example/garden', number: 7, url, title: 'Fix the gate', state: 'open' });
  assert.equal(prFromLink('https://example.org/pull/7', '', state), null);
  state = derive([first, ev('pr', { ...prFromLink(url, '', state), state: 'merged' }, '2027-01-05')], c, MON);
  assert.equal(prRows(state).length, 1);
  assert.equal(prRows(state)[0].state, 'merged');
});
