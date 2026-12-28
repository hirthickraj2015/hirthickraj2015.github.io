// Schema v3: mini-quests, papers, design practice and pull requests. All data invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bosses, derive, forecast, paperList, planDay, quests } from '../engine.js';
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

test('a quest follows the last core step of its week and needs a proof on every goal', () => {
  const c = content();
  assert.ok(!plan(c, []).queue.some((m) => m.kind === 'quest'));
  const offered = plan(c, weekOne).queue.find((m) => m.kind === 'quest');
  assert.equal(offered.questId, 'q1');
  assert.equal(offered.minutes, 5);
  const ticked = [...weekOne, ev('criterion', { ref: 'q1.c1', on: true }), ev('criterion', { ref: 'q1.c2', on: true, proof: 'photo' })];
  assert.equal(quests(c, derive(ticked, c, MON))[0].met, 1);
  const won = [...ticked, ev('criterion', { ref: 'q1.c1', on: true, proof: 'commit' })];
  assert.equal(quests(c, derive(won, c, MON))[0].won, true);
  assert.equal(quests(c, derive([...won, ev('quest_done', { ref: 'q1' }), ev('criterion', { ref: 'q1.c1', on: false })], c, MON))[0].won, false);
});

test('goals ticked in the old tracker stay done and are never asked again', () => {
  const c = content();
  const old = [...weekOne, ev('criterion', { ref: 'q1.c1', on: true, imported: true }), ev('criterion', { ref: 'q1.c2', on: true, imported: true })];
  const [quest] = quests(c, derive(old, c, MON));
  assert.equal(quest.won, true);
  assert.ok(quest.criteria.every((k) => k.beforeProofs));
  assert.ok(!plan(c, old).queue.some((m) => m.kind === 'quest'));
  const half = [...weekOne, ev('criterion', { ref: 'q1.c1', on: true, imported: true })];
  assert.equal(quests(c, derive(half, c, MON))[0].met, 1);
  assert.ok(plan(c, half).queue.some((m) => m.questId === 'q1'));
});

test('a quest can be put off without blocking the next week, and only one comes a day', () => {
  const c = content();
  const later = [...weekOne, ev('skip', { ref: 'quest:q1' })];
  const next = plan(c, later, { today: '2027-01-05' });
  assert.ok(!next.queue.some((m) => m.kind === 'quest'));
  assert.ok(next.queue.some((m) => m.stepId === 's2.a'));
  assert.ok(plan(c, later, { today: '2027-01-12' }).queue.some((m) => m.questId === 'q1'));
  const two = [...weekOne, ev('step_done', { ref: 's2.a' }), ev('step_done', { ref: 's2.b' }), ev('quest_done', { ref: 'q1' })];
  assert.ok(!plan(c, two).queue.some((m) => m.kind === 'quest'));
  assert.equal(plan(c, two, { today: '2027-01-05' }).queue.find((m) => m.kind === 'quest').questId, 'q2');
});

test('quests count in the forecast and as boss stages; optional papers only add a note', () => {
  const c = content(), bare = content();
  bare.weeks.forEach((w) => { w.quest.criteria = []; });
  const state = derive([], c, MON);
  assert.equal(forecast(c, state, MON).remaining - forecast(bare, state, MON).remaining, 14 * 5);
  assert.equal(bosses(c, state, MON)[0].tiles - bosses(bare, state, MON)[0].tiles, 2);
  assert.equal(forecast(c, state, MON).papers.left, 3);
  assert.ok(forecast(c, state, MON).papers.days >= 1);
  assert.equal(forecast({ ...c, papers: [] }, state, MON).remaining, forecast(c, state, MON).remaining);
});

// A course due tomorrow has no days to spare.
const tight = () => ({ ...content(), target: '2027-01-05' });

test('with days to spare a paper is queued ahead of the course, reading then trying', () => {
  const queue = plan(content(), []).queue.map((m) => m.id);
  assert.deepEqual(queue.slice(queue.indexOf('paper:mulch#read'), queue.indexOf('paper:mulch#read') + 2), ['paper:mulch#read', 'paper:mulch#try']);
  assert.equal(plan(content(), []).alternative, null);
});

test('without days to spare a paper is only offered, and its try still follows the reading', () => {
  const c = tight();
  const first = plan(c, []);
  assert.ok(!first.queue.some((m) => m.paperId));
  assert.equal(first.alternative.id, 'paper:mulch#read');
  assert.equal(first.alternative.minutes, 20);
  const read = ev('block_done', { ref: 'paper:mulch#read', kind: 'paper', minutes: 20 });
  assert.equal(plan(c, [read]).queue[0].id, 'paper:mulch#try');
  assert.equal(plan(c, [read]).alternative, null);
  assert.equal(plan(c, [read], { today: '2027-01-05' }).queue[0].id, 'paper:mulch#try');
});

test('no paper reading comes straight after other reading', () => {
  const done = ['s1.a#0', 's1.a#1', 's1.a#2'].map((ref, i) => ev('block_done', { ref, kind: i % 2 ? 'try' : 'learn', minutes: 30 }));
  for (const c of [content(), tight()]) {
    assert.ok(!plan(c, done).queue.some((m) => m.kind === 'paper'));
    assert.equal(plan(c, done).alternative, null);
  }
});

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

test('a must-read is queued with no days to spare, ahead of other papers, and counts in the forecast', () => {
  const c = tight(), plain = tight();
  c.papers[1].mustRead = true;
  const queued = plan(c, []).queue.filter((m) => m.paperId).map((m) => m.id);
  assert.deepEqual(queued, ['paper:compost#read', 'paper:compost#try']);
  const state = derive([], c, MON);
  assert.equal(forecast(c, state, MON).remaining - forecast(plain, state, MON).remaining, 45);
  assert.equal(forecast(c, state, MON).papers.left, 2);
  assert.equal(bosses(c, state, MON)[0].tiles - bosses(plain, state, MON)[0].tiles, 1);
  c.papers[2].mustRead = true;
  c.papers[1].mustRead = false;
  assert.ok(!plan(c, []).queue.some((m) => m.paperId), 'not before its week');
});

test('with only quests and must-reads left, the forecast does not say behind', () => {
  const c = content();
  c.papers[1].mustRead = true;
  const events = [...c.weeks.flatMap((w) => w.steps).map((s) => ev('step_done', { ref: s.id })), ...c.dsa.map((p) => ev('dsa', { ref: p.id, result: 'solo' }))];
  const out = forecast(c, derive(events, c, '2027-08-01'), '2027-08-01');
  assert.equal(out.sentence, 'All the course work is done. 14 mini-quests to claim and 1 paper to read.');
});

test('a paper left half read does not hold a must-read up', () => {
  const c = tight();
  c.papers[1].mustRead = true;
  const events = [ev('block_done', { ref: 'paper:mulch#read', kind: 'paper', minutes: 20 }, '2027-01-01'),
    ev('block_done', { ref: 's1.a#0', kind: 'learn', minutes: 30 }, '2027-01-02'), ev('block_done', { ref: 's1.a#1', kind: 'try', minutes: 30 }, '2027-01-02')];
  assert.ok(plan(c, events).queue.some((m) => m.id === 'paper:mulch#try'));
});

test('paper minutes do not make the course look faster', () => {
  const c = content();
  const events = [ev('block_done', { ref: 'paper:mulch#read', kind: 'paper', minutes: 20 }),
    ev('block_done', { ref: 'design:irrigation', kind: 'design', minutes: 45 })];
  assert.deepEqual(derive(events, c, MON).work, []);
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

test('design practice is offered from act 5, once a week', () => {
  const c = content();
  assert.equal(plan(c, []).design, null);
  const events = reached(c, 8);
  assert.equal(plan(c, events).design.id, 'design:irrigation');
  assert.ok(!plan(c, events).queue.some((m) => m.kind === 'design'));
  const practised = [...events, ev('block_done', { ref: 'design:irrigation', kind: 'design', minutes: 45 })];
  assert.equal(plan(c, practised, { today: '2027-01-08' }).design, null);
  assert.ok(plan(c, practised, { today: '2027-01-11' }).design);
});

test('from act 7 design practice is queued, once a week', () => {
  const c = content();
  const events = reached(c, 12);
  const now = plan(c, events);
  assert.equal(now.queue.filter((m) => m.kind === 'design').length, 1);
  assert.equal(now.design, null);
  const practised = [...events, ev('block_done', { ref: 'design:irrigation', kind: 'design', minutes: 45 })];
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
